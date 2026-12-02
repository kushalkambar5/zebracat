export const TUSD8_DECIMALS = 6;
const DECIMAL_BASE = 1_000_000n;

export function formatTusd8(amount: bigint, minDecimals = 2): string {
  const negative = amount < 0n;
  const abs = negative ? -amount : amount;
  const whole = abs / DECIMAL_BASE;
  const frac = abs % DECIMAL_BASE;

  let fracStr = frac.toString().padStart(TUSD8_DECIMALS, "0").replace(/0+$/, "");
  if (fracStr.length < minDecimals) {
    fracStr = fracStr.padEnd(minDecimals, "0");
  }

  const wholeFormatted = whole.toLocaleString("en-US");
  const prefix = negative ? "-" : "";
  return fracStr.length > 0 ? `${prefix}${wholeFormatted}.${fracStr}` : `${prefix}${wholeFormatted}`;
}

export function parseTusd8(input: string): bigint | null {
  const trimmed = input.trim();
  if (!trimmed || !/^\d+(\.\d{1,6})?$/.test(trimmed)) {
    return null;
  }
  const [wholePart, fracPart = ""] = trimmed.split(".");
  const whole = BigInt(wholePart) * DECIMAL_BASE;
  const frac = BigInt(fracPart.padEnd(TUSD8_DECIMALS, "0"));
  const total = whole + frac;
  if (total <= 0n || total > 0xffff_ffff_ffff_ffffn) {
    return null;
  }
  return total;
}

export function formatTqday(wei: bigint): string {
  const whole = wei / 10n ** 18n;
  const rem = (wei % 10n ** 18n) / 10n ** 14n; // 4 decimals
  const frac = rem.toString().padStart(4, "0").replace(/0+$/, "").padEnd(2, "0");
  return `${whole.toLocaleString("en-US")}.${frac}`;
}

export function shortenShieldedAddress(addr: string, head = 12, tail = 8): string {
  if (addr.length <= head + tail + 3) return addr;
  return `${addr.slice(0, head)}…${addr.slice(-tail)}`;
}

export function shortenHex(hex: string, head = 8, tail = 6): string {
  if (hex.length <= head + tail + 3) return hex;
  return `${hex.slice(0, head)}…${hex.slice(-tail)}`;
}

export function explorerTxUrl(txHash: string): string {
  return `https://explorer-test.qday.info/tx/${txHash}`;
}

export function explorerAddressUrl(address: string): string {
  return `https://explorer-test.qday.info/address/${address}`;
}

export function utf8ByteLength(text: string): number {
  return new TextEncoder().encode(text).length;
}
