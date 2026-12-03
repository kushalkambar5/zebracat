"use client";

import { useEffect, useState, type ReactNode } from "react";
import { usePathname, useRouter } from "next/navigation";
import { useConnection } from "wagmi";

export function WalletRouteGuard({ children }: { children: ReactNode }) {
  const pathname = usePathname();
  const router = useRouter();
  const { address, isConnected, status } = useConnection();
  const [rehydrateChecked, setRehydrateChecked] = useState(false);

  const isHomePage = pathname === "/" || pathname === "";

  useEffect(() => {
    const timer = window.setTimeout(() => setRehydrateChecked(true), 0);
    return () => window.clearTimeout(timer);
  }, []);

  const isReady =
    rehydrateChecked && status !== "reconnecting" && status !== "connecting";
  const hasWallet = isConnected && Boolean(address);

  useEffect(() => {
    if (!isHomePage && isReady && !hasWallet) {
      router.replace("/");
    }
  }, [isHomePage, isReady, hasWallet, router]);

  const shouldGate = !isHomePage && (!isReady || !hasWallet);

  return (
    <>
      <div
        className={shouldGate ? "hidden" : "contents"}
        aria-hidden={shouldGate || undefined}
      >
        {children}
      </div>
      {shouldGate && (
        <div
          className="flex min-h-screen items-center justify-center bg-[var(--bg)] text-[var(--fg-muted)]"
          aria-busy="true"
        >
          <span className="text-[14px]">Checking wallet connection…</span>
        </div>
      )}
    </>
  );
}
