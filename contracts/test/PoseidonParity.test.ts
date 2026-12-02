import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import test from "node:test";
import { fileURLToPath } from "node:url";
import { buildPoseidon } from "circomlibjs";
import { network } from "hardhat";
import { poseidon1, poseidon2, poseidon3, poseidon4 } from "poseidon-lite";
import poseidonSolidity from "poseidon-solidity";

const { PoseidonT3 } = poseidonSolidity;

type VectorEntry = {
  inputs: string[];
  output: string;
};

type PoseidonVectors = {
  snarkScalarField: string;
  zeroValue: string;
  tusd8AssetId: string;
  treeDepth: number;
  poseidon1: VectorEntry[];
  poseidon2: VectorEntry[];
  poseidon3: VectorEntry[];
  poseidon4: VectorEntry[];
  merkleZeros: string[];
  emptyTreeRoot: string;
};

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const vectorsPath = path.resolve(__dirname, "../../circuits/vectors/poseidon_vectors.json");
const vectors: PoseidonVectors = JSON.parse(fs.readFileSync(vectorsPath, "utf8"));

test("Cross-language Poseidon1..4 and Solidity PoseidonT3 parity", async () => {
  const { viem } = await network.create();
  const publicClient = await viem.getPublicClient();
  const [deployer] = await viem.getWalletClients();
  const deployHash = await deployer.deployContract({
    abi: [],
    bytecode: PoseidonT3.bytecode as `0x${string}`,
  });
  const receipt = await publicClient.waitForTransactionReceipt({ hash: deployHash });
  assert.ok(receipt.contractAddress, "PoseidonT3 deployment failed");

  const harness = await viem.deployContract("PoseidonT3Harness", [], {
    libraries: {
      "npm/poseidon-solidity@0.0.5/PoseidonT3.sol:PoseidonT3": receipt.contractAddress,
    },
  });

  // 1. ZERO_VALUE parity
  const solZero = await harness.read.ZERO_VALUE();
  assert.equal(solZero, BigInt(vectors.zeroValue), "ZERO_VALUE mismatch");

  // 2. Solidity PoseidonT3.hash([a, b]) == Circom == circomlibjs == poseidon-lite
  const cjs = await buildPoseidon();
  const cjsHash = (vals: bigint[]) => BigInt(cjs.F.toObject(cjs(vals)));

  for (const v of vectors.poseidon1) {
    const inputs = v.inputs.map(BigInt);
    const expected = BigInt(v.output);
    assert.equal(cjsHash(inputs), expected, "Poseidon1 circomlibjs mismatch");
    assert.equal(poseidon1(inputs), expected, "Poseidon1 poseidon-lite mismatch");
  }

  for (const v of vectors.poseidon2) {
    const inputs = v.inputs.map(BigInt);
    const expected = BigInt(v.output);
    const solOut = await harness.read.hash2([inputs[0], inputs[1]]);
    assert.equal(solOut, expected, `PoseidonT3 Solidity mismatch for [${inputs.join(", ")}]`);
    assert.equal(cjsHash(inputs), expected, "Poseidon2 circomlibjs mismatch");
    assert.equal(poseidon2(inputs), expected, "Poseidon2 poseidon-lite mismatch");
  }

  for (const v of vectors.poseidon3) {
    const inputs = v.inputs.map(BigInt);
    const expected = BigInt(v.output);
    assert.equal(cjsHash(inputs), expected, "Poseidon3 circomlibjs mismatch");
    assert.equal(poseidon3(inputs), expected, "Poseidon3 poseidon-lite mismatch");
  }

  for (const v of vectors.poseidon4) {
    const inputs = v.inputs.map(BigInt);
    const expected = BigInt(v.output);
    assert.equal(cjsHash(inputs), expected, "Poseidon4 circomlibjs mismatch");
    assert.equal(poseidon4(inputs), expected, "Poseidon4 poseidon-lite mismatch");
  }

  // 3. 20-level Merkle zeros and emptyTreeRoot parity
  const [solZeros, solEmptyRoot] = await harness.read.computeEmptyTreeRoot();
  assert.equal(solZeros.length, vectors.merkleZeros.length, "merkleZeros length mismatch");
  for (let i = 0; i < vectors.merkleZeros.length; i++) {
    assert.equal(solZeros[i], BigInt(vectors.merkleZeros[i]), `merkleZeros[${i}] mismatch`);
  }
  assert.equal(solEmptyRoot, BigInt(vectors.emptyTreeRoot), "emptyTreeRoot mismatch");
});
