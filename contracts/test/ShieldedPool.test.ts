import assert from "node:assert/strict";
import { after, describe, it } from "node:test";
import { network } from "hardhat";
import poseidonSolidity from "poseidon-solidity";
import { zeroAddress, type Address, type Hex } from "viem";
import {
  bigintToBytes32,
  computeEncryptedNotesHash,
  computeExtDataHash,
  computeOwnerPubKey,
  EMPTY_TREE_ROOT,
  ENCRYPTED_NOTE_LENGTH,
  loadPoseidonVectors,
  MERKLE_ZEROS,
  PoseidonMerkleTree,
  proveTransact,
  randomFieldElement,
  randomPaddedNoteHex,
  terminateSnarkCurve,
  type ProofStruct,
} from "../scripts/zk_helpers.js";

const { PoseidonT3 } = poseidonSolidity;
const POSEIDON_T3_LIB_KEY = "npm/poseidon-solidity@0.0.5/PoseidonT3.sol:PoseidonT3";
const VECTORS = loadPoseidonVectors();
const EIP170_LIMIT_BYTES = 24_576;

async function expectRevert(promise: Promise<unknown>, expectedSubstring?: string): Promise<void> {
  let threw = false;
  try {
    await promise;
  } catch (err) {
    threw = true;
    if (expectedSubstring) {
      const msg = (err as Error).message || String(err);
      assert.ok(
        msg.includes(expectedSubstring),
        `Expected error containing "${expectedSubstring}", got: ${msg}`
      );
    }
  }
  assert.equal(threw, true, `Expected transaction to revert (${expectedSubstring ?? "any error"})`);
}

function bytecodeByteLength(hex: Hex | undefined): number {
  if (!hex || hex === "0x") return 0;
  return (hex.length - 2) / 2;
}

describe("ShieldedPool", () => {
  after(async () => {
    await terminateSnarkCurve();
  });

  async function deployFixture() {
    const { viem } = await network.create();
    const publicClient = await viem.getPublicClient();
    const [deployer, alice, bob, relayerLike] = await viem.getWalletClients();

    const poseidonHash = await deployer.deployContract({
      abi: [],
      bytecode: PoseidonT3.bytecode as Hex,
    });
    const poseidonReceipt = await publicClient.waitForTransactionReceipt({ hash: poseidonHash });
    assert.ok(poseidonReceipt.contractAddress, "PoseidonT3 deployment failed");
    const poseidonAddress = poseidonReceipt.contractAddress;

    const tusd8 = await viem.deployContract("MockERC20");
    const verifier = await viem.deployContract("Groth16Verifier");
    const pool = await viem.deployContract(
      "ShieldedPool",
      [tusd8.address, verifier.address, deployer.account.address],
      {
        libraries: {
          [POSEIDON_T3_LIB_KEY]: poseidonAddress,
        },
      }
    );

    // Mint initial tUSD8 to Alice and Bob
    await tusd8.write.mint([alice.account.address, 1_000_000_000n]); // 1,000 tUSD8
    await tusd8.write.mint([bob.account.address, 500_000_000n]); // 500 tUSD8

    return {
      viem,
      publicClient,
      deployer,
      alice,
      bob,
      relayerLike,
      poseidonAddress,
      tusd8,
      verifier,
      pool,
    };
  }

  it("satisfies EIP-170 (< 24,576 bytes), empty-tree root parity, isKnownRoot(0) == false, and ExtData hash parity", async () => {
    const { publicClient, poseidonAddress, verifier, pool, tusd8, alice } = await deployFixture();

    const poolCode = await publicClient.getCode({ address: pool.address });
    const verifierCode = await publicClient.getCode({ address: verifier.address });
    const poseidonCode = await publicClient.getCode({ address: poseidonAddress });

    const poolBytes = bytecodeByteLength(poolCode);
    const verifierBytes = bytecodeByteLength(verifierCode);
    const poseidonBytes = bytecodeByteLength(poseidonCode);

    console.log(
      `[Bytecode sizes] ShieldedPool=${poolBytes} B, Groth16Verifier=${verifierBytes} B, PoseidonT3=${poseidonBytes} B (limit=${EIP170_LIMIT_BYTES} B)`
    );

    assert.ok(poolBytes > 0 && poolBytes < EIP170_LIMIT_BYTES, `ShieldedPool exceeds EIP-170: ${poolBytes}`);
    assert.ok(
      verifierBytes > 0 && verifierBytes < EIP170_LIMIT_BYTES,
      `Groth16Verifier exceeds EIP-170: ${verifierBytes}`
    );
    assert.ok(
      poseidonBytes > 0 && poseidonBytes < EIP170_LIMIT_BYTES,
      `PoseidonT3 exceeds EIP-170: ${poseidonBytes}`
    );

    const lastRoot = await pool.read.getLastRoot();
    assert.equal(lastRoot, EMPTY_TREE_ROOT, "Constructor root must match EMPTY_TREE_ROOT");
    assert.equal(await pool.read.isKnownRoot([EMPTY_TREE_ROOT]), true);
    assert.equal(await pool.read.isKnownRoot([0n]), false, "isKnownRoot(0) MUST return false");
    assert.equal(await pool.read.assetId(), BigInt(tusd8.address), "assetId must equal uint160(tUSD8)");

    for (let i = 0; i < 20; i++) {
      const solZero = await pool.read.zeros([BigInt(i)]);
      assert.equal(solZero, MERKLE_ZEROS[i], `zeros[${i}] mismatch`);
    }

    // Verify off-chain computeEncryptedNotesHash & computeExtDataHash match Solidity 1:1
    const notes: [Hex, Hex] = [randomPaddedNoteHex(), randomPaddedNoteHex()];
    const expectedNotesHash = computeEncryptedNotesHash(notes);
    assert.equal(await pool.read.computeEncryptedNotesHash([notes]), expectedNotesHash);

    const extData = {
      recipient: zeroAddress,
      publicInflow: 100_000_000n,
      publicOutflow: 0n,
      submitter: alice.account.address,
      deadline: BigInt(Math.floor(Date.now() / 1000) + 3600),
      encryptedNotesHash: expectedNotesHash,
    };
    assert.equal(await pool.read.computeExtDataHash([extData]), computeExtDataHash(extData));
  });

  it("executes Shield -> Private Transfer -> Unshield with real Groth16 proofs, zero fees, and gas report", async () => {
    const { publicClient, tusd8, pool, alice, bob, relayerLike } = await deployFixture();
    const assetId = await pool.read.assetId();
    const tree = new PoseidonMerkleTree();
    const deadline = BigInt(Math.floor(Date.now() / 1000) + 3600);

    const aliceSk = randomFieldElement();
    const alicePk = computeOwnerPubKey(aliceSk);
    const bobSk = randomFieldElement();
    const bobPk = computeOwnerPubKey(bobSk);

    // 1. Alice Shields 100 tUSD8
    const aliceStartBal = await tusd8.read.balanceOf([alice.account.address]);
    await tusd8.write.approve([pool.address, 100_000_000n], { account: alice.account });

    const aliceBlind0 = randomFieldElement();
    const shieldData = await proveTransact({
      root: tree.root,
      assetId,
      recipient: zeroAddress,
      submitter: alice.account.address,
      publicInflow: 100_000_000n,
      publicOutflow: 0n,
      deadline,
      inNotes: [{ isDummy: true }, { isDummy: true }],
      outNotes: [
        { amount: 100_000_000n, ownerPubKey: alicePk, blinding: aliceBlind0 },
        { amount: 0n, ownerPubKey: randomFieldElement(), blinding: randomFieldElement() },
      ],
    });

    const shieldHash = await pool.write.transact(
      [shieldData.proof, shieldData.extData, shieldData.encryptedNotes],
      { account: alice.account }
    );
    const shieldReceipt = await publicClient.waitForTransactionReceipt({ hash: shieldHash });
    assert.equal(shieldReceipt.status, "success");

    tree.insertPair(shieldData.outputCommitmentsBigInt[0], shieldData.outputCommitmentsBigInt[1]);
    assert.equal(await pool.read.nextIndex(), 2);
    assert.equal(await pool.read.getLastRoot(), tree.root);
    assert.equal(await tusd8.read.balanceOf([pool.address]), 100_000_000n);
    assert.equal(await tusd8.read.balanceOf([alice.account.address]), aliceStartBal - 100_000_000n);

    const commitmentLogs = await pool.getEvents.NewCommitment(
      {},
      {
        fromBlock: shieldReceipt.blockNumber,
        toBlock: shieldReceipt.blockNumber,
      }
    );
    assert.equal(commitmentLogs.length, 2);
    assert.equal((commitmentLogs[0].args.encryptedNote!.length - 2) / 2, ENCRYPTED_NOTE_LENGTH);
    assert.equal((commitmentLogs[1].args.encryptedNote!.length - 2) / 2, ENCRYPTED_NOTE_LENGTH);

    // 2. Alice Private Transfers 50 tUSD8 to Bob + 50 tUSD8 change to Alice
    const bobBlind = randomFieldElement();
    const aliceChangeBlind = randomFieldElement();
    const transferData = await proveTransact({
      root: tree.root,
      assetId,
      recipient: zeroAddress,
      submitter: alice.account.address,
      publicInflow: 0n,
      publicOutflow: 0n,
      deadline,
      inNotes: [
        {
          isDummy: false,
          amount: 100_000_000n,
          spendingKey: aliceSk,
          blinding: aliceBlind0,
          leafIndex: 0,
          pathElements: tree.getPathElements(0),
        },
        { isDummy: true },
      ],
      outNotes: [
        { amount: 50_000_000n, ownerPubKey: bobPk, blinding: bobBlind },
        { amount: 50_000_000n, ownerPubKey: alicePk, blinding: aliceChangeBlind },
      ],
    });

    const transferHash = await pool.write.transact(
      [transferData.proof, transferData.extData, transferData.encryptedNotes],
      { account: alice.account }
    );
    const transferReceipt = await publicClient.waitForTransactionReceipt({ hash: transferHash });
    assert.equal(transferReceipt.status, "success");

    tree.insertPair(
      transferData.outputCommitmentsBigInt[0],
      transferData.outputCommitmentsBigInt[1]
    );
    assert.equal(await pool.read.nextIndex(), 4);
    assert.equal(await pool.read.getLastRoot(), tree.root);
    assert.equal(await pool.read.isKnownRoot([EMPTY_TREE_ROOT]), true);
    assert.equal(await tusd8.read.balanceOf([pool.address]), 100_000_000n);
    assert.equal(
      await pool.read.nullifierSpent([transferData.proof.inputNullifiers[0]]),
      true
    );

    // 3. Bob Unshields his 50 tUSD8 note to a fresh recipient address with ZERO fee
    const freshRecipient = relayerLike.account.address;
    const recipientBefore = await tusd8.read.balanceOf([freshRecipient]);

    const unshieldData = await proveTransact({
      root: tree.root,
      assetId,
      recipient: freshRecipient,
      submitter: bob.account.address,
      publicInflow: 0n,
      publicOutflow: 50_000_000n,
      deadline,
      inNotes: [
        {
          isDummy: false,
          amount: 50_000_000n,
          spendingKey: bobSk,
          blinding: bobBlind,
          leafIndex: 2,
          pathElements: tree.getPathElements(2),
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
      { account: bob.account }
    );
    const unshieldReceipt = await publicClient.waitForTransactionReceipt({ hash: unshieldHash });
    assert.equal(unshieldReceipt.status, "success");

    tree.insertPair(
      unshieldData.outputCommitmentsBigInt[0],
      unshieldData.outputCommitmentsBigInt[1]
    );
    assert.equal(await pool.read.nextIndex(), 6);
    assert.equal(await pool.read.getLastRoot(), tree.root);
    assert.equal(await tusd8.read.balanceOf([freshRecipient]), recipientBefore + 50_000_000n);
    assert.equal(await tusd8.read.balanceOf([pool.address]), 50_000_000n);

    console.log(
      `[Gas Report] Shield=${shieldReceipt.gasUsed} | Transfer=${transferReceipt.gasUsed} | Unshield=${unshieldReceipt.gasUsed}`
    );
  });

  it("rejects double spends, duplicate nullifiers, malleability, wrong submitter, expired deadline, and bad roots", async () => {
    const { publicClient, tusd8, pool, alice, bob } = await deployFixture();
    const assetId = await pool.read.assetId();
    const tree = new PoseidonMerkleTree();
    const latestBlock = await publicClient.getBlock();
    const deadline = latestBlock.timestamp + 3600n;

    const aliceSk = randomFieldElement();
    const alicePk = computeOwnerPubKey(aliceSk);
    const blind0 = randomFieldElement();

    await tusd8.write.approve([pool.address, 200_000_000n], { account: alice.account });

    const shield1 = await proveTransact({
      root: tree.root,
      assetId,
      recipient: zeroAddress,
      submitter: alice.account.address,
      publicInflow: 100_000_000n,
      publicOutflow: 0n,
      deadline,
      inNotes: [{ isDummy: true }, { isDummy: true }],
      outNotes: [
        { amount: 100_000_000n, ownerPubKey: alicePk, blinding: blind0 },
        { amount: 0n, ownerPubKey: randomFieldElement(), blinding: randomFieldElement() },
      ],
    });
    await pool.write.transact([shield1.proof, shield1.extData, shield1.encryptedNotes], {
      account: alice.account,
    });
    tree.insertPair(shield1.outputCommitmentsBigInt[0], shield1.outputCommitmentsBigInt[1]);

    // Prepare valid transfer spending leaf 0
    const transfer = await proveTransact({
      root: tree.root,
      assetId,
      recipient: zeroAddress,
      submitter: alice.account.address,
      publicInflow: 0n,
      publicOutflow: 0n,
      deadline,
      inNotes: [
        {
          isDummy: false,
          amount: 100_000_000n,
          spendingKey: aliceSk,
          blinding: blind0,
          leafIndex: 0,
          pathElements: tree.getPathElements(0),
        },
        { isDummy: true },
      ],
      outNotes: [
        { amount: 100_000_000n, ownerPubKey: alicePk, blinding: randomFieldElement() },
        { amount: 0n, ownerPubKey: randomFieldElement(), blinding: randomFieldElement() },
      ],
    });

    // 1. Tamper encryptedNotes[0]
    await expectRevert(
      pool.write.transact(
        [transfer.proof, transfer.extData, [randomPaddedNoteHex(), transfer.encryptedNotes[1]]],
        { account: alice.account }
      ),
      "Encrypted notes hash mismatch"
    );

    // 2. Tamper extData.recipient without updating proof.extDataHash
    await expectRevert(
      pool.write.transact(
        [
          transfer.proof,
          { ...transfer.extData, recipient: bob.account.address },
          transfer.encryptedNotes,
        ],
        { account: alice.account }
      ),
      "ExtData hash mismatch"
    );

    // 3. Tamper extData.deadline AND proof.extDataHash without re-proving -> Invalid ZK proof
    const tamperedExtData = { ...transfer.extData, deadline: deadline + 100n };
    const tamperedHash = computeExtDataHash(tamperedExtData);
    await expectRevert(
      pool.write.transact(
        [{ ...transfer.proof, extDataHash: tamperedHash }, tamperedExtData, transfer.encryptedNotes],
        { account: alice.account }
      ),
      "Invalid ZK proof"
    );

    // 4. Wrong submitter / msg.sender
    await expectRevert(
      pool.write.transact([transfer.proof, transfer.extData, transfer.encryptedNotes], {
        account: bob.account,
      }),
      "Invalid submitter"
    );

    // 5. Expired deadline
    const expiredExt = { ...transfer.extData, deadline: latestBlock.timestamp - 1n };
    await expectRevert(
      pool.write.transact([transfer.proof, expiredExt, transfer.encryptedNotes], {
        account: alice.account,
      }),
      "Transaction expired"
    );

    // 6. Unknown root and root = 0
    await expectRevert(
      pool.write.transact(
        [{ ...transfer.proof, root: 0n }, transfer.extData, transfer.encryptedNotes],
        { account: alice.account }
      ),
      "Unknown Merkle root"
    );
    await expectRevert(
      pool.write.transact(
        [{ ...transfer.proof, root: 12345n }, transfer.extData, transfer.encryptedNotes],
        { account: alice.account }
      ),
      "Unknown Merkle root"
    );

    // 7. Duplicate input nullifiers
    const dupNfProof: ProofStruct = {
      ...transfer.proof,
      inputNullifiers: [transfer.proof.inputNullifiers[0], transfer.proof.inputNullifiers[0]],
    };
    await expectRevert(
      pool.write.transact([dupNfProof, transfer.extData, transfer.encryptedNotes], {
        account: alice.account,
      }),
      "Duplicate input nullifiers"
    );

    // Execute valid transfer, then attempt double-spend with a fresh proof for same leaf 0
    await pool.write.transact([transfer.proof, transfer.extData, transfer.encryptedNotes], {
      account: alice.account,
    });
    tree.insertPair(transfer.outputCommitmentsBigInt[0], transfer.outputCommitmentsBigInt[1]);

    const doubleSpend = await proveTransact({
      root: tree.root,
      assetId,
      recipient: zeroAddress,
      submitter: alice.account.address,
      publicInflow: 0n,
      publicOutflow: 0n,
      deadline,
      inNotes: [
        {
          isDummy: false,
          amount: 100_000_000n,
          spendingKey: aliceSk,
          blinding: blind0,
          leafIndex: 0,
          pathElements: tree.getPathElements(0),
        },
        { isDummy: true },
      ],
      outNotes: [
        { amount: 100_000_000n, ownerPubKey: alicePk, blinding: randomFieldElement() },
        { amount: 0n, ownerPubKey: randomFieldElement(), blinding: randomFieldElement() },
      ],
    });
    await expectRevert(
      pool.write.transact([doubleSpend.proof, doubleSpend.extData, doubleSpend.encryptedNotes], {
        account: alice.account,
      }),
      "Nullifier already spent"
    );
  });

  it("rejects zero recipient on Unshield with an unspent note", async () => {
    const { tusd8, pool, alice } = await deployFixture();
    const assetId = await pool.read.assetId();
    const tree = new PoseidonMerkleTree();
    const deadline = BigInt(Math.floor(Date.now() / 1000) + 3600);

    const aliceSk = randomFieldElement();
    const alicePk = computeOwnerPubKey(aliceSk);
    const blind0 = randomFieldElement();

    await tusd8.write.approve([pool.address, 50_000_000n], { account: alice.account });
    const shield = await proveTransact({
      root: tree.root,
      assetId,
      recipient: zeroAddress,
      submitter: alice.account.address,
      publicInflow: 50_000_000n,
      publicOutflow: 0n,
      deadline,
      inNotes: [{ isDummy: true }, { isDummy: true }],
      outNotes: [
        { amount: 50_000_000n, ownerPubKey: alicePk, blinding: blind0 },
        { amount: 0n, ownerPubKey: randomFieldElement(), blinding: randomFieldElement() },
      ],
    });
    await pool.write.transact([shield.proof, shield.extData, shield.encryptedNotes], {
      account: alice.account,
    });
    tree.insertPair(shield.outputCommitmentsBigInt[0], shield.outputCommitmentsBigInt[1]);

    const badUnshield = await proveTransact({
      root: tree.root,
      assetId,
      recipient: zeroAddress,
      submitter: alice.account.address,
      publicInflow: 0n,
      publicOutflow: 50_000_000n,
      deadline,
      inNotes: [
        {
          isDummy: false,
          amount: 50_000_000n,
          spendingKey: aliceSk,
          blinding: blind0,
          leafIndex: 0,
          pathElements: tree.getPathElements(0),
        },
        { isDummy: true },
      ],
      outNotes: [
        { amount: 0n, ownerPubKey: randomFieldElement(), blinding: randomFieldElement() },
        { amount: 0n, ownerPubKey: randomFieldElement(), blinding: randomFieldElement() },
      ],
    });
    await expectRevert(
      pool.write.transact([badUnshield.proof, badUnshield.extData, badUnshield.encryptedNotes], {
        account: alice.account,
      }),
      "Invalid recipient"
    );
  });

  it("supports repeated dummy-input Shields with zero nullifier collisions and enforces Pausable keeping Unshield open", async () => {
    const { tusd8, pool, deployer, alice, bob } = await deployFixture();
    const assetId = await pool.read.assetId();
    const tree = new PoseidonMerkleTree();
    const deadline = BigInt(Math.floor(Date.now() / 1000) + 3600);

    const aliceSk = randomFieldElement();
    const alicePk = computeOwnerPubKey(aliceSk);
    const aliceBlind = randomFieldElement();

    await tusd8.write.approve([pool.address, 30_000_000n], { account: alice.account });

    // 3 consecutive dummy-input Shields
    for (let i = 0; i < 3; i++) {
      const shield = await proveTransact({
        root: tree.root,
        assetId,
        recipient: zeroAddress,
        submitter: alice.account.address,
        publicInflow: 10_000_000n,
        publicOutflow: 0n,
        deadline,
        inNotes: [{ isDummy: true }, { isDummy: true }],
        outNotes: [
          {
            amount: 10_000_000n,
            ownerPubKey: alicePk,
            blinding: i === 0 ? aliceBlind : randomFieldElement(),
          },
          { amount: 0n, ownerPubKey: randomFieldElement(), blinding: randomFieldElement() },
        ],
      });
      await pool.write.transact([shield.proof, shield.extData, shield.encryptedNotes], {
        account: alice.account,
      });
      tree.insertPair(shield.outputCommitmentsBigInt[0], shield.outputCommitmentsBigInt[1]);
      assert.equal(await pool.read.getLastRoot(), tree.root);
    }

    // Non-owner cannot pause
    await expectRevert(pool.write.pause({ account: alice.account }));

    // Owner pauses pool -> Shield and Private Transfer must revert, Unshield must succeed
    await pool.write.pause({ account: deployer.account });
    assert.equal(await pool.read.paused(), true);

    await tusd8.write.approve([pool.address, 10_000_000n], { account: alice.account });
    const pausedShield = await proveTransact({
      root: tree.root,
      assetId,
      recipient: zeroAddress,
      submitter: alice.account.address,
      publicInflow: 10_000_000n,
      publicOutflow: 0n,
      deadline,
      inNotes: [{ isDummy: true }, { isDummy: true }],
      outNotes: [
        { amount: 10_000_000n, ownerPubKey: alicePk, blinding: randomFieldElement() },
        { amount: 0n, ownerPubKey: randomFieldElement(), blinding: randomFieldElement() },
      ],
    });
    await expectRevert(
      pool.write.transact([pausedShield.proof, pausedShield.extData, pausedShield.encryptedNotes], {
        account: alice.account,
      }),
      "Pool is paused"
    );

    const pausedTransfer = await proveTransact({
      root: tree.root,
      assetId,
      recipient: zeroAddress,
      submitter: alice.account.address,
      publicInflow: 0n,
      publicOutflow: 0n,
      deadline,
      inNotes: [
        {
          isDummy: false,
          amount: 10_000_000n,
          spendingKey: aliceSk,
          blinding: aliceBlind,
          leafIndex: 0,
          pathElements: tree.getPathElements(0),
        },
        { isDummy: true },
      ],
      outNotes: [
        { amount: 10_000_000n, ownerPubKey: alicePk, blinding: randomFieldElement() },
        { amount: 0n, ownerPubKey: randomFieldElement(), blinding: randomFieldElement() },
      ],
    });
    await expectRevert(
      pool.write.transact(
        [pausedTransfer.proof, pausedTransfer.extData, pausedTransfer.encryptedNotes],
        { account: alice.account }
      ),
      "Pool is paused"
    );

    // Unshield works while paused!
    const bobBefore = await tusd8.read.balanceOf([bob.account.address]);
    const unshieldWhilePaused = await proveTransact({
      root: tree.root,
      assetId,
      recipient: bob.account.address,
      submitter: alice.account.address,
      publicInflow: 0n,
      publicOutflow: 10_000_000n,
      deadline,
      inNotes: [
        {
          isDummy: false,
          amount: 10_000_000n,
          spendingKey: aliceSk,
          blinding: aliceBlind,
          leafIndex: 0,
          pathElements: tree.getPathElements(0),
        },
        { isDummy: true },
      ],
      outNotes: [
        { amount: 0n, ownerPubKey: randomFieldElement(), blinding: randomFieldElement() },
        { amount: 0n, ownerPubKey: randomFieldElement(), blinding: randomFieldElement() },
      ],
    });
    await pool.write.transact(
      [
        unshieldWhilePaused.proof,
        unshieldWhilePaused.extData,
        unshieldWhilePaused.encryptedNotes,
      ],
      { account: alice.account }
    );
    tree.insertPair(
      unshieldWhilePaused.outputCommitmentsBigInt[0],
      unshieldWhilePaused.outputCommitmentsBigInt[1]
    );
    assert.equal(await tusd8.read.balanceOf([bob.account.address]), bobBefore + 10_000_000n);

    // Unpause restores Shield
    await pool.write.unpause({ account: deployer.account });
    const resumedShield = await proveTransact({
      root: tree.root,
      assetId,
      recipient: zeroAddress,
      submitter: alice.account.address,
      publicInflow: 10_000_000n,
      publicOutflow: 0n,
      deadline,
      inNotes: [{ isDummy: true }, { isDummy: true }],
      outNotes: [
        { amount: 10_000_000n, ownerPubKey: alicePk, blinding: randomFieldElement() },
        { amount: 0n, ownerPubKey: randomFieldElement(), blinding: randomFieldElement() },
      ],
    });
    await pool.write.transact(
      [resumedShield.proof, resumedShield.extData, resumedShield.encryptedNotes],
      { account: alice.account }
    );
  });

  it("evicts oldest root on 512-root ring buffer wrap-around and rejects stale root", async () => {
    const { viem, publicClient, deployer, alice } = await network.create().then(async ({ viem }) => {
      const publicClient = await viem.getPublicClient();
      const [deployer, alice] = await viem.getWalletClients();
      return { viem, publicClient, deployer, alice };
    });

    const poseidonHash = await deployer.deployContract({
      abi: [],
      bytecode: PoseidonT3.bytecode as Hex,
    });
    const poseidonReceipt = await publicClient.waitForTransactionReceipt({ hash: poseidonHash });
    const tusd8 = await viem.deployContract("MockERC20");
    const mockVerifier = await viem.deployContract("MockVerifier");
    const pool = await viem.deployContract(
      "ShieldedPool",
      [tusd8.address, mockVerifier.address, deployer.account.address],
      {
        libraries: {
          [POSEIDON_T3_LIB_KEY]: poseidonReceipt.contractAddress!,
        },
      }
    );

    const tree = new PoseidonMerkleTree();
    const notes: [Hex, Hex] = ["0x11", "0x22"];
    const notesHash = computeEncryptedNotesHash(notes);
    const deadline = BigInt(Math.floor(Date.now() / 1000) + 86400);

    const recordedRoots: bigint[] = [EMPTY_TREE_ROOT];

    // Push 512 transactions -> roots[0] (EMPTY_TREE_ROOT) is overwritten on the 512th tx
    for (let i = 0; i < 512; i++) {
      const extData = {
        recipient: zeroAddress,
        publicInflow: 0n,
        publicOutflow: 0n,
        submitter: alice.account.address,
        deadline,
        encryptedNotesHash: notesHash,
      };
      const extDataHash = computeExtDataHash(extData);
      const cm0 = BigInt(i * 2 + 1);
      const cm1 = BigInt(i * 2 + 2);
      const nf0 = BigInt(1_000_000 + i * 2);
      const nf1 = BigInt(1_000_000 + i * 2 + 1);

      const proof: ProofStruct = {
        pA: [0n, 0n],
        pB: [
          [0n, 0n],
          [0n, 0n],
        ],
        pC: [0n, 0n],
        root: tree.root,
        publicInflow: 0n,
        publicOutflow: 0n,
        extDataHash,
        inputNullifiers: [bigintToBytes32(nf0), bigintToBytes32(nf1)],
        outputCommitments: [bigintToBytes32(cm0), bigintToBytes32(cm1)],
      };

      await pool.write.transact([proof, extData, notes], { account: alice.account });
      tree.insertPair(cm0, cm1);
      recordedRoots.push(tree.root);
    }

    assert.equal(await pool.read.nextIndex(), 1024);
    assert.equal(await pool.read.getLastRoot(), recordedRoots[512]);
    assert.equal(
      await pool.read.isKnownRoot([recordedRoots[0]]),
      false,
      "EMPTY_TREE_ROOT must be evicted after 512 insertions"
    );
    assert.equal(await pool.read.isKnownRoot([recordedRoots[1]]), true, "Root 1 must remain known");
    assert.equal(await pool.read.isKnownRoot([recordedRoots[512]]), true, "Root 512 must be known");
    assert.equal(await pool.read.isKnownRoot([0n]), false, "Zero root must never match");

    // Attempting to transact against evicted root[0] must revert
    const extData = {
      recipient: zeroAddress,
      publicInflow: 0n,
      publicOutflow: 0n,
      submitter: alice.account.address,
      deadline,
      encryptedNotesHash: notesHash,
    };
    const staleProof: ProofStruct = {
      pA: [0n, 0n],
      pB: [
        [0n, 0n],
        [0n, 0n],
      ],
      pC: [0n, 0n],
      root: recordedRoots[0],
      publicInflow: 0n,
      publicOutflow: 0n,
      extDataHash: computeExtDataHash(extData),
      inputNullifiers: [bigintToBytes32(9_999_001n), bigintToBytes32(9_999_002n)],
      outputCommitments: [bigintToBytes32(2001n), bigintToBytes32(2002n)],
    };
    await expectRevert(
      pool.write.transact([staleProof, extData, notes], { account: alice.account }),
      "Unknown Merkle root"
    );

    void VECTORS;
  });
});
