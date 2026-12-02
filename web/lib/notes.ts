import { poseidon3 } from "poseidon-lite";
import type { SenderVerificationStatus } from "./crypto";

export interface ShieldedNoteRecord {
  id: string;
  direction: "incoming" | "outgoing";
  commitment: bigint;
  leafIndex: number;
  amount: bigint;
  assetId: bigint;
  ownerPubKey: bigint;
  blinding: bigint;
  memo: string;
  senderStatus: SenderVerificationStatus;
  senderAddress?: string;
  senderSig?: Uint8Array;
  nullifier?: bigint;
  spent: boolean;
  spendable: boolean;
  txHash: string;
  blockNumber: bigint;
}

export function computeNoteNullifier(
  commitment: bigint,
  leafIndex: number,
  spendingKey: bigint
): bigint {
  return poseidon3([commitment, BigInt(leafIndex), spendingKey]);
}

export type CoinSelectionResult =
  | {
      status: "selected";
      selectedNotes: ShieldedNoteRecord[];
      totalInputAmount: bigint;
      changeAmount: bigint;
    }
  | {
      status: "needs_merge";
      mergeCandidates: [ShieldedNoteRecord, ShieldedNoteRecord];
      maxSingleTx: bigint;
      totalBalance: bigint;
    }
  | {
      status: "insufficient_balance";
      totalBalance: bigint;
    };

export function getSpendableNotes(notes: ShieldedNoteRecord[]): ShieldedNoteRecord[] {
  return notes.filter((n) => n.direction === "incoming" && n.spendable && !n.spent && n.amount > 0n);
}

export function getShieldedBalance(notes: ShieldedNoteRecord[]): bigint {
  return getSpendableNotes(notes).reduce((acc, n) => acc + n.amount, 0n);
}

/**
 * 2-in-2-out coin selection:
 *  1) Smallest single unspent note >= targetAmount
 *  2) Best pair of 2 unspent notes summing >= targetAmount (minimizing overage)
 *  3) If targetAmount <= totalBalance but > top-2 sum, return "needs_merge" with top-2 candidates
 */
export function selectNotesForSpend(
  notes: ShieldedNoteRecord[],
  targetAmount: bigint
): CoinSelectionResult {
  const unspent = getSpendableNotes(notes);
  const totalBalance = unspent.reduce((acc, n) => acc + n.amount, 0n);

  if (targetAmount <= 0n || targetAmount > totalBalance) {
    return { status: "insufficient_balance", totalBalance };
  }

  // Sort ascending by amount for smallest-fit single-note selection
  const asc = [...unspent].sort((a, b) =>
    a.amount < b.amount ? -1 : a.amount > b.amount ? 1 : a.leafIndex - b.leafIndex
  );

  for (const note of asc) {
    if (note.amount >= targetAmount) {
      return {
        status: "selected",
        selectedNotes: [note],
        totalInputAmount: note.amount,
        changeAmount: note.amount - targetAmount,
      };
    }
  }

  // Find pair of 2 notes >= targetAmount with minimum excess
  let bestPair: [ShieldedNoteRecord, ShieldedNoteRecord] | null = null;
  let bestSum = 0n;

  for (let i = 0; i < asc.length; i++) {
    for (let j = i + 1; j < asc.length; j++) {
      const sum = asc[i].amount + asc[j].amount;
      if (sum >= targetAmount) {
        if (!bestPair || sum < bestSum) {
          bestPair = [asc[i], asc[j]];
          bestSum = sum;
        }
      }
    }
  }

  if (bestPair) {
    return {
      status: "selected",
      selectedNotes: bestPair,
      totalInputAmount: bestSum,
      changeAmount: bestSum - targetAmount,
    };
  }

  // targetAmount <= totalBalance, so there must be >= 3 notes and top-2 < targetAmount
  const desc = [...asc].reverse();
  const mergeCandidates: [ShieldedNoteRecord, ShieldedNoteRecord] = [desc[0], desc[1]];
  return {
    status: "needs_merge",
    mergeCandidates,
    maxSingleTx: desc[0].amount + desc[1].amount,
    totalBalance,
  };
}

export interface MergeNotesPlan {
  inputNotes: [ShieldedNoteRecord, ShieldedNoteRecord];
  recipientAddress: string;
  consolidatedAmount: bigint;
  memo: string;
}

export function buildMergeNotesPlan(
  mergeCandidates: [ShieldedNoteRecord, ShieldedNoteRecord],
  selfAddress: string
): MergeNotesPlan {
  return {
    inputNotes: mergeCandidates,
    recipientAddress: selfAddress,
    consolidatedAmount: mergeCandidates[0].amount + mergeCandidates[1].amount,
    memo: "Consolidate shielded notes",
  };
}
