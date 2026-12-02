import crypto from "node:crypto";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { poseidon1, poseidon2, poseidon3, poseidon4 } from "poseidon-lite";
import * as snarkjs from "snarkjs";
import {
  encodeAbiParameters,
  keccak256,
  padHex,
  toHex,
  type Address,
  type Hex,
} from "viem";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
export const REPO_ROOT = path.resolve(__dirname, "../..");

export type PoseidonVectors = {
  snarkScalarField: string;
  zeroValue: string;
  tusd8AssetId: string;
  treeDepth: number;
  merkleZeros: string[];
  emptyTreeRoot: string;
};

export function loadPoseidonVectors(): PoseidonVectors {
  const vectorsPath = path.join(REPO_ROOT, "circuits", "vectors", "poseidon_vectors.json");
  return JSON.parse(fs.readFileSync(vectorsPath, "utf8")) as PoseidonVectors;
}

const VECTORS = loadPoseidonVectors();
export const SNARK_SCALAR_FIELD = BigInt(VECTORS.snarkScalarField);
export const ZERO_VALUE = BigInt(VECTORS.zeroValue);
export const TREE_DEPTH = VECTORS.treeDepth;
export const MERKLE_ZEROS = VECTORS.merkleZeros.map(BigInt);
export const EMPTY_TREE_ROOT = BigInt(VECTORS.emptyTreeRoot);
export const ENCRYPTED_NOTE_LENGTH = 384;

export function getCircuitArtifactPaths(): { wasmPath: string; zkeyPath: string } {
  const buildWasm = path.join(REPO_ROOT, "circuits", "build", "transact_js", "transact.wasm");
  const webWasm = path.join(REPO_ROOT, "web", "public", "zk", "transact.wasm");
  const wasmPath = fs.existsSync(buildWasm) ? buildWasm : webWasm;

  const webZkey = path.join(REPO_ROOT, "web", "public", "zk", "transact_final.zkey");
  const buildZkey = path.join(REPO_ROOT, "circuits", "build", "transact_final.zkey");
  const zkeyPath = fs.existsSync(webZkey) ? webZkey : buildZkey;

  if (!fs.existsSync(wasmPath)) {
    throw new Error(`Missing circuit wasm artifact at ${wasmPath}`);
  }
  if (!fs.existsSync(zkeyPath)) {
    throw new Error(`Missing circuit zkey artifact at ${zkeyPath}`);
  }
  return { wasmPath, zkeyPath };
}

export function randomFieldElement(): bigint {
  const buf = crypto.randomBytes(32);
  let val = 0n;
  for (const byte of buf) {
    val = (val << 8n) | BigInt(byte);
  }
  return val % SNARK_SCALAR_FIELD;
}

export function randomPathIndex(): bigint {
  const buf = crypto.randomBytes(4);
  const val = buf.readUInt32BE(0) & ((1 << TREE_DEPTH) - 1);
  return BigInt(val);
}

export function randomPaddedNoteHex(length = ENCRYPTED_NOTE_LENGTH): Hex {
  return toHex(crypto.randomBytes(length));
}

export function bigintToBytes32(val: bigint): Hex {
  return padHex(toHex(val), { size: 32 });
}

export function computeOwnerPubKey(spendingKey: bigint): bigint {
  return poseidon1([spendingKey]);
}

export function computeCommitment(
  amount: bigint,
  assetId: bigint,
  ownerPubKey: bigint,
  blinding: bigint
): bigint {
  return poseidon4([amount, assetId, ownerPubKey, blinding]);
}

export function computeNullifier(
  commitment: bigint,
  leafIndex: bigint,
  spendingKey: bigint
): bigint {
  return poseidon3([commitment, leafIndex, spendingKey]);
}

export class PoseidonMerkleTree {
  readonly depth: number;
  readonly zeros: bigint[];
  private layers: bigint[][];

  constructor(depth = TREE_DEPTH, zeros = MERKLE_ZEROS) {
    this.depth = depth;
    this.zeros = zeros;
    this.layers = Array.from({ length: depth + 1 }, () => []);
    let cur = zeros[0];
    for (let l = 1; l < depth; l++) {
      cur = poseidon2([cur, cur]);
    }
    this.layers[depth] = [poseidon2([cur, cur])];
  }

  get nextIndex(): number {
    return this.layers[0].length;
  }

  get root(): bigint {
    return this.layers[this.depth][0];
  }

  insert(leaf: bigint): number {
    const idx = this.layers[0].length;
    if (idx >= 1 << this.depth) {
      throw new Error("Merkle tree is full");
    }
    this.layers[0].push(leaf);
    let curIdx = idx;
    let curHash = leaf;
    for (let level = 0; level < this.depth; level++) {
      const isRight = (curIdx & 1) === 1;
      const siblingIdx = isRight ? curIdx - 1 : curIdx + 1;
      const sibling =
        siblingIdx < this.layers[level].length
          ? this.layers[level][siblingIdx]
          : this.zeros[level];
      const left = isRight ? sibling : curHash;
      const right = isRight ? curHash : sibling;
      curHash = poseidon2([left, right]);
      curIdx >>= 1;
      if (curIdx < this.layers[level + 1].length) {
        this.layers[level + 1][curIdx] = curHash;
      } else {
        this.layers[level + 1].push(curHash);
      }
    }
    return idx;
  }

  insertPair(leaf0: bigint, leaf1: bigint): number {
    const firstIdx = this.insert(leaf0);
    this.insert(leaf1);
    return firstIdx;
  }

  getPathElements(leafIndex: number): bigint[] {
    if (leafIndex < 0 || leafIndex >= this.layers[0].length) {
      throw new Error(`Leaf index ${leafIndex} out of range`);
    }
    const pathElements: bigint[] = [];
    let curIdx = leafIndex;
    for (let level = 0; level < this.depth; level++) {
      const siblingIdx = (curIdx ^ 1) >>> 0;
      const sibling =
        siblingIdx < this.layers[level].length
          ? this.layers[level][siblingIdx]
          : this.zeros[level];
      pathElements.push(sibling);
      curIdx >>= 1;
    }
    return pathElements;
  }
}

export type ExtDataStruct = {
  recipient: Address;
  publicInflow: bigint;
  publicOutflow: bigint;
  submitter: Address;
  deadline: bigint;
  encryptedNotesHash: Hex;
};

export type ProofStruct = {
  pA: [bigint, bigint];
  pB: [[bigint, bigint], [bigint, bigint]];
  pC: [bigint, bigint];
  root: bigint;
  publicInflow: bigint;
  publicOutflow: bigint;
  extDataHash: bigint;
  inputNullifiers: [Hex, Hex];
  outputCommitments: [Hex, Hex];
};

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

export type InputNoteSpec =
  | { isDummy: true }
  | {
      isDummy: false;
      amount: bigint;
      spendingKey: bigint;
      blinding: bigint;
      leafIndex: number;
      pathElements: bigint[];
    };

export type OutputNoteSpec = {
  amount: bigint;
  ownerPubKey: bigint;
  blinding: bigint;
};

export async function proveTransact(params: {
  root: bigint;
  assetId: bigint;
  recipient: Address;
  submitter: Address;
  publicInflow: bigint;
  publicOutflow: bigint;
  deadline: bigint;
  inNotes: [InputNoteSpec, InputNoteSpec];
  outNotes: [OutputNoteSpec, OutputNoteSpec];
  encryptedNotes?: [Hex, Hex];
}): Promise<{
  proof: ProofStruct;
  extData: ExtDataStruct;
  encryptedNotes: [Hex, Hex];
  publicSignals: string[];
  inputNullifiersBigInt: [bigint, bigint];
  outputCommitmentsBigInt: [bigint, bigint];
}> {
  const encryptedNotes: [Hex, Hex] = params.encryptedNotes ?? [
    randomPaddedNoteHex(),
    randomPaddedNoteHex(),
  ];
  const encryptedNotesHash = computeEncryptedNotesHash(encryptedNotes);
  const extData: ExtDataStruct = {
    recipient: params.recipient,
    publicInflow: params.publicInflow,
    publicOutflow: params.publicOutflow,
    submitter: params.submitter,
    deadline: params.deadline,
    encryptedNotesHash,
  };
  const extDataHash = computeExtDataHash(extData);
  const zeroPath = Array.from({ length: TREE_DEPTH }, () => 0n);

  const inAmount: bigint[] = [];
  const inSpendingKey: bigint[] = [];
  const inBlinding: bigint[] = [];
  const inPathIndices: bigint[] = [];
  const inPathElements: bigint[][] = [];
  const inputNullifiersBigInt: bigint[] = [];

  for (const spec of params.inNotes) {
    if (spec.isDummy) {
      const sk = randomFieldElement();
      const bl = randomFieldElement();
      const pi = randomPathIndex();
      const pk = computeOwnerPubKey(sk);
      const cm = computeCommitment(0n, params.assetId, pk, bl);
      const nf = computeNullifier(cm, pi, sk);
      inAmount.push(0n);
      inSpendingKey.push(sk);
      inBlinding.push(bl);
      inPathIndices.push(pi);
      inPathElements.push(zeroPath);
      inputNullifiersBigInt.push(nf);
    } else {
      const pk = computeOwnerPubKey(spec.spendingKey);
      const cm = computeCommitment(spec.amount, params.assetId, pk, spec.blinding);
      const pi = BigInt(spec.leafIndex);
      const nf = computeNullifier(cm, pi, spec.spendingKey);
      inAmount.push(spec.amount);
      inSpendingKey.push(spec.spendingKey);
      inBlinding.push(spec.blinding);
      inPathIndices.push(pi);
      inPathElements.push(spec.pathElements);
      inputNullifiersBigInt.push(nf);
    }
  }

  const outAmount: bigint[] = [];
  const outPubKey: bigint[] = [];
  const outBlinding: bigint[] = [];
  const outputCommitmentsBigInt: bigint[] = [];

  for (const out of params.outNotes) {
    const cm = computeCommitment(out.amount, params.assetId, out.ownerPubKey, out.blinding);
    outAmount.push(out.amount);
    outPubKey.push(out.ownerPubKey);
    outBlinding.push(out.blinding);
    outputCommitmentsBigInt.push(cm);
  }

  const circuitInput = {
    root: params.root.toString(),
    publicInflow: params.publicInflow.toString(),
    publicOutflow: params.publicOutflow.toString(),
    assetId: params.assetId.toString(),
    extDataHash: extDataHash.toString(),
    inputNullifiers: inputNullifiersBigInt.map((x) => x.toString()),
    outputCommitments: outputCommitmentsBigInt.map((x) => x.toString()),
    inAmount: inAmount.map((x) => x.toString()),
    inSpendingKey: inSpendingKey.map((x) => x.toString()),
    inBlinding: inBlinding.map((x) => x.toString()),
    inPathIndices: inPathIndices.map((x) => x.toString()),
    inPathElements: inPathElements.map((arr) => arr.map((x) => x.toString())),
    outAmount: outAmount.map((x) => x.toString()),
    outPubKey: outPubKey.map((x) => x.toString()),
    outBlinding: outBlinding.map((x) => x.toString()),
  };

  const { wasmPath, zkeyPath } = getCircuitArtifactPaths();
  const { proof: rawProof, publicSignals } = await snarkjs.groth16.fullProve(
    circuitInput,
    wasmPath,
    zkeyPath
  );

  // Swap G2 coordinates for EVM ecPairing precompile
  const proof: ProofStruct = {
    pA: [BigInt(rawProof.pi_a[0]), BigInt(rawProof.pi_a[1])],
    pB: [
      [BigInt(rawProof.pi_b[0][1]), BigInt(rawProof.pi_b[0][0])],
      [BigInt(rawProof.pi_b[1][1]), BigInt(rawProof.pi_b[1][0])],
    ],
    pC: [BigInt(rawProof.pi_c[0]), BigInt(rawProof.pi_c[1])],
    root: params.root,
    publicInflow: params.publicInflow,
    publicOutflow: params.publicOutflow,
    extDataHash,
    inputNullifiers: [
      bigintToBytes32(inputNullifiersBigInt[0]),
      bigintToBytes32(inputNullifiersBigInt[1]),
    ],
    outputCommitments: [
      bigintToBytes32(outputCommitmentsBigInt[0]),
      bigintToBytes32(outputCommitmentsBigInt[1]),
    ],
  };

  return {
    proof,
    extData,
    encryptedNotes,
    publicSignals,
    inputNullifiersBigInt: [inputNullifiersBigInt[0], inputNullifiersBigInt[1]],
    outputCommitmentsBigInt: [outputCommitmentsBigInt[0], outputCommitmentsBigInt[1]],
  };
}

export async function terminateSnarkCurve(): Promise<void> {
  await (globalThis as { curve_bn128?: { terminate(): Promise<void> } }).curve_bn128?.terminate();
}
