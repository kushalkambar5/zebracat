"use client";

import { useEffect, useRef, useState } from "react";
import Link from "next/link";
import { HugeiconsIcon } from "@hugeicons/react";
import {
  Shield02Icon,
  Tick02Icon,
  ViewIcon,
  ViewOffIcon,
} from "@hugeicons/core-free-icons";
import { useConnection } from "wagmi";
import { useMounted } from "./app-shell";

type ShieldedFlow = "shield" | "transfer" | "unshield";
type LedgerPerspective = "public" | "recipient";
type SimStep = 0 | 1 | 2 | 3;

interface FlowConfig {
  id: ShieldedFlow;
  label: string;
  summary: string;
  flowLabel: string;
  amountLabel: string;
  publicRows: { key: string; value: string; mono?: boolean; shielded?: boolean }[];
  recipientRows: { key: string; value: string; mono?: boolean }[];
  stageLabels: [string, string, string];
  completeMessage: string;
}

const FLOW_CONFIG: Record<ShieldedFlow, FlowConfig> = {
  shield: {
    id: "shield",
    label: "Deposit",
    summary:
      "Approve tUSD8 when needed, encrypt 384-byte notes with pre-submission self-verification, prove 2-in-2-out Join-Split in a Web Worker, and call ShieldedPool.transact() from your wallet.",
    flowLabel: "Wallet -> ShieldedPool",
    amountLabel: "100.00 tUSD8",
    publicRows: [
      { key: "Contract Call", value: "tUSD8.approve + ShieldedPool.transact" },
      { key: "Public Inflow", value: "+100.00 tUSD8", mono: true },
      { key: "Protocol Fee", value: "0.00 tUSD8 (Gas in tQDAY)", mono: true },
      { key: "Recipient Address", value: "Private (97B Bech32m zc1…)", shielded: true },
      { key: "Event Payload", value: "2 x 384-byte encryptedNotes" },
      { key: "Merkle Update", value: "Poseidon Depth 20 (512-Root Ring)" },
    ],
    recipientRows: [
      { key: "Deposited Credit", value: "100.00 tUSD8 Note", mono: true },
      { key: "Owner Key", value: "Poseidon1(spendingKey) Matched" },
      { key: "Commitment Check", value: "Poseidon4(note) == onChainCommitment" },
      { key: "Leaf Index", value: "Synced via NewCommitment + eth_getLogs" },
      { key: "Local Vault", value: "ownerPubKey IndexedDB (AES-256-GCM)" },
      { key: "Recovery", value: "Re-derivable via EIP-191 Signature" },
    ],
    stageLabels: [
      "1. Approve & Pre-Check",
      "2. Groth16 Proof (Web Worker)",
      "3. Transact & Vault Sync",
    ],
    completeMessage:
      "100.00 tUSD8 deposited into ShieldedPool with zero protocol fee and uniform 384-byte event ciphertexts.",
  },
  transfer: {
    id: "transfer",
    label: "Private Transfer",
    summary:
      "Send private tUSD8 to any zc1… address or stateless /pay link using a browser Groth16 proof, gasless Private Relayer submission (hiding your EOA on-chain, with Direct Wallet fallback), dual-wrapped 384-byte X25519 ciphertexts, and optional Ed25519 sender signature.",
    flowLabel: "zc1…alice -> zc1…bob",
    amountLabel: "50.00 tUSD8",
    publicRows: [
      { key: "Gas Payer", value: "Private Relayer (Your EOA Hidden)", shielded: true },
      { key: "Private Recipient", value: "Hidden (X25519 Encrypted)", shielded: true },
      { key: "Private Amount", value: "Hidden inside Poseidon4 C", shielded: true },
      { key: "Protocol Fee", value: "0.00 tUSD8 (Gasless)", mono: true },
      { key: "Proof", value: "Groth16 BN254 (26,233 Constraints)" },
      { key: "Event Payload", value: "2 x 384-byte uniform ciphertexts" },
    ],
    recipientRows: [
      { key: "Recipient", value: "Bob (Decrypted via X25519 + HKDF)", mono: true },
      { key: "Amount", value: "50.00 tUSD8 (+50.00 Change)", mono: true },
      { key: "Commitment Check", value: "Poseidon4(note) == onChainCommitment" },
      { key: "Sender Attribution", value: "Verified Sender: Alice (Ed25519)" },
      { key: "Outgoing History", value: "Dual-Wrapped via viewingKey" },
      { key: "Receipt Export", value: "Verifiable /verify Payment Receipt" },
    ],
    stageLabels: [
      "1. Encrypt 384B & Pre-Check",
      "2. Groth16 Proof (Web Worker)",
      "3. Gasless Relayer Tx & Sync",
    ],
    completeMessage:
      "Private transfer settled gaslessly on QDay Aevum via Private Relayer with your EOA hidden and cryptographic sender verification.",
  },
  unshield: {
    id: "unshield",
    label: "Withdrawal",
    summary:
      "Withdraw deposited tUSD8 to any 0x… address via SafeERC20—submitted gaslessly by the Private Relayer (or directly from your wallet) without linking prior deposit inputs. Withdrawals remain permanently open even when deposits are paused.",
    flowLabel: "ShieldedPool -> 0x…fresh",
    amountLabel: "50.00 tUSD8",
    publicRows: [
      { key: "Public Outflow", value: "50.00 tUSD8 to 0x…fresh", mono: true },
      { key: "Gas Payer", value: "Private Relayer (Your EOA Hidden)", shielded: true },
      { key: "Protocol Fee", value: "0.00 tUSD8 (Gasless)", mono: true },
      { key: "Source Input Note", value: "Unlinkable (Zero-Knowledge)", shielded: true },
      { key: "Nullifier", value: "Poseidon3(C, leafIndex, spendingKey)", mono: true },
      { key: "Pause Safety", value: "Exempt from Pausable() Block" },
    ],
    recipientRows: [
      { key: "Destination Wallet", value: "0x…fresh (Exact +50.00 tUSD8)", mono: true },
      { key: "Input Note Status", value: "Marked Spent via NewNullifier" },
      { key: "ExtData Binding", value: "extDataHashSquare Checked in ZK" },
      { key: "Root Verification", value: "Checked in 512-Root Ring Buffer" },
      { key: "Explorer Proof", value: "Confirmed via BN254 ecPairing" },
      { key: "Local Vault", value: "Updated in IndexedDB Cache" },
    ],
    stageLabels: [
      "1. Select Notes & Pre-Check",
      "2. Groth16 Proof (Web Worker)",
      "3. Gasless Settlement & Sync",
    ],
    completeMessage:
      "50.00 tUSD8 withdrawn gaslessly to public wallet with zero fee deduction and full UTXO unlinkability.",
  },
};

export function InteractiveWalkthrough() {
  const mounted = useMounted();
  const { address, isConnected } = useConnection();
  const walletConnected = mounted && isConnected && Boolean(address);
  const [flow, setFlow] = useState<ShieldedFlow>("transfer");
  const [perspective, setPerspective] = useState<LedgerPerspective>("public");
  const [simStep, setSimStep] = useState<SimStep>(0);
  const [isRunning, setIsRunning] = useState(false);
  const timersRef = useRef<number[]>([]);

  const activeFlow = FLOW_CONFIG[flow];

  function clearTimers() {
    for (const id of timersRef.current) {
      window.clearTimeout(id);
    }
    timersRef.current = [];
  }

  useEffect(() => {
    return () => clearTimers();
  }, []);

  function handleFlowChange(nextFlow: ShieldedFlow) {
    clearTimers();
    setIsRunning(false);
    setSimStep(0);
    setFlow(nextFlow);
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
    perspective === "public" ? activeFlow.publicRows : activeFlow.recipientRows;

  const statusText =
    simStep === 0
      ? "Ready to inspect transaction stages."
      : simStep === 1
        ? `Running ${activeFlow.stageLabels[0]}…`
        : simStep === 2
          ? `Running ${activeFlow.stageLabels[1]}…`
          : activeFlow.completeMessage;

  return (
    <section
      id="walkthrough"
      className="border-t border-[var(--border)] py-16 sm:py-24 lg:py-32"
    >
      <div className="mx-auto max-w-[1280px] px-4 sm:px-6 lg:px-10">
        <div className="grid grid-cols-1 items-start gap-10 lg:grid-cols-12 lg:gap-14">
          <div className="min-w-0 lg:col-span-5">
            <h2 className="text-[clamp(1.75rem,4vw,2.75rem)] font-medium leading-[1.12] tracking-[-0.025em] text-[var(--fg)] text-balance">
              See what settles on-chain.
            </h2>
            <p className="mt-4 max-w-[44ch] text-[15px] leading-[1.6] text-[var(--fg-muted)] text-pretty sm:text-[16px]">
              Compare what public observers see on{" "}
              <span translate="no">QDay Aevum</span> Explorer versus what the
              recipient browser decrypts and verifies locally using{" "}
              <span className="font-mono text-[14px] text-[var(--fg)]">
                Poseidon4
              </span>{" "}
              and{" "}
              <span className="font-mono text-[14px] text-[var(--fg)]">
                Ed25519
              </span>
              .
            </p>

            <div
              role="tablist"
              aria-label="Private transaction flow"
              className="mt-7 grid w-full grid-cols-3 gap-1 rounded-[10px] border border-[var(--border)] bg-[var(--bg-subtle)] p-1 sm:mt-8 sm:inline-flex sm:w-auto"
            >
              {(["shield", "transfer", "unshield"] as ShieldedFlow[]).map((id) => {
                const selected = flow === id;
                return (
                  <button
                    key={id}
                    type="button"
                    role="tab"
                    aria-selected={selected}
                    onClick={() => handleFlowChange(id)}
                    className={`h-9 cursor-pointer rounded-[6px] px-2 text-[12px] font-medium whitespace-nowrap transition-[transform,background-color,color,box-shadow] duration-150 ease-out active:scale-[0.96] sm:px-3 sm:text-[13px] ${
                      selected
                        ? "bg-[var(--bg-elevated)] text-[var(--fg)] shadow-[0_1px_2px_rgba(0,0,0,0.08)] dark:shadow-[0_0_0_1px_rgba(255,255,255,0.12)]"
                        : "text-[var(--fg-muted)] hover:text-[var(--fg)]"
                    }`}
                  >
                    {FLOW_CONFIG[id].label}
                  </button>
                );
              })}
            </div>

            <p className="mt-5 min-h-[4.5rem] max-w-[44ch] text-[15px] leading-[1.6] text-[var(--fg-muted)] text-pretty">
              {activeFlow.summary}
            </p>

            <div className="mt-6 flex flex-col gap-3 sm:flex-row sm:flex-wrap sm:items-center">
              <button
                type="button"
                onClick={handleSimulate}
                disabled={isRunning}
                className="inline-flex h-11 w-full cursor-pointer items-center justify-center rounded-[10px] bg-[var(--cta-bg)] px-5 text-[14px] font-medium text-[var(--cta-fg)] transition-[transform,opacity] duration-150 ease-out hover:opacity-90 active:scale-[0.96] disabled:cursor-wait disabled:opacity-70 sm:w-auto"
              >
                {isRunning
                  ? "Simulating…"
                  : simStep === 3
                    ? "Reset Simulation"
                    : "Simulate Flow"}
              </button>
              {walletConnected ? (
                <Link
                  href="/send"
                  className="inline-flex h-11 w-full items-center justify-center rounded-[10px] border border-[var(--border-strong)] px-5 text-[14px] font-medium text-[var(--fg)] transition-colors hover:bg-[var(--bg-subtle)] sm:w-auto"
                >
                  Open in Wallet
                </Link>
              ) : null}
            </div>
          </div>

          <div className="min-w-0 lg:col-span-7">
            <div className="overflow-hidden rounded-[12px] border border-[var(--border-strong)] bg-[var(--bg-elevated)]">
              <div className="flex flex-col gap-3 border-b border-[var(--border)] px-4 py-4 sm:flex-row sm:items-center sm:justify-between sm:px-5">
                <div className="flex min-w-0 items-center gap-3">
                  <span className="inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-[6px] border border-[var(--border)] bg-[var(--bg-subtle)] text-[var(--fg)]">
                    <HugeiconsIcon
                      icon={Shield02Icon}
                      size={16}
                      strokeWidth={1.6}
                      color="currentColor"
                      aria-hidden="true"
                    />
                  </span>
                  <div className="flex min-w-0 flex-wrap items-baseline gap-x-3 gap-y-0.5">
                    <span
                      translate="no"
                      className="break-all text-[14px] font-medium text-[var(--fg)]"
                    >
                      {activeFlow.flowLabel}
                    </span>
                    <span
                      translate="no"
                      className="font-mono text-[13px] tabular-nums text-[var(--fg-muted)]"
                    >
                      {activeFlow.amountLabel}
                    </span>
                  </div>
                </div>

                <div
                  role="group"
                  aria-label="Ledger perspective"
                  className="grid w-full grid-cols-2 rounded-[8px] border border-[var(--border)] bg-[var(--bg-subtle)] p-0.5 sm:inline-flex sm:w-auto sm:shrink-0"
                >
                  <button
                    type="button"
                    onClick={() => setPerspective("public")}
                    aria-pressed={perspective === "public"}
                    className={`inline-flex h-8 cursor-pointer items-center justify-center gap-1.5 rounded-[6px] px-2 text-[11px] font-medium transition-[background-color,color,transform] duration-150 ease-out active:scale-[0.96] sm:px-2.5 sm:text-[12px] ${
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
                      className="shrink-0"
                    />
                    <span className="truncate">Public Explorer View</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => setPerspective("recipient")}
                    aria-pressed={perspective === "recipient"}
                    className={`inline-flex h-8 cursor-pointer items-center justify-center gap-1.5 rounded-[6px] px-2 text-[11px] font-medium transition-[background-color,color,transform] duration-150 ease-out active:scale-[0.96] sm:px-2.5 sm:text-[12px] ${
                      perspective === "recipient"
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
                      className="shrink-0"
                    />
                    <span className="truncate">Recipient &amp; Receipt View</span>
                  </button>
                </div>
              </div>

              <dl className="divide-y divide-[var(--border)] px-4 sm:px-5">
                {rows.map((row) => (
                  <div
                    key={row.key}
                    className="grid grid-cols-1 gap-1 py-3.5 sm:grid-cols-12 sm:items-center sm:gap-4"
                  >
                    <dt className="text-[13px] text-[var(--fg-muted)] sm:col-span-4">
                      {row.key}
                    </dt>
                    <dd
                      className={`min-w-0 break-words text-[13px] sm:col-span-8 sm:text-right sm:text-[14px] ${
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

              <div className="border-t border-[var(--border)] bg-[var(--bg-subtle)]/60 px-4 py-4 sm:px-5">
                <div className="grid grid-cols-1 gap-2 sm:grid-cols-3">
                  {activeFlow.stageLabels.map((stage, idx) => {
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
