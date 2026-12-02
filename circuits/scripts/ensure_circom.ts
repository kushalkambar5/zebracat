import { execFileSync } from "node:child_process";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const CIRCOM_VERSION = "2.2.3";
const __dirname = path.dirname(fileURLToPath(import.meta.url));
const CIRCUITS_ROOT = path.resolve(__dirname, "..");
const BIN_DIR = path.join(CIRCUITS_ROOT, "bin");

function getAssetName(): string {
  switch (process.platform) {
    case "win32":
      return "circom-windows-amd64.exe";
    case "darwin":
      return "circom-macos-amd64";
    case "linux":
      return "circom-linux-amd64";
    default:
      throw new Error(`Unsupported platform for Circom binary: ${process.platform}`);
  }
}

function getLocalBinPath(): string {
  return path.join(BIN_DIR, process.platform === "win32" ? "circom.exe" : "circom");
}

function tryVersion(bin: string): string | null {
  try {
    return execFileSync(bin, ["--version"], { encoding: "utf8" }).trim();
  } catch {
    return null;
  }
}

export async function ensureCircom(): Promise<string> {
  const pathVersion = tryVersion("circom");
  if (pathVersion && pathVersion.includes(CIRCOM_VERSION)) {
    return "circom";
  }

  const localBin = getLocalBinPath();
  if (fs.existsSync(localBin)) {
    const localVersion = tryVersion(localBin);
    if (localVersion && localVersion.includes(CIRCOM_VERSION)) {
      return localBin;
    }
  }

  const asset = getAssetName();
  const url = `https://github.com/iden3/circom/releases/download/v${CIRCOM_VERSION}/${asset}`;
  fs.mkdirSync(BIN_DIR, { recursive: true });

  console.log(`Downloading Circom v${CIRCOM_VERSION} (${asset})...`);
  const res = await fetch(url);
  if (!res.ok) {
    throw new Error(`Failed to download Circom v${CIRCOM_VERSION}: ${res.status} ${res.statusText}`);
  }
  const buf = Buffer.from(await res.arrayBuffer());
  fs.writeFileSync(localBin, buf);
  if (process.platform !== "win32") {
    fs.chmodSync(localBin, 0o755);
  }

  const installedVersion = tryVersion(localBin);
  if (!installedVersion || !installedVersion.includes(CIRCOM_VERSION)) {
    throw new Error(`Downloaded Circom binary failed verification. Output: ${installedVersion}`);
  }
  console.log(`Verified ${installedVersion} at ${localBin}`);
  return localBin;
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  ensureCircom()
    .then((bin) => {
      console.log(`${tryVersion(bin)} (${bin})`);
    })
    .catch((err) => {
      console.error(err);
      process.exit(1);
    });
}
