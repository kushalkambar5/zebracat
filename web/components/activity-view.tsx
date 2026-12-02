"use client";

import { useMemo, useState } from "react";
import { HugeiconsIcon } from "@hugeicons/react";
import {
  Copy01Icon,
  Download01Icon,
  Link01Icon,
  RefreshIcon,
  Tick02Icon,
} from "@hugeicons/core-free-icons";
import { useConnection } from "wagmi";
import { AppShell, useMounted } from "@/components/app-shell";
import { ConnectWalletButton } from "@/components/connect-wallet-button";
import { useShieldedWallet } from "@/components/shielded-wallet-provider";
import { createPaymentReceipt, serializePaymentReceipt } from "@/lib/crypto";
import {
  explorerTxUrl,
  formatTusd8,
  shortenHex,
  shortenShieldedAddress,
} from "@/lib/format";
import type { ShieldedNoteRecord } from "@/lib/notes";
import { qdayAevum, SHIELDED_POOL_ADDRESS } from "@/lib/wagmi";

type ActivityFilter = "all" | "incoming" | "outgoing";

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

export function ActivityView() {
  const mounted = useMounted();
  const { isConnected } = useConnection();
  const {
    keys,
    notes,
    isUnlocking,
    isSyncing,
    rejectedMalformed,
    poolConfigured,
    unlockWithWallet,
    syncNow,
  } = useShieldedWallet();

  const [filter, setFilter] = useState<ActivityFilter>("all");
  const [copiedReceiptId, setCopiedReceiptId] = useState<string | null>(null);

  const filteredNotes = useMemo(() => {
    const sorted = [...notes].sort(
      (a, b) => Number(b.blockNumber - a.blockNumber) || b.leafIndex - a.leafIndex
    );
    if (filter === "all") return sorted;
    return sorted.filter((n) => n.direction === filter);
  }, [notes, filter]);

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

  async function handleCopyReceipt(note: ShieldedNoteRecord) {
    try {
      await navigator.clipboard.writeText(buildReceiptJson(note));
      setCopiedReceiptId(note.id);
      window.setTimeout(() => {
        setCopiedReceiptId((cur) => (cur === note.id ? null : cur));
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
    <AppShell
      title="Shielded Activity Ledger"
      description="All notes are decrypted locally from QDay Aevum events via eth_getLogs, verified against Poseidon4(note) == commitment, and attributed using Ed25519 sender signatures."
    >
      {!mounted || !isConnected ? (
        <div>
          <p className="mb-3 text-[14px] text-[var(--fg-muted)]">
            Connect your wallet to decrypt your shielded transaction history.
          </p>
          <ConnectWalletButton />
        </div>
      ) : !keys ? (
        <div>
          <p className="mb-3 text-[14px] text-[var(--fg-muted)]">
            Unlock your shielded identity via one EIP-191 signature to scan and decrypt your notes.
          </p>
          <button
            type="button"
            onClick={() => void unlockWithWallet()}
            disabled={isUnlocking}
            className="inline-flex h-10 cursor-pointer items-center justify-center rounded-[8px] bg-[var(--cta-bg)] px-5 text-[14px] font-medium text-[var(--cta-fg)] hover:opacity-90 disabled:opacity-70"
          >
            {isUnlocking ? "Waiting for MetaMask…" : "Unlock Shielded Identity"}
          </button>
        </div>
      ) : (
        <div>
          <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-center">
            <div
              role="tablist"
              aria-label="Filter activity"
              className="inline-flex self-start rounded-[8px] border border-[var(--border)] bg-[var(--bg-subtle)] p-0.5"
            >
              {(
                [
                  { id: "all", label: `All (${notes.length})` },
                  {
                    id: "incoming",
                    label: `Received (${notes.filter((n) => n.direction === "incoming").length})`,
                  },
                  {
                    id: "outgoing",
                    label: `Sent (${notes.filter((n) => n.direction === "outgoing").length})`,
                  },
                ] as const
              ).map((item) => (
                <button
                  key={item.id}
                  type="button"
                  role="tab"
                  aria-selected={filter === item.id}
                  onClick={() => setFilter(item.id)}
                  className={`h-8 cursor-pointer rounded-[6px] px-3 text-[12px] font-medium transition-colors ${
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
              className="inline-flex h-9 self-start cursor-pointer items-center gap-1.5 rounded-[8px] border border-[var(--border-strong)] px-3.5 text-[13px] font-medium text-[var(--fg)] hover:bg-[var(--bg-subtle)] disabled:opacity-50 sm:self-auto"
            >
              <HugeiconsIcon icon={RefreshIcon} size={14} strokeWidth={1.7} color="currentColor" aria-hidden="true" />
              <span>{isSyncing ? "Syncing…" : "Sync Logs"}</span>
            </button>
          </div>

          {rejectedMalformed > 0 ? (
            <p className="mt-4 rounded-[8px] border border-[var(--accent-border)] bg-[var(--accent-soft)] px-4 py-3 text-[13px] text-[var(--fg)]">
              Rejected {rejectedMalformed} malformed event payload
              {rejectedMalformed > 1 ? "s" : ""} where decrypted Poseidon4(note) did not match the on-chain commitment.
            </p>
          ) : null}

          {filteredNotes.length === 0 ? (
            <p className="mt-8 text-[14px] text-[var(--fg-muted)]">
              No decrypted shielded notes match this filter yet.
            </p>
          ) : (
            <div className="mt-6 divide-y divide-[var(--border)] border-y border-[var(--border)]">
              {filteredNotes.map((note) => {
                const isCopied = copiedReceiptId === note.id;
                return (
                  <article
                    key={note.id}
                    className="flex flex-col justify-between gap-4 py-5 md:flex-row md:items-center"
                  >
                    <div className="space-y-1.5">
                      <div className="flex flex-wrap items-center gap-2.5">
                        <span className="text-[15px] font-medium text-[var(--fg)]">
                          {note.direction === "incoming" ? "Received" : "Sent"}
                        </span>
                        <span className="font-mono text-[15px] font-medium tabular-nums text-[var(--fg)]">
                          {formatTusd8(note.amount)} tUSD8
                        </span>
                        <span
                          className={`rounded-[4px] border px-2 py-0.5 text-[11px] font-medium ${
                            note.senderStatus === "verified"
                              ? "border-[var(--border-strong)] bg-[var(--bg-subtle)] text-[var(--fg)]"
                              : note.senderStatus === "tampered"
                                ? "border-[var(--accent-border)] bg-[var(--accent-soft)] text-[var(--accent)]"
                                : "border-[var(--border)] text-[var(--fg-muted)]"
                          }`}
                        >
                          {note.senderStatus === "verified" && note.senderAddress
                            ? `Verified Sender (${shortenShieldedAddress(note.senderAddress, 10, 6)})`
                            : note.senderStatus === "tampered"
                              ? "Tampered Attribution"
                              : "Anonymous"}
                        </span>
                        {note.direction === "incoming" ? (
                          <span className="text-[12px] text-[var(--fg-muted)]">
                            {note.spent ? "Spent" : note.spendable ? "Spendable" : "Zero Note"}
                          </span>
                        ) : null}
                      </div>

                      {note.memo ? (
                        <p className="text-[13px] text-[var(--fg-muted)]">
                          Memo: {note.memo}
                        </p>
                      ) : null}

                      <p className="font-mono text-[12px] tabular-nums text-[var(--fg-subtle)]">
                        Leaf #{note.leafIndex} · Block {note.blockNumber.toString()} ·{" "}
                        <a
                          href={explorerTxUrl(note.txHash)}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="inline-flex items-center gap-1 underline decoration-[var(--border-strong)] underline-offset-4 hover:text-[var(--fg)]"
                        >
                          <span>{shortenHex(note.txHash)}</span>
                          <HugeiconsIcon icon={Link01Icon} size={11} strokeWidth={1.7} color="currentColor" aria-hidden="true" />
                        </a>
                      </p>
                    </div>

                    <div className="flex flex-wrap items-center gap-2">
                      <button
                        type="button"
                        onClick={() => void handleCopyReceipt(note)}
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
                        onClick={() => handleDownloadReceipt(note)}
                        className="inline-flex h-8 cursor-pointer items-center gap-1.5 rounded-[6px] border border-[var(--border)] px-2.5 text-[12px] font-medium text-[var(--fg-muted)] hover:border-[var(--border-strong)] hover:text-[var(--fg)]"
                      >
                        <HugeiconsIcon icon={Download01Icon} size={13} strokeWidth={1.75} color="currentColor" aria-hidden="true" />
                        <span>Download JSON</span>
                      </button>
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
