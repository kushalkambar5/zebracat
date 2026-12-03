import type { SenderVerificationStatus } from "./crypto";
import { formatTusd8 } from "./format";
import type { ShieldedNoteRecord } from "./notes";
import type { RawTransactLog } from "./sync";

export type ActivityType =
  | "deposit"
  | "sent"
  | "received"
  | "withdrawal"
  | "consolidate"
  | "self";

export type ActivityFilter =
  | "all"
  | "deposit"
  | "sent"
  | "received"
  | "withdrawal";

export interface ActivityTransaction {
  txHash: string;
  blockNumber: bigint;
  type: ActivityType;
  amount: bigint;
  /** How this transaction affects the user's shielded balance */
  balanceImpact: "in" | "out" | "neutral";
  /** Short badge label, e.g. "Deposit", "Sent", "Received", "Withdrawal" */
  badgeLabel: string;
  /** User-friendly primary sentence, e.g. "1.00 tUSD8 deposited to Shielded account" */
  headline: string;
  /** Concise secondary description */
  subtitle: string;
  /** User-written memo (excludes internal change memos) */
  memo?: string;
  /** Sender attribution on private transfers */
  senderStatus?: SenderVerificationStatus;
  senderAddress?: string;
  /** Primary note to export as a payment receipt */
  receiptNote?: ShieldedNoteRecord;
  /** Change amount returned to self in this tx, if any */
  changeAmount?: bigint;
  /** Spendable status for notes received by this user */
  noteStatus?: "spendable" | "spent";
  /** Unique leaf indices associated with this transaction */
  leafIndices: number[];
  /** Underlying decrypted notes for optional technical inspection */
  notes: ShieldedNoteRecord[];
}

const INTERNAL_CHANGE_MEMOS = new Set(["Change", "Unshield change", "Withdrawal change"]);
const CONSOLIDATE_MEMO = "Consolidate shielded notes";

function sumAmounts(notes: ShieldedNoteRecord[]): bigint {
  return notes.reduce((acc, n) => acc + n.amount, 0n);
}

function deriveNoteStatus(
  incomingNotes: ShieldedNoteRecord[]
): "spendable" | "spent" | undefined {
  const nonZero = incomingNotes.filter((n) => n.amount > 0n);
  if (nonZero.length === 0) return undefined;
  return nonZero.every((n) => n.spent) ? "spent" : "spendable";
}

function cleanUserMemo(memo?: string): string | undefined {
  if (!memo) return undefined;
  const trimmed = memo.trim();
  if (!trimmed || INTERNAL_CHANGE_MEMOS.has(trimmed)) return undefined;
  return trimmed;
}

/**
 * Groups raw shielded note records, on-chain Transact events, and spent nullifier
 * tx hashes into exactly one human-friendly entry per on-chain transaction.
 */
export function buildActivityTransactions(params: {
  notes: ShieldedNoteRecord[];
  myOwnerPubKey: bigint;
  transactLogs?: RawTransactLog[];
  nullifierTxMap?: Record<string, string>;
}): ActivityTransaction[] {
  const { notes, myOwnerPubKey, transactLogs = [], nullifierTxMap = {} } = params;

  const notesByTx = new Map<string, ShieldedNoteRecord[]>();
  const txHashDisplay = new Map<string, string>();
  const blockByTx = new Map<string, bigint>();

  for (const note of notes) {
    const key = note.txHash.toLowerCase();
    txHashDisplay.set(key, note.txHash);
    blockByTx.set(key, note.blockNumber);
    const list = notesByTx.get(key);
    if (list) {
      list.push(note);
    } else {
      notesByTx.set(key, [note]);
    }
  }

  const transactByTx = new Map<string, RawTransactLog>();
  for (const txLog of transactLogs) {
    const key = txLog.txHash.toLowerCase();
    transactByTx.set(key, txLog);
    if (!txHashDisplay.has(key)) {
      txHashDisplay.set(key, txLog.txHash);
    }
    if (!blockByTx.has(key)) {
      blockByTx.set(key, txLog.blockNumber);
    }
  }

  // Map each spending txHash -> our incoming notes spent in that tx
  const spentInputsByTx = new Map<string, ShieldedNoteRecord[]>();
  for (const note of notes) {
    if (note.direction !== "incoming" || note.nullifier === undefined) continue;
    const spentTx = nullifierTxMap[note.nullifier.toString()];
    if (!spentTx) continue;
    const key = spentTx.toLowerCase();
    if (!txHashDisplay.has(key)) {
      txHashDisplay.set(key, spentTx);
    }
    const list = spentInputsByTx.get(key);
    if (list) {
      list.push(note);
    } else {
      spentInputsByTx.set(key, [note]);
    }
  }

  const allTxKeys = new Set<string>([
    ...notesByTx.keys(),
    ...spentInputsByTx.keys(),
  ]);

  const items: ActivityTransaction[] = [];

  for (const txKey of allTxKeys) {
    const txNotes = notesByTx.get(txKey) ?? [];
    const txEvent = transactByTx.get(txKey);
    const spentInputs = spentInputsByTx.get(txKey) ?? [];
    const txHash = txHashDisplay.get(txKey) ?? txKey;
    const blockNumber = txEvent?.blockNumber ?? blockByTx.get(txKey) ?? 0n;

    const externalOutgoing = txNotes.filter(
      (n) => n.direction === "outgoing" && n.ownerPubKey !== myOwnerPubKey
    );
    const selfIncoming = txNotes.filter(
      (n) => n.direction === "incoming" && n.ownerPubKey === myOwnerPubKey
    );
    const selfOutgoing = txNotes.filter(
      (n) => n.direction === "outgoing" && n.ownerPubKey === myOwnerPubKey
    );

    const selfOutgoingLeafSet = new Set(selfOutgoing.map((n) => n.leafIndex));
    const fromOthersIncoming = selfIncoming.filter(
      (n) => !selfOutgoingLeafSet.has(n.leafIndex)
    );

    const leafIndices = Array.from(new Set(txNotes.map((n) => n.leafIndex))).sort(
      (a, b) => a - b
    );

    // 1. Deposit (Shield): publicInflow > 0, or self-created note with no spent inputs and no external recipient
    const isDepositByEvent =
      txEvent !== undefined &&
      txEvent.publicInflow > 0n &&
      txEvent.publicOutflow === 0n;
    const isDepositByFallback =
      txEvent === undefined &&
      externalOutgoing.length === 0 &&
      spentInputs.length === 0 &&
      selfIncoming.length > 0 &&
      selfOutgoing.length > 0 &&
      !selfIncoming.some(
        (n) =>
          n.memo === "Unshield change" ||
          n.memo === "Withdrawal change" ||
          n.memo === CONSOLIDATE_MEMO
      );

    if (isDepositByEvent || isDepositByFallback) {
      const amount =
        txEvent && txEvent.publicInflow > 0n
          ? txEvent.publicInflow
          : sumAmounts(selfIncoming);
      const primary = selfIncoming[0] ?? selfOutgoing[0];
      items.push({
        txHash,
        blockNumber,
        type: "deposit",
        amount,
        balanceImpact: "in",
        badgeLabel: "Deposit",
        headline: `${formatTusd8(amount)} tUSD8 deposited`,
        subtitle: "Wallet → Private account",
        memo: cleanUserMemo(primary?.memo),
        receiptNote: primary,
        noteStatus: deriveNoteStatus(selfIncoming),
        leafIndices,
        notes: txNotes,
      });
      continue;
    }

    // 2. Withdrawal: publicOutflow > 0, or withdrawal change fallback
    const isWithdrawalByEvent =
      txEvent !== undefined && txEvent.publicOutflow > 0n;
    const isWithdrawalByFallback =
      txEvent === undefined &&
      externalOutgoing.length === 0 &&
      selfIncoming.some(
        (n) => n.memo === "Unshield change" || n.memo === "Withdrawal change"
      );

    if (isWithdrawalByEvent || isWithdrawalByFallback) {
      const changeTotal = sumAmounts(selfIncoming);
      const spentTotal = sumAmounts(spentInputs);
      const amount =
        txEvent && txEvent.publicOutflow > 0n
          ? txEvent.publicOutflow
          : spentTotal > changeTotal
            ? spentTotal - changeTotal
            : 0n;

      items.push({
        txHash,
        blockNumber,
        type: "withdrawal",
        amount,
        balanceImpact: "out",
        badgeLabel: "Withdrawal",
        headline:
          amount > 0n
            ? `${formatTusd8(amount)} tUSD8 withdrawn`
            : "Withdrawn to wallet",
        subtitle: "Private account → Wallet",
        changeAmount: changeTotal > 0n ? changeTotal : undefined,
        leafIndices,
        notes: txNotes,
      });
      continue;
    }

    // 3. Sent (Private transfer to another zc1... address)
    if (externalOutgoing.length > 0) {
      const amount = sumAmounts(externalOutgoing);
      const primary = externalOutgoing[0];
      const changeTotal = sumAmounts(selfIncoming);
      items.push({
        txHash,
        blockNumber,
        type: "sent",
        amount,
        balanceImpact: "out",
        badgeLabel: "Sent",
        headline: `${formatTusd8(amount)} tUSD8 sent`,
        subtitle: "Private transfer",
        memo: cleanUserMemo(primary.memo),
        senderStatus: primary.senderStatus,
        senderAddress: primary.senderAddress,
        receiptNote: primary,
        changeAmount: changeTotal > 0n ? changeTotal : undefined,
        leafIndices,
        notes: txNotes,
      });
      continue;
    }

    // 4. Received (Private transfer from another zc1... address)
    if (fromOthersIncoming.length > 0) {
      const amount = sumAmounts(fromOthersIncoming);
      const primary = fromOthersIncoming[0];
      items.push({
        txHash,
        blockNumber,
        type: "received",
        amount,
        balanceImpact: "in",
        badgeLabel: "Received",
        headline: `${formatTusd8(amount)} tUSD8 received`,
        subtitle: "Private transfer",
        memo: cleanUserMemo(primary.memo),
        senderStatus: primary.senderStatus,
        senderAddress: primary.senderAddress,
        receiptNote: primary,
        noteStatus: deriveNoteStatus(fromOthersIncoming),
        leafIndices,
        notes: txNotes,
      });
      continue;
    }

    // 5. Consolidate (Combine balance)
    if (
      selfIncoming.length > 0 &&
      selfIncoming.some((n) => n.memo === CONSOLIDATE_MEMO)
    ) {
      const amount = sumAmounts(selfIncoming);
      const primary = selfIncoming[0];
      items.push({
        txHash,
        blockNumber,
        type: "consolidate",
        amount,
        balanceImpact: "neutral",
        badgeLabel: "Combined",
        headline: `${formatTusd8(amount)} tUSD8 combined`,
        subtitle: "Balance combined",
        receiptNote: primary,
        noteStatus: deriveNoteStatus(selfIncoming),
        leafIndices,
        notes: txNotes,
      });
      continue;
    }

    // 6. Self-transfer (private transfer to own private address)
    if (selfIncoming.length > 0 || selfOutgoing.length > 0) {
      const nonChangeNotes = selfIncoming.filter(
        (n) => !INTERNAL_CHANGE_MEMOS.has(n.memo)
      );
      const targetNotes =
        nonChangeNotes.length > 0
          ? nonChangeNotes
          : selfIncoming.length > 0
            ? selfIncoming
            : selfOutgoing;
      const amount = sumAmounts(targetNotes);
      const primary = targetNotes[0];
      const changeNotes = selfIncoming.filter((n) =>
        INTERNAL_CHANGE_MEMOS.has(n.memo)
      );
      const changeTotal = sumAmounts(changeNotes);

      items.push({
        txHash,
        blockNumber,
        type: "self",
        amount,
        balanceImpact: "neutral",
        badgeLabel: "Self",
        headline: `${formatTusd8(amount)} tUSD8 self-transfer`,
        subtitle: "Private account → Private account",
        memo: cleanUserMemo(primary.memo),
        senderStatus: primary.senderStatus,
        senderAddress: primary.senderAddress,
        receiptNote: primary,
        changeAmount: changeTotal > 0n ? changeTotal : undefined,
        noteStatus: deriveNoteStatus(selfIncoming),
        leafIndices,
        notes: txNotes,
      });
    }
  }

  return items.sort((a, b) => {
    if (b.blockNumber !== a.blockNumber) {
      return b.blockNumber > a.blockNumber ? 1 : -1;
    }
    const maxLeafA = a.leafIndices.length > 0 ? a.leafIndices[a.leafIndices.length - 1] : -1;
    const maxLeafB = b.leafIndices.length > 0 ? b.leafIndices[b.leafIndices.length - 1] : -1;
    return maxLeafB - maxLeafA;
  });
}

export function filterActivityTransactions(
  transactions: ActivityTransaction[],
  filter: ActivityFilter
): ActivityTransaction[] {
  if (filter === "all") return transactions;
  return transactions.filter((tx) => tx.type === filter);
}
