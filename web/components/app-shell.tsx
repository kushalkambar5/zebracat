"use client";

import { useState, useSyncExternalStore, type ReactNode } from "react";
import { useChainId, useConnection, useSwitchChain } from "wagmi";
import { Navbar } from "@/components/navbar";
import {
  addQdayAevumNetwork,
  QDAY_AEVUM_ADD_CHAIN_PARAM,
  qdayAevum,
} from "@/lib/wagmi";

function subscribeMounted() {
  return () => {};
}

export function useMounted() {
  return useSyncExternalStore(
    subscribeMounted,
    () => true,
    () => false
  );
}

function getErrorCode(err: unknown): number | undefined {
  if (typeof err !== "object" || err === null) return undefined;
  if ("code" in err && typeof (err as { code?: unknown }).code === "number") {
    return (err as { code: number }).code;
  }
  if ("cause" in err) {
    return getErrorCode((err as { cause?: unknown }).cause);
  }
  return undefined;
}

export function AppShell({
  title,
  description,
  children,
}: {
  title: string;
  description?: string;
  children: ReactNode;
}) {
  const mounted = useMounted();
  const {
    isConnected,
    chainId: connectedChainId,
    connector: activeConnector,
  } = useConnection();
  const activeChainId = useChainId();
  const { mutateAsync: switchChainAsync, isPending: isSwitching } = useSwitchChain();
  const [switchError, setSwitchError] = useState<string | null>(null);

  const effectiveChainId = connectedChainId ?? activeChainId;
  const isWrongNetwork = mounted && isConnected && effectiveChainId !== qdayAevum.id;

  async function handleSwitchNetwork() {
    setSwitchError(null);
    try {
      await switchChainAsync({
        chainId: qdayAevum.id,
        addEthereumChainParameter: QDAY_AEVUM_ADD_CHAIN_PARAM,
      });
    } catch (err) {
      const code = getErrorCode(err);
      if (code === 4902) {
        try {
          await addQdayAevumNetwork(activeConnector);
        } catch {
          setSwitchError("Could not add QDay Aevum Testnet (44005) to your wallet.");
        }
      } else {
        setSwitchError("Network switch cancelled or rejected in wallet.");
      }
    }
  }

  return (
    <div className="flex min-h-screen flex-col bg-[var(--bg)] text-[var(--fg)]">
      <Navbar />
      <main
        id="main-content"
        className="mx-auto w-full max-w-[1120px] flex-1 px-4 pt-24 pb-24 sm:px-6 sm:pt-28 md:px-10 md:pb-20"
      >
        {isWrongNetwork ? (
          <div className="mb-8 flex flex-col justify-between gap-4 rounded-[10px] border border-[var(--accent-border)] bg-[var(--accent-soft)] px-4 py-4 sm:flex-row sm:items-center sm:px-5">
            <div className="min-w-0">
              <p className="text-[14px] font-medium text-[var(--fg)]">
                Switch your wallet to QDay Aevum Testnet (Chain 44005).
              </p>
              <p className="mt-0.5 text-[13px] text-[var(--fg-muted)]">
                Currently connected to chain {effectiveChainId}. Transactions and tUSD8 balances require Chain 44005.
              </p>
              {switchError ? (
                <p className="mt-1 text-[13px] text-[var(--accent)]">{switchError}</p>
              ) : null}
            </div>
            <button
              type="button"
              onClick={handleSwitchNetwork}
              disabled={isSwitching}
              className="inline-flex h-10 w-full shrink-0 cursor-pointer items-center justify-center rounded-[8px] bg-[var(--cta-bg)] px-4 text-[13px] font-medium text-[var(--cta-fg)] transition-opacity duration-150 hover:opacity-90 disabled:opacity-60 sm:w-auto"
            >
              {isSwitching ? "Switching…" : "Switch to QDay Aevum"}
            </button>
          </div>
        ) : null}

        <header className="border-b border-[var(--border)] pb-5 sm:pb-7">
          <h1 className="text-[clamp(1.5rem,4vw,2.4rem)] font-medium tracking-[-0.025em] text-[var(--fg)]">
            {title}
          </h1>
          {description ? (
            <p className="mt-2 max-w-[66ch] text-[15px] leading-[1.6] text-[var(--fg-muted)]">
              {description}
            </p>
          ) : null}
        </header>

        <div className="mt-6 sm:mt-8">{children}</div>
      </main>
    </div>
  );
}
