import "fake-indexeddb/auto";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import dotenv from "dotenv";
import {
  createPublicClient,
  createWalletClient,
  defineChain,
  getAddress,
  http,
  parseAbiItem,
  type Address,
  type Hex,
} from "viem";
import { generatePrivateKey, privateKeyToAccount } from "viem/accounts";
import {
  computeNoteCommitment,
  createPaymentReceipt,
  parsePaymentReceipt,
  serializePaymentReceipt,
  verifyPaymentReceiptOnChain,
} from "../lib/crypto";
import { deriveKeysFromSignature, RECOVERY_MESSAGE } from "../lib/keys";
import { getShieldedBalance, selectNotesForSpend } from "../lib/notes";
import { createViemSyncAdapter, fetchLogsChunked, syncPoolState } from "../lib/sync";
import {
  loadMerkleState,
  loadOwnerVault,
  saveMerkleState,
  saveOwnerVault,
  wipeAllVaultData,
} from "../lib/vault";
import {
  ERC20_ABI,
  QDAY_AEVUM_MAX_LOG_RANGE,
  SHIELDED_POOL_ABI,
  TUSD8_ADDRESS,
} from "../lib/wagmi";
import { generateTransactProof, prepareTransactPayload } from "../lib/zk";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const WEB_ROOT = path.resolve(__dirname, "..");
const REPO_ROOT = path.resolve(WEB_ROOT, "..");

dotenv.config({ path: path.join(REPO_ROOT, ".env") });

const NEW_COMMITMENT_BY_COMMITMENT_EVENT = parseAbiItem(
  "event NewCommitment(bytes32 indexed commitment, uint32 indexed leafIndex, bytes encryptedNote)"
);

type DeploymentFile = {
  chainId: number;
  tUSD8: Address;
  shieldedPool: Address;
  deployBlock: string;
};

function resolveConfig(): {
  rpcUrl: string;
  poolAddress: Address;
  deployBlock: bigint;
  tusd8Address: Address;
  alicePrivateKey: Hex;
  bobPrivateKey: Hex;
  shieldAmount: bigint;
} {
  const deploymentPath = path.join(REPO_ROOT, "contracts", "deployments", "qdayAevum.json");
  let fromFile: Partial<DeploymentFile> = {};
  if (fs.existsSync(deploymentPath)) {
    fromFile = JSON.parse(fs.readFileSync(deploymentPath, "utf8")) as DeploymentFile;
  }

  const rpcUrl =
    process.env.E2E_RPC_URL || process.env.QDAY_AEVUM_RPC_URL || "https://rpc-test.qday.info";

  const poolAddressRaw =
    process.env.E2E_POOL_ADDRESS || process.env.SHIELDED_POOL_ADDRESS || fromFile.shieldedPool;
  if (!poolAddressRaw) {
    throw new Error(
      "Missing E2E_POOL_ADDRESS / SHIELDED_POOL_ADDRESS and contracts/deployments/qdayAevum.json"
    );
  }

  const deployBlockRaw =
    process.env.E2E_DEPLOY_BLOCK ||
    process.env.SHIELDED_POOL_DEPLOY_BLOCK ||
    fromFile.deployBlock ||
    "0";

  const tusd8AddressRaw =
    process.env.E2E_TUSD8_ADDRESS ||
    process.env.TUSD8_ADDRESS ||
    fromFile.tUSD8 ||
    TUSD8_ADDRESS;

  const aliceKey = (process.env.ALICE_PRIVATE_KEY || process.env.DEPLOYER_PRIVATE_KEY) as
    | Hex
    | undefined;
  const bobKey = (process.env.BOB_PRIVATE_KEY || aliceKey) as Hex | undefined;
  if (!aliceKey || !bobKey) {
    throw new Error("Set ALICE_PRIVATE_KEY (or DEPLOYER_PRIVATE_KEY) and BOB_PRIVATE_KEY in .env");
  }

  const shieldAmount = BigInt(process.env.E2E_AMOUNT || "1000000"); // 1 tUSD8 (6 decimals)

  return {
    rpcUrl,
    poolAddress: getAddress(poolAddressRaw as Address),
    deployBlock: BigInt(deployBlockRaw),
    tusd8Address: getAddress(tusd8AddressRaw as Address),
    alicePrivateKey: aliceKey,
    bobPrivateKey: bobKey,
    shieldAmount,
  };
}

function formatTxLink(chainId: bigint, txHash: Hex): string {
  return chainId === 44005n
    ? `${txHash} (https://explorer-test.qday.info/tx/${txHash})`
    : txHash;
}

async function main() {
  try {
    const cfg = resolveConfig();
    const probeClient = createPublicClient({ transport: http(cfg.rpcUrl) });
    const detectedChainId = await probeClient.getChainId();
    const chainId = BigInt(detectedChainId);

    const dynamicChain = defineChain({
      id: detectedChainId,
      name: detectedChainId === 44005 ? "QDay Aevum Testnet" : `EVM Chain ${detectedChainId}`,
      nativeCurrency: { name: "tQDAY", symbol: "tQDAY", decimals: 18 },
      rpcUrls: { default: { http: [cfg.rpcUrl] } },
    });

    const publicClient = createPublicClient({
      chain: dynamicChain,
      transport: http(cfg.rpcUrl),
      cacheTime: 0,
    });

    const aliceAccount = privateKeyToAccount(cfg.alicePrivateKey);
    const bobAccount = privateKeyToAccount(cfg.bobPrivateKey);

    const aliceWallet = createWalletClient({
      account: aliceAccount,
      chain: dynamicChain,
      transport: http(cfg.rpcUrl),
    });
    const bobWallet = createWalletClient({
      account: bobAccount,
      chain: dynamicChain,
      transport: http(cfg.rpcUrl),
    });

    const wasmPath = path.join(WEB_ROOT, "public", "zk", "transact.wasm");
    const zkeyPath = path.join(WEB_ROOT, "public", "zk", "transact_final.zkey");
    const proveOptions = { wasmUrl: wasmPath, zkeyUrl: zkeyPath };

    const adapter = createViemSyncAdapter(publicClient, cfg.poolAddress);
    const assetId = BigInt(
      await publicClient.readContract({
        address: cfg.poolAddress,
        abi: SHIELDED_POOL_ABI,
        functionName: "assetId",
      })
    );
    assert.equal(assetId, BigInt(cfg.tusd8Address), "Pool assetId mismatch");

    const transferAmount = cfg.shieldAmount / 2n;
    const changeAmount = cfg.shieldAmount - transferAmount;
    const deadline = BigInt(Math.floor(Date.now() / 1000) + 3600);

    console.log(`\n=== Zebracat Phase 5 Headless E2E (chainId=${chainId}) ===`);
    console.log(`Pool:  ${cfg.poolAddress} (deployBlock=${cfg.deployBlock})`);
    console.log(`tUSD8: ${cfg.tusd8Address}`);
    console.log(`Alice: ${aliceAccount.address}`);
    console.log(`Bob:   ${bobAccount.address}`);

    // -----------------------------------------------------------------------
    // Flow 1: Alice & Bob derive zc1... via EIP-191; Alice approves & Shields
    // -----------------------------------------------------------------------
    console.log("\n[1/5] Deriving EIP-191 identities & Shielding tUSD8...");
    const aliceSig = await aliceAccount.signMessage({ message: RECOVERY_MESSAGE });
    const aliceKeys = deriveKeysFromSignature(aliceSig);
    const bobSig = await bobAccount.signMessage({ message: RECOVERY_MESSAGE });
    const bobKeys = deriveKeysFromSignature(bobSig);

    const aliceInitSync = await syncPoolState({
      adapter,
      keys: aliceKeys,
      chainId,
      poolAddress: cfg.poolAddress,
      assetId,
      deployBlock: cfg.deployBlock,
    });
    assert.equal(aliceInitSync.rootParityOk, true, "Initial pool root parity failed");

    const aliceWalletBalBefore = await publicClient.readContract({
      address: cfg.tusd8Address,
      abi: ERC20_ABI,
      functionName: "balanceOf",
      args: [aliceAccount.address],
    });
    assert.ok(
      aliceWalletBalBefore >= cfg.shieldAmount,
      `Alice tUSD8 balance ${aliceWalletBalBefore} < ${cfg.shieldAmount}`
    );

    const allowance = await publicClient.readContract({
      address: cfg.tusd8Address,
      abi: ERC20_ABI,
      functionName: "allowance",
      args: [aliceAccount.address, cfg.poolAddress],
    });
    if (allowance < cfg.shieldAmount) {
      const approveHash = await aliceWallet.writeContract({
        address: cfg.tusd8Address,
        abi: ERC20_ABI,
        functionName: "approve",
        args: [cfg.poolAddress, cfg.shieldAmount],
      });
      const approveReceipt = await publicClient.waitForTransactionReceipt({ hash: approveHash });
      assert.equal(approveReceipt.status, "success", "tUSD8.approve reverted");
      console.log(`  approve tx: ${formatTxLink(chainId, approveHash)}`);
    }

    const shieldPrepared = await prepareTransactPayload({
      chainId,
      poolAddress: cfg.poolAddress,
      assetId,
      tree: aliceInitSync.tree,
      keys: aliceKeys,
      submitter: aliceAccount.address,
      publicInflow: cfg.shieldAmount,
      publicOutflow: 0n,
      deadline,
      inputNotes: [],
      outputNotes: [
        {
          amount: cfg.shieldAmount,
          recipientAddress: aliceKeys.shieldedAddress,
          memo: "Initial Shield",
        },
      ],
    });
    const { proof: shieldProof } = await generateTransactProof(shieldPrepared, proveOptions);
    const shieldHash = await aliceWallet.writeContract({
      address: cfg.poolAddress,
      abi: SHIELDED_POOL_ABI,
      functionName: "transact",
      args: [shieldProof, shieldPrepared.extData, shieldPrepared.encryptedNotes],
    });
    const shieldReceipt = await publicClient.waitForTransactionReceipt({ hash: shieldHash });
    assert.equal(shieldReceipt.status, "success", "Shield tx reverted");
    console.log(`  shield tx:  ${formatTxLink(chainId, shieldHash)}`);

    const aliceWalletBalAfter = await publicClient.readContract({
      address: cfg.tusd8Address,
      abi: ERC20_ABI,
      functionName: "balanceOf",
      args: [aliceAccount.address],
    });
    assert.equal(
      aliceWalletBalBefore - aliceWalletBalAfter,
      cfg.shieldAmount,
      "Zero-fee Shield wallet delta mismatch"
    );

    const aliceAfterShield = await syncPoolState({
      adapter,
      keys: aliceKeys,
      chainId,
      poolAddress: cfg.poolAddress,
      assetId,
      deployBlock: cfg.deployBlock,
      cachedLeaves: aliceInitSync.tree.leaves,
      cachedNotes: aliceInitSync.notes,
      cachedSpentNullifiers: aliceInitSync.spentNullifiers,
      lastSyncedBlock: aliceInitSync.lastSyncedBlock,
    });
    assert.equal(aliceAfterShield.rootParityOk, true, "Post-shield root parity failed");
    await saveMerkleState({
      chainId,
      poolAddress: cfg.poolAddress,
      leaves: aliceAfterShield.tree.leaves,
      lastSyncedBlock: aliceAfterShield.lastSyncedBlock,
    });
    await saveOwnerVault({
      chainId,
      poolAddress: cfg.poolAddress,
      ownerPubKey: aliceKeys.ownerPubKey,
      backupEncKey: aliceKeys.backupEncKey,
      payload: {
        notes: aliceAfterShield.notes,
        spentNullifiers: aliceAfterShield.spentNullifiers,
      },
    });

    // -----------------------------------------------------------------------
    // Flow 2: Alice Private Transfer to Bob's zc1... with Ed25519 senderSig
    // -----------------------------------------------------------------------
    console.log("\n[2/5] Sending Private Transfer with Ed25519 senderSig...");
    const selection = selectNotesForSpend(aliceAfterShield.notes, transferAmount);
    assert.equal(selection.status, "selected", "Alice coin selection failed");
    if (selection.status !== "selected") throw new Error("Unreachable");

    const poolBalBeforeTransfer = await publicClient.readContract({
      address: cfg.tusd8Address,
      abi: ERC20_ABI,
      functionName: "balanceOf",
      args: [cfg.poolAddress],
    });

    const transferPrepared = await prepareTransactPayload({
      chainId,
      poolAddress: cfg.poolAddress,
      assetId,
      tree: aliceAfterShield.tree,
      keys: aliceKeys,
      submitter: aliceAccount.address,
      publicInflow: 0n,
      publicOutflow: 0n,
      deadline,
      inputNotes: selection.selectedNotes,
      outputNotes: [
        {
          amount: transferAmount,
          recipientAddress: bobKeys.shieldedAddress,
          memo: "Phase 5 E2E Invoice #1",
          attachSenderAuth: true,
        },
        ...(selection.changeAmount > 0n
          ? [
              {
                amount: selection.changeAmount,
                recipientAddress: aliceKeys.shieldedAddress,
                memo: "Change",
              },
            ]
          : []),
      ],
    });
    assert.equal(selection.changeAmount, changeAmount);

    const { proof: transferProof } = await generateTransactProof(transferPrepared, proveOptions);
    const transferHash = await aliceWallet.writeContract({
      address: cfg.poolAddress,
      abi: SHIELDED_POOL_ABI,
      functionName: "transact",
      args: [transferProof, transferPrepared.extData, transferPrepared.encryptedNotes],
    });
    const transferReceipt = await publicClient.waitForTransactionReceipt({ hash: transferHash });
    assert.equal(transferReceipt.status, "success", "Private transfer tx reverted");
    console.log(`  transfer tx: ${formatTxLink(chainId, transferHash)}`);

    const poolBalAfterTransfer = await publicClient.readContract({
      address: cfg.tusd8Address,
      abi: ERC20_ABI,
      functionName: "balanceOf",
      args: [cfg.poolAddress],
    });
    assert.equal(
      poolBalAfterTransfer,
      poolBalBeforeTransfer,
      "Private transfer must charge 0 protocol fee"
    );

    // -----------------------------------------------------------------------
    // Flow 3: Bob eth_getLogs sync, Poseidon4 check, Ed25519 verify & Receipt
    // -----------------------------------------------------------------------
    console.log("\n[3/5] Bob syncing via eth_getLogs, validating Poseidon4, senderSig & Payment Receipt...");
    const bobSync = await syncPoolState({
      adapter,
      keys: bobKeys,
      chainId,
      poolAddress: cfg.poolAddress,
      assetId,
      deployBlock: cfg.deployBlock,
    });
    assert.equal(bobSync.rootParityOk, true, "Bob root parity failed");
    assert.equal(bobSync.rejectedMalformed, 0, "Unexpected malformed notes");

    const bobReceivedNote = bobSync.notes.find(
      (n) =>
        n.direction === "incoming" &&
        !n.spent &&
        n.txHash.toLowerCase() === transferHash.toLowerCase()
    );
    assert.ok(bobReceivedNote, "Bob did not decrypt incoming transfer note");
    assert.equal(bobReceivedNote.amount, transferAmount);
    assert.equal(bobReceivedNote.spendable, true);
    assert.equal(
      computeNoteCommitment(
        bobReceivedNote.amount,
        bobReceivedNote.assetId,
        bobReceivedNote.ownerPubKey,
        bobReceivedNote.blinding
      ),
      bobReceivedNote.commitment
    );
    assert.equal(bobReceivedNote.senderStatus, "verified");
    assert.equal(bobReceivedNote.senderAddress, aliceKeys.shieldedAddress);
    assert.equal(bobReceivedNote.memo, "Phase 5 E2E Invoice #1");

    const receiptObj = createPaymentReceipt({
      chainId,
      poolAddress: cfg.poolAddress,
      txHash: bobReceivedNote.txHash,
      leafIndex: bobReceivedNote.leafIndex,
      commitment: bobReceivedNote.commitment,
      amount: bobReceivedNote.amount,
      assetId: bobReceivedNote.assetId,
      ownerPubKey: bobReceivedNote.ownerPubKey,
      blinding: bobReceivedNote.blinding,
      memo: bobReceivedNote.memo,
      senderAddress: bobReceivedNote.senderAddress,
      senderSig: bobReceivedNote.senderSig,
    });
    const reparsedReceipt = parsePaymentReceipt(serializePaymentReceipt(receiptObj));
    const receiptCheck = await verifyPaymentReceiptOnChain(
      reparsedReceipt,
      async (commitmentHex) => {
        const latestBlock = await publicClient.getBlockNumber();
        const logs = await fetchLogsChunked(
          cfg.deployBlock,
          latestBlock,
          QDAY_AEVUM_MAX_LOG_RANGE,
          (from, to) =>
            publicClient.getLogs({
              address: cfg.poolAddress,
              event: NEW_COMMITMENT_BY_COMMITMENT_EVENT,
              args: { commitment: commitmentHex },
              fromBlock: from,
              toBlock: to,
            })
        );
        return logs.map((l) => ({
          commitment: BigInt(l.args.commitment!),
          leafIndex: Number(l.args.leafIndex!),
          transactionHash: l.transactionHash,
        }));
      }
    );
    assert.equal(receiptCheck.commitmentValid, true);
    assert.equal(receiptCheck.senderStatus, "verified");
    assert.equal(receiptCheck.onChainMatch, true);

    await saveMerkleState({
      chainId,
      poolAddress: cfg.poolAddress,
      leaves: bobSync.tree.leaves,
      lastSyncedBlock: bobSync.lastSyncedBlock,
    });
    await saveOwnerVault({
      chainId,
      poolAddress: cfg.poolAddress,
      ownerPubKey: bobKeys.ownerPubKey,
      backupEncKey: bobKeys.backupEncKey,
      payload: {
        notes: bobSync.notes,
        spentNullifiers: bobSync.spentNullifiers,
      },
    });
    const bobVaultCheck = await loadOwnerVault({
      chainId,
      poolAddress: cfg.poolAddress,
      ownerPubKey: bobKeys.ownerPubKey,
      backupEncKey: bobKeys.backupEncKey,
    });
    assert.ok(bobVaultCheck && bobVaultCheck.notes.length === bobSync.notes.length);
    const bobInitialShieldedBal = getShieldedBalance(bobSync.notes);
    console.log(
      `  Verified note leafIndex=${bobReceivedNote.leafIndex}, sender=${bobReceivedNote.senderAddress?.slice(0, 18)}..., receipt onChainMatch=true`
    );

    // -----------------------------------------------------------------------
    // Flow 4: Wipe Bob's IndexedDB -> Re-derive EIP-191 -> Rescan eth_getLogs
    // -----------------------------------------------------------------------
    console.log("\n[4/5] Wiping Bob's IndexedDB & recovering identically via EIP-191 + eth_getLogs...");
    await wipeAllVaultData();
    assert.equal(await loadMerkleState(chainId, cfg.poolAddress), null);
    assert.equal(
      await loadOwnerVault({
        chainId,
        poolAddress: cfg.poolAddress,
        ownerPubKey: bobKeys.ownerPubKey,
        backupEncKey: bobKeys.backupEncKey,
      }),
      null
    );

    const bobRecoveredSig = await bobAccount.signMessage({ message: RECOVERY_MESSAGE });
    const bobRecoveredKeys = deriveKeysFromSignature(bobRecoveredSig);
    assert.equal(bobRecoveredKeys.shieldedAddress, bobKeys.shieldedAddress);
    assert.equal(bobRecoveredKeys.ownerPubKey, bobKeys.ownerPubKey);
    assert.equal(bobRecoveredKeys.identityCommitment, bobKeys.identityCommitment);

    const bobResync = await syncPoolState({
      adapter,
      keys: bobRecoveredKeys,
      chainId,
      poolAddress: cfg.poolAddress,
      assetId,
      deployBlock: cfg.deployBlock,
    });
    assert.equal(bobResync.rootParityOk, true, "Recovered root parity failed");
    assert.equal(getShieldedBalance(bobResync.notes), bobInitialShieldedBal);
    const recoveredNote = bobResync.notes.find(
      (n) => n.leafIndex === bobReceivedNote.leafIndex && n.direction === "incoming"
    );
    assert.ok(recoveredNote && recoveredNote.senderStatus === "verified");
    console.log(
      `  Recovered exact identity ${bobRecoveredKeys.shieldedAddress.slice(0, 18)}... and balance=${getShieldedBalance(bobResync.notes)}`
    );

    // -----------------------------------------------------------------------
    // Flow 5: Bob Unshields tUSD8 to a fresh 0x... address (0 protocol fee)
    // -----------------------------------------------------------------------
    console.log("\n[5/5] Bob Unshielding tUSD8 to fresh 0x... address...");
    const freshRecipient = privateKeyToAccount(generatePrivateKey()).address;
    const recipientBalBefore = await publicClient.readContract({
      address: cfg.tusd8Address,
      abi: ERC20_ABI,
      functionName: "balanceOf",
      args: [freshRecipient],
    });

    const unshieldSel = selectNotesForSpend(bobResync.notes, transferAmount);
    assert.equal(unshieldSel.status, "selected", "Bob coin selection for Unshield failed");
    if (unshieldSel.status !== "selected") throw new Error("Unreachable");

    const unshieldPrepared = await prepareTransactPayload({
      chainId,
      poolAddress: cfg.poolAddress,
      assetId,
      tree: bobResync.tree,
      keys: bobRecoveredKeys,
      submitter: bobAccount.address,
      recipient: freshRecipient,
      publicInflow: 0n,
      publicOutflow: transferAmount,
      deadline,
      inputNotes: unshieldSel.selectedNotes,
      outputNotes:
        unshieldSel.changeAmount > 0n
          ? [
              {
                amount: unshieldSel.changeAmount,
                recipientAddress: bobRecoveredKeys.shieldedAddress,
                memo: "Unshield change",
              },
            ]
          : [],
    });
    const { proof: unshieldProof } = await generateTransactProof(unshieldPrepared, proveOptions);
    const unshieldHash = await bobWallet.writeContract({
      address: cfg.poolAddress,
      abi: SHIELDED_POOL_ABI,
      functionName: "transact",
      args: [unshieldProof, unshieldPrepared.extData, unshieldPrepared.encryptedNotes],
    });
    const unshieldReceipt = await publicClient.waitForTransactionReceipt({ hash: unshieldHash });
    assert.equal(unshieldReceipt.status, "success", "Unshield tx reverted");
    console.log(`  unshield tx: ${formatTxLink(chainId, unshieldHash)}`);

    const recipientBalAfter = await publicClient.readContract({
      address: cfg.tusd8Address,
      abi: ERC20_ABI,
      functionName: "balanceOf",
      args: [freshRecipient],
    });
    assert.equal(
      recipientBalAfter - recipientBalBefore,
      transferAmount,
      "Zero-fee Unshield recipient delta mismatch"
    );

    const bobFinalSync = await syncPoolState({
      adapter,
      keys: bobRecoveredKeys,
      chainId,
      poolAddress: cfg.poolAddress,
      assetId,
      deployBlock: cfg.deployBlock,
      cachedLeaves: bobResync.tree.leaves,
      cachedNotes: bobResync.notes,
      cachedSpentNullifiers: bobResync.spentNullifiers,
      lastSyncedBlock: bobResync.lastSyncedBlock,
    });
    assert.equal(bobFinalSync.rootParityOk, true, "Final root parity failed");
    const spentNote = bobFinalSync.notes.find(
      (n) => n.leafIndex === bobReceivedNote.leafIndex && n.direction === "incoming"
    );
    assert.equal(spentNote?.spent, true, "Unshielded note must be marked spent");

    console.log("\nAll 5 Phase 5 headless E2E flows passed with 100% parity and zero fees!");
  } finally {
    await (globalThis as { curve_bn128?: { terminate(): Promise<void> } }).curve_bn128?.terminate();
  }
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
