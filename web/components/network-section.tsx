"use client";

import { useState } from "react";
import Link from "next/link";
import { HugeiconsIcon } from "@hugeicons/react";
import { Copy01Icon, Link01Icon, Tick02Icon } from "@hugeicons/core-free-icons";
import { useConnection } from "wagmi";
import { useMounted } from "./app-shell";
import { ConnectWalletButton } from "./connect-wallet-button";
import {
  isPoolConfigured,
  SHIELDED_POOL_ADDRESS,
  SHIELDED_POOL_DEPLOY_BLOCK,
} from "@/lib/wagmi";

interface NetworkRow {
  label: string;
  value: string;
  copyValue?: string;
  href?: string;
  mono?: boolean;
}

export function NetworkSection() {
  const mounted = useMounted();
  const { address, isConnected } = useConnection();
  const walletConnected = mounted && isConnected && Boolean(address);
  const [copiedKey, setCopiedKey] = useState<string | null>(null);
  const poolReady = isPoolConfigured();

  const networkRows: NetworkRow[] = [
    {
      label: "Network",
      value: "QDay Aevum Testnet",
    },
    {
      label: "Chain ID",
      value: "44005 (0xABE5)",
      copyValue: "44005",
      mono: true,
    },
    {
      label: "RPC Endpoint",
      value: "https://rpc-test.qday.info",
      copyValue: "https://rpc-test.qday.info",
      mono: true,
    },
    {
      label: "WebSocket Endpoint",
      value: "wss://rpc-test.qday.info",
      copyValue: "wss://rpc-test.qday.info",
      mono: true,
    },
    {
      label: "Block Explorer",
      value: "https://explorer-test.qday.info/",
      href: "https://explorer-test.qday.info/",
      mono: true,
    },
    {
      label: "Test Stablecoin (tUSD8)",
      value: "0x456569838f1d43009A91ebA4263147Afd7233483",
      copyValue: "0x456569838f1d43009A91ebA4263147Afd7233483",
      mono: true,
    },
    {
      label: "ShieldedPool Contract",
      value: poolReady ? SHIELDED_POOL_ADDRESS : "Pending QDay Aevum deployment",
      copyValue: poolReady ? SHIELDED_POOL_ADDRESS : undefined,
      href: poolReady ? `https://explorer-test.qday.info/address/${SHIELDED_POOL_ADDRESS}` : undefined,
      mono: poolReady,
    },
    ...(poolReady && SHIELDED_POOL_DEPLOY_BLOCK > 0n
      ? [
          {
            label: "Pool Deploy Block",
            value: SHIELDED_POOL_DEPLOY_BLOCK.toString(),
            copyValue: SHIELDED_POOL_DEPLOY_BLOCK.toString(),
            mono: true,
          },
        ]
      : []),
    {
      label: "Private Relayer",
      value: "Built-in /api/relay · gasless tQDAY submission (EOA hidden) · Direct Wallet fallback",
    },
    {
      label: "Protocol Fee",
      value: "0 tUSD8 (gasless via Relayer, or tQDAY via Direct Wallet)",
    },
    {
      label: "Circuit & Prover",
      value: "Groth16 BN254 · 26,233 constraints · 9 public signals · pot15",
    },
    {
      label: "Event Sync",
      value: "eth_getLogs · 1,000-block chunks · direct browser CORS",
    },
    {
      label: "ZK Verification",
      value: "On-chain Groth16 via BN254 precompiles (0x06, 0x07, 0x08)",
    },
  ];

  async function handleCopy(label: string, text: string) {
    try {
      await navigator.clipboard.writeText(text);
      setCopiedKey(label);
      window.setTimeout(() => {
        setCopiedKey((current) => (current === label ? null : current));
      }, 1800);
    } catch {
      // Ignore clipboard failures in restricted browser environments.
    }
  }

  return (
    <section
      id="network"
      className="border-t border-[var(--border)] py-16 sm:py-24 lg:py-32"
    >
      <div className="mx-auto max-w-[1280px] px-4 sm:px-6 lg:px-10">
        <div className="max-w-[640px]">
          <h2 className="text-[clamp(1.75rem,4vw,2.75rem)] font-medium leading-[1.12] tracking-[-0.025em] text-[var(--fg)] text-balance">
            Built on <span translate="no">QDay Aevum</span> Testnet.
          </h2>
          <p className="mt-4 text-[15px] leading-[1.6] text-[var(--fg-muted)] text-pretty sm:text-[16px]">
            Verified <span translate="no">BN254</span> precompiles (
            <span className="font-mono text-[14px]">ecAdd 0x06</span>,{" "}
            <span className="font-mono text-[14px]">ecMul 0x07</span>, and{" "}
            <span className="font-mono text-[14px]">ecPairing 0x08</span>)
            support native on-chain <span translate="no">Groth16</span>{" "}
            verification alongside official{" "}
            <span translate="no">tUSD8</span> settlement.
          </p>
        </div>

        <dl className="mt-10 divide-y divide-[var(--border)] border-y border-[var(--border)] sm:mt-12">
          {networkRows.map((row) => {
            const isCopied = copiedKey === row.label;
            return (
              <div
                key={row.label}
                className="grid grid-cols-1 gap-2 py-4 sm:grid-cols-12 sm:items-center sm:gap-6"
              >
                <dt className="text-[13px] font-medium text-[var(--fg-muted)] sm:col-span-4 sm:text-[14px]">
                  {row.label}
                </dt>
                <dd className="flex min-w-0 flex-col items-start gap-2 sm:col-span-8 sm:flex-row sm:items-center sm:justify-between sm:gap-4">
                  {row.href ? (
                    <a
                      href={row.href}
                      target="_blank"
                      rel="noopener noreferrer"
                      className={`inline-flex items-center gap-2 text-[14px] text-[var(--fg)] underline decoration-[var(--border-strong)] underline-offset-4 transition-colors duration-150 hover:decoration-[var(--fg)] ${
                        row.mono ? "font-mono tabular-nums break-all" : ""
                      }`}
                    >
                      <span>{row.value}</span>
                      <HugeiconsIcon
                        icon={Link01Icon}
                        size={14}
                        strokeWidth={1.6}
                        color="currentColor"
                        aria-hidden="true"
                      />
                    </a>
                  ) : (
                    <span
                      translate={row.mono ? "no" : undefined}
                      className={`text-[14px] text-[var(--fg)] ${
                        row.mono
                          ? "font-mono tabular-nums break-all"
                          : "font-medium"
                      }`}
                    >
                      {row.value}
                    </span>
                  )}

                  {row.copyValue ? (
                    <button
                      type="button"
                      onClick={() => handleCopy(row.label, row.copyValue!)}
                      aria-label={`Copy ${row.label}`}
                      className="inline-flex h-8 shrink-0 cursor-pointer items-center gap-1.5 rounded-[6px] border border-[var(--border)] bg-[var(--bg-subtle)] px-2.5 text-[12px] font-medium text-[var(--fg)] transition-[transform,background-color,border-color] duration-150 ease-out hover:border-[var(--border-strong)] active:scale-[0.96]"
                    >
                      <HugeiconsIcon
                        icon={isCopied ? Tick02Icon : Copy01Icon}
                        size={13}
                        strokeWidth={1.75}
                        color="currentColor"
                        aria-hidden="true"
                      />
                      <span>{isCopied ? "Copied" : "Copy"}</span>
                    </button>
                  ) : null}
                </dd>
              </div>
            );
          })}
        </dl>

        <div aria-live="polite" className="sr-only">
          {copiedKey ? `${copiedKey} copied to clipboard.` : ""}
        </div>

        <div className="mt-14 flex flex-col justify-between gap-6 border-t border-[var(--border)] pt-12 sm:mt-20 sm:flex-row sm:items-end sm:gap-8 sm:pt-16">
          <div className="max-w-[540px]">
            <h2 className="text-[clamp(1.6rem,3.5vw,2.35rem)] font-medium leading-[1.15] tracking-[-0.025em] text-[var(--fg)] text-balance">
              Private stablecoin payments, ready in your browser.
            </h2>
            <p className="mt-3 text-[15px] leading-[1.6] text-[var(--fg-muted)] text-pretty">
              Launch the wallet to deposit <span translate="no">tUSD8</span>,
              share <span className="font-mono text-[14px]">zc1…</span> payment
              links, or request testnet tokens from the official{" "}
              <span translate="no">QDay</span> faucet.
            </p>
          </div>
          <div className="flex flex-col gap-3 sm:flex-row sm:flex-wrap sm:items-center">
            {walletConnected ? (
              <Link
                href="/app"
                className="inline-flex h-11 w-full items-center justify-center rounded-[10px] bg-[var(--cta-bg)] px-6 text-[15px] font-medium text-[var(--cta-fg)] transition-[transform,opacity] duration-150 ease-out hover:opacity-90 active:scale-[0.96] sm:w-auto"
              >
                Launch App
              </Link>
            ) : (
              <div className="w-full sm:w-auto">
                <ConnectWalletButton size="lg" align="left" menuPlacement="top" />
              </div>
            )}
            <a
              href="https://faucet.qday.info/en"
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex h-11 w-full items-center justify-center rounded-[10px] border border-[var(--border-strong)] bg-transparent px-6 text-[15px] font-medium text-[var(--fg)] transition-[transform,background-color,border-color] duration-150 ease-out hover:bg-[var(--bg-subtle)] active:scale-[0.96] sm:w-auto"
            >
              Get Testnet <span translate="no" className="ml-1">tUSD8</span>
            </a>
          </div>
        </div>
      </div>
    </section>
  );
}
