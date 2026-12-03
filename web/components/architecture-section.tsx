const ARCHITECTURE_LAYERS = [
  {
    name: "Layer 1 — Client Device (Browser)",
    detail:
      "Derives five HKDF-SHA256 subkeys (spendingKey, viewingKey, X25519 encKey, Ed25519 authKey, AES-256-GCM backupEncKey) from one EIP-191 signature, encodes 97-byte Extended Bech32m zc1… addresses with a Poseidon3 Identity Fingerprint, proves 2-in-2-out Join-Split circuits (26,233 R1CS constraints, 9 public signals) in a Web Worker after sender self-verification, scans eth_getLogs in 1,000-block adaptive chunks with 10-block reorg rewind, and stores notes in ownerPubKey-namespaced IndexedDB that zeroes keys on accountsChanged.",
  },
  {
    name: "Layer 2 — QDay Aevum Contracts (44005)",
    detail:
      "Minimal immutable contracts—ShieldedPool.sol (6,903 B), Groth16Verifier.sol (2,097 B), and linked PoseidonT3 (23,478 B) locked under 4-stack Poseidon parity—verify BN254 pairing proofs, maintain a depth-20 Merkle tree with a 512-root ring buffer, track nullifierSpent in O(1) storage, enforce Pausable controls that keep Withdrawals open, charge 0 protocol fee, and emit 384-byte encryptedNotes directly in events.",
  },
];

const PROTOCOL_GUARANTEES = [
  {
    title: "Zero Servers & 0% Protocol Fee",
    description:
      "No Relayer, Indexer, Guardian, Screener, or archive servers exist. Users submit transactions directly through any EIP-1193 wallet paying tQDAY gas, with zero fee deduction from private balances.",
  },
  {
    title: "Deterministic EIP-191 Recovery & Backups",
    description:
      "One fixed wallet signature regenerates the identical zc1… identity and syncs full incoming and outgoing history from on-chain eth_getLogs, complemented by encrypted AES-256-GCM JSON vault backups.",
  },
  {
    title: "Cryptographic Attribution & Honest Scope",
    description:
      "Recipients verify Poseidon4(note) == onChainCommitment and Ed25519 senderSig bound to commitment C, while the UI discloses EOA tQDAY gas payer visibility and testnet pot15 circuit parameters.",
  },
];

export function ArchitectureSection() {
  return (
    <section
      id="architecture"
      className="border-t border-[var(--border)] py-16 sm:py-24 lg:py-32"
    >
      <div className="mx-auto max-w-[1280px] px-4 sm:px-6 lg:px-10">
        <div className="max-w-[680px]">
          <h2 className="text-[clamp(1.75rem,4vw,2.75rem)] font-medium leading-[1.12] tracking-[-0.025em] text-[var(--fg)] text-balance">
            Two layers from browser proof to settlement.
          </h2>
          <p className="mt-4 text-[15px] leading-[1.6] text-[var(--fg-muted)] text-pretty sm:text-[16px]">
            <span translate="no">Zebracat</span> adapts{" "}
            <span translate="no">Privacy</span> natively onto{" "}
            <span translate="no">QDay Aevum</span> EVM—replacing all off-chain
            relayer and indexer infrastructure with{" "}
            <span className="font-mono text-[14px]">eth_getLogs</span> event
            scanning,{" "}
            <span className="font-mono text-[14px]">IndexedDB</span> caching,
            and on-chain <span translate="no">BN254</span> Groth16 verification.
          </p>
        </div>

        <div className="mt-10 grid grid-cols-1 border-t border-l border-[var(--border)] sm:mt-14 md:grid-cols-2">
          {ARCHITECTURE_LAYERS.map((layer) => (
            <div
              key={layer.name}
              className="border-r border-b border-[var(--border)] p-6 sm:p-8 lg:p-10"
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
