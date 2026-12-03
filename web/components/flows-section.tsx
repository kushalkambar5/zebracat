import { HugeiconsIcon } from "@hugeicons/react";
import { ArrowDownLeft01Icon, SentIcon, Shield02Icon } from "@hugeicons/core-free-icons";

const SHIELDED_FLOWS = [
  {
    title: "Deposit",
    icon: Shield02Icon,
    description:
      "Approve tUSD8 allowance when needed and move public balance into ShieldedPool.sol via transact() as an encrypted Poseidon note commitment, paying only tQDAY gas from your EIP-1193 wallet with zero protocol fee.",
  },
  {
    title: "Private Transfer",
    icon: SentIcon,
    description:
      "Pay any 97-byte Extended Bech32m zc1… address or stateless /pay link, or consolidate fragmented notes in one click. Every transfer runs a Web Worker Groth16 proof, submits gaslessly via the built-in Private Relayer to hide your EOA (with Direct Wallet fallback), emits uniform 384-byte X25519 + AES-256-GCM ciphertexts, and attaches optional Ed25519 Verified Sender attribution.",
  },
  {
    title: "Withdrawal",
    icon: ArrowDownLeft01Icon,
    description:
      "Exit deposited tUSD8 back to any public 0x… address via SafeERC20 transfer—submitted gaslessly through the Private Relayer or directly from your wallet—without linking input notes or private balances on-chain. Withdrawals remain permanently open even if deposits are paused.",
  },
];

export function FlowsSection() {
  return (
    <section
      id="flows"
      className="border-t border-[var(--border)] py-16 sm:py-24 lg:py-32"
    >
      <div className="mx-auto max-w-[1280px] px-4 sm:px-6 lg:px-10">
        <div className="grid grid-cols-1 gap-10 lg:grid-cols-12 lg:gap-16">
          <div className="lg:col-span-5">
            <h2 className="text-[clamp(1.75rem,4vw,2.75rem)] font-medium leading-[1.12] tracking-[-0.025em] text-[var(--fg)] text-balance">
              Private <span translate="no">tUSD8</span> payments with gasless EOA privacy.
            </h2>
            <p className="mt-4 max-w-[44ch] text-[15px] leading-[1.6] text-[var(--fg-muted)] text-pretty sm:mt-5 sm:text-[16px]">
              Transparent stablecoin transfers expose payroll, vendor invoices,
              and treasury balances on-chain.{" "}
              <span translate="no">Zebracat</span> proves transactions locally in
              your browser and submits transfers and withdrawals gaslessly via a
              stateless <span className="font-medium text-[var(--fg)]">Private Relayer</span>{" "}
              (with permissionless Direct Wallet fallback)—zero indexers, zero
              databases, and zero protocol fees.
            </p>
          </div>

          <div className="divide-y divide-[var(--border)] border-y border-[var(--border)] lg:col-span-7">
            {SHIELDED_FLOWS.map((item) => (
              <div
                key={item.title}
                className="grid grid-cols-1 gap-3.5 py-6 sm:grid-cols-12 sm:gap-6 sm:py-8"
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
