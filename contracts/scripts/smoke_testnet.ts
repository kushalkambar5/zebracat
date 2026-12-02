import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { network } from "hardhat";
import {
  createWalletClient,
  erc20Abi,
  getAddress,
  getContract,
  http,
  parseAbiItem,
  zeroAddress,
  type Address,
} from "viem";
import { privateKeyToAccount } from "viem/accounts";
import {
  computeOwnerPubKey,
  PoseidonMerkleTree,
  proveTransact,
  randomFieldElement,
  terminateSnarkCurve,
} from "./zk_helpers.js";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const CONTRACTS_ROOT = path.resolve(__dirname, "..");

const NEW_COMMITMENT_EVENT = parseAbiItem(
  "event NewCommitment(bytes32 indexed commitment, uint32 indexed leafIndex, bytes encryptedNote)"
);

type DeploymentFile = {
  chainId: number;
  tUSD8: Address;
  shieldedPool: Address;
  deployBlock: string;
};

function loadDeploymentConfig(): { poolAddress: Address; deployBlock: bigint; tusd8Address: Address } {
  const deploymentPath = path.join(CONTRACTS_ROOT, "deployments", "qdayAevum.json");
  let fromFile: Partial<DeploymentFile> = {};
  if (fs.existsSync(deploymentPath)) {
    fromFile = JSON.parse(fs.readFileSync(deploymentPath, "utf8")) as DeploymentFile;
  }

  const poolAddressRaw = process.env.SHIELDED_POOL_ADDRESS || fromFile.shieldedPool;
  const deployBlockRaw = process.env.SHIELDED_POOL_DEPLOY_BLOCK || fromFile.deployBlock || "0";
  const tusd8AddressRaw =
    process.env.TUSD8_ADDRESS ||
    fromFile.tUSD8 ||
    "0x456569838f1d43009A91ebA4263147Afd7233483";

  if (!poolAddressRaw) {
    throw new Error(
      "SHIELDED_POOL_ADDRESS not set in .env and contracts/deployments/qdayAevum.json not found."
    );
  }

  return {
    poolAddress: getAddress(poolAddressRaw as Address),
    deployBlock: BigInt(deployBlockRaw),
    tusd8Address: getAddress(tusd8AddressRaw as Address),
  };
}

async function syncPoolTree(
  publicClient: Awaited<ReturnType<Awaited<ReturnType<typeof network.connect>>["viem"]["getPublicClient"]>>,
  poolAddress: Address,
  deployBlock: bigint
): Promise<PoseidonMerkleTree> {
  const tree = new PoseidonMerkleTree();
  const latestBlock = await publicClient.getBlockNumber();
  const maxRange = BigInt(process.env.QDAY_AEVUM_MAX_LOG_RANGE || "1000");

  const logs: Array<{ commitment: bigint; leafIndex: number }> = [];
  let cursor = deployBlock;
  while (cursor <= latestBlock) {
    const toBlock = cursor + maxRange - 1n > latestBlock ? latestBlock : cursor + maxRange - 1n;
    const chunk = await publicClient.getLogs({
      address: poolAddress,
      event: NEW_COMMITMENT_EVENT,
      fromBlock: cursor,
      toBlock,
    });
    for (const entry of chunk) {
      logs.push({
        commitment: BigInt(entry.args.commitment!),
        leafIndex: Number(entry.args.leafIndex!),
      });
    }
    cursor = toBlock + 1n;
  }

  logs.sort((a, b) => a.leafIndex - b.leafIndex);
  for (const item of logs) {
    if (item.leafIndex !== tree.nextIndex) {
      throw new Error(`Gap in leafIndex: expected ${tree.nextIndex}, got ${item.leafIndex}`);
    }
    tree.insert(item.commitment);
  }
  return tree;
}

async function main() {
  try {
    const { viem } = await network.connect();
    const publicClient = await viem.getPublicClient();
    const walletClients = await viem.getWalletClients();
    if (walletClients.length === 0) {
      throw new Error("Set DEPLOYER_PRIVATE_KEY / ALICE_PRIVATE_KEY in root .env.");
    }

    const rpcUrl = process.env.QDAY_AEVUM_RPC_URL || "https://rpc-test.qday.info";
    const chain = publicClient.chain;
    const aliceClient = process.env.ALICE_PRIVATE_KEY
      ? createWalletClient({
          account: privateKeyToAccount(process.env.ALICE_PRIVATE_KEY as `0x${string}`),
          chain,
          transport: http(rpcUrl),
        })
      : walletClients[0];
    const bobClient = process.env.BOB_PRIVATE_KEY
      ? createWalletClient({
          account: privateKeyToAccount(process.env.BOB_PRIVATE_KEY as `0x${string}`),
          chain,
          transport: http(rpcUrl),
        })
      : aliceClient;

    const { poolAddress, deployBlock, tusd8Address } = loadDeploymentConfig();
    const pool = await viem.getContractAt("ShieldedPool", poolAddress);
    const tusd8 = getContract({
      address: tusd8Address,
      abi: erc20Abi,
      client: { public: publicClient, wallet: aliceClient },
    });

    const smokeAmount = BigInt(process.env.SMOKE_AMOUNT || "1000000"); // 1 tUSD8 (6 decimals)
    const halfAmount = smokeAmount / 2n;
    const aliceBalance = await tusd8.read.balanceOf([aliceClient.account!.address]);
    if (aliceBalance < smokeAmount) {
      throw new Error(
        `Insufficient tUSD8 on ${aliceClient.account!.address}: have ${aliceBalance}, need ${smokeAmount}`
      );
    }

    const tree = await syncPoolTree(publicClient, poolAddress, deployBlock);
    const onChainRoot = await pool.read.getLastRoot();
    if (tree.root !== onChainRoot) {
      throw new Error(`Synced local Merkle root ${tree.root} !== on-chain ${onChainRoot}`);
    }

    const assetId = await pool.read.assetId();
    const aliceSk = randomFieldElement();
    const alicePk = computeOwnerPubKey(aliceSk);
    const bobSk = randomFieldElement();
    const bobPk = computeOwnerPubKey(bobSk);
    const deadline = BigInt(Math.floor(Date.now() / 1000) + 3600);

    // 1. Approve tUSD8 if needed & Shield
    const allowance = await tusd8.read.allowance([aliceClient.account!.address, poolAddress]);
    if (allowance < smokeAmount) {
      console.log(`Approving ${smokeAmount} tUSD8 for ShieldedPool...`);
      const approveHash = await tusd8.write.approve([poolAddress, smokeAmount], {
        account: aliceClient.account!,
      });
      await publicClient.waitForTransactionReceipt({ hash: approveHash });
      console.log(`Approve tx: https://explorer-test.qday.info/tx/${approveHash}`);
    }

    console.log(`1/3 Shielding ${smokeAmount} tUSD8...`);
    const aliceBlind0 = randomFieldElement();
    const shieldData = await proveTransact({
      root: tree.root,
      assetId,
      recipient: zeroAddress,
      submitter: aliceClient.account!.address,
      publicInflow: smokeAmount,
      publicOutflow: 0n,
      deadline,
      inNotes: [{ isDummy: true }, { isDummy: true }],
      outNotes: [
        { amount: smokeAmount, ownerPubKey: alicePk, blinding: aliceBlind0 },
        { amount: 0n, ownerPubKey: randomFieldElement(), blinding: randomFieldElement() },
      ],
    });
    const shieldHash = await pool.write.transact(
      [shieldData.proof, shieldData.extData, shieldData.encryptedNotes],
      { account: aliceClient.account! }
    );
    const shieldReceipt = await publicClient.waitForTransactionReceipt({ hash: shieldHash });
    if (shieldReceipt.status !== "success") throw new Error("Shield tx reverted");
    const aliceLeaf0 = tree.insertPair(
      shieldData.outputCommitmentsBigInt[0],
      shieldData.outputCommitmentsBigInt[1]
    );
    console.log(
      `Shield confirmed (gas=${shieldReceipt.gasUsed}): https://explorer-test.qday.info/tx/${shieldHash}`
    );

    // 2. Private Transfer
    console.log(`2/3 Private Transfer (${halfAmount} to Bob + ${smokeAmount - halfAmount} change)...`);
    const bobBlind = randomFieldElement();
    const transferData = await proveTransact({
      root: tree.root,
      assetId,
      recipient: zeroAddress,
      submitter: aliceClient.account!.address,
      publicInflow: 0n,
      publicOutflow: 0n,
      deadline,
      inNotes: [
        {
          isDummy: false,
          amount: smokeAmount,
          spendingKey: aliceSk,
          blinding: aliceBlind0,
          leafIndex: aliceLeaf0,
          pathElements: tree.getPathElements(aliceLeaf0),
        },
        { isDummy: true },
      ],
      outNotes: [
        { amount: halfAmount, ownerPubKey: bobPk, blinding: bobBlind },
        { amount: smokeAmount - halfAmount, ownerPubKey: alicePk, blinding: randomFieldElement() },
      ],
    });
    const transferHash = await pool.write.transact(
      [transferData.proof, transferData.extData, transferData.encryptedNotes],
      { account: aliceClient.account! }
    );
    const transferReceipt = await publicClient.waitForTransactionReceipt({ hash: transferHash });
    if (transferReceipt.status !== "success") throw new Error("Transfer tx reverted");
    const bobLeaf = tree.insertPair(
      transferData.outputCommitmentsBigInt[0],
      transferData.outputCommitmentsBigInt[1]
    );
    console.log(
      `Private Transfer confirmed (gas=${transferReceipt.gasUsed}): https://explorer-test.qday.info/tx/${transferHash}`
    );

    // 3. Unshield Bob's note
    const bobOutRecipient = bobClient.account!.address;
    const bobBefore = await tusd8.read.balanceOf([bobOutRecipient]);
    console.log(`3/3 Unshielding ${halfAmount} tUSD8 to ${bobOutRecipient}...`);
    const unshieldData = await proveTransact({
      root: tree.root,
      assetId,
      recipient: bobOutRecipient,
      submitter: bobClient.account!.address,
      publicInflow: 0n,
      publicOutflow: halfAmount,
      deadline,
      inNotes: [
        {
          isDummy: false,
          amount: halfAmount,
          spendingKey: bobSk,
          blinding: bobBlind,
          leafIndex: bobLeaf,
          pathElements: tree.getPathElements(bobLeaf),
        },
        { isDummy: true },
      ],
      outNotes: [
        { amount: 0n, ownerPubKey: randomFieldElement(), blinding: randomFieldElement() },
        { amount: 0n, ownerPubKey: randomFieldElement(), blinding: randomFieldElement() },
      ],
    });
    const unshieldHash = await pool.write.transact(
      [unshieldData.proof, unshieldData.extData, unshieldData.encryptedNotes],
      { account: bobClient.account! }
    );
    const unshieldReceipt = await publicClient.waitForTransactionReceipt({ hash: unshieldHash });
    if (unshieldReceipt.status !== "success") throw new Error("Unshield tx reverted");
    const bobAfter = await tusd8.read.balanceOf([bobOutRecipient]);
    if (bobAfter !== bobBefore + halfAmount) {
      throw new Error(`Zero-fee Unshield mismatch: delta=${bobAfter - bobBefore}, expected=${halfAmount}`);
    }
    console.log(
      `Unshield confirmed (gas=${unshieldReceipt.gasUsed}, delta=${bobAfter - bobBefore}): https://explorer-test.qday.info/tx/${unshieldHash}`
    );
    console.log("\nLive QDay Aevum smoke test completed with zero protocol fees!");
  } finally {
    await terminateSnarkCurve();
  }
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
