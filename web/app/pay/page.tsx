import { Suspense } from "react";
import { AppShell } from "@/components/app-shell";
import { PayView } from "@/components/pay-view";

export default function PayPage() {
  return (
    <Suspense
      fallback={
        <AppShell
          title="Private Payment Checkout"
          description="Loading payment parameters…"
        >
          <p className="text-[14px] text-[var(--fg-muted)]">Loading checkout…</p>
        </AppShell>
      }
    >
      <PayView />
    </Suspense>
  );
}
