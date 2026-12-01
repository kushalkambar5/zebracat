# Zebracat — Full Project & Hackathon Execution Plan

**Tagline:** *Your private payment partner.*  
**Event:** Aevum Builder Challenge #1 — Stablecoin Payments Hackathon on QDay ([qday.io/builder-challenge](https://qday.io/builder-challenge) · [DoraHacks](https://dorahacks.io/hackathon/qday/detail))  
**Target Network:** QDay Aevum Testnet (Chain ID `44005`)  
**Repository Root:** `e:\Codes\Zebracat`

---

## 1. Project Overview & Hackathon Alignment

### 1.1 Vision & Core Concept
**Zebracat** is a dual-mode `tUSD8` stablecoin payment application built on **QDay Aevum Testnet**. It unifies everyday consumer/merchant payments with compliant, zero-knowledge shielded payments adapted from the **Nimbus Privacy** (`nimbusprivacy.xyz`) architecture natively onto EVM:

1. **Normal `tUSD8` Payments:**
   - Connect MetaMask or any EIP-3085 EVM wallet (with one-click Add/Switch QDay Aevum Testnet).
   - View live `tUSD8` and `tQDAY` balances.
   - Send `tUSD8` directly to wallet addresses or registered `@handles` (with Confirmation of Payee).
   - Receive payments via QR code.
   - Generate payment requests and shareable payment links (`/pay?to=...&amount=...&mode=normal|private&memo=...`).
   - View unified transaction history with Aevum Explorer links.
2. **Compliant Private `tUSD8` Payments (Nimbus Privacy Architecture on EVM):**
   - **Shield (Deposit):** Move public `tUSD8` into the on-chain `ShieldedPool` as an encrypted UTXO note commitment.
   - **Private Transfer:** Send `tUSD8` privately inside the pool using client-side **Groth16** ZK proofs, gasless **Relayer** submission, and **6-of-6 parallel off-chain attestation** (3 Guardians + Screener + Fee Enclave + Data Endorser).
   - **Unshield (Withdraw):** Exit shielded `tUSD8` back to any public QDay address without linking sender and recipient on-chain.
   - **Selective Disclosure & Compliance Controls:** Guardians hold Shamir shares of viewing keys for authorized audit reconstruction, while the Screener enforces sanctions/blocklist and spend-cap guardrails.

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
Verified directly against QDay documentation and live RPC probes (`eth_chainId`, `eth_getCode`, and `eth_call` on precompiles):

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
| **BN254 Precompiles** | `ecAdd` (`0x06`) and `ecPairing` (`0x08`) **verified live** on Aevum RPC — native Groth16 verification works on-chain |

### 1.4 Judging Criteria Alignment (100 Points)
| Criterion | Weight | How Zebracat Scores Full Marks |
| :--- | :--- | :--- |
| **Innovation & Originality** | **20 pts** | First EVM adaptation of Nimbus Privacy's 6-attester compliant shielded pool, pairing normal UX (QR/links) with Groth16 privacy + Shamir viewing-key compliance. |
| **User Experience & Presentation** | **15 pts** | Clean dual-mode wallet UI (Light & Dark modes), one-click Aevum network setup, QR/shareable `/pay` links, plain-language errors, and a live 6-attester progress tracker. |
| **Technical Quality & Platform Integration** | **15 pts** | Production-grade Circom 2 Groth16 circuits, Poseidon incremental Merkle tree (512-root ring buffer), EIP-712 6/6 attestation, gasless Relayer with pre-flight simulation, `UserRegistry` Confirmation of Payee, resilient retry/idempotency handling. |
| **Real-World Utility & Market Potential** | **15 pts** | Solves business/payroll/merchant privacy leaks on public blockchains while remaining compliant for regulated stablecoin adoption; clear path to QDay mainnet & ERC-4337 Paymaster. |
| **Safety, Trust & Controls** | **15 pts** | Unanimous 6-of-6 attester quorum, Screener blocklist & configurable spend-cap enforcement, Data Endorser availability guarantee (archives notes before signing), Shamir viewing-key selective disclosure, and client-side key/session revocation. |
| **Clear, Well-Structured Demo** | **10 pts** | Reproducible end-to-end Aevum Testnet walkthrough covering Normal payment, Shield, Relayed Private Transfer with Explorer tx hashes, Screener rejection edge case, Viewing Key audit, and Unshield. |
| **Comprehensive Documentation** | **10 pts** | Turnkey `README.md` with architecture diagrams, deployed contract addresses, env specs, Docker single-command launch, API docs, known limitations, and mainnet roadmap. |

---

## 2. Nimbus Privacy (Solana) → Zebracat (QDay Aevum EVM) Architectural Translation

Several components in Nimbus Privacy exist specifically to work around Solana's account-size limits, rent rules, and lack of cheap general-purpose mapping storage. Translating them natively to QDay Aevum (EVM) preserves **every security, privacy, and compliance guarantee** while making the system buildable, auditable, and gas-efficient within the hackathon window.

| Component | Nimbus Privacy (Solana) | Zebracat (QDay Aevum EVM) | Engineering Rationale |
| :--- | :--- | :--- | :--- |
| **Nullifier Tracking** | Nullifier staging buffer + **Forester** service submitting batch-append ZK proofs into a persistent nullifier Merkle tree | `mapping(bytes32 => bool) public nullifiers` inside `ShieldedPool.sol` | EVM provides native $O(1)$ key-value storage. Eliminates an entire off-chain Forester service and batch-append ZK circuit with zero loss of double-spend safety. |
| **On-Chain Programs** | 8 Solana programs (Shielded Pool, Guardian Node Registry, Screener Registry, Fee Enclave, Nitro Attestation Verifier, P-384 Signature Verifier, Zone Registry, User Registry) | **4 modular Solidity contracts:** `ShieldedPool.sol`, `AttesterRegistry.sol`, `Groth16Verifier.sol`, `UserRegistry.sol` (+ optional `PaymentRequests.sol`) | Consolidates registries cleanly without hitting contract-size limits; avoids building a custom on-chain AWS Nitro COSE/P-384 verifier during the 10-day sprint while keeping `AttesterRegistry` upgradeable for mainnet. |
| **Attester Signature Aggregation** | Combined BLS12-381 signature over transaction context digest | **6-of-6 ECDSA (`ecrecover`)** over an **EIP-712 `TransactionContext`** digest | Native EVM precompile (`0x01`), ultra-low gas (~3k gas per signature = ~18k total vs heavy BLS pairing), zero precompile risk, and enforces the exact same unanimous 6/6 requirement. |
| **Guardian Enclaves** | 3 Guardians running in AWS Nitro Enclaves | **3 independent Dockerized Guardian microservices** holding Shamir viewing-key shares | Preserves distributed key sharding, parallel attestation, and independent policy checks for testnet; hardware Nitro COSE attestation plugs directly into `AttesterRegistry` for mainnet. |
| **Asset Custody** | Shared pool SPL token accounts owned by a PDA | `ShieldedPool.sol` holding `tUSD8` via OpenZeppelin `SafeERC20` | Standard EVM custody; `tUSD8` (`0x456569838f1d43009A91ebA4263147Afd7233483`) is transferred atomically on Shield/Unshield. |
| **Note Commitment Tree** | Incremental Merkle tree storing frontier + 512 recent roots + program log leaf emissions | Incremental Poseidon Merkle tree (`DEPTH = 20`, frontier + `512`-root ring buffer + `NewCommitment` events) in `ShieldedPool.sol` | Identical architecture: allows concurrent transactions against recent roots without full historical node storage on-chain. |

---

## 3. 4-Layer System Architecture

### 3.1 System Diagram
```mermaid
flowchart TB
    subgraph L1["Layer 1 — Client Device (web/ · Next.js + wagmi/viem + snarkjs)"]
        W["EVM Wallet (MetaMask / EIP-3085)"]
        K["Shielded Key Derivation & IndexedDB Note Store"]
        ZK["Groth16 Prover (transact.wasm + transact_final.zkey)"]
        UI["Zebracat UI: Normal Payments, Private Send, QR/Links, Compliance"]
    end

    subgraph L2["Layer 2 — Off-Chain Infrastructure (services/ · Docker Compose)"]
        subgraph ATT["6 Required Attesters (Parallel EIP-712 Signing)"]
            G1["Guardian 1 (:4001)<br/>Privacy + Shamir Share 1"]
            G2["Guardian 2 (:4002)<br/>Privacy + Shamir Share 2"]
            G3["Guardian 3 (:4003)<br/>Privacy + Shamir Share 3"]
            SC["Screener (:4004)<br/>Blocklist & Spend Caps"]
            FE["Fee Enclave (:4005)<br/>Fee Check & Escrow"]
            DE["Data Endorser (:4006)<br/>Verify & Archive Notes"]
        end
        REL["Relayer (:4007)<br/>Gasless Tx Submitter (pays tQDAY)"]
        IDX["Indexer (:4008)<br/>Event Listener & Merkle Tree Mirror"]
    end

    subgraph L3["Layer 3 — QDay Aevum Testnet Contracts (Chain ID 44005)"]
        SP["ShieldedPool.sol<br/>Poseidon Tree, Nullifiers, Settlement"]
        AR["AttesterRegistry.sol<br/>6-of-6 ECDSA + ProcessPolicy"]
        GV["Groth16Verifier.sol<br/>BN254 Pairing Check"]
        UR["UserRegistry.sol<br/>Handles & Confirmation of Payee"]
        TUSD["tUSD8 ERC-20<br/>0x4565...3483"]
    end

    subgraph L4["Layer 4 — Persistent Data & Archives"]
        DB_DE["Data Endorser SQLite<br/>Encrypted Note Blobs"]
        DB_G["Guardian SQLite Stores<br/>Shamir Viewing-Key Shares"]
        DB_FE["Fee Enclave SQLite<br/>Fee Escrow Records"]
        DB_IDX["Indexer SQLite<br/>Merkle Nodes & Tx Mirror"]
    end

    UI --> W & K & ZK
    ZK --> ATT
    UI -->|Direct Normal tUSD8 Tx| TUSD
    UI -->|Direct Shield Tx or Relayed Private Tx| REL
    UI -->|Fetch Merkle Paths & Encrypted Notes| IDX
    G1 --> DB_G
    G2 --> DB_G
    G3 --> DB_G
    FE --> DB_FE
    DE --> DB_DE
    IDX --> DB_IDX
    DE -->|Serves Archived Notes| IDX
    REL -->|Submit Tx + Pays Gas| SP
    SP --> AR & GV & TUSD
    SP -->|Commitment & Nullifier Events| IDX
    UI -->|Resolve @handle / Encryption Key| UR
```

### 3.2 End-to-End Private Transaction Lifecycle
Suppose Alice privately sends `100 tUSD8` to Bob inside Zebracat:

1. **Client Preparation & Groth16 Proof (`Layer 1`):**
   - Alice's browser fetches her current Merkle paths and unspent encrypted notes from the **Indexer (`:4008`)**.
   - Selects input note(s), constructs a **recipient note** (`100 tUSD8` for Bob's shielded pubkey) and **change note** for Alice, and encrypts both output notes using X25519 ECDH + AES-256-GCM.
   - Generates a **Groth16 ZK proof** locally in the browser using `snarkjs` (`transact.wasm` + `transact_final.zkey`).
   - Computes `encryptedNotesHash = keccak256(abi.encode(encryptedNote0, encryptedNote1))` and constructs the EIP-712 `TransactionContext` (including `submitter = Relayer address`, `publicAmount`, `fee`, `relayerTip`, `deadline`, `extDataHash`).
2. **Parallel 6-Attester Verification (`Layer 2`):**
   - Client dispatches the transaction bundle in parallel to all 6 attesters:
     - **Guardians 1, 2, 3 (`:4001–:4003`):** Validate transaction structure, verify Shamir viewing-key shares are committed for compliance auditability, and sign the EIP-712 digest.
     - **Screener (`:4004`):** Checks public counterparties (on Shield/Unshield) and submitter against blocklists, enforces per-tx/daily spend caps, and signs.
     - **Fee Enclave (`:4005`):** Verifies protocol fee and relayer tip match on-chain `ProcessPolicy`, records fee escrow metadata, and signs.
     - **Data Endorser (`:4006`):** Verifies `keccak256` of the encrypted output notes matches `encryptedNotesHash`, **persists the encrypted notes to its archive DB first**, and only then signs the digest (ensuring Bob can always recover his funds).
   - **Rule:** All 6 signatures are mandatory. Any single attester refusal halts the transaction with a clear user-facing reason.
3. **Package & Relay (`Layer 1 → Layer 2`):**
   - Client collects the 6 ECDSA signatures (`bytes[6]`) and sends `(proof, extData, signatures)` to the **Relayer (`:4007`)**.
   - Relayer runs a pre-flight `eth_call` simulation against `https://rpc-test.qday.info` and submits the transaction to `ShieldedPool.transact(...)`, paying `tQDAY` gas.
4. **On-Chain Atomic Verification & Settlement (`Layer 3`):**
   - `ShieldedPool.sol` validates:
     1. `block.timestamp <= extData.deadline` (proof freshness / policy max age).
     2. `extData.submitter == msg.sender` (prevents relayer front-running).
     3. `isKnownRoot(proof.root)` (root is in the last `512` roots).
     4. Both `inputNullifiers` are unspent (`!nullifiers[nf]`).
     5. `extDataHash` matches `keccak256(abi.encode(extData)) % SNARK_SCALAR_FIELD`.
     6. `AttesterRegistry.verifyAllAttesters(txContext, signatures)` passes 6/6 unique valid signatures.
     7. `Groth16Verifier.verifyProof(...)` returns `true`.
   - Marks `inputNullifiers` as spent, appends `outputCommitments` to the incremental Poseidon Merkle tree (updating the 512-root ring buffer), settles `tUSD8` inflows/outflows/fees/tips, and emits `NewCommitment`, `NewNullifier`, and `Transact` events.
5. **Indexer Sync & Recipient Recovery (`Layer 2 → Layer 4 → Layer 1`):**
   - **Indexer (`:4008`)** catches the on-chain events, updates its local Poseidon Merkle tree mirror, pulls the matching encrypted notes from **Data Endorser**, and serves them to Bob's browser, which decrypts the `100 tUSD8` note locally with his viewing key.

---

## 4. ZK Circuit & Cryptographic Specification (`circuits/`)

### 4.1 UTXO Note Model
All amounts use `tUSD8` base units (`uint64`, 6 decimals, max `18,446,744,073,709.551615 tUSD8`).
- **Key Derivation:** From one deterministic MetaMask `personal_sign` message (`"Zebracat Shielded Identity v1\nChain: 44005"`), derive:
  - `spendingKey`: `Poseidon(keccak256(sig)) % SNARK_SCALAR_FIELD`
  - `shieldedPubKey`: `Poseidon(spendingKey)`
  - `viewingKey`: `Poseidon(spendingKey, 1)`
  - `encryptionKeyPair`: X25519 keypair derived via HKDF-SHA256 from `sig`
- **Note Commitment:**  
  `commitment = Poseidon(amount, assetId, ownerPubKey, blinding)`  
  *(where `assetId` for `tUSD8` is `uint256(uint160(0x456569838f1d43009A91ebA4263147Afd7233483))`)*
- **Nullifier:**  
  `nullifier = Poseidon(commitment, leafIndex, spendingKey)`

### 4.2 Unified 2-in-2-out Join-Split Circuit (`circuits/transact.circom`)
Using a single **2-input, 2-output Join-Split circuit** (patterned on Tornado Nova / UTXO shielded pools) handles all three privacy operations with **one trusted setup and one on-chain verifier**:
- **Shield (Deposit):** `inAmount = [0, 0]`, `publicAmount = +depositAmount`, `outAmount = [depositAmount - fee, 0]`.
- **Private Transfer:** `inAmount = [n0, n1]`, `publicAmount = 0`, `outAmount = [sendAmount, changeAmount]`.
- **Unshield (Withdraw):** `inAmount = [n0, n1]`, `publicAmount = -withdrawAmount`, `outAmount = [changeAmount, 0]`.

**Public Signals (7 field elements):**
1. `root` — Poseidon Merkle root (checked against on-chain 512-root history)
2. `publicAmount` — Field-encoded net deposit (`> 0`) or withdrawal (`< 0`, represented as `SNARK_SCALAR_FIELD - absAmount`)
3. `extDataHash` — `uint256(keccak256(abi.encode(extData))) % SNARK_SCALAR_FIELD`
4. `inputNullifiers[2]` — Nullifiers for the 2 input notes
5. `outputCommitments[2]` — Commitments for the 2 output notes

**Private Inputs:**
- `inAmount[2]`, `inSpendingKey[2]`, `inBlinding[2]`, `inPathIndices[2]`, `inPathElements[2][20]`
- `outAmount[2]`, `outPubKey[2]`, `outBlinding[2]`
- `assetId` (can also be fixed or public; keeping `assetId` constrained to `tUSD8` prevents cross-asset confusion)

**Core R1CS Constraints:**
1. **Input Note Verification (for each $i \in \{0, 1\}$):**
   - Compute `inPubKey[i] = Poseidon(inSpendingKey[i])`.
   - Compute `inCommitment[i] = Poseidon(inAmount[i], assetId, inPubKey[i], inBlinding[i])`.
   - Verify Merkle proof `MerkleTreeChecker(20)` from `inCommitment[i]` to `computedRoot[i]`.
   - **Zero-amount dummy check:** `ForceEqualIfEnabled` enforces `computedRoot[i] === root` **only when `inAmount[i] != 0`** (allowing deposits and 1-input spends to use dummy zero-value inputs without valid Merkle paths).
   - Compute `inputNullifiers[i] === Poseidon(inCommitment[i], inPathIndices[i], inSpendingKey[i])`.
2. **Output Note Verification (for each $j \in \{0, 1\}$):**
   - `Num2Bits(64)` range check on `outAmount[j]` (prevents field wrap-around inflation).
   - `outputCommitments[j] === Poseidon(outAmount[j], assetId, outPubKey[j], outBlinding[j])`.
3. **Value Conservation:**
   - `(inAmount[0] + inAmount[1] + publicAmount) === (outAmount[0] + outAmount[1])`.
   - Enforce `Num2Bits(64)` on `inAmount[i]` as well.
4. **Anti-Malleability Binding:**
   - `signal extDataHashSquare <== extDataHash * extDataHash;` (forces `extDataHash` into the constraint system so proofs cannot be re-targeted to a different recipient, fee, or submitter).

### 4.3 Viewing Key Sharding & Note Encryption
- **Output Note Encryption:** Sender generates an ephemeral X25519 keypair `(ephPriv, ephPub)`, computes shared secret via `ECDH(ephPriv, recipientEncPubKey)`, derives AES-256-GCM key via HKDF, and encrypts JSON `{ amount, assetId, ownerPubKey, blinding, memo, senderHandle }`. Output blob = `ephPub || iv || authTag || ciphertext`.
- **Guardian Shamir Viewing-Key Shares:** When a user enables Compliant Mode (or generates a per-tx audit key), the client splits the `viewingKey` (or per-tx decryption key) into **3 shares (2-of-3 threshold)** over GF($2^8$) / Shamir Secret Sharing and submits Share $i$ encrypted to Guardian $i$'s public key during attestation. On an authorized audit in `/compliance`, combining shares from any 2 (or all 3) Guardians reconstructs the viewing key to decrypt the transaction receipt.

### 4.4 Circuit Build & Trusted Setup Pipeline
*(Local check showed `node`, `npm`, `pnpm`, `docker`, and `git` are installed; `circom` and `snarkjs` are not yet installed globally — we will install `snarkjs` via npm devDependencies and run `circom` via official Rust binary or Docker image.)*
1. Compile `transact.circom` (`DEPTH = 20`) → `transact.r1cs`, `transact.wasm`, `transact.sym`.
2. Download or generate Powers of Tau (`pot16_final.ptau`, supports up to $2^{16} = 65,536$ constraints; 2-in-2-out Poseidon depth-20 circuit is ~25k–32k constraints).
3. Run Groth16 Phase 2 setup + beacon contribution → `transact_final.zkey` + `verification_key.json`.
4. Export Solidity verifier: `snarkjs zkey export solidityverifier transact_final.zkey ../contracts/src/Groth16Verifier.sol`.
5. Copy `transact.wasm` and `transact_final.zkey` to `web/public/zk/` for browser proving.

---

## 5. Smart Contract Specification (`contracts/`)

### 5.1 Toolchain Choice
Use **Hardhat** (`hardhat` + `@nomicfoundation/hardhat-toolbox-viem` + `@openzeppelin/contracts` + `poseidon-solidity` / `circomlibjs`) because Node.js and npm are already installed locally on Windows, avoiding Rust/Foundry installation overhead while supporting fast TypeScript tests and direct deployment to QDay Aevum (`https://rpc-test.qday.info`, Chain ID `44005`).

### 5.2 Contract Architecture
1. **`AttesterRegistry.sol`** (replaces Solana's Guardian Node Registry, Screener Registry, Fee Enclave, Zone Registry)
   - Stores the 6 authorized attester addresses: `guardian1`, `guardian2`, `guardian3`, `screener`, `feeEnclave`, `dataEndorser`.
   - Stores `ProcessPolicy`:
     - `uint256 maxProofAge` (e.g., `600` seconds)
     - `uint16 protocolFeeBps` (e.g., `10` bps = `0.10%`)
     - `uint256 maxSingleTxAmount` (e.g., `10_000 * 1e6` = `10,000 tUSD8`)
     - `bool paused`
     - `address feeCollector`
   - Defines EIP-712 domain (`name: "ZebracatShieldedPool"`, `version: "1"`, `chainId: 44005`, `verifyingContract: shieldPool`) and `TransactionContext` struct hash:
     ```solidity
     struct TransactionContext {
         bytes32 root;
         int256 publicAmount;
         bytes32 extDataHash;
         bytes32[2] inputNullifiers;
         bytes32[2] outputCommitments;
         uint256 deadline;
         address submitter;
     }
     ```
   - `verifyAllAttesters(bytes32 digest, bytes[6] calldata signatures)`: Recovers each signer with OpenZeppelin `ECDSA.recover` and verifies `signers[0..5]` match `[guardian1, guardian2, guardian3, screener, feeEnclave, dataEndorser]` strictly in order (ensuring all 6 distinct attesters signed).
   - Includes `attestationMetadata` fields (optional enclave quote hash / PCR0 placeholder) to document the mainnet AWS Nitro COSE/P-384 upgrade path.

2. **`UserRegistry.sol`** (Confirmation of Payee & Shielded Address Book — inspired by ERC-8004)
   - Maps `address => Profile { bytes32 shieldedPubKey; bytes32 encryptionPubKey; string handle; bool active; }` and `keccak256(handle) => address`.
   - Enables `/send` and `/pay` to verify recipient identity ("Confirmation of Payee") before normal or private transfers and resolve `@alice` → both public EVM address and X25519/Poseidon shielded keys.

3. **`Groth16Verifier.sol`**
   - Auto-generated by `snarkjs` targeting BN254 (`ecAdd` `0x06`, `ecMul` `0x07`, `ecPairing` `0x08`).

4. **`ShieldedPool.sol`** (`ReentrancyGuard`, `Ownable`)
   - **Immutable Assets:** `IERC20 public immutable tUSD8` (`0x456569838f1d43009A91ebA4263147Afd7233483`), `IAttesterRegistry public immutable attesterRegistry`, `IGroth16Verifier public immutable verifier`.
   - **Incremental Poseidon Merkle Tree (`DEPTH = 20`, max $2^{20} = 1,048,576$ notes):**
     - `uint32 public nextIndex`
     - `uint256[20] public filledSubtrees` (frontier)
     - `uint256[512] public roots` (ring buffer of the 512 most recent roots)
     - `uint32 public currentRootIndex`
     - `mapping(bytes32 => bool) public nullifiers`
   - **External Data Struct (`ExtData`):**
     ```solidity
     struct ExtData {
         address recipient;
         int256 extAmount;        // > 0 deposit, < 0 withdraw, 0 transfer
         address submitter;       // Relayer or user address (bound to msg.sender)
         uint256 relayerTip;      // Paid in tUSD8 on unshield/deposit or out of fee
         uint256 protocolFee;     // Paid in tUSD8 to feeCollector
         uint256 deadline;        // Expiration timestamp
         bytes32 encryptedNotesHash; // keccak256 of encrypted output notes archived by Data Endorser
     }
     ```
   - **`transact(Proof calldata proof, ExtData calldata extData, bytes[6] calldata attesterSigs)`:**
     1. Check `!policy.paused`, `block.timestamp <= extData.deadline`, and `extData.deadline <= block.timestamp + policy.maxProofAge`.
     2. Check `extData.submitter == msg.sender` (blocks front-running / relayer hijacking).
     3. Verify `abs(extData.extAmount) <= policy.maxSingleTxAmount`.
     4. Compute `expectedExtDataHash = uint256(keccak256(abi.encode(extData))) % SNARK_SCALAR_FIELD` and require `proof.extDataHash == expectedExtDataHash`.
     5. Verify `isKnownRoot(proof.root)` and `!nullifiers[proof.inputNullifiers[0]]` and `!nullifiers[proof.inputNullifiers[1]]` (and `inputNullifiers[0] != inputNullifiers[1]`).
     6. Verify `publicAmount` matches `extData.extAmount` (accounting for protocol fee / relayer tip conservation).
     7. Verify `attesterRegistry.verifyAllAttesters(digest, attesterSigs)`.
     8. Verify `verifier.verifyProof(proof.a, proof.b, proof.c, publicSignals)`.
     9. Mark both `inputNullifiers` as spent, insert `outputCommitments[0]` and `outputCommitments[1]` into the Poseidon tree, execute `tUSD8` transfers via `SafeERC20` (`transferFrom` on Shield, `transfer` on Unshield/Fee/Tip), and emit `NewCommitment` (with `leafIndex`, `commitment`), `NewNullifier`, and `Transact`.

5. **`PaymentRequests.sol`** *(lightweight helper for invoice/payment link verification)*
   - Allows merchants/users to optionally register or settle payment requests on-chain with `requestId`, `payee`, `amount`, `mode (NORMAL | PRIVATE)`, `settled`, and `receiptHash` for verifiable invoice status.

---

## 6. Off-Chain Infrastructure Specification (`services/`)

All 8 off-chain microservices live in `services/` as a TypeScript monorepo (Fastify + `viem` + `better-sqlite3`), packaged with a root `docker-compose.yml` for one-command deployment and local orchestration.

| Service | Port | Core Responsibility | Key Endpoints | Persistent Storage (Layer 4) |
| :--- | :--- | :--- | :--- | :--- |
| **`guardian-1`** | `4001` | Validates proof structure, deadline, and privacy rules; stores Shamir Share #1; signs EIP-712 digest | `POST /attest`<br/>`POST /audit/share`<br/>`GET /health` | `data/guardian1.db` (encrypted Shamir shares + audit logs) |
| **`guardian-2`** | `4002` | Independent privacy/rule check; stores Shamir Share #2; signs EIP-712 digest | `POST /attest`<br/>`POST /audit/share`<br/>`GET /health` | `data/guardian2.db` |
| **`guardian-3`** | `4003` | Independent privacy/rule check; stores Shamir Share #3; signs EIP-712 digest | `POST /attest`<br/>`POST /audit/share`<br/>`GET /health` | `data/guardian3.db` |
| **`screener`** | `4004` | Checks sender/recipient/submitter against blocklist; enforces per-tx & rolling daily spend caps; rejects non-compliant tx before signing | `POST /attest`<br/>`GET /policy`<br/>`POST /policy/blocklist` (admin/demo) | `data/screener.db` (screening logs, spend counters, demo blocklist) |
| **`fee-enclave`** | `4005` | Verifies `protocolFee` and `relayerTip` against on-chain `ProcessPolicy`; records fee escrow metadata; signs digest | `POST /attest`<br/>`GET /fees`<br/>`GET /health` | `data/fee-enclave.db` (escrow & fee ledger) |
| **`data-endorser`** | `4006` | Computes `keccak256` of `encryptedNotes`, confirms match with `extData.encryptedNotesHash`, **archives blobs durably before signing** | `POST /attest`<br/>`GET /notes`<br/>`GET /notes/:commitment` | `data/data-endorser.db` (archived encrypted output note blobs) |
| **`relayer`** | `4007` | Pays `tQDAY` gas on Aevum Testnet to submit private transfers & unshields; runs `eth_call` pre-flight check; manages sequential nonces & retries | `POST /relay`<br/>`GET /status/:txHash`<br/>`GET /info` (relayer address + fee) | `data/relayer.db` (submission queue, idempotency keys, tx receipts) |
| **`indexer`** | `4008` | Polls/subscribes to `ShieldedPool` & `tUSD8` events on `https://rpc-test.qday.info`, rebuilds Poseidon Merkle tree mirror, joins archived notes from Data Endorser | `GET /merkle-path/:leafIndex`<br/>`GET /tree/state`<br/>`GET /notes`<br/>`GET /history/:address` | `data/indexer.db` (synced block cursor, Merkle nodes, joined notes, public/shielded history) |

### Operational Guarantees
- **Idempotency & Retries:** `relayer` keys requests by `keccak256(proof + extDataHash)` to prevent duplicate submissions on network timeouts; `indexer` handles RPC re-orgs/restarts cleanly via persisted `lastSyncedBlock`.
- **Fail-Closed Compliance:** Attesters return structured JSON `{ approved: false, code, reason }` so the UI shows plain-language explanations (e.g., *"Screener blocked: amount exceeds 10,000 tUSD8 policy cap"*).

---

## 7. Frontend Application Specification (`web/`)

### 7.1 Tech Stack & Design System Compliance
Built on the existing `web/` project (`Next.js 16.4.6`, `React 19.3.0`, `Tailwind CSS 4.3.3`, `@hugeicons/react`, `lucide-react`):
- **Additional Packages:** `wagmi`, `viem`, `@tanstack/react-query`, `snarkjs`, `qrcode.react`, `idb`.
- **Brand & Assets (`web/AGENTS.md`):**
  - Name: **Zebracat** — *"Your private payment partner."*
  - Logo & Favicon: `web/public/logo.png` (and inspect `web/public/inspirations/` + `C:\Users\kusha\.gemini\antigravity\scratch\supercut-design-system` before styling).
  - **Light & Dark Theme Support:** Navbar theme toggle; dark background strictly **total black (`#000000`)** or **ChatGPT dark (`#212121`)** unless specified by the referenced design system.
  - **UI Craft Rules:** Clean open hierarchy with spacing/dividers (avoid wrapping every item in cards), no unnecessary eyebrows/sparkles/decorative dots/unrequested fade-in-on-scroll, real verifiable testnet stats only, clear plain-language status and error handling.

### 7.2 Pages & User Flows
| Route | Purpose | Key Features |
| :--- | :--- | :--- |
| **`/` (Dashboard)** | Account overview & quick actions | Dual balance readout (**Public `tUSD8`** vs **Shielded `tUSD8`**), one-click **Add/Switch QDay Aevum (`44005`)**, Faucet quick-link (`tQDAY` + `tUSD8`), `@handle` registration (`UserRegistry` Confirmation of Payee), recent activity feed. |
| **`/send` (Send & Shield)** | Unified Normal & Private payments | Mode switcher: **Normal Send** (direct `tUSD8` transfer + `@handle` Confirmation of Payee) vs **Shield** (Public → Pool) vs **Private Transfer** (Pool → Pool via Relayer) vs **Unshield** (Pool → Public). Includes a **Live Attestation & Proof Stepper**: *Deriving Keys → Generating Groth16 Proof → Guardian 1/2/3 → Screener → Fee Enclave → Data Endorser Archived → Relayer Submitted → Aevum Explorer Tx Link*. |
| **`/receive` (Receive & Links)** | QR codes & Payment Requests | Toggle Public Address QR vs Shielded Identity QR; create Payment Request with amount, mode (`Normal` or `Private`), and memo; copy shareable `/pay?...` link. |
| **`/pay` (Payment Checkout)** | Shareable Payment Link landing page | Parses query params (`to`, `amount`, `mode`, `memo`, `requestId`), runs Confirmation of Payee lookup against `UserRegistry`, and lets the payer settle in one flow (Normal or Private `tUSD8`). |
| **`/activity` (Transaction History)** | Unified Ledger | Combined feed of public `tUSD8` transfers (from Indexer) and locally decrypted private notes (with Shielded badge, note commitment/nullifier proof receipt, and Explorer links). |
| **`/compliance` (Safety, Trust & Controls)** | Guardrails & Selective Disclosure | 1) **Viewing Key Management:** Export/copy tx or account viewing key. 2) **3-Guardian Selective Disclosure Demo:** Request Shamir shares from Guardians 1–3 to reconstruct and audit a private tx receipt. 3) **Screener Policy & Spend Caps:** View active limits and run a live policy check (demonstrating a rejected/blocked transaction). 4) **Session & Key Controls:** Clear local IndexedDB cache / revoke active shielded session. |

---

## 8. Target Repository Layout

```text
e:\Codes\Zebracat\
├── circuits/
│   ├── package.json
│   ├── transact.circom              # 2-in-2-out Join-Split Groth16 circuit (DEPTH=20)
│   ├── scripts/
│   │   ├── build_circuits.sh        # Compile + Powers of Tau + zkey + export Solidity verifier
│   │   └── test_circuits.ts         # Witness & Groth16 proof unit tests
│   └── build/                       # Generated wasm, r1cs, zkey, verification_key.json
├── contracts/
│   ├── package.json
│   ├── hardhat.config.ts            # Configured for QDay Aevum Testnet (chainId 44005)
│   ├── src/
│   │   ├── AttesterRegistry.sol     # 6 attester roles, ProcessPolicy, EIP-712 verification
│   │   ├── Groth16Verifier.sol      # Generated BN254 Groth16 verifier
│   │   ├── ShieldedPool.sol         # Incremental Poseidon tree (512 roots), nullifiers, transact()
│   │   ├── UserRegistry.sol         # @handle + shieldedPubKey + encryptionPubKey (CoP)
│   │   └── PaymentRequests.sol      # Verifiable payment request / invoice receipts
│   ├── test/
│   │   └── ShieldedPool.test.ts     # Deposit, private transfer, withdraw, security/revert tests
│   └── scripts/
│       ├── deploy.ts                # Deploy & configure all contracts on Aevum Testnet
│       └── smoke_testnet.ts         # Live Aevum E2E smoke test with real tUSD8
├── services/
│   ├── package.json
│   ├── shared/                      # Shared EIP-712 types, Shamir SSS, Poseidon, viem client
│   ├── guardian/                    # Parameterized Guardian server (run as guardian-1, 2, 3)
│   ├── screener/                    # Blocklist & spend-limit attester (:4004)
│   ├── fee-enclave/                 # Fee verification & escrow attester (:4005)
│   ├── data-endorser/               # Encrypted note archive & attester (:4006)
│   ├── relayer/                     # Gasless Aevum tx submitter (:4007)
│   ├── indexer/                     # Event listener, Merkle mirror & history API (:4008)
│   └── scripts/
│       └── test_e2e.ts              # Full 6-attester + Relayer + Indexer integration test
├── web/
│   ├── app/                         # Next.js 16 App Router (/, /send, /receive, /pay, /activity, /compliance)
│   ├── components/                  # Theme toggle, WalletButton, AttesterStepper, QR, Nav
│   ├── lib/
│   │   ├── chains.ts                # QDay Aevum Testnet (44005) + tUSD8 ABI/address
│   │   ├── zk.ts                    # Browser snarkjs proof generation & key derivation
│   │   ├── crypto.ts                # X25519 ECDH + AES-256-GCM + Shamir split/combine
│   │   └── store.ts                 # IndexedDB encrypted note cache
│   └── public/
│       ├── logo.png
│       ├── inspirations/
│       └── zk/                      # transact.wasm & transact_final.zkey
├── docker-compose.yml               # Runs all 8 off-chain services + persistent volumes
├── .env.example                     # Safe template (never commit .env or private keys)
├── plan.md                          # This full execution plan
└── README.md                        # Turnkey documentation & submission guide
```

---

## 9. 10-Day Execution Roadmap (Dec 1 – Dec 11, 2026)

| Day | Date | Milestones & Deliverables | Exit Criteria |
| :--- | :--- | :--- | :--- |
| **Day 1** | Dec 1 | Finalize `plan.md`; set up `circuits/`, `contracts/`, and `services/` workspaces; verify wallet funded on Aevum Testnet (`tQDAY` + `tUSD8` from faucet); inspect `web/public/inspirations/` and `supercut-design-system` tokens. | Funded deployer/relayer wallets on Chain `44005`; `plan.md` complete; Hardhat compiles hello-world against Aevum RPC. |
| **Day 2** | Dec 2 | Write `transact.circom` (2-in-2-out Join-Split, `DEPTH=20`); run Circom compilation + `pot16` Groth16 setup; export `Groth16Verifier.sol` and `web/public/zk/` artifacts. | `test_circuits.ts` passes Shield, Private Transfer, and Unshield proof generation & verification locally. |
| **Day 3** | Dec 3 | Implement `AttesterRegistry.sol`, `UserRegistry.sol`, `ShieldedPool.sol`, `PaymentRequests.sol`; write comprehensive Hardhat unit tests. | All tests pass: valid Shield/Transfer/Unshield, double-spend nullifier revert, <6 attester sigs revert, expired deadline revert, wrong submitter front-run revert. |
| **Day 4** | Dec 4 | Deploy all contracts to **QDay Aevum Testnet (`44005`)**; verify/record addresses; run live `smoke_testnet.ts` using real `tUSD8`. | Confirmed Aevum Explorer links for deployed contracts and at least 1 Shield, 1 Transfer, and 1 Unshield tx on testnet. |
| **Day 5** | Dec 5 | Implement `services/shared` + the 6 Attester services (`guardian-1/2/3`, `screener`, `fee-enclave`, `data-endorser`) with SQLite persistence & Shamir viewing-key shares. | Parallel attestation request signs EIP-712 digest in <1s; Data Endorser rejects mismatching note hashes; Screener blocks over-limit tx. |
| **Day 6** | Dec 6 | Implement `relayer` (`:4007`) and `indexer` (`:4008`); wire `docker-compose.yml`; run full automated backend E2E test against Aevum Testnet. | `docker compose up` launches all 8 services cleanly; automated script executes gasless private transfer end-to-end on Chain `44005`. |
| **Day 7** | Dec 7 | Build Zebracat Frontend Core (`web/`): `wagmi`/`viem` Aevum chain config, Light/Dark theme system (`web/AGENTS.md` compliant), Navbar with `logo.png`, Dashboard (`/`), Normal `tUSD8` Send (`/send`), QR Receive (`/receive`), and Payment Links (`/pay`). | Normal `tUSD8` payments, QR codes, `@handle` Confirmation of Payee, and `/pay` links work end-to-end on Aevum Testnet. |
| **Day 8** | Dec 8 | Build Private Payments UI: client-side `snarkjs` proving, IndexedDB note sync, Live 6-Attester Progress Stepper, Activity Ledger (`/activity`), and Compliance Console (`/compliance` with Viewing Key audit & Screener policy demo). | Full browser flow works end-to-end: Shield → Private Transfer via Relayer → Recipient Decrypt → Guardian Audit → Unshield. |
| **Day 9** | Dec 9 | UX polish (mobile layout, plain-language errors, loading states, retry/idempotency checks); deploy live frontend + Dockerized services; complete full QA pass on Aevum Testnet. | Zero console/build errors; live public demo URL functional from a fresh browser session. |
| **Day 10** | Dec 10–11 | Write turnkey `README.md` (Mermaid diagrams, contract addresses, setup guide, API reference, security & roadmap); record 3–5 min public demo video; audit git history for secrets; **submit early on DoraHacks before Dec 11, 08:00 UTC**. | Submission confirmed on `dorahacks.io/hackathon/qday` with public repo, live deployment, and no-login demo video. |

---

## 10. Testing, Verification & Demo Day Script

### 10.1 Automated Verification Checklist
- **Circuits:** `npm test` in `circuits/` — verifies valid witness + Groth16 proof for Shield, Transfer, Unshield, and rejects invalid Merkle roots, negative/overflow amounts, and mismatched `extDataHash`.
- **Contracts:** `npx hardhat test` in `contracts/` — covers Merkle tree frontier/512-root ring buffer wrap-around, 6-of-6 EIP-712 signature checks, nullifier double-spend prevention, relayer binding, and fee/tip math.
- **Services:** `npm run test:e2e` in `services/` — spins up all 8 services, tests parallel 6/6 attestation, Screener rejection, Data Endorser persistence-before-signing, Relayer submission, and Indexer Merkle sync.
- **Frontend:** `npm run lint` and `npm run build` in `web/` pass cleanly with zero TypeScript or ESLint errors.

### 10.2 4-Minute Demo Day Script (Top 5 Finalist Live Call)
1. **0:00–0:40 — Problem & Architecture:** Why public stablecoin payments expose payroll, vendor invoices, and treasury balances — and how Zebracat adapts Nimbus Privacy's 6-attester shielded pool natively onto QDay Aevum.
2. **0:40–1:25 — Normal `tUSD8` Payment + Payment Link:** Connect MetaMask (Chain `44005`), generate a QR/payment link on `/receive`, open `/pay`, verify `@handle` via `UserRegistry` Confirmation of Payee, and send `tUSD8`.
3. **1:25–2:30 — Shield & Gasless Private Transfer:** Shield `tUSD8` into `ShieldedPool`, then send a Private Transfer to Bob. Show the **Live 6-Attester Progress Tracker** (Groth16 Proof → Guardians 1/2/3 → Screener → Fee Enclave → Data Endorser Archived → Relayer Submitted) and open the resulting transaction on `explorer-test.qday.info` showing **zero readable amount or recipient on-chain**.
4. **2:30–3:25 — Safety, Trust & Controls (`/compliance`):**
   - Trigger a transaction above the Screener's policy cap → show **live Screener refusal**.
   - Combine Shamir shares from Guardians 1–3 to reconstruct the transaction's Viewing Key and audit the encrypted receipt.
5. **3:25–4:00 — Unshield & Mainnet Roadmap:** Unshield Bob's `tUSD8` back to a fresh public wallet and summarize the path to QDay mainnet (Nitro enclaves + ERC-4337 `tUSD8` Paymaster + post-quantum upgrades).

---

## 11. Security, Known Limitations & Mainnet Roadmap

### 11.1 Known Hackathon Scope Constraints (Documented Transparently)
1. **Trusted Setup:** Uses a local Powers of Tau (`pot16`) + single contributor for testnet demonstration; production requires a multi-party ceremony.
2. **Enclave Attestation:** Guardians 1–3 run as isolated Docker containers with Shamir key sharding rather than live AWS Nitro hardware enclaves; `AttesterRegistry.sol` includes the interface hooks for on-chain AWS Nitro COSE/P-384 attestation verification on mainnet.
3. **Anonymity Set:** Privacy guarantees scale with pool adoption and uniform denomination/activity on Aevum Testnet.
4. **Availability Dependency:** Like Nimbus Privacy, recipients rely on the Data Endorser + Indexer to retrieve encrypted note blobs (mitigated by client-side local backup exports in `/compliance`).

### 11.2 Mainnet Roadmap (QDay Q1 2027)
- **Hardware Enclaves:** Deploy Guardians 1–3 and Fee Enclave inside AWS Nitro Enclaves with on-chain P-384 / COSE quote verification in `AttesterRegistry.sol`.
- **QDay Native Account Abstraction:** Integrate QDay's **ERC-4337 Smart Accounts** and **Stablecoin Paymaster** so users pay gas directly in `tUSD8`/`USD8` without needing a separate relayer tip or `tQDAY`.
- **Agentic Private Payments (x402 + Session Keys):** Combine Zebracat's Screener spend-caps with QDay's scoped agent wallets and HTTP `402` facilitator for privacy-preserving AI agent commerce.
- **Post-Quantum Hardening:** Upgrade client-side encryption and off-chain attester channels to leverage QDay's post-quantum primitives (`qday-pqc-sdk`) ahead of mainnet launch.
- **External Audits:** Formal verification of `transact.circom` constraints and third-party audit of `ShieldedPool.sol`.

---

## 12. Pre-Submission Checklist (Starter Guide V2)
- [ ] Submitted on `https://dorahacks.io/hackathon/qday/detail` **well before Dec 11, 2026 — 08:00 UTC (13:30 IST)**
- [ ] GitHub repository is **public** and opens cleanly in a logged-out browser
- [ ] Zero private keys, `.env` files, or API keys in repository or git commit history
- [ ] `README.md` allows a stranger to install, configure, and run the project cleanly
- [ ] Smart contracts and app are deployed on **official QDay Aevum Testnet (`44005`)** using official `tUSD8` (`0x456569838f1d43009A91ebA4263147Afd7233483`)
- [ ] Demo video link is public and works without login
- [ ] All team members are listed and registered on DoraHacks
- [ ] Reused open-source dependencies and templates are properly credited in `README.md` / `NOTICE` under permissive licenses (MIT / Apache 2.0)
