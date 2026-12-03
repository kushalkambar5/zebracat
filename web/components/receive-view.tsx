"use client";

import { useMemo, useState } from "react";
import Link from "next/link";
import { HugeiconsIcon } from "@hugeicons/react";
import { Copy01Icon, Tick02Icon } from "@hugeicons/core-free-icons";
import { QRCodeSVG } from "qrcode.react";
import { useConnection } from "wagmi";
import { AppShell, useMounted } from "@/components/app-shell";
import { ConnectWalletButton } from "@/components/connect-wallet-button";
import { useShieldedWallet } from "@/components/shielded-wallet-provider";
import { MAX_MEMO_BYTES_ANONYMOUS } from "@/lib/crypto";
import { parseTusd8, utf8ByteLength } from "@/lib/format";

export function ReceiveView() {
  const mounted = useMounted();
  const { isConnected } = useConnection();
  const { keys, isUnlocking, error, unlockWithWallet } = useShieldedWallet();

  const [qrMode, setQrMode] = useState<"address" | "link">("address");
  const [amountInput, setAmountInput] = useState("");
  const [memoInput, setMemoInput] = useState("");
  const [copiedTarget, setCopiedTarget] = useState<"address" | "link" | null>(null);

  const amountValid = amountInput.trim() === "" || parseTusd8(amountInput) !== null;
  const memoBytes = utf8ByteLength(memoInput);
  const memoExceedsMax = memoBytes > MAX_MEMO_BYTES_ANONYMOUS;

  const paymentPath = useMemo(() => {
    if (!keys) return "";
    const params = new URLSearchParams();
    params.set("shielded", keys.shieldedAddress);
    if (amountInput.trim() && parseTusd8(amountInput) !== null) {
      params.set("amount", amountInput.trim());
    }
    if (memoInput.trim() && !memoExceedsMax) {
      params.set("memo", memoInput.trim());
    }
    return `/pay?${params.toString()}`;
  }, [keys, amountInput, memoInput, memoExceedsMax]);

  const paymentUrl =
    mounted && paymentPath ? `${window.location.origin}${paymentPath}` : paymentPath;

  const qrValue =
    !keys ? "" : qrMode === "address" ? keys.shieldedAddress : paymentUrl;

  async function copyText(target: "address" | "link", text: string) {
    if (!text) return;
    try {
      await navigator.clipboard.writeText(text);
      setCopiedTarget(target);
      window.setTimeout(() => {
        setCopiedTarget((cur) => (cur === target ? null : cur));
      }, 1800);
    } catch {
      // Ignore clipboard failures.
    }
  }

  return (
    <AppShell title="Receive">
      {!mounted || !isConnected ? (
        <div className="border-b border-[var(--border)] pb-8">
          <p className="text-[15px] text-[var(--fg-muted)]">
            Connect your wallet to view your receive address.
          </p>
          <div className="mt-4">
            <ConnectWalletButton />
          </div>
        </div>
      ) : !keys ? (
        <div className="border-b border-[var(--border)] pb-8">
          <p className="text-[15px] text-[var(--fg-muted)]">
            Unlock your private wallet to display your QR code and create payment links.
          </p>
          {error ? (
            <p className="mt-3 text-[14px] text-[var(--accent)]">{error}</p>
          ) : null}
          <button
            type="button"
            onClick={() => void unlockWithWallet()}
            disabled={isUnlocking}
            className="mt-4 inline-flex h-10 cursor-pointer items-center justify-center rounded-[8px] bg-[var(--cta-bg)] px-5 text-[14px] font-medium text-[var(--cta-fg)] transition-opacity duration-150 hover:opacity-90 disabled:cursor-wait disabled:opacity-70"
          >
            {isUnlocking ? "Confirm in wallet…" : "Unlock Wallet"}
          </button>
        </div>
      ) : (
        <div className="grid grid-cols-1 gap-10 lg:grid-cols-12 lg:gap-12">
          {/* Left column: QR Code + Verification Code */}
          <div className="min-w-0 lg:col-span-5">
            <div className="grid w-full grid-cols-2 rounded-[8px] border border-[var(--border)] bg-[var(--bg-subtle)] p-0.5 sm:inline-flex sm:w-auto">
              <button
                type="button"
                onClick={() => setQrMode("address")}
                aria-pressed={qrMode === "address"}
                className={`h-8 cursor-pointer rounded-[6px] px-3 text-[12px] font-medium transition-colors ${
                  qrMode === "address"
                    ? "bg-[var(--bg-elevated)] text-[var(--fg)] shadow-[0_1px_2px_rgba(0,0,0,0.08)]"
                    : "text-[var(--fg-muted)] hover:text-[var(--fg)]"
                }`}
              >
                Address QR
              </button>
              <button
                type="button"
                onClick={() => setQrMode("link")}
                aria-pressed={qrMode === "link"}
                className={`h-8 cursor-pointer rounded-[6px] px-3 text-[12px] font-medium transition-colors ${
                  qrMode === "link"
                    ? "bg-[var(--bg-elevated)] text-[var(--fg)] shadow-[0_1px_2px_rgba(0,0,0,0.08)]"
                    : "text-[var(--fg-muted)] hover:text-[var(--fg)]"
                }`}
              >
                Payment Link QR
              </button>
            </div>

            <div className="mt-5 flex justify-center sm:block">
              <div className="inline-block max-w-full rounded-[12px] border border-[var(--border-strong)] bg-white p-4 sm:p-5 [&>svg]:h-auto [&>svg]:max-w-full">
                <QRCodeSVG
                  value={qrValue}
                  size={220}
                  bgColor="#ffffff"
                  fgColor="#000000"
                  level="M"
                />
              </div>
            </div>

            <div className="mt-6 border-t border-[var(--border)] pt-5">
              <p className="text-[12px] font-medium text-[var(--fg-muted)]">
                Verification Code
              </p>
              <p className="mt-1 font-mono text-[15px] font-medium tabular-nums text-[var(--fg)]">
                {keys.identityFingerprint}
              </p>
              <p className="mt-1.5 text-[13px] text-[var(--fg-muted)]">
                Share this code so senders can confirm your address before paying.
              </p>
            </div>
          </div>

          {/* Right column: Full Address + Payment Link */}
          <div className="min-w-0 space-y-8 lg:col-span-7">
            <div>
              <div className="flex items-center justify-between gap-3">
                <h2 className="text-[16px] font-medium text-[var(--fg)]">
                  Your Private Address
                </h2>
                <button
                  type="button"
                  onClick={() => void copyText("address", keys.shieldedAddress)}
                  className="inline-flex h-8 cursor-pointer items-center gap-1.5 rounded-[6px] border border-[var(--border)] bg-[var(--bg-subtle)] px-2.5 text-[12px] font-medium text-[var(--fg)] hover:border-[var(--border-strong)]"
                >
                  <HugeiconsIcon
                    icon={copiedTarget === "address" ? Tick02Icon : Copy01Icon}
                    size={13}
                    strokeWidth={1.75}
                    color="currentColor"
                    aria-hidden="true"
                  />
                  <span>{copiedTarget === "address" ? "Copied" : "Copy Address"}</span>
                </button>
              </div>
              <p className="mt-2.5 rounded-[8px] border border-[var(--border)] bg-[var(--bg-subtle)] p-3.5 font-mono text-[12px] leading-[1.6] break-all text-[var(--fg)]">
                {keys.shieldedAddress}
              </p>
            </div>

            <div className="border-t border-[var(--border)] pt-8">
              <h2 className="text-[16px] font-medium text-[var(--fg)]">
                Request a Payment
              </h2>

              <div className="mt-5 grid grid-cols-1 gap-4 sm:grid-cols-2">
                <div>
                  <label
                    htmlFor="receive-amount"
                    className="block text-[13px] font-medium text-[var(--fg)]"
                  >
                    Amount (tUSD8, optional)
                  </label>
                  <input
                    id="receive-amount"
                    type="text"
                    inputMode="decimal"
                    placeholder="50.00"
                    value={amountInput}
                    onChange={(e) => setAmountInput(e.target.value)}
                    className="mt-1.5 h-10 w-full rounded-[8px] border border-[var(--border-strong)] bg-[var(--bg-elevated)] px-3 font-mono text-[14px] tabular-nums text-[var(--fg)] placeholder:text-[var(--fg-subtle)]"
                  />
                  {!amountValid ? (
                    <p className="mt-1 text-[12px] text-[var(--accent)]">
                      Enter a valid amount.
                    </p>
                  ) : null}
                </div>

                <div>
                  <label
                    htmlFor="receive-memo"
                    className="block text-[13px] font-medium text-[var(--fg)]"
                  >
                    Note (optional)
                  </label>
                  <input
                    id="receive-memo"
                    type="text"
                    placeholder="What's this for?"
                    value={memoInput}
                    onChange={(e) => setMemoInput(e.target.value)}
                    className="mt-1.5 h-10 w-full rounded-[8px] border border-[var(--border-strong)] bg-[var(--bg-elevated)] px-3 text-[14px] text-[var(--fg)] placeholder:text-[var(--fg-subtle)]"
                  />
                  <p
                    className={`mt-1 text-[12px] ${
                      memoExceedsMax
                        ? "text-[var(--accent)]"
                        : "text-[var(--fg-muted)]"
                    }`}
                  >
                    {memoBytes} / {MAX_MEMO_BYTES_ANONYMOUS}
                  </p>
                </div>
              </div>

              <div className="mt-5">
                <p className="text-[12px] font-medium text-[var(--fg-muted)]">
                  Payment Link
                </p>
                <p className="mt-1.5 rounded-[8px] border border-[var(--border)] bg-[var(--bg-subtle)] p-3 font-mono text-[12px] leading-[1.55] break-all text-[var(--fg)]">
                  {paymentUrl}
                </p>

                <div className="mt-4 flex flex-col gap-3 sm:flex-row sm:flex-wrap sm:items-center">
                  <button
                    type="button"
                    onClick={() => void copyText("link", paymentUrl)}
                    disabled={!amountValid || memoExceedsMax}
                    className="inline-flex h-10 w-full cursor-pointer items-center justify-center gap-2 rounded-[8px] bg-[var(--cta-bg)] px-4 text-[14px] font-medium text-[var(--cta-fg)] transition-opacity hover:opacity-90 disabled:cursor-not-allowed disabled:opacity-50 sm:w-auto"
                  >
                    <HugeiconsIcon
                      icon={copiedTarget === "link" ? Tick02Icon : Copy01Icon}
                      size={14}
                      strokeWidth={1.75}
                      color="currentColor"
                      aria-hidden="true"
                    />
                    <span>{copiedTarget === "link" ? "Link Copied" : "Copy Payment Link"}</span>
                  </button>

                  <Link
                    href={paymentPath}
                    className="inline-flex h-10 w-full items-center justify-center rounded-[8px] border border-[var(--border-strong)] px-4 text-[14px] font-medium text-[var(--fg)] transition-colors hover:bg-[var(--bg-subtle)] sm:w-auto"
                  >
                    Preview
                  </Link>
                </div>
              </div>
            </div>
          </div>
        </div>
      )}
    </AppShell>
  );
}
