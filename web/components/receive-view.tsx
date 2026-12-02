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
import { MAX_MEMO_BYTES_ANONYMOUS, MAX_MEMO_BYTES_AUTHENTICATED } from "@/lib/crypto";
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
  const memoExceedsAuth = memoBytes > MAX_MEMO_BYTES_AUTHENTICATED;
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
    <AppShell
      title="Receive Privately"
      description="Share your compact zc1... shielded address or generate a stateless /pay link. Senders only need this off-chain identifier—no on-chain registration or backend server required."
    >
      {!mounted || !isConnected ? (
        <div className="border-b border-[var(--border)] pb-8">
          <p className="text-[15px] text-[var(--fg-muted)]">
            Connect your wallet to derive and display your deterministic zc1… shielded address.
          </p>
          <div className="mt-4">
            <ConnectWalletButton />
          </div>
        </div>
      ) : !keys ? (
        <div className="border-b border-[var(--border)] pb-8">
          <p className="text-[15px] text-[var(--fg-muted)]">
            Unlock your shielded identity with one EIP-191 signature (costs zero gas) to display your QR code and generate payment links.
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
            {isUnlocking ? "Waiting for MetaMask…" : "Unlock Shielded Identity"}
          </button>
        </div>
      ) : (
        <div className="grid grid-cols-1 gap-12 lg:grid-cols-12">
          {/* Left column: QR Code + Identity Fingerprint */}
          <div className="lg:col-span-5">
            <div className="inline-flex rounded-[8px] border border-[var(--border)] bg-[var(--bg-subtle)] p-0.5">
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
                Shielded Address QR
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

            <div className="mt-5 inline-block rounded-[12px] border border-[var(--border-strong)] bg-white p-5">
              <QRCodeSVG
                value={qrValue}
                size={220}
                bgColor="#ffffff"
                fgColor="#000000"
                level="M"
              />
            </div>

            <div className="mt-6 border-t border-[var(--border)] pt-5">
              <p className="text-[12px] font-medium text-[var(--fg-muted)]">
                Identity Fingerprint (Poseidon3)
              </p>
              <p className="mt-1 font-mono text-[15px] font-medium tabular-nums text-[var(--fg)]">
                {keys.identityFingerprint}
              </p>
              <p className="mt-1.5 text-[13px] text-[var(--fg-muted)]">
                Share this fingerprint out-of-band so payers can confirm your address before sending.
              </p>
            </div>
          </div>

          {/* Right column: Full zc1... + Stateless Payment Link Generator */}
          <div className="space-y-8 lg:col-span-7">
            <div>
              <div className="flex items-center justify-between gap-3">
                <h2 className="text-[16px] font-medium text-[var(--fg)]">
                  Your Shielded Address (zc1…)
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
                Stateless Payment Link Generator
              </h2>
              <p className="mt-1 text-[13px] text-[var(--fg-muted)]">
                Encodes your zc1… address, optional tUSD8 amount, and memo directly in the URL query string.
              </p>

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
                      Enter a positive amount with up to 6 decimals.
                    </p>
                  ) : null}
                </div>

                <div>
                  <label
                    htmlFor="receive-memo"
                    className="block text-[13px] font-medium text-[var(--fg)]"
                  >
                    Memo (optional)
                  </label>
                  <input
                    id="receive-memo"
                    type="text"
                    placeholder="Invoice #42"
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
                    {memoBytes} bytes ({MAX_MEMO_BYTES_AUTHENTICATED}B max with verified sender; {MAX_MEMO_BYTES_ANONYMOUS}B anonymous)
                    {memoExceedsAuth && !memoExceedsMax
                      ? " — sender must pay anonymously"
                      : ""}
                  </p>
                </div>
              </div>

              <div className="mt-5">
                <p className="text-[12px] font-medium text-[var(--fg-muted)]">
                  Shareable Link
                </p>
                <p className="mt-1.5 rounded-[8px] border border-[var(--border)] bg-[var(--bg-subtle)] p-3 font-mono text-[12px] leading-[1.55] break-all text-[var(--fg)]">
                  {paymentUrl}
                </p>

                <div className="mt-4 flex flex-wrap items-center gap-3">
                  <button
                    type="button"
                    onClick={() => void copyText("link", paymentUrl)}
                    disabled={!amountValid || memoExceedsMax}
                    className="inline-flex h-10 cursor-pointer items-center gap-2 rounded-[8px] bg-[var(--cta-bg)] px-4 text-[14px] font-medium text-[var(--cta-fg)] transition-opacity hover:opacity-90 disabled:cursor-not-allowed disabled:opacity-50"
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
                    className="inline-flex h-10 items-center justify-center rounded-[8px] border border-[var(--border-strong)] px-4 text-[14px] font-medium text-[var(--fg)] transition-colors hover:bg-[var(--bg-subtle)]"
                  >
                    Preview Checkout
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
