"use client";

import { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { HugeiconsIcon } from "@hugeicons/react";
import { Link01Icon } from "@hugeicons/core-free-icons";
import type { Hex } from "viem";
import { useChainId, useConnection, useWriteContract } from "wagmi";
import { AppShell, useMounted } from "@/components/app-shell";
import { ConnectWalletButton } from "@/components/connect-wallet-button";
import { useShieldedWallet } from "@/components/shielded-wallet-provider";
import { MAX_MEMO_BYTES_ANONYMOUS, MAX_MEMO_BYTES_AUTHENTICATED } from "@/lib/crypto";
import {
  explorerTxUrl,
  formatTusd8,
  parseTusd8,
  shortenShieldedAddress,
  utf8ByteLength,
} from "@/lib/format";
import {
  computeIdentityCommitment,
  decodeShieldedAddress,
  formatIdentityFingerprint,
  isValidShieldedAddress,
} from "@/lib/keys";
import { selectNotesForSpend } from "@/lib/notes";
import {
  fetchRelayerStatus,
  submitViaRelayer,
  type RelayerStatus,
} from "@/lib/relayer";
import {
  createAevumPublicClient,
  qdayAevum,
  SHIELDED_POOL_ABI,
  SHIELDED_POOL_ADDRESS,
  TUSD8_ASSET_ID,
} from "@/lib/wagmi";
import { generateTransactProof, prepareTransactPayload } from "@/lib/zk";

type SubmissionMode = "relayer" | "direct";

export function PayView() {
  const searchParams = useSearchParams();
  const mounted = useMounted();
  const { address, isConnected, chainId: connectedChainId } = useConnection();
  const activeChainId = useChainId();
  const { mutateAsync: writeContractAsync } = useWriteContract();
  const {
    keys,
    notes,
    tree,
    shieldedBalance,
    isUnlocking,
    poolConfigured,
    unlockWithWallet,
    syncNow,
  } = useShieldedWallet();

  const initialShielded = searchParams.get("shielded")?.trim() ?? "";
  const initialAmount = searchParams.get("amount")?.trim() ?? "";
  const initialMemo = searchParams.get("memo")?.trim() ?? "";

  const [amountInput, setAmountInput] = useState(initialAmount);
  const [memoInput, setMemoInput] = useState(initialMemo);
  const [attachSenderAuth, setAttachSenderAuth] = useState(true);
  const [stageText, setStageText] = useState<string | null>(null);
  const [txError, setTxError] = useState<string | null>(null);
  const [txHash, setTxHash] = useState<Hex | null>(null);
  const [isSubmitting, setIsSubmitting] = useState(false);

  const [relayerStatus, setRelayerStatus] = useState<RelayerStatus | null>(null);
  const [submissionMode, setSubmissionMode] = useState<SubmissionMode>("relayer");

  useEffect(() => {
    let active = true;
    void fetchRelayerStatus().then((status) => {
      if (active) setRelayerStatus(status);
    });
    return () => {
      active = false;
    };
  }, []);

  const relayerAvailable = Boolean(
    relayerStatus?.enabled && relayerStatus.relayerAddress
  );
  const useRelayer = relayerAvailable && submissionMode === "relayer";

  const recipientValid = isValidShieldedAddress(initialShielded);
  const recipientFingerprint = useMemo(() => {
    if (!recipientValid) return null;
    const parts = decodeShieldedAddress(initialShielded);
    return formatIdentityFingerprint(
      computeIdentityCommitment(parts.ownerPubKey, parts.encPubKey, parts.authPubKey)
    );
  }, [initialShielded, recipientValid]);

  const parsedAmount = parseTusd8(amountInput);
  const memoBytes = utf8ByteLength(memoInput);
  const maxMemoBytes = attachSenderAuth
    ? MAX_MEMO_BYTES_AUTHENTICATED
    : MAX_MEMO_BYTES_ANONYMOUS;
  const memoValid = memoBytes <= maxMemoBytes;

  const coinSelection = useMemo(() => {
    if (!keys || !parsedAmount) return null;
    return selectNotesForSpend(notes, parsedAmount);
  }, [keys, notes, parsedAmount]);

  const effectiveChainId = connectedChainId ?? activeChainId;
  const onWrongNetwork = isConnected && effectiveChainId !== qdayAevum.id;

  async function handlePayPrivately() {
    if (!keys || !address || !recipientValid || !parsedAmount || !memoValid) return;
    if (!poolConfigured) {
      setTxError("Private wallet service is not configured yet.");
      return;
    }
    if (coinSelection?.status !== "selected") {
      setTxError("Insufficient balance or balance needs to be combined first.");
      return;
    }

    setIsSubmitting(true);
    setTxError(null);
    setTxHash(null);

    try {
      const submitterAddr =
        useRelayer && relayerStatus?.relayerAddress
          ? relayerStatus.relayerAddress
          : address;
      setStageText("Preparing payment…");
      const deadline = BigInt(Math.floor(Date.now() / 1000) + 3600);
      const prepared = await prepareTransactPayload({
        chainId: BigInt(qdayAevum.id),
        poolAddress: SHIELDED_POOL_ADDRESS,
        assetId: TUSD8_ASSET_ID,
        tree,
        keys,
        submitter: submitterAddr,
        publicInflow: 0n,
        publicOutflow: 0n,
        deadline,
        inputNotes: coinSelection.selectedNotes,
        outputNotes: [
          {
            amount: parsedAmount,
            recipientAddress: initialShielded,
            memo: memoInput,
            attachSenderAuth,
          },
          ...(coinSelection.changeAmount > 0n
            ? [
                {
                  amount: coinSelection.changeAmount,
                  recipientAddress: keys.shieldedAddress,
                  memo: "Change",
                },
              ]
            : []),
        ],
      });

      setStageText("Preparing payment…");
      const { proof } = await generateTransactProof(prepared);

      let hash: Hex;
      if (useRelayer) {
        setStageText("Sending payment…");
        const relayed = await submitViaRelayer(
          proof,
          prepared.extData,
          prepared.encryptedNotes
        );
        hash = relayed.txHash;
      } else {
        setStageText("Confirm payment in your wallet…");
        hash = await writeContractAsync({
          address: SHIELDED_POOL_ADDRESS,
          abi: SHIELDED_POOL_ABI,
          functionName: "transact",
          args: [proof, prepared.extData, prepared.encryptedNotes],
          chainId: qdayAevum.id,
        });
      }

      setStageText("Confirming…");
      const publicClient = createAevumPublicClient();
      const receipt = await publicClient.waitForTransactionReceipt({ hash });
      if (receipt.status !== "success") {
        throw new Error("Payment failed.");
      }

      setTxHash(hash);
      setStageText("Updating balance…");
      await syncNow();
      setStageText(null);
    } catch (err) {
      const msg =
        err instanceof Error && /rejected|denied/i.test(err.message)
          ? "Transaction cancelled."
          : err instanceof Error
            ? err.message
            : "Payment failed.";
      setTxError(msg);
      setStageText(null);
    } finally {
      setIsSubmitting(false);
    }
  }

  return (
    <AppShell title="Send Payment">
      {!initialShielded || !recipientValid ? (
        <div className="rounded-[10px] border border-[var(--accent-border)] bg-[var(--accent-soft)] px-5 py-4">
          <p className="text-[15px] font-medium text-[var(--fg)]">
            Invalid payment link.
          </p>
          <p className="mt-1 text-[13px] text-[var(--fg-muted)]">
            Ask the recipient for a valid payment link or create one on the Receive page.
          </p>
          <Link
            href="/receive"
            className="mt-4 inline-flex h-9 items-center rounded-[8px] border border-[var(--border-strong)] px-3.5 text-[13px] font-medium text-[var(--fg)] hover:bg-[var(--bg-subtle)]"
          >
            Go to Receive
          </Link>
        </div>
      ) : (
        <div className="max-w-[680px] space-y-8">
          <dl className="divide-y divide-[var(--border)] border-y border-[var(--border)]">
            <div className="grid grid-cols-1 gap-2 py-3.5 sm:grid-cols-12">
              <dt className="text-[13px] font-medium text-[var(--fg-muted)] sm:col-span-4">
                Recipient
              </dt>
              <dd className="font-mono text-[13px] break-all text-[var(--fg)] sm:col-span-8">
                {shortenShieldedAddress(initialShielded, 22, 16)}
              </dd>
            </div>
            <div className="grid grid-cols-1 gap-2 py-3.5 sm:grid-cols-12">
              <dt className="text-[13px] font-medium text-[var(--fg-muted)] sm:col-span-4">
                Verification Code
              </dt>
              <dd className="font-mono text-[13px] tabular-nums text-[var(--fg)] sm:col-span-8">
                {recipientFingerprint}
              </dd>
            </div>
            <div className="grid grid-cols-1 gap-2 py-3.5 sm:grid-cols-12">
              <dt className="text-[13px] font-medium text-[var(--fg-muted)] sm:col-span-4">
                Fee
              </dt>
              <dd className="font-mono text-[13px] text-[var(--fg)] sm:col-span-8">
                {useRelayer ? "0.00 tUSD8 (Gasless)" : "0.00 tUSD8"}
              </dd>
            </div>
          </dl>

          {!mounted || !isConnected ? (
            <div>
              <p className="mb-3 text-[14px] text-[var(--fg-muted)]">
                Connect your wallet to complete this payment.
              </p>
              <ConnectWalletButton />
            </div>
          ) : !keys ? (
            <div>
              <p className="mb-3 text-[14px] text-[var(--fg-muted)]">
                Unlock your private wallet to continue.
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
            <div className="space-y-5">
              <div className="flex items-baseline justify-between border-b border-[var(--border)] pb-3">
                <span className="text-[13px] text-[var(--fg-muted)]">
                  Your Private Balance
                </span>
                <span className="font-mono text-[16px] font-medium tabular-nums text-[var(--fg)]">
                  {formatTusd8(shieldedBalance)} tUSD8
                </span>
              </div>

              <div>
                <label
                  htmlFor="pay-amount"
                  className="block text-[13px] font-medium text-[var(--fg)]"
                >
                  Amount (tUSD8)
                </label>
                <input
                  id="pay-amount"
                  type="text"
                  inputMode="decimal"
                  placeholder="50.00"
                  value={amountInput}
                  onChange={(e) => setAmountInput(e.target.value)}
                  className="mt-1.5 h-10 w-full rounded-[8px] border border-[var(--border-strong)] bg-[var(--bg-elevated)] px-3 font-mono text-[14px] tabular-nums text-[var(--fg)]"
                />
              </div>

              <div>
                <label
                  htmlFor="pay-memo"
                  className="block text-[13px] font-medium text-[var(--fg)]"
                >
                  Note (optional)
                </label>
                <input
                  id="pay-memo"
                  type="text"
                  placeholder="What's this for?"
                  value={memoInput}
                  onChange={(e) => setMemoInput(e.target.value)}
                  className="mt-1.5 h-10 w-full rounded-[8px] border border-[var(--border-strong)] bg-[var(--bg-elevated)] px-3 text-[14px] text-[var(--fg)]"
                />
                <p className={`mt-1 text-[12px] ${memoValid ? "text-[var(--fg-muted)]" : "text-[var(--accent)]"}`}>
                  {memoBytes} / {maxMemoBytes}
                </p>
              </div>

              <label className="flex cursor-pointer items-start gap-3 pt-1">
                <input
                  type="checkbox"
                  checked={attachSenderAuth}
                  onChange={(e) => setAttachSenderAuth(e.target.checked)}
                  className="mt-1 h-4 w-4 accent-[var(--accent)]"
                />
                <span className="text-[13px] leading-[1.5] text-[var(--fg-muted)]">
                  Let the recipient verify that I sent this payment.
                </span>
              </label>

              <div className="rounded-[8px] border border-[var(--border)] bg-[var(--bg-subtle)] px-4 py-3">
                <div className="flex flex-col justify-between gap-2.5 sm:flex-row sm:items-center">
                  <div>
                    <p className="text-[13px] font-medium text-[var(--fg)]">
                      Gas Fee
                    </p>
                    <p className="mt-0.5 text-[12px] text-[var(--fg-muted)]">
                      {useRelayer
                        ? "Gasless — no gas fee required."
                        : "Paid from your wallet (tQDAY)."}
                    </p>
                  </div>
                  {relayerAvailable ? (
                    <div
                      role="radiogroup"
                      aria-label="Gas fee mode"
                      className="grid w-full shrink-0 grid-cols-2 gap-1 rounded-[8px] border border-[var(--border)] bg-[var(--bg-elevated)] p-0.5 sm:inline-flex sm:w-auto"
                    >
                      <button
                        type="button"
                        role="radio"
                        aria-checked={submissionMode === "relayer"}
                        onClick={() => setSubmissionMode("relayer")}
                        className={`h-8 cursor-pointer rounded-[6px] px-2.5 text-[12px] font-medium transition-colors sm:h-7 ${
                          submissionMode === "relayer"
                            ? "bg-[var(--cta-bg)] text-[var(--cta-fg)]"
                            : "text-[var(--fg-muted)] hover:text-[var(--fg)]"
                        }`}
                      >
                        Gasless
                      </button>
                      <button
                        type="button"
                        role="radio"
                        aria-checked={submissionMode === "direct"}
                        onClick={() => setSubmissionMode("direct")}
                        className={`h-8 cursor-pointer rounded-[6px] px-2.5 text-[12px] font-medium transition-colors sm:h-7 ${
                          submissionMode === "direct"
                            ? "bg-[var(--cta-bg)] text-[var(--cta-fg)]"
                            : "text-[var(--fg-muted)] hover:text-[var(--fg)]"
                        }`}
                      >
                        My Wallet
                      </button>
                    </div>
                  ) : null}
                </div>
              </div>

              {coinSelection?.status === "needs_merge" ? (
                <div className="rounded-[8px] border border-[var(--border-strong)] bg-[var(--bg-subtle)] px-4 py-3 text-[13px] text-[var(--fg)]">
                  Max per send:{" "}
                  <span className="font-mono">{formatTusd8(coinSelection.maxSingleTx)} tUSD8</span>.{" "}
                  <Link href="/send" className="underline underline-offset-4">
                    Combine your balance on the Send page
                  </Link>{" "}
                  first.
                </div>
              ) : coinSelection?.status === "insufficient_balance" && parsedAmount ? (
                <p className="text-[13px] text-[var(--accent)]">
                  Insufficient private balance.{" "}
                  <Link href="/send" className="underline underline-offset-4">
                    Deposit tUSD8 on the Send page
                  </Link>{" "}
                  first.
                </p>
              ) : null}

              {stageText ? (
                <p className="text-[13px] font-medium text-[var(--fg)]">{stageText}</p>
              ) : null}

              {txError ? (
                <p className="rounded-[8px] border border-[var(--accent-border)] bg-[var(--accent-soft)] px-4 py-3 text-[13px] text-[var(--fg)]">
                  {txError}
                </p>
              ) : null}

              {txHash ? (
                <div className="rounded-[8px] border border-[var(--border-strong)] bg-[var(--bg-subtle)] px-4 py-3.5">
                  <p className="text-[14px] font-medium text-[var(--fg)]">
                    Payment confirmed.
                  </p>
                  <a
                    href={explorerTxUrl(txHash)}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="mt-1 inline-flex items-center gap-1.5 font-mono text-[13px] text-[var(--fg)] underline decoration-[var(--border-strong)] underline-offset-4"
                  >
                    <span>View on Explorer</span>
                    <HugeiconsIcon icon={Link01Icon} size={13} strokeWidth={1.7} color="currentColor" aria-hidden="true" />
                  </a>
                </div>
              ) : null}

              <button
                type="button"
                onClick={() => void handlePayPrivately()}
                disabled={
                  isSubmitting ||
                  (!useRelayer && onWrongNetwork) ||
                  !poolConfigured ||
                  !parsedAmount ||
                  !memoValid ||
                  coinSelection?.status !== "selected"
                }
                className="inline-flex h-11 w-full cursor-pointer items-center justify-center rounded-[10px] bg-[var(--cta-bg)] px-6 text-[15px] font-medium text-[var(--cta-fg)] transition-opacity hover:opacity-90 disabled:cursor-not-allowed disabled:opacity-50 sm:w-auto"
              >
                {isSubmitting ? "Sending…" : "Pay Privately"}
              </button>
            </div>
          )}
        </div>
      )}
    </AppShell>
  );
}
