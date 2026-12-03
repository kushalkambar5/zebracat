import { isAddress, type Address, type Hex } from "viem";
import { ENCRYPTED_NOTE_LENGTH } from "./crypto";
import type { ExtDataStruct, SolidityProofStruct } from "./zk";

export interface RelayerStatus {
  enabled: boolean;
  relayerAddress: Address | null;
  balanceTqday?: string;
  lowBalance?: boolean;
  reason?: string;
}

export interface SerializedProofStruct {
  pA: [string, string];
  pB: [[string, string], [string, string]];
  pC: [string, string];
  root: string;
  publicInflow: string;
  publicOutflow: string;
  extDataHash: string;
  inputNullifiers: [Hex, Hex];
  outputCommitments: [Hex, Hex];
}

export interface SerializedExtDataStruct {
  recipient: Address;
  publicInflow: string;
  publicOutflow: string;
  submitter: Address;
  deadline: string;
  encryptedNotesHash: Hex;
}

export interface RelayTransactRequest {
  proof: SerializedProofStruct;
  extData: SerializedExtDataStruct;
  encryptedNotes: [Hex, Hex];
}

export interface DeserializedRelayPayload {
  proof: SolidityProofStruct;
  extData: ExtDataStruct;
  encryptedNotes: [Hex, Hex];
}

export interface RelaySubmitResponse {
  txHash: Hex;
  relayerAddress: Address;
}

const BYTES32_HEX_RE = /^0x[0-9a-fA-F]{64}$/;
const HEX_RE = /^0x[0-9a-fA-F]*$/;
const EXPECTED_ENCRYPTED_NOTE_HEX_LENGTH = 2 + ENCRYPTED_NOTE_LENGTH * 2;

function parseUintString(value: unknown, fieldName: string): bigint {
  if (typeof value !== "string" || !/^\d+$/.test(value)) {
    throw new Error(`Invalid unsigned integer for ${fieldName}`);
  }
  return BigInt(value);
}

function assertBytes32Hex(value: unknown, fieldName: string): Hex {
  if (typeof value !== "string" || !BYTES32_HEX_RE.test(value)) {
    throw new Error(`Invalid bytes32 hex for ${fieldName}`);
  }
  return value as Hex;
}

function assertEncryptedNoteHex(value: unknown, index: number): Hex {
  if (
    typeof value !== "string" ||
    !HEX_RE.test(value) ||
    value.length !== EXPECTED_ENCRYPTED_NOTE_HEX_LENGTH
  ) {
    throw new Error(
      `Invalid encryptedNotes[${index}]: expected ${ENCRYPTED_NOTE_LENGTH}-byte hex string`
    );
  }
  return value as Hex;
}

export function serializeTransactRequest(
  proof: SolidityProofStruct,
  extData: ExtDataStruct,
  encryptedNotes: [Hex, Hex]
): RelayTransactRequest {
  return {
    proof: {
      pA: [proof.pA[0].toString(), proof.pA[1].toString()],
      pB: [
        [proof.pB[0][0].toString(), proof.pB[0][1].toString()],
        [proof.pB[1][0].toString(), proof.pB[1][1].toString()],
      ],
      pC: [proof.pC[0].toString(), proof.pC[1].toString()],
      root: proof.root.toString(),
      publicInflow: proof.publicInflow.toString(),
      publicOutflow: proof.publicOutflow.toString(),
      extDataHash: proof.extDataHash.toString(),
      inputNullifiers: proof.inputNullifiers,
      outputCommitments: proof.outputCommitments,
    },
    extData: {
      recipient: extData.recipient,
      publicInflow: extData.publicInflow.toString(),
      publicOutflow: extData.publicOutflow.toString(),
      submitter: extData.submitter,
      deadline: extData.deadline.toString(),
      encryptedNotesHash: extData.encryptedNotesHash,
    },
    encryptedNotes,
  };
}

export function deserializeAndValidateRelayRequest(
  body: unknown,
  expectedRelayer: Address,
  nowSeconds: bigint = BigInt(Math.floor(Date.now() / 1000))
): DeserializedRelayPayload {
  if (!body || typeof body !== "object") {
    throw new Error("Request body must be a JSON object");
  }
  const raw = body as Record<string, unknown>;
  const rawProof = raw.proof as Record<string, unknown> | undefined;
  const rawExtData = raw.extData as Record<string, unknown> | undefined;
  const rawNotes = raw.encryptedNotes;

  if (!rawProof || typeof rawProof !== "object") {
    throw new Error("Missing proof object");
  }
  if (!rawExtData || typeof rawExtData !== "object") {
    throw new Error("Missing extData object");
  }
  if (!Array.isArray(rawNotes) || rawNotes.length !== 2) {
    throw new Error("encryptedNotes must be a 2-element array");
  }

  const pA = rawProof.pA;
  const pB = rawProof.pB;
  const pC = rawProof.pC;
  const inputNullifiers = rawProof.inputNullifiers;
  const outputCommitments = rawProof.outputCommitments;

  if (!Array.isArray(pA) || pA.length !== 2) {
    throw new Error("Invalid proof.pA");
  }
  if (
    !Array.isArray(pB) ||
    pB.length !== 2 ||
    !Array.isArray(pB[0]) ||
    pB[0].length !== 2 ||
    !Array.isArray(pB[1]) ||
    pB[1].length !== 2
  ) {
    throw new Error("Invalid proof.pB");
  }
  if (!Array.isArray(pC) || pC.length !== 2) {
    throw new Error("Invalid proof.pC");
  }
  if (!Array.isArray(inputNullifiers) || inputNullifiers.length !== 2) {
    throw new Error("Invalid proof.inputNullifiers");
  }
  if (!Array.isArray(outputCommitments) || outputCommitments.length !== 2) {
    throw new Error("Invalid proof.outputCommitments");
  }

  if (typeof rawExtData.recipient !== "string" || !isAddress(rawExtData.recipient)) {
    throw new Error("Invalid extData.recipient address");
  }
  if (typeof rawExtData.submitter !== "string" || !isAddress(rawExtData.submitter)) {
    throw new Error("Invalid extData.submitter address");
  }

  const proof: SolidityProofStruct = {
    pA: [parseUintString(pA[0], "proof.pA[0]"), parseUintString(pA[1], "proof.pA[1]")],
    pB: [
      [parseUintString(pB[0][0], "proof.pB[0][0]"), parseUintString(pB[0][1], "proof.pB[0][1]")],
      [parseUintString(pB[1][0], "proof.pB[1][0]"), parseUintString(pB[1][1], "proof.pB[1][1]")],
    ],
    pC: [parseUintString(pC[0], "proof.pC[0]"), parseUintString(pC[1], "proof.pC[1]")],
    root: parseUintString(rawProof.root, "proof.root"),
    publicInflow: parseUintString(rawProof.publicInflow, "proof.publicInflow"),
    publicOutflow: parseUintString(rawProof.publicOutflow, "proof.publicOutflow"),
    extDataHash: parseUintString(rawProof.extDataHash, "proof.extDataHash"),
    inputNullifiers: [
      assertBytes32Hex(inputNullifiers[0], "proof.inputNullifiers[0]"),
      assertBytes32Hex(inputNullifiers[1], "proof.inputNullifiers[1]"),
    ],
    outputCommitments: [
      assertBytes32Hex(outputCommitments[0], "proof.outputCommitments[0]"),
      assertBytes32Hex(outputCommitments[1], "proof.outputCommitments[1]"),
    ],
  };

  const extData: ExtDataStruct = {
    recipient: rawExtData.recipient as Address,
    publicInflow: parseUintString(rawExtData.publicInflow, "extData.publicInflow"),
    publicOutflow: parseUintString(rawExtData.publicOutflow, "extData.publicOutflow"),
    submitter: rawExtData.submitter as Address,
    deadline: parseUintString(rawExtData.deadline, "extData.deadline"),
    encryptedNotesHash: assertBytes32Hex(
      rawExtData.encryptedNotesHash,
      "extData.encryptedNotesHash"
    ),
  };

  const encryptedNotes: [Hex, Hex] = [
    assertEncryptedNoteHex(rawNotes[0], 0),
    assertEncryptedNoteHex(rawNotes[1], 1),
  ];

  // Relayer policy checks
  if (extData.publicInflow !== 0n || proof.publicInflow !== 0n) {
    throw new Error("Relayer only supports Private Transfers, Merges, and Unshields (publicInflow must be 0)");
  }
  if (extData.publicOutflow !== proof.publicOutflow) {
    throw new Error("proof.publicOutflow does not match extData.publicOutflow");
  }
  if (extData.submitter.toLowerCase() !== expectedRelayer.toLowerCase()) {
    throw new Error("extData.submitter must match the active relayer address");
  }
  if (extData.deadline <= nowSeconds) {
    throw new Error("Transaction deadline has already expired");
  }

  return { proof, extData, encryptedNotes };
}

export async function fetchRelayerStatus(): Promise<RelayerStatus> {
  try {
    const res = await fetch("/api/relay", {
      method: "GET",
      cache: "no-store",
    });
    if (!res.ok) {
      return { enabled: false, relayerAddress: null, reason: `HTTP ${res.status}` };
    }
    const data = (await res.json()) as RelayerStatus;
    return data;
  } catch {
    return { enabled: false, relayerAddress: null, reason: "Relayer endpoint unreachable" };
  }
}

export async function submitViaRelayer(
  proof: SolidityProofStruct,
  extData: ExtDataStruct,
  encryptedNotes: [Hex, Hex]
): Promise<RelaySubmitResponse> {
  const payload = serializeTransactRequest(proof, extData, encryptedNotes);
  const res = await fetch("/api/relay", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(payload),
  });

  const data = (await res.json().catch(() => ({}))) as {
    txHash?: Hex;
    relayerAddress?: Address;
    error?: string;
  };

  if (!res.ok || !data.txHash || !data.relayerAddress) {
    throw new Error(data.error || `Relayer request failed (HTTP ${res.status})`);
  }

  return {
    txHash: data.txHash,
    relayerAddress: data.relayerAddress,
  };
}
