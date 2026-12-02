import { encodeAbiParameters, keccak256, padHex, toHex, zeroAddress, type Address, type Hex } from "viem";
import {
  computeNoteCommitment,
  decryptNoteForSender,
  decryptNoteWithEphPriv,
  ENCRYPTED_NOTE_LENGTH,
  encryptDummyNote,
  encryptNote,
} from "./crypto";
import {
  decodeShieldedAddress,
  SNARK_SCALAR_FIELD,
  type ZebracatKeySet,
} from "./keys";
import { PoseidonMerkleTree, TREE_DEPTH } from "./merkle";
import { computeNoteNullifier, type ShieldedNoteRecord } from "./notes";
import { TUSD8_ASSET_ID } from "./wagmi";
import type { ZkWorkerRequest, ZkWorkerResponse } from "./zk.worker";

export const DEFAULT_WASM_URL = "/zk/transact.wasm";
export const DEFAULT_ZKEY_URL = "/zk/transact_final.zkey";

export interface ExtDataStruct {
  recipient: Address;
  publicInflow: bigint;
  publicOutflow: bigint;
  submitter: Address;
  deadline: bigint;
  encryptedNotesHash: Hex;
}

export interface SolidityProofStruct {
  pA: [bigint, bigint];
  pB: [[bigint, bigint], [bigint, bigint]];
  pC: [bigint, bigint];
  root: bigint;
  publicInflow: bigint;
  publicOutflow: bigint;
  extDataHash: bigint;
  inputNullifiers: [Hex, Hex];
  outputCommitments: [Hex, Hex];
}

export function randomFieldElement(): bigint {
  const buf = new Uint8Array(32);
  crypto.getRandomValues(buf);
  let val = 0n;
  for (const byte of buf) {
    val = (val << 8n) | BigInt(byte);
  }
  return val % SNARK_SCALAR_FIELD;
}

export function randomPathIndex(): bigint {
  const buf = new Uint32Array(1);
  crypto.getRandomValues(buf);
  return BigInt(buf[0] & ((1 << TREE_DEPTH) - 1));
}

export function bigintToBytes32Hex(val: bigint): Hex {
  return padHex(toHex(val), { size: 32 });
}

export function computeEncryptedNotesHash(encryptedNotes: [Hex, Hex]): Hex {
  return keccak256(
    encodeAbiParameters(
      [{ type: "bytes" }, { type: "bytes" }],
      [encryptedNotes[0], encryptedNotes[1]]
    )
  );
}

export function computeExtDataHash(extData: ExtDataStruct): bigint {
  const encoded = encodeAbiParameters(
    [
      {
        type: "tuple",
        components: [
          { name: "recipient", type: "address" },
          { name: "publicInflow", type: "uint256" },
          { name: "publicOutflow", type: "uint256" },
          { name: "submitter", type: "address" },
          { name: "deadline", type: "uint256" },
          { name: "encryptedNotesHash", type: "bytes32" },
        ],
      },
    ],
    [extData]
  );
  return BigInt(keccak256(encoded)) % SNARK_SCALAR_FIELD;
}

export interface OutputNotePlan {
  amount: bigint;
  recipientAddress?: string;
  memo?: string;
  attachSenderAuth?: boolean;
  blinding?: bigint;
}

export interface PrepareTransactParams {
  chainId: bigint;
  poolAddress: Address;
  assetId?: bigint;
  tree: PoseidonMerkleTree;
  keys: ZebracatKeySet;
  submitter: Address;
  recipient?: Address;
  publicInflow: bigint;
  publicOutflow: bigint;
  deadline: bigint;
  inputNotes: ShieldedNoteRecord[];
  outputNotes: OutputNotePlan[];
}

export interface PreparedTransactPayload {
  circuitInput: Record<string, unknown>;
  extData: ExtDataStruct;
  extDataHash: bigint;
  encryptedNotes: [Hex, Hex];
  encryptedNoteBytes: [Uint8Array, Uint8Array];
  root: bigint;
  inputNullifiers: [bigint, bigint];
  outputCommitments: [bigint, bigint];
  dummyInputSpendingKeys: bigint[];
}

export interface VerifiableOutputCheck {
  index: number;
  isDummy: boolean;
  amount: bigint;
  recipientAddress?: string;
  recipientEncPubKey?: Uint8Array;
  recipientOwnerPubKey?: bigint;
  blinding?: bigint;
  memo?: string;
  attachSenderAuth?: boolean;
  commitment: bigint;
  ephPrivKey?: Uint8Array;
  encryptedNote: Uint8Array;
}

/**
 * Mandatory sender pre-submission self-verification before proving or prompting MetaMask:
 * verifies uniform 384-byte ciphertexts, recipient X25519 + sender viewingKey decryption,
 * Poseidon4 commitment equality, Ed25519 sender attribution, and encryptedNotesHash/extDataHash.
 */
export async function verifyPreparedNotes(params: {
  chainId: bigint;
  poolAddress: Address;
  assetId: bigint;
  keys: Pick<ZebracatKeySet, "viewingKey" | "shieldedAddress">;
  outputs: VerifiableOutputCheck[];
  extData: ExtDataStruct;
  extDataHash: bigint;
}): Promise<void> {
  if (params.outputs.length !== 2) {
    throw new Error("Expected exactly 2 output notes");
  }

  for (const out of params.outputs) {
    if (out.encryptedNote.length !== ENCRYPTED_NOTE_LENGTH) {
      throw new Error(
        `Output ${out.index} ciphertext length ${out.encryptedNote.length} !== ${ENCRYPTED_NOTE_LENGTH}`
      );
    }

    if (out.isDummy) {
      continue;
    }

    if (!out.ephPrivKey || !out.recipientEncPubKey || out.recipientOwnerPubKey === undefined || out.blinding === undefined) {
      throw new Error(`Output ${out.index} missing verification metadata`);
    }

    const ctx = {
      chainId: params.chainId,
      poolAddress: params.poolAddress,
      assetId: params.assetId,
      commitment: out.commitment,
    };

    const recView = await decryptNoteWithEphPriv(
      out.encryptedNote,
      ctx,
      out.ephPrivKey,
      out.recipientEncPubKey
    );
    if (!recView || !recView.commitmentValid) {
      throw new Error(`Pre-submission recipient decryption or Poseidon4 check failed on output ${out.index}`);
    }
    if (
      recView.amount !== out.amount ||
      recView.ownerPubKey !== out.recipientOwnerPubKey ||
      recView.blinding !== out.blinding ||
      recView.memo !== (out.memo ?? "")
    ) {
      throw new Error(`Pre-submission recipient payload mismatch on output ${out.index}`);
    }
    if (out.attachSenderAuth) {
      if (recView.senderStatus !== "verified" || recView.senderAddress !== params.keys.shieldedAddress) {
        throw new Error(`Pre-submission Ed25519 senderSig check failed on output ${out.index}`);
      }
    }

    const outView = await decryptNoteForSender(
      out.encryptedNote,
      ctx,
      params.keys.viewingKey
    );
    if (!outView || !outView.commitmentValid || outView.amount !== out.amount) {
      throw new Error(`Pre-submission sender outgoing wrap check failed on output ${out.index}`);
    }
  }

  const noteHexes: [Hex, Hex] = [
    toHex(params.outputs[0].encryptedNote),
    toHex(params.outputs[1].encryptedNote),
  ];
  if (computeEncryptedNotesHash(noteHexes) !== params.extData.encryptedNotesHash) {
    throw new Error("Pre-submission encryptedNotesHash mismatch");
  }
  if (computeExtDataHash(params.extData) !== params.extDataHash) {
    throw new Error("Pre-submission extDataHash mismatch");
  }
}

export async function prepareTransactPayload(
  params: PrepareTransactParams
): Promise<PreparedTransactPayload> {
  const assetId = params.assetId ?? TUSD8_ASSET_ID;
  const recipient = params.recipient ?? zeroAddress;
  if (params.inputNotes.length > 2) {
    throw new Error("At most 2 input notes supported per transaction");
  }
  if (params.outputNotes.length > 2) {
    throw new Error("At most 2 output notes supported per transaction");
  }

  const root = params.tree.root;
  const zeroPath = Array.from({ length: TREE_DEPTH }, () => 0n);

  const inAmount: bigint[] = [];
  const inSpendingKey: bigint[] = [];
  const inBlinding: bigint[] = [];
  const inPathIndices: bigint[] = [];
  const inPathElements: bigint[][] = [];
  const inputNullifiers: bigint[] = [];
  const dummyInputSpendingKeys: bigint[] = [];

  for (let i = 0; i < 2; i++) {
    const note = params.inputNotes[i];
    if (!note || note.amount === 0n) {
      // Fresh independent CSPRNG dummy credentials—never reuse the user's real spendingKey
      let dummySk = randomFieldElement();
      if (dummySk === params.keys.spendingKey) {
        dummySk = (dummySk + 1n) % SNARK_SCALAR_FIELD;
      }
      const dummyBlinding = randomFieldElement();
      const dummyPathIdx = randomPathIndex();
      const { poseidon1 } = await import("poseidon-lite");
      const dummyPub = poseidon1([dummySk]);
      const dummyCm = computeNoteCommitment(0n, assetId, dummyPub, dummyBlinding);
      const dummyNf = computeNoteNullifier(dummyCm, Number(dummyPathIdx), dummySk);

      dummyInputSpendingKeys.push(dummySk);
      inAmount.push(0n);
      inSpendingKey.push(dummySk);
      inBlinding.push(dummyBlinding);
      inPathIndices.push(dummyPathIdx);
      inPathElements.push(zeroPath);
      inputNullifiers.push(dummyNf);
    } else {
      const pathElements = params.tree.getPathElements(note.leafIndex);
      const nf = computeNoteNullifier(note.commitment, note.leafIndex, params.keys.spendingKey);
      inAmount.push(note.amount);
      inSpendingKey.push(params.keys.spendingKey);
      inBlinding.push(note.blinding);
      inPathIndices.push(BigInt(note.leafIndex));
      inPathElements.push(pathElements);
      inputNullifiers.push(nf);
    }
  }

  const outAmount: bigint[] = [];
  const outPubKey: bigint[] = [];
  const outBlinding: bigint[] = [];
  const outputCommitments: bigint[] = [];
  const checks: VerifiableOutputCheck[] = [];

  for (let j = 0; j < 2; j++) {
    const plan = params.outputNotes[j];
    if (!plan || plan.amount === 0n) {
      const dummyPub = randomFieldElement();
      const dummyBlind = randomFieldElement();
      const dummyCm = computeNoteCommitment(0n, assetId, dummyPub, dummyBlind);
      const encryptedNote = await encryptDummyNote(dummyCm);

      outAmount.push(0n);
      outPubKey.push(dummyPub);
      outBlinding.push(dummyBlind);
      outputCommitments.push(dummyCm);
      checks.push({
        index: j,
        isDummy: true,
        amount: 0n,
        commitment: dummyCm,
        encryptedNote,
      });
    } else {
      if (!plan.recipientAddress) {
        throw new Error(`Real output note ${j} requires recipientAddress`);
      }
      const recParts = decodeShieldedAddress(plan.recipientAddress);
      const blinding = plan.blinding ?? randomFieldElement();
      const enc = await encryptNote({
        chainId: params.chainId,
        poolAddress: params.poolAddress,
        assetId,
        amount: plan.amount,
        recipientAddress: plan.recipientAddress,
        blinding,
        senderViewingKey: params.keys.viewingKey,
        memo: plan.memo ?? "",
        senderAuth: plan.attachSenderAuth
          ? {
              senderAddress: params.keys.shieldedAddress,
              authPrivKey: params.keys.authPrivKey,
            }
          : undefined,
      });

      outAmount.push(plan.amount);
      outPubKey.push(recParts.ownerPubKey);
      outBlinding.push(blinding);
      outputCommitments.push(enc.commitment);
      checks.push({
        index: j,
        isDummy: false,
        amount: plan.amount,
        recipientAddress: plan.recipientAddress,
        recipientEncPubKey: recParts.encPubKey,
        recipientOwnerPubKey: recParts.ownerPubKey,
        blinding,
        memo: plan.memo ?? "",
        attachSenderAuth: Boolean(plan.attachSenderAuth),
        commitment: enc.commitment,
        ephPrivKey: enc.ephPrivKey,
        encryptedNote: enc.encryptedNote,
      });
    }
  }

  const encryptedNoteBytes: [Uint8Array, Uint8Array] = [
    checks[0].encryptedNote,
    checks[1].encryptedNote,
  ];
  const encryptedNotes: [Hex, Hex] = [
    toHex(encryptedNoteBytes[0]),
    toHex(encryptedNoteBytes[1]),
  ];

  const extData: ExtDataStruct = {
    recipient,
    publicInflow: params.publicInflow,
    publicOutflow: params.publicOutflow,
    submitter: params.submitter,
    deadline: params.deadline,
    encryptedNotesHash: computeEncryptedNotesHash(encryptedNotes),
  };
  const extDataHash = computeExtDataHash(extData);

  await verifyPreparedNotes({
    chainId: params.chainId,
    poolAddress: params.poolAddress,
    assetId,
    keys: params.keys,
    outputs: checks,
    extData,
    extDataHash,
  });

  const circuitInput: Record<string, unknown> = {
    root: root.toString(),
    publicInflow: params.publicInflow.toString(),
    publicOutflow: params.publicOutflow.toString(),
    assetId: assetId.toString(),
    extDataHash: extDataHash.toString(),
    inputNullifiers: inputNullifiers.map((x) => x.toString()),
    outputCommitments: outputCommitments.map((x) => x.toString()),
    inAmount: inAmount.map((x) => x.toString()),
    inSpendingKey: inSpendingKey.map((x) => x.toString()),
    inBlinding: inBlinding.map((x) => x.toString()),
    inPathIndices: inPathIndices.map((x) => x.toString()),
    inPathElements: inPathElements.map((arr) => arr.map((x) => x.toString())),
    outAmount: outAmount.map((x) => x.toString()),
    outPubKey: outPubKey.map((x) => x.toString()),
    outBlinding: outBlinding.map((x) => x.toString()),
  };

  return {
    circuitInput,
    extData,
    extDataHash,
    encryptedNotes,
    encryptedNoteBytes,
    root,
    inputNullifiers: [inputNullifiers[0], inputNullifiers[1]],
    outputCommitments: [outputCommitments[0], outputCommitments[1]],
    dummyInputSpendingKeys,
  };
}

let workerSeq = 0;

function proveInWorker(
  circuitInput: Record<string, unknown>,
  wasmUrl: string,
  zkeyUrl: string
): Promise<{
  proof: NonNullable<ZkWorkerResponse["proof"]>;
  publicSignals: string[];
}> {
  return new Promise((resolve, reject) => {
    const worker = new Worker(new URL("./zk.worker.ts", import.meta.url), {
      type: "module",
    });
    const id = ++workerSeq;

    worker.onmessage = (event: MessageEvent<ZkWorkerResponse>) => {
      if (event.data.id !== id) return;
      worker.terminate();
      if (event.data.ok && event.data.proof && event.data.publicSignals) {
        resolve({ proof: event.data.proof, publicSignals: event.data.publicSignals });
      } else {
        reject(new Error(event.data.error || "ZK worker failed"));
      }
    };

    worker.onerror = (err) => {
      worker.terminate();
      reject(new Error(err.message || "ZK worker crashed"));
    };

    const req: ZkWorkerRequest = { id, circuitInput, wasmUrl, zkeyUrl };
    worker.postMessage(req);
  });
}

export async function generateTransactProof(
  prepared: PreparedTransactPayload,
  options?: { wasmUrl?: string; zkeyUrl?: string }
): Promise<{ proof: SolidityProofStruct; publicSignals: string[] }> {
  const wasmUrl = options?.wasmUrl ?? DEFAULT_WASM_URL;
  const zkeyUrl = options?.zkeyUrl ?? DEFAULT_ZKEY_URL;

  const { proof: rawProof, publicSignals } =
    typeof Worker !== "undefined"
      ? await proveInWorker(prepared.circuitInput, wasmUrl, zkeyUrl)
      : await (await import("snarkjs")).groth16.fullProve(
          prepared.circuitInput,
          wasmUrl,
          zkeyUrl
        );

  const proof: SolidityProofStruct = {
    pA: [BigInt(rawProof.pi_a[0]), BigInt(rawProof.pi_a[1])],
    pB: [
      [BigInt(rawProof.pi_b[0][1]), BigInt(rawProof.pi_b[0][0])],
      [BigInt(rawProof.pi_b[1][1]), BigInt(rawProof.pi_b[1][0])],
    ],
    pC: [BigInt(rawProof.pi_c[0]), BigInt(rawProof.pi_c[1])],
    root: prepared.root,
    publicInflow: prepared.extData.publicInflow,
    publicOutflow: prepared.extData.publicOutflow,
    extDataHash: prepared.extDataHash,
    inputNullifiers: [
      bigintToBytes32Hex(prepared.inputNullifiers[0]),
      bigintToBytes32Hex(prepared.inputNullifiers[1]),
    ],
    outputCommitments: [
      bigintToBytes32Hex(prepared.outputCommitments[0]),
      bigintToBytes32Hex(prepared.outputCommitments[1]),
    ],
  };

  return { proof, publicSignals };
}
