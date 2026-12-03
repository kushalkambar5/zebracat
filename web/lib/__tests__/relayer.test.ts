import { describe, expect, it } from "vitest";
import { zeroAddress, type Address, type Hex } from "viem";
import { ENCRYPTED_NOTE_LENGTH } from "../crypto";
import {
  deserializeAndValidateRelayRequest,
  serializeTransactRequest,
} from "../relayer";
import type { ExtDataStruct, SolidityProofStruct } from "../zk";

const RELAYER_ADDR = "0x1111111111111111111111111111111111111111" as Address;
const OTHER_ADDR = "0x2222222222222222222222222222222222222222" as Address;
const BYTES32_A = ("0x" + "aa".repeat(32)) as Hex;
const BYTES32_B = ("0x" + "bb".repeat(32)) as Hex;
const VALID_NOTE_HEX = ("0x" + "12".repeat(ENCRYPTED_NOTE_LENGTH)) as Hex;

function makeSamplePayload(overrides?: {
  publicInflow?: bigint;
  publicOutflow?: bigint;
  submitter?: Address;
  deadline?: bigint;
}) {
  const publicInflow = overrides?.publicInflow ?? 0n;
  const publicOutflow = overrides?.publicOutflow ?? 0n;
  const proof: SolidityProofStruct = {
    pA: [1n, 2n],
    pB: [
      [3n, 4n],
      [5n, 6n],
    ],
    pC: [7n, 8n],
    root: 123456789012345678901234567890n,
    publicInflow,
    publicOutflow,
    extDataHash: 987654321098765432109876543210n,
    inputNullifiers: [BYTES32_A, BYTES32_B],
    outputCommitments: [BYTES32_B, BYTES32_A],
  };

  const extData: ExtDataStruct = {
    recipient: publicOutflow > 0n ? OTHER_ADDR : zeroAddress,
    publicInflow,
    publicOutflow,
    submitter: overrides?.submitter ?? RELAYER_ADDR,
    deadline: overrides?.deadline ?? 2_000_000_000n,
    encryptedNotesHash: BYTES32_A,
  };

  const encryptedNotes: [Hex, Hex] = [VALID_NOTE_HEX, VALID_NOTE_HEX];
  return { proof, extData, encryptedNotes };
}

describe("relayer serialization & validation", () => {
  it("round-trips a valid private transfer payload through JSON", () => {
    const sample = makeSamplePayload();
    const serialized = serializeTransactRequest(
      sample.proof,
      sample.extData,
      sample.encryptedNotes
    );
    const jsonRoundTrip = JSON.parse(JSON.stringify(serialized));

    const validated = deserializeAndValidateRelayRequest(
      jsonRoundTrip,
      RELAYER_ADDR,
      1_900_000_000n
    );

    expect(validated.proof).toEqual(sample.proof);
    expect(validated.extData).toEqual(sample.extData);
    expect(validated.encryptedNotes).toEqual(sample.encryptedNotes);
  });

  it("allows unshield payloads (publicOutflow > 0, publicInflow === 0)", () => {
    const sample = makeSamplePayload({ publicOutflow: 25_000_000n });
    const serialized = serializeTransactRequest(
      sample.proof,
      sample.extData,
      sample.encryptedNotes
    );

    const validated = deserializeAndValidateRelayRequest(
      serialized,
      RELAYER_ADDR,
      1_900_000_000n
    );
    expect(validated.extData.publicOutflow).toBe(25_000_000n);
    expect(validated.extData.recipient).toBe(OTHER_ADDR);
  });

  it("rejects Shield payloads where publicInflow > 0", () => {
    const sample = makeSamplePayload({ publicInflow: 10_000_000n });
    const serialized = serializeTransactRequest(
      sample.proof,
      sample.extData,
      sample.encryptedNotes
    );

    expect(() =>
      deserializeAndValidateRelayRequest(serialized, RELAYER_ADDR, 1_900_000_000n)
    ).toThrow(/publicInflow must be 0/i);
  });

  it("rejects mismatched extData.submitter", () => {
    const sample = makeSamplePayload({ submitter: OTHER_ADDR });
    const serialized = serializeTransactRequest(
      sample.proof,
      sample.extData,
      sample.encryptedNotes
    );

    expect(() =>
      deserializeAndValidateRelayRequest(serialized, RELAYER_ADDR, 1_900_000_000n)
    ).toThrow(/submitter must match/i);
  });

  it("rejects expired deadlines", () => {
    const sample = makeSamplePayload({ deadline: 1_800_000_000n });
    const serialized = serializeTransactRequest(
      sample.proof,
      sample.extData,
      sample.encryptedNotes
    );

    expect(() =>
      deserializeAndValidateRelayRequest(serialized, RELAYER_ADDR, 1_900_000_000n)
    ).toThrow(/expired/i);
  });

  it("rejects malformed encryptedNotes lengths", () => {
    const sample = makeSamplePayload();
    const serialized = serializeTransactRequest(
      sample.proof,
      sample.extData,
      sample.encryptedNotes
    );
    serialized.encryptedNotes = ["0x1234" as Hex, VALID_NOTE_HEX];

    expect(() =>
      deserializeAndValidateRelayRequest(serialized, RELAYER_ADDR, 1_900_000_000n)
    ).toThrow(/encryptedNotes\[0\]/i);
  });
});
