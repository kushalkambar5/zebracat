import { HugeiconsIcon } from "@hugeicons/react";
import { ArrowDownLeft01Icon, SentIcon, Shield02Icon } from "@hugeicons/core-free-icons";

const SHIELDED_FLOWS = [
  {
    title: "Shield",
    icon: Shield02Icon,
    description:
      "Move wallet tUSD8 into ShieldedPool.sol as an encrypted Poseidon UTXO note commitment, paying only tQDAY gas via MetaMask with zero protocol fee deduction.",
  },
  {
    title: "Private Transfer",
    icon: SentIcon,
    description:
      "Pay any zc1... address or stateless /pay link using a browser-generated Groth16 proof, uniform 384-byte X25519 ciphertexts in events, and optional Ed25519 sender attribution.",
  },
  {
    title: "Unshield",
    icon: ArrowDownLeft01Icon,
    description:
      "Exit shielded tUSD8 back to any public 0x... address without linking input notes or shielded balances on-chain. Unshields remain permanently unblocked even if deposits are paused.",
  },
];

export function FlowsSection() {
  return (
    <section
      id="flows"
      className="border-t border-[var(--border)] py-24 sm:py-32"
    >
      <div className="mx-auto max-w-[1280px] px-6 sm:px-10">
        <div className="grid grid-cols-1 gap-12 lg:grid-cols-12 lg:gap-16">
          <div className="lg:col-span-5">
            <h2 className="text-[clamp(2rem,3.5vw,2.75rem)] font-medium leading-[1.12] tracking-[-0.025em] text-[var(--fg)] text-balance">
              Private <span translate="no">tUSD8</span> payments without backend servers.
            </h2>
            <p className="mt-5 max-w-[44ch] text-[16px] leading-[1.6] text-[var(--fg-muted)] text-pretty">
              Transparent stablecoin transfers expose payroll, vendor invoices,
              and treasury balances on-chain.{" "}
              <span translate="no">Zebracat</span> runs completely between your
              browser and <span translate="no">QDay Aevum</span> smart
              contracts—zero relayers, zero indexers, and zero protocol fees.
            </p>
          </div>

          <div className="divide-y divide-[var(--border)] border-y border-[var(--border)] lg:col-span-7">
            {SHIELDED_FLOWS.map((item) => (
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
