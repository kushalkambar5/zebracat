import { execFileSync } from "node:child_process";
import crypto from "node:crypto";
import fs from "node:fs";
import path from "node:path";
import { Readable } from "node:stream";
import { pipeline } from "node:stream/promises";
import { fileURLToPath } from "node:url";
import * as snarkjs from "snarkjs";
import { ensureCircom } from "./ensure_circom.js";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const CIRCUITS_ROOT = path.resolve(__dirname, "..");
const REPO_ROOT = path.resolve(CIRCUITS_ROOT, "..");

const PTAU_URLS = (power: number) => [
  `https://storage.googleapis.com/zkevm/ptau/powersOfTau28_hez_final_${power}.ptau`,
  `https://hermez.s3-eu-west-1.amazonaws.com/powersOfTau28_hez_final_${power}.ptau`,
];

async function downloadFile(url: string, destPath: string): Promise<void> {
  const tmpPath = `${destPath}.tmp`;
  if (fs.existsSync(tmpPath)) {
    fs.rmSync(tmpPath, { force: true });
  }
  const res = await fetch(url);
  if (!res.ok || !res.body) {
    throw new Error(`HTTP ${res.status} ${res.statusText} from ${url}`);
  }
  const readable = Readable.fromWeb(res.body as unknown as import("node:stream/web").ReadableStream);
  await pipeline(readable, fs.createWriteStream(tmpPath));
  const stat = fs.statSync(tmpPath);
  if (stat.size < 1024) {
    fs.rmSync(tmpPath, { force: true });
    throw new Error(`Downloaded file ${url} unexpectedly small (${stat.size} bytes)`);
  }
  fs.renameSync(tmpPath, destPath);
}

async function ensurePtau(power: number): Promise<string> {
  const ptauPath = path.join(CIRCUITS_ROOT, `pot${power}_final.ptau`);
  if (fs.existsSync(ptauPath) && fs.statSync(ptauPath).size > 1024) {
    console.log(`Using cached ${path.basename(ptauPath)} (${(fs.statSync(ptauPath).size / 1024 / 1024).toFixed(2)} MB)`);
    return ptauPath;
  }

  for (const url of PTAU_URLS(power)) {
    try {
      console.log(`Downloading pot${power}_final.ptau from ${url}...`);
      await downloadFile(url, ptauPath);
      console.log(`Downloaded ${path.basename(ptauPath)} (${(fs.statSync(ptauPath).size / 1024 / 1024).toFixed(2)} MB)`);
      return ptauPath;
    } catch (err) {
      console.warn(`Download failed (${url}): ${(err as Error).message}`);
    }
  }

  console.log(`Falling back to local Powers of Tau generation (power=${power})...`);
  const pot0 = path.join(CIRCUITS_ROOT, `pot${power}_0000.ptau`);
  const pot1 = path.join(CIRCUITS_ROOT, `pot${power}_0001.ptau`);
  try {
    const curve = await snarkjs.curves.getCurveFromName("bn128");
    await snarkjs.powersOfTau.newAccumulator(curve, power, pot0);
    await snarkjs.powersOfTau.contribute(
      pot0,
      pot1,
      "Zebracat Aevum Testnet Local PTAU",
      crypto.randomBytes(32).toString("hex")
    );
    await snarkjs.powersOfTau.preparePhase2(pot1, ptauPath);
    return ptauPath;
  } finally {
    fs.rmSync(pot0, { force: true });
    fs.rmSync(pot1, { force: true });
  }
}

function formatMB(filePath: string): string {
  const bytes = fs.statSync(filePath).size;
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB (${bytes} bytes)`;
}

async function main() {
  try {
    const circomBin = await ensureCircom();
    const buildDir = path.join(CIRCUITS_ROOT, "build");
    fs.mkdirSync(buildDir, { recursive: true });

    const circuitPath = path.join(CIRCUITS_ROOT, "transact.circom");
    const includeDir = path.join(CIRCUITS_ROOT, "node_modules");

    console.log("Compiling transact.circom...");
    execFileSync(
      circomBin,
      [circuitPath, "--r1cs", "--wasm", "--sym", "-l", includeDir, "-o", buildDir],
      { stdio: "inherit" }
    );

    const r1csPath = path.join(buildDir, "transact.r1cs");
    const r1csInfo = await snarkjs.r1cs.info(r1csPath, {
      info: (msg: string) => console.log(`[r1cs] ${msg}`),
    });

    if (r1csInfo.nPubInputs !== 9) {
      throw new Error(`Expected 9 public inputs, got ${r1csInfo.nPubInputs}`);
    }
    if (r1csInfo.nOutputs !== 0) {
      throw new Error(`Expected 0 circuit outputs (all public signals must be inputs), got ${r1csInfo.nOutputs}`);
    }

    const requiredSize = r1csInfo.nConstraints + r1csInfo.nPubInputs + 1;
    const power = Math.max(15, Math.ceil(Math.log2(requiredSize)));
    console.log(`R1CS verified: ${r1csInfo.nConstraints} constraints, 9 public inputs -> using pot${power}`);

    const ptauPath = await ensurePtau(power);

    const zkey0Path = path.join(buildDir, "transact_0000.zkey");
    const finalZkeyPath = path.join(buildDir, "transact_final.zkey");

    console.log("Running Groth16 Phase 2 setup (newZKey)...");
    await snarkjs.zKey.newZKey(r1csPath, ptauPath, zkey0Path);

    const beaconHashHex = crypto
      .createHash("sha256")
      .update("zebracat-aevum-testnet-v1-beacon")
      .digest("hex");

    console.log("Applying testnet beacon contribution...");
    await snarkjs.zKey.beacon(
      zkey0Path,
      finalZkeyPath,
      "Zebracat Aevum Testnet Beacon",
      beaconHashHex,
      10
    );
    fs.rmSync(zkey0Path, { force: true });

    console.log("Verifying final zkey against R1CS and PTAU...");
    const zkeyValid = await snarkjs.zKey.verifyFromR1cs(r1csPath, ptauPath, finalZkeyPath);
    if (!zkeyValid) {
      throw new Error("zKey.verifyFromR1cs returned false!");
    }

    const vKey = await snarkjs.zKey.exportVerificationKey(finalZkeyPath);
    if (vKey.nPublic !== 9 || vKey.IC.length !== 10) {
      throw new Error(
        `Unexpected verification key dimensions: nPublic=${vKey.nPublic}, IC.length=${vKey.IC.length}`
      );
    }

    const vKeyPath = path.join(buildDir, "verification_key.json");
    fs.writeFileSync(vKeyPath, JSON.stringify(vKey, null, 2) + "\n");

    const templatePath = path.join(
      CIRCUITS_ROOT,
      "node_modules",
      "snarkjs",
      "templates",
      "verifier_groth16.sol.ejs"
    );
    const groth16Template = fs.readFileSync(templatePath, "utf8");
    const solidityVerifier = await snarkjs.zKey.exportSolidityVerifier(finalZkeyPath, {
      groth16: groth16Template,
    });

    const verifierOutPath = path.join(REPO_ROOT, "contracts", "src", "Groth16Verifier.sol");
    fs.mkdirSync(path.dirname(verifierOutPath), { recursive: true });
    fs.writeFileSync(verifierOutPath, solidityVerifier);

    const wasmSrcPath = path.join(buildDir, "transact_js", "transact.wasm");
    const wasmBuildCopy = path.join(buildDir, "transact.wasm");
    fs.copyFileSync(wasmSrcPath, wasmBuildCopy);

    const webZkDir = path.join(REPO_ROOT, "web", "public", "zk");
    fs.mkdirSync(webZkDir, { recursive: true });
    const webWasmPath = path.join(webZkDir, "transact.wasm");
    const webZkeyPath = path.join(webZkDir, "transact_final.zkey");
    fs.copyFileSync(wasmSrcPath, webWasmPath);
    fs.copyFileSync(finalZkeyPath, webZkeyPath);

    console.log("\n=== Build Summary ===");
    console.log(`Constraints:       ${r1csInfo.nConstraints}`);
    console.log(`Public Inputs:     ${r1csInfo.nPubInputs}`);
    console.log(`Verification Key:  ${vKeyPath}`);
    console.log(`Solidity Verifier: ${verifierOutPath}`);
    console.log(`Browser WASM:      ${webWasmPath} — ${formatMB(webWasmPath)}`);
    console.log(`Browser ZKey:      ${webZkeyPath} — ${formatMB(webZkeyPath)}`);
  } finally {
    await (globalThis as { curve_bn128?: { terminate(): Promise<void> } }).curve_bn128?.terminate();
  }
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
