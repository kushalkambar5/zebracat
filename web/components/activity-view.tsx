"use client";

import { useMemo, useState } from "react";
import { HugeiconsIcon } from "@hugeicons/react";
import {
  ArrowDownLeft01Icon,
  ArrowUpRight01Icon,
  Copy01Icon,
  Download01Icon,
  Link01Icon,
  RefreshIcon,
  SentIcon,
  Shield02Icon,
  Tick02Icon,
} from "@hugeicons/core-free-icons";
import { useConnection } from "wagmi";
import { AppShell, useMounted } from "@/components/app-shell";
import { ConnectWalletButton } from "@/components/connect-wallet-button";
import { useShieldedWallet } from "@/components/shielded-wallet-provider";
import {
  filterActivityTransactions,
  type ActivityFilter,
  type ActivityTransaction,
  type ActivityType,
} from "@/lib/activity";
import { createPaymentReceipt, serializePaymentReceipt } from "@/lib/crypto";
import {
  explorerTxUrl,
  formatTusd8,
  shortenHex,
  shortenShieldedAddress,
} from "@/lib/format";
import type { ShieldedNoteRecord } from "@/lib/notes";
import { qdayAevum, SHIELDED_POOL_ADDRESS } from "@/lib/wagmi";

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

function getActivityIcon(type: ActivityType) {
  switch (type) {
    case "deposit":
      return Shield02Icon;
    case "sent":
      return SentIcon;
    case "received":
      return ArrowDownLeft01Icon;
    case "withdrawal":
      return ArrowUpRight01Icon;
    case "consolidate":
    case "self":
      return RefreshIcon;
  }
}

function formatSignedAmount(tx: ActivityTransaction): string {
  if (tx.amount === 0n) return "—";
  const formatted = `${formatTusd8(tx.amount)} tUSD8`;
  if (tx.balanceImpact === "in") return `+${formatted}`;
  if (tx.balanceImpact === "out") return `-${formatted}`;
  return formatted;
}

export function ActivityView() {
  const mounted = useMounted();
  const { isConnected } = useConnection();
  const {
    keys,
    transactions,
    isUnlocking,
    isSyncing,
    poolConfigured,
    unlockWithWallet,
    syncNow,
  } = useShieldedWallet();

  const [filter, setFilter] = useState<ActivityFilter>("all");
  const [copiedReceiptTx, setCopiedReceiptTx] = useState<string | null>(null);

  const filteredTransactions = useMemo(
    () => filterActivityTransactions(transactions, filter),
    [transactions, filter]
  );

  const counts = useMemo(
    () => ({
      all: transactions.length,
      deposit: transactions.filter((t) => t.type === "deposit").length,
      sent: transactions.filter((t) => t.type === "sent").length,
      received: transactions.filter((t) => t.type === "received").length,
      withdrawal: transactions.filter((t) => t.type === "withdrawal").length,
    }),
    [transactions]
  );

  function buildReceiptJson(note: ShieldedNoteRecord): string {
    const receipt = createPaymentReceipt({
      chainId: BigInt(qdayAevum.id),
      poolAddress: SHIELDED_POOL_ADDRESS,
      txHash: note.txHash,
      leafIndex: note.leafIndex,
      commitment: note.commitment,
      amount: note.amount,
      assetId: note.assetId,
      ownerPubKey: note.ownerPubKey,
      blinding: note.blinding,
      memo: note.memo,
      senderAddress: note.senderAddress,
      senderSig: note.senderSig,
    });
    return serializePaymentReceipt(receipt);
  }

  async function handleCopyReceipt(txHash: string, note: ShieldedNoteRecord) {
    try {
      await navigator.clipboard.writeText(buildReceiptJson(note));
      setCopiedReceiptTx(txHash);
      window.setTimeout(() => {
        setCopiedReceiptTx((cur) => (cur === txHash ? null : cur));
      }, 1800);
    } catch {
      // Ignore clipboard failures.
    }
  }

  function handleDownloadReceipt(note: ShieldedNoteRecord) {
    triggerJsonDownload(
      `zebracat-receipt-leaf-${note.leafIndex}.json`,
      buildReceiptJson(note)
    );
  }

  return (
    <AppShell title="Activity">
      {!mounted || !isConnected ? (
        <div>
          <p className="mb-3 text-[14px] text-[var(--fg-muted)]">
            Connect your wallet to view your activity.
          </p>
          <ConnectWalletButton />
        </div>
      ) : !keys ? (
        <div>
          <p className="mb-3 text-[14px] text-[var(--fg-muted)]">
            Unlock your private wallet to view your activity.
          </p>
          <button
            type="button"
            onClick={() => void unlockWithWallet()}
            disabled={isUnlocking}
            className="inline-flex h-10 cursor-pointer items-center justify-center rounded-[8px] bg-[var(--cta-bg)] px-5 text-[14px] font-medium text-[var(--cta-fg)] hover:opacity-90 disabled:opacity-70"
          >
            {isUnlocking ? "Confirm in wallet…" : "Unlock Wallet"}
          </button>
        </div>
      ) : (
        <div>
          <div className="flex flex-col justify-between gap-3 sm:flex-row sm:items-center sm:gap-4">
            <div
              role="tablist"
              aria-label="Filter activity"
              className="flex w-full max-w-full overflow-x-auto rounded-[8px] border border-[var(--border)] bg-[var(--bg-subtle)] p-0.5 sm:inline-flex sm:w-auto"
            >
              {(
                [
                  { id: "all", label: `All (${counts.all})` },
                  { id: "deposit", label: `Deposits (${counts.deposit})` },
                  { id: "sent", label: `Sent (${counts.sent})` },
                  { id: "received", label: `Received (${counts.received})` },
                  { id: "withdrawal", label: `Withdrawals (${counts.withdrawal})` },
                ] as const
              ).map((item) => (
                <button
                  key={item.id}
                  type="button"
                  role="tab"
                  aria-selected={filter === item.id}
                  onClick={() => setFilter(item.id)}
                  className={`h-8 shrink-0 cursor-pointer rounded-[6px] px-3 text-[12px] font-medium whitespace-nowrap transition-colors ${
                    filter === item.id
                      ? "bg-[var(--bg-elevated)] text-[var(--fg)] shadow-[0_1px_2px_rgba(0,0,0,0.08)]"
                      : "text-[var(--fg-muted)] hover:text-[var(--fg)]"
                  }`}
                >
                  {item.label}
                </button>
              ))}
            </div>

            <button
              type="button"
              onClick={() => void syncNow()}
              disabled={isSyncing || !poolConfigured}
              className="inline-flex h-9 shrink-0 self-start cursor-pointer items-center gap-1.5 rounded-[8px] border border-[var(--border-strong)] px-3.5 text-[13px] font-medium text-[var(--fg)] hover:bg-[var(--bg-subtle)] disabled:opacity-50 sm:self-auto"
            >
              <HugeiconsIcon icon={RefreshIcon} size={14} strokeWidth={1.7} color="currentColor" aria-hidden="true" />
              <span>{isSyncing ? "Refreshing…" : "Refresh"}</span>
            </button>
          </div>

          {filteredTransactions.length === 0 ? (
            <p className="mt-8 text-[14px] text-[var(--fg-muted)]">
              No transactions match this filter yet.
            </p>
          ) : (
            <div className="mt-6 divide-y divide-[var(--border)] border-y border-[var(--border)]">
              {filteredTransactions.map((tx) => {
                const isCopied = copiedReceiptTx === tx.txHash;
                const Icon = getActivityIcon(tx.type);
                const showSenderAttribution =
                  tx.type === "sent" || tx.type === "received" || tx.type === "self";

                return (
                  <article
                    key={tx.txHash}
                    className="flex flex-col justify-between gap-4 py-5 md:flex-row md:items-center"
                  >
                    <div className="flex min-w-0 items-start gap-3.5">
                      <div
                        className={`mt-0.5 flex h-9 w-9 shrink-0 items-center justify-center rounded-[8px] border ${
                          tx.balanceImpact === "in"
                            ? "border-[var(--border-strong)] bg-[var(--bg-subtle)] text-[var(--fg)]"
                            : "border-[var(--border)] bg-[var(--bg-subtle)] text-[var(--fg-muted)]"
                        }`}
                        aria-hidden="true"
                      >
                        <HugeiconsIcon
                          icon={Icon}
                          size={16}
                          strokeWidth={1.75}
                          color="currentColor"
                        />
                      </div>

                      <div className="min-w-0 space-y-1.5">
                        <div className="flex flex-wrap items-center gap-2">
                          <span className="text-[15px] font-medium text-[var(--fg)]">
                            {tx.headline}
                          </span>
                          <span className="rounded-[4px] border border-[var(--border)] bg-[var(--bg-subtle)] px-2 py-0.5 text-[11px] font-medium text-[var(--fg-muted)]">
                            {tx.badgeLabel}
                          </span>
                          {showSenderAttribution && tx.senderStatus ? (
                            <span
                              className={`rounded-[4px] border px-2 py-0.5 text-[11px] font-medium ${
                                tx.senderStatus === "verified"
                                  ? "border-[var(--border-strong)] bg-[var(--bg-subtle)] text-[var(--fg)]"
                                  : tx.senderStatus === "tampered"
                                    ? "border-[var(--accent-border)] bg-[var(--accent-soft)] text-[var(--accent)]"
                                    : "border-[var(--border)] text-[var(--fg-muted)]"
                              }`}
                            >
                              {tx.senderStatus === "verified" && tx.senderAddress
                                ? `Verified (${shortenShieldedAddress(tx.senderAddress, 10, 6)})`
                                : tx.senderStatus === "tampered"
                                  ? "Unverified"
                                  : "Private"}
                            </span>
                          ) : null}
                        </div>

                        <p className="text-[13px] text-[var(--fg-muted)]">
                          {tx.subtitle}
                        </p>

                        {tx.memo ? (
                          <p className="text-[13px] text-[var(--fg-muted)]">
                            Note: {tx.memo}
                          </p>
                        ) : null}

                        <p className="font-mono text-[12px] tabular-nums text-[var(--fg-subtle)]">
                          <a
                            href={explorerTxUrl(tx.txHash)}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="inline-flex items-center gap-1 underline decoration-[var(--border-strong)] underline-offset-4 hover:text-[var(--fg)]"
                          >
                            <span>{shortenHex(tx.txHash)}</span>
                            <HugeiconsIcon icon={Link01Icon} size={11} strokeWidth={1.7} color="currentColor" aria-hidden="true" />
                          </a>
                        </p>
                      </div>
                    </div>

                    <div className="flex flex-wrap items-center justify-between gap-2 pl-12 md:flex-col md:items-end md:justify-start md:gap-2 md:pl-0">
                      <span
                        className={`font-mono text-[15px] font-medium tabular-nums ${
                          tx.balanceImpact === "in"
                            ? "text-[var(--fg)]"
                            : "text-[var(--fg-muted)]"
                        }`}
                      >
                        {formatSignedAmount(tx)}
                      </span>

                      {tx.receiptNote ? (
                        <div className="flex flex-wrap items-center gap-2">
                          <button
                            type="button"
                            onClick={() => void handleCopyReceipt(tx.txHash, tx.receiptNote!)}
                            className="inline-flex h-8 cursor-pointer items-center gap-1.5 rounded-[6px] border border-[var(--border)] bg-[var(--bg-subtle)] px-2.5 text-[12px] font-medium text-[var(--fg)] hover:border-[var(--border-strong)]"
                          >
                            <HugeiconsIcon
                              icon={isCopied ? Tick02Icon : Copy01Icon}
                              size={13}
                              strokeWidth={1.75}
                              color="currentColor"
                              aria-hidden="true"
                            />
                            <span>{isCopied ? "Receipt Copied" : "Copy Receipt"}</span>
                          </button>

                          <button
                            type="button"
                            onClick={() => handleDownloadReceipt(tx.receiptNote!)}
                            className="inline-flex h-8 cursor-pointer items-center gap-1.5 rounded-[6px] border border-[var(--border)] px-2.5 text-[12px] font-medium text-[var(--fg-muted)] hover:border-[var(--border-strong)] hover:text-[var(--fg)]"
                          >
                            <HugeiconsIcon icon={Download01Icon} size={13} strokeWidth={1.75} color="currentColor" aria-hidden="true" />
                            <span>Download Receipt</span>
                          </button>
                        </div>
                      ) : (
                        <a
                          href={explorerTxUrl(tx.txHash)}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="inline-flex h-8 items-center gap-1.5 rounded-[6px] border border-[var(--border)] px-2.5 text-[12px] font-medium text-[var(--fg-muted)] hover:border-[var(--border-strong)] hover:text-[var(--fg)]"
                        >
                          <span>View on Explorer</span>
                          <HugeiconsIcon icon={Link01Icon} size={12} strokeWidth={1.75} color="currentColor" aria-hidden="true" />
                        </a>
                      )}
                    </div>
                  </article>
                );
              })}
            </div>
          )}
        </div>
      )}
    </AppShell>
  );
}
