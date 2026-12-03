"use client";

import Link from "next/link";
import { HugeiconsIcon } from "@hugeicons/react";
import {
  Link01Icon,
  SentIcon,
  Shield02Icon,
  Tick02Icon,
  ViewIcon,
} from "@hugeicons/core-free-icons";
import { useConnection } from "wagmi";
import { useMounted } from "./app-shell";

const WALLET_SURFACES = [
  {
    route: "/app",
    title: "Vault Dashboard & Note Consolidation",
    icon: Shield02Icon,
    actionLabel: "Open Dashboard",
    description:
      "Derive your deterministic zc1… private address from a single EIP-191 signature, inspect private versus public tUSD8 balances, consolidate fragmented notes with 1-click Merge Notes, and export or restore AES-256-GCM JSON vault backups.",
  },
  {
    route: "/send",
    title: "Deposit, Private Transfer & Withdrawal",
    icon: SentIcon,
    actionLabel: "Open Send Flow",
    description:
      "Deposit public tUSD8 after allowance approval, pay any zc1… address with optional Ed25519 Verified Sender attribution, or withdraw to any 0x… address—submitted gaslessly via the built-in Private Relayer to hide your EOA, with Direct Wallet fallback.",
  },
  {
    route: "/receive",
    title: "Receive Address, QR & Stateless /pay Links",
    icon: Link01Icon,
    actionLabel: "Open Receive",
    description:
      "Share your 97-byte Extended Bech32m zc1… address and Poseidon3 Identity Fingerprint QR code, prefill static /pay request links with amount and memo, or export Read-Only Viewing Bundles for tax and audit review.",
  },
  {
    route: "/activity",
    title: "Direct RPC Sync & Payment Receipts",
    icon: ViewIcon,
    actionLabel: "Open Activity",
    description:
      "Reconstruct incoming and outgoing history straight from QDay Aevum eth_getLogs in 1,000-block adaptive chunks, inspect note commitments and nullifiers, and export self-contained Payment Receipt JSON files.",
  },
  {
    route: "/verify",
    title: "Trustless Payment Receipt Verifier",
    icon: Tick02Icon,
    actionLabel: "Open Verifier",
    description:
      "Verify any Zebracat Payment Receipt offline and on-chain—checking Poseidon4(note) commitment equality, on-chain ShieldedPool transaction logs, and optional Ed25519 sender attribution.",
  },
];

export function FeaturesSection() {
  const mounted = useMounted();
  const { address, isConnected } = useConnection();
  const walletConnected = mounted && isConnected && Boolean(address);

  return (
    <section
      id="features"
      className="border-t border-[var(--border)] py-16 sm:py-24 lg:py-32"
    >
      <div className="mx-auto max-w-[1280px] px-4 sm:px-6 lg:px-10">
        <div className="grid grid-cols-1 gap-10 lg:grid-cols-12 lg:gap-16">
          <div className="lg:col-span-5">
            <h2 className="text-[clamp(1.75rem,4vw,2.75rem)] font-medium leading-[1.12] tracking-[-0.025em] text-[var(--fg)] text-balance">
              Five focused surfaces for private <span translate="no">tUSD8</span> custody.
            </h2>
            <p className="mt-4 max-w-[44ch] text-[15px] leading-[1.6] text-[var(--fg-muted)] text-pretty sm:mt-5 sm:text-[16px]">
              Every workflow—key derivation, Web Worker proving, 384-byte note
              encryption, viewing-key auditing, and receipt verification—runs
              inside static client routes against{" "}
              <span translate="no">QDay Aevum</span>.
            </p>
            {!walletConnected ? (
              <p className="mt-4 text-[14px] font-medium text-[var(--fg-subtle)]">
                Connect your wallet to unlock these routes.
              </p>
            ) : null}
          </div>

          <div className="divide-y divide-[var(--border)] border-y border-[var(--border)] lg:col-span-7">
            {WALLET_SURFACES.map((surface) => (
              <div
                key={surface.route}
                className="grid grid-cols-1 gap-3.5 py-6 sm:grid-cols-12 sm:gap-6 sm:py-8"
              >
                <div className="flex flex-col items-start gap-3 sm:col-span-5">
                  <div className="flex items-start gap-3">
                    <span className="mt-0.5 inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-[8px] border border-[var(--border)] bg-[var(--bg-subtle)] text-[var(--fg)]">
                      <HugeiconsIcon
                        icon={surface.icon}
                        size={16}
                        strokeWidth={1.6}
                        color="currentColor"
                        aria-hidden="true"
                      />
                    </span>
                    <div>
                      <h3 className="text-[17px] font-medium leading-[1.35] tracking-[-0.015em] text-[var(--fg)]">
                        {surface.title}
                      </h3>
                      <p className="mt-1 font-mono text-[12px] text-[var(--fg-subtle)]">
                        {surface.route}
                      </p>
                    </div>
                  </div>
                </div>

                <div className="sm:col-span-7">
                  <p className="text-[15px] leading-[1.6] text-[var(--fg-muted)] text-pretty">
                    {surface.description}
                  </p>
                  {walletConnected ? (
                    <div className="mt-4">
                      <Link
                        href={surface.route}
                        className="inline-flex h-9 items-center justify-center rounded-[8px] border border-[var(--border-strong)] px-3.5 text-[13px] font-medium text-[var(--fg)] transition-colors hover:bg-[var(--bg-subtle)]"
                      >
                        {surface.actionLabel}
                      </Link>
                    </div>
                  ) : null}
                </div>
              </div>
            ))}
          </div>
        </div>
      </div>
    </section>
  );
}
