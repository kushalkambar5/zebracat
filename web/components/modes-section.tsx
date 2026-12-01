import { HugeiconsIcon } from "@hugeicons/react";
import { Key01Icon, SentIcon, Shield02Icon } from "@hugeicons/core-free-icons";

const PAYMENT_MODES = [
  {
    title: "Normal Payments",
    icon: SentIcon,
    description:
      "Send tUSD8 directly to wallet addresses or registered @handles with Confirmation of Payee via UserRegistry, scannable QR codes, and shareable payment links.",
  },
  {
    title: "Shielded Transfers",
    icon: Shield02Icon,
    description:
      "Deposit tUSD8 into ShieldedPool, transfer privately inside the pool using browser-generated Groth16 proofs and gasless Relayer submission, or unshield to any public QDay address.",
  },
  {
    title: "Selective Disclosure",
    icon: Key01Icon,
    description:
      "Three Guardians hold 2-of-3 Shamir shares of viewing keys for authorized receipt reconstruction, while the Screener enforces blocklist and spend-cap policy before signing.",
  },
];

export function ModesSection() {
  return (
    <section
      id="payments"
      className="border-t border-[var(--border)] py-24 sm:py-32"
    >
      <div className="mx-auto max-w-[1280px] px-6 sm:px-10">
        <div className="grid grid-cols-1 gap-12 lg:grid-cols-12 lg:gap-16">
          <div className="lg:col-span-5">
            <h2 className="text-[clamp(2rem,3.5vw,2.75rem)] font-medium leading-[1.12] tracking-[-0.025em] text-[var(--fg)] text-balance">
              One wallet for everyday and shielded{" "}
              <span translate="no">tUSD8</span>.
            </h2>
            <p className="mt-5 max-w-[44ch] text-[16px] leading-[1.6] text-[var(--fg-muted)] text-pretty">
              Public stablecoin ledgers expose payroll, vendor invoices, and
              treasury balances to anyone watching the chain.{" "}
              <span translate="no">Zebracat</span> unifies familiar consumer
              checkout with a compliant shielded pool built for{" "}
              <span translate="no">QDay Aevum</span>.
            </p>
          </div>

          <div className="divide-y divide-[var(--border)] border-y border-[var(--border)] lg:col-span-7">
            {PAYMENT_MODES.map((item) => (
              <div
                key={item.title}
                className="grid grid-cols-1 gap-4 py-8 sm:grid-cols-12 sm:gap-6"
              >
                <div className="flex items-start gap-3 sm:col-span-5">
                  <span className="mt-0.5 inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-[8px] border border-[var(--border)] bg-[var(--bg-subtle)] text-[var(--fg)]">
                    <HugeiconsIcon
                      icon={item.icon}
                      size={16}
                      strokeWidth={1.6}
                      color="currentColor"
                      aria-hidden="true"
                    />
                  </span>
                  <h3 className="pt-1 text-[17px] font-medium tracking-[-0.015em] text-[var(--fg)]">
                    {item.title}
                  </h3>
                </div>
                <p className="text-[15px] leading-[1.6] text-[var(--fg-muted)] text-pretty sm:col-span-7">
                  {item.description}
                </p>
              </div>
            ))}
          </div>
        </div>
      </div>
    </section>
  );
}
