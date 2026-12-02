"use client";

import { useState, type ChangeEvent } from "react";
import { HugeiconsIcon } from "@hugeicons/react";
import {
  Copy01Icon,
  Download01Icon,
  Link01Icon,
  Tick02Icon,
} from "@hugeicons/core-free-icons";
import { getAddress, parseAbiItem, type Address, type Hex } from "viem";
import { useConnection } from "wagmi";
import { AppShell, useMounted } from "@/components/app-shell";
import { ConnectWalletButton } from "@/components/connect-wallet-button";
import { useShieldedWallet } from "@/components/shielded-wallet-provider";
import {
  decryptNoteWithViewingBundle,
  exportViewingBundle,
  parsePaymentReceipt,
  parseViewingBundle,
  serializeViewingBundle,
  verifyPaymentReceiptOffline,
  verifyPaymentReceiptOnChain,
  type DecryptedNote,
  type PaymentReceipt,
  type ReceiptVerificationResult,
} from "@/lib/crypto";
import {
  explorerTxUrl,
  formatTusd8,
  shortenHex,
  shortenShieldedAddress,
} from "@/lib/format";
import { hexToBytes } from "@/lib/keys";
import { createViemSyncAdapter, fetchLogsChunked } from "@/lib/sync";
import { exportEncryptedBackup, importEncryptedBackup } from "@/lib/vault";
import {
  createAevumPublicClient,
  QDAY_AEVUM_MAX_LOG_RANGE,
  qdayAevum,
  SHIELDED_POOL_ADDRESS,
  SHIELDED_POOL_DEPLOY_BLOCK,
  TUSD8_ASSET_ID,
} from "@/lib/wagmi";

type VerifyTab = "recovery" | "backup" | "viewing" | "receipt";

const NEW_COMMITMENT_BY_COMMITMENT_EVENT = parseAbiItem(
  "event NewCommitment(bytes32 indexed commitment, uint32 indexed leafIndex, bytes encryptedNote)"
);

function triggerJsonDownload(filename: string, jsonText: string) {
  const blob = new Blob([jsonText], { type: "application/json" });
  const url = URL.createObjectURL(blob);
  const anchor = document.createElement("a");
  anchor.href = url;
  anchor.download = filename;
  document.body.appendChild(anchor);
  anchor.click();
  document.body.removeChild(anchor);
  URL.revokeObjectURL(url);
}

interface AuditorRow {
  direction: "incoming" | "outgoing";
  leafIndex: number;
  txHash: Hex;
  blockNumber: bigint;
  note: DecryptedNote;
}

export function VerifyView() {
  const mounted = useMounted();
  const { isConnected } = useConnection();
  const {
    keys,
    notes,
    tree,
    spentNullifiers,
    shieldedBalance,
    lastSyncedBlock,
    rootParityOk,
    isUnlocking,
    isSyncing,
    poolConfigured,
    unlockWithWallet,
    lockIdentity,
    wipeLocalCache,
    restoreFromBackupSession,
  } = useShieldedWallet();

  const [tab, setTab] = useState<VerifyTab>("recovery");
  const [copiedKey, setCopiedKey] = useState<string | null>(null);
  const [recoveryNotice, setRecoveryNotice] = useState<string | null>(null);

  // Encrypted backup state
  const [backupImportJson, setBackupImportJson] = useState("");
  const [backupMessage, setBackupMessage] = useState<string | null>(null);
  const [backupError, setBackupError] = useState<string | null>(null);

  // Viewing bundle auditor state
  const [bundleInputJson, setBundleInputJson] = useState("");
  const [auditorRows, setAuditorRows] = useState<AuditorRow[] | null>(null);
  const [auditorStatus, setAuditorStatus] = useState<string | null>(null);
  const [auditorError, setAuditorError] = useState<string | null>(null);
  const [isAuditing, setIsAuditing] = useState(false);

  // Receipt verifier state
  const [receiptInputJson, setReceiptInputJson] = useState("");
  const [parsedReceipt, setParsedReceipt] = useState<PaymentReceipt | null>(null);
  const [receiptResult, setReceiptResult] = useState<ReceiptVerificationResult | null>(null);
  const [receiptError, setReceiptError] = useState<string | null>(null);
  const [isVerifyingReceipt, setIsVerifyingReceipt] = useState(false);

  async function copyText(id: string, text: string) {
    try {
      await navigator.clipboard.writeText(text);
      setCopiedKey(id);
      window.setTimeout(() => setCopiedKey((c) => (c === id ? null : c)), 1800);
    } catch {
      // Ignore clipboard failures.
    }
  }

  async function handleWipeCache() {
    await wipeLocalCache();
    lockIdentity();
    setRecoveryNotice(
      "Local IndexedDB vault and in-memory keys wiped. Click Recover with MetaMask to regenerate your identical zc1… identity and rescan from on-chain logs."
    );
  }

  async function handleRecoverWithMetaMask() {
    setRecoveryNotice(null);
    const derived = await unlockWithWallet();
    if (derived) {
      setRecoveryNotice(
        `Recovered shielded identity ${shortenShieldedAddress(derived.shieldedAddress, 14, 10)} (${derived.identityFingerprint}).`
      );
    }
  }

  async function handleDownloadEncryptedBackup() {
    if (!keys) return;
    setBackupError(null);
    const json = await exportEncryptedBackup({
      keys,
      payload: { notes, spentNullifiers },
    });
    triggerJsonDownload(`zebracat-backup-${keys.identityFingerprint}.json`, json);
    setBackupMessage("Downloaded AES-256-GCM encrypted backup JSON.");
  }

  async function handleCopyEncryptedBackup() {
    if (!keys) return;
    setBackupError(null);
    const json = await exportEncryptedBackup({
      keys,
      payload: { notes, spentNullifiers },
    });
    await copyText("backup", json);
    setBackupMessage("Copied AES-256-GCM encrypted backup JSON to clipboard.");
  }

  async function handleImportEncryptedBackup() {
    if (!keys) {
      setBackupError("Unlock your wallet first so your backupEncKey can decrypt this backup.");
      return;
    }
    setBackupError(null);
    setBackupMessage(null);
    try {
      const restored = await importEncryptedBackup(keys.backupEncKey, backupImportJson);
      if (restored.ownerPubKey !== keys.ownerPubKey) {
        throw new Error("This backup belongs to a different ownerPubKey than the active wallet.");
      }
      await restoreFromBackupSession(
        keys,
        restored.payload.notes,
        restored.payload.spentNullifiers
      );
      setBackupMessage(
        `Restored ${restored.payload.notes.length} notes from encrypted backup.`
      );
    } catch (err) {
      setBackupError(err instanceof Error ? err.message : "Failed to decrypt backup JSON.");
    }
  }

  const viewingBundleJson = keys
    ? serializeViewingBundle(exportViewingBundle(keys))
    : "";

  async function handleAuditViewingBundle() {
    setAuditorError(null);
    setAuditorStatus(null);
    setAuditorRows(null);
    if (!poolConfigured) {
      setAuditorError("ShieldedPool contract address is not configured yet.");
      return;
    }

    setIsAuditing(true);
    try {
      const bundle = parseViewingBundle(bundleInputJson);
      const publicClient = createAevumPublicClient();
      const adapter = createViemSyncAdapter(publicClient, SHIELDED_POOL_ADDRESS);
      const head = await adapter.getBlockNumber();
      setAuditorStatus(
        `Scanning NewCommitment logs (${SHIELDED_POOL_DEPLOY_BLOCK.toString()}..${head.toString()})…`
      );
      const logs = await fetchLogsChunked(
        SHIELDED_POOL_DEPLOY_BLOCK,
        head,
        QDAY_AEVUM_MAX_LOG_RANGE,
        (from, to) => adapter.getCommitmentLogs(from, to)
      );

      const matches: AuditorRow[] = [];
      for (const log of logs) {
        const res = await decryptNoteWithViewingBundle(
          hexToBytes(log.encryptedNoteHex),
          {
            chainId: BigInt(qdayAevum.id),
            poolAddress: SHIELDED_POOL_ADDRESS,
            assetId: TUSD8_ASSET_ID,
            commitment: log.commitment,
          },
          bundle
        );
        if (res && res.note.commitmentValid) {
          matches.push({
            direction: res.direction,
            leafIndex: log.leafIndex,
            txHash: log.txHash,
            blockNumber: log.blockNumber,
            note: res.note,
          });
        }
      }

      matches.sort((a, b) => b.leafIndex - a.leafIndex);
      setAuditorRows(matches);
      setAuditorStatus(
        `Scanned ${logs.length} commitments for ${shortenShieldedAddress(bundle.shieldedAddress, 14, 10)}. Found ${matches.length} matching notes (read-only, zero spend power).`
      );
    } catch (err) {
      setAuditorError(err instanceof Error ? err.message : "Failed to audit Viewing Bundle.");
      setAuditorStatus(null);
    } finally {
      setIsAuditing(false);
    }
  }

  async function handleVerifyReceipt() {
    setReceiptError(null);
    setReceiptResult(null);
    setParsedReceipt(null);
    setIsVerifyingReceipt(true);
    try {
      const receipt = parsePaymentReceipt(receiptInputJson);
      setParsedReceipt(receipt);
      const offline = verifyPaymentReceiptOffline(receipt);
      if (!offline.commitmentValid) {
        setReceiptResult(offline);
        setIsVerifyingReceipt(false);
        return;
      }

      const poolAddr = getAddress(receipt.poolAddress as Address);
      const publicClient = createAevumPublicClient();
      const head = await publicClient.getBlockNumber({ cacheTime: 0 });
      const startBlock =
        poolAddr.toLowerCase() === SHIELDED_POOL_ADDRESS.toLowerCase()
          ? SHIELDED_POOL_DEPLOY_BLOCK
          : head > 5000n
            ? head - 5000n
            : 0n;

      const fullResult = await verifyPaymentReceiptOnChain(
        receipt,
        async (commitmentHex) => {
          const logs = await fetchLogsChunked(
            startBlock,
            head,
            QDAY_AEVUM_MAX_LOG_RANGE,
            (from, to) =>
              publicClient.getLogs({
                address: poolAddr,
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

      setReceiptResult(fullResult);
    } catch (err) {
      setReceiptError(err instanceof Error ? err.message : "Failed to verify Payment Receipt.");
    } finally {
      setIsVerifyingReceipt(false);
    }
  }

  async function handleReceiptFileUpload(e: ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    if (!file) return;
    const text = await file.text();
    setReceiptInputJson(text);
  }

  return (
    <AppShell
      title="Recovery, Viewing Bundle & Receipts"
      description="Test zero-server EIP-191 wallet recovery, manage AES-256-GCM backups, export or audit read-only Viewing Bundles, and verify Payment Receipts on QDay Aevum."
    >
      <div
        role="tablist"
        aria-label="Verification tools"
        className="inline-flex w-full flex-wrap gap-1 rounded-[10px] border border-[var(--border)] bg-[var(--bg-subtle)] p-1 sm:w-auto"
      >
        {(
          [
            { id: "recovery", label: "MetaMask Recovery" },
            { id: "backup", label: "Encrypted Backup" },
            { id: "viewing", label: "Viewing Bundle" },
            { id: "receipt", label: "Receipt Verifier" },
          ] as const
        ).map((item) => (
          <button
            key={item.id}
            type="button"
            role="tab"
            aria-selected={tab === item.id}
            onClick={() => setTab(item.id)}
            className={`h-9 flex-1 cursor-pointer rounded-[6px] px-3.5 text-[13px] font-medium whitespace-nowrap transition-colors sm:flex-initial ${
              tab === item.id
                ? "bg-[var(--bg-elevated)] text-[var(--fg)] shadow-[0_1px_2px_rgba(0,0,0,0.08)] dark:shadow-[0_0_0_1px_rgba(255,255,255,0.12)]"
                : "text-[var(--fg-muted)] hover:text-[var(--fg)]"
            }`}
          >
            {item.label}
          </button>
        ))}
      </div>

      {/* Tab 1: MetaMask EIP-191 Recovery */}
      {tab === "recovery" ? (
        <section className="mt-8 max-w-[720px] space-y-6">
          <p className="text-[15px] leading-[1.6] text-[var(--fg-muted)]">
            Zebracat derives your spending, viewing, X25519 encryption, and Ed25519 keys deterministically from one MetaMask EIP-191 signature. Wipe your local IndexedDB store below, then sign again to restore the exact <span className="font-mono">zc1…</span> identity and shielded balance purely from on-chain logs.
          </p>

          <dl className="divide-y divide-[var(--border)] border-y border-[var(--border)]">
            <div className="grid grid-cols-1 gap-2 py-3.5 sm:grid-cols-12">
              <dt className="text-[13px] text-[var(--fg-muted)] sm:col-span-4">
                Active Shielded Identity
              </dt>
              <dd className="font-mono text-[13px] text-[var(--fg)] sm:col-span-8">
                {keys ? `${shortenShieldedAddress(keys.shieldedAddress, 18, 12)} (${keys.identityFingerprint})` : "Locked / Wiped"}
              </dd>
            </div>
            <div className="grid grid-cols-1 gap-2 py-3.5 sm:grid-cols-12">
              <dt className="text-[13px] text-[var(--fg-muted)] sm:col-span-4">
                Shielded Balance
              </dt>
              <dd className="font-mono text-[13px] tabular-nums text-[var(--fg)] sm:col-span-8">
                {keys ? `${formatTusd8(shieldedBalance)} tUSD8 (${notes.length} decrypted notes)` : "—"}
              </dd>
            </div>
            <div className="grid grid-cols-1 gap-2 py-3.5 sm:grid-cols-12">
              <dt className="text-[13px] text-[var(--fg-muted)] sm:col-span-4">
                IndexedDB Sync Cache
              </dt>
              <dd className="font-mono text-[13px] tabular-nums text-[var(--fg)] sm:col-span-8">
                {lastSyncedBlock !== null
                  ? `Block ${lastSyncedBlock.toString()} · ${tree.nextIndex} leaves · Root parity ${rootParityOk ? "OK" : "Mismatch"}`
                  : "Empty"}
              </dd>
            </div>
          </dl>

          {recoveryNotice ? (
            <p className="rounded-[8px] border border-[var(--border-strong)] bg-[var(--bg-subtle)] px-4 py-3 text-[13px] text-[var(--fg)]">
              {recoveryNotice}
            </p>
          ) : null}

          {!mounted || !isConnected ? (
            <ConnectWalletButton />
          ) : (
            <div className="flex flex-wrap items-center gap-3">
              <button
                type="button"
                onClick={() => void handleWipeCache()}
                className="inline-flex h-10 cursor-pointer items-center rounded-[8px] border border-[var(--accent-border)] bg-[var(--accent-soft)] px-4 text-[13px] font-medium text-[var(--accent)] hover:opacity-90"
              >
                Wipe Local IndexedDB Cache
              </button>
              <button
                type="button"
                onClick={() => void handleRecoverWithMetaMask()}
                disabled={isUnlocking || isSyncing}
                className="inline-flex h-10 cursor-pointer items-center rounded-[8px] bg-[var(--cta-bg)] px-5 text-[14px] font-medium text-[var(--cta-fg)] hover:opacity-90 disabled:opacity-60"
              >
                {isUnlocking || isSyncing
                  ? "Recovering & Scanning Logs…"
                  : "Recover with MetaMask (EIP-191 + Rescan)"}
              </button>
            </div>
          )}
        </section>
      ) : null}

      {/* Tab 2: Encrypted JSON Backup */}
      {tab === "backup" ? (
        <section className="mt-8 max-w-[720px] space-y-6">
          <p className="text-[15px] leading-[1.6] text-[var(--fg-muted)]">
            Optional AES-256-GCM encrypted backup fallback for non-deterministic hardware or smart-contract wallets. Encrypted locally using <span className="font-mono">backupEncKey</span>.
          </p>

          {!mounted || !isConnected ? (
            <ConnectWalletButton />
          ) : !keys ? (
            <button
              type="button"
              onClick={() => void unlockWithWallet()}
              disabled={isUnlocking}
              className="inline-flex h-10 cursor-pointer items-center rounded-[8px] bg-[var(--cta-bg)] px-5 text-[14px] font-medium text-[var(--cta-fg)] hover:opacity-90 disabled:opacity-60"
            >
              {isUnlocking ? "Waiting for MetaMask…" : "Unlock Wallet to Export / Import Backup"}
            </button>
          ) : (
            <div className="space-y-6">
              <div className="flex flex-wrap items-center gap-3">
                <button
                  type="button"
                  onClick={() => void handleDownloadEncryptedBackup()}
                  className="inline-flex h-10 cursor-pointer items-center gap-2 rounded-[8px] bg-[var(--cta-bg)] px-4 text-[14px] font-medium text-[var(--cta-fg)] hover:opacity-90"
                >
                  <HugeiconsIcon icon={Download01Icon} size={14} strokeWidth={1.75} color="currentColor" aria-hidden="true" />
                  <span>Download Encrypted Backup</span>
                </button>
                <button
                  type="button"
                  onClick={() => void handleCopyEncryptedBackup()}
                  className="inline-flex h-10 cursor-pointer items-center gap-2 rounded-[8px] border border-[var(--border-strong)] px-4 text-[14px] font-medium text-[var(--fg)] hover:bg-[var(--bg-subtle)]"
                >
                  <HugeiconsIcon
                    icon={copiedKey === "backup" ? Tick02Icon : Copy01Icon}
                    size={14}
                    strokeWidth={1.75}
                    color="currentColor"
                    aria-hidden="true"
                  />
                  <span>{copiedKey === "backup" ? "Copied" : "Copy Backup JSON"}</span>
                </button>
              </div>

              <div className="border-t border-[var(--border)] pt-6">
                <label
                  htmlFor="import-backup-json"
                  className="block text-[13px] font-medium text-[var(--fg)]"
                >
                  Restore from Encrypted Backup JSON
                </label>
                <textarea
                  id="import-backup-json"
                  rows={5}
                  placeholder='{"version":1,"ownerPubKey":"...","iv":"0x...","ciphertext":"0x..."}'
                  value={backupImportJson}
                  onChange={(e) => setBackupImportJson(e.target.value)}
                  className="mt-2 w-full rounded-[8px] border border-[var(--border-strong)] bg-[var(--bg-elevated)] p-3 font-mono text-[12px] text-[var(--fg)] placeholder:text-[var(--fg-subtle)]"
                />
                {backupError ? (
                  <p className="mt-2 text-[13px] text-[var(--accent)]">{backupError}</p>
                ) : null}
                {backupMessage ? (
                  <p className="mt-2 text-[13px] text-[var(--fg)]">{backupMessage}</p>
                ) : null}
                <button
                  type="button"
                  onClick={() => void handleImportEncryptedBackup()}
                  disabled={!backupImportJson.trim()}
                  className="mt-3 inline-flex h-9 cursor-pointer items-center rounded-[8px] border border-[var(--border-strong)] px-4 text-[13px] font-medium text-[var(--fg)] hover:bg-[var(--bg-subtle)] disabled:opacity-50"
                >
                  Decrypt &amp; Restore Backup
                </button>
              </div>
            </div>
          )}
        </section>
      ) : null}

      {/* Tab 3: Read-Only Viewing Bundle */}
      {tab === "viewing" ? (
        <section className="mt-8 max-w-[760px] space-y-8">
          <div>
            <h2 className="text-[16px] font-medium text-[var(--fg)]">
              Export Read-Only Viewing Bundle
            </h2>
            <p className="mt-1 text-[14px] text-[var(--fg-muted)]">
              Contains <span className="font-mono">{"{ ownerPubKey, encPrivKey, viewingKey }"}</span> to decrypt incoming and outgoing notes with zero spend power (<span className="font-mono">spendingKey</span> is never included).
            </p>

            {keys ? (
              <div className="mt-4">
                <pre className="overflow-x-auto rounded-[8px] border border-[var(--border)] bg-[var(--bg-subtle)] p-3.5 font-mono text-[12px] text-[var(--fg)]">
                  {viewingBundleJson}
                </pre>
                <div className="mt-3 flex flex-wrap gap-2.5">
                  <button
                    type="button"
                    onClick={() => void copyText("viewing", viewingBundleJson)}
                    className="inline-flex h-9 cursor-pointer items-center gap-1.5 rounded-[8px] bg-[var(--cta-bg)] px-4 text-[13px] font-medium text-[var(--cta-fg)] hover:opacity-90"
                  >
                    <HugeiconsIcon
                      icon={copiedKey === "viewing" ? Tick02Icon : Copy01Icon}
                      size={13}
                      strokeWidth={1.75}
                      color="currentColor"
                      aria-hidden="true"
                    />
                    <span>{copiedKey === "viewing" ? "Copied" : "Copy Viewing Bundle"}</span>
                  </button>
                  <button
                    type="button"
                    onClick={() =>
                      triggerJsonDownload(
                        `zebracat-viewing-bundle-${keys.identityFingerprint}.json`,
                        viewingBundleJson
                      )
                    }
                    className="inline-flex h-9 cursor-pointer items-center gap-1.5 rounded-[8px] border border-[var(--border-strong)] px-4 text-[13px] font-medium text-[var(--fg)] hover:bg-[var(--bg-subtle)]"
                  >
                    <HugeiconsIcon icon={Download01Icon} size={13} strokeWidth={1.75} color="currentColor" aria-hidden="true" />
                    <span>Download JSON</span>
                  </button>
                </div>
              </div>
            ) : (
              <p className="mt-3 text-[13px] text-[var(--fg-muted)]">
                Connect and unlock your wallet on MetaMask Recovery or Dashboard to export your own Viewing Bundle.
              </p>
            )}
          </div>

          <div className="border-t border-[var(--border)] pt-8">
            <h2 className="text-[16px] font-medium text-[var(--fg)]">
              Read-Only Auditor Scanner
            </h2>
            <p className="mt-1 text-[13px] text-[var(--fg-muted)]">
              Paste any exported Viewing Bundle below to decrypt its incoming and outgoing ShieldedPool notes directly from QDay Aevum logs without any wallet connection.
            </p>
            <textarea
              rows={5}
              placeholder='{"version":1,"shieldedAddress":"zc1...","ownerPubKey":"...","encPrivKey":"0x...","viewingKey":"0x..."}'
              value={bundleInputJson}
              onChange={(e) => setBundleInputJson(e.target.value)}
              className="mt-3 w-full rounded-[8px] border border-[var(--border-strong)] bg-[var(--bg-elevated)] p-3 font-mono text-[12px] text-[var(--fg)] placeholder:text-[var(--fg-subtle)]"
            />
            <button
              type="button"
              onClick={() => void handleAuditViewingBundle()}
              disabled={isAuditing || !bundleInputJson.trim()}
              className="mt-3 inline-flex h-10 cursor-pointer items-center rounded-[8px] bg-[var(--cta-bg)] px-5 text-[14px] font-medium text-[var(--cta-fg)] hover:opacity-90 disabled:opacity-50"
            >
              {isAuditing ? "Scanning Logs…" : "Scan Read-Only History"}
            </button>

            {auditorError ? (
              <p className="mt-3 text-[13px] text-[var(--accent)]">{auditorError}</p>
            ) : null}
            {auditorStatus ? (
              <p className="mt-3 text-[13px] text-[var(--fg-muted)]">{auditorStatus}</p>
            ) : null}

            {auditorRows && auditorRows.length > 0 ? (
              <div className="mt-4 divide-y divide-[var(--border)] border-y border-[var(--border)]">
                {auditorRows.map((row) => (
                  <div
                    key={`${row.direction}-${row.leafIndex}`}
                    className="flex flex-col justify-between gap-2 py-3.5 sm:flex-row sm:items-center"
                  >
                    <div>
                      <p className="text-[14px] font-medium text-[var(--fg)]">
                        {row.direction === "incoming" ? "Incoming" : "Outgoing"} ·{" "}
                        <span className="font-mono tabular-nums">
                          {formatTusd8(row.note.amount)} tUSD8
                        </span>{" "}
                        ·{" "}
                        <span className="text-[12px] text-[var(--fg-muted)]">
                          {row.note.senderStatus === "verified" && row.note.senderAddress
                            ? `Verified Sender (${shortenShieldedAddress(row.note.senderAddress, 10, 6)})`
                            : row.note.senderStatus}
                        </span>
                      </p>
                      {row.note.memo ? (
                        <p className="mt-0.5 text-[12px] text-[var(--fg-muted)]">
                          Memo: {row.note.memo}
                        </p>
                      ) : null}
                    </div>
                    <a
                      href={explorerTxUrl(row.txHash)}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex items-center gap-1 font-mono text-[12px] text-[var(--fg-muted)] underline underline-offset-4 hover:text-[var(--fg)]"
                    >
                      <span>Leaf #{row.leafIndex}</span>
                      <HugeiconsIcon icon={Link01Icon} size={11} strokeWidth={1.7} color="currentColor" aria-hidden="true" />
                    </a>
                  </div>
                ))}
              </div>
            ) : null}
          </div>
        </section>
      ) : null}

      {/* Tab 4: Payment Receipt Verifier */}
      {tab === "receipt" ? (
        <section className="mt-8 max-w-[760px] space-y-5">
          <p className="text-[15px] leading-[1.6] text-[var(--fg-muted)]">
            Verify any exported Payment Receipt JSON independently: recomputes{" "}
            <span className="font-mono">Poseidon4(noteFields) == commitment</span>, validates the{" "}
            <span className="font-mono">Ed25519</span> sender signature, and checks{" "}
            <span className="font-mono">NewCommitment</span> existence via{" "}
            <span className="font-mono">eth_getLogs</span>.
          </p>

          <div className="flex flex-wrap items-center gap-3">
            <label className="inline-flex h-9 cursor-pointer items-center rounded-[8px] border border-[var(--border-strong)] px-3.5 text-[13px] font-medium text-[var(--fg)] hover:bg-[var(--bg-subtle)]">
              <span>Upload Receipt .json</span>
              <input
                type="file"
                accept="application/json,.json"
                onChange={(e) => void handleReceiptFileUpload(e)}
                className="sr-only"
              />
            </label>
          </div>

          <textarea
            rows={7}
            placeholder='{"version":1,"chainId":"44005","poolAddress":"0x...","txHash":"0x...","leafIndex":0,"commitment":"0x...","noteFields":{...}}'
            value={receiptInputJson}
            onChange={(e) => setReceiptInputJson(e.target.value)}
            className="w-full rounded-[8px] border border-[var(--border-strong)] bg-[var(--bg-elevated)] p-3 font-mono text-[12px] text-[var(--fg)] placeholder:text-[var(--fg-subtle)]"
          />

          <button
            type="button"
            onClick={() => void handleVerifyReceipt()}
            disabled={isVerifyingReceipt || !receiptInputJson.trim()}
            className="inline-flex h-10 cursor-pointer items-center rounded-[8px] bg-[var(--cta-bg)] px-5 text-[14px] font-medium text-[var(--cta-fg)] hover:opacity-90 disabled:opacity-50"
          >
            {isVerifyingReceipt ? "Checking On-Chain Logs…" : "Verify Payment Receipt"}
          </button>

          {receiptError ? (
            <p className="rounded-[8px] border border-[var(--accent-border)] bg-[var(--accent-soft)] px-4 py-3 text-[13px] text-[var(--fg)]">
              {receiptError}
            </p>
          ) : null}

          {receiptResult && parsedReceipt ? (
            <dl className="divide-y divide-[var(--border)] border-y border-[var(--border)]">
              <div className="grid grid-cols-1 gap-2 py-3 sm:grid-cols-12">
                <dt className="text-[13px] text-[var(--fg-muted)] sm:col-span-4">
                  Poseidon4 Commitment
                </dt>
                <dd className="text-[13px] font-medium text-[var(--fg)] sm:col-span-8">
                  {receiptResult.commitmentValid ? "Valid Match" : "Mismatch (Invalid Receipt)"}
                </dd>
              </div>
              <div className="grid grid-cols-1 gap-2 py-3 sm:grid-cols-12">
                <dt className="text-[13px] text-[var(--fg-muted)] sm:col-span-4">
                  On-Chain NewCommitment
                </dt>
                <dd className="text-[13px] font-medium text-[var(--fg)] sm:col-span-8">
                  {receiptResult.onChainMatch === true
                    ? `Confirmed at Leaf #${parsedReceipt.leafIndex}`
                    : receiptResult.onChainMatch === false
                      ? "Not found in scanned ShieldedPool logs"
                      : "Skipped (Poseidon4 check failed)"}
                </dd>
              </div>
              <div className="grid grid-cols-1 gap-2 py-3 sm:grid-cols-12">
                <dt className="text-[13px] text-[var(--fg-muted)] sm:col-span-4">
                  Sender Attribution
                </dt>
                <dd className="text-[13px] font-medium text-[var(--fg)] sm:col-span-8">
                  {receiptResult.senderStatus === "verified" && parsedReceipt.senderAddress
                    ? `Verified Sender (${shortenShieldedAddress(parsedReceipt.senderAddress, 14, 10)})`
                    : receiptResult.senderStatus === "tampered"
                      ? "Tampered Attribution"
                      : "Anonymous"}
                </dd>
              </div>
              <div className="grid grid-cols-1 gap-2 py-3 sm:grid-cols-12">
                <dt className="text-[13px] text-[var(--fg-muted)] sm:col-span-4">
                  Amount &amp; Memo
                </dt>
                <dd className="font-mono text-[13px] tabular-nums text-[var(--fg)] sm:col-span-8">
                  {formatTusd8(parsedReceipt.noteFields.amount)} tUSD8
                  {parsedReceipt.noteFields.memo ? ` — "${parsedReceipt.noteFields.memo}"` : ""}
                </dd>
              </div>
              <div className="grid grid-cols-1 gap-2 py-3 sm:grid-cols-12">
                <dt className="text-[13px] text-[var(--fg-muted)] sm:col-span-4">
                  Transaction
                </dt>
                <dd className="font-mono text-[13px] sm:col-span-8">
                  <a
                    href={explorerTxUrl(parsedReceipt.txHash)}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex items-center gap-1 underline underline-offset-4"
                  >
                    <span>{shortenHex(parsedReceipt.txHash)}</span>
                    <HugeiconsIcon icon={Link01Icon} size={12} strokeWidth={1.7} color="currentColor" aria-hidden="true" />
                  </a>
                </dd>
              </div>
            </dl>
          ) : null}
        </section>
      ) : null}
    </AppShell>
  );
}
