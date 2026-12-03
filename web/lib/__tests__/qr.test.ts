import { describe, expect, it } from "vitest";
import { deriveKeysFromSignature } from "@/lib/keys";
import { parsePaymentQrPayload } from "@/lib/qr";

const TEST_SIGNATURE = `0x${"11".repeat(65)}` as const;
const VALID_ADDRESS = deriveKeysFromSignature(TEST_SIGNATURE).shieldedAddress;

describe("parsePaymentQrPayload", () => {
  it("parses a raw zc1 shielded address", () => {
    expect(parsePaymentQrPayload(`  ${VALID_ADDRESS}\n`)).toEqual({
      shieldedAddress: VALID_ADDRESS,
    });
  });

  it("parses a full payment link URL with amount and memo", () => {
    const url = `https://zebracat.app/pay?shielded=${encodeURIComponent(VALID_ADDRESS)}&amount=12.50&memo=Coffee`;
    expect(parsePaymentQrPayload(url)).toEqual({
      shieldedAddress: VALID_ADDRESS,
      amount: "12.50",
      memo: "Coffee",
    });
  });

  it("parses a relative /pay path", () => {
    const path = `/pay?shielded=${VALID_ADDRESS}&amount=0.25`;
    expect(parsePaymentQrPayload(path)).toEqual({
      shieldedAddress: VALID_ADDRESS,
      amount: "0.25",
    });
  });

  it("parses a zebracat: URI", () => {
    const uri = `zebracat:${VALID_ADDRESS}?amount=5&memo=Lunch`;
    expect(parsePaymentQrPayload(uri)).toEqual({
      shieldedAddress: VALID_ADDRESS,
      amount: "5",
      memo: "Lunch",
    });
  });

  it("ignores invalid amount parameter while keeping valid address", () => {
    const url = `http://localhost:3000/pay?shielded=${VALID_ADDRESS}&amount=-5&memo=Note`;
    expect(parsePaymentQrPayload(url)).toEqual({
      shieldedAddress: VALID_ADDRESS,
      memo: "Note",
    });
  });

  it("returns null for invalid payloads", () => {
    expect(parsePaymentQrPayload("")).toBeNull();
    expect(parsePaymentQrPayload("not-an-address")).toBeNull();
    expect(parsePaymentQrPayload("https://example.com/pay?shielded=zc1invalid")).toBeNull();
    expect(parsePaymentQrPayload("0x5d76000000000000000000000000000000005FdB")).toBeNull();
  });
});
