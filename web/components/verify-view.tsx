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
    spentNullifiers,
    shieldedBalance,
    lastSyncedBlock,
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
      "Local data cleared. Click Restore Wallet to sign in again and reload your balance."
    );
  }

  async function handleRecoverWithMetaMask() {
    setRecoveryNotice(null);
    const derived = await unlockWithWallet();
    if (derived) {
      setRecoveryNotice(
        `Wallet restored (${shortenShieldedAddress(derived.shieldedAddress, 14, 10)}).`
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
    setBackupMessage("Backup file downloaded.");
  }

  async function handleCopyEncryptedBackup() {
    if (!keys) return;
    setBackupError(null);
    const json = await exportEncryptedBackup({
      keys,
      payload: { notes, spentNullifiers },
    });
    await copyText("backup", json);
    setBackupMessage("Backup copied to clipboard.");
  }

  async function handleImportEncryptedBackup() {
    if (!keys) {
      setBackupError("Unlock your wallet first to restore a backup.");
      return;
    }
    setBackupError(null);
    setBackupMessage(null);
    try {
      const restored = await importEncryptedBackup(keys.backupEncKey, backupImportJson);
      if (restored.ownerPubKey !== keys.ownerPubKey) {
        throw new Error("This backup belongs to a different wallet.");
      }
      await restoreFromBackupSession(
        keys,
        restored.payload.notes,
        restored.payload.spentNullifiers
      );
      setBackupMessage("Wallet restored from backup.");
    } catch (err) {
      setBackupError(err instanceof Error ? err.message : "Could not restore backup.");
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
      setAuditorError("Private wallet service is not configured yet.");
      return;
    }

    setIsAuditing(true);
    try {
      const bundle = parseViewingBundle(bundleInputJson);
      const publicClient = createAevumPublicClient();
      const adapter = createViemSyncAdapter(publicClient, SHIELDED_POOL_ADDRESS);
      const head = await adapter.getBlockNumber();
      setAuditorStatus("Loading transaction history…");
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
        `Found ${matches.length} transaction${matches.length === 1 ? "" : "s"} for ${shortenShieldedAddress(bundle.shieldedAddress, 14, 10)}.`
      );
    } catch (err) {
      setAuditorError(err instanceof Error ? err.message : "Could not load view-only history.");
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
    <AppShell title="Verify & Backup">
      <div
        role="tablist"
        aria-label="Tools"
        className="grid w-full grid-cols-2 gap-1 rounded-[10px] border border-[var(--border)] bg-[var(--bg-subtle)] p-1 sm:inline-flex sm:w-auto"
      >
        {(
          [
            { id: "recovery", label: "Recovery" },
            { id: "backup", label: "Backup" },
            { id: "viewing", label: "View-Only Access" },
            { id: "receipt", label: "Verify Receipt" },
          ] as const
        ).map((item) => (
          <button
            key={item.id}
            type="button"
            role="tab"
            aria-selected={tab === item.id}
            onClick={() => setTab(item.id)}
            className={`h-9 cursor-pointer rounded-[6px] px-3 text-[13px] font-medium whitespace-nowrap transition-colors sm:px-3.5 ${
              tab === item.id
                ? "bg-[var(--bg-elevated)] text-[var(--fg)] shadow-[0_1px_2px_rgba(0,0,0,0.08)] dark:shadow-[0_0_0_1px_rgba(255,255,255,0.12)]"
                : "text-[var(--fg-muted)] hover:text-[var(--fg)]"
            }`}
          >
            {item.label}
          </button>
        ))}
      </div>

      {/* Tab 1: Recovery */}
      {tab === "recovery" ? (
        <section className="mt-8 max-w-[720px] space-y-6">
          <p className="text-[15px] leading-[1.6] text-[var(--fg-muted)]">
            Restore your private wallet and balance on any device with your connected wallet.
          </p>

          <dl className="divide-y divide-[var(--border)] border-y border-[var(--border)]">
            <div className="grid grid-cols-1 gap-2 py-3.5 sm:grid-cols-12">
              <dt className="text-[13px] text-[var(--fg-muted)] sm:col-span-4">
                Private Address
              </dt>
              <dd className="font-mono text-[13px] text-[var(--fg)] sm:col-span-8">
                {keys ? shortenShieldedAddress(keys.shieldedAddress, 18, 12) : "Locked"}
              </dd>
            </div>
            <div className="grid grid-cols-1 gap-2 py-3.5 sm:grid-cols-12">
              <dt className="text-[13px] text-[var(--fg-muted)] sm:col-span-4">
                Private Balance
              </dt>
              <dd className="font-mono text-[13px] tabular-nums text-[var(--fg)] sm:col-span-8">
                {keys ? `${formatTusd8(shieldedBalance)} tUSD8` : "—"}
              </dd>
            </div>
            <div className="grid grid-cols-1 gap-2 py-3.5 sm:grid-cols-12">
              <dt className="text-[13px] text-[var(--fg-muted)] sm:col-span-4">
                Status
              </dt>
              <dd className="text-[13px] text-[var(--fg)] sm:col-span-8">
                {lastSyncedBlock !== null ? "Synced" : "Not synced"}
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
                Clear Local Data
              </button>
              <button
                type="button"
                onClick={() => void handleRecoverWithMetaMask()}
                disabled={isUnlocking || isSyncing}
                className="inline-flex h-10 cursor-pointer items-center rounded-[8px] bg-[var(--cta-bg)] px-5 text-[14px] font-medium text-[var(--cta-fg)] hover:opacity-90 disabled:opacity-60"
              >
                {isUnlocking || isSyncing ? "Restoring…" : "Restore Wallet"}
              </button>
            </div>
          )}
        </section>
      ) : null}

      {/* Tab 2: Backup */}
      {tab === "backup" ? (
        <section className="mt-8 max-w-[720px] space-y-6">
          <p className="text-[15px] leading-[1.6] text-[var(--fg-muted)]">
            Save a backup of your private wallet or restore from an existing backup file.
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
              {isUnlocking ? "Confirm in wallet…" : "Unlock Wallet"}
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
                  <span>Download Backup</span>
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
                  <span>{copiedKey === "backup" ? "Copied" : "Copy Backup"}</span>
                </button>
              </div>

              <div className="border-t border-[var(--border)] pt-6">
                <label
                  htmlFor="import-backup-json"
                  className="block text-[13px] font-medium text-[var(--fg)]"
                >
                  Restore from Backup
                </label>
                <textarea
                  id="import-backup-json"
                  rows={5}
                  placeholder="Paste your backup here…"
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
                  Restore Backup
                </button>
              </div>
            </div>
          )}
        </section>
      ) : null}

      {/* Tab 3: View-Only Access */}
      {tab === "viewing" ? (
        <section className="mt-8 max-w-[760px] space-y-8">
          <div>
            <h2 className="text-[16px] font-medium text-[var(--fg)]">
              Share View-Only Access
            </h2>
            <p className="mt-1 text-[14px] text-[var(--fg-muted)]">
              Allow someone to view your transaction history without being able to spend your funds.
            </p>

            {keys ? (
              <div className="mt-4 min-w-0">
                <pre className="max-w-full overflow-x-auto rounded-[8px] border border-[var(--border)] bg-[var(--bg-subtle)] p-3.5 font-mono text-[12px] text-[var(--fg)]">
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
                    <span>{copiedKey === "viewing" ? "Copied" : "Copy View-Only Key"}</span>
                  </button>
                  <button
                    type="button"
                    onClick={() =>
                      triggerJsonDownload(
                        `zebracat-view-only-${keys.identityFingerprint}.json`,
                        viewingBundleJson
                      )
                    }
                    className="inline-flex h-9 cursor-pointer items-center gap-1.5 rounded-[8px] border border-[var(--border-strong)] px-4 text-[13px] font-medium text-[var(--fg)] hover:bg-[var(--bg-subtle)]"
                  >
                    <HugeiconsIcon icon={Download01Icon} size={13} strokeWidth={1.75} color="currentColor" aria-hidden="true" />
                    <span>Download</span>
                  </button>
                </div>
              </div>
            ) : (
              <p className="mt-3 text-[13px] text-[var(--fg-muted)]">
                Unlock your wallet to export a view-only key.
              </p>
            )}
          </div>

          <div className="border-t border-[var(--border)] pt-8">
            <h2 className="text-[16px] font-medium text-[var(--fg)]">
              Inspect View-Only History
            </h2>
            <p className="mt-1 text-[13px] text-[var(--fg-muted)]">
              Paste a view-only key below to inspect its transaction history.
            </p>
            <textarea
              rows={5}
              placeholder="Paste view-only key here…"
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
              {isAuditing ? "Loading…" : "View History"}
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
                        {row.direction === "incoming" ? "Received" : "Sent"} ·{" "}
                        <span className="font-mono tabular-nums">
                          {formatTusd8(row.note.amount)} tUSD8
                        </span>{" "}
                        ·{" "}
                        <span className="text-[12px] text-[var(--fg-muted)]">
                          {row.note.senderStatus === "verified" && row.note.senderAddress
                            ? `Verified (${shortenShieldedAddress(row.note.senderAddress, 10, 6)})`
                            : row.note.senderStatus === "tampered"
                              ? "Unverified"
                              : "Private"}
                        </span>
                      </p>
                      {row.note.memo ? (
                        <p className="mt-0.5 text-[12px] text-[var(--fg-muted)]">
                          Note: {row.note.memo}
                        </p>
                      ) : null}
                    </div>
                    <a
                      href={explorerTxUrl(row.txHash)}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex items-center gap-1 font-mono text-[12px] text-[var(--fg-muted)] underline underline-offset-4 hover:text-[var(--fg)]"
                    >
                      <span>{shortenHex(row.txHash)}</span>
                      <HugeiconsIcon icon={Link01Icon} size={11} strokeWidth={1.7} color="currentColor" aria-hidden="true" />
                    </a>
                  </div>
                ))}
              </div>
            ) : null}
          </div>
        </section>
      ) : null}

      {/* Tab 4: Verify Receipt */}
      {tab === "receipt" ? (
        <section className="mt-8 max-w-[760px] space-y-5">
          <p className="text-[15px] leading-[1.6] text-[var(--fg-muted)]">
            Upload or paste a payment receipt to confirm it is valid.
          </p>

          <div className="flex flex-wrap items-center gap-3">
            <label className="inline-flex h-9 cursor-pointer items-center rounded-[8px] border border-[var(--border-strong)] px-3.5 text-[13px] font-medium text-[var(--fg)] hover:bg-[var(--bg-subtle)]">
              <span>Upload Receipt</span>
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
            placeholder="Paste payment receipt here…"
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
            {isVerifyingReceipt ? "Verifying…" : "Verify Receipt"}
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
                  Receipt Authenticity
                </dt>
                <dd className="text-[13px] font-medium text-[var(--fg)] sm:col-span-8">
                  {receiptResult.commitmentValid ? "Valid" : "Invalid"}
                </dd>
              </div>
              <div className="grid grid-cols-1 gap-2 py-3 sm:grid-cols-12">
                <dt className="text-[13px] text-[var(--fg-muted)] sm:col-span-4">
                  Network Confirmation
                </dt>
                <dd className="text-[13px] font-medium text-[var(--fg)] sm:col-span-8">
                  {receiptResult.onChainMatch === true
                    ? "Confirmed"
                    : receiptResult.onChainMatch === false
                      ? "Not found"
                      : "Not checked"}
                </dd>
              </div>
              <div className="grid grid-cols-1 gap-2 py-3 sm:grid-cols-12">
                <dt className="text-[13px] text-[var(--fg-muted)] sm:col-span-4">
                  Sender
                </dt>
                <dd className="text-[13px] font-medium text-[var(--fg)] sm:col-span-8">
                  {receiptResult.senderStatus === "verified" && parsedReceipt.senderAddress
                    ? `Verified (${shortenShieldedAddress(parsedReceipt.senderAddress, 14, 10)})`
                    : receiptResult.senderStatus === "tampered"
                      ? "Unverified"
                      : "Private"}
                </dd>
              </div>
              <div className="grid grid-cols-1 gap-2 py-3 sm:grid-cols-12">
                <dt className="text-[13px] text-[var(--fg-muted)] sm:col-span-4">
                  Amount &amp; Note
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
