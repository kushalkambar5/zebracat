"use client";

import { useState } from "react";
import { HugeiconsIcon } from "@hugeicons/react";
import {
  Shield02Icon,
  ViewIcon,
  ViewOffIcon,
} from "@hugeicons/core-free-icons";

type ShieldedFlow = "shield" | "transfer" | "unshield";
type LedgerPerspective = "public" | "recipient";

interface FlowConfig {
  id: ShieldedFlow;
  label: string;
  flowLabel: string;
  amountLabel: string;
  publicRows: { key: string; value: string; mono?: boolean; shielded?: boolean }[];
  recipientRows: { key: string; value: string; mono?: boolean }[];
  stageLabels: [string, string, string];
}

const FLOW_CONFIG: Record<ShieldedFlow, FlowConfig> = {
  shield: {
    id: "shield",
    label: "Deposit",
    flowLabel: "Wallet -> ShieldedPool",
    amountLabel: "100.00 tUSD8",
    publicRows: [
      { key: "Contract Call", value: "tUSD8.approve + ShieldedPool.transact" },
      { key: "Public Inflow", value: "+100.00 tUSD8", mono: true },
      { key: "Gas Payment", value: "Paid in tQDAY (Wallet EOA)", mono: true },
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
  },
  transfer: {
    id: "transfer",
    label: "Private Transfer",
    flowLabel: "zc1…alice -> zc1…bob",
    amountLabel: "50.00 tUSD8",
    publicRows: [
      { key: "Gas Payer", value: "Private Relayer (Your EOA Hidden)", shielded: true },
      { key: "Private Recipient", value: "Hidden (X25519 Encrypted)", shielded: true },
      { key: "Private Amount", value: "Hidden inside Poseidon4 C", shielded: true },
      { key: "Gas Fee", value: "0 tQDAY (Gasless via Relayer)", mono: true },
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
  },
  unshield: {
    id: "unshield",
    label: "Withdrawal",
    flowLabel: "ShieldedPool -> 0x…fresh",
    amountLabel: "50.00 tUSD8",
    publicRows: [
      { key: "Public Outflow", value: "50.00 tUSD8 to 0x…fresh", mono: true },
      { key: "Gas Payer", value: "Private Relayer (Your EOA Hidden)", shielded: true },
      { key: "Gas Fee", value: "0 tQDAY (Gasless via Relayer)", mono: true },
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
  },
};

export function InteractiveWalkthrough() {
  const [flow, setFlow] = useState<ShieldedFlow>("transfer");
  const [perspective, setPerspective] = useState<LedgerPerspective>("public");

  const activeFlow = FLOW_CONFIG[flow];
  const rows =
    perspective === "public" ? activeFlow.publicRows : activeFlow.recipientRows;

  return (
    <section
      id="walkthrough"
      className="border-t border-[var(--border)] py-16 sm:py-24 lg:py-32"
    >
      <div className="mx-auto max-w-[960px] px-4 sm:px-6 lg:px-10">
        <div className="text-center">
          <h2 className="text-[clamp(1.75rem,4vw,2.75rem)] font-medium leading-[1.12] tracking-[-0.025em] text-[var(--fg)] text-balance">
            See what settles on-chain.
          </h2>
        </div>

        <div className="mt-8 flex justify-center sm:mt-10">
          <div
            role="tablist"
            aria-label="Private transaction flow"
            className="grid w-full grid-cols-3 gap-1 rounded-[10px] border border-[var(--border)] bg-[var(--bg-subtle)] p-1 sm:inline-flex sm:w-auto"
          >
            {(["shield", "transfer", "unshield"] as ShieldedFlow[]).map((id) => {
              const selected = flow === id;
              return (
                <button
                  key={id}
                  type="button"
                  role="tab"
                  aria-selected={selected}
                  onClick={() => setFlow(id)}
                  className={`h-9 cursor-pointer rounded-[6px] px-2 text-[12px] font-medium whitespace-nowrap transition-[transform,background-color,color,box-shadow] duration-150 ease-out active:scale-[0.96] sm:px-4 sm:text-[13px] ${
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
        </div>

        <div className="mt-4 overflow-hidden rounded-[12px] border border-[var(--border-strong)] bg-[var(--bg-elevated)] sm:mt-5">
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
        </div>
      </div>
    </section>
  );
}
