# Zebracat

**Your private payment partner.**

Zebracat is a **zero-infrastructure, private-only `tUSD8` stablecoin payment application** on **QDay Aevum Testnet (Chain ID `44005`)**, built for the [Aevum Builder Challenge #1](https://qday.io/builder-challenge) ([DoraHacks](https://dorahacks.io/hackathon/qday/detail)).

It adapts **Nimbus Privacy** (`nimbusprivacy.xyz`) natively onto EVM with **zero backend servers** (no Relayer, no Indexer, no Guardian or Screener enclaves), **`0` protocol fee**, client-side **Groth16** proofs, deterministic **EIP-191** key recovery, direct **`eth_getLogs` + IndexedDB** event syncing, and cryptographic **Ed25519** sender-authenticated encrypted notes.

---

## Architecture (2-Layer Zero-Infrastructure)

```mermaid
flowchart TB
    subgraph L1["Layer 1 — Client Device (web/ · Next.js 16 + wagmi/viem + snarkjs + IndexedDB)"]
        W["MetaMask / EIP-3085 Wallet<br/>Signs EIP-191 Recovery + Pays tQDAY Gas"]
        K["Deterministic Key Engine (lib/keys.ts)<br/>EIP-191 Sig -> HKDF-SHA256 -> zc1... Address & Subkeys"]
        ZK["Groth16 Web Worker & Pre-Check (lib/zk.ts, zk.worker.ts)<br/>transact.wasm + transact_final.zkey + Ed25519 Sender Auth"]
        SYNC["Browser Sync & Vault (lib/sync.ts, merkle.ts, vault.ts)<br/>eth_getLogs Scanner -> Trial Decrypt -> Poseidon Tree -> AES-GCM IndexedDB"]
    end

    subgraph L2["Layer 2 — QDay Aevum Testnet (Chain ID 44005)"]
        SP["ShieldedPool.sol<br/>PoseidonT3 Tree (Depth 20, 512 Roots), nullifierSpent,<br/>Zero-Fee SafeERC20 Custody, 384B Encrypted Note Events"]
        GV["Groth16Verifier.sol<br/>BN254 Pairing Check (9 Public Signals)"]
        TUSD["Official tUSD8 ERC-20<br/>0x456569838f1d43009A91ebA4263147Afd7233483"]
    end

    W -->|EIP-191 Signature| K
    ZK -->|Signed Shield / Transfer / Unshield Tx + tQDAY Gas| W
    W -->|tUSD8.approve + ShieldedPool.transact| SP
    SP --> GV & TUSD
    SP -->|eth_getLogs: NewCommitment & NewNullifier| SYNC
```

### Core Payment Flows (`0` Zebracat Protocol Fee)
- **Shield (Deposit):** `tUSD8.approve()` + `ShieldedPool.transact()` moves wallet `tUSD8` into `ShieldedPool.sol` as a Poseidon UTXO commitment (`publicInflow > 0`).
- **Private Transfer:** Spends up to 2 shielded notes inside `ShieldedPool.sol` to any off-chain `zc1...` address or stateless `/pay?shielded=zc1...&amount=...&memo=...` link, emitting uniform 384-byte `X25519 + AES-256-GCM` encrypted notes with optional `Ed25519` sender attribution (`senderSig`).
- **Unshield (Withdraw):** Exits shielded `tUSD8` to any public `0x...` address (`publicOutflow > 0`) without linking input notes on-chain. Unshields remain permanently unblocked even if deposits/transfers are paused via `Pausable`.

---

## QDay Aevum Testnet Configuration (`44005`)

| Component | Value |
| :--- | :--- |
| **Network Name** | QDay Aevum Testnet |
| **Chain ID** | `44005` (`0xABE5`) |
| **RPC / WebSocket** | `https://rpc-test.qday.info` / `wss://rpc-test.qday.info` (CORS `*`, max `eth_getLogs` range `1000` blocks) |
| **Block Explorer** | https://explorer-test.qday.info/ |
| **Native Gas Token** | `tQDAY` (18 decimals) |
| **Official `tUSD8` Token** | `0x456569838f1d43009A91ebA4263147Afd7233483` (6 decimals) |
| **BN254 Precompiles** | `ecAdd` (`0x06`), `ecMul` (`0x07`), `ecPairing` (`0x08`) |
| **QDay Web Faucet** | https://faucet.qday.info/en |
| **`Groth16Verifier.sol` / `ShieldedPool.sol`** | Populate `contracts/deployments/qdayAevum.json` & `.env` via `npm run deploy:aevum` |

---

## Cryptography, Circuit & Key Derivation Specs

- **Unified Zero-Fee Join-Split Circuit ([`circuits/transact.circom`](./circuits/transact.circom)):**
  - Depth-20 Poseidon Merkle tree (`MAX_LEAVES = 1,048,576`), `26,233` R1CS constraints, `pot15` Groth16 setup (`transact.wasm` = `3.03 MB`, `transact_final.zkey` = `11.08 MB`).
  - **9 locked public inputs** (`0` outputs): `[root, publicInflow, publicOutflow, assetId, extDataHash, inputNullifiers[0..1], outputCommitments[0..1]]`.
  - `Num2Bits(64)` range checks, `publicInflow * publicOutflow === 0`, zero-fee conservation (`sumIns + publicInflow === sumOuts + publicOutflow`), `extDataHashSquare <== extDataHash * extDataHash`, and fresh independent CSPRNG dummy input credentials for disabled (`inAmount == 0`) slots.
- **Cross-Language Poseidon Parity:**
  - Verified identical outputs across **Circom (`circomlib`) ↔ `circomlibjs` ↔ `poseidon-lite` ↔ Solidity `PoseidonT3`** for `Poseidon1`..`Poseidon4` and `ZERO_VALUE = uint256(keccak256("zebracat")) % SNARK_SCALAR_FIELD` (`12866921031636750054730468712059534608465358027572056518014299706265906096113`).
- **Deterministic EIP-191 Keys & `zc1...` Addressing ([`web/lib/keys.ts`](./web/lib/keys.ts)):**
  - One `personal_sign` over `RECOVERY_MESSAGE` + `HKDF-SHA256` derives `spendingKey` (64B mod `SNARK_SCALAR_FIELD`), `ownerPubKey = Poseidon1(spendingKey)`, `viewingKey`, clamped X25519 `encPrivKey`/`encPubKey`, Ed25519 `authPrivKey`/`authPubKey`, and `backupEncKey`.
  - Encoded into 97-byte Extended Bech32m (`hrp = "zc"`, `limit = 256`) with a `Poseidon3` Identity Fingerprint.
- **Uniform 384-Byte Note Crypto & Receipts ([`web/lib/crypto.ts`](./web/lib/crypto.ts)):**
  - Every real and 0-amount dummy output ciphertext is padded/sealed to exactly **384 bytes** (`97B` dual-wrap header + `271B` plaintext + `16B` AES-GCM tag), with AAD binding commitment `C` and header.
  - Optional `Ed25519` `senderSig` over `SHA256("zebracat-sender-auth-v1" || chainId || poolAddress || C || amount || assetId || recipientOwnerPubKey || SHA256(memo))`.
  - Supports **Read-Only Viewing Bundles** (`{ ownerPubKey, encPrivKey, viewingKey }`, zero spend power) and **Verifiable Payment Receipts** verified against `NewCommitment` events via `eth_getLogs`.

---

## Repository Layout

```text
Zebracat/
├── circuits/                  # Circom 2.1.6 circuit, Poseidon parity vectors, Groth16 build & tests
│   ├── transact.circom
│   ├── vectors/poseidon_vectors.json
│   └── scripts/{ensure_circom,poseidon_vectors,build_circuits,test_circuits}.ts
├── contracts/                 # Hardhat 3 + viem smart contracts, tests & Aevum deploy/smoke scripts
│   ├── src/{ShieldedPool.sol,Groth16Verifier.sol}
│   ├── test/{PoseidonParity.test.ts,ShieldedPool.test.ts}
│   └── scripts/{deploy,smoke_testnet,zk_helpers}.ts
├── web/                       # Next.js 16 (App Router) client wallet & prover
│   ├── app/{page,app,send,receive,pay,activity,verify}/
│   ├── components/
│   ├── lib/{wagmi,keys,crypto,merkle,notes,sync,zk,zk.worker,vault,format}.ts
│   ├── public/zk/{transact.wasm,transact_final.zkey}
│   └── scripts/e2e_headless.ts
├── .env.example
├── LICENSE
├── NOTICE
└── README.md
```

---

## Quickstart & Verification

### 1. Circuits (`circuits/`)
```bash
cd circuits
npm install
npm run typecheck
npm run vectors    # Optional: regenerate & verify Poseidon1..4 vectors (requires Circom 2.2.3)
npm run build      # Optional: compile transact.circom + Groth16 setup -> Groth16Verifier.sol & web/public/zk/
npm test           # Runs all 11 positive & negative Groth16 circuit tests
```

### 2. Smart Contracts (`contracts/`)
```bash
cd contracts
npm install
npm run compile
npm run typecheck
npm test           # Runs PoseidonParity.test.ts & ShieldedPool.test.ts (real proofs, 512-root ring buffer, EIP-170 checks)
```

To deploy and smoke-test live on **QDay Aevum Testnet (`44005`)**:
1. Copy `.env.example` to `.env` at repo root and populate funded `DEPLOYER_PRIVATE_KEY`, `ALICE_PRIVATE_KEY`, and `BOB_PRIVATE_KEY` (`tQDAY` + `tUSD8` from https://faucet.qday.info/en).
2. Run:
   ```bash
   cd contracts
   npm run deploy:aevum
   npm run smoke:aevum
   ```
3. Copy the printed `NEXT_PUBLIC_SHIELDED_POOL_ADDRESS` and `NEXT_PUBLIC_SHIELDED_POOL_DEPLOY_BLOCK` into `web/.env.local` (see `web/.env.example`).

### 3. Frontend & Headless E2E (`web/`)
```bash
cd web
npm install
npm test           # Runs Vitest unit tests (crypto.test.ts & engine.test.ts)
npm run lint       # ESLint check
npm run build      # Next.js 16 Turbopack production build
npm run dev        # Start local app at http://localhost:3000
```

Run the 5-flow headless E2E checkpoint against your live Aevum deployment (or against a local Hardhat node):
```bash
cd web
npm run e2e:aevum
```

---

## Security Model & Honest Limitations

1. **Direct MetaMask Gas-Payer Visibility (`msg.sender`):** Because there is no centralized Relayer, the user's connected wallet pays `tQDAY` gas on `ShieldedPool.transact(...)`. Shielded amounts, UTXO links, recipient `zc1...`, memo, and sender `zc1...` remain hidden, while the gas-paying EOA is visible on-chain.
2. **Client-Side `eth_getLogs` Sync Scaling:** Scanning events in 1,000-block chunks works cleanly for testnet usage and incremental IndexedDB caching, while high-volume pools can incur initial sync latency or RPC rate limits.
3. **EIP-191 Deterministic Signature Assumption:** Key recovery assumes an RFC 6979-compatible EOA signer (e.g., MetaMask). Smart-contract or non-deterministic wallets can export/import the AES-256-GCM JSON backup on `/verify`.
4. **Off-Chain Note Encryption Trust Boundary:** `ShieldedPool.sol` binds `encryptedNotesHash` to the Groth16 `extDataHash`, while client-side sender pre-submission verification and recipient `Poseidon4(decryptedNote) === onChainCommitment` validation reject malformed payloads.
5. **Viewing Bundle & Pause Scope:** Exporting a Read-Only Viewing Bundle reveals incoming and outgoing note contents with zero spend power (and without revealing `spendingKey` or nullifiers). `ShieldedPool.sol` `pause()` blocks new Shields and Transfers only; Unshields (`publicOutflow > 0`) are never blocked.
6. **Testnet Powers of Tau:** Uses a single-contributor `pot15` setup strictly for QDay Aevum Testnet.

---

## QDay Mainnet Roadmap (Q1 2027)

- **QDay Native ERC-4337 `tUSD8` Paymaster:** Gasless private transfers paid in `tUSD8` without introducing a centralized Relayer.
- **Post-Quantum Note Encryption (`ML-KEM-768` / `qday-pqc-sdk`):** Upgrade X25519 key encapsulation to `ML-KEM-768` alongside QDay's post-quantum SDK.
- **In-Circuit Verifiable Encryption:** Move encryption integrity inside `transact.circom` via BabyJubJub ECDH + Poseidon duplex AEAD.
- **Optional Privacy Pools Compliance:** Opt-in association-set membership/non-membership proofs without centralized Guardian or Screener servers.
- **Multi-Party Trusted Setup Ceremony:** Production Groth16 MPC setup and verified static Merkle snapshots.

---

## Demo Walkthrough (`/`, `/app`, `/receive`, `/pay`, `/send`, `/activity`, `/verify`)

1. Open `/` and click **Launch App** → `/app`.
2. Connect MetaMask on **QDay Aevum (`44005`)** and click **Unlock Shielded Identity** (one 0-gas EIP-191 signature).
3. On `/send`, **Shield** `tUSD8` into `ShieldedPool.sol` (`0` protocol fee).
4. Generate a `zc1...` QR or stateless `/pay?shielded=zc1...` link on `/receive`, open `/pay`, and send a **Private Transfer** with **Verified Sender (`Ed25519`)** enabled.
5. Switch accounts on `/activity` to inspect the verified incoming payment, export a **Payment Receipt**, verify it on `/verify`, wipe IndexedDB, and recover identically via MetaMask + `eth_getLogs`, then **Unshield** to any fresh `0x...` address.

---

## License & Attributions

Licensed under the [MIT License](./LICENSE). See [NOTICE](./NOTICE) for full open-source attributions (`Nimbus Privacy`, `Circom`/`circomlib`/`snarkjs`, `poseidon-solidity`, `poseidon-lite`, `OpenZeppelin`, `wagmi`/`viem`, `@noble/curves`/`@noble/hashes`, `@scure/base`).
