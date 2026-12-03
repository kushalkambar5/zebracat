import type { Address, Hex, PublicClient } from "viem";
import {
  decryptNoteForRecipient,
  decryptNoteForSender,
  type DecryptedNote,
} from "./crypto";
import { hexToBytes, type ZebracatKeySet } from "./keys";
import { PoseidonMerkleTree } from "./merkle";
import { computeNoteNullifier, type ShieldedNoteRecord } from "./notes";
import {
  QDAY_AEVUM_MAX_LOG_RANGE,
  SHIELDED_POOL_ABI,
  TUSD8_ASSET_ID,
} from "./wagmi";

export const REORG_REWIND_BLOCKS = 10n;
export const DEFAULT_LOG_CHUNK_SIZE = QDAY_AEVUM_MAX_LOG_RANGE;

export interface RawCommitmentLog {
  commitment: bigint;
  leafIndex: number;
  encryptedNoteHex: Hex;
  txHash: Hex;
  blockNumber: bigint;
}

export interface RawNullifierLog {
  nullifier: bigint;
  txHash: Hex;
  blockNumber: bigint;
}

export interface RawTransactLog {
  submitter: Address;
  publicInflow: bigint;
  publicOutflow: bigint;
  firstLeafIndex: number;
  txHash: Hex;
  blockNumber: bigint;
}

export interface SyncRpcAdapter {
  getBlockNumber(): Promise<bigint>;
  getCommitmentLogs(fromBlock: bigint, toBlock: bigint): Promise<RawCommitmentLog[]>;
  getNullifierLogs(fromBlock: bigint, toBlock: bigint): Promise<RawNullifierLog[]>;
  getTransactLogs?(fromBlock: bigint, toBlock: bigint): Promise<RawTransactLog[]>;
  getLastRoot(): Promise<bigint>;
}

export function createViemSyncAdapter(
  publicClient: PublicClient,
  poolAddress: Address
): SyncRpcAdapter {
  const commitmentEvent = SHIELDED_POOL_ABI.find(
    (item) => item.type === "event" && item.name === "NewCommitment"
  );
  const nullifierEvent = SHIELDED_POOL_ABI.find(
    (item) => item.type === "event" && item.name === "NewNullifier"
  );
  const transactEvent = SHIELDED_POOL_ABI.find(
    (item) => item.type === "event" && item.name === "Transact"
  );
  if (!commitmentEvent || !nullifierEvent || !transactEvent) {
    throw new Error("Missing NewCommitment/NewNullifier/Transact ABI definitions");
  }

  return {
    async getBlockNumber() {
      return publicClient.getBlockNumber({ cacheTime: 0 });
    },
    async getCommitmentLogs(fromBlock, toBlock) {
      const logs = await publicClient.getLogs({
        address: poolAddress,
        event: commitmentEvent,
        fromBlock,
        toBlock,
      });
      return logs.map((log) => ({
        commitment: BigInt(log.args.commitment!),
        leafIndex: Number(log.args.leafIndex!),
        encryptedNoteHex: log.args.encryptedNote!,
        txHash: log.transactionHash,
        blockNumber: log.blockNumber,
      }));
    },
    async getNullifierLogs(fromBlock, toBlock) {
      const logs = await publicClient.getLogs({
        address: poolAddress,
        event: nullifierEvent,
        fromBlock,
        toBlock,
      });
      return logs.map((log) => ({
        nullifier: BigInt(log.args.nullifier!),
        txHash: log.transactionHash,
        blockNumber: log.blockNumber,
      }));
    },
    async getTransactLogs(fromBlock, toBlock) {
      const logs = await publicClient.getLogs({
        address: poolAddress,
        event: transactEvent,
        fromBlock,
        toBlock,
      });
      return logs.map((log) => ({
        submitter: log.args.submitter!,
        publicInflow: BigInt(log.args.publicInflow!),
        publicOutflow: BigInt(log.args.publicOutflow!),
        firstLeafIndex: Number(log.args.firstLeafIndex!),
        txHash: log.transactionHash,
        blockNumber: log.blockNumber,
      }));
    },
    async getLastRoot() {
      const root = await publicClient.readContract({
        address: poolAddress,
        abi: SHIELDED_POOL_ABI,
        functionName: "getLastRoot",
      });
      return BigInt(root);
    },
  };
}

export interface SyncProgress {
  phase: "scanning" | "decrypting" | "verifying";
  scannedBlock: bigint;
  targetBlock: bigint;
  logsFetched: number;
}

/**
 * Fetches logs across [fromBlock, toBlock] in chunks, automatically halving chunk
 * size on RPC range/response-limit errors down to 1 block.
 */
export async function fetchLogsChunked<T>(
  fromBlock: bigint,
  toBlock: bigint,
  initialChunkSize: bigint,
  fetcher: (from: bigint, to: bigint) => Promise<T[]>,
  onChunk?: (chunkEnd: bigint, items: T[]) => void
): Promise<T[]> {
  if (fromBlock > toBlock) return [];
  const results: T[] = [];
  let cursor = fromBlock;
  let chunkSize = initialChunkSize > 0n ? initialChunkSize : DEFAULT_LOG_CHUNK_SIZE;

  while (cursor <= toBlock) {
    const windowEnd = cursor + chunkSize - 1n;
    const batchTo = windowEnd > toBlock ? toBlock : windowEnd;
    try {
      const items = await fetcher(cursor, batchTo);
      results.push(...items);
      onChunk?.(batchTo, items);
      cursor = batchTo + 1n;
    } catch (err) {
      if (chunkSize <= 1n) {
        throw err;
      }
      chunkSize = chunkSize / 2n;
      if (chunkSize < 1n) chunkSize = 1n;
    }
  }

  return results;
}

export interface SyncPoolParams {
  adapter: SyncRpcAdapter;
  keys: Pick<
    ZebracatKeySet,
    "spendingKey" | "ownerPubKey" | "encPrivKey" | "viewingKey"
  >;
  chainId: bigint;
  poolAddress: Address;
  assetId?: bigint;
  deployBlock: bigint;
  cachedLeaves?: bigint[];
  cachedNotes?: ShieldedNoteRecord[];
  cachedSpentNullifiers?: bigint[];
  cachedTransactLogs?: RawTransactLog[];
  cachedNullifierTxMap?: Record<string, string>;
  lastSyncedBlock?: bigint;
  maxChunkSize?: bigint;
  onProgress?: (progress: SyncProgress) => void;
}

export interface SyncPoolResult {
  tree: PoseidonMerkleTree;
  notes: ShieldedNoteRecord[];
  spentNullifiers: bigint[];
  transactLogs: RawTransactLog[];
  nullifierTxMap: Record<string, string>;
  lastSyncedBlock: bigint;
  onChainRoot: bigint;
  rootParityOk: boolean;
  rejectedMalformed: number;
}

function buildRecordFromDecrypted(params: {
  direction: "incoming" | "outgoing";
  decrypted: DecryptedNote;
  log: RawCommitmentLog;
  keys: SyncPoolParams["keys"];
  spentSet: Set<bigint>;
}): ShieldedNoteRecord {
  const { direction, decrypted, log, keys, spentSet } = params;
  let nullifier: bigint | undefined;
  let spent = false;
  let spendable = false;

  if (direction === "incoming" && decrypted.ownerPubKey === keys.ownerPubKey) {
    nullifier = computeNoteNullifier(log.commitment, log.leafIndex, keys.spendingKey);
    spent = spentSet.has(nullifier);
    spendable = decrypted.amount > 0n && decrypted.commitmentValid;
  }

  return {
    id: `${direction}:${log.leafIndex}:${log.commitment.toString()}`,
    direction,
    commitment: log.commitment,
    leafIndex: log.leafIndex,
    amount: decrypted.amount,
    assetId: decrypted.assetId,
    ownerPubKey: decrypted.ownerPubKey,
    blinding: decrypted.blinding,
    memo: decrypted.memo,
    senderStatus: decrypted.senderStatus,
    senderAddress: decrypted.senderAddress,
    senderSig: decrypted.senderSig,
    nullifier,
    spent,
    spendable,
    txHash: log.txHash,
    blockNumber: log.blockNumber,
  };
}

export async function syncPoolState(params: SyncPoolParams): Promise<SyncPoolResult> {
  const {
    adapter,
    keys,
    chainId,
    poolAddress,
    assetId = TUSD8_ASSET_ID,
    deployBlock,
    cachedLeaves = [],
    cachedNotes = [],
    cachedSpentNullifiers = [],
    cachedTransactLogs,
    cachedNullifierTxMap,
    lastSyncedBlock,
    maxChunkSize = DEFAULT_LOG_CHUNK_SIZE,
    onProgress,
  } = params;

  const headBlock = await adapter.getBlockNumber();
  const rewindThreshold = deployBlock + REORG_REWIND_BLOCKS;
  const scanFrom =
    lastSyncedBlock !== undefined && lastSyncedBlock > rewindThreshold
      ? lastSyncedBlock - REORG_REWIND_BLOCKS
      : deployBlock;

  // One-time backfill when upgrading an existing cached vault that pre-dates Transact / nullifierTxMap tracking
  const needsMetadataBackfill =
    lastSyncedBlock !== undefined &&
    (cachedTransactLogs === undefined || cachedNullifierTxMap === undefined);
  const metadataScanFrom = needsMetadataBackfill ? deployBlock : scanFrom;

  const commitmentLogs =
    scanFrom <= headBlock
      ? await fetchLogsChunked(
          scanFrom,
          headBlock,
          maxChunkSize,
          (from, to) => adapter.getCommitmentLogs(from, to),
          (scannedBlock, batch) =>
            onProgress?.({
              phase: "scanning",
              scannedBlock,
              targetBlock: headBlock,
              logsFetched: batch.length,
            })
        )
      : [];

  const nullifierLogs =
    metadataScanFrom <= headBlock
      ? await fetchLogsChunked(
          metadataScanFrom,
          headBlock,
          maxChunkSize,
          (from, to) => adapter.getNullifierLogs(from, to)
        )
      : [];

  const fetchedTransactLogs =
    adapter.getTransactLogs && metadataScanFrom <= headBlock
      ? await fetchLogsChunked(
          metadataScanFrom,
          headBlock,
          maxChunkSize,
          (from, to) => adapter.getTransactLogs!(from, to)
        )
      : [];

  // Reconcile leaves starting from cachedLeaves, discarding any rewound tail that differs
  const leaves: bigint[] = [...cachedLeaves];
  const sortedCommitments = [...commitmentLogs].sort((a, b) => a.leafIndex - b.leafIndex);

  for (const log of sortedCommitments) {
    if (log.leafIndex < leaves.length) {
      if (leaves[log.leafIndex] !== log.commitment) {
        // Reorg altered this index: truncate from here and rebuild
        leaves.length = log.leafIndex;
        leaves.push(log.commitment);
      }
    } else if (log.leafIndex === leaves.length) {
      leaves.push(log.commitment);
    } else {
      throw new Error(
        `Missing Merkle leaf before leafIndex ${log.leafIndex} (have ${leaves.length} leaves)`
      );
    }
  }

  const tree = new PoseidonMerkleTree(leaves);

  const spentSet = new Set<bigint>(cachedSpentNullifiers);
  const allNullifierTxMap = new Map<string, string>(
    Object.entries(cachedNullifierTxMap ?? {})
  );
  for (const nfLog of nullifierLogs) {
    spentSet.add(nfLog.nullifier);
    allNullifierTxMap.set(nfLog.nullifier.toString(), nfLog.txHash);
  }

  const allTransactMap = new Map<string, RawTransactLog>();
  for (const txLog of cachedTransactLogs ?? []) {
    allTransactMap.set(txLog.txHash.toLowerCase(), txLog);
  }
  for (const txLog of fetchedTransactLogs) {
    allTransactMap.set(txLog.txHash.toLowerCase(), txLog);
  }

  // Index existing notes by id, dropping any invalidated by a reorg
  const noteMap = new Map<string, ShieldedNoteRecord>();
  for (const cached of cachedNotes) {
    if (cached.leafIndex < leaves.length && leaves[cached.leafIndex] === cached.commitment) {
      noteMap.set(cached.id, { ...cached });
    }
  }

  onProgress?.({
    phase: "decrypting",
    scannedBlock: headBlock,
    targetBlock: headBlock,
    logsFetched: sortedCommitments.length,
  });

  let rejectedMalformed = 0;

  for (const log of sortedCommitments) {
    const cipherBytes = hexToBytes(log.encryptedNoteHex);
    const ctx = {
      chainId,
      poolAddress,
      assetId,
      commitment: log.commitment,
    };

    const incoming = await decryptNoteForRecipient(cipherBytes, ctx, keys.encPrivKey);
    if (incoming) {
      if (!incoming.commitmentValid) {
        rejectedMalformed += 1;
      } else {
        const rec = buildRecordFromDecrypted({
          direction: "incoming",
          decrypted: incoming,
          log,
          keys,
          spentSet,
        });
        noteMap.set(rec.id, rec);
      }
    }

    const outgoing = await decryptNoteForSender(cipherBytes, ctx, keys.viewingKey);
    if (outgoing) {
      if (!outgoing.commitmentValid) {
        rejectedMalformed += 1;
      } else {
        const rec = buildRecordFromDecrypted({
          direction: "outgoing",
          decrypted: outgoing,
          log,
          keys,
          spentSet,
        });
        noteMap.set(rec.id, rec);
      }
    }
  }

  // Reconcile spent status across all retained notes
  const notes = Array.from(noteMap.values())
    .map((n) => {
      if (n.direction === "incoming" && n.nullifier !== undefined) {
        return { ...n, spent: spentSet.has(n.nullifier) };
      }
      return n;
    })
    .sort((a, b) => a.leafIndex - b.leafIndex);

  // Retain only nullifier->txHash mappings and Transact logs relevant to this owner's activity
  const nullifierTxMap: Record<string, string> = {};
  const relevantTxHashes = new Set<string>();
  for (const n of notes) {
    relevantTxHashes.add(n.txHash.toLowerCase());
    if (n.nullifier !== undefined) {
      const nfKey = n.nullifier.toString();
      const spentTx = allNullifierTxMap.get(nfKey);
      if (spentTx) {
        nullifierTxMap[nfKey] = spentTx;
        relevantTxHashes.add(spentTx.toLowerCase());
      }
    }
  }
  const transactLogs: RawTransactLog[] = [];
  for (const txKey of relevantTxHashes) {
    const txLog = allTransactMap.get(txKey);
    if (txLog) {
      transactLogs.push(txLog);
    }
  }
  transactLogs.sort((a, b) => Number(a.blockNumber - b.blockNumber) || a.firstLeafIndex - b.firstLeafIndex);

  onProgress?.({
    phase: "verifying",
    scannedBlock: headBlock,
    targetBlock: headBlock,
    logsFetched: sortedCommitments.length,
  });

  const onChainRoot = await adapter.getLastRoot();
  const rootParityOk = tree.root === onChainRoot;

  return {
    tree,
    notes,
    spentNullifiers: Array.from(spentSet),
    transactLogs,
    nullifierTxMap,
    lastSyncedBlock: headBlock,
    onChainRoot,
    rootParityOk,
    rejectedMalformed,
  };
}
