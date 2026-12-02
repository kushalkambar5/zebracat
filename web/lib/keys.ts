import { ed25519, x25519 } from "@noble/curves/ed25519.js";
import { expand, extract } from "@noble/hashes/hkdf.js";
import { sha256 } from "@noble/hashes/sha2.js";
import { bech32m } from "@scure/base";
import { poseidon1, poseidon3 } from "poseidon-lite";
import type { Hex } from "viem";

export const SNARK_SCALAR_FIELD =
  21888242871839275222246405745257275088548364400416034343698204186575808495617n;

export const SHIELDED_ADDRESS_HRP = "zc";
export const SHIELDED_ADDRESS_VERSION = 0x01;
export const SHIELDED_ADDRESS_BYTES = 97;
export const BECH32M_LIMIT = 256;

export const RECOVERY_MESSAGE = [
  "Zebracat Shielded Identity v1",
  "Network: QDay Aevum (44005)",
  "Domain: zebracat.privacy.v1",
  "Purpose: Deterministically derive your Zebracat spending, viewing, and encryption keys locally. Signing this message costs no gas and sends no on-chain transaction.",
].join("\n");

const UTF8_ENCODER = new TextEncoder();

export function utf8ToBytes(str: string): Uint8Array {
  return UTF8_ENCODER.encode(str);
}

export function concatBytes(...arrays: Uint8Array[]): Uint8Array {
  let total = 0;
  for (const arr of arrays) total += arr.length;
  const out = new Uint8Array(total);
  let offset = 0;
  for (const arr of arrays) {
    out.set(arr, offset);
    offset += arr.length;
  }
  return out;
}

export function bytesToHex(bytes: Uint8Array): Hex {
  let hex = "0x";
  for (let i = 0; i < bytes.length; i++) {
    hex += bytes[i].toString(16).padStart(2, "0");
  }
  return hex as Hex;
}

export function hexToBytes(hex: string): Uint8Array {
  const clean = hex.startsWith("0x") || hex.startsWith("0X") ? hex.slice(2) : hex;
  if (clean.length % 2 !== 0 || !/^[0-9a-fA-F]*$/.test(clean)) {
    throw new Error("Invalid hex string");
  }
  const out = new Uint8Array(clean.length / 2);
  for (let i = 0; i < out.length; i++) {
    out[i] = parseInt(clean.slice(i * 2, i * 2 + 2), 16);
  }
  return out;
}

export function bytesToBigIntBE(bytes: Uint8Array): bigint {
  let acc = 0n;
  for (let i = 0; i < bytes.length; i++) {
    acc = (acc << 8n) | BigInt(bytes[i]);
  }
  return acc;
}

export function bigIntToBytes32BE(value: bigint): Uint8Array {
  if (value < 0n || value >= 1n << 256n) {
    throw new Error("BigInt out of 32-byte range");
  }
  const out = new Uint8Array(32);
  let v = value;
  for (let i = 31; i >= 0; i--) {
    out[i] = Number(v & 0xffn);
    v >>= 8n;
  }
  return out;
}

export function uint64ToBytesBE(value: bigint): Uint8Array {
  if (value < 0n || value > 0xffff_ffff_ffff_ffffn) {
    throw new Error("Value out of uint64 range");
  }
  const out = new Uint8Array(8);
  let v = value;
  for (let i = 7; i >= 0; i--) {
    out[i] = Number(v & 0xffn);
    v >>= 8n;
  }
  return out;
}

export function bytesBEToUint64(bytes: Uint8Array): bigint {
  if (bytes.length !== 8) {
    throw new Error("Expected 8 bytes for uint64");
  }
  return bytesToBigIntBE(bytes);
}

/**
 * RFC 7748 clamping for an X25519 private scalar.
 */
export function clampX25519PrivateKey(raw: Uint8Array): Uint8Array {
  if (raw.length !== 32) {
    throw new Error("X25519 private key must be 32 bytes");
  }
  const clamped = new Uint8Array(raw);
  clamped[0] &= 248;
  clamped[31] &= 127;
  clamped[31] |= 64;
  return clamped;
}

export interface ShieldedAddressParts {
  version: number;
  ownerPubKey: bigint;
  encPubKey: Uint8Array;
  authPubKey: Uint8Array;
}

export interface ZebracatKeySet {
  spendingKey: bigint;
  ownerPubKey: bigint;
  viewingKey: Uint8Array;
  encPrivKey: Uint8Array;
  encPubKey: Uint8Array;
  authPrivKey: Uint8Array;
  authPubKey: Uint8Array;
  backupEncKey: Uint8Array;
  shieldedAddress: string;
  identityCommitment: bigint;
  identityFingerprint: string;
}

export function computeIdentityCommitment(
  ownerPubKey: bigint,
  encPubKey: Uint8Array,
  authPubKey: Uint8Array
): bigint {
  if (encPubKey.length !== 32 || authPubKey.length !== 32) {
    throw new Error("encPubKey and authPubKey must be 32 bytes");
  }
  return poseidon3([
    ownerPubKey,
    bytesToBigIntBE(encPubKey) % SNARK_SCALAR_FIELD,
    bytesToBigIntBE(authPubKey) % SNARK_SCALAR_FIELD,
  ]);
}

export function formatIdentityFingerprint(identityCommitment: bigint): string {
  const hex = identityCommitment.toString(16).padStart(64, "0").slice(0, 16).toUpperCase();
  return `${hex.slice(0, 4)}-${hex.slice(4, 8)}-${hex.slice(8, 12)}-${hex.slice(12, 16)}`;
}

export function encodeShieldedAddress(parts: Omit<ShieldedAddressParts, "version"> & { version?: number }): string {
  const version = parts.version ?? SHIELDED_ADDRESS_VERSION;
  if (version !== SHIELDED_ADDRESS_VERSION) {
    throw new Error(`Unsupported shielded address version: ${version}`);
  }
  if (parts.ownerPubKey < 0n || parts.ownerPubKey >= SNARK_SCALAR_FIELD) {
    throw new Error("ownerPubKey out of BN254 scalar field");
  }
  if (parts.encPubKey.length !== 32 || parts.authPubKey.length !== 32) {
    throw new Error("encPubKey and authPubKey must be 32 bytes");
  }

  const payload = concatBytes(
    new Uint8Array([version]),
    bigIntToBytes32BE(parts.ownerPubKey),
    parts.encPubKey,
    parts.authPubKey
  );
  const words = bech32m.toWords(payload);
  return bech32m.encode(SHIELDED_ADDRESS_HRP, words, BECH32M_LIMIT);
}

export function decodeShieldedAddress(address: string): ShieldedAddressParts {
  const trimmed = address.trim();
  const decoded = bech32m.decode(trimmed as `${string}1${string}`, BECH32M_LIMIT);
  if (decoded.prefix !== SHIELDED_ADDRESS_HRP) {
    throw new Error(`Invalid shielded address prefix: ${decoded.prefix}`);
  }
  const bytes = bech32m.fromWords(decoded.words);
  if (bytes.length !== SHIELDED_ADDRESS_BYTES) {
    throw new Error(`Invalid shielded address payload length: ${bytes.length}`);
  }
  const version = bytes[0];
  if (version !== SHIELDED_ADDRESS_VERSION) {
    throw new Error(`Unsupported shielded address version: ${version}`);
  }

  const ownerPubKey = bytesToBigIntBE(bytes.subarray(1, 33));
  if (ownerPubKey >= SNARK_SCALAR_FIELD) {
    throw new Error("Shielded address ownerPubKey exceeds SNARK scalar field");
  }

  const encPubKey = new Uint8Array(bytes.subarray(33, 65));
  const authPubKey = new Uint8Array(bytes.subarray(65, 97));

  return { version, ownerPubKey, encPubKey, authPubKey };
}

export function isValidShieldedAddress(address: string): boolean {
  try {
    decodeShieldedAddress(address);
    return true;
  } catch {
    return false;
  }
}

/**
 * Deterministically derives the complete Zebracat key hierarchy from an EIP-191 signature
 * over RECOVERY_MESSAGE using HKDF-SHA256 with domain separation.
 */
export function deriveKeysFromSignature(eip191Signature: Hex | Uint8Array): ZebracatKeySet {
  const sigBytes =
    typeof eip191Signature === "string" ? hexToBytes(eip191Signature) : eip191Signature;
  if (sigBytes.length < 65) {
    throw new Error(`Expected >= 65-byte EIP-191 signature, got ${sigBytes.length} bytes`);
  }

  const masterSalt = sha256(utf8ToBytes("zebracat-master-v1"));
  const masterSecret = extract(sha256, sigBytes, masterSalt);

  // 64 bytes mod SNARK_SCALAR_FIELD eliminates modulo bias
  const spendingBytes = expand(sha256, masterSecret, utf8ToBytes("zebracat-spending-v1"), 64);
  const spendingKey = bytesToBigIntBE(spendingBytes) % SNARK_SCALAR_FIELD;
  const ownerPubKey = poseidon1([spendingKey]);

  const viewingKey = expand(sha256, masterSecret, utf8ToBytes("zebracat-viewing-v1"), 32);

  const rawEncPriv = expand(sha256, masterSecret, utf8ToBytes("zebracat-encryption-v1"), 32);
  const encPrivKey = clampX25519PrivateKey(rawEncPriv);
  const encPubKey = x25519.getPublicKey(encPrivKey);

  const authPrivKey = expand(sha256, masterSecret, utf8ToBytes("zebracat-sender-auth-v1"), 32);
  const authPubKey = ed25519.getPublicKey(authPrivKey);

  const backupEncKey = expand(sha256, masterSecret, utf8ToBytes("zebracat-backup-v1"), 32);

  const shieldedAddress = encodeShieldedAddress({ ownerPubKey, encPubKey, authPubKey });
  const identityCommitment = computeIdentityCommitment(ownerPubKey, encPubKey, authPubKey);
  const identityFingerprint = formatIdentityFingerprint(identityCommitment);

  return {
    spendingKey,
    ownerPubKey,
    viewingKey,
    encPrivKey,
    encPubKey,
    authPrivKey,
    authPubKey,
    backupEncKey,
    shieldedAddress,
    identityCommitment,
    identityFingerprint,
  };
}
