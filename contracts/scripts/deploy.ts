import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { network } from "hardhat";
import poseidonSolidity from "poseidon-solidity";
import { getAddress, type Address, type Hex } from "viem";
import { EMPTY_TREE_ROOT } from "./zk_helpers.js";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const CONTRACTS_ROOT = path.resolve(__dirname, "..");

const { PoseidonT3 } = poseidonSolidity;
const POSEIDON_T3_LIB_KEY = "npm/poseidon-solidity@0.0.5/PoseidonT3.sol:PoseidonT3";
const OFFICIAL_TUSD8 = "0x456569838f1d43009A91ebA4263147Afd7233483" as Address;

async function main() {
  const { viem } = await network.connect();
  const publicClient = await viem.getPublicClient();
  const walletClients = await viem.getWalletClients();
  if (walletClients.length === 0) {
    throw new Error(
      "No deployer wallet configured. Set DEPLOYER_PRIVATE_KEY in root .env before running on qdayAevum."
    );
  }
  const [deployer] = walletClients;
  const chainId = await publicClient.getChainId();
  console.log(`Deploying Zebracat contracts to chain ${chainId} from ${deployer.account.address}...`);

  let tusd8Address = getAddress((process.env.TUSD8_ADDRESS || OFFICIAL_TUSD8) as Address);
  const tusd8Code = await publicClient.getCode({ address: tusd8Address });
  if (!tusd8Code || tusd8Code === "0x") {
    if (chainId === 44005) {
      throw new Error(`No bytecode found at tUSD8 address ${tusd8Address} on Chain 44005`);
    }
    console.log(`Local network detected: deploying MockERC20 for tUSD8...`);
    const mockTusd8 = await viem.deployContract("MockERC20");
    tusd8Address = mockTusd8.address;
    await mockTusd8.write.mint([deployer.account.address, 1_000_000_000n]);
    console.log(`Minted 1000 tUSD8 (1000000000 base units) to ${deployer.account.address}`);
  }

  let poseidonAddress: Address | undefined = process.env.POSEIDON_T3_ADDRESS
    ? getAddress(process.env.POSEIDON_T3_ADDRESS as Address)
    : undefined;

  if (poseidonAddress) {
    const code = await publicClient.getCode({ address: poseidonAddress });
    if (!code || code === "0x") {
      poseidonAddress = undefined;
    } else {
      console.log(`Reusing PoseidonT3 at ${poseidonAddress}`);
    }
  }

  if (!poseidonAddress) {
    console.log("Deploying PoseidonT3...");
    const poseidonHash = await deployer.deployContract({
      abi: [],
      bytecode: PoseidonT3.bytecode as Hex,
    });
    const poseidonReceipt = await publicClient.waitForTransactionReceipt({ hash: poseidonHash });
    if (!poseidonReceipt.contractAddress) {
      throw new Error("PoseidonT3 deployment returned no contractAddress");
    }
    poseidonAddress = poseidonReceipt.contractAddress;
    console.log(`PoseidonT3 deployed at ${poseidonAddress} (tx=${poseidonHash})`);
  }

  console.log("Deploying Groth16Verifier...");
  const verifier = await viem.deployContract("Groth16Verifier");
  console.log(`Groth16Verifier deployed at ${verifier.address}`);

  console.log("Deploying ShieldedPool...");
  const pool = await viem.deployContract(
    "ShieldedPool",
    [tusd8Address, verifier.address, deployer.account.address],
    {
      libraries: {
        [POSEIDON_T3_LIB_KEY]: poseidonAddress,
      },
    }
  );
  const poolLogs = await publicClient.getLogs({
    address: pool.address,
    fromBlock: "earliest",
    toBlock: "latest",
  });
  void poolLogs;

  const latestBlock = await publicClient.getBlockNumber();
  const lastRoot = await pool.read.getLastRoot();
  const assetId = await pool.read.assetId();
  const configuredTusd8 = await pool.read.tUSD8();

  if (lastRoot !== EMPTY_TREE_ROOT) {
    throw new Error(`Unexpected ShieldedPool initial root: ${lastRoot} !== ${EMPTY_TREE_ROOT}`);
  }
  if (assetId !== BigInt(tusd8Address)) {
    throw new Error(`Unexpected assetId: ${assetId}`);
  }
  if (getAddress(configuredTusd8) !== getAddress(tusd8Address)) {
    throw new Error(`Unexpected configured tUSD8: ${configuredTusd8}`);
  }

  // Locate exact deployment block via OwnershipTransferred event emitted in Ownable constructor
  const ownerLogs = await publicClient.getLogs({
    address: pool.address,
    fromBlock: latestBlock > 50n ? latestBlock - 50n : 0n,
    toBlock: latestBlock,
  });
  const deployBlock = ownerLogs.length > 0 ? ownerLogs[0].blockNumber : latestBlock;

  console.log("\n=== Deployment Verified ===");
  console.log(`Chain ID:         ${chainId}`);
  console.log(`tUSD8:            ${tusd8Address}`);
  console.log(`PoseidonT3:       ${poseidonAddress}`);
  console.log(`Groth16Verifier:  ${verifier.address}`);
  console.log(`ShieldedPool:     ${pool.address}`);
  console.log(`Deploy Block:     ${deployBlock}`);
  console.log(`Initial Root:     ${lastRoot}`);

  if (chainId === 31337) {
    console.log(`E2E_POOL_ADDRESS=${pool.address}`);
    console.log(`E2E_TUSD8_ADDRESS=${tusd8Address}`);
    console.log(`E2E_DEPLOY_BLOCK=${deployBlock}`);
  }

  if (chainId === 44005) {
    const outDir = path.join(CONTRACTS_ROOT, "deployments");
    fs.mkdirSync(outDir, { recursive: true });
    const outPath = path.join(outDir, "qdayAevum.json");
    const artifact = {
      chainId,
      tUSD8: tusd8Address,
      poseidonT3: poseidonAddress,
      groth16Verifier: verifier.address,
      shieldedPool: pool.address,
      deployBlock: deployBlock.toString(),
      deployer: deployer.account.address,
      deployedAt: new Date().toISOString(),
    };
    fs.writeFileSync(outPath, JSON.stringify(artifact, null, 2) + "\n");
    console.log(`\nSaved deployment record to ${outPath}`);
    console.log(`Explorer: https://explorer-test.qday.info/address/${pool.address}`);
    console.log(`\nAdd to root .env:\nSHIELDED_POOL_ADDRESS=${pool.address}\nSHIELDED_POOL_DEPLOY_BLOCK=${deployBlock}`);
    console.log(`\nAdd to web/.env.local:\nNEXT_PUBLIC_SHIELDED_POOL_ADDRESS=${pool.address}\nNEXT_PUBLIC_SHIELDED_POOL_DEPLOY_BLOCK=${deployBlock}`);
  }
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
