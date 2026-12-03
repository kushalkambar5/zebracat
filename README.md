<div align="center">
  <img src="./web/public/logo.png" alt="Zebracat logo" width="72" height="72" />
  <h1>Zebracat</h1>
  <p><strong>Your private payment partner.</strong></p>
  <p>
    Zero-infrastructure, private-only <code>tUSD8</code> stablecoin payments on
    <strong>QDay Aevum Testnet (Chain ID 44005)</strong> — powered by client-side Groth16 proofs,
    deterministic EIP-191 key recovery, direct <code>eth_getLogs</code> syncing, and Ed25519 sender attribution.
  </p>
  <p>
    <a href="#features">Features</a> •
    <a href="#architecture">Architecture</a> •
    <a href="#getting-started">Getting Started</a> •
    <a href="#application-routes">App Routes</a> •
    <a href="#cryptography--protocol-specs">Specs</a> •
    <a href="#security-model--limitations">Security</a>
  </p>
</div>

---

Zebracat is a zero-infrastructure, private-only `tUSD8` stablecoin payment application built natively on EVM for the [Aevum Builder Challenge #1](https://qday.io/builder-challenge) ([DoraHacks](https://dorahacks.io/hackathon/qday/detail)). Every operation runs directly between the user's browser and immutable Solidity contracts on QDay Aevum — with **zero backend servers** (no Relayer, Indexer, Guardian, or Screener enclaves) and **`0` protocol fees**.

> [!IMPORTANT]
> **Testnet Notice:** Zebracat targets **QDay Aevum Testnet (`44005`)** using a single-contributor `pot15` Powers of Tau setup. Do not use testnet circuit artifacts or keys for mainnet funds.

---

## Features

- **Zero-Fee Shielded Flows:** Shield public `tUSD8` into `ShieldedPool.sol`, send private transfers to 97-byte Extended Bech32m `zc1…` addresses or stateless `/pay` links, consolidate fragmented notes in one click (**Merge Notes**), and unshield back to any `0x…` address with `0` protocol fee.
- **Zero Backend Infrastructure:** Proving runs in a browser Web Worker (`snarkjs`), note discovery scans `eth_getLogs` directly from `https://rpc-test.qday.info` in adaptive 1,000-block chunks with 10-block reorg rewind, and encrypted notes are cached locally in `ownerPubKey`-namespaced IndexedDB.
- **Deterministic EIP-191 Recovery & Backups:** One zero-gas `personal_sign` signature derives all five HKDF-SHA256 subkeys and reconstructs full incoming and outgoing history from chain events, backed up by portable AES-256-GCM JSON vault exports.
- **Uniform 384-Byte Ciphertexts & Verified Senders:** Every real and dummy output emits an indistinguishable 384-byte dual-wrapped `X25519 + AES-256-GCM` payload in events, with optional `Ed25519` sender signatures (`senderSig`) bound to commitment `C`.
- **Auditability Without Spend Power:** Export **Read-Only Viewing Bundles** for tax/compliance review and self-contained **Payment Receipts** verifiable against `Poseidon4` commitments and on-chain `NewCommitment` logs.
- **Unblockable Exits & Wallet-Gated App Routes:** `ShieldedPool.sol` `Pausable` controls never block Unshields (`publicOutflow > 0`), and `WalletRouteGuard` restricts all wallet surfaces (`/app`, `/send`, `/receive`, `/pay`, `/activity`, `/verify`) to connected EIP-1193 wallets.

---

## Architecture

```mermaid
flowchart TB
    subgraph L1["Layer 1 — Client Device (web/ · Next.js 16 + wagmi/viem + snarkjs + IndexedDB)"]
        W["EIP-1193 Wallet<br/>Signs EIP-191 Recovery + Pays tQDAY Gas"]
        K["Deterministic Key Engine (lib/keys.ts)<br/>EIP-191 Sig -> HKDF-SHA256 (5 Branches) -> zc1... Address"]
        ZK["Groth16 Web Worker & Pre-Check (lib/zk.ts, zk.worker.ts)<br/>transact.wasm + transact_final.zkey + Ed25519 Sender Auth"]
        SYNC["Browser Sync & Vault (lib/sync.ts, merkle.ts, vault.ts)<br/>eth_getLogs (1,000-Block Chunks) -> Trial Decrypt -> Poseidon Tree -> IndexedDB"]
    end

    subgraph L2["Layer 2 — QDay Aevum Testnet (Chain ID 44005)"]
        SP["ShieldedPool.sol (6,903 B)<br/>PoseidonT3 Depth-20 Tree (512-Root Ring), nullifierSpent,<br/>Zero-Fee SafeERC20 Custody, 384B Encrypted Note Events"]
        GV["Groth16Verifier.sol (2,097 B)<br/>BN254 Pairing Check (9 Public Signals)"]
        TUSD["Official tUSD8 ERC-20<br/>0x456569838f1d43009A91ebA4263147Afd7233483"]
    end

    W -->|EIP-191 Signature| K
    ZK -->|Pre-Checked Proof & 384B Notes| W
    W -->|tUSD8.approve + ShieldedPool.transact| SP
    SP --> GV
    SP --> TUSD
    SP -->|eth_getLogs: NewCommitment & NewNullifier| SYNC
```

---

## QDay Aevum Testnet Configuration (`44005`)

| Parameter | Value |
| :--- | :--- |
| **Network** | QDay Aevum Testnet |
| **Chain ID** | `44005` (`0xABE5`) |
| **HTTP / WS RPC** | `https://rpc-test.qday.info` / `wss://rpc-test.qday.info` (CORS `*`, max `eth_getLogs` range `1,000` blocks) |
| **Block Explorer** | https://explorer-test.qday.info/ |
| **Native Gas Token** | `tQDAY` (18 decimals) |
| **Official `tUSD8` Token** | `0x456569838f1d43009A91ebA4263147Afd7233483` (6 decimals) |
| **BN254 Precompiles** | `ecAdd` (`0x06`), `ecMul` (`0x07`), `ecPairing` (`0x08`) |
| **Testnet Faucet** | https://faucet.qday.info/en |
| **Protocol Fee** | `0 tUSD8` (users pay `tQDAY` gas directly) |

---

## Repository Structure

```text
Zebracat/
├── circuits/                  # Circom Join-Split circuit, Poseidon parity vectors, Groth16 build & tests
│   ├── transact.circom
│   ├── vectors/poseidon_vectors.json
│   └── scripts/               # ensure_circom.ts, poseidon_vectors.ts, build_circuits.ts, test_circuits.ts
├── contracts/                 # Hardhat 3 + viem smart contracts, tests, and Aevum deploy/smoke scripts
│   ├── src/                   # ShieldedPool.sol, Groth16Verifier.sol
│   ├── test/                  # PoseidonParity.test.ts, ShieldedPool.test.ts
│   └── scripts/               # deploy.ts, smoke_testnet.ts, zk_helpers.ts
├── web/                       # Next.js 16 (App Router) static client wallet & Web Worker prover
│   ├── app/                   # /, /app, /send, /receive, /pay, /activity, /verify
│   ├── components/            # Landing sections, WalletRouteGuard, ShieldedWalletProvider, views
│   ├── lib/                   # wagmi, keys, crypto, merkle, notes, sync, zk, zk.worker, vault, format
│   ├── public/zk/             # Prebuilt transact.wasm (3.03 MB) & transact_final.zkey (11.08 MB)
│   └── scripts/e2e_headless.ts
├── .env.example
└── README.md
```

---

## Getting Started

### Prerequisites

- **Node.js** `>= 20` and **npm**
- An **EIP-1193 browser wallet** (e.g., MetaMask, Brave Wallet, Rabby, OKX, Coinbase Wallet)
- Testnet **`tQDAY`** (gas) and **`tUSD8`** from https://faucet.qday.info/en for live QDay Aevum transactions

> [!TIP]
> Prebuilt Groth16 proving artifacts (`web/public/zk/transact.wasm` and `web/public/zk/transact_final.zkey`) and `contracts/src/Groth16Verifier.sol` are already checked in, so you can test contracts and run the frontend immediately without installing Circom.

### 1. Circuits (`circuits/`)

```bash
cd circuits
npm install
npm run typecheck
npm test            # Runs all 11 positive & negative Groth16 circuit tests
```

Optional rebuild commands (require Circom 2.x; `npm run ensure:circom` downloads the binary):

```bash
npm run vectors     # Regenerates & verifies Poseidon1..4 parity vectors
npm run build       # Compiles transact.circom -> Groth16Verifier.sol & web/public/zk/
```

### 2. Smart Contracts (`contracts/`)

```bash
cd contracts
npm install
npm run compile
npm run typecheck
npm test            # Runs PoseidonParity.test.ts & ShieldedPool.test.ts (real proofs & EIP-170 checks)
```

#### Deploy & Smoke-Test on QDay Aevum (`44005`)

1. Copy `.env.example` to `.env` at the repository root and set funded `DEPLOYER_PRIVATE_KEY`, `ALICE_PRIVATE_KEY`, and `BOB_PRIVATE_KEY`.
2. Deploy `PoseidonT3`, `Groth16Verifier`, and `ShieldedPool`, then run the live smoke test:

```bash
cd contracts
npm run deploy:aevum
npm run smoke:aevum
```

3. Copy the printed `NEXT_PUBLIC_SHIELDED_POOL_ADDRESS` and `NEXT_PUBLIC_SHIELDED_POOL_DEPLOY_BLOCK` values into `web/.env.local` (see `web/.env.example`).

### 3. Web Wallet & Headless E2E (`web/`)

```bash
cd web
npm install
npm test            # Vitest unit suite (crypto.test.ts & engine.test.ts)
npm run lint        # ESLint
npm run build       # Next.js 16 Turbopack production build
npm run dev         # Local dev server at http://localhost:3000
```

Run the 5-flow headless E2E suite against your Aevum deployment (or a local Hardhat node):

```bash
cd web
npm run e2e:aevum
```

#### Optional Built-In Gasless Relayer (`/api/relay`)

To hide the user's gas-paying EOA on Private Transfers, Unshields, Note Merges, and `/pay` links (hosted right inside Next.js on Vercel Free with zero contract changes), set a dedicated server-only EOA funded with testnet `tQDAY` in `web/.env.local` (or Vercel Environment Variables):

```bash
RELAYER_PRIVATE_KEY=0x...          # Server-only — NEVER prefix with NEXT_PUBLIC_
RELAYER_RPC_URL=                   # Optional (defaults to https://rpc-test.qday.info)
RELAYER_MAX_REQUESTS_PER_MIN=10    # Optional per-IP rate limit
```

When configured, **Private Relayer (Gasless)** is enabled automatically on `/send` and `/pay`, while **Direct Wallet** mode remains available as a censorship-resistant fallback.

---

## Application Routes

| Route | Access | Purpose |
| :--- | :--- | :--- |
| `/` | Public | Landing page, interactive Shield / Transfer / Unshield simulator, architecture overview, and network specs |
| `/app` | Wallet Connected | Shielded vault dashboard, EIP-191 identity unlock, public vs. shielded balance, 1-click **Merge Notes**, encrypted backup export/restore |
| `/send` | Wallet Connected | Shield (`tUSD8.approve` + `transact`), Private Transfer (`zc1…` + optional Ed25519 Verified Sender), and Unshield (`0x…`) |
| `/receive` | Wallet Connected | 97-byte `zc1…` address & `Poseidon3` Identity Fingerprint QR, stateless `/pay` link builder, Read-Only Viewing Bundle export |
| `/pay` | Wallet Connected | Prefilled private checkout from stateless `/pay?shielded=zc1…&amount=…&memo=…` links |
| `/activity` | Wallet Connected | Direct `eth_getLogs` history, note commitments & nullifiers, and Payment Receipt JSON export |
| `/verify` | Wallet Connected | Payment Receipt verification (`Poseidon4` + on-chain logs + `Ed25519`), Viewing Bundle decryption, and vault backup tools |

> [!NOTE]
> `WalletRouteGuard` enforces that disconnected users can only view `/`. Navigating directly to any other route or disconnecting mid-session redirects immediately to `/`.

---

## Cryptography & Protocol Specs

- **Join-Split Circuit (`circuits/transact.circom`):**
  - Depth-20 Poseidon Merkle tree (`MAX_LEAVES = 1,048,576`), **`26,233` R1CS constraints**, `pot15` Groth16 setup (`transact.wasm` `3.03 MB`, `transact_final.zkey` `11.08 MB`).
  - **9 locked public inputs** (`0` outputs): `[root, publicInflow, publicOutflow, assetId, extDataHash, inputNullifiers[0..1], outputCommitments[0..1]]`.
  - Enforces `Num2Bits(64)` amount bounds, `publicInflow * publicOutflow === 0`, zero-fee conservation (`sumIns + publicInflow === sumOuts + publicOutflow`), `extDataHashSquare <== extDataHash * extDataHash`, and fresh independent CSPRNG dummy input credentials.
- **4-Stack Poseidon Parity:**
  - Verified bit-identical outputs across **Circom (`circomlib`) ↔ `circomlibjs` ↔ `poseidon-lite` ↔ Solidity `PoseidonT3` (`23,478 B`)** with `ZERO_VALUE = uint256(keccak256("zebracat")) % SNARK_SCALAR_FIELD`.
- **Deterministic Keys & Addressing (`web/lib/keys.ts`):**
  - One EIP-191 signature over `RECOVERY_MESSAGE` + `HKDF-SHA256` derives five isolated branches: `spendingKey`, `viewingKey`, clamped X25519 `encPrivKey`/`encPubKey`, Ed25519 `authPrivKey`/`authPubKey`, and AES-256-GCM `backupEncKey`.
  - Encodes 97-byte Extended Bech32m `zc1…` (`hrp = "zc"`, `limit = 256`) with a `Poseidon3` Identity Fingerprint. Keys are zeroed in memory automatically on `accountsChanged`.
- **Uniform 384-Byte Ciphertexts (`web/lib/crypto.ts`):**
  - Every real and 0-amount dummy note is sealed to exactly **384 bytes** (`97B` dual-wrap header + `271B` plaintext + `16B` AES-GCM tag) with AAD binding commitment `C` and header.
  - Optional `Ed25519` `senderSig` signs `SHA256("zebracat-sender-auth-v1" || chainId || poolAddress || C || amount || assetId || recipientOwnerPubKey || SHA256(memo))`.

---

## Security Model & Limitations

> [!WARNING]
> Understand the trust boundaries of a zero-relayer testnet architecture before transacting:

1. **EOA Gas-Payer Visibility (`msg.sender`) & Built-In Relayer:** When `RELAYER_PRIVATE_KEY` is configured on the Next.js server (`/api/relay`), Private Transfers, Unshields, Note Merges, and `/pay` links are submitted by the relayer so the user's EOA never appears on-chain (and `extData.submitter` prevents tampering or front-running). Shield deposits (`publicInflow > 0`) and Direct Wallet fallback transactions are submitted by the user's connected EOA.
2. **Client-Side `eth_getLogs` Scaling:** Scanning in 1,000-block adaptive chunks with IndexedDB caching works cleanly on testnet, while high-volume pools can experience initial sync latency or RPC rate limits.
3. **EIP-191 Determinism Assumption:** Deterministic recovery assumes an RFC 6979-compatible EOA signer. Non-deterministic or smart-contract wallets should use the encrypted AES-256-GCM JSON vault backup on `/verify`.
4. **Off-Chain Encryption Integrity:** `ShieldedPool.sol` binds `encryptedNotesHash` to `extDataHash` in ZK; client-side sender pre-submission verification and recipient `Poseidon4(decryptedNote) === onChainCommitment` checks reject malformed ciphertexts.
5. **Viewing Bundle & Pause Scope:** Read-Only Viewing Bundles expose decrypted note contents with zero spend power (`spendingKey` and nullifiers are never exported). `ShieldedPool.sol` `pause()` halts new Shields and Transfers only; Unshields remain permanently open.

---

## QDay Mainnet Roadmap

- **Native ERC-4337 `tUSD8` Paymaster:** Gasless private transfers paid in `tUSD8` without a centralized Relayer.
- **Post-Quantum Note Encryption (`ML-KEM-768`):** Upgrade X25519 key encapsulation alongside QDay's `qday-pqc-sdk`.
- **In-Circuit Verifiable Encryption:** Move note encryption checks inside `transact.circom` via BabyJubJub ECDH + Poseidon duplex AEAD.
- **Opt-In Privacy Pools Compliance:** Association-set membership/non-membership proofs without centralized Guardian or Screener servers.
- **Multi-Party Trusted Setup Ceremony:** Production Groth16 MPC ceremony and verified static Merkle snapshots.
