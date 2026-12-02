import { execFileSync } from "node:child_process";
import fs from "node:fs";
import { createRequire } from "node:module";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { buildPoseidon } from "circomlibjs";
import { poseidon1, poseidon2, poseidon3, poseidon4 } from "poseidon-lite";
import { keccak256, toBytes } from "viem";
import { ensureCircom } from "./ensure_circom.js";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const CIRCUITS_ROOT = path.resolve(__dirname, "..");

export const SNARK_SCALAR_FIELD =
  21888242871839275222246405745257275088548364400416034343698204186575808495617n;
export const TUSD8_ASSET_ID = BigInt("0x456569838f1d43009A91ebA4263147Afd7233483");
export const ZERO_VALUE = BigInt(keccak256(toBytes("zebracat"))) % SNARK_SCALAR_FIELD;
export const TREE_DEPTH = 20;

type WitnessCalculator = {
  calculateWitness(input: Record<string, bigint[]>, sanityCheck?: boolean): Promise<bigint[]>;
};

async function loadWitnessCalculator(wasmPath: string): Promise<WitnessCalculator> {
  const jsDir = path.dirname(wasmPath);
  fs.writeFileSync(path.join(jsDir, "package.json"), JSON.stringify({ type: "commonjs" }));
  const require = createRequire(import.meta.url);
  const builder = require(path.join(jsDir, "witness_calculator.js"));
  const wasmBuffer = fs.readFileSync(wasmPath);
  return builder(wasmBuffer);
}

function assertEqualHash(label: string, circomVal: bigint, circomlibjsVal: bigint, liteVal: bigint) {
  if (circomVal !== circomlibjsVal || circomVal !== liteVal) {
    throw new Error(
      `Poseidon mismatch at ${label}:\n` +
        `  circom:      ${circomVal}\n` +
        `  circomlibjs: ${circomlibjsVal}\n` +
        `  poseidon-lite: ${liteVal}`
    );
  }
}

async function main() {
  const circomBin = await ensureCircom();
  const buildDir = path.join(CIRCUITS_ROOT, "build", "parity");
  fs.mkdirSync(buildDir, { recursive: true });

  const circuitPath = path.join(CIRCUITS_ROOT, "poseidon_parity.circom");
  const includeDir = path.join(CIRCUITS_ROOT, "node_modules");

  console.log("Compiling poseidon_parity.circom...");
  execFileSync(
    circomBin,
    [circuitPath, "--wasm", "--r1cs", "-l", includeDir, "-o", buildDir],
    { stdio: "inherit" }
  );

  const wasmPath = path.join(buildDir, "poseidon_parity_js", "poseidon_parity.wasm");
  const wc = await loadWitnessCalculator(wasmPath);

  const circomPoseidon = await buildPoseidon();
  const cjsHash = (inputs: bigint[]): bigint =>
    circomPoseidon.F.toObject(circomPoseidon(inputs));

  // First 4 outputs in witness [1, out1, out2, out3, out4, ...]
  const circomEval = async (
    in1: [bigint],
    in2: [bigint, bigint],
    in3: [bigint, bigint, bigint],
    in4: [bigint, bigint, bigint, bigint]
  ): Promise<[bigint, bigint, bigint, bigint]> => {
    const w = await wc.calculateWitness({ in1, in2, in3, in4 }, true);
    return [BigInt(w[1]), BigInt(w[2]), BigInt(w[3]), BigInt(w[4])];
  };

  const fMax = SNARK_SCALAR_FIELD - 1n;
  const sampleSpendingKey = 123456789012345678901234567890n;
  const sampleBlinding = 987654321098765432109876543210n;
  const sampleAmount = 100_000_000n; // 100 tUSD8

  const inputs1: [bigint][] = [
    [0n],
    [1n],
    [ZERO_VALUE],
    [sampleSpendingKey],
    [fMax],
  ];

  const inputs2: [bigint, bigint][] = [
    [0n, 0n],
    [ZERO_VALUE, ZERO_VALUE],
    [1n, 2n],
    [TUSD8_ASSET_ID, sampleAmount],
    [fMax, fMax - 1n],
  ];

  const inputs3: [bigint, bigint, bigint][] = [
    [0n, 0n, 0n],
    [1n, 0n, sampleSpendingKey],
    [ZERO_VALUE, 19n, sampleSpendingKey],
    [fMax, fMax - 1n, fMax - 2n],
  ];

  const inputs4: [bigint, bigint, bigint, bigint][] = [
    [0n, 0n, 0n, 0n],
    [sampleAmount, TUSD8_ASSET_ID, sampleSpendingKey, sampleBlinding],
    [0n, TUSD8_ASSET_ID, ZERO_VALUE, 1n],
    [fMax, fMax - 1n, fMax - 2n, fMax - 3n],
  ];

  const maxLen = Math.max(inputs1.length, inputs2.length, inputs3.length, inputs4.length);

  const poseidon1Vectors: { inputs: string[]; output: string }[] = [];
  const poseidon2Vectors: { inputs: string[]; output: string }[] = [];
  const poseidon3Vectors: { inputs: string[]; output: string }[] = [];
  const poseidon4Vectors: { inputs: string[]; output: string }[] = [];

  for (let i = 0; i < maxLen; i++) {
    const i1 = inputs1[i % inputs1.length];
    const i2 = inputs2[i % inputs2.length];
    const i3 = inputs3[i % inputs3.length];
    const i4 = inputs4[i % inputs4.length];
    const [o1, o2, o3, o4] = await circomEval(i1, i2, i3, i4);

    if (i < inputs1.length) {
      const cjs = cjsHash(i1);
      const lite = poseidon1(i1);
      assertEqualHash(`Poseidon1[${i}]`, o1, cjs, lite);
      poseidon1Vectors.push({ inputs: i1.map(String), output: o1.toString() });
    }
    if (i < inputs2.length) {
      const cjs = cjsHash(i2);
      const lite = poseidon2(i2);
      assertEqualHash(`Poseidon2[${i}]`, o2, cjs, lite);
      poseidon2Vectors.push({ inputs: i2.map(String), output: o2.toString() });
    }
    if (i < inputs3.length) {
      const cjs = cjsHash(i3);
      const lite = poseidon3(i3);
      assertEqualHash(`Poseidon3[${i}]`, o3, cjs, lite);
      poseidon3Vectors.push({ inputs: i3.map(String), output: o3.toString() });
    }
    if (i < inputs4.length) {
      const cjs = cjsHash(i4);
      const lite = poseidon4(i4);
      assertEqualHash(`Poseidon4[${i}]`, o4, cjs, lite);
      poseidon4Vectors.push({ inputs: i4.map(String), output: o4.toString() });
    }
  }

  // Compute 20-level Merkle zeros and emptyTreeRoot across all 3 stacks
  const merkleZeros: bigint[] = [ZERO_VALUE];
  for (let level = 1; level < TREE_DEPTH; level++) {
    const prev = merkleZeros[level - 1];
    const [, circomOut] = await circomEval([0n], [prev, prev], [0n, 0n, 0n], [0n, 0n, 0n, 0n]);
    const cjs = cjsHash([prev, prev]);
    const lite = poseidon2([prev, prev]);
    assertEqualHash(`MerkleZero[${level}]`, circomOut, cjs, lite);
    merkleZeros.push(circomOut);
  }

  const lastZero = merkleZeros[TREE_DEPTH - 1];
  const [, emptyTreeRoot] = await circomEval(
    [0n],
    [lastZero, lastZero],
    [0n, 0n, 0n],
    [0n, 0n, 0n, 0n]
  );
  assertEqualHash(
    "emptyTreeRoot",
    emptyTreeRoot,
    cjsHash([lastZero, lastZero]),
    poseidon2([lastZero, lastZero])
  );

  const outDir = path.join(CIRCUITS_ROOT, "vectors");
  fs.mkdirSync(outDir, { recursive: true });
  const outPath = path.join(outDir, "poseidon_vectors.json");

  const payload = {
    snarkScalarField: SNARK_SCALAR_FIELD.toString(),
    zeroValue: ZERO_VALUE.toString(),
    tusd8AssetId: TUSD8_ASSET_ID.toString(),
    treeDepth: TREE_DEPTH,
    poseidon1: poseidon1Vectors,
    poseidon2: poseidon2Vectors,
    poseidon3: poseidon3Vectors,
    poseidon4: poseidon4Vectors,
    merkleZeros: merkleZeros.map((z) => z.toString()),
    emptyTreeRoot: emptyTreeRoot.toString(),
  };

  fs.writeFileSync(outPath, JSON.stringify(payload, null, 2) + "\n");
  console.log(`All Poseidon1..4 and 20-level Merkle vectors matched across Circom, circomlibjs, and poseidon-lite.`);
  console.log(`ZERO_VALUE    = ${ZERO_VALUE}`);
  console.log(`emptyTreeRoot = ${emptyTreeRoot}`);
  console.log(`Wrote ${outPath}`);
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
