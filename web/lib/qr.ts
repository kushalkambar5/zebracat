import { parseTusd8 } from "@/lib/format";
import { isValidShieldedAddress } from "@/lib/keys";

export interface ParsedPaymentQr {
  shieldedAddress: string;
  amount?: string;
  memo?: string;
}

/**
 * Parses a scanned QR payload from Zebracat's Receive page:
 * - Raw shielded address (`zc1...`)
 * - Payment link URL (`https://.../pay?shielded=zc1...&amount=...&memo=...`)
 * - Relative payment path (`/pay?shielded=zc1...`)
 * - `zebracat:` URI (`zebracat:zc1...?amount=...&memo=...`)
 */
export function parsePaymentQrPayload(raw: string): ParsedPaymentQr | null {
  const trimmed = raw.trim();
  if (!trimmed) return null;

  // 1. Direct shielded address
  if (isValidShieldedAddress(trimmed)) {
    return { shieldedAddress: trimmed };
  }

  // 2. Try parsing as URL or relative path
  try {
    const url = trimmed.startsWith("/") || trimmed.startsWith("?")
      ? new URL(trimmed, "https://zebracat.local")
      : new URL(trimmed);

    const shieldedParam = url.searchParams.get("shielded")?.trim() ?? "";
    const candidateAddress =
      shieldedParam ||
      (url.protocol === "zebracat:" ? url.pathname.replace(/^\/+/, "").trim() : "");

    if (!candidateAddress || !isValidShieldedAddress(candidateAddress)) {
      return null;
    }

    const result: ParsedPaymentQr = {
      shieldedAddress: candidateAddress,
    };

    const amountParam = url.searchParams.get("amount")?.trim();
    if (amountParam && parseTusd8(amountParam) !== null) {
      result.amount = amountParam;
    }

    const memoParam = url.searchParams.get("memo")?.trim();
    if (memoParam) {
      result.memo = memoParam;
    }

    return result;
  } catch {
    return null;
  }
}
