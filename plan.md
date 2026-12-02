# Zebracat — Full Project & Hackathon Execution Plan (v3 — Zero Off-Chain Infrastructure)

**Tagline:** *Your private payment partner.*  
**Event:** Aevum Builder Challenge #1 — Stablecoin Payments Hackathon on QDay ([qday.io/builder-challenge](https://qday.io/builder-challenge) · [DoraHacks](https://dorahacks.io/hackathon/qday/detail))  
**Target Network:** QDay Aevum Testnet (Chain ID `44005`)  
**Repository Root:** `e:\Codes\Zebracat`  
**Architecture Mode:** Pure Client + On-Chain Smart Contracts — **Zero Backend Servers**

---

## 1. Project Overview & Hackathon Alignment

### 1.1 Vision & Core Concept
**Zebracat** is a **private-only `tUSD8` stablecoin payment application** built on **QDay Aevum Testnet**, powered by a **zero-infrastructure Groth16 shielded pool** adapted from **Nimbus Privacy** (`nimbusprivacy.xyz`) natively onto EVM—eliminating all off-chain Guardians, Indexer, Relayer, Screener, Fee Enclave, and Data Endorser servers:

- **Wallet & Network Setup:** Connect MetaMask or any EIP-3085 EVM wallet (with one-click Add/Switch QDay Aevum Testnet) to view live **Shielded `tUSD8`** balance alongside wallet `tUSD8` (available to shield) and `tQDAY` (gas).
- **Shield (Deposit):** Move wallet `tUSD8` into `ShieldedPool.sol` as a Poseidon UTXO note commitment, paying `tQDAY` gas directly via MetaMask with **0 protocol fee**.
- **Private Transfer:** Send `tUSD8` privately inside the pool using client-side **Groth16** ZK proofs submitted directly through MetaMask (`tQDAY` gas, **0% fee deduction** from the shielded balance).
- **Unshield (Withdraw):** Exit shielded `tUSD8` back to any `0x...` address without linking input notes or shielded amounts on-chain.
- **Deterministic EIP-191 Shielded Identity (`zc1...`) & Stateless Payment Links:** Re-derived deterministically in the browser from a single MetaMask signature over a fixed recovery message + `HKDF-SHA256`, sharing compact `zc1...` addresses via QR code or stateless `/pay?shielded=zc1...&amount=...&memo=...` links.
- **Direct On-Chain Note Availability (`eth_getLogs` + IndexedDB):** Encrypted note ciphertexts are emitted directly inside `ShieldedPool.sol` transaction events and scanned directly by the recipient's browser via `eth_getLogs`, reconstructed into a local Poseidon Merkle tree, and cached in **IndexedDB**.
- **Authenticated Sender Verification & Read-Only Viewing Bundle:** Senders sign each encrypted note commitment inside the ciphertext (`Ed25519` bound to commitment `C`), allowing receivers to cryptographically verify *which specific sender* paid them, while dual-wrapped encryption enables full outgoing recovery, a read-only **Viewing Bundle** export, and standalone **Payment Receipt** verification.

### 1.2 Hackathon Deadlines & Prize Structure (2026)
| Milestone | UTC | HKT | IST |
| :--- | :--- | :--- | :--- |
| **Build Window** | Nov 16 – Dec 11 | Nov 16 – Dec 11 | Nov 16 – Dec 11 |
| **Submission Deadline (Firm)** | **Dec 11, 08:00** | **Dec 11, 16:00** | **Dec 11, 13:30** |
| **Judging Period** | Dec 12 – Dec 14 | Dec 12 – Dec 14 | Dec 12 – Dec 14 |
| **Demo Day & Winner Announcements** | **Dec 15, 06:00** | **Dec 15, 14:00** | **Dec 15, 11:30** |

- **Prize Pool:** \$1,500 USDT (\$800 1st / \$500 2nd / \$200 3rd) + fast-track entry into the QDay mainnet builder program (Q1 2027 mainnet launch).
- **Demo Day Requirement:** Top 5 finalists present a **3–5 minute live demo** on a video call (at least one team member must attend live; pre-recorded video cannot replace attendance).

### 1.3 Verified Live QDay Aevum Testnet Configuration
Verified directly against QDay documentation and live RPC probes (`eth_chainId`, `eth_getCode`, and live `eth_call` against all three BN254 precompiles):

| Parameter | Verified Value |
| :--- | :--- |
| **Network Name** | QDay Aevum Testnet |
| **Chain ID** | `44005` (`0xABE5`) |
| **RPC URL** | `https://rpc-test.qday.info` |
| **WebSocket URL** | `wss://rpc-test.qday.info` |
| **Block Explorer** | `https://explorer-test.qday.info/` |
| **Native Gas Token** | `tQDAY` (18 decimals) |
| **Test Stablecoin (`tUSD8`)** | `0x456569838f1d43009A91ebA4263147Afd7233483` (ERC-20, 6 decimals, verified bytecode deployed) |
| **QDay Faucet Contract** | `0xE5074CBbd046AFb491EB8692abD6cF7ECCC6dEE5` |
| **Web Faucet** | `https://faucet.qday.info/en` (5 `tQDAY` / 24h + `tUSD8`) |
| **Discord Faucet** | `/faucet <address>` in `#faucet` (1 `tQDAY` + 5 `tUSD8`) |
| **BN254 Precompiles** | **`ecAdd` (`0x06`), `ecMul` (`0x07`), and `ecPairing` (`0x08`) all verified live** on Aevum RPC — native on-chain Groth16 verification works |

### 1.4 Judging Criteria Alignment (100 Points)
| Criterion | Weight | How Zebracat Scores Full Marks |
| :--- | :--- | :--- |
| **Innovation & Originality** | **20 pts** | Pure zero-infrastructure EVM adaptation of Nimbus Privacy: delivers focused private stablecoin payments with Groth16 privacy, stateless shielded QR/link UX (`zc1...`), deterministic EIP-191 identity recovery, and unforgeable sender-authenticated notes without any backend servers. |
| **User Experience & Presentation** | **15 pts** | Clean private-first wallet UI (Light & Dark modes), one-click Aevum network setup, 1-click MetaMask shielded unlock/recovery, shielded QR & stateless `/pay?shielded=zc1...` links, plain-language errors, and zero protocol fees. |
| **Technical Quality & Platform Integration** | **15 pts** | Exact zero-fee in-circuit conservation, cross-language verified Poseidon vectors, 512-root ring buffer, `nullifierSpent` mapping, chunked reorg-safe browser `eth_getLogs` sync, local Merkle reconstruction, and IndexedDB caching. |
| **Real-World Utility & Market Potential** | **15 pts** | Solves payroll, vendor invoice, and treasury privacy leaks with zero centralized server dependencies or single points of failure, plus sender-verified payment receipts and a clear path to QDay ERC-4337 Paymasters. |
| **Safety, Trust & Controls** | **15 pts** | Zero third-party custody or archive servers, mandatory sender pre-submission & recipient `Poseidon4(note) == onChainCommitment` validation, Ed25519 sender signature verification bound to commitment `C`, `Pausable` deposits/transfers that never block Unshield, and a read-only Viewing Bundle. |
| **Clear, Well-Structured Demo** | **10 pts** | Reproducible Aevum Testnet walkthrough: 1-click EIP-191 shielded unlock, Shield, Private Transfer via `/pay?shielded=zc1...` link with Explorer tx hash, receiver `eth_getLogs` sync + Verified Sender badge + Payment Receipt check, browser wipe + instant EIP-191 recovery, and Unshield. |
| **Comprehensive Documentation** | **10 pts** | Turnkey `README.md` with 2-layer architecture diagrams, deployed contract addresses, circuit & key derivation specs, honest limitations (gas-payer visibility, RPC scan scaling), and mainnet roadmap. |

---

## 2. Nimbus Privacy (Solana) → Zebracat (QDay Aevum EVM) Minimal Translation

| Component | Nimbus Privacy (Solana) | Zebracat (QDay Aevum EVM — v3) | Engineering Rationale |
| :--- | :--- | :--- | :--- |
| **Identity & Key Hierarchy** | Wallet signature → deterministic User Commitment + Master Viewing Key | **EIP-191 signature + `HKDF-SHA256`** deriving `spendingKey`, `viewingKey`, `encKey`, `authKey`, `backupEncKey` → off-chain `zc1...` address | One fixed MetaMask signature regenerates the exact shielded identity on any device without a backend or on-chain identity registry. |
| **Nullifier Tracking** | Nullifier staging buffer + **Forester** batch-append ZK proof | `mapping(bytes32 => bool) public nullifierSpent;` inside `ShieldedPool.sol` | EVM provides native $O(1)$ key-value storage. Eliminates the Forester service and batch-append circuit with identical double-spend safety. |
| **Note Encryption & Data Availability** | ML-KEM-768 + **Data Endorser** archive + **Indexer** | **X25519 ECDH + AES-256-GCM encrypted notes emitted directly in `ShieldedPool.sol` events**, scanned via browser `eth_getLogs` into **IndexedDB** | Zero off-chain archive or indexer servers; QDay events are the single canonical data availability layer (ML-KEM-768 / `qday-pqc-sdk` on mainnet roadmap). |
| **Transaction Submission & Fees** | **Relayer** + **Fee Enclave** | **Direct MetaMask submission** paying `tQDAY` gas; **`0` protocol fee** | Eliminates Relayer and Fee Enclave servers; zero fee deduction from shielded note balances. |
| **On-Chain Programs** | 8 Solana programs (Pool, Registries, Verifiers) | **2 lean Solidity contracts:** `ShieldedPool.sol` and `Groth16Verifier.sol` | Removes `AttesterRegistry.sol`, `UserRegistry`, and `ZoneRegistry` completely; keeps the on-chain footprint minimal and auditable. |
| **Auditability & Sender Verification** | Guardian enclaves (2-of-3 shares) + Viewing Keys | **Client-side Viewing Bundle + Ed25519-authenticated encrypted note receipts** | Preserves per-payment counterparty verification and selective disclosure via read-only Viewing Bundles & Payment Receipts without running Guardian or Screener servers. |
| **Asset Custody** | Shared pool SPL token accounts owned by a PDA | `ShieldedPool.sol` holding `tUSD8` via OpenZeppelin `SafeERC20` | Standard EVM custody; `tUSD8` (`0x456569838f1d43009A91ebA4263147Afd7233483`) is transferred atomically on Shield/Unshield. |
| **Note Commitment Tree** | Incremental Merkle tree storing frontier + 512 recent roots | Incremental Poseidon Merkle tree (`DEPTH = 20`, frontier + `512`-root ring buffer + `NewCommitment` events) in `ShieldedPool.sol` | Supports concurrent transactions against recent roots without storing full historical tree nodes on-chain. |

> [!NOTE]
> **Removed Off-Chain Components (vs. v2):** To minimize off-chain infrastructure completely, v3 removes all 8 Dockerized microservices—**Guardians 1–3 (`:4001–:4003`)**, **Screener (`:4004`)**, **Fee Enclave (`:4005`)**, **Data Endorser (`:4006`)**, **Relayer (`:4007`)**, and **Indexer (`:4008`)**—along with `AttesterRegistry.sol`, `services/`, and `docker-compose.yml`.

---

## 3. 2-Layer Zero-Infrastructure System Architecture

### 3.1 System Diagram
```mermaid
flowchart TB
    subgraph L1["Layer 1 — Client Device (web/ · Next.js + wagmi/viem + snarkjs + IndexedDB)"]
        W["MetaMask / EIP-3085 Wallet<br/>Signs EIP-191 Recovery + Pays tQDAY Gas"]
        K["Deterministic Key Engine<br/>EIP-191 Sig -> HKDF-SHA256 -> Master Secret<br/>spendingKey, viewingKey, encKey, authKey, backupEncKey"]
        ZK["Groth16 Prover & Note Verifier<br/>transact.wasm + transact_final.zkey (Web Worker)<br/>Poseidon4(note) == Commitment + Ed25519 Sender Check"]
        SYNC["Browser Sync & Merkle Engine<br/>eth_getLogs Scanner -> Trial Decrypt -> Local Poseidon Tree<br/>Owner-Namespaced Encrypted IndexedDB Cache"]
        UI["Zebracat UI: Landing (/), Dashboard (/app), /send, /receive, /pay, /activity, /verify"]
    end

    subgraph L2["Layer 2 — QDay Aevum Testnet On-Chain Layer (Chain ID 44005)"]
        SP["ShieldedPool.sol<br/>Poseidon Tree (512 roots), nullifierSpent Mapping,<br/>tUSD8 Custody, Emits Uniform-Size Encrypted Notes in Events"]
        GV["Groth16Verifier.sol<br/>BN254 Pairing Check (9 Public Signals)"]
        TUSD["tUSD8 ERC-20<br/>0x4565...3483"]
    end

    UI --> W & K & ZK & SYNC
    W -->|EIP-191 Signature| K
    ZK -->|Signed Shield / Transfer / Unshield Tx + tQDAY Gas| W
    W -->|tUSD8.approve + ShieldedPool.transact| SP
    SP --> GV & TUSD
    SP -->|eth_getLogs: NewCommitment with Encrypted Note & NewNullifier| SYNC
```

### 3.2 Fee Architecture & "Who Pays What?"
Zebracat charges **0** protocol fee—there is **no fee deduction from the shielded balance** and no Fee Enclave or Relayer tip.

| Transaction / Action | Gas Payer | Gas Currency |
| :--- | :--- | :--- |
| **Shield (deposit)** | User (MetaMask) | `tQDAY` |
| **Private transfer** | User (MetaMask) | `tQDAY` |
| **Unshield (withdrawal)** | User (MetaMask) | `tQDAY` |
| **Generate ZK proof** | User's device | No blockchain gas |
| **Scan transaction history** | User's device / RPC provider (`eth_getLogs`) | No on-chain gas for reads |

Gas is charged strictly for on-chain execution in `tQDAY` paid to QDay validators, never proportional to the `tUSD8` amount transferred.

### 3.3 End-to-End Transaction Execution Flow

```mermaid
flowchart TB
    A["Alice's frontend<br/>Select notes, calculate nullifiers, encrypt padded notes, generate Groth16 proof"]
    B["MetaMask approval<br/>tUSD8.approve() if shielding + sign transact() paying tQDAY gas"]
    C["ShieldedPool.sol<br/>Check Merkle root, nullifierSpent availability, and encryptedNotesHash"]
    D["Groth16Verifier.sol<br/>Verify BN254 pairing proof and 9 public inputs (incl. assetId & extDataHash)"]
    E["Check and consume nullifiers<br/>Mark nullifierSpent[nf] = true for each input"]
    F["Transaction accepted<br/>Settle tUSD8, insert output commitments into Merkle tree, emit encrypted notes"]

    A --> B --> C --> D --> E --> F
```

Suppose Alice privately sends `50 tUSD8` to Bob (`zc1...`) from a `100 tUSD8` note (leaving `50 tUSD8` change, with `0` protocol fee):

1. **Client Preparation & Groth16 Proof (`Layer 1`):**
   - Alice connects MetaMask, derives/unlocks her local keys via EIP-191 + `HKDF-SHA256`, and syncs any recent `ShieldedPool` logs via `eth_getLogs`.
   - Selects her `100 tUSD8` input note (+ 1 disabled zero-amount input slot) and builds **Output Note 0** (`50 tUSD8` to Bob's `ownerPubKey`) and **Output Note 1** (`50 tUSD8` change to Alice's `ownerPubKey`). Any disabled input slot uses fresh independent CSPRNG dummy credentials (`inSpendingKey`, `inBlinding`, `inPathIndices`).
   - Optionally attaches Alice's `senderAddress` (`zc1...`) and `senderSig` (`Ed25519` over `C0` and note fields), then encrypts each real note payload (`X25519 ECDH + HKDF-SHA256 + AES-256-GCM`) with a dual-wrapped AES key for recipient decryption (`encPubKey`) and sender outgoing recovery (`viewingKey`). Any 0-amount dummy output (1 on Shield, 2 on Unshield) is encrypted to a fresh random ephemeral X25519 key and **padded to the exact same fixed ciphertext length (384 bytes)** so all `encryptedNotes[0..1]` blobs are indistinguishable on-chain.
   - **Mandatory Sender Pre-Submission Self-Verification:** Before prompting MetaMask, Alice's browser locally verifies each real serialized output note by testing recipient decryption via `X25519(ephPriv, recipient.encPubKey)` AND her own `viewingKey` outgoing wrap, asserting `Poseidon4(recoveredNote) === outputCommitments[j]` and valid `senderSig` (if attached); dummy outputs are checked for uniform 384-byte length and `encryptedNotesHash` match. Any mismatch aborts locally.
   - Generates the **Groth16 ZK proof** inside a **Web Worker** (`web/lib/zk.worker.ts`) via `snarkjs` (`transact.wasm` + `transact_final.zkey`), binding `extDataHash` directly inside the circuit (`extDataHashSquare <== extDataHash * extDataHash`).
2. **MetaMask Approval (`tUSD8.approve()` + `transact()`):** On **Shield**, the UI first checks `tUSD8.allowance(user, shieldedPool)` and prompts `tUSD8.approve(shieldedPool, publicInflow)` if allowance is insufficient. Alice then approves `ShieldedPool.transact(proof, extData, encryptedNotes)` in MetaMask.
3. **Gas Payment:** MetaMask submits the transaction directly to QDay Aevum (`https://rpc-test.qday.info`) and pays gas in `tQDAY`.
4. **On-Chain Proof Verification:** `ShieldedPool.sol` validates `extData.submitter == msg.sender`, deadline freshness, `keccak256(abi.encode(encryptedNotes[0], encryptedNotes[1])) == extData.encryptedNotesHash`, `expectedExtDataHash`, field/uint64 bounds, and delegates to `Groth16Verifier.sol` for BN254 pairing verification over the **9 public signals** (including `assetId = uint256(uint160(address(tUSD8)))`).
5. **Root & Nullifier Checks:** `ShieldedPool.sol` confirms `isKnownRoot(proof.root)` (`root != 0` in the 512-root ring buffer), `inputNullifiers[0] != inputNullifiers[1]`, and `!nullifierSpent[nf]` for both inputs.
6. **Consume Nullifiers:** `ShieldedPool.sol` marks `nullifierSpent[nf0] = true` and `nullifierSpent[nf1] = true`.
7. **Insert Commitments, Settle & Emit Notes:** Checks `nextIndex + 2 <= MAX_LEAVES`, appends `outputCommitments[0..1]` into the 20-level Poseidon Merkle tree (pushing 1 new root into `roots[512]`), settles any `publicInflow` / `publicOutflow` `tUSD8` via `SafeERC20` (with zero fee deduction), and emits `NewCommitment(commitment, leafIndex, encryptedNote)` and `NewNullifier(nullifier)`.
8. **Recipient `eth_getLogs` Sync (`Layer 2 → Layer 1`):** Bob's browser fetches `ShieldedPool` events via `eth_getLogs`, downloads `encryptedNote` payloads from the logs, trial-decrypts with his local `encPrivKey`, asserts `Poseidon4(amount, assetId, bobOwnerPubKey, blinding) === onChainCommitment`, verifies `senderSig` to display Alice's **Verified Sender (`zc1...`)** badge, updates his local Merkle tree, and saves everything to his `ownerPubKey`-namespaced **IndexedDB** store.

---

## 4. Key Derivation, Shielded Addressing & Sender Verification

### 4.1 Deterministic Key Derivation Flow

```mermaid
flowchart TB
    MM["MetaMask / EVM wallet<br/>User's original wallet"]
    MSG["Signs fixed recovery message<br/>EIP-191 personal_sign"]
    SIG["EIP-191 signature<br/>65-byte deterministic signature"]
    HKDF["HKDF-SHA256 + domain separation"]
    MS["Master secret<br/>Derived locally in the browser"]

    subgraph KEYS["Domain-Separated Subkeys"]
        SK["Spending key<br/>BN254 scalar -> ownerPubKey = Poseidon1(spendingKey)"]
        VK["Viewing key<br/>32B outgoing decryption & read-only audit export"]
        EK["Encryption key<br/>X25519 keypair for receiving encrypted notes"]
        AK["Sender Auth key<br/>Ed25519 keypair for authenticated sender attribution"]
        BK["Backup encryption key<br/>AES-256-GCM key for IndexedDB & optional JSON export"]
    end

    ID["Same Zebracat shielded identity (zc1...)<br/>Regenerated on every compatible recovery"]

    MM --> MSG --> SIG --> HKDF --> MS --> KEYS --> ID
```

- **Fixed Recovery Message:**
  ```text
  Zebracat Shielded Identity v1
  Network: QDay Aevum (44005)
  Domain: zebracat.privacy.v1
  Purpose: Deterministically derive your Zebracat spending, viewing, and encryption keys locally. Signing this message costs no gas and sends no on-chain transaction.
  ```
- **Exact HKDF-SHA256 Derivation:**
  - `masterSecret = HKDF-Extract(salt = SHA256("zebracat-master-v1"), ikm = eip191SignatureBytes)`
  - `spendingKey`: 64-byte `HKDF-Expand(masterSecret, "zebracat-spending-v1", 64)` interpreted big-endian modulo `SNARK_SCALAR_FIELD` (64 bytes eliminates modulo bias). `ownerPubKey = Poseidon1(spendingKey)`.
  - `viewingKey`: 32-byte `HKDF-Expand(masterSecret, "zebracat-viewing-v1", 32)` (used as symmetric key-wrapping key for outgoing note recovery; paired with `encPrivKey` and `ownerPubKey` inside the read-only **Viewing Bundle**).
  - `encPrivKey`: 32-byte `HKDF-Expand(masterSecret, "zebracat-encryption-v1", 32)` clamped for **X25519** → `encPubKey`.
  - `authPrivKey`: 32-byte `HKDF-Expand(masterSecret, "zebracat-sender-auth-v1", 32)` seed for **Ed25519** → `authPubKey`.
  - `backupEncKey`: 32-byte `HKDF-Expand(masterSecret, "zebracat-backup-v1", 32)` for **AES-256-GCM** encryption of `ownerPubKey`-namespaced IndexedDB vault state and optional encrypted JSON backups.
- **Compatibility & Multi-Account Note:** Standard EOAs (MetaMask) produce deterministic RFC 6979 ECDSA signatures, regenerating the exact same `zc1...` identity on any browser or fresh device. An **optional encrypted JSON backup** export/import is retained on `/verify` for non-deterministic hardware or smart-contract wallets. On MetaMask `accountsChanged`, the client clears in-memory derived keys immediately and switches to the matching `ownerPubKey`-namespaced IndexedDB store so multiple accounts never overwrite one another.

### 4.2 What the Sender Needs to Know to Pay the Receiver (Nimbus Tech Adapted)
In **Nimbus Privacy**, a user's shielded identity binds their note-ownership public key and asymmetric encryption public key together so a payer only needs one compact shielded identifier.

In **Zebracat** (with zero registries or backend servers), the sender only needs **one thing**: the receiver's off-chain **Shielded Address (`zc1...`)**, shared via copy-paste, QR code, or `/pay?shielded=zc1...`.

- **Extended Bech32m Payload (`hrp = "zc"`, `limit = 256` via `@scure/base` `bech32m.encode("zc", words, 256)` — 97 raw bytes / ~163 chars):**
  *(Passing `limit = 256` is required because 97 bytes exceeds BIP-350's default 90-character limit.)*
  | Field | Size | Purpose |
  | :--- | :--- | :--- |
  | `version` | `1 byte` (`0x01`) | Address schema version |
  | `ownerPubKey` | `32 bytes` | BN254 field element `Poseidon1(spendingKey)` — placed into note commitment `C` so only the receiver's `spendingKey` can derive `NF` and spend the note |
  | `encPubKey` | `32 bytes` | Receiver's **X25519** public key — used by the sender to encrypt the note payload directly into the on-chain event so only the receiver can decrypt it |
  | `authPubKey` | `32 bytes` | Receiver's **Ed25519** public key — binds the address so counterparties can also verify payments sent *from* this `zc1...` address |

- **Nimbus-Style Identity Fingerprint:**
  $$\text{identityCommitment} = \text{Poseidon3}\big(\text{ownerPubKey},\ \text{field}(\text{encPubKey}),\ \text{field}(\text{authPubKey})\big)$$
  where $\text{field}(x) = \text{bytesToBigIntBE}(x) \bmod \text{SNARK\_SCALAR\_FIELD}$, shown alongside `zc1...` as a short visual verification fingerprint (with zero on-chain registration required).

### 4.3 How Receiver & Sender Both Verify Which Particular Sender Sent the Funds (Nimbus Tech Adapted)
Because private transfers inside `ShieldedPool.sol` hide `msg.sender`'s shielded identity from the public chain—and a plain text `memo` field alone can be spoofed by anyone—Zebracat implements **cryptographic sender authentication inside the encrypted note**, plus **Nimbus-style Viewing Bundle recovery & Payment Receipts**:

1. **Sender-Authenticated Encrypted Note (`senderSig` bound to Commitment `C` & Deployment Domain):**
   - When Alice sends to Bob (`zc1...`), her client optionally embeds `senderAddress` (`alice zc1...`) and an **Ed25519 signature** inside the encrypted note payload (completely invisible to on-chain observers), using fixed-width big-endian binary concatenation:
     ```text
     authDigest = SHA256(
       "zebracat-sender-auth-v1" ||   // 23 bytes ASCII domain tag
       uint64BE(chainId) ||           // 8 bytes (44005)
       shieldedPoolAddress ||         // 20 bytes
       bytes32BE(C) ||                // 32-byte Poseidon note commitment
       uint64BE(amount) ||            // 8 bytes
       bytes32BE(assetId) ||          // 32 bytes
       bytes32BE(recipientOwnerPubKey) || // 32 bytes
       SHA256(memoBytes)              // 32 bytes
     )
     senderSig = Ed25519.sign(alice.authPrivKey, authDigest)
     ```
   - **Why binding to `C` and `(chainId, shieldedPoolAddress)` matters:** Because `C` includes a fresh random `blinding` and matches the unique on-chain `NewCommitment` event at `leafIndex`, `senderSig` cannot be replayed across notes, chains, or contracts, nor forged without Alice's `authPrivKey`.
2. **Receiver Verification on Decryption:**
   - When Bob's browser downloads `NewCommitment` via `eth_getLogs` and decrypts the note with `bob.encPrivKey`:
     1. **Spendability Check:** Recomputes `C' = Poseidon4(amount, assetId, bob.ownerPubKey, blinding)` and asserts `C' === onChainCommitment`.
     2. **Sender Authenticity Check:** Decodes `senderAddress` to extract `alice.authPubKey`, recomputes `authDigest`, and runs `Ed25519.verify(alice.authPubKey, senderSig, authDigest)`.
     3. **UI Result:** Displays **Verified Sender: `zc1...` (Matches `senderAddress`)** when valid, **Anonymous** if omitted, or flags/rejects attribution as **Tampered Attribution** if verification fails.
3. **Sender Verification, Uniform Ciphertext Padding, Viewing Bundle & Payment Receipts:**
   - Each real encrypted note wraps its per-note 256-bit `noteAesKey` twice and is **padded to a uniform 384 bytes**:
     - **Recipient Wrap:** `X25519(ephPriv, recipient.encPubKey)` + `HKDF-SHA256` (`"zebracat-note-v1"`).
     - **Sender Outgoing Wrap:** `HKDF-SHA256(sender.viewingKey || C, "zebracat-outgoing-v1")`.
   - Any 0-amount dummy output is encrypted to a fresh random ephemeral X25519 key and **padded to the same 384 bytes** so Shield, Private Transfer, and Unshield events have identical ciphertext lengths.
   - **Read-Only Viewing Bundle:** Exporting `{ ownerPubKey, encPrivKey, viewingKey }` grants an auditor read-only decryption of **both incoming and outgoing** notes while keeping `spendingKey` strictly private (zero spend power; spent-status auditing requires sharing per-note nullifiers separately).
   - **Verifiable Payment Receipts:** Either Alice or Bob can export a **Verifiable Payment Receipt** JSON (`{ chainId, poolAddress, txHash, leafIndex, commitment, noteFields, senderAddress, senderSig }`) that any third party can verify on `/verify` by querying `NewCommitment` filtered by indexed `commitment` via `eth_getLogs`, checking `Poseidon4(noteFields) === commitment`, and validating `senderSig`.

### 4.4 Note Schema, Double-Spending Prevention & Cross-Language Poseidon Parity

#### Note Schema
| Field | Location | Purpose |
| :--- | :--- | :--- |
| `amount` | Encrypted note + circuit | Number of `tUSD8` base units (`uint64`, 6 decimals, e.g., `100_000_000` = `100 tUSD8`) |
| `assetId` | Encrypted note + circuit | Identifies the token (`uint256(uint160(0x456569838f1d43009A91ebA4263147Afd7233483))`) |
| `ownerPubKey` | Encrypted note + `zc1...` | Identifies the shielded owner (`Poseidon1(spendingKey)`) |
| `blinding` | Encrypted note + circuit | Random 254-bit secret hiding the note's contents inside `C` |
| `nullifierSecret` | **Local-only (`spendingKey`)** | Secret used in deriving the nullifier `NF` |
| `memo` | Encrypted note (optional) | Optional payment reference / invoice note (up to 256 bytes) |
| `senderAddress` | Encrypted note (optional) | Sender's `zc1...` shielded address for attribution |
| `senderSig` | Encrypted note (optional) | 64-byte `Ed25519` signature binding `senderAddress` to commitment `C` |

> [!IMPORTANT]
> **Security of `nullifierSecret`:** `nullifierSecret` is the receiver's private `spendingKey` derived locally from their Master Secret. It is **never** included in the ciphertext sent by Alice to Bob—otherwise Alice could compute Bob's nullifier `NF` and monitor on-chain when Bob spends his note.

#### Prevention of Double Spending
1. **Unique Commitment (`C`):**
   $$C = \text{Poseidon}(\text{amount},\ \text{assetId},\ \text{ownerPubKey},\ \text{blinding})$$
2. **Deterministic Private Nullifier (`NF`):**
   $$NF = \text{Poseidon}(C,\ \text{leafIndex},\ \text{spendingKey})$$
   Spending the same note again produces the exact same `NF`, while `spendingKey` remains private inside the Groth16 witness.
3. **Authoritative On-Chain Record (`ShieldedPool.sol`):**
   ```solidity
   mapping(bytes32 => bool) public nullifierSpent;
   ```

#### Cross-Language Poseidon Lock (Day 1 Prerequisite)
Before writing `ShieldedPool.sol`, generate and assert identical field outputs across **Circom (`circomlib`)**, **Solidity (`poseidon-solidity` `PoseidonT3`)**, **TypeScript (`circomlibjs`)**, and **Browser JS (`poseidon-lite`, zero Node polyfills for Next.js 16 Turbopack)** for:
- `Poseidon1(x)` (owner public key derivation — Circom / `circomlibjs` / `poseidon-lite`)
- `Poseidon2(left, right)` (20-level Merkle tree — Circom / `circomlibjs` / `poseidon-lite` / Solidity `PoseidonT3`)
- `Poseidon3(commitment, leafIndex, spendingKey)` (nullifier & identity fingerprint — Circom / `circomlibjs` / `poseidon-lite`)
- `Poseidon4(amount, assetId, ownerPubKey, blinding)` (note commitment — Circom / `circomlibjs` / `poseidon-lite`)

---

## 5. ZK Circuit Specification (`circuits/`)

### 5.1 Unified Zero-Fee 2-in-2-out Join-Split Circuit (`circuits/transact.circom`)
One Groth16 circuit handles **Shield**, **Private Transfer**, and **Unshield** with **zero protocol fees**.

**Public Signals (9 field elements — exact order locked between Circom and Solidity):**
1. `root` — Poseidon Merkle root (checked against on-chain 512-root ring buffer)
2. `publicInflow` — Non-negative `uint64` public `tUSD8` deposited into the pool (`> 0` on Shield, `0` otherwise)
3. `publicOutflow` — Non-negative `uint64` public `tUSD8` withdrawn from the pool (`> 0` on Unshield, `0` otherwise)
4. `assetId` — `uint256(uint160(address(tUSD8)))` (bound on-chain so provers cannot forge commitments with an arbitrary asset ID, while staying decoupled from any single test/deployment token address)
5. `extDataHash` — `uint256(keccak256(abi.encode(extData))) % SNARK_SCALAR_FIELD`
6. `inputNullifiers[2]` — Nullifiers for the 2 input slots
7. `outputCommitments[2]` — Commitments for the 2 output slots

**Private Inputs:**
- `inAmount[2]`, `inSpendingKey[2]`, `inBlinding[2]`, `inPathIndices[2]`, `inPathElements[2][20]`
- `outAmount[2]`, `outPubKey[2]`, `outBlinding[2]`

**Exact R1CS Constraints:**
1. **Non-Negative Range & Mutual Exclusion:**
   - `Num2Bits(64)` on `publicInflow`, `publicOutflow`, `inAmount[0..1]`, and `outAmount[0..1]`.
   - `publicInflow * publicOutflow === 0` (cannot deposit and withdraw in the same tx).
2. **Zero-Fee Value Conservation (Matches Solidity 1:1):**
   - `inAmount[0] + inAmount[1] + publicInflow === outAmount[0] + outAmount[1] + publicOutflow`
3. **Rigorous Disabled-Slot Semantics & Collision-Free Dummy Nullifiers:**
   - **Disabled Input (`inAmount[i] == 0`):** `IsZero()` sets `isDummy[i] = 1`. `ForceEqualIfEnabled()` enforces `computedRoot[i] === root` **only when `inAmount[i] != 0`**. For any disabled input slot, the client **must** generate fresh independent 254-bit CSPRNG values for **both** `inSpendingKey[i]` (never reusing the user's real `spendingKey`) and `inBlinding[i]`, plus a random 20-bit `inPathIndices[i]`. The circuit computes `inputNullifiers[i] === Poseidon3(inCommitment[i], inPathIndices[i], inSpendingKey[i])`, and `ShieldedPool.sol` enforces `inputNullifiers[0] != inputNullifiers[1]` and `!nullifierSpent[nf]`, guaranteeing dummy nullifiers never collide across repeated transactions and never leak input count.
   - **Disabled Output (`outAmount[j] == 0`):** Still computes `outputCommitments[j] === Poseidon4(0, assetId, outPubKey[j], outBlinding[j])` with fresh random blinding so every transaction uniformly emits 2 indistinguishable commitments.
4. **Input & Output Commitment Integrity:**
   - `inPubKey[i] = Poseidon1(inSpendingKey[i])`
   - `inCommitment[i] = Poseidon4(inAmount[i], assetId, inPubKey[i], inBlinding[i])`
   - `MerkleTreeChecker(20)` computes `computedRoot[i]` from `inCommitment[i]`, `inPathIndices[i]`, and `inPathElements[i]`.
   - `outputCommitments[j] === Poseidon4(outAmount[j], assetId, outPubKey[j], outBlinding[j])`.
5. **Explicit `ExtData` Binding (Anti-Malleability without `PoseidonT5`):**
   - `signal extDataHashSquare <== extDataHash * extDataHash;`
   - Because `extDataHash`, `root`, `assetId`, `inputNullifiers[2]`, and `outputCommitments[2]` are all public inputs verified by `Groth16Verifier.sol`, adding this quadratic constraint prevents optimizer elimination and ensures any mutation to `recipient`, `submitter`, `deadline`, or `encryptedNotesHash` causes Groth16 verification to fail—with **1 R1CS constraint** and **zero `PoseidonT5` bytecode** in `ShieldedPool.sol`.

**Zero-Fee Numerical Accounting Examples (`tUSD8`, 6 decimals):**
- **Shield `100 tUSD8`:** `in=[0, 0]`, `publicInflow=100`, `publicOutflow=0`, `out=[100, 0]` → `0 + 0 + 100 = 100 + 0 + 0` ✓
- **Private Transfer `50 tUSD8`:** `in=[100, 0]`, `publicInflow=0`, `publicOutflow=0`, `out=[50, 50]` → `100 + 0 + 0 = 50 + 50 + 0` ✓
- **Unshield `50 tUSD8`:** `in=[50, 0]`, `publicInflow=0`, `publicOutflow=50`, `out=[0, 0]` → `50 + 0 + 0 = 0 + 0 + 50` ✓

### 5.2 Circuit Build & Trusted Setup Pipeline
*(Local check confirmed `node`, `npm`, `pnpm`, `docker`, and `git` are installed; `snarkjs` will be added as an npm devDependency and `circom` run via official binary or Docker using a cross-platform Node/TypeScript script `circuits/scripts/build_circuits.ts` for Windows compatibility.)*
1. Compile `transact.circom` (`DEPTH = 20`) → `transact.r1cs`, `transact.wasm`, `transact.sym` (inspect constraint count; expected ~14k–16k constraints).
2. Download/prepare **`pot15_final.ptau`** ($2^{15} = 32,768$ constraints, halving browser `.zkey` download size to ~8–10 MB; fall back to `pot16_final.ptau` only if constraints exceed `32,768`).
3. Run Groth16 Phase 2 setup + single testnet beacon contribution (documented as a testnet-only setup) → `transact_final.zkey` + `verification_key.json`.
4. Export Solidity verifier → `contracts/src/Groth16Verifier.sol` (9 public inputs).
5. Copy `transact.wasm` and `transact_final.zkey` → `web/public/zk/`.

---

## 6. Smart Contract Specification (`contracts/`)

### 6.1 Toolchain & Minimal 2-Contract Architecture
Use **Hardhat** (`hardhat` + `@nomicfoundation/hardhat-toolbox-viem` + `@openzeppelin/contracts` + `poseidon-solidity` + `circomlibjs`).  
**Only 2 contracts** are deployed on QDay Aevum Testnet (`44005`)—no attester, relayer, identity, or payment-request registries:

1. **`Groth16Verifier.sol`**
   - Auto-generated by `snarkjs` targeting BN254 precompiles (`0x06`, `0x07`, `0x08`) for **9 public inputs**.

2. **`ShieldedPool.sol`** (`ReentrancyGuard`, `Pausable`, `Ownable`)
   - **Immutables & Poseidon Library:** `IERC20 public immutable tUSD8` (`0x456569838f1d43009A91ebA4263147Afd7233483`), `IGroth16Verifier public immutable verifier`, `uint256 public immutable assetId = uint256(uint160(address(tUSD8)))`. Uses **only `PoseidonT3` (`Poseidon2`)** for the Merkle tree so bytecode stays well under EIP-170's 24 KB limit.
   - **Canonical Incremental Poseidon Merkle Tree (`DEPTH = 20`, `MAX_LEAVES = 2**20 = 1_048_576`):**
     - `uint256 public constant ZERO_VALUE = uint256(keccak256("zebracat")) % SNARK_SCALAR_FIELD;`
     - `zeros[20]` (`zeros[0] = ZERO_VALUE`, `zeros[i] = PoseidonT3.hash([zeros[i-1], zeros[i-1]])`) shared verbatim with `web/lib/merkle.ts`.
     - Constructor seeds `filledSubtrees[0..19] = zeros[0..19]` and `roots[0] = emptyTreeRoot` (the 20-level empty root) so the very first Shield succeeds.
     - `uint32 public nextIndex`
     - `uint256[20] public filledSubtrees` (frontier)
     - `uint256[512] public roots` (ring buffer of last 512 transaction roots; inserting 2 leaves per `transact()` pushes **1 new root** after both leaves are appended)
     - `uint32 public currentRootIndex`
     - `getLastRoot() external view returns (uint256)` and `isKnownRoot(uint256 root) public view returns (bool)` (**must explicitly return `false` when `root == 0`** so uninitialized ring-buffer slots can never match).
   - **Double-Spend Mapping (Uniform `bytes32` Representation):**
     - `mapping(bytes32 => bool) public nullifierSpent;`
     - Enforces `uint256(nf) < SNARK_SCALAR_FIELD` and `uint256(cm) < SNARK_SCALAR_FIELD` before calling `verifier.verifyProof(...)`.
   - **Emergency Pause Scope (`Pausable`):**
     - `pause()` blocks new Shields and Private Transfers (`publicOutflow == 0`) only—**Unshields (`publicOutflow > 0`) are never blocked by `paused()`** so user funds can never be frozen by an admin key.
   - **External Data Struct (`ExtData`):**
     ```solidity
     struct ExtData {
         address recipient;          // Public withdrawal recipient (address(0) if no outflow)
         uint256 publicInflow;       // Public tUSD8 deposited from msg.sender
         uint256 publicOutflow;      // Public tUSD8 withdrawn to recipient
         address submitter;          // Must equal msg.sender (anti-front-running)
         uint256 deadline;           // Expiration timestamp
         bytes32 encryptedNotesHash; // keccak256(abi.encode(encryptedNotes[0], encryptedNotes[1]))
     }
     ```
   - **`transact(Proof calldata proof, ExtData calldata extData, bytes[2] calldata encryptedNotes)` Validation & Settlement Order:**
     1. Check `(!paused() || extData.publicOutflow > 0)` (Unshields always permitted) and `block.timestamp <= extData.deadline`.
     2. Check `extData.submitter == msg.sender`.
     3. Check `(extData.publicInflow == 0 || extData.publicOutflow == 0)`, `extData.publicInflow <= type(uint64).max`, and `extData.publicOutflow <= type(uint64).max`.
     4. Verify `nextIndex + 2 <= MAX_LEAVES` (`"Merkle tree full"`).
     5. Verify `keccak256(abi.encode(encryptedNotes[0], encryptedNotes[1])) == extData.encryptedNotesHash` (guarantees the exact encrypted note bytes emitted in events match the proof's `extDataHash`).
     6. Independently compute `expectedExtDataHash = uint256(keccak256(abi.encode(extData))) % SNARK_SCALAR_FIELD` and require `proof.extDataHash == expectedExtDataHash`.
     7. Verify `isKnownRoot(proof.root)` (rejects `0` and expired roots) and `proof.root < SNARK_SCALAR_FIELD`.
     8. Verify `proof.inputNullifiers[0] != proof.inputNullifiers[1]`, both `< SNARK_SCALAR_FIELD`, `!nullifierSpent[proof.inputNullifiers[0]]`, and `!nullifierSpent[proof.inputNullifiers[1]]`, plus `uint256(outputCommitments[0..1]) < SNARK_SCALAR_FIELD`.
     9. Verify `proof.publicInflow == extData.publicInflow` and `proof.publicOutflow == extData.publicOutflow`.
     10. Verify `verifier.verifyProof(...)` with all **9 public signals** (`[proof.root, extData.publicInflow, extData.publicOutflow, assetId, expectedExtDataHash, nf0, nf1, cm0, cm1]`).
     11. Mark `nullifierSpent[nf0] = true` and `nullifierSpent[nf1] = true`; insert `outputCommitments[0]` and `outputCommitments[1]` into the Poseidon tree and push **1** updated root into `roots[512]`.
     12. Settle `tUSD8` via `SafeERC20` (**zero fee deduction**):
         - If `publicInflow > 0`: `tUSD8.safeTransferFrom(msg.sender, address(this), publicInflow)`.
         - If `publicOutflow > 0`: require `extData.recipient != address(0)` and `tUSD8.safeTransfer(extData.recipient, publicOutflow)`.
     13. Emit:
         - `NewCommitment(bytes32 indexed commitment, uint32 indexed leafIndex, bytes encryptedNote)` for each of the 2 outputs.
         - `NewNullifier(bytes32 indexed nullifier)` for each of the 2 inputs.
         - `Transact(address indexed submitter, uint256 publicInflow, uint256 publicOutflow, uint32 firstLeafIndex)`.

---

## 7. Client-Side Event Sync & Frontend Specification (`web/`)

Built on the existing `web/` scaffold (`Next.js 16.4.6`, `React 19.3.0`, `Tailwind CSS 4.3.3`, `@hugeicons/react`, `lucide-react`) + `wagmi`, `viem`, `@tanstack/react-query`, `snarkjs`, `poseidon-lite`, `@scure/base`, `qrcode.react`, `idb`, `@noble/curves`, `@noble/hashes`.

### 7.1 Zero-Indexer Browser Sync Engine (`web/lib/sync.ts`)
Zebracat implements **zero indexer servers**; instead, the browser performs the 6-step sync directly against `https://rpc-test.qday.info` (and `wss://rpc-test.qday.info` for live notifications). *(Day 1 includes a browser CORS & `eth_getLogs` max-range probe; if browser CORS is restricted on QDay's RPC, route client RPC calls through a thin stateless Next.js pass-through `web/app/api/rpc/route.ts` with zero database or server state.)*

1. **Fetch `ShieldedPool` events via `eth_getLogs`:** Query `NewCommitment` and `NewNullifier` from `SHIELDED_POOL_DEPLOY_BLOCK` (or `max(deployBlock, lastSyncedBlock - 10)` reorg rewind window on incremental sync, chunked into safe block windows with automatic range-halving on RPC limit errors).
2. **Download encrypted note payloads:** Extract `encryptedNote` directly from each `NewCommitment` log—no separate archive server or Data Endorser.
3. **Attempt decryption locally:** Try recipient decryption with `encPrivKey` (X25519 ECDH) and sender outgoing decryption with `viewingKey`.
4. **Reconstruct & verify notes:** Enforce `Poseidon4(amount, assetId, ownerPubKey, blinding) === commitment` (reject malformed notes as unspendable), verify `senderSig` if present (`Ed25519`), and reconcile spent status against `NewNullifier` events (or `nullifierSpent` reads).
5. **Reconstruct Poseidon Merkle tree:** Append all `NewCommitment` leaves in `leafIndex` order into the local 20-level Poseidon tree (using identical `ZERO_VALUE` and 1-root-per-tx updates), assert `localRoot === await shieldedPool.getLastRoot()`, and generate Merkle authentication paths on demand when spending.
6. **Persist to Namespaced IndexedDB & Handle `accountsChanged`:** Store decrypted notes and spent tracking in **IndexedDB** namespaced by `ownerPubKey` (encrypted under `backupEncKey`), while storing the shared public Merkle tree leaves & `lastSyncedBlock` globally keyed by `(chainId, shieldedPoolAddress)`. On MetaMask `accountsChanged`, wipe in-memory derived keys immediately and switch to the active account's namespace.
7. **2-in-2-out Coin Selection & Note Consolidation (`web/lib/notes.ts`):** When spending `amount`: (a) pick the smallest single unspent note `>= amount`; (b) else pick 2 unspent notes summing `>= amount`; (c) if `amount` exceeds the sum of the 2 largest unspent notes (but `<=` total shielded balance), display `"Max single-tx sendable (top 2 notes): X tUSD8"` and offer a 1-click **"Merge Notes"** self-transfer (2 notes → 1 consolidated note).

### 7.2 Design & `web/AGENTS.md` Compliance
- **Identity:** **Zebracat** — *"Your private payment partner."*
- **Assets:** `web/public/logo.png` for navbar logo & favicon; inspect `web/public/inspirations/` and `C:\Users\kusha\.gemini\antigravity\scratch\supercut-design-system` before UI implementation.
- **Themes:** Light and Dark mode toggle in the navbar (dark background strictly `#000000` or `#212121` unless specified by the design system).
- **UI Discipline:** Open typography/spacing hierarchy (avoid boxing everything in cards), no decorative dots/sparkles/eyebrows/fake stats, plain-language errors, responsive desktop/mobile layout.
- **Landing Page vs. App Routing:** Keep **`/` as the Landing Page** (`hero-section`, updated `architecture-section` & `interactive-walkthrough`, replaced/removed `modes-section` focusing strictly on **Shield**, **Private Transfer**, and **Unshield**, `network-section`, `footer`) with a primary **"Launch App"** CTA to **`/app`**. Update copy/diagrams to reflect the v3 zero-server private-only architecture (`EIP-191` deterministic recovery, `tQDAY` direct gas, `0` protocol fee, `eth_getLogs` + IndexedDB, and Verified Sender notes).

### 7.3 Pages & User Flows
| Route | Purpose | Key Features |
| :--- | :--- | :--- |
| **`/` (Landing Page)** | Product overview & architecture | Interactive 2-layer architecture & Shield/Transfer/Unshield walkthrough with primary **"Launch App"** CTA to `/app`. |
| **`/app` (Wallet Dashboard)** | Shielded balance & onboarding | **Shielded `tUSD8`** balance (alongside wallet `tUSD8` available to shield & `tQDAY` gas balance), one-click **Add/Switch QDay Aevum (`44005`)**, Faucet quick-link, 1-click MetaMask EIP-191 Shielded Identity unlock/recovery, live `eth_getLogs` sync progress indicator, recent shielded activity. |
| **`/send` (Shield, Send & Unshield)** | Private payment flows | **Shield** (Wallet → Pool, checking `tUSD8.allowance()` and prompting `tUSD8.approve()` when needed), **Private Transfer** (Pool → Pool to `zc1...` with optional Verified Sender signature), **Merge Notes** (1-click 2-to-1 note consolidation when needed), and **Unshield** (Pool → Wallet). Shows `0` Zebracat fee, runs mandatory sender pre-submission note verification, generates Groth16 proof in Web Worker `zk.worker.ts`, submits via MetaMask (`tQDAY` gas), and links to Aevum Explorer. |
| **`/receive` (Receive & Links)** | Shielded QR & Payment Links | Displays **Shielded `zc1...` QR** + Identity Fingerprint; generates stateless shareable private payment links (`/pay?shielded=zc1...&amount=...&memo=...`). |
| **`/pay` (Private Payment Checkout)** | Stateless Link Settlement | Parses URL params (`shielded`, `amount`, `memo`) and settles directly via Private Transfer inside `ShieldedPool.sol`. |
| **`/activity` (Shielded History)** | Private Ledger | Locally decrypted Shielded incoming/outgoing notes plus Shield/Unshield activity showing **Verified Sender (`zc1...`)** badges, memos, and spendable/spent status (malformed notes are rejected). |
| **`/verify` (Recovery, Viewing Bundle & Receipts)** | Identity Recovery & Selective Disclosure | 1) **Zero-Server MetaMask Recovery:** Wipe local IndexedDB cache and regenerate the identical `zc1...` identity + full shielded history via EIP-191 signature + `eth_getLogs` rescan. 2) **Encrypted JSON Backup Fallback:** Export/import encrypted JSON backup for non-deterministic wallets. 3) **Read-Only Viewing Bundle Export (`{ ownerPubKey, encPrivKey, viewingKey }`):** Decrypt incoming & outgoing notes with zero spend power. 4) **Verifiable Payment Receipts:** Export a receipt and independently verify `NewCommitment` existence on `ShieldedPool.sol` via `eth_getLogs` (`commitment` filter) + `Poseidon4(note) == commitment` + `Ed25519` `senderSig`. |

---

## 8. Target Repository Layout

```text
e:\Codes\Zebracat\
├── circuits/
│   ├── package.json
│   ├── transact.circom              # Zero-fee 2-in-2-out Join-Split (DEPTH=20, 9 public signals)
│   ├── scripts/
│   │   ├── build_circuits.ts        # Cross-platform compile + pot15 setup + export Groth16Verifier.sol
│   │   ├── poseidon_vectors.ts      # Cross-language Poseidon test-vector generator
│   │   └── test_circuits.ts         # Witness, disabled-slot, assetId, zero-fee & Groth16 proof tests
│   └── build/                       # wasm, r1cs, zkey, verification_key.json
├── contracts/
│   ├── package.json
│   ├── hardhat.config.ts            # QDay Aevum Testnet (44005, https://rpc-test.qday.info)
│   ├── src/
│   │   ├── Groth16Verifier.sol      # Generated BN254 verifier (9 public signals)
│   │   └── ShieldedPool.sol         # PoseidonT3 tree (512 roots), nullifierSpent, event ciphertexts
│   ├── test/
│   │   ├── PoseidonParity.test.ts   # Asserts Solidity PoseidonT3 == circomlibjs & poseidon-lite
│   │   └── ShieldedPool.test.ts     # Shield/Transfer/Unshield, isKnownRoot(0), encryptedNotesHash, gas
│   └── scripts/
│       ├── deploy.ts                # Deploy Groth16Verifier + ShieldedPool on Aevum Testnet
│       └── smoke_testnet.ts         # Live Shield -> Transfer -> Unshield on Chain 44005
├── web/
│   ├── app/                         # Next.js 16 App Router (/, /app, /send, /receive, /pay, /activity, /verify)
│   │   └── api/rpc/route.ts         # Optional stateless RPC pass-through (only if QDay RPC lacks CORS)
│   ├── components/                  # ThemeToggle, WalletButton, SyncStatus, QR, Nav, updated landing sections
│   ├── lib/
│   │   ├── wagmi.ts                 # QDay Aevum (44005) + tUSD8 & ShieldedPool ABIs/addresses
│   │   ├── keys.ts                  # EIP-191 recovery, HKDF-SHA256 subkeys, @scure/base zc1... encoding
│   │   ├── crypto.ts                # X25519 padded note encryption, Viewing Bundle, Ed25519 senderSig
│   │   ├── merkle.ts                # Local 20-level Poseidon Merkle tree (poseidon-lite, ZERO_VALUE)
│   │   ├── sync.ts                  # Chunked eth_getLogs scanner, trial decryption & root parity check
│   │   ├── notes.ts                 # 2-in-2-out coin selection & Merge Notes builder
│   │   ├── zk.ts                    # Main-thread wrapper + sender pre-submission & Poseidon4 verification
│   │   ├── zk.worker.ts             # Web Worker running snarkjs.groth16.fullProve off main thread
│   │   └── vault.ts                 # Owner-namespaced AES-256-GCM IndexedDB + JSON backup/restore
│   └── public/
│       ├── logo.png
│       ├── inspirations/
│       └── zk/                      # transact.wasm & transact_final.zkey
├── .env.example                     # Safe template (never commit .env or private keys)
├── plan.md                          # This v3 zero-infrastructure master plan
└── README.md                        # Turnkey documentation & submission guide
```

---

## 9. Realistic 3-Milestone 9-Day Roadmap (Dec 2 – Dec 11, 2026)

### Milestone 1 — ZK Circuit & 2-Contract Protocol on QDay Aevum (Days 1–3 · Dec 2–4)
*Focus: Lock cryptography, prove circuit/Solidity parity, and settle real zero-fee `tUSD8` on Aevum Testnet.*
- **Day 1 (Dec 2):** Fund deployer/test wallets on Chain `44005` (`tQDAY` + `tUSD8` via faucet). Probe `https://rpc-test.qday.info` for browser **CORS** and max `eth_getLogs` block range. Initialize `circuits/` and `contracts/` workspaces. **Generate and lock cross-language Poseidon test vectors** (`circomlib` ↔ `circomlibjs` ↔ `poseidon-lite` ↔ `poseidon-solidity` `PoseidonT3`) and lock `ZERO_VALUE`.
- **Day 2 (Dec 3):** Implement zero-fee `transact.circom` (`DEPTH = 20`, 9 public signals incl. `assetId` & `extDataHash`, `extDataHashSquare` constraint, collision-free dummy input slots). Run **`pot15`** Groth16 setup via `build_circuits.ts`, export `Groth16Verifier.sol` and `web/public/zk/` artifacts, and pass `test_circuits.ts` (Shield, Transfer, Unshield, value-conservation mismatch fail, `assetId` mismatch fail, 64-bit overflow fail, `extDataHash` tamper fail, repeated dummy-input nullifier uniqueness).
- **Day 3 (Dec 4):** Implement `ShieldedPool.sol` (`PoseidonT3` only, `ZERO_VALUE`, `isKnownRoot(0) == false`, `nullifierSpent`, `Pausable` keeping `publicOutflow > 0` open, 512-root ring buffer, `encryptedNotesHash` check, `NewCommitment` ciphertext emission). Pass full Hardhat test suite and deploy `Groth16Verifier.sol` + `ShieldedPool.sol` to **QDay Aevum Testnet (`44005`)**, running `smoke_testnet.ts` (live `tUSD8.approve()` + Shield → Private Transfer → Unshield with real `tUSD8`).

### Milestone 2 — Browser Crypto, `eth_getLogs` Sync & IndexedDB Engine (Days 4–6 · Dec 5–7)
*Focus: Ship the complete zero-server client library and prove deterministic recovery + sender verification end-to-end against live Chain `44005`.*
- **Day 4 (Dec 5):** Implement `web/lib/keys.ts` (EIP-191 fixed recovery signature → `HKDF-SHA256` subkeys + `@scure/base` Extended Bech32m `zc1...` with `limit = 256` + Identity Fingerprint) and `web/lib/crypto.ts` (X25519 + AES-256-GCM 384-byte padded note encryption, dual-wrap for Viewing Bundle, Ed25519 `senderSig` sign/verify bound to `C`, `chainId`, and `shieldedPoolAddress`).
- **Day 5 (Dec 6):** Implement `web/lib/merkle.ts` (`poseidon-lite` + `ZERO_VALUE`), `web/lib/sync.ts` (chunked `eth_getLogs` with reorg rewind & range-halving, trial decryption, `Poseidon4` verification, local root parity check), `web/lib/notes.ts` (2-in-2-out coin selection & Merge Notes), `web/lib/zk.worker.ts` + `zk.ts` (off-thread `snarkjs` + sender pre-submission check), and `web/lib/vault.ts` (`ownerPubKey`-namespaced encrypted IndexedDB + `accountsChanged` clearing + JSON backup).
- **Day 6 (Dec 7):** Run live E2E verification against `ShieldedPool.sol` on Chain `44005`: Alice Shields `tUSD8` → sends Private Transfer with `senderSig` to Bob → Bob syncs via `eth_getLogs`, validates `Poseidon4(note) === onChainCommitment`, verifies Alice's `zc1...` signature, wipes IndexedDB, recovers identically via MetaMask EIP-191 + rescan, and Unshields.

### Milestone 3 — Private Wallet UI, Verification Tools, Docs & Demo (Days 7–9 · Dec 8–10; Submit Early Before Dec 11 08:00 UTC)
*Focus: Ship a clean, dependable private-only wallet UI, interactive recovery/receipt verification, turnkey docs, and demo video.*
- **Day 7 (Dec 8):** Keep `/` as Landing Page and update landing components (`architecture-section.tsx`, `interactive-walkthrough.tsx`, and replace/remove `modes-section.tsx` for private-only Shield/Transfer/Unshield) to v3 with **"Launch App"** CTA to `/app`; build Wallet Dashboard (`/app`), Shielded QR Receive (`/receive`), and stateless `/pay?shielded=...` checkout links (`web/AGENTS.md` + `supercut-design-system`).
- **Day 8 (Dec 9):** Wire Private Flows (`/send` Shield with `tUSD8.approve()`, Private Transfer, Merge Notes, Unshield with 0% fee & sender pre-submission check), Shielded Activity ledger (`/activity` with **Verified Sender** badges), and `/verify` (MetaMask EIP-191 wipe & recovery demo, JSON backup, Read-Only Viewing Bundle export, `eth_getLogs` Payment Receipt verifier). Run full manual QA on Chain `44005`.
- **Day 9 (Dec 10 – morning Dec 11):** Write turnkey `README.md` (2-layer architecture diagrams, deployed Aevum addresses, setup instructions, security model & honest limitations), record 3–5 min public demo video (no login required), audit git history for any `.env`/keys, and **submit early on DoraHacks well before Dec 11, 08:00 UTC**.

### Phase-by-Phase Implementation Breakdown (Phases 0–8)

#### Overview Map

| Phase | Name | Milestone | Target Day | Primary Workspace |
| :--- | :--- | :--- | :--- | :--- |
| **Phase 0** | Testnet Probes, Funding & Poseidon Parity Lock | Milestone 1 | Day 1 (Dec 2) | `circuits/`, `contracts/`, `.env.example` |
| **Phase 1** | Zero-Fee Join-Split Circuit & Groth16 Artifacts | Milestone 1 | Day 2 (Dec 3) | `circuits/`, `web/public/zk/` |
| **Phase 2** | `ShieldedPool.sol`, Tests & Live Aevum Deploy | Milestone 1 | Day 3 (Dec 4) | `contracts/` |
| **Phase 3** | Client Keys, `zc1...` Addressing & Note Crypto | Milestone 2 | Day 4 (Dec 5) | `web/lib/keys.ts`, `web/lib/crypto.ts` |
| **Phase 4** | Merkle Tree, `eth_getLogs` Sync, Prover & Vault | Milestone 2 | Day 5 (Dec 6) | `web/lib/` |
| **Phase 5** | Headless Live E2E Checkpoint on Chain `44005` | Milestone 2 | Day 6 (Dec 7) | `web/lib/` ↔ live Aevum |
| **Phase 6** | Landing v3 Update, `/app`, `/receive` & `/pay` | Milestone 3 | Day 7 (Dec 8) | `web/app/`, `web/components/` |
| **Phase 7** | `/send`, `/activity`, `/verify` & Full Browser QA | Milestone 3 | Day 8 (Dec 9) | `web/app/`, `web/components/` |
| **Phase 8** | Docs, Security Audit, Demo Video & Submission | Milestone 3 | Day 9 (Dec 10–11) | `README.md`, DoraHacks |

#### Phase 0 — Testnet Probes, Funding & Poseidon Parity Lock
**Goal:** Eliminate RPC, toolchain, and cross-language hash-mismatch risks before writing any circuit or contract logic.

- **Tasks:**
  1. Fund deployer + two test accounts (Alice & Bob) on QDay Aevum (`44005`) with `tQDAY` and `tUSD8` (`0x456569838f1d43009A91ebA4263147Afd7233483`) via the faucet.
  2. Probe `https://rpc-test.qday.info` for browser **CORS** headers and maximum `eth_getLogs` block range (decides whether stateless `web/app/api/rpc/route.ts` is needed in Phase 4).
  3. Initialize `circuits/` (`package.json`, `snarkjs`, `circomlib`, `circomlibjs`, `poseidon-lite`) and `contracts/` (`package.json`, `hardhat.config.ts` for Chain `44005`, `@nomicfoundation/hardhat-toolbox-viem`, `@openzeppelin/contracts`, `poseidon-solidity`), plus root `.env.example`.
  4. Write `circuits/scripts/poseidon_vectors.ts` and `contracts/test/PoseidonParity.test.ts` locking identical field outputs across **Circom (`circomlib`) ↔ `circomlibjs` ↔ `poseidon-lite` ↔ Solidity `PoseidonT3`** for `Poseidon1`, `Poseidon2`, `Poseidon3`, `Poseidon4`, and `ZERO_VALUE = keccak256("zebracat") % SNARK_SCALAR_FIELD`.
- **Exit Gate:** Wallets funded, RPC CORS & `eth_getLogs` block window documented, and `PoseidonParity.test.ts` passes with 100% equality across all 4 stacks.

#### Phase 1 — Zero-Fee Join-Split Circuit & Groth16 Artifacts
**Goal:** Build, test, and compile the unified 2-in-2-out circuit and export the Solidity verifier + browser proving keys.

- **Tasks:**
  1. Implement `circuits/transact.circom` (`DEPTH = 20`, 9 locked public signals: `root`, `publicInflow`, `publicOutflow`, `assetId`, `extDataHash`, `inputNullifiers[2]`, `outputCommitments[2]`):
     - `Num2Bits(64)` range checks on inflows, outflows, and note amounts; `publicInflow * publicOutflow === 0`.
     - Zero-fee conservation: `inAmount[0] + inAmount[1] + publicInflow === outAmount[0] + outAmount[1] + publicOutflow`.
     - Disabled input slot semantics (`IsZero` + `ForceEqualIfEnabled` on Merkle root) with collision-free dummy nullifiers (`Poseidon3(inCommitment, inPathIndices, inSpendingKey)`).
     - `Poseidon1` owner pubkey, `Poseidon4` input/output commitments, `MerkleTreeChecker(20)`, and `extDataHashSquare <== extDataHash * extDataHash`.
  2. Write cross-platform `circuits/scripts/build_circuits.ts` (Windows-friendly): compile circuit, verify constraint count (~14k–16k, fitting `pot15_final.ptau`), run Phase 2 Groth16 setup + testnet beacon, export `contracts/src/Groth16Verifier.sol`, and copy `transact.wasm` + `transact_final.zkey` to `web/public/zk/`.
  3. Write `circuits/scripts/test_circuits.ts` covering Shield, Private Transfer, Unshield, conservation mismatch fail, `assetId` mismatch fail, simultaneous inflow+outflow fail, 64-bit overflow fail, `extDataHash` tamper fail, and repeated dummy-input nullifier uniqueness.
- **Exit Gate:** `circuits/` `npm test` passes every positive & negative test; `Groth16Verifier.sol` and `web/public/zk/{transact.wasm, transact_final.zkey}` are generated.

#### Phase 2 — `ShieldedPool.sol`, Hardhat Suite & Live Aevum Deployment
**Goal:** Implement the 2-contract on-chain protocol, prove every invariant in Hardhat, and execute a live `tUSD8` smoke test on QDay Aevum (`44005`).

- **Tasks:**
  1. Implement `contracts/src/ShieldedPool.sol` (`ReentrancyGuard`, `Pausable`, `Ownable`, `SafeERC20`, `PoseidonT3` only so bytecode stays under EIP-170's 24 KB limit):
     - 20-level incremental Poseidon Merkle tree (`ZERO_VALUE`, `zeros[20]`, `filledSubtrees[20]`, constructor seeding empty root at `roots[0]`, 512-root ring buffer pushing 1 root per `transact()`, `isKnownRoot(0) == false`).
     - `mapping(bytes32 => bool) public nullifierSpent`, field & `uint64` bounds, `extData.submitter == msg.sender`, `deadline`, `encryptedNotesHash` verification, `expectedExtDataHash`, and 9-signal `Groth16Verifier` check.
     - `Pausable` blocking Shield/Transfer (`publicOutflow == 0`) while keeping **Unshield (`publicOutflow > 0`) permanently unblocked**.
     - Zero-fee `tUSD8` settlement and `NewCommitment` (with `bytes encryptedNote`), `NewNullifier`, and `Transact` events.
  2. Write `contracts/test/ShieldedPool.test.ts`: empty-tree root parity, Shield/Transfer/Unshield with real Groth16 proofs, `isKnownRoot(0) == false`, `encryptedNotesHash` & `extData` malleability reverts, double-spend revert, repeated dummy-input txs, 512-root wrap-around & stale-root revert, `Pausable` behavior, and gas report.
  3. Write `contracts/scripts/deploy.ts` and deploy `Groth16Verifier.sol` + `ShieldedPool.sol` to Chain `44005`; record deployed addresses and `SHIELDED_POOL_DEPLOY_BLOCK`.
  4. Write and run `contracts/scripts/smoke_testnet.ts` executing live `tUSD8.approve()` → Shield → Private Transfer → Unshield on Aevum Testnet.
- **Exit Gate:** `npx hardhat test` passes 100%, contract size < 24 KB, and `smoke_testnet.ts` settles real `tUSD8` with confirmed Explorer tx hashes on `explorer-test.qday.info`.

#### Phase 3 — Client Cryptography, Deterministic Keys & Shielded Identity
**Goal:** Build the browser key-derivation, `zc1...` address encoding, padded note encryption, sender authentication, Viewing Bundle, and receipt modules.

- **Tasks:**
  1. Install crypto/client packages in `web/package.json`: `snarkjs`, `poseidon-lite`, `@scure/base`, `qrcode.react`, `idb`, `@noble/curves`, `@noble/hashes` (plus a unit test runner like `vitest`).
  2. Implement `web/lib/keys.ts`:
     - Fixed EIP-191 recovery message → `HKDF-SHA256` subkey tree (`spendingKey` via 64B mod `SNARK_SCALAR_FIELD` + `ownerPubKey = Poseidon1(spendingKey)`, `viewingKey`, clamped X25519 `encPrivKey/PubKey`, Ed25519 `authPrivKey/PubKey`, `backupEncKey`).
     - Extended Bech32m `zc1...` encode/decode (`@scure/base`, `limit = 256`, 97-byte payload) + `identityCommitment = Poseidon3(...)` fingerprint.
  3. Implement `web/lib/crypto.ts`:
     - Dual-wrapped `X25519 ECDH + HKDF-SHA256 + AES-256-GCM` note encryption (recipient wrap + sender `viewingKey` outgoing wrap) with **uniform 384-byte padding** for both real and 0-amount dummy outputs.
     - Ed25519 `senderSig` sign/verify bound to `(chainId, shieldedPoolAddress, C, amount, assetId, recipientOwnerPubKey, SHA256(memo))`.
     - Read-only Viewing Bundle (`{ ownerPubKey, encPrivKey, viewingKey }`) and Verifiable Payment Receipt serialization/verification helpers.
- **Exit Gate:** Unit tests pass for deterministic EIP-191 key regeneration, `zc1...` round-trip, uniform 384-byte real & dummy ciphertexts, valid vs. tampered `senderSig`, and Viewing Bundle read-only decryption.

#### Phase 4 — Local Merkle Tree, `eth_getLogs` Sync, Prover Worker & Encrypted Vault
**Goal:** Complete the zero-indexer browser engine so the app can sync events, select notes, prove off-thread, and persist encrypted state locally.

- **Tasks:**
  1. Update `web/lib/wagmi.ts` with deployed `SHIELDED_POOL_ADDRESS`, `SHIELDED_POOL_DEPLOY_BLOCK`, and ABIs (`ShieldedPool` + `ERC20`). Add stateless `web/app/api/rpc/route.ts` **only if** Phase 0 CORS probe requires it.
  2. Implement `web/lib/merkle.ts`: 20-level Poseidon tree (`poseidon-lite`, shared `ZERO_VALUE`, 1-root-per-tx updates, authentication path generation).
  3. Implement `web/lib/sync.ts`: chunked `eth_getLogs` scanner with 10-block reorg rewind & automatic range-halving, trial decryption (recipient `encPrivKey` + sender `viewingKey`), strict `Poseidon4(note) === onChainCommitment` validation (rejecting malformed notes), `senderSig` verification, nullifier reconciliation, and `localRoot === getLastRoot()` check.
  4. Implement `web/lib/notes.ts`: 2-in-2-out coin selection (single note → 2 notes → 1-click **Merge Notes** 2-to-1 self-transfer builder).
  5. Implement `web/lib/zk.worker.ts` & `web/lib/zk.ts`: off-thread `snarkjs.groth16.fullProve`, fresh CSPRNG dummy credentials for disabled inputs, and **mandatory sender pre-submission self-verification** (recipient decrypt + sender outgoing decrypt + `Poseidon4` match + `senderSig` + 384B length + `encryptedNotesHash`).
  6. Implement `web/lib/vault.ts`: `ownerPubKey`-namespaced AES-256-GCM IndexedDB store (with shared public Merkle leaves keyed by `(chainId, poolAddress)`), instant key wipe & namespace switch on MetaMask `accountsChanged`, plus encrypted JSON backup export/import.
- **Exit Gate:** Unit tests pass for coin selection / Merge Notes, malformed-note rejection, `ownerPubKey` IndexedDB isolation, and Web Worker bundling succeeds cleanly under `npm run build` (Next.js 16 Turbopack).

#### Phase 5 — Headless Live E2E Checkpoint on QDay Aevum
**Goal:** Validate the complete client engine against live `ShieldedPool.sol` on Chain `44005` *before* building the UI on top.

- **Tasks:**
  1. Execute a full 2-party flow (Alice & Bob) using the Phase 3–4 client modules against live Aevum Testnet:
     - Alice derives `zc1...` via EIP-191 → approves & Shields `tUSD8` (`0` protocol fee).
     - Alice sends a Private Transfer to Bob's `zc1...` with Ed25519 `senderSig` (passing sender pre-submission verification).
     - Bob syncs via `eth_getLogs` → asserts `Poseidon4(note) === onChainCommitment` → validates Alice's `senderSig` → asserts `localRoot === getLastRoot()`.
     - Wipe Bob's IndexedDB → re-derive identical `zc1...` via EIP-191 → rescan from `eth_getLogs` → confirm balance & history match 100%.
     - Bob Unshields `tUSD8` to a fresh `0x...` address.
  2. Resolve any live RPC chunking, gas-estimation, or serialization edge cases immediately.
- **Exit Gate:** All 5 live flows complete without errors on Chain `44005`.

#### Phase 6 — Landing Page v3 Update & Core App Surfaces (`/`, `/app`, `/receive`, `/pay`)
**Goal:** Align the existing landing page with v3 and ship wallet onboarding, dashboard, shielded QR receive, and stateless payment link checkout.

- **Tasks:**
  1. Review `web/AGENTS.md`, `web/public/inspirations/`, and `supercut-design-system` before UI work.
  2. Update existing landing page components in `web/components/` (`hero-section.tsx`, `architecture-section.tsx`, `interactive-walkthrough.tsx`, `network-section.tsx`, `footer.tsx`; replace/remove `modes-section.tsx` to focus strictly on **Shield**, **Private Transfer**, and **Unshield** with zero backend servers & `0` fee) and wire primary **"Launch App"** CTA → `/app`.
  3. Update `web/components/navbar.tsx` with app navigation (`/app`, `/send`, `/receive`, `/activity`, `/verify`), Light/Dark toggle, wallet state, and one-click QDay Aevum (`44005`) network switch.
  4. Build `/app` (Wallet Dashboard): Shielded `tUSD8` balance alongside wallet `tUSD8` & `tQDAY`, Faucet quick-link, 1-click MetaMask EIP-191 Shielded Identity unlock/recovery, live `eth_getLogs` sync progress indicator, and recent activity.
  5. Build `/receive`: Shielded `zc1...` QR (`qrcode.react`), copyable address, Identity Fingerprint, and stateless `/pay?shielded=zc1...&amount=...&memo=...` link generator.
  6. Build `/pay`: Parses `shielded`, `amount`, and `memo` params, validates `zc1...`, and routes directly into Private Transfer settlement.
- **Exit Gate:** Responsive Light & Dark UI works across `/`, `/app`, `/receive`, and `/pay`; `npm run lint` and `npm run build` pass with zero errors.

#### Phase 7 — Private Payment Flows, Activity Ledger & Verification Suite (`/send`, `/activity`, `/verify`)
**Goal:** Complete all transactional, history, recovery, audit, and receipt-verification UIs and run full manual QA on live Aevum Testnet.

- **Tasks:**
  1. Build `/send`:
     - **Shield** (Wallet → Pool, checking `tUSD8.allowance()` and prompting `tUSD8.approve()` when needed).
     - **Private Transfer** (Pool → Pool to `zc1...`, optional memo & Verified Sender signature, top-2-note limit indicator + 1-click **Merge Notes** consolidation when needed).
     - **Unshield** (Pool → any `0x...` address).
     - Displays `0` Zebracat fee, Web Worker proof progress, mandatory sender pre-submission check, MetaMask submission, and Aevum Explorer link.
  2. Build `/activity`: Locally decrypted Shielded incoming/outgoing notes plus Shield/Unshield activity with **Verified Sender (`zc1...`)** / **Anonymous** / **Tampered Attribution** badges, memos, spendable/spent state, and 1-click Payment Receipt export.
  3. Build `/verify`:
     - **Zero-Server MetaMask Recovery** (wipe IndexedDB → EIP-191 sign → `eth_getLogs` rescan).
     - **Encrypted JSON Backup** export/import fallback.
     - **Read-Only Viewing Bundle** export & read-only decrypt view (`{ ownerPubKey, encPrivKey, viewingKey }`).
     - **Payment Receipt Verifier** (queries `NewCommitment` via `eth_getLogs` filtered by indexed `commitment` + verifies `Poseidon4` + `Ed25519` `senderSig`).
  4. Run full 2-account MetaMask QA on Chain `44005` (including `accountsChanged` namespace switching and mobile viewport checks).
- **Exit Gate:** Every automated & manual item in `plan.md` Section 10.1 passes in the browser on Chain `44005`; `npm run lint` and `npm run build` pass cleanly.

#### Phase 8 — Documentation, Security Audit, Demo Video & DoraHacks Submission
**Goal:** Finalize public documentation, audit git history, record the demo, and submit early before **Dec 11, 2026 — 08:00 UTC (13:30 IST)**.

- **Tasks:**
  1. Write turnkey `README.md`: 2-layer architecture diagrams, deployed Aevum addresses (`Groth16Verifier`, `ShieldedPool`, `tUSD8`), setup & test instructions, circuit/key specs, honest limitations (Section 11.1), mainnet roadmap (Section 11.2), and open-source attributions (`NOTICE` / licenses).
  2. Audit working tree and git commit history for any `.env`, private keys, or secrets; confirm public GitHub repo opens cleanly in a logged-out browser.
  3. Record the 3–5 minute public demo video following the 4-minute script in Section 10.2 (no login required to watch).
  4. Complete all items in the Section 12 Pre-Submission Checklist and submit early on DoraHacks.
- **Exit Gate:** Public repo, live Aevum deployment, public demo video, and DoraHacks submission verified ahead of deadline.

---

## 10. Testing, Verification & 4-Minute Demo Day Script

### 10.1 Automated Verification Checklist
- **Circuits (`circuits/`):** `npm test` — Shield, Private Transfer, Unshield, value-conservation mismatch failure, `assetId` mismatch failure, `publicInflow * publicOutflow != 0` failure, 64-bit overflow failure, `extDataHash` tampering failure, and repeated dummy-input nullifier uniqueness (fresh `inSpendingKey[i]`, `inBlinding[i]`, `inPathIndices[i]`).
- **Contracts (`contracts/`):** `npx hardhat test` — Poseidon parity (`PoseidonT3` == `circomlibjs` == `poseidon-lite`), constructor empty-tree root parity, `isKnownRoot(0) == false`, `encryptedNotesHash` tampering revert, proof-reuse / malleability revert (mutating `extData.recipient`, `submitter`, `deadline`, or `encryptedNotesHash` without re-proving), zero-fee balance conservation (`tUSD8` pool delta matches `publicInflow - publicOutflow`), repeated dummy-input transactions with zero collisions, 1-root-per-tx 512-root ring buffer wrap-around & stale-root revert, `Pausable` blocking Shield/Transfer while allowing Unshield (`publicOutflow > 0`), `nullifierSpent` double-spend revert, and gas report on `transact()` (including event ciphertext calldata/log cost).
- **Frontend (`web/`):** `npm run lint` and `npm run build` pass with zero errors; automated unit/E2E checks for deterministic EIP-191 key regeneration, `ownerPubKey` IndexedDB isolation on `accountsChanged`, uniform 384-byte encrypted note padding, sender pre-submission note decryption & `Poseidon4` verification, Ed25519 `senderSig` valid vs. tampered rejection, malformed-note rejection on recipient sync, 2-in-2-out coin selection & **Merge Notes**, Viewing Bundle decryption, IndexedDB wipe → EIP-191 recovery rescan, and Payment Receipt `eth_getLogs` verification.

### 10.2 4-Minute Demo Day Script (Top 5 Finalist Live Call)
1. **0:00–0:40 — Problem & Zero-Server Architecture:** Show Landing Page (`/`), explain why transparent stablecoins leak payroll, vendor, and treasury data—and how Zebracat adapts Nimbus Privacy natively onto QDay Aevum with **zero backend servers** (no Relayer, no Indexer, no Guardians), `0` protocol fee, and decoupled `zc1...` identities. Click **Launch App** → `/app`.
2. **0:40–1:30 — Connect MetaMask (`44005`), 1-Click EIP-191 Unlock & Shield `tUSD8`:** Connect MetaMask on Aevum Testnet, sign the fixed EIP-191 message to derive Alice's `zc1...` identity locally, approve `tUSD8.approve()`, and Shield `tUSD8` into `ShieldedPool.sol` (`0` protocol fee, direct `tQDAY` gas).
3. **1:30–2:25 — Stateless Shielded Link & Private Transfer:** Generate Bob's `zc1...` QR / stateless `/pay?shielded=zc1...` link on `/receive`, open `/pay`, and send a Private Transfer with Verified Sender attribution enabled (`0` Zebracat fee). Open the tx on `explorer-test.qday.info` showing **no readable recipient, shielded amount, or sender `zc1...` on-chain—only commitments, nullifiers, and uniform encrypted event bytes**.
4. **2:25–3:25 — Bob's `eth_getLogs` Sync, Sender Verification, Receipt & Instant Recovery (`/activity` & `/verify`):**
   - Switch MetaMask to Bob (`accountsChanged` switches IndexedDB namespace cleanly): `eth_getLogs` scans the event, verifies `Poseidon4(note) === onChainCommitment`, validates `senderSig`, and displays **Verified Sender: Alice (`zc1...`)**.
   - Export a **Payment Receipt** and verify it on `/verify` against `ShieldedPool.sol` via `eth_getLogs`.
   - Wipe Bob's local IndexedDB store, click **Recover with MetaMask**, sign the same EIP-191 message, and watch the exact `zc1...` identity and full shielded balance restore purely from on-chain events.
5. **3:25–4:00 — Unshield & Mainnet Roadmap:** Unshield Bob's `tUSD8` to a fresh `0x...` wallet and summarize QDay Mainnet upgrades (ERC-4337 `tUSD8` Paymasters for gasless UX without centralized relayers, ML-KEM-768 / `qday-pqc-sdk` post-quantum note encryption, and in-circuit verifiable encryption).

---

## 11. Security, Honest Limitations & Mainnet Roadmap

### 11.1 Documented Scope & Honest Limitations
1. **Direct MetaMask Gas-Payer Visibility (`msg.sender`):** Eliminating the Relayer means the user's MetaMask address pays `tQDAY` gas directly on `ShieldedPool.transact(...)`. While shielded amounts, UTXO graph links, recipient `zc1...`, memo, and sender `zc1...` remain completely hidden, the transaction's gas-paying EOA is visible on-chain (using a separate fresh `tQDAY` gas account mitigates linkage on testnet; ERC-4337 Paymasters solve this on mainnet).
2. **Client-Side `eth_getLogs` Scanning Scalability:** Scanning all `ShieldedPool` events directly in the browser works cleanly for testnet volumes and incremental IndexedDB caching, but large-scale pools can hit RPC rate limits or initial sync latency.
3. **EIP-191 Deterministic Signature Caveat:** Deterministic key recovery assumes an RFC 6979-compatible EOA signer (such as MetaMask). Smart-contract wallets or non-deterministic signers should use the **encrypted JSON backup** export/import on `/verify`.
4. **Off-Chain Note Encryption Trust Boundary:** `ShieldedPool.sol` binds `encryptedNotesHash` to the Groth16 proof so event ciphertexts cannot be swapped by third parties, but does not verify inside the SNARK that the plaintext matches the commitment. Sender pre-submission self-verification prevents honest sender bugs, and recipients strictly enforce `Poseidon4(decryptedNote) === onChainCommitment` before treating any note as spendable.
5. **Spent-Status Privacy in Read-Only Viewing Bundles & Emergency Pause Scope:** Exporting a **Viewing Bundle** (`{ ownerPubKey, encPrivKey, viewingKey }`) reveals incoming and outgoing note contents without revealing `spendingKey` (so an auditor cannot spend funds, nor compute nullifiers unless nullifiers are shared separately). `ShieldedPool.sol` `Ownable`/`Pausable` is restricted strictly to pausing new Shields/Transfers—Unshields (`publicOutflow > 0`) remain permanently open.
6. **Single-Contributor Testnet Setup:** Uses a single-contributor `pot15` setup documented strictly for Aevum Testnet.

### 11.2 Mainnet Roadmap (QDay Q1 2027)
- **QDay Native ERC-4337 `tUSD8` Paymaster:** Enable gasless private transfers paid in `tUSD8` via Account Abstraction—removing `msg.sender` gas-payer leakage without introducing a centralized Relayer.
- **Post-Quantum Note Encryption (`ML-KEM-768` / `qday-pqc-sdk`):** Upgrade X25519 note wrapping to **ML-KEM-768** (matching Nimbus Privacy's post-quantum note encryption) alongside QDay's `qday-pqc-sdk` ahead of Q1 2027 mainnet launch.
- **In-Circuit Verifiable Encryption:** Upgrade `transact.circom` to perform BabyJubJub ECDH + Poseidon duplex AEAD inside the SNARK so the proof mathematically guarantees recipient note recoverability.
- **Optional Privacy Pools ZK Compliance:** Add opt-in association-set membership/non-membership proofs for institutional/regulated flows without centralized Screener or Guardian servers.
- **Multi-Party Trusted Setup & Optional Snapshot Sync:** Run a multi-party Groth16 ceremony and optionally offer verifiable static Merkle snapshots (verified against `getLastRoot()`) for instant mobile onboarding.

---

## 12. Pre-Submission Checklist (Starter Guide V2)
- [ ] Submitted on `https://dorahacks.io/hackathon/qday/detail` **well before Dec 11, 2026 — 08:00 UTC (13:30 IST)**
- [ ] GitHub repository is **public** and opens cleanly in a logged-out browser
- [ ] Zero private keys, `.env` files, or API keys in repository or git commit history
- [ ] `README.md` lets a stranger install, configure, and run the project cleanly
- [ ] Smart contracts and app are deployed on **official QDay Aevum Testnet (`44005`)** using official `tUSD8` (`0x456569838f1d43009A91ebA4263147Afd7233483`)
- [ ] Demo video link is public and works without login
- [ ] All team members are listed and registered on DoraHacks
- [ ] Reused open-source dependencies and templates are properly credited in `README.md` / `NOTICE` under permissive licenses (MIT / Apache 2.0)
