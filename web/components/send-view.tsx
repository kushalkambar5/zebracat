"use client";

import { useEffect, useMemo, useState } from "react";
import { HugeiconsIcon } from "@hugeicons/react";
import { Link01Icon } from "@hugeicons/core-free-icons";
import { isAddress, type Address, type Hex } from "viem";
import { useChainId, useConnection, useReadContract, useWriteContract } from "wagmi";
import { AppShell, useMounted } from "@/components/app-shell";
import { ConnectWalletButton } from "@/components/connect-wallet-button";
import { useShieldedWallet } from "@/components/shielded-wallet-provider";
import { MAX_MEMO_BYTES_ANONYMOUS, MAX_MEMO_BYTES_AUTHENTICATED } from "@/lib/crypto";
import {
  explorerTxUrl,
  formatTusd8,
  parseTusd8,
  utf8ByteLength,
} from "@/lib/format";
import {
  computeIdentityCommitment,
  decodeShieldedAddress,
  formatIdentityFingerprint,
  isValidShieldedAddress,
} from "@/lib/keys";
import { buildMergeNotesPlan, selectNotesForSpend } from "@/lib/notes";
import {
  fetchRelayerStatus,
  submitViaRelayer,
  type RelayerStatus,
} from "@/lib/relayer";
import {
  createAevumPublicClient,
  ERC20_ABI,
  qdayAevum,
  SHIELDED_POOL_ABI,
  SHIELDED_POOL_ADDRESS,
  TUSD8_ADDRESS,
  TUSD8_ASSET_ID,
} from "@/lib/wagmi";
import { generateTransactProof, prepareTransactPayload } from "@/lib/zk";

type SendTab = "shield" | "transfer" | "unshield";
type SubmissionMode = "relayer" | "direct";

export function SendView() {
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

  const [tab, setTab] = useState<SendTab>("transfer");
  const [amountInput, setAmountInput] = useState("");
  const [recipientShielded, setRecipientShielded] = useState("");
  const [unshieldAddress, setUnshieldAddress] = useState("");
  const [memoInput, setMemoInput] = useState("");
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
  const useRelayer =
    tab !== "shield" && relayerAvailable && submissionMode === "relayer";
  const mergeUsesRelayer = relayerAvailable && submissionMode === "relayer";

  const { data: walletTusd8, refetch: refetchWalletTusd8 } = useReadContract({
    address: TUSD8_ADDRESS,
    abi: ERC20_ABI,
    functionName: "balanceOf",
    args: address ? [address] : undefined,
    chainId: qdayAevum.id,
    query: { enabled: mounted && isConnected && Boolean(address) },
  });

  const { data: allowance, refetch: refetchAllowance } = useReadContract({
    address: TUSD8_ADDRESS,
    abi: ERC20_ABI,
    functionName: "allowance",
    args: address ? [address, SHIELDED_POOL_ADDRESS] : undefined,
    chainId: qdayAevum.id,
    query: { enabled: mounted && isConnected && Boolean(address) && poolConfigured },
  });

  const effectiveChainId = connectedChainId ?? activeChainId;
  const onWrongNetwork = isConnected && effectiveChainId !== qdayAevum.id;

  const parsedAmount = parseTusd8(amountInput);
  const memoBytes = utf8ByteLength(memoInput);
  const maxMemoBytes =
    tab === "transfer" && attachSenderAuth
      ? MAX_MEMO_BYTES_AUTHENTICATED
      : MAX_MEMO_BYTES_ANONYMOUS;
  const memoValid = memoBytes <= maxMemoBytes;

  const trimmedShielded = recipientShielded.trim();
  const shieldedRecipientValid =
    trimmedShielded.length > 0 && isValidShieldedAddress(trimmedShielded);
  const recipientFingerprint = useMemo(() => {
    if (!shieldedRecipientValid) return null;
    const parts = decodeShieldedAddress(trimmedShielded);
    return formatIdentityFingerprint(
      computeIdentityCommitment(parts.ownerPubKey, parts.encPubKey, parts.authPubKey)
    );
  }, [shieldedRecipientValid, trimmedShielded]);

  const trimmedUnshieldAddr = unshieldAddress.trim();
  const unshieldAddrValid =
    trimmedUnshieldAddr.length > 0 && isAddress(trimmedUnshieldAddr);

  const coinSelection = useMemo(() => {
    if (!keys || !parsedAmount || tab === "shield") return null;
    return selectNotesForSpend(notes, parsedAmount);
  }, [keys, notes, parsedAmount, tab]);

  function resetFeedback(nextTab?: SendTab) {
    if (nextTab) setTab(nextTab);
    setTxError(null);
    setTxHash(null);
    setStageText(null);
  }

  async function executeMergeNotes() {
    if (!keys || !address || coinSelection?.status !== "needs_merge") return;
    setIsSubmitting(true);
    setTxError(null);
    setTxHash(null);

    try {
      const plan = buildMergeNotesPlan(coinSelection.mergeCandidates, keys.shieldedAddress);
      const submitterAddr =
        mergeUsesRelayer && relayerStatus?.relayerAddress
          ? relayerStatus.relayerAddress
          : address;
      setStageText("Preparing balance…");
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
        inputNotes: plan.inputNotes,
        outputNotes: [
          {
            amount: plan.consolidatedAmount,
            recipientAddress: plan.recipientAddress,
            memo: plan.memo,
          },
        ],
      });

      setStageText("Preparing transaction…");
      const { proof } = await generateTransactProof(prepared);

      let hash: Hex;
      if (mergeUsesRelayer) {
        setStageText("Submitting…");
        const relayed = await submitViaRelayer(
          proof,
          prepared.extData,
          prepared.encryptedNotes
        );
        hash = relayed.txHash;
      } else {
        setStageText("Confirm in your wallet…");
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
        throw new Error("Could not combine balance.");
      }

      setTxHash(hash);
      setStageText("Updating balance…");
      await syncNow();
      setStageText(null);
    } catch (err) {
      setTxError(
        err instanceof Error && /rejected|denied/i.test(err.message)
          ? "Transaction cancelled."
          : err instanceof Error
            ? err.message
            : "Could not combine balance."
      );
      setStageText(null);
    } finally {
      setIsSubmitting(false);
    }
  }

  async function handleSubmit() {
    if (!keys || !address || !parsedAmount) return;
    if (!poolConfigured) {
      setTxError("Private wallet service is not configured yet.");
      return;
    }

    setIsSubmitting(true);
    setTxError(null);
    setTxHash(null);

    try {
      const publicClient = createAevumPublicClient();
      const deadline = BigInt(Math.floor(Date.now() / 1000) + 3600);

      if (tab === "shield") {
        if (walletTusd8 !== undefined && parsedAmount > walletTusd8) {
          throw new Error("Insufficient wallet balance.");
        }

        const currentAllowance = allowance ?? 0n;
        if (currentAllowance < parsedAmount) {
          setStageText("Approving tUSD8 in your wallet…");
          const approveHash = await writeContractAsync({
            address: TUSD8_ADDRESS,
            abi: ERC20_ABI,
            functionName: "approve",
            args: [SHIELDED_POOL_ADDRESS, parsedAmount],
            chainId: qdayAevum.id,
          });
          const approveReceipt = await publicClient.waitForTransactionReceipt({
            hash: approveHash,
          });
          if (approveReceipt.status !== "success") {
            throw new Error("Approval failed.");
          }
          await refetchAllowance();
        }

        setStageText("Preparing deposit…");
        const prepared = await prepareTransactPayload({
          chainId: BigInt(qdayAevum.id),
          poolAddress: SHIELDED_POOL_ADDRESS,
          assetId: TUSD8_ASSET_ID,
          tree,
          keys,
          submitter: address,
          publicInflow: parsedAmount,
          publicOutflow: 0n,
          deadline,
          inputNotes: [],
          outputNotes: [
            {
              amount: parsedAmount,
              recipientAddress: keys.shieldedAddress,
              memo: memoInput,
            },
          ],
        });

        setStageText("Preparing deposit…");
        const { proof } = await generateTransactProof(prepared);

        setStageText("Confirm deposit in your wallet…");
        const hash = await writeContractAsync({
          address: SHIELDED_POOL_ADDRESS,
          abi: SHIELDED_POOL_ABI,
          functionName: "transact",
          args: [proof, prepared.extData, prepared.encryptedNotes],
          chainId: qdayAevum.id,
        });

        setStageText("Confirming…");
        const receipt = await publicClient.waitForTransactionReceipt({ hash });
        if (receipt.status !== "success") {
          throw new Error("Deposit failed.");
        }

        setTxHash(hash);
        await refetchWalletTusd8();
      } else if (tab === "transfer") {
        if (!shieldedRecipientValid || !memoValid) {
          throw new Error("Enter a valid recipient address and note.");
        }
        if (coinSelection?.status !== "selected") {
          throw new Error("Combine your balance first to send this amount.");
        }

        const submitterAddr =
          useRelayer && relayerStatus?.relayerAddress
            ? relayerStatus.relayerAddress
            : address;

        setStageText("Preparing transfer…");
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
              recipientAddress: trimmedShielded,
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

        setStageText("Preparing transfer…");
        const { proof } = await generateTransactProof(prepared);

        let hash: Hex;
        if (useRelayer) {
          setStageText("Sending…");
          const relayed = await submitViaRelayer(
            proof,
            prepared.extData,
            prepared.encryptedNotes
          );
          hash = relayed.txHash;
        } else {
          setStageText("Confirm transfer in your wallet…");
          hash = await writeContractAsync({
            address: SHIELDED_POOL_ADDRESS,
            abi: SHIELDED_POOL_ABI,
            functionName: "transact",
            args: [proof, prepared.extData, prepared.encryptedNotes],
            chainId: qdayAevum.id,
          });
        }

        setStageText("Confirming…");
        const receipt = await publicClient.waitForTransactionReceipt({ hash });
        if (receipt.status !== "success") {
          throw new Error("Transfer failed.");
        }

        setTxHash(hash);
      } else {
        if (!unshieldAddrValid) {
          throw new Error("Enter a valid destination wallet address.");
        }
        if (coinSelection?.status !== "selected") {
          throw new Error("Combine your balance first to withdraw this amount.");
        }

        const submitterAddr =
          useRelayer && relayerStatus?.relayerAddress
            ? relayerStatus.relayerAddress
            : address;

        setStageText("Preparing withdrawal…");
        const prepared = await prepareTransactPayload({
          chainId: BigInt(qdayAevum.id),
          poolAddress: SHIELDED_POOL_ADDRESS,
          assetId: TUSD8_ASSET_ID,
          tree,
          keys,
          submitter: submitterAddr,
          recipient: trimmedUnshieldAddr as Address,
          publicInflow: 0n,
          publicOutflow: parsedAmount,
          deadline,
          inputNotes: coinSelection.selectedNotes,
          outputNotes:
            coinSelection.changeAmount > 0n
              ? [
                  {
                    amount: coinSelection.changeAmount,
                    recipientAddress: keys.shieldedAddress,
                    memo: "Withdrawal change",
                  },
                ]
              : [],
        });

        setStageText("Preparing withdrawal…");
        const { proof } = await generateTransactProof(prepared);

        let hash: Hex;
        if (useRelayer) {
          setStageText("Submitting withdrawal…");
          const relayed = await submitViaRelayer(
            proof,
            prepared.extData,
            prepared.encryptedNotes
          );
          hash = relayed.txHash;
        } else {
          setStageText("Confirm withdrawal in your wallet…");
          hash = await writeContractAsync({
            address: SHIELDED_POOL_ADDRESS,
            abi: SHIELDED_POOL_ABI,
            functionName: "transact",
            args: [proof, prepared.extData, prepared.encryptedNotes],
            chainId: qdayAevum.id,
          });
        }

        setStageText("Confirming…");
        const receipt = await publicClient.waitForTransactionReceipt({ hash });
        if (receipt.status !== "success") {
          throw new Error("Withdrawal failed.");
        }

        setTxHash(hash);
        await refetchWalletTusd8();
      }

      setStageText("Updating balance…");
      await syncNow();
      setStageText(null);
    } catch (err) {
      setTxError(
        err instanceof Error && /rejected|denied/i.test(err.message)
          ? "Transaction cancelled."
          : err instanceof Error
            ? err.message
            : "Transaction failed."
      );
      setStageText(null);
    } finally {
      setIsSubmitting(false);
    }
  }

  const requiresAevumNetwork = tab === "shield" || !useRelayer;
  const canSubmit =
    Boolean(keys) &&
    Boolean(address) &&
    poolConfigured &&
    (!requiresAevumNetwork || !onWrongNetwork) &&
    !isSubmitting &&
    Boolean(parsedAmount) &&
    (tab === "shield"
      ? memoValid && (walletTusd8 === undefined || parsedAmount! <= walletTusd8)
      : tab === "transfer"
        ? shieldedRecipientValid && memoValid && coinSelection?.status === "selected"
        : unshieldAddrValid && coinSelection?.status === "selected");

  return (
    <AppShell title="Deposit, Send & Withdraw">
      {/* Top hairline summary */}
      <div className="grid grid-cols-1 divide-y divide-[var(--border)] border-y border-[var(--border)] sm:grid-cols-3 sm:divide-x sm:divide-y-0">
        <div className="py-4 sm:pr-6">
          <p className="text-[12px] text-[var(--fg-muted)]">Private Balance</p>
          <p className="mt-1 font-mono text-[20px] font-medium tabular-nums text-[var(--fg)]">
            {keys ? `${formatTusd8(shieldedBalance)} tUSD8` : "Locked"}
          </p>
        </div>
        <div className="py-4 sm:px-6">
          <p className="text-[12px] text-[var(--fg-muted)]">Wallet Balance</p>
          <p className="mt-1 font-mono text-[20px] font-medium tabular-nums text-[var(--fg)]">
            {mounted && isConnected && walletTusd8 !== undefined
              ? `${formatTusd8(walletTusd8)} tUSD8`
              : "—"}
          </p>
        </div>
        <div className="py-4 sm:pl-6">
          <p className="text-[12px] text-[var(--fg-muted)]">Fee</p>
          <p className="mt-1 font-mono text-[20px] font-medium tabular-nums text-[var(--fg)]">
            0.00 tUSD8
          </p>
        </div>
      </div>

      {!mounted || !isConnected ? (
        <div className="mt-8">
          <p className="mb-3 text-[14px] text-[var(--fg-muted)]">
            Connect your wallet to deposit, send, or withdraw tUSD8.
          </p>
          <ConnectWalletButton />
        </div>
      ) : !keys ? (
        <div className="mt-8">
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
        <div className="mt-8 max-w-[680px]">
          <div
            role="tablist"
            aria-label="Transaction type"
            className="grid w-full grid-cols-3 gap-1 rounded-[10px] border border-[var(--border)] bg-[var(--bg-subtle)] p-1 sm:inline-flex sm:w-auto"
          >
            {(
              [
                { id: "shield", label: "Deposit" },
                { id: "transfer", label: "Send" },
                { id: "unshield", label: "Withdraw" },
              ] as const
            ).map((item) => (
              <button
                key={item.id}
                type="button"
                role="tab"
                aria-selected={tab === item.id}
                onClick={() => resetFeedback(item.id)}
                className={`h-9 cursor-pointer rounded-[6px] px-2.5 text-[13px] font-medium whitespace-nowrap transition-colors sm:px-3.5 ${
                  tab === item.id
                    ? "bg-[var(--bg-elevated)] text-[var(--fg)] shadow-[0_1px_2px_rgba(0,0,0,0.08)] dark:shadow-[0_0_0_1px_rgba(255,255,255,0.12)]"
                    : "text-[var(--fg-muted)] hover:text-[var(--fg)]"
                }`}
              >
                {item.label}
              </button>
            ))}
          </div>

          <div className="mt-6 space-y-5">
            {tab === "transfer" ? (
              <div>
                <label
                  htmlFor="send-zc1"
                  className="block text-[13px] font-medium text-[var(--fg)]"
                >
                  Recipient Address
                </label>
                <input
                  id="send-zc1"
                  type="text"
                  placeholder="zc1..."
                  value={recipientShielded}
                  onChange={(e) => setRecipientShielded(e.target.value)}
                  className="mt-1.5 h-10 w-full rounded-[8px] border border-[var(--border-strong)] bg-[var(--bg-elevated)] px-3 font-mono text-[13px] text-[var(--fg)] placeholder:text-[var(--fg-subtle)]"
                />
                {trimmedShielded && !shieldedRecipientValid ? (
                  <p className="mt-1 text-[12px] text-[var(--accent)]">
                    Enter a valid private address.
                  </p>
                ) : recipientFingerprint ? (
                  <p className="mt-1 font-mono text-[12px] text-[var(--fg-muted)]">
                    Verification Code: {recipientFingerprint}
                  </p>
                ) : null}
              </div>
            ) : null}

            {tab === "unshield" ? (
              <div>
                <div className="flex items-center justify-between">
                  <label
                    htmlFor="unshield-addr"
                    className="block text-[13px] font-medium text-[var(--fg)]"
                  >
                    Destination Wallet Address
                  </label>
                  {address ? (
                    <button
                      type="button"
                      onClick={() => setUnshieldAddress(address)}
                      className="cursor-pointer text-[12px] font-medium text-[var(--fg-muted)] underline underline-offset-4 hover:text-[var(--fg)]"
                    >
                      Use My Wallet
                    </button>
                  ) : null}
                </div>
                <input
                  id="unshield-addr"
                  type="text"
                  placeholder="0x..."
                  value={unshieldAddress}
                  onChange={(e) => setUnshieldAddress(e.target.value)}
                  className="mt-1.5 h-10 w-full rounded-[8px] border border-[var(--border-strong)] bg-[var(--bg-elevated)] px-3 font-mono text-[13px] text-[var(--fg)] placeholder:text-[var(--fg-subtle)]"
                />
                {trimmedUnshieldAddr && !unshieldAddrValid ? (
                  <p className="mt-1 text-[12px] text-[var(--accent)]">
                    Enter a valid wallet address.
                  </p>
                ) : null}
              </div>
            ) : null}

            <div>
              <div className="flex items-center justify-between">
                <label
                  htmlFor="send-amount"
                  className="block text-[13px] font-medium text-[var(--fg)]"
                >
                  Amount (tUSD8)
                </label>
                {tab === "shield" && walletTusd8 !== undefined && walletTusd8 > 0n ? (
                  <button
                    type="button"
                    onClick={() => setAmountInput(formatTusd8(walletTusd8, 0).replace(/,/g, ""))}
                    className="cursor-pointer text-[12px] font-medium text-[var(--fg-muted)] underline underline-offset-4 hover:text-[var(--fg)]"
                  >
                    Max ({formatTusd8(walletTusd8)})
                  </button>
                ) : tab !== "shield" && shieldedBalance > 0n ? (
                  <button
                    type="button"
                    onClick={() => setAmountInput(formatTusd8(shieldedBalance, 0).replace(/,/g, ""))}
                    className="cursor-pointer text-[12px] font-medium text-[var(--fg-muted)] underline underline-offset-4 hover:text-[var(--fg)]"
                  >
                    Max ({formatTusd8(shieldedBalance)})
                  </button>
                ) : null}
              </div>
              <input
                id="send-amount"
                type="text"
                inputMode="decimal"
                placeholder="10.00"
                value={amountInput}
                onChange={(e) => setAmountInput(e.target.value)}
                className="mt-1.5 h-10 w-full rounded-[8px] border border-[var(--border-strong)] bg-[var(--bg-elevated)] px-3 font-mono text-[14px] tabular-nums text-[var(--fg)] placeholder:text-[var(--fg-subtle)]"
              />
              {amountInput.trim() !== "" && !parsedAmount ? (
                <p className="mt-1 text-[12px] text-[var(--accent)]">
                  Enter a valid amount.
                </p>
              ) : tab === "shield" &&
                parsedAmount &&
                walletTusd8 !== undefined &&
                parsedAmount > walletTusd8 ? (
                <p className="mt-1 text-[12px] text-[var(--accent)]">
                  Amount exceeds your wallet balance.
                </p>
              ) : null}
            </div>

            {tab !== "unshield" ? (
              <div>
                <label
                  htmlFor="send-memo"
                  className="block text-[13px] font-medium text-[var(--fg)]"
                >
                  Note (optional)
                </label>
                <input
                  id="send-memo"
                  type="text"
                  placeholder={tab === "shield" ? "Deposit note" : "What's this for?"}
                  value={memoInput}
                  onChange={(e) => setMemoInput(e.target.value)}
                  className="mt-1.5 h-10 w-full rounded-[8px] border border-[var(--border-strong)] bg-[var(--bg-elevated)] px-3 text-[14px] text-[var(--fg)] placeholder:text-[var(--fg-subtle)]"
                />
                <p
                  className={`mt-1 text-[12px] ${
                    memoValid ? "text-[var(--fg-muted)]" : "text-[var(--accent)]"
                  }`}
                >
                  {memoBytes} / {maxMemoBytes}
                </p>
              </div>
            ) : null}

            {tab === "transfer" ? (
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
            ) : null}

            {tab !== "shield" ? (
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
            ) : null}

            {tab !== "shield" && coinSelection?.status === "needs_merge" ? (
              <div className="flex flex-col justify-between gap-3 rounded-[8px] border border-[var(--border-strong)] bg-[var(--bg-subtle)] px-4 py-3 sm:flex-row sm:items-center">
                <div>
                  <p className="text-[13px] font-medium text-[var(--fg)]">
                    Max per send:{" "}
                    <span className="font-mono">{formatTusd8(coinSelection.maxSingleTx)} tUSD8</span>
                  </p>
                  <p className="mt-0.5 text-[12px] text-[var(--fg-muted)]">
                    Combine your balance first to send larger amounts in one transaction.
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => void executeMergeNotes()}
                  disabled={isSubmitting || (!mergeUsesRelayer && onWrongNetwork) || !poolConfigured}
                  className="inline-flex h-9 w-full shrink-0 cursor-pointer items-center justify-center rounded-[8px] bg-[var(--cta-bg)] px-4 text-[13px] font-medium text-[var(--cta-fg)] hover:opacity-90 disabled:opacity-50 sm:w-auto"
                >
                  Combine Balance
                </button>
              </div>
            ) : tab !== "shield" && coinSelection?.status === "insufficient_balance" && parsedAmount ? (
              <p className="text-[13px] text-[var(--accent)]">
                Insufficient private balance ({formatTusd8(coinSelection.totalBalance)} tUSD8 available).
              </p>
            ) : null}

            {stageText ? (
              <p aria-live="polite" className="text-[13px] font-medium text-[var(--fg)]">
                {stageText}
              </p>
            ) : null}

            {txError ? (
              <p className="rounded-[8px] border border-[var(--accent-border)] bg-[var(--accent-soft)] px-4 py-3 text-[13px] text-[var(--fg)]">
                {txError}
              </p>
            ) : null}

            {txHash ? (
              <div className="rounded-[8px] border border-[var(--border-strong)] bg-[var(--bg-subtle)] px-4 py-3.5">
                <p className="text-[14px] font-medium text-[var(--fg)]">
                  Transaction confirmed.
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
              onClick={() => void handleSubmit()}
              disabled={!canSubmit}
              className="inline-flex h-11 w-full cursor-pointer items-center justify-center rounded-[10px] bg-[var(--cta-bg)] px-6 text-[15px] font-medium text-[var(--cta-fg)] transition-opacity hover:opacity-90 disabled:cursor-not-allowed disabled:opacity-50 sm:w-auto"
            >
              {isSubmitting
                ? "Processing…"
                : tab === "shield"
                  ? "Deposit tUSD8"
                  : tab === "transfer"
                    ? "Send Privately"
                    : "Withdraw tUSD8"}
            </button>
          </div>
        </div>
      )}
    </AppShell>
  );
}
