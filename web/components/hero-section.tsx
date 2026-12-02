"use client";

import Image from "next/image";
import Link from "next/link";
import { useConnection } from "wagmi";
import { useMounted } from "./app-shell";
import { ConnectWalletButton } from "./connect-wallet-button";

export function HeroSection() {
  const mounted = useMounted();
  const { address, isConnected } = useConnection();
  const walletConnected = mounted && isConnected && Boolean(address);

  return (
    <section className="relative z-20 flex min-h-[100svh] w-full flex-col justify-end bg-[var(--bg)]">
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-0 overflow-hidden"
      >
        <Image
          src="/hero-section-bg-light-mode.png"
          alt=""
          fill
          priority
          sizes="100vw"
          className="theme-light-only select-none object-cover object-[58%_28%] sm:object-[62%_26%]"
        />
        <Image
          src="/hero-section-bg-dark-mode.png"
          alt=""
          fill
          priority
          sizes="100vw"
          className="theme-dark-only select-none object-cover object-[58%_28%] sm:object-[62%_26%]"
        />
        <div className="absolute inset-x-0 bottom-0 h-[58%] bg-gradient-to-t from-[var(--bg)] via-[var(--bg)]/88 to-transparent" />
        <div className="absolute inset-y-0 left-0 w-full bg-gradient-to-r from-[var(--bg)]/80 via-[var(--bg)]/35 to-transparent sm:w-[68%]" />
      </div>

      <div className="relative z-10 mx-auto w-full max-w-[1280px] px-6 pt-36 pb-14 sm:px-10 sm:pb-20">
        <div className="max-w-[640px]">
          <h1 className="text-[clamp(2.75rem,6vw,4.75rem)] font-medium leading-[1.04] tracking-[-0.032em] text-[var(--fg)] text-balance">
            Your private
            <br />
            payment partner.
          </h1>
          <p className="mt-5 max-w-[540px] text-[17px] leading-[1.55] text-[var(--fg-muted)] text-pretty sm:text-[18px]">
            Zero-infrastructure private{" "}
            <span translate="no" className="font-medium text-[var(--fg)]">
              tUSD8
            </span>{" "}
            payments on <span translate="no">QDay Aevum</span> with client-side{" "}
            <span translate="no">Groth16</span> proofs, deterministic{" "}
            <span translate="no">EIP-191</span> identity recovery, and{" "}
            <span className="font-mono text-[16px] text-[var(--fg)]">0</span>{" "}
            protocol fees.
          </p>
          <div className="mt-8 flex flex-wrap items-center gap-3">
            {walletConnected ? (
              <Link
                href="/app"
                className="inline-flex h-11 items-center justify-center rounded-[10px] bg-[var(--cta-bg)] px-6 text-[15px] font-medium text-[var(--cta-fg)] transition-[transform,opacity] duration-150 ease-out hover:opacity-90 active:scale-[0.96]"
              >
                Launch App
              </Link>
            ) : (
              <ConnectWalletButton size="lg" align="left" menuPlacement="top" />
            )}
            <a
              href="#walkthrough"
              className="inline-flex h-11 items-center justify-center rounded-[10px] border border-[var(--border-strong)] bg-[var(--bg)]/80 px-6 text-[15px] font-medium text-[var(--fg)] backdrop-blur-sm transition-[transform,background-color,border-color] duration-150 ease-out hover:bg-[var(--bg-subtle)] active:scale-[0.96]"
            >
              Explore Private Flow
            </a>
          </div>
        </div>
      </div>
    </section>
  );
}
