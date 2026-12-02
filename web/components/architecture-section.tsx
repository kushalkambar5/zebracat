const ARCHITECTURE_LAYERS = [
  {
    name: "Layer 1 — Client Device (Browser)",
    detail:
      "Derives spending, viewing, X25519 encryption, and Ed25519 sender-auth keys locally from one EIP-191 signature via HKDF-SHA256, proves 2-in-2-out Join-Split circuits in a Web Worker, scans ShieldedPool logs via eth_getLogs, and stores encrypted notes in ownerPubKey-namespaced IndexedDB.",
  },
  {
    name: "Layer 2 — QDay Aevum Contracts (44005)",
    detail:
      "Two minimal Solidity contracts—ShieldedPool.sol and Groth16Verifier.sol—verify BN254 pairing proofs over 9 public signals, maintain a depth-20 PoseidonT3 tree with a 512-root ring buffer, track nullifierSpent in O(1) storage, settle tUSD8 with 0 protocol fee, and emit 384-byte encrypted notes directly in events.",
  },
];

const PROTOCOL_GUARANTEES = [
  {
    title: "Zero Servers & 0% Protocol Fee",
    description:
      "No Relayer, Indexer, Guardian, Screener, or archive servers exist. Users submit transactions directly through MetaMask paying tQDAY gas, with zero fee deduction from shielded balances.",
  },
  {
    title: "Deterministic EIP-191 Recovery",
    description:
      "A single fixed MetaMask signature regenerates the identical zc1... identity and full shielded history from on-chain eth_getLogs after wiping browser storage or switching devices.",
  },
  {
    title: "Verified Senders & Open Unshields",
    description:
      "Recipients verify Poseidon4(note) == onChainCommitment and Ed25519 senderSig bound to commitment C, while ShieldedPool Pausable controls never block Unshield withdrawals.",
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
            Two layers from browser proof to settlement.
          </h2>
          <p className="mt-4 text-[16px] leading-[1.6] text-[var(--fg-muted)] text-pretty">
            <span translate="no">Zebracat</span> adapts{" "}
            <span translate="no">Nimbus Privacy</span> natively onto{" "}
            <span translate="no">QDay Aevum</span> EVM—replacing all off-chain
            relayer and indexer infrastructure with{" "}
            <span className="font-mono text-[14px]">eth_getLogs</span> event
            scanning,{" "}
            <span className="font-mono text-[14px]">IndexedDB</span> caching,
            and on-chain <span translate="no">BN254</span> Groth16 verification.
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
              <p className="mt-3 max-w-[54ch] text-[15px] leading-[1.65] text-[var(--fg-muted)] text-pretty">
                {layer.detail}
              </p>
            </div>
          ))}
        </div>

        <div
          id="guarantees"
          className="mt-14 grid grid-cols-1 gap-8 border-t border-[var(--border)] pt-12 md:grid-cols-3"
        >
          {PROTOCOL_GUARANTEES.map((item) => (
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
