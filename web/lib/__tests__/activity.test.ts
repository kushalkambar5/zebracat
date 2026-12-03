import type { Address, Hex } from "viem";
import { describe, expect, it } from "vitest";
import {
  buildActivityTransactions,
  filterActivityTransactions,
} from "../activity";
import type { ShieldedNoteRecord } from "../notes";
import type { RawTransactLog } from "../sync";
import { TUSD8_ASSET_ID } from "../wagmi";

const MY_OWNER = 111111n;
const OTHER_OWNER = 222222n;
const SUBMITTER = "0x3333333333333333333333333333333333333333" as Address;

const TX_DEPOSIT = ("0x" + "aa".repeat(32)) as Hex;
const TX_SEND = ("0x" + "bb".repeat(32)) as Hex;
const TX_RECEIVE = ("0x" + "cc".repeat(32)) as Hex;
const TX_PARTIAL_WITHDRAW = ("0x" + "dd".repeat(32)) as Hex;
const TX_FULL_WITHDRAW = ("0x" + "ee".repeat(32)) as Hex;
const TX_MERGE = ("0x" + "ff".repeat(32)) as Hex;

function makeNote(overrides: Partial<ShieldedNoteRecord>): ShieldedNoteRecord {
  const direction = overrides.direction ?? "incoming";
  const leafIndex = overrides.leafIndex ?? 0;
  const commitment = overrides.commitment ?? BigInt(1000 + leafIndex);
  return {
    id: `${direction}:${leafIndex}:${commitment}`,
    direction,
    commitment,
    leafIndex,
    amount: 1_000_000n,
    assetId: TUSD8_ASSET_ID,
    ownerPubKey: MY_OWNER,
    blinding: BigInt(5000 + leafIndex),
    memo: "",
    senderStatus: "anonymous",
    spent: false,
    spendable: direction === "incoming",
    txHash: TX_DEPOSIT,
    blockNumber: 100n,
    ...overrides,
  };
}

describe("activity.ts — 1-row-per-transaction grouping", () => {
  it("groups deposit (2 raw notes) and private send with change (3 raw notes) into exactly 2 transactions", () => {
    const depositNotes: ShieldedNoteRecord[] = [
      makeNote({
        direction: "incoming",
        leafIndex: 0,
        amount: 1_000_000n,
        ownerPubKey: MY_OWNER,
        nullifier: 9001n,
        spent: true,
        txHash: TX_DEPOSIT,
        blockNumber: 4735668n,
      }),
      makeNote({
        direction: "outgoing",
        leafIndex: 0,
        amount: 1_000_000n,
        ownerPubKey: MY_OWNER,
        txHash: TX_DEPOSIT,
        blockNumber: 4735668n,
      }),
    ];

    const sendNotes: ShieldedNoteRecord[] = [
      makeNote({
        direction: "outgoing",
        leafIndex: 2,
        amount: 500_000n,
        ownerPubKey: OTHER_OWNER,
        senderStatus: "verified",
        senderAddress: "zc1qyg5942000000000000000000000000000037afa",
        txHash: TX_SEND,
        blockNumber: 4735794n,
      }),
      makeNote({
        direction: "incoming",
        leafIndex: 3,
        amount: 500_000n,
        ownerPubKey: MY_OWNER,
        memo: "Change",
        nullifier: 9003n,
        spent: false,
        txHash: TX_SEND,
        blockNumber: 4735794n,
      }),
      makeNote({
        direction: "outgoing",
        leafIndex: 3,
        amount: 500_000n,
        ownerPubKey: MY_OWNER,
        memo: "Change",
        txHash: TX_SEND,
        blockNumber: 4735794n,
      }),
    ];

    const transactLogs: RawTransactLog[] = [
      {
        submitter: SUBMITTER,
        publicInflow: 1_000_000n,
        publicOutflow: 0n,
        firstLeafIndex: 0,
        txHash: TX_DEPOSIT,
        blockNumber: 4735668n,
      },
      {
        submitter: SUBMITTER,
        publicInflow: 0n,
        publicOutflow: 0n,
        firstLeafIndex: 2,
        txHash: TX_SEND,
        blockNumber: 4735794n,
      },
    ];

    const txs = buildActivityTransactions({
      notes: [...depositNotes, ...sendNotes],
      myOwnerPubKey: MY_OWNER,
      transactLogs,
      nullifierTxMap: { "9001": TX_SEND },
    });

    expect(txs).toHaveLength(2);

    // Most recent first: Private send
    expect(txs[0].txHash).toBe(TX_SEND);
    expect(txs[0].type).toBe("sent");
    expect(txs[0].amount).toBe(500_000n);
    expect(txs[0].headline).toBe("0.50 tUSD8 sent");
    expect(txs[0].balanceImpact).toBe("out");
    expect(txs[0].changeAmount).toBe(500_000n);
    expect(txs[0].memo).toBeUndefined(); // "Change" memo suppressed
    expect(txs[0].senderStatus).toBe("verified");
    expect(txs[0].receiptNote?.leafIndex).toBe(2);

    // Earlier: Deposit
    expect(txs[1].txHash).toBe(TX_DEPOSIT);
    expect(txs[1].type).toBe("deposit");
    expect(txs[1].amount).toBe(1_000_000n);
    expect(txs[1].headline).toBe("1.00 tUSD8 deposited to Shielded account");
    expect(txs[1].balanceImpact).toBe("in");
    expect(txs[1].noteStatus).toBe("spent");
    expect(txs[1].receiptNote?.leafIndex).toBe(0);

    // Fallback without Transact logs still classifies both identically
    const fallbackTxs = buildActivityTransactions({
      notes: [...depositNotes, ...sendNotes],
      myOwnerPubKey: MY_OWNER,
    });
    expect(fallbackTxs).toHaveLength(2);
    expect(fallbackTxs[0].type).toBe("sent");
    expect(fallbackTxs[0].amount).toBe(500_000n);
    expect(fallbackTxs[1].type).toBe("deposit");
    expect(fallbackTxs[1].amount).toBe(1_000_000n);
  });

  it("classifies received transfers, partial withdrawals, full withdrawals (0 output notes), and merges", () => {
    const notes: ShieldedNoteRecord[] = [
      // Received from someone else
      makeNote({
        direction: "incoming",
        leafIndex: 4,
        amount: 2_000_000n,
        ownerPubKey: MY_OWNER,
        memo: "Invoice #42",
        senderStatus: "verified",
        senderAddress: "zc1qsender",
        nullifier: 9004n,
        spent: true,
        txHash: TX_RECEIVE,
        blockNumber: 200n,
      }),
      // Partial withdrawal change note
      makeNote({
        direction: "incoming",
        leafIndex: 6,
        amount: 750_000n,
        ownerPubKey: MY_OWNER,
        memo: "Unshield change",
        nullifier: 9006n,
        spent: true,
        txHash: TX_PARTIAL_WITHDRAW,
        blockNumber: 210n,
      }),
      makeNote({
        direction: "outgoing",
        leafIndex: 6,
        amount: 750_000n,
        ownerPubKey: MY_OWNER,
        memo: "Unshield change",
        txHash: TX_PARTIAL_WITHDRAW,
        blockNumber: 210n,
      }),
      // Merge notes
      makeNote({
        direction: "incoming",
        leafIndex: 10,
        amount: 3_000_000n,
        ownerPubKey: MY_OWNER,
        memo: "Consolidate shielded notes",
        nullifier: 9010n,
        spent: false,
        txHash: TX_MERGE,
        blockNumber: 230n,
      }),
      makeNote({
        direction: "outgoing",
        leafIndex: 10,
        amount: 3_000_000n,
        ownerPubKey: MY_OWNER,
        memo: "Consolidate shielded notes",
        txHash: TX_MERGE,
        blockNumber: 230n,
      }),
    ];

    const transactLogs: RawTransactLog[] = [
      {
        submitter: SUBMITTER,
        publicInflow: 0n,
        publicOutflow: 0n,
        firstLeafIndex: 4,
        txHash: TX_RECEIVE,
        blockNumber: 200n,
      },
      {
        submitter: SUBMITTER,
        publicInflow: 0n,
        publicOutflow: 1_250_000n,
        firstLeafIndex: 6,
        txHash: TX_PARTIAL_WITHDRAW,
        blockNumber: 210n,
      },
      {
        submitter: SUBMITTER,
        publicInflow: 0n,
        publicOutflow: 750_000n,
        firstLeafIndex: 8,
        txHash: TX_FULL_WITHDRAW,
        blockNumber: 220n,
      },
      {
        submitter: SUBMITTER,
        publicInflow: 0n,
        publicOutflow: 0n,
        firstLeafIndex: 10,
        txHash: TX_MERGE,
        blockNumber: 230n,
      },
    ];

    const txs = buildActivityTransactions({
      notes,
      myOwnerPubKey: MY_OWNER,
      transactLogs,
      nullifierTxMap: {
        "9004": TX_PARTIAL_WITHDRAW,
        "9006": TX_FULL_WITHDRAW,
      },
    });

    expect(txs).toHaveLength(4);

    // Block 230: Merge
    expect(txs[0].type).toBe("consolidate");
    expect(txs[0].headline).toBe("3.00 tUSD8 notes merged");

    // Block 220: Full withdrawal (0 decrypted notes, detected via spent nullifier + Transact)
    expect(txs[1].txHash).toBe(TX_FULL_WITHDRAW);
    expect(txs[1].type).toBe("withdrawal");
    expect(txs[1].amount).toBe(750_000n);
    expect(txs[1].headline).toBe("0.75 tUSD8 withdrawn to Public wallet");
    expect(txs[1].receiptNote).toBeUndefined();

    // Block 210: Partial withdrawal
    expect(txs[2].txHash).toBe(TX_PARTIAL_WITHDRAW);
    expect(txs[2].type).toBe("withdrawal");
    expect(txs[2].amount).toBe(1_250_000n);
    expect(txs[2].changeAmount).toBe(750_000n);
    expect(txs[2].headline).toBe("1.25 tUSD8 withdrawn to Public wallet");

    // Block 200: Received
    expect(txs[3].txHash).toBe(TX_RECEIVE);
    expect(txs[3].type).toBe("received");
    expect(txs[3].amount).toBe(2_000_000n);
    expect(txs[3].memo).toBe("Invoice #42");
    expect(txs[3].headline).toBe("2.00 tUSD8 received");

    // Filter checks
    expect(filterActivityTransactions(txs, "withdrawal")).toHaveLength(2);
    expect(filterActivityTransactions(txs, "received")).toHaveLength(1);
    expect(filterActivityTransactions(txs, "deposit")).toHaveLength(0);
  });
});
