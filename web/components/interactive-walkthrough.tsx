"use client";

import { useEffect, useRef, useState } from "react";
import { HugeiconsIcon } from "@hugeicons/react";
import {
  Shield02Icon,
  Tick02Icon,
  ViewIcon,
  ViewOffIcon,
} from "@hugeicons/core-free-icons";

type PaymentMode = "private" | "normal" | "shield";
type ExplorerPerspective = "public" | "audit";
type SimStep = 0 | 1 | 2 | 3;

interface ModeConfig {
  id: PaymentMode;
  label: string;
  summary: string;
  transferLabel: string;
  amountLabel: string;
  usesAttesters: boolean;
  publicRows: { key: string; value: string; mono?: boolean; shielded?: boolean }[];
  auditRows: { key: string; value: string; mono?: boolean }[];
  stageLabels: [string, string, string];
  completeMessage: string;
}

const ATTESTERS = [
  "Guardian 1",
  "Guardian 2",
  "Guardian 3",
  "Screener",
  "Fee Enclave",
  "Data Endorser",
];

const MODE_CONFIG: Record<PaymentMode, ModeConfig> = {
  private: {
    id: "private",
    label: "Private Transfer",
    summary:
      "Browser-generated Groth16 proof, six parallel EIP-712 attester signatures, and gasless Relayer settlement hide sender, recipient, and amount on-chain.",
    transferLabel: "@alice to @bob",
    amountLabel: "100.00 tUSD8",
    usesAttesters: true,
    publicRows: [
      { key: "Submitter", value: "Relayer (0x71C4…9E2A)", mono: true },
      { key: "Recipient", value: "Shielded", shielded: true },
      { key: "Amount", value: "Shielded", shielded: true },
      { key: "Proof", value: "Groth16 BN254 Verified" },
      { key: "Commitment", value: "0x9f3a…4c12", mono: true },
      { key: "Nullifier", value: "0x4b8e…d109", mono: true },
    ],
    auditRows: [
      { key: "Sender", value: "@alice (0x3A19…7C04)", mono: true },
      { key: "Recipient", value: "@bob (0x8D20…11F8)", mono: true },
      { key: "Amount", value: "100.00 tUSD8", mono: true },
      { key: "Disclosure", value: "2-of-3 Guardian Shamir Reconstruction" },
      { key: "Policy Check", value: "Within 10,000 tUSD8 cap" },
      { key: "Note Archive", value: "Verified by Data Endorser" },
    ],
    stageLabels: [
      "1. Groth16 Proof (Browser)",
      "2. 6-of-6 Parallel EIP-712 Attestation",
      "3. Relayer & On-Chain Settlement",
    ],
    completeMessage:
      "Private transfer settled on QDay Aevum with 6-of-6 attestation and archived encrypted notes.",
  },
  normal: {
    id: "normal",
    label: "Normal Send",
    summary:
      "Direct ERC-20 tUSD8 transfer using UserRegistry Confirmation of Payee before signing. Ideal for public receipts, faucets, and everyday settlement.",
    transferLabel: "@alice to @bob",
    amountLabel: "100.00 tUSD8",
    usesAttesters: false,
    publicRows: [
      { key: "Sender", value: "@alice (0x3A19…7C04)", mono: true },
      { key: "Recipient", value: "@bob (Confirmation of Payee Verified)" },
      { key: "Amount", value: "100.00 tUSD8", mono: true },
      { key: "Contract", value: "tUSD8 (0x4565…3483)", mono: true },
      { key: "Gas Token", value: "Paid in tQDAY" },
      { key: "Visibility", value: "Public ERC-20 Transfer Event" },
    ],
    auditRows: [
      { key: "Sender", value: "@alice (0x3A19…7C04)", mono: true },
      { key: "Recipient", value: "@bob (0x8D20…11F8)", mono: true },
      { key: "Amount", value: "100.00 tUSD8", mono: true },
      { key: "Registry Check", value: "UserRegistry Handle Match" },
      { key: "Gas Token", value: "Paid in tQDAY" },
      { key: "Ledger Record", value: "Public Aevum Explorer Receipt" },
    ],
    stageLabels: [
      "1. Resolve @handle (UserRegistry)",
      "2. Confirmation of Payee Check",
      "3. Direct tUSD8 Settlement",
    ],
    completeMessage:
      "Normal tUSD8 transfer confirmed directly on QDay Aevum Explorer.",
  },
  shield: {
    id: "shield",
    label: "Shield & Unshield",
    summary:
      "Move public tUSD8 into ShieldedPool as an encrypted UTXO note commitment, or exit back to any public QDay address without linking sender and receiver.",
    transferLabel: "Public Pool Entry",
    amountLabel: "100.00 tUSD8",
    usesAttesters: true,
    publicRows: [
      { key: "Asset Custody", value: "ShieldedPool SafeERC20" },
      { key: "Public Amount", value: "+100.00 tUSD8 Deposit", mono: true },
      { key: "Protocol Fee", value: "0.10 tUSD8 (0.10%)", mono: true },
      { key: "Tree Leaf", value: "Poseidon Merkle Depth 20" },
      { key: "Root Ring", value: "Updated 512-Root Buffer" },
      { key: "Output Note", value: "Encrypted via X25519 + AES-GCM" },
    ],
    auditRows: [
      { key: "Depositor", value: "@alice (0x3A19…7C04)", mono: true },
      { key: "Shielded Credit", value: "99.90 tUSD8 Note", mono: true },
      { key: "Fee Enclave", value: "0.10% ProcessPolicy Verified" },
      { key: "Screener", value: "Address Cleared & Under Cap" },
      { key: "Note Archive", value: "Persisted Prior to Signing" },
      { key: "Exit Path", value: "Unlinkable Public Unshield Ready" },
    ],
    stageLabels: [
      "1. Join-Split Commitment Proof",
      "2. 6-of-6 Policy & Archive Check",
      "3. SafeERC20 Custody & Merkle Append",
    ],
    completeMessage:
      "tUSD8 shielded into Poseidon Merkle tree with verified fee policy and note backup.",
  },
};

export function InteractiveWalkthrough() {
  const [mode, setMode] = useState<PaymentMode>("private");
  const [perspective, setPerspective] = useState<ExplorerPerspective>("public");
  const [simStep, setSimStep] = useState<SimStep>(0);
  const [isRunning, setIsRunning] = useState(false);
  const timersRef = useRef<number[]>([]);

  const activeMode = MODE_CONFIG[mode];

  function clearTimers() {
    for (const id of timersRef.current) {
      window.clearTimeout(id);
    }
    timersRef.current = [];
  }

  useEffect(() => {
    return () => clearTimers();
  }, []);

  function handleModeChange(nextMode: PaymentMode) {
    clearTimers();
    setIsRunning(false);
    setSimStep(0);
    setMode(nextMode);
  }

  function handleSimulate() {
    clearTimers();
    if (simStep === 3 && !isRunning) {
      setSimStep(0);
      return;
    }

    const prefersReducedMotion =
      typeof window !== "undefined" &&
      window.matchMedia("(prefers-reduced-motion: reduce)").matches;

    if (prefersReducedMotion) {
      setIsRunning(false);
      setSimStep(3);
      return;
    }

    setIsRunning(true);
    setSimStep(1);

    const t1 = window.setTimeout(() => setSimStep(2), 550);
    const t2 = window.setTimeout(() => setSimStep(3), 1250);
    const t3 = window.setTimeout(() => setIsRunning(false), 1650);

    timersRef.current = [t1, t2, t3];
  }

  const rows =
    perspective === "public" ? activeMode.publicRows : activeMode.auditRows;

  const statusText =
    simStep === 0
      ? "Ready to simulate transaction flow."
      : simStep === 1
        ? `Running ${activeMode.stageLabels[0]}…`
        : simStep === 2
          ? `Running ${activeMode.stageLabels[1]}…`
          : activeMode.completeMessage;

  return (
    <section
      id="walkthrough"
      className="border-t border-[var(--border)] py-24 sm:py-32"
    >
      <div className="mx-auto max-w-[1280px] px-6 sm:px-10">
        <div className="grid grid-cols-1 items-start gap-10 lg:grid-cols-12 lg:gap-14">
          <div className="lg:col-span-5">
            <h2 className="text-[clamp(2rem,3.5vw,2.75rem)] font-medium leading-[1.12] tracking-[-0.025em] text-[var(--fg)] text-balance">
              See what settles on-chain.
            </h2>
            <p className="mt-4 max-w-[44ch] text-[16px] leading-[1.6] text-[var(--fg-muted)] text-pretty">
              Inspect how a{" "}
              <span className="font-mono text-[15px] tabular-nums text-[var(--fg)]">
                100.00{" "}
                <span translate="no">tUSD8</span>
              </span>{" "}
              payment from{" "}
              <span translate="no" className="font-mono text-[15px]">
                @alice
              </span>{" "}
              to{" "}
              <span translate="no" className="font-mono text-[15px]">
                @bob
              </span>{" "}
              behaves across payment modes and authorized audit views.
            </p>

            <div
              role="tablist"
              aria-label="Payment mode"
              className="mt-8 inline-flex w-full flex-wrap gap-1 rounded-[10px] border border-[var(--border)] bg-[var(--bg-subtle)] p-1 sm:w-auto"
            >
              {(["private", "normal", "shield"] as PaymentMode[]).map((id) => {
                const selected = mode === id;
                return (
                  <button
                    key={id}
                    type="button"
                    role="tab"
                    aria-selected={selected}
                    onClick={() => handleModeChange(id)}
                    className={`h-9 flex-1 rounded-[6px] px-3 text-[13px] font-medium whitespace-nowrap transition-[transform,background-color,color,box-shadow] duration-150 ease-out active:scale-[0.96] sm:flex-initial ${
                      selected
                        ? "bg-[var(--bg-elevated)] text-[var(--fg)] shadow-[0_1px_2px_rgba(0,0,0,0.08)] dark:shadow-[0_0_0_1px_rgba(255,255,255,0.12)]"
                        : "text-[var(--fg-muted)] hover:text-[var(--fg)]"
                    }`}
                  >
                    {MODE_CONFIG[id].label}
                  </button>
                );
              })}
            </div>

            <p className="mt-5 min-h-[4.5rem] max-w-[44ch] text-[15px] leading-[1.6] text-[var(--fg-muted)] text-pretty">
              {activeMode.summary}
            </p>

            <div className="mt-6 flex items-center gap-3">
              <button
                type="button"
                onClick={handleSimulate}
                disabled={isRunning}
                className="inline-flex h-11 items-center justify-center rounded-[10px] bg-[var(--cta-bg)] px-5 text-[14px] font-medium text-[var(--cta-fg)] transition-[transform,opacity] duration-150 ease-out hover:opacity-90 active:scale-[0.96] disabled:cursor-wait disabled:opacity-70"
              >
                {isRunning
                  ? "Simulating…"
                  : simStep === 3
                    ? "Reset Simulation"
                    : "Simulate Transaction"}
              </button>
            </div>
          </div>

          <div className="lg:col-span-7">
            <div className="overflow-hidden rounded-[12px] border border-[var(--border-strong)] bg-[var(--bg-elevated)]">
              <div className="flex flex-col gap-3 border-b border-[var(--border)] px-5 py-4 sm:flex-row sm:items-center sm:justify-between">
                <div className="flex items-center gap-3">
                  <span className="inline-flex h-8 w-8 items-center justify-center rounded-[6px] border border-[var(--border)] bg-[var(--bg-subtle)] text-[var(--fg)]">
                    <HugeiconsIcon
                      icon={Shield02Icon}
                      size={16}
                      strokeWidth={1.6}
                      color="currentColor"
                      aria-hidden="true"
                    />
                  </span>
                  <div className="flex flex-wrap items-baseline gap-x-3 gap-y-0.5">
                    <span
                      translate="no"
                      className="text-[14px] font-medium text-[var(--fg)]"
                    >
                      {activeMode.transferLabel}
                    </span>
                    <span
                      translate="no"
                      className="font-mono text-[13px] tabular-nums text-[var(--fg-muted)]"
                    >
                      {activeMode.amountLabel}
                    </span>
                  </div>
                </div>

                <div
                  role="group"
                  aria-label="Ledger perspective"
                  className="inline-flex self-start rounded-[8px] border border-[var(--border)] bg-[var(--bg-subtle)] p-0.5 sm:self-auto"
                >
                  <button
                    type="button"
                    onClick={() => setPerspective("public")}
                    aria-pressed={perspective === "public"}
                    className={`inline-flex h-8 items-center gap-1.5 rounded-[6px] px-2.5 text-[12px] font-medium transition-[background-color,color,transform] duration-150 ease-out active:scale-[0.96] ${
                      perspective === "public"
                        ? "bg-[var(--bg-elevated)] text-[var(--fg)] shadow-[0_1px_2px_rgba(0,0,0,0.08)]"
                        : "text-[var(--fg-muted)] hover:text-[var(--fg)]"
                    }`}
                  >
                    <HugeiconsIcon
                      icon={ViewOffIcon}
                      size={14}
                      strokeWidth={1.6}
                      color="currentColor"
                      aria-hidden="true"
                    />
                    Public Explorer View
                  </button>
                  <button
                    type="button"
                    onClick={() => setPerspective("audit")}
                    aria-pressed={perspective === "audit"}
                    className={`inline-flex h-8 items-center gap-1.5 rounded-[6px] px-2.5 text-[12px] font-medium transition-[background-color,color,transform] duration-150 ease-out active:scale-[0.96] ${
                      perspective === "audit"
                        ? "bg-[var(--bg-elevated)] text-[var(--fg)] shadow-[0_1px_2px_rgba(0,0,0,0.08)]"
                        : "text-[var(--fg-muted)] hover:text-[var(--fg)]"
                    }`}
                  >
                    <HugeiconsIcon
                      icon={ViewIcon}
                      size={14}
                      strokeWidth={1.6}
                      color="currentColor"
                      aria-hidden="true"
                    />
                    Authorized Audit View
                  </button>
                </div>
              </div>

              <dl className="divide-y divide-[var(--border)] px-5">
                {rows.map((row) => (
                  <div
                    key={row.key}
                    className="grid grid-cols-1 gap-1 py-3.5 sm:grid-cols-12 sm:items-center sm:gap-4"
                  >
                    <dt className="text-[13px] text-[var(--fg-muted)] sm:col-span-4">
                      {row.key}
                    </dt>
                    <dd
                      className={`text-[14px] sm:col-span-8 sm:text-right ${
                        row.mono ? "font-mono tabular-nums" : "font-medium"
                      } ${
                        "shielded" in row && row.shielded
                          ? "text-[var(--accent)]"
                          : "text-[var(--fg)]"
                      }`}
                    >
                      {row.value}
                    </dd>
                  </div>
                ))}
              </dl>

              <div className="border-t border-[var(--border)] bg-[var(--bg-subtle)]/60 px-5 py-4">
                <div className="grid grid-cols-1 gap-2 sm:grid-cols-3">
                  {activeMode.stageLabels.map((stage, idx) => {
                    const stepIndex = (idx + 1) as SimStep;
                    const done = simStep >= stepIndex;
                    const active = isRunning && simStep === stepIndex;
                    return (
                      <div
                        key={stage}
                        className={`flex items-center justify-between gap-2 rounded-[8px] border px-3 py-2 text-[12px] font-medium transition-[border-color,background-color,color] duration-150 ${
                          done
                            ? "border-[var(--border-strong)] bg-[var(--bg-elevated)] text-[var(--fg)]"
                            : "border-[var(--border)] bg-transparent text-[var(--fg-subtle)]"
                        }`}
                      >
                        <span className="truncate">{stage}</span>
                        <span className="shrink-0">
                          {done && !active ? (
                            <HugeiconsIcon
                              icon={Tick02Icon}
                              size={14}
                              strokeWidth={2}
                              color="currentColor"
                              aria-hidden="true"
                            />
                          ) : active ? (
                            <span className="font-mono text-[11px]">…</span>
                          ) : null}
                        </span>
                      </div>
                    );
                  })}
                </div>

                {activeMode.usesAttesters ? (
                  <div className="mt-3 grid grid-cols-2 gap-2 sm:grid-cols-3">
                    {ATTESTERS.map((attester) => {
                      const signed = simStep >= 2;
                      return (
                        <div
                          key={attester}
                          className={`flex items-center justify-between rounded-[6px] border px-2.5 py-1.5 text-[12px] transition-[border-color,color,background-color] duration-150 ${
                            signed
                              ? "border-[var(--border-strong)] bg-[var(--bg-elevated)] text-[var(--fg)]"
                              : "border-[var(--border)] text-[var(--fg-muted)]"
                          }`}
                        >
                          <span className="truncate">{attester}</span>
                          {signed ? (
                            <HugeiconsIcon
                              icon={Tick02Icon}
                              size={13}
                              strokeWidth={2}
                              color="currentColor"
                              aria-hidden="true"
                            />
                          ) : (
                            <span className="font-mono text-[11px] text-[var(--fg-subtle)]">
                              EIP-712
                            </span>
                          )}
                        </div>
                      );
                    })}
                  </div>
                ) : null}

                <p
                  aria-live="polite"
                  className="mt-3 text-[12px] text-[var(--fg-muted)]"
                >
                  {statusText}
                </p>
              </div>
            </div>
          </div>
        </div>
      </div>
    </section>
  );
}
