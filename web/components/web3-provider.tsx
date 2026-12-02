"use client";

import { useState, type ReactNode } from "react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { WagmiProvider } from "wagmi";
import { ShieldedWalletProvider } from "@/components/shielded-wallet-provider";
import { WalletRouteGuard } from "@/components/wallet-route-guard";
import { wagmiConfig } from "@/lib/wagmi";

export function Web3Provider({ children }: { children: ReactNode }) {
  const [queryClient] = useState(() => new QueryClient());

  return (
    <WagmiProvider config={wagmiConfig}>
      <QueryClientProvider client={queryClient}>
        <ShieldedWalletProvider>
          <WalletRouteGuard>{children}</WalletRouteGuard>
        </ShieldedWalletProvider>
      </QueryClientProvider>
    </WagmiProvider>
  );
}
