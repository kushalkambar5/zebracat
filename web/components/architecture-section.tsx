const ARCHITECTURE_LAYERS = [
  {
    name: "Client Device",
    detail:
      "Derives spending, viewing, and X25519 encryption keys from a single wallet signature, generates 2-in-2-out Join-Split Groth16 proofs in the browser, and stores encrypted notes locally in IndexedDB.",
  },
  {
    name: "Six Required Attesters",
    detail:
      "Three Guardians hold 2-of-3 Shamir viewing-key shares, Screener enforces blocklist and spend-cap policy, Fee Enclave checks protocol fee escrow, and Data Endorser archives encrypted notes before signing.",
  },
  {
    name: "QDay Aevum Contracts",
    detail:
      "ShieldedPool.sol maintains a depth-20 Poseidon Merkle tree with a 512-root ring buffer and native nullifier mappings alongside AttesterRegistry.sol, Groth16Verifier.sol, and UserRegistry.sol.",
  },
  {
    name: "Gasless Relayer & Indexer",
    detail:
      "Relayer simulates transactions via eth_call and pays tQDAY gas with submitter == msg.sender front-run protection, while Indexer mirrors Poseidon Merkle paths and serves archived notes.",
  },
];

const COMPLIANCE_GUARANTEES = [
  {
    title: "Unanimous 6-of-6 Quorum",
    description:
      "Every private transaction requires six distinct EIP-712 ECDSA signatures verified on-chain. Any single attester refusal halts submission with a plain-language reason.",
  },
  {
    title: "Archive Before Signing",
    description:
      "The Data Endorser verifies the keccak256 digest of encrypted output notes and persists them durably before signing so recipients can always recover funds.",
  },
  {
    title: "Fail-Closed Spend Guardrails",
    description:
      "The Screener checks public counterparties on Shield and Unshield flows and enforces the 10,000 tUSD8 single-transaction policy cap prior to attestation.",
  },
];

export function ArchitectureSection() {
  return (
    <section
      id="architecture"
      className="border-t border-[var(--border)] py-24 sm:py-32"
    >
      <div className="mx-auto max-w-[1280px] px-6 sm:px-10">
        <div className="max-w-[680px]">
          <h2 className="text-[clamp(2rem,3.5vw,2.75rem)] font-medium leading-[1.12] tracking-[-0.025em] text-[var(--fg)] text-balance">
            Four layers from browser proof to settlement.
          </h2>
          <p className="mt-4 text-[16px] leading-[1.6] text-[var(--fg-muted)] text-pretty">
            <span translate="no">Zebracat</span> adapts the{" "}
            <span translate="no">Nimbus Privacy</span> 6-attester architecture
            natively to <span translate="no">QDay Aevum</span> EVM using O(1)
            nullifier mappings, EIP-712 ECDSA verification, and on-chain{" "}
            <span translate="no">BN254</span> Groth16 pairing checks.
          </p>
        </div>

        <div className="mt-14 grid grid-cols-1 border-t border-l border-[var(--border)] md:grid-cols-2">
          {ARCHITECTURE_LAYERS.map((layer) => (
            <div
              key={layer.name}
              className="border-r border-b border-[var(--border)] p-8 sm:p-10"
            >
              <h3 className="text-[19px] font-medium tracking-[-0.015em] text-[var(--fg)]">
                {layer.name}
              </h3>
              <p className="mt-3 max-w-[52ch] text-[15px] leading-[1.65] text-[var(--fg-muted)] text-pretty">
                {layer.detail}
              </p>
            </div>
          ))}
        </div>

        <div
          id="compliance"
          className="mt-14 grid grid-cols-1 gap-8 border-t border-[var(--border)] pt-12 md:grid-cols-3"
        >
          {COMPLIANCE_GUARANTEES.map((item) => (
            <div key={item.title}>
              <h3 className="text-[16px] font-medium tracking-[-0.01em] text-[var(--fg)]">
                {item.title}
              </h3>
              <p className="mt-2.5 text-[14px] leading-[1.6] text-[var(--fg-muted)] text-pretty">
                {item.description}
              </p>
            </div>
          ))}
        </div>
      </div>
    </section>
  );
}
