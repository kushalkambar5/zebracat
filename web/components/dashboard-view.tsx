"use client";

import { useState } from "react";
import Link from "next/link";
import { HugeiconsIcon } from "@hugeicons/react";
import {
  Copy01Icon,
  Link01Icon,
  RefreshIcon,
  Tick02Icon,
} from "@hugeicons/core-free-icons";
import { useBalance, useConnection, useReadContract } from "wagmi";
import { AppShell, useMounted } from "@/components/app-shell";
import { ConnectWalletButton } from "@/components/connect-wallet-button";
import { useShieldedWallet } from "@/components/shielded-wallet-provider";
import {
  explorerTxUrl,
  formatTqday,
  formatTusd8,
  shortenHex,
  shortenShieldedAddress,
} from "@/lib/format";
import { ERC20_ABI, qdayAevum, TUSD8_ADDRESS } from "@/lib/wagmi";

export function DashboardView() {
  const mounted = useMounted();
  const { address, isConnected } = useConnection();
  const {
    keys,
    transactions,
    shieldedBalance,
    rootParityOk,
    isUnlocking,
    isSyncing,
    syncProgress,
    error,
    poolConfigured,
    unlockWithWallet,
    syncNow,
    lockIdentity,
  } = useShieldedWallet();

  const [copiedAddr, setCopiedAddr] = useState(false);

  const { data: tqdayBalance } = useBalance({
    address,
    chainId: qdayAevum.id,
    query: { enabled: mounted && isConnected && Boolean(address) },
  });

  const { data: walletTusd8 } = useReadContract({
    address: TUSD8_ADDRESS,
    abi: ERC20_ABI,
    functionName: "balanceOf",
    args: address ? [address] : undefined,
    chainId: qdayAevum.id,
    query: { enabled: mounted && isConnected && Boolean(address) },
  });

  async function handleCopyShielded() {
    if (!keys) return;
    try {
      await navigator.clipboard.writeText(keys.shieldedAddress);
      setCopiedAddr(true);
      window.setTimeout(() => setCopiedAddr(false), 1800);
    } catch {
      // Ignore clipboard failures.
    }
  }

  const recentTransactions = transactions.slice(0, 5);

  const syncStageText = syncProgress ? "Updating balance…" : null;

  return (
    <AppShell title="Private Wallet">
      {/* Open balance strip with hairline dividers */}
      <section aria-label="Balances" className="grid grid-cols-1 divide-y divide-[var(--border)] border-y border-[var(--border)] md:grid-cols-3 md:divide-x md:divide-y-0">
        <div className="py-5 sm:py-6 md:pr-8">
          <p className="text-[13px] font-medium text-[var(--fg-muted)]">
            Private Balance
          </p>
          <p className="mt-1.5 font-mono text-[24px] font-medium tabular-nums tracking-[-0.02em] text-[var(--fg)] sm:mt-2 sm:text-[28px]">
            {keys ? `${formatTusd8(shieldedBalance)} tUSD8` : "Locked"}
          </p>
          <p className="mt-1 text-[13px] text-[var(--fg-muted)]">
            {keys ? "Ready to send" : "Unlock to view"}
          </p>
        </div>

        <div className="py-5 sm:py-6 md:px-8">
          <p className="text-[13px] font-medium text-[var(--fg-muted)]">
            Wallet Balance
          </p>
          <p className="mt-1.5 font-mono text-[24px] font-medium tabular-nums tracking-[-0.02em] text-[var(--fg)] sm:mt-2 sm:text-[28px]">
            {mounted && isConnected && walletTusd8 !== undefined
              ? `${formatTusd8(walletTusd8)} tUSD8`
              : "—"}
          </p>
          <p className="mt-1 text-[13px] text-[var(--fg-muted)]">
            Available to deposit
          </p>
        </div>

        <div className="py-5 sm:py-6 md:pl-8">
          <p className="text-[13px] font-medium text-[var(--fg-muted)]">
            Gas Balance (tQDAY)
          </p>
          <p className="mt-1.5 font-mono text-[24px] font-medium tabular-nums tracking-[-0.02em] text-[var(--fg)] sm:mt-2 sm:text-[28px]">
            {mounted && isConnected && tqdayBalance
              ? `${formatTqday(tqdayBalance.value)} tQDAY`
              : "—"}
          </p>
          <p className="mt-1 text-[13px] text-[var(--fg-muted)]">
            <a
              href="https://faucet.qday.info/en"
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center gap-1 underline decoration-[var(--border-strong)] underline-offset-4 hover:text-[var(--fg)]"
            >
              <span>Get test tokens on QDay Faucet</span>
              <HugeiconsIcon icon={Link01Icon} size={12} strokeWidth={1.7} color="currentColor" aria-hidden="true" />
            </a>
          </p>
        </div>
      </section>

      {/* Primary action links */}
      <div className="mt-6 grid grid-cols-2 gap-2.5 sm:mt-8 sm:flex sm:flex-wrap sm:items-center sm:gap-3">
        <Link
          href="/send"
          className="col-span-2 inline-flex h-10 items-center justify-center rounded-[8px] bg-[var(--cta-bg)] px-5 text-[14px] font-medium text-[var(--cta-fg)] transition-opacity duration-150 hover:opacity-90 sm:col-span-1"
        >
          Deposit / Send / Withdraw
        </Link>
        <Link
          href="/receive"
          className="inline-flex h-10 items-center justify-center rounded-[8px] border border-[var(--border-strong)] px-4 text-[14px] font-medium text-[var(--fg)] transition-colors duration-150 hover:bg-[var(--bg-subtle)]"
        >
          Receive
        </Link>
        <Link
          href="/activity"
          className="inline-flex h-10 items-center justify-center rounded-[8px] border border-[var(--border)] px-4 text-[14px] font-medium text-[var(--fg-muted)] transition-colors duration-150 hover:border-[var(--border-strong)] hover:text-[var(--fg)]"
        >
          Activity
        </Link>
        <Link
          href="/verify"
          className="col-span-2 inline-flex h-10 items-center justify-center rounded-[8px] border border-[var(--border)] px-4 text-[14px] font-medium text-[var(--fg-muted)] transition-colors duration-150 hover:border-[var(--border-strong)] hover:text-[var(--fg)] sm:col-span-1"
        >
          Verify &amp; Backup
        </Link>
      </div>

      {!poolConfigured ? (
        <div className="mt-8 rounded-[10px] border border-[var(--border-strong)] bg-[var(--bg-subtle)] px-5 py-4">
          <p className="text-[14px] font-medium text-[var(--fg)]">
            Private wallet service is not configured yet.
          </p>
        </div>
      ) : null}

      {error ? (
        <div className="mt-6 rounded-[10px] border border-[var(--accent-border)] bg-[var(--accent-soft)] px-5 py-3.5 text-[14px] text-[var(--fg)]">
          {error}
        </div>
      ) : null}

      {/* Private Account Section */}
      <section className="mt-10 border-t border-[var(--border)] pt-8">
        <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-center">
          <div>
            <h2 className="text-[18px] font-medium tracking-[-0.015em] text-[var(--fg)]">
              Private Account
            </h2>
          </div>

          {!mounted || !isConnected ? (
            <ConnectWalletButton />
          ) : !keys ? (
            <button
              type="button"
              onClick={() => void unlockWithWallet()}
              disabled={isUnlocking}
              className="inline-flex h-10 shrink-0 cursor-pointer items-center justify-center rounded-[8px] bg-[var(--cta-bg)] px-5 text-[14px] font-medium text-[var(--cta-fg)] transition-opacity duration-150 hover:opacity-90 disabled:cursor-wait disabled:opacity-70"
            >
              {isUnlocking ? "Confirm in wallet…" : "Unlock Wallet"}
            </button>
          ) : (
            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={() => void syncNow()}
                disabled={isSyncing || !poolConfigured}
                className="inline-flex h-9 cursor-pointer items-center gap-1.5 rounded-[8px] border border-[var(--border-strong)] px-3.5 text-[13px] font-medium text-[var(--fg)] transition-colors duration-150 hover:bg-[var(--bg-subtle)] disabled:cursor-not-allowed disabled:opacity-50"
              >
                <HugeiconsIcon icon={RefreshIcon} size={14} strokeWidth={1.7} color="currentColor" aria-hidden="true" />
                <span>{isSyncing ? "Refreshing…" : "Refresh"}</span>
              </button>
              <button
                type="button"
                onClick={lockIdentity}
                className="inline-flex h-9 cursor-pointer items-center rounded-[8px] border border-[var(--border)] px-3.5 text-[13px] font-medium text-[var(--fg-muted)] transition-colors duration-150 hover:border-[var(--border-strong)] hover:text-[var(--fg)]"
              >
                Lock
              </button>
            </div>
          )}
        </div>

        {keys ? (
          <dl className="mt-6 divide-y divide-[var(--border)] border-y border-[var(--border)]">
            <div className="grid grid-cols-1 gap-2 py-3.5 sm:grid-cols-12 sm:items-center">
              <dt className="text-[13px] font-medium text-[var(--fg-muted)] sm:col-span-4">
                Private Address
              </dt>
              <dd className="flex min-w-0 flex-col items-start gap-2 sm:col-span-8 sm:flex-row sm:items-center sm:justify-between sm:gap-3">
                <span className="font-mono text-[13px] break-all text-[var(--fg)]">
                  {shortenShieldedAddress(keys.shieldedAddress, 22, 16)}
                </span>
                <button
                  type="button"
                  onClick={handleCopyShielded}
                  className="inline-flex h-8 shrink-0 cursor-pointer items-center gap-1.5 rounded-[6px] border border-[var(--border)] bg-[var(--bg-subtle)] px-2.5 text-[12px] font-medium text-[var(--fg)] hover:border-[var(--border-strong)]"
                >
                  <HugeiconsIcon
                    icon={copiedAddr ? Tick02Icon : Copy01Icon}
                    size={13}
                    strokeWidth={1.75}
                    color="currentColor"
                    aria-hidden="true"
                  />
                  <span>{copiedAddr ? "Copied" : "Copy"}</span>
                </button>
              </dd>
            </div>

            <div className="grid grid-cols-1 gap-2 py-3.5 sm:grid-cols-12 sm:items-center">
              <dt className="text-[13px] font-medium text-[var(--fg-muted)] sm:col-span-4">
                Verification Code
              </dt>
              <dd className="font-mono text-[13px] tabular-nums text-[var(--fg)] sm:col-span-8">
                {keys.identityFingerprint}
              </dd>
            </div>

            <div className="grid grid-cols-1 gap-2 py-3.5 sm:grid-cols-12 sm:items-center">
              <dt className="text-[13px] font-medium text-[var(--fg-muted)] sm:col-span-4">
                Status
              </dt>
              <dd className="text-[13px] text-[var(--fg)] sm:col-span-8">
                {syncStageText ? (
                  <span>{syncStageText}</span>
                ) : !poolConfigured ? (
                  <span className="text-[var(--fg-muted)]">Not connected</span>
                ) : (
                  <span>{rootParityOk ? "Up to date" : "Syncing…"}</span>
                )}
              </dd>
            </div>
          </dl>
        ) : null}
      </section>

      {/* Recent Activity */}
      <section className="mt-10 border-t border-[var(--border)] pt-8">
        <div className="flex items-center justify-between">
          <h2 className="text-[18px] font-medium tracking-[-0.015em] text-[var(--fg)]">
            Recent Activity
          </h2>
          <Link
            href="/activity"
            className="text-[13px] font-medium text-[var(--fg-muted)] underline decoration-[var(--border-strong)] underline-offset-4 hover:text-[var(--fg)]"
          >
            View all
          </Link>
        </div>

        {!keys ? (
          <p className="mt-4 text-[14px] text-[var(--fg-muted)]">
            Unlock your wallet above to view your recent activity.
          </p>
        ) : recentTransactions.length === 0 ? (
          <p className="mt-4 text-[14px] text-[var(--fg-muted)]">
            No transactions yet. Deposit tUSD8 on the Send page or share your Receive address.
          </p>
        ) : (
          <div className="mt-4 divide-y divide-[var(--border)] border-y border-[var(--border)]">
            {recentTransactions.map((tx) => {
              const signedAmount =
                tx.amount === 0n
                  ? "—"
                  : `${tx.balanceImpact === "in" ? "+" : tx.balanceImpact === "out" ? "-" : ""}${formatTusd8(tx.amount)} tUSD8`;
              return (
                <div
                  key={tx.txHash}
                  className="flex flex-col justify-between gap-2 py-4 sm:flex-row sm:items-center"
                >
                  <div>
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="text-[14px] font-medium text-[var(--fg)]">
                        {tx.headline}
                      </span>
                      <span className="rounded-[4px] border border-[var(--border)] bg-[var(--bg-subtle)] px-1.5 py-0.5 text-[11px] font-medium text-[var(--fg-muted)]">
                        {tx.badgeLabel}
                      </span>
                      {(tx.type === "sent" || tx.type === "received") && tx.senderStatus ? (
                        <span className="rounded-[4px] border border-[var(--border)] px-1.5 py-0.5 text-[11px] font-medium text-[var(--fg-muted)]">
                          {tx.senderStatus === "verified"
                            ? "Verified Sender"
                            : tx.senderStatus === "tampered"
                              ? "Unverified"
                              : "Private"}
                        </span>
                      ) : null}
                    </div>
                    <p className="mt-1 text-[13px] text-[var(--fg-muted)]">
                      {tx.subtitle}
                      {tx.memo ? ` · ${tx.memo}` : ""}
                    </p>
                  </div>

                  <div className="flex flex-wrap items-center justify-between gap-3 sm:justify-end sm:gap-4">
                    <span
                      className={`font-mono text-[13px] font-medium tabular-nums ${
                        tx.balanceImpact === "in"
                          ? "text-[var(--fg)]"
                          : "text-[var(--fg-muted)]"
                      }`}
                    >
                      {signedAmount}
                    </span>
                    <a
                      href={explorerTxUrl(tx.txHash)}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex items-center gap-1 font-mono text-[12px] text-[var(--fg-muted)] underline decoration-[var(--border-strong)] underline-offset-4 hover:text-[var(--fg)]"
                    >
                      <span>{shortenHex(tx.txHash)}</span>
                      <HugeiconsIcon icon={Link01Icon} size={12} strokeWidth={1.7} color="currentColor" aria-hidden="true" />
                    </a>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </section>
    </AppShell>
  );
}
