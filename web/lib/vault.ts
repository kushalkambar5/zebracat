import { openDB, type DBSchema, type IDBPDatabase } from "idb";
import type { Address, Hex } from "viem";
import { bytesToHex, hexToBytes, utf8ToBytes, type ZebracatKeySet } from "./keys";
import type { ShieldedNoteRecord } from "./notes";
import type { RawTransactLog } from "./sync";

const DB_NAME = "zebracat-vault-v1";
const DB_VERSION = 1;
const UTF8_DECODER = new TextDecoder("utf-8", { fatal: true });

export interface MerkleStateRecord {
  key: string;
  chainId: string;
  poolAddress: string;
  leaves: string[];
  lastSyncedBlock: string;
  updatedAt: number;
}

interface EncryptedVaultRow {
  key: string;
  iv: string;
  ciphertext: string;
  updatedAt: number;
}

interface ZebracatVaultDB extends DBSchema {
  merkleState: {
    key: string;
    value: MerkleStateRecord;
  };
  ownerVault: {
    key: string;
    value: EncryptedVaultRow;
  };
}

export interface OwnerVaultPayload {
  notes: ShieldedNoteRecord[];
  spentNullifiers: bigint[];
  transactLogs?: RawTransactLog[];
  nullifierTxMap?: Record<string, string>;
}

interface SerializedTransactLog {
  submitter: Address;
  publicInflow: string;
  publicOutflow: string;
  firstLeafIndex: number;
  txHash: Hex;
  blockNumber: string;
}

interface SerializedNoteRecord {
  id: string;
  direction: "incoming" | "outgoing";
  commitment: string;
  leafIndex: number;
  amount: string;
  assetId: string;
  ownerPubKey: string;
  blinding: string;
  memo: string;
  senderStatus: ShieldedNoteRecord["senderStatus"];
  senderAddress?: string;
  senderSig?: string;
  nullifier?: string;
  spent: boolean;
  spendable: boolean;
  txHash: string;
  blockNumber: string;
}

interface SerializedOwnerVaultPayload {
  version: 1;
  notes: SerializedNoteRecord[];
  spentNullifiers: string[];
  transactLogs?: SerializedTransactLog[];
  nullifierTxMap?: Record<string, string>;
}

function toArrayBuffer(u8: Uint8Array): ArrayBuffer {
  return u8.buffer.slice(u8.byteOffset, u8.byteOffset + u8.byteLength) as ArrayBuffer;
}

function serializeNote(n: ShieldedNoteRecord): SerializedNoteRecord {
  return {
    id: n.id,
    direction: n.direction,
    commitment: n.commitment.toString(),
    leafIndex: n.leafIndex,
    amount: n.amount.toString(),
    assetId: n.assetId.toString(),
    ownerPubKey: n.ownerPubKey.toString(),
    blinding: n.blinding.toString(),
    memo: n.memo,
    senderStatus: n.senderStatus,
    senderAddress: n.senderAddress,
    senderSig: n.senderSig ? bytesToHex(n.senderSig) : undefined,
    nullifier: n.nullifier !== undefined ? n.nullifier.toString() : undefined,
    spent: n.spent,
    spendable: n.spendable,
    txHash: n.txHash,
    blockNumber: n.blockNumber.toString(),
  };
}

function deserializeNote(s: SerializedNoteRecord): ShieldedNoteRecord {
  return {
    id: s.id,
    direction: s.direction,
    commitment: BigInt(s.commitment),
    leafIndex: s.leafIndex,
    amount: BigInt(s.amount),
    assetId: BigInt(s.assetId),
    ownerPubKey: BigInt(s.ownerPubKey),
    blinding: BigInt(s.blinding),
    memo: s.memo,
    senderStatus: s.senderStatus,
    senderAddress: s.senderAddress,
    senderSig: s.senderSig ? hexToBytes(s.senderSig) : undefined,
    nullifier: s.nullifier !== undefined ? BigInt(s.nullifier) : undefined,
    spent: s.spent,
    spendable: s.spendable,
    txHash: s.txHash,
    blockNumber: BigInt(s.blockNumber),
  };
}

function serializeTransactLog(t: RawTransactLog): SerializedTransactLog {
  return {
    submitter: t.submitter,
    publicInflow: t.publicInflow.toString(),
    publicOutflow: t.publicOutflow.toString(),
    firstLeafIndex: t.firstLeafIndex,
    txHash: t.txHash,
    blockNumber: t.blockNumber.toString(),
  };
}

function deserializeTransactLog(s: SerializedTransactLog): RawTransactLog {
  return {
    submitter: s.submitter,
    publicInflow: BigInt(s.publicInflow),
    publicOutflow: BigInt(s.publicOutflow),
    firstLeafIndex: s.firstLeafIndex,
    txHash: s.txHash,
    blockNumber: BigInt(s.blockNumber),
  };
}

function serializeVaultPayload(payload: OwnerVaultPayload): string {
  const data: SerializedOwnerVaultPayload = {
    version: 1,
    notes: payload.notes.map(serializeNote),
    spentNullifiers: payload.spentNullifiers.map((nf) => nf.toString()),
    ...(payload.transactLogs !== undefined
      ? { transactLogs: payload.transactLogs.map(serializeTransactLog) }
      : {}),
    ...(payload.nullifierTxMap !== undefined
      ? { nullifierTxMap: payload.nullifierTxMap }
      : {}),
  };
  return JSON.stringify(data);
}

function deserializeVaultPayload(json: string): OwnerVaultPayload {
  const raw = JSON.parse(json) as SerializedOwnerVaultPayload;
  if (raw.version !== 1 || !Array.isArray(raw.notes) || !Array.isArray(raw.spentNullifiers)) {
    throw new Error("Invalid OwnerVaultPayload schema");
  }
  return {
    notes: raw.notes.map(deserializeNote),
    spentNullifiers: raw.spentNullifiers.map((nf) => BigInt(nf)),
    transactLogs: Array.isArray(raw.transactLogs)
      ? raw.transactLogs.map(deserializeTransactLog)
      : undefined,
    nullifierTxMap:
      raw.nullifierTxMap && typeof raw.nullifierTxMap === "object"
        ? raw.nullifierTxMap
        : undefined,
  };
}

async function encryptWithBackupKey(
  backupEncKey: Uint8Array,
  plaintextJson: string,
  aadLabel: string
): Promise<{ iv: string; ciphertext: string }> {
  if (backupEncKey.length !== 32) {
    throw new Error("backupEncKey must be 32 bytes");
  }
  const iv = new Uint8Array(12);
  crypto.getRandomValues(iv);
  const key = await crypto.subtle.importKey(
    "raw",
    toArrayBuffer(backupEncKey),
    { name: "AES-GCM" },
    false,
    ["encrypt"]
  );
  const cipherBuf = await crypto.subtle.encrypt(
    {
      name: "AES-GCM",
      iv: toArrayBuffer(iv),
      additionalData: toArrayBuffer(utf8ToBytes(aadLabel)),
    },
    key,
    toArrayBuffer(utf8ToBytes(plaintextJson))
  );
  return {
    iv: bytesToHex(iv),
    ciphertext: bytesToHex(new Uint8Array(cipherBuf)),
  };
}

async function decryptWithBackupKey(
  backupEncKey: Uint8Array,
  ivHex: string,
  ciphertextHex: string,
  aadLabel: string
): Promise<string> {
  if (backupEncKey.length !== 32) {
    throw new Error("backupEncKey must be 32 bytes");
  }
  const key = await crypto.subtle.importKey(
    "raw",
    toArrayBuffer(backupEncKey),
    { name: "AES-GCM" },
    false,
    ["decrypt"]
  );
  const plainBuf = await crypto.subtle.decrypt(
    {
      name: "AES-GCM",
      iv: toArrayBuffer(hexToBytes(ivHex)),
      additionalData: toArrayBuffer(utf8ToBytes(aadLabel)),
    },
    key,
    toArrayBuffer(hexToBytes(ciphertextHex))
  );
  return UTF8_DECODER.decode(new Uint8Array(plainBuf));
}

async function openVaultDB(): Promise<IDBPDatabase<ZebracatVaultDB>> {
  return openDB<ZebracatVaultDB>(DB_NAME, DB_VERSION, {
    upgrade(db) {
      if (!db.objectStoreNames.contains("merkleState")) {
        db.createObjectStore("merkleState", { keyPath: "key" });
      }
      if (!db.objectStoreNames.contains("ownerVault")) {
        db.createObjectStore("ownerVault", { keyPath: "key" });
      }
    },
  });
}

export function merkleStoreKey(chainId: bigint, poolAddress: string): string {
  return `${chainId.toString()}:${poolAddress.toLowerCase()}`;
}

export function ownerStoreKey(
  chainId: bigint,
  poolAddress: string,
  ownerPubKey: bigint
): string {
  return `${chainId.toString()}:${poolAddress.toLowerCase()}:${ownerPubKey.toString()}`;
}

export async function saveMerkleState(params: {
  chainId: bigint;
  poolAddress: Address;
  leaves: bigint[];
  lastSyncedBlock: bigint;
}): Promise<void> {
  const db = await openVaultDB();
  const key = merkleStoreKey(params.chainId, params.poolAddress);
  await db.put("merkleState", {
    key,
    chainId: params.chainId.toString(),
    poolAddress: params.poolAddress.toLowerCase(),
    leaves: params.leaves.map((l) => l.toString()),
    lastSyncedBlock: params.lastSyncedBlock.toString(),
    updatedAt: Date.now(),
  });
  db.close();
}

export async function loadMerkleState(
  chainId: bigint,
  poolAddress: Address
): Promise<{ leaves: bigint[]; lastSyncedBlock: bigint } | null> {
  const db = await openVaultDB();
  const row = await db.get("merkleState", merkleStoreKey(chainId, poolAddress));
  db.close();
  if (!row) return null;
  return {
    leaves: row.leaves.map((l) => BigInt(l)),
    lastSyncedBlock: BigInt(row.lastSyncedBlock),
  };
}

export async function clearMerkleState(
  chainId: bigint,
  poolAddress: Address
): Promise<void> {
  const db = await openVaultDB();
  await db.delete("merkleState", merkleStoreKey(chainId, poolAddress));
  db.close();
}

export async function saveOwnerVault(params: {
  chainId: bigint;
  poolAddress: Address;
  ownerPubKey: bigint;
  backupEncKey: Uint8Array;
  payload: OwnerVaultPayload;
}): Promise<void> {
  const key = ownerStoreKey(params.chainId, params.poolAddress, params.ownerPubKey);
  const { iv, ciphertext } = await encryptWithBackupKey(
    params.backupEncKey,
    serializeVaultPayload(params.payload),
    key
  );
  const db = await openVaultDB();
  await db.put("ownerVault", {
    key,
    iv,
    ciphertext,
    updatedAt: Date.now(),
  });
  db.close();
}

export async function loadOwnerVault(params: {
  chainId: bigint;
  poolAddress: Address;
  ownerPubKey: bigint;
  backupEncKey: Uint8Array;
}): Promise<OwnerVaultPayload | null> {
  const key = ownerStoreKey(params.chainId, params.poolAddress, params.ownerPubKey);
  const db = await openVaultDB();
  const row = await db.get("ownerVault", key);
  db.close();
  if (!row) return null;
  const json = await decryptWithBackupKey(
    params.backupEncKey,
    row.iv,
    row.ciphertext,
    key
  );
  return deserializeVaultPayload(json);
}

export async function clearOwnerVault(params: {
  chainId: bigint;
  poolAddress: Address;
  ownerPubKey: bigint;
}): Promise<void> {
  const db = await openVaultDB();
  await db.delete(
    "ownerVault",
    ownerStoreKey(params.chainId, params.poolAddress, params.ownerPubKey)
  );
  db.close();
}

export async function wipeAllVaultData(): Promise<void> {
  const db = await openVaultDB();
  await db.clear("merkleState");
  await db.clear("ownerVault");
  db.close();
}

// ---------------------------------------------------------------------------
// Encrypted JSON Backup (fallback for non-deterministic wallets)
// ---------------------------------------------------------------------------

export interface EncryptedBackupEnvelope {
  version: 1;
  ownerPubKey: string;
  shieldedAddress: string;
  iv: string;
  ciphertext: string;
}

export async function exportEncryptedBackup(params: {
  keys: ZebracatKeySet;
  payload: OwnerVaultPayload;
}): Promise<string> {
  const aad = `zebracat-json-backup-v1:${params.keys.ownerPubKey.toString()}`;
  const inner = JSON.stringify({
    spendingKey: params.keys.spendingKey.toString(),
    vault: JSON.parse(serializeVaultPayload(params.payload)),
  });
  const { iv, ciphertext } = await encryptWithBackupKey(
    params.keys.backupEncKey,
    inner,
    aad
  );
  const envelope: EncryptedBackupEnvelope = {
    version: 1,
    ownerPubKey: params.keys.ownerPubKey.toString(),
    shieldedAddress: params.keys.shieldedAddress,
    iv,
    ciphertext,
  };
  return JSON.stringify(envelope, null, 2);
}

export async function importEncryptedBackup(
  backupEncKey: Uint8Array,
  jsonText: string
): Promise<{
  ownerPubKey: bigint;
  shieldedAddress: string;
  spendingKey: bigint;
  payload: OwnerVaultPayload;
}> {
  const env = JSON.parse(jsonText) as Partial<EncryptedBackupEnvelope>;
  if (
    env.version !== 1 ||
    !env.ownerPubKey ||
    !env.shieldedAddress ||
    !env.iv ||
    !env.ciphertext
  ) {
    throw new Error("Invalid encrypted backup schema");
  }
  const aad = `zebracat-json-backup-v1:${env.ownerPubKey}`;
  const innerJson = await decryptWithBackupKey(backupEncKey, env.iv, env.ciphertext, aad);
  const parsed = JSON.parse(innerJson) as {
    spendingKey: string;
    vault: SerializedOwnerVaultPayload;
  };
  return {
    ownerPubKey: BigInt(env.ownerPubKey),
    shieldedAddress: env.shieldedAddress,
    spendingKey: BigInt(parsed.spendingKey),
    payload: deserializeVaultPayload(JSON.stringify(parsed.vault)),
  };
}

// ---------------------------------------------------------------------------
// In-Memory Key Session Controller (zeroes secrets on accountsChanged)
// ---------------------------------------------------------------------------

export interface KeySessionController {
  getActiveAccount(): string | null;
  getKeys(): ZebracatKeySet | null;
  setSession(evmAccount: string, keys: ZebracatKeySet): void;
  onAccountsChanged(accounts: string[]): void;
  clear(): void;
}

export function createKeySessionController(): KeySessionController {
  let activeAccount: string | null = null;
  let activeKeys: ZebracatKeySet | null = null;

  function clear() {
    if (activeKeys) {
      activeKeys.viewingKey.fill(0);
      activeKeys.encPrivKey.fill(0);
      activeKeys.authPrivKey.fill(0);
      activeKeys.backupEncKey.fill(0);
    }
    activeKeys = null;
    activeAccount = null;
  }

  return {
    getActiveAccount: () => activeAccount,
    getKeys: () => activeKeys,
    setSession(evmAccount: string, keys: ZebracatKeySet) {
      clear();
      activeAccount = evmAccount.toLowerCase();
      activeKeys = keys;
    },
    onAccountsChanged(accounts: string[]) {
      const next = accounts[0]?.toLowerCase() ?? null;
      if (next !== activeAccount) {
        clear();
      }
    },
    clear,
  };
}
