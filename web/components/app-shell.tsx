"use client";

import { useState, useSyncExternalStore, type ReactNode } from "react";
import { useChainId, useConnection, useSwitchChain } from "wagmi";
import { Footer } from "@/components/footer";
import { Navbar } from "@/components/navbar";
import { qdayAevum } from "@/lib/wagmi";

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

async function addQdayAevumNetwork() {
  const eth = (
    window as Window & {
      ethereum?: {
        request: (args: { method: string; params?: unknown[] }) => Promise<unknown>;
      };
    }
  ).ethereum;
  if (!eth) return;

  await eth.request({
    method: "wallet_addEthereumChain",
    params: [
      {
        chainId: `0x${qdayAevum.id.toString(16)}`,
        chainName: qdayAevum.name,
        nativeCurrency: qdayAevum.nativeCurrency,
        rpcUrls: qdayAevum.rpcUrls.default.http,
        blockExplorerUrls: [qdayAevum.blockExplorers.default.url],
      },
    ],
  });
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
  const { isConnected, chainId: connectedChainId } = useConnection();
  const activeChainId = useChainId();
  const { mutateAsync: switchChainAsync, isPending: isSwitching } = useSwitchChain();
  const [switchError, setSwitchError] = useState<string | null>(null);

  const effectiveChainId = connectedChainId ?? activeChainId;
  const isWrongNetwork = mounted && isConnected && effectiveChainId !== qdayAevum.id;

  async function handleSwitchNetwork() {
    setSwitchError(null);
    try {
      await switchChainAsync({ chainId: qdayAevum.id });
    } catch (err) {
      const code =
        typeof err === "object" && err !== null && "code" in err
          ? (err as { code?: number }).code
          : undefined;
      if (code === 4902) {
        try {
          await addQdayAevumNetwork();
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
        className="mx-auto w-full max-w-[1120px] flex-1 px-6 pt-28 pb-20 sm:px-10"
      >
        {isWrongNetwork ? (
          <div className="mb-8 flex flex-col justify-between gap-4 rounded-[10px] border border-[var(--accent-border)] bg-[var(--accent-soft)] px-5 py-4 sm:flex-row sm:items-center">
            <div>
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
              className="inline-flex h-10 shrink-0 cursor-pointer items-center justify-center rounded-[8px] bg-[var(--cta-bg)] px-4 text-[13px] font-medium text-[var(--cta-fg)] transition-opacity duration-150 hover:opacity-90 disabled:opacity-60"
            >
              {isSwitching ? "Switching…" : "Switch to QDay Aevum"}
            </button>
          </div>
        ) : null}

        <header className="border-b border-[var(--border)] pb-7">
          <h1 className="text-[clamp(1.75rem,3vw,2.4rem)] font-medium tracking-[-0.025em] text-[var(--fg)]">
            {title}
          </h1>
          {description ? (
            <p className="mt-2 max-w-[66ch] text-[15px] leading-[1.6] text-[var(--fg-muted)]">
              {description}
            </p>
          ) : null}
        </header>

        <div className="mt-8">{children}</div>
      </main>
      <Footer />
    </div>
  );
}
