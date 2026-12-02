import assert from "node:assert/strict";
import crypto from "node:crypto";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { poseidon1, poseidon2, poseidon3, poseidon4 } from "poseidon-lite";
import * as snarkjs from "snarkjs";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const CIRCUITS_ROOT = path.resolve(__dirname, "..");

type PoseidonVectors = {
  snarkScalarField: string;
  zeroValue: string;
  tusd8AssetId: string;
  treeDepth: number;
  merkleZeros: string[];
  emptyTreeRoot: string;
};

const vectors: PoseidonVectors = JSON.parse(
  fs.readFileSync(path.join(CIRCUITS_ROOT, "vectors", "poseidon_vectors.json"), "utf8")
);

const SNARK_SCALAR_FIELD = BigInt(vectors.snarkScalarField);
const TUSD8_ASSET_ID = BigInt(vectors.tusd8AssetId);
const TREE_DEPTH = vectors.treeDepth;
const MERKLE_ZEROS = vectors.merkleZeros.map(BigInt);
const EMPTY_TREE_ROOT = BigInt(vectors.emptyTreeRoot);

const WASM_PATH = path.join(CIRCUITS_ROOT, "build", "transact_js", "transact.wasm");
const ZKEY_PATH = path.join(CIRCUITS_ROOT, "build", "transact_final.zkey");
const VKEY_PATH = path.join(CIRCUITS_ROOT, "build", "verification_key.json");

function randomFieldElement(): bigint {
  // 256-bit CSPRNG reduced mod SNARK_SCALAR_FIELD (32 bytes; test helper)
  const buf = crypto.randomBytes(32);
  let val = 0n;
  for (const byte of buf) {
    val = (val << 8n) | BigInt(byte);
  }
  return val % SNARK_SCALAR_FIELD;
}

function randomPathIndex(): bigint {
  const buf = crypto.randomBytes(4);
  const val = buf.readUInt32BE(0) & ((1 << TREE_DEPTH) - 1);
  return BigInt(val);
}

class PoseidonMerkleTree {
  readonly depth: number;
  readonly zeros: bigint[];
  private layers: bigint[][];

  constructor(depth: number, zeros: bigint[]) {
    this.depth = depth;
    this.zeros = zeros;
    this.layers = Array.from({ length: depth + 1 }, () => []);
    // Precompute empty root at top layer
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

type InputNoteSpec =
  | {
      isDummy: true;
      spendingKey?: bigint;
      blinding?: bigint;
      pathIndex?: bigint;
    }
  | {
      isDummy: false;
      amount: bigint;
      spendingKey: bigint;
      blinding: bigint;
      leafIndex: number;
      pathElements: bigint[];
      commitmentAssetId?: bigint;
    };

type OutputNoteSpec = {
  amount: bigint;
  ownerPubKey: bigint;
  blinding: bigint;
  commitmentAssetId?: bigint;
};

type CircuitBuildResult = {
  inputs: Record<string, unknown>;
  expectedPublicSignals: bigint[];
  inputNullifiers: [bigint, bigint];
  outputCommitments: [bigint, bigint];
};

function buildTransactInputs(params: {
  root: bigint;
  publicInflow: bigint;
  publicOutflow: bigint;
  assetId?: bigint;
  extDataHash: bigint;
  inNotes: [InputNoteSpec, InputNoteSpec];
  outNotes: [OutputNoteSpec, OutputNoteSpec];
}): CircuitBuildResult {
  const assetId = params.assetId ?? TUSD8_ASSET_ID;
  const zeroPath = Array.from({ length: TREE_DEPTH }, () => 0n);

  const inAmount: bigint[] = [];
  const inSpendingKey: bigint[] = [];
  const inBlinding: bigint[] = [];
  const inPathIndices: bigint[] = [];
  const inPathElements: bigint[][] = [];
  const inputNullifiers: bigint[] = [];

  for (const spec of params.inNotes) {
    if (spec.isDummy) {
      const sk = spec.spendingKey ?? randomFieldElement();
      const bl = spec.blinding ?? randomFieldElement();
      const pi = spec.pathIndex ?? randomPathIndex();
      const pk = poseidon1([sk]);
      const cm = poseidon4([0n, assetId, pk, bl]);
      const nf = poseidon3([cm, pi, sk]);

      inAmount.push(0n);
      inSpendingKey.push(sk);
      inBlinding.push(bl);
      inPathIndices.push(pi);
      inPathElements.push(zeroPath);
      inputNullifiers.push(nf);
    } else {
      const pk = poseidon1([spec.spendingKey]);
      const cmAsset = spec.commitmentAssetId ?? assetId;
      const cm = poseidon4([spec.amount, cmAsset, pk, spec.blinding]);
      const pi = BigInt(spec.leafIndex);
      const nf = poseidon3([cm, pi, spec.spendingKey]);

      inAmount.push(spec.amount);
      inSpendingKey.push(spec.spendingKey);
      inBlinding.push(spec.blinding);
      inPathIndices.push(pi);
      inPathElements.push(spec.pathElements);
      inputNullifiers.push(nf);
    }
  }

  const outAmount: bigint[] = [];
  const outPubKey: bigint[] = [];
  const outBlinding: bigint[] = [];
  const outputCommitments: bigint[] = [];

  for (const out of params.outNotes) {
    const cmAsset = out.commitmentAssetId ?? assetId;
    const cm = poseidon4([out.amount, cmAsset, out.ownerPubKey, out.blinding]);
    outAmount.push(out.amount);
    outPubKey.push(out.ownerPubKey);
    outBlinding.push(out.blinding);
    outputCommitments.push(cm);
  }

  const expectedPublicSignals = [
    params.root,
    params.publicInflow,
    params.publicOutflow,
    assetId,
    params.extDataHash,
    inputNullifiers[0],
    inputNullifiers[1],
    outputCommitments[0],
    outputCommitments[1],
  ];

  return {
    inputs: {
      root: params.root.toString(),
      publicInflow: params.publicInflow.toString(),
      publicOutflow: params.publicOutflow.toString(),
      assetId: assetId.toString(),
      extDataHash: params.extDataHash.toString(),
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
    },
    expectedPublicSignals,
    inputNullifiers: [inputNullifiers[0], inputNullifiers[1]],
    outputCommitments: [outputCommitments[0], outputCommitments[1]],
  };
}

async function expectProveFails(label: string, inputs: Record<string, unknown>): Promise<void> {
  let succeeded = false;
  try {
    await snarkjs.groth16.fullProve(inputs, WASM_PATH, ZKEY_PATH);
    succeeded = true;
  } catch (err) {
    const msg = (err as Error).message || String(err);
    assert.ok(
      msg.includes("Assert Failed") || msg.includes("Error in template") || msg.includes("doesn't match"),
      `${label}: unexpected non-constraint error: ${msg}`
    );
  }
  assert.equal(succeeded, false, `${label}: expected proof generation to fail, but it succeeded`);
}

function assertPublicSignalsMatch(actual: string[], expected: bigint[], label: string): void {
  assert.equal(actual.length, 9, `${label}: expected 9 public signals, got ${actual.length}`);
  for (let i = 0; i < 9; i++) {
    assert.equal(
      BigInt(actual[i]),
      expected[i],
      `${label}: publicSignals[${i}] mismatch (got ${actual[i]}, expected ${expected[i]})`
    );
  }
}

async function main() {
  try {
    const vKey: snarkjs.VerificationKey = JSON.parse(fs.readFileSync(VKEY_PATH, "utf8"));
    assert.equal(vKey.nPublic, 9, "Verification key must have exactly 9 public signals");

    const tree = new PoseidonMerkleTree(TREE_DEPTH, MERKLE_ZEROS);
    assert.equal(tree.root, EMPTY_TREE_ROOT, "Initial Merkle root must match poseidon_vectors emptyTreeRoot");

    const aliceSpendingKey = randomFieldElement();
    const alicePubKey = poseidon1([aliceSpendingKey]);
    const bobSpendingKey = randomFieldElement();
    const bobPubKey = poseidon1([bobSpendingKey]);
    const extDataHash = randomFieldElement();

    // 1. Positive: Shield 100 tUSD8 (in=[0,0], inflow=100, out=[100, 0])
    console.log("1. Testing Shield (100 tUSD8)...");
    const shieldOutBlinding = randomFieldElement();
    const shieldBuild = buildTransactInputs({
      root: tree.root,
      publicInflow: 100_000_000n,
      publicOutflow: 0n,
      extDataHash,
      inNotes: [{ isDummy: true }, { isDummy: true }],
      outNotes: [
        { amount: 100_000_000n, ownerPubKey: alicePubKey, blinding: shieldOutBlinding },
        { amount: 0n, ownerPubKey: randomFieldElement(), blinding: randomFieldElement() },
      ],
    });
    const shieldProof = await snarkjs.groth16.fullProve(shieldBuild.inputs, WASM_PATH, ZKEY_PATH);
    assertPublicSignalsMatch(shieldProof.publicSignals, shieldBuild.expectedPublicSignals, "Shield");
    assert.equal(
      await snarkjs.groth16.verify(vKey, shieldProof.publicSignals, shieldProof.proof),
      true,
      "Shield Groth16 verify failed"
    );
    const aliceLeaf0 = tree.insert(shieldBuild.outputCommitments[0]);
    tree.insert(shieldBuild.outputCommitments[1]);

    // 2. Positive: Private Transfer (1-in + 1-dummy -> 2-out: 50 to Bob, 50 change to Alice)
    console.log("2. Testing Private Transfer (1 real + 1 dummy -> 50 Bob, 50 Alice)...");
    const bobNoteBlinding = randomFieldElement();
    const aliceChangeBlinding = randomFieldElement();
    const transferBuild = buildTransactInputs({
      root: tree.root,
      publicInflow: 0n,
      publicOutflow: 0n,
      extDataHash,
      inNotes: [
        {
          isDummy: false,
          amount: 100_000_000n,
          spendingKey: aliceSpendingKey,
          blinding: shieldOutBlinding,
          leafIndex: aliceLeaf0,
          pathElements: tree.getPathElements(aliceLeaf0),
        },
        { isDummy: true },
      ],
      outNotes: [
        { amount: 50_000_000n, ownerPubKey: bobPubKey, blinding: bobNoteBlinding },
        { amount: 50_000_000n, ownerPubKey: alicePubKey, blinding: aliceChangeBlinding },
      ],
    });
    const transferProof = await snarkjs.groth16.fullProve(transferBuild.inputs, WASM_PATH, ZKEY_PATH);
    assertPublicSignalsMatch(transferProof.publicSignals, transferBuild.expectedPublicSignals, "Transfer 1-in");
    assert.equal(
      await snarkjs.groth16.verify(vKey, transferProof.publicSignals, transferProof.proof),
      true,
      "Transfer 1-in Groth16 verify failed"
    );
    const bobLeaf = tree.insert(transferBuild.outputCommitments[0]);
    const aliceLeaf1 = tree.insert(transferBuild.outputCommitments[1]);

    // 3. Positive: Private Transfer (2 real inputs -> 2 outputs consolidation)
    // Shield 25 more for Bob, then consolidate Bob's 50 + 25 -> 75
    console.log("3. Testing Private Transfer (2 real inputs consolidation)...");
    const bobShield2Blinding = randomFieldElement();
    const shield2Build = buildTransactInputs({
      root: tree.root,
      publicInflow: 25_000_000n,
      publicOutflow: 0n,
      extDataHash,
      inNotes: [{ isDummy: true }, { isDummy: true }],
      outNotes: [
        { amount: 25_000_000n, ownerPubKey: bobPubKey, blinding: bobShield2Blinding },
        { amount: 0n, ownerPubKey: randomFieldElement(), blinding: randomFieldElement() },
      ],
    });
    const shield2Proof = await snarkjs.groth16.fullProve(shield2Build.inputs, WASM_PATH, ZKEY_PATH);
    assert.equal(
      await snarkjs.groth16.verify(vKey, shield2Proof.publicSignals, shield2Proof.proof),
      true,
      "Shield 2 Groth16 verify failed"
    );
    const bobLeaf2 = tree.insert(shield2Build.outputCommitments[0]);
    tree.insert(shield2Build.outputCommitments[1]);

    const bobMergedBlinding = randomFieldElement();
    const mergeBuild = buildTransactInputs({
      root: tree.root,
      publicInflow: 0n,
      publicOutflow: 0n,
      extDataHash,
      inNotes: [
        {
          isDummy: false,
          amount: 50_000_000n,
          spendingKey: bobSpendingKey,
          blinding: bobNoteBlinding,
          leafIndex: bobLeaf,
          pathElements: tree.getPathElements(bobLeaf),
        },
        {
          isDummy: false,
          amount: 25_000_000n,
          spendingKey: bobSpendingKey,
          blinding: bobShield2Blinding,
          leafIndex: bobLeaf2,
          pathElements: tree.getPathElements(bobLeaf2),
        },
      ],
      outNotes: [
        { amount: 75_000_000n, ownerPubKey: bobPubKey, blinding: bobMergedBlinding },
        { amount: 0n, ownerPubKey: randomFieldElement(), blinding: randomFieldElement() },
      ],
    });
    const mergeProof = await snarkjs.groth16.fullProve(mergeBuild.inputs, WASM_PATH, ZKEY_PATH);
    assertPublicSignalsMatch(mergeProof.publicSignals, mergeBuild.expectedPublicSignals, "Transfer 2-real-in");
    assert.equal(
      await snarkjs.groth16.verify(vKey, mergeProof.publicSignals, mergeProof.proof),
      true,
      "Transfer 2-real-in Groth16 verify failed"
    );
    const bobMergedLeaf = tree.insert(mergeBuild.outputCommitments[0]);
    tree.insert(mergeBuild.outputCommitments[1]);

    // 4. Positive: Unshield 50 tUSD8 (Alice's 50 change note -> publicOutflow=50)
    console.log("4. Testing Unshield (50 tUSD8)...");
    const unshieldBuild = buildTransactInputs({
      root: tree.root,
      publicInflow: 0n,
      publicOutflow: 50_000_000n,
      extDataHash,
      inNotes: [
        {
          isDummy: false,
          amount: 50_000_000n,
          spendingKey: aliceSpendingKey,
          blinding: aliceChangeBlinding,
          leafIndex: aliceLeaf1,
          pathElements: tree.getPathElements(aliceLeaf1),
        },
        { isDummy: true },
      ],
      outNotes: [
        { amount: 0n, ownerPubKey: randomFieldElement(), blinding: randomFieldElement() },
        { amount: 0n, ownerPubKey: randomFieldElement(), blinding: randomFieldElement() },
      ],
    });
    const unshieldProof = await snarkjs.groth16.fullProve(unshieldBuild.inputs, WASM_PATH, ZKEY_PATH);
    assertPublicSignalsMatch(unshieldProof.publicSignals, unshieldBuild.expectedPublicSignals, "Unshield");
    assert.equal(
      await snarkjs.groth16.verify(vKey, unshieldProof.publicSignals, unshieldProof.proof),
      true,
      "Unshield Groth16 verify failed"
    );

    // 5. Negative: Value conservation mismatch
    console.log("5. Testing value conservation mismatch rejection...");
    const badConservation = buildTransactInputs({
      root: tree.root,
      publicInflow: 100_000_000n,
      publicOutflow: 0n,
      extDataHash,
      inNotes: [{ isDummy: true }, { isDummy: true }],
      outNotes: [
        { amount: 100_000_001n, ownerPubKey: alicePubKey, blinding: randomFieldElement() },
        { amount: 0n, ownerPubKey: randomFieldElement(), blinding: randomFieldElement() },
      ],
    });
    await expectProveFails("Conservation mismatch", badConservation.inputs);

    // 6. Negative: assetId mismatch in commitment
    console.log("6. Testing assetId mismatch rejection...");
    const badAsset = buildTransactInputs({
      root: tree.root,
      publicInflow: 10_000_000n,
      publicOutflow: 0n,
      extDataHash,
      inNotes: [{ isDummy: true }, { isDummy: true }],
      outNotes: [
        {
          amount: 10_000_000n,
          ownerPubKey: alicePubKey,
          blinding: randomFieldElement(),
          commitmentAssetId: TUSD8_ASSET_ID + 1n,
        },
        { amount: 0n, ownerPubKey: randomFieldElement(), blinding: randomFieldElement() },
      ],
    });
    await expectProveFails("assetId mismatch", badAsset.inputs);

    // 7. Negative: Simultaneous publicInflow > 0 and publicOutflow > 0 (even when sum balances)
    console.log("7. Testing simultaneous publicInflow & publicOutflow rejection...");
    const badBothFlows = buildTransactInputs({
      root: tree.root,
      publicInflow: 10_000_000n,
      publicOutflow: 10_000_000n,
      extDataHash,
      inNotes: [{ isDummy: true }, { isDummy: true }],
      outNotes: [
        { amount: 0n, ownerPubKey: randomFieldElement(), blinding: randomFieldElement() },
        { amount: 0n, ownerPubKey: randomFieldElement(), blinding: randomFieldElement() },
      ],
    });
    await expectProveFails("Simultaneous inflow+outflow", badBothFlows.inputs);

    // 8. Negative: 64-bit overflow and field-wrap underflow
    console.log("8. Testing 64-bit overflow and field-wrap underflow rejection...");
    const badOverflow = buildTransactInputs({
      root: tree.root,
      publicInflow: 1n << 64n,
      publicOutflow: 0n,
      extDataHash,
      inNotes: [{ isDummy: true }, { isDummy: true }],
      outNotes: [
        { amount: 1n << 64n, ownerPubKey: alicePubKey, blinding: randomFieldElement() },
        { amount: 0n, ownerPubKey: randomFieldElement(), blinding: randomFieldElement() },
      ],
    });
    await expectProveFails("64-bit overflow", badOverflow.inputs);

    const badFieldWrap = buildTransactInputs({
      root: tree.root,
      publicInflow: SNARK_SCALAR_FIELD - 1n,
      publicOutflow: 0n,
      extDataHash,
      inNotes: [{ isDummy: true }, { isDummy: true }],
      outNotes: [
        { amount: 0n, ownerPubKey: randomFieldElement(), blinding: randomFieldElement() },
        { amount: 0n, ownerPubKey: randomFieldElement(), blinding: randomFieldElement() },
      ],
    });
    await expectProveFails("Field-wrap underflow", badFieldWrap.inputs);

    // 9. Negative: extDataHash tampering must fail Groth16 verification
    console.log("9. Testing extDataHash tampering rejection...");
    const tamperedSignals = [...shieldProof.publicSignals];
    tamperedSignals[4] = ((BigInt(tamperedSignals[4]) + 1n) % SNARK_SCALAR_FIELD).toString();
    const tamperedVerified = await snarkjs.groth16.verify(vKey, tamperedSignals, shieldProof.proof);
    assert.equal(tamperedVerified, false, "Tampered extDataHash must fail Groth16 verification");

    // 10. Negative: Invalid Merkle root or wrong spending key on non-zero input
    console.log("10. Testing invalid Merkle root & wrong spending key rejection...");
    const badRoot = buildTransactInputs({
      root: (tree.root + 1n) % SNARK_SCALAR_FIELD,
      publicInflow: 0n,
      publicOutflow: 75_000_000n,
      extDataHash,
      inNotes: [
        {
          isDummy: false,
          amount: 75_000_000n,
          spendingKey: bobSpendingKey,
          blinding: bobMergedBlinding,
          leafIndex: bobMergedLeaf,
          pathElements: tree.getPathElements(bobMergedLeaf),
        },
        { isDummy: true },
      ],
      outNotes: [
        { amount: 0n, ownerPubKey: randomFieldElement(), blinding: randomFieldElement() },
        { amount: 0n, ownerPubKey: randomFieldElement(), blinding: randomFieldElement() },
      ],
    });
    await expectProveFails("Invalid Merkle root on non-zero input", badRoot.inputs);

    const wrongKey = buildTransactInputs({
      root: tree.root,
      publicInflow: 0n,
      publicOutflow: 75_000_000n,
      extDataHash,
      inNotes: [
        {
          isDummy: false,
          amount: 75_000_000n,
          spendingKey: aliceSpendingKey, // wrong key for Bob's note
          blinding: bobMergedBlinding,
          leafIndex: bobMergedLeaf,
          pathElements: tree.getPathElements(bobMergedLeaf),
        },
        { isDummy: true },
      ],
      outNotes: [
        { amount: 0n, ownerPubKey: randomFieldElement(), blinding: randomFieldElement() },
        { amount: 0n, ownerPubKey: randomFieldElement(), blinding: randomFieldElement() },
      ],
    });
    await expectProveFails("Wrong spending key on non-zero input", wrongKey.inputs);

    // 11. Positive: Repeated dummy-input nullifier uniqueness
    console.log("11. Testing repeated dummy-input nullifier uniqueness...");
    const dummyNullifiers = new Set<bigint>();
    for (let run = 0; run < 2; run++) {
      const dummyRun = buildTransactInputs({
        root: tree.root,
        publicInflow: 1_000_000n,
        publicOutflow: 0n,
        extDataHash,
        inNotes: [{ isDummy: true }, { isDummy: true }],
        outNotes: [
          { amount: 1_000_000n, ownerPubKey: alicePubKey, blinding: randomFieldElement() },
          { amount: 0n, ownerPubKey: randomFieldElement(), blinding: randomFieldElement() },
        ],
      });
      const res = await snarkjs.groth16.fullProve(dummyRun.inputs, WASM_PATH, ZKEY_PATH);
      assert.equal(await snarkjs.groth16.verify(vKey, res.publicSignals, res.proof), true);
      const nf0 = BigInt(res.publicSignals[5]);
      const nf1 = BigInt(res.publicSignals[6]);
      assert.notEqual(nf0, nf1, "Same-tx dummy nullifiers must differ");
      dummyNullifiers.add(nf0);
      dummyNullifiers.add(nf1);
    }
    assert.equal(dummyNullifiers.size, 4, "All 4 dummy nullifiers across 2 Shields must be unique");

    console.log("\nAll 11 circuit test suites passed!");
  } finally {
    await (globalThis as { curve_bn128?: { terminate(): Promise<void> } }).curve_bn128?.terminate();
  }
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
