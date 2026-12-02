import { ed25519, x25519 } from "@noble/curves/ed25519.js";
import { hkdf } from "@noble/hashes/hkdf.js";
import { sha256 } from "@noble/hashes/sha2.js";
import { poseidon4 } from "poseidon-lite";
import {
  bigIntToBytes32BE,
  bytesBEToUint64,
  bytesToBigIntBE,
  bytesToHex,
  clampX25519PrivateKey,
  concatBytes,
  decodeShieldedAddress,
  encodeShieldedAddress,
  hexToBytes,
  SNARK_SCALAR_FIELD,
  uint64ToBytesBE,
  utf8ToBytes,
  type ZebracatKeySet,
} from "./keys";

export const ENCRYPTED_NOTE_LENGTH = 384;
export const NOTE_WIRE_VERSION = 0x01;
export const NOTE_HEADER_LENGTH = 97; // 1B version + 32B ephPubKey + 32B recipientWrappedKey + 32B senderWrappedKey
export const GCM_TAG_LENGTH = 16;
export const NOTE_PLAINTEXT_LENGTH = ENCRYPTED_NOTE_LENGTH - NOTE_HEADER_LENGTH - GCM_TAG_LENGTH; // 271 bytes

const FIXED_PLAINTEXT_PREFIX = 8 + 32 + 32 + 1 + 1; // 74 bytes
const SENDER_KEYS_RAW_BYTES = 96; // ownerPubKey (32) + encPubKey (32) + authPubKey (32)
const SENDER_SIG_BYTES = 64;

export const MAX_MEMO_BYTES_ANONYMOUS = NOTE_PLAINTEXT_LENGTH - FIXED_PLAINTEXT_PREFIX; // 197 bytes
export const MAX_MEMO_BYTES_AUTHENTICATED =
  NOTE_PLAINTEXT_LENGTH - FIXED_PLAINTEXT_PREFIX - SENDER_KEYS_RAW_BYTES - SENDER_SIG_BYTES; // 37 bytes

const FLAG_AUTHENTICATED_SENDER = 0x01;
const SENDER_AUTH_DOMAIN_TAG = utf8ToBytes("zebracat-sender-auth-v1");
const NOTE_WRAP_INFO = utf8ToBytes("zebracat-note-v1");
const OUTGOING_WRAP_INFO = utf8ToBytes("zebracat-outgoing-v1");
const PAYLOAD_NONCE_INFO = utf8ToBytes("zebracat-payload-nonce-v1");

const UTF8_DECODER = new TextDecoder("utf-8", { fatal: true });

function toArrayBuffer(u8: Uint8Array): ArrayBuffer {
  return u8.buffer.slice(u8.byteOffset, u8.byteOffset + u8.byteLength) as ArrayBuffer;
}

function xorBytes(a: Uint8Array, b: Uint8Array): Uint8Array {
  if (a.length !== b.length) {
    throw new Error(`XOR length mismatch: ${a.length} !== ${b.length}`);
  }
  const out = new Uint8Array(a.length);
  for (let i = 0; i < a.length; i++) {
    out[i] = a[i] ^ b[i];
  }
  return out;
}

function randomBytes(length: number): Uint8Array {
  const out = new Uint8Array(length);
  crypto.getRandomValues(out);
  return out;
}

function parseAddress20Bytes(poolAddress: string): Uint8Array {
  const clean = poolAddress.startsWith("0x") || poolAddress.startsWith("0X")
    ? poolAddress.slice(2)
    : poolAddress;
  if (clean.length !== 40 || !/^[0-9a-fA-F]{40}$/.test(clean)) {
    throw new Error(`Invalid EVM pool address: ${poolAddress}`);
  }
  return hexToBytes(clean);
}

export function computeNoteCommitment(
  amount: bigint,
  assetId: bigint,
  ownerPubKey: bigint,
  blinding: bigint
): bigint {
  return poseidon4([amount, assetId, ownerPubKey, blinding]);
}

export interface NoteContext {
  chainId: bigint;
  poolAddress: string;
  assetId: bigint;
  commitment: bigint;
}

export interface SenderAuthParams {
  chainId: bigint;
  poolAddress: string;
  commitment: bigint;
  amount: bigint;
  assetId: bigint;
  recipientOwnerPubKey: bigint;
  memo: string;
}

/**
 * Computes the fixed-width SHA-256 preimage binding sender attribution to commitment C,
 * chainId, poolAddress, note fields, and memo.
 */
export function computeSenderAuthDigest(params: SenderAuthParams): Uint8Array {
  const memoHash = sha256(utf8ToBytes(params.memo));
  const preimage = concatBytes(
    SENDER_AUTH_DOMAIN_TAG,
    uint64ToBytesBE(params.chainId),
    parseAddress20Bytes(params.poolAddress),
    bigIntToBytes32BE(params.commitment),
    uint64ToBytesBE(params.amount),
    bigIntToBytes32BE(params.assetId),
    bigIntToBytes32BE(params.recipientOwnerPubKey),
    memoHash
  );
  return sha256(preimage);
}

export function signNoteAttribution(
  authPrivKey: Uint8Array,
  params: SenderAuthParams
): Uint8Array {
  if (authPrivKey.length !== 32) {
    throw new Error("authPrivKey must be 32 bytes");
  }
  const digest = computeSenderAuthDigest(params);
  return ed25519.sign(digest, authPrivKey);
}

export function verifyNoteAttribution(
  senderAddress: string,
  senderSig: Uint8Array,
  params: SenderAuthParams
): boolean {
  try {
    if (senderSig.length !== SENDER_SIG_BYTES) return false;
    const senderParts = decodeShieldedAddress(senderAddress);
    const digest = computeSenderAuthDigest(params);
    return ed25519.verify(senderSig, digest, senderParts.authPubKey);
  } catch {
    return false;
  }
}

function deriveRecipientWrapPad(
  sharedSecret: Uint8Array,
  commitment: bigint
): Uint8Array {
  return hkdf(sha256, sharedSecret, bigIntToBytes32BE(commitment), NOTE_WRAP_INFO, 32);
}

function deriveSenderWrapPad(
  senderViewingKey: Uint8Array,
  commitment: bigint
): Uint8Array {
  if (senderViewingKey.length !== 32) {
    throw new Error("senderViewingKey must be 32 bytes");
  }
  return hkdf(
    sha256,
    concatBytes(senderViewingKey, bigIntToBytes32BE(commitment)),
    undefined,
    OUTGOING_WRAP_INFO,
    32
  );
}

function derivePayloadNonce(noteAesKey: Uint8Array, commitment: bigint): Uint8Array {
  return hkdf(sha256, noteAesKey, bigIntToBytes32BE(commitment), PAYLOAD_NONCE_INFO, 12);
}

async function aesGcmEncrypt(
  keyBytes: Uint8Array,
  nonce: Uint8Array,
  plaintext: Uint8Array,
  aad: Uint8Array
): Promise<Uint8Array> {
  const key = await crypto.subtle.importKey(
    "raw",
    toArrayBuffer(keyBytes),
    { name: "AES-GCM" },
    false,
    ["encrypt"]
  );
  const cipherBuf = await crypto.subtle.encrypt(
    {
      name: "AES-GCM",
      iv: toArrayBuffer(nonce),
      additionalData: toArrayBuffer(aad),
      tagLength: GCM_TAG_LENGTH * 8,
    },
    key,
    toArrayBuffer(plaintext)
  );
  return new Uint8Array(cipherBuf);
}

async function aesGcmDecrypt(
  keyBytes: Uint8Array,
  nonce: Uint8Array,
  ciphertext: Uint8Array,
  aad: Uint8Array
): Promise<Uint8Array | null> {
  try {
    const key = await crypto.subtle.importKey(
      "raw",
      toArrayBuffer(keyBytes),
      { name: "AES-GCM" },
      false,
      ["decrypt"]
    );
    const plainBuf = await crypto.subtle.decrypt(
      {
        name: "AES-GCM",
        iv: toArrayBuffer(nonce),
        additionalData: toArrayBuffer(aad),
        tagLength: GCM_TAG_LENGTH * 8,
      },
      key,
      toArrayBuffer(ciphertext)
    );
    return new Uint8Array(plainBuf);
  } catch {
    return null;
  }
}

export interface EncryptNoteParams {
  chainId: bigint;
  poolAddress: string;
  assetId: bigint;
  amount: bigint;
  recipientAddress: string;
  blinding: bigint;
  senderViewingKey: Uint8Array;
  memo?: string;
  senderAuth?: {
    senderAddress: string;
    authPrivKey: Uint8Array;
  };
}

export interface EncryptNoteResult {
  encryptedNote: Uint8Array;
  ephPrivKey: Uint8Array;
  commitment: bigint;
  senderSig?: Uint8Array;
}

/**
 * Encrypts a real note into a uniform 384-byte dual-wrapped ciphertext
 * (X25519 recipient wrap + viewingKey sender outgoing wrap + optional Ed25519 senderSig).
 */
export async function encryptNote(params: EncryptNoteParams): Promise<EncryptNoteResult> {
  const recipient = decodeShieldedAddress(params.recipientAddress);
  const memo = params.memo ?? "";
  const memoBytes = utf8ToBytes(memo);
  const commitment = computeNoteCommitment(
    params.amount,
    params.assetId,
    recipient.ownerPubKey,
    params.blinding
  );

  const plaintext = new Uint8Array(NOTE_PLAINTEXT_LENGTH);
  plaintext.set(uint64ToBytesBE(params.amount), 0);
  plaintext.set(bigIntToBytes32BE(recipient.ownerPubKey), 8);
  plaintext.set(bigIntToBytes32BE(params.blinding), 40);

  let senderSig: Uint8Array | undefined;
  if (params.senderAuth) {
    if (memoBytes.length > MAX_MEMO_BYTES_AUTHENTICATED) {
      throw new Error(
        `Authenticated note memo exceeds ${MAX_MEMO_BYTES_AUTHENTICATED} UTF-8 bytes (got ${memoBytes.length})`
      );
    }
    const senderParts = decodeShieldedAddress(params.senderAuth.senderAddress);
    senderSig = signNoteAttribution(params.senderAuth.authPrivKey, {
      chainId: params.chainId,
      poolAddress: params.poolAddress,
      commitment,
      amount: params.amount,
      assetId: params.assetId,
      recipientOwnerPubKey: recipient.ownerPubKey,
      memo,
    });

    plaintext[72] = FLAG_AUTHENTICATED_SENDER;
    plaintext[73] = memoBytes.length;
    plaintext.set(bigIntToBytes32BE(senderParts.ownerPubKey), 74);
    plaintext.set(senderParts.encPubKey, 106);
    plaintext.set(senderParts.authPubKey, 138);
    plaintext.set(senderSig, 170);
    plaintext.set(memoBytes, 234);
  } else {
    if (memoBytes.length > MAX_MEMO_BYTES_ANONYMOUS) {
      throw new Error(
        `Anonymous note memo exceeds ${MAX_MEMO_BYTES_ANONYMOUS} UTF-8 bytes (got ${memoBytes.length})`
      );
    }
    plaintext[72] = 0x00;
    plaintext[73] = memoBytes.length;
    plaintext.set(memoBytes, 74);
  }

  const ephPrivKey = clampX25519PrivateKey(randomBytes(32));
  const ephPubKey = x25519.getPublicKey(ephPrivKey);
  const noteAesKey = randomBytes(32);

  const sharedSecret = x25519.getSharedSecret(ephPrivKey, recipient.encPubKey);
  const recipientWrappedKey = xorBytes(
    noteAesKey,
    deriveRecipientWrapPad(sharedSecret, commitment)
  );
  const senderWrappedKey = xorBytes(
    noteAesKey,
    deriveSenderWrapPad(params.senderViewingKey, commitment)
  );

  const header = concatBytes(
    new Uint8Array([NOTE_WIRE_VERSION]),
    ephPubKey,
    recipientWrappedKey,
    senderWrappedKey
  );
  const aad = concatBytes(bigIntToBytes32BE(commitment), header);
  const nonce = derivePayloadNonce(noteAesKey, commitment);
  const ciphertext = await aesGcmEncrypt(noteAesKey, nonce, plaintext, aad);
  const encryptedNote = concatBytes(header, ciphertext);

  if (encryptedNote.length !== ENCRYPTED_NOTE_LENGTH) {
    throw new Error(`Internal length invariant failed: ${encryptedNote.length}`);
  }

  return { encryptedNote, ephPrivKey, commitment, senderSig };
}

/**
 * Generates an indistinguishable 384-byte ciphertext for a 0-amount dummy output.
 */
export async function encryptDummyNote(commitment: bigint): Promise<Uint8Array> {
  const ephPrivKey = clampX25519PrivateKey(randomBytes(32));
  const ephPubKey = x25519.getPublicKey(ephPrivKey);
  const randomRecipientPub = x25519.getPublicKey(clampX25519PrivateKey(randomBytes(32)));
  const randomViewingKey = randomBytes(32);
  const noteAesKey = randomBytes(32);

  const sharedSecret = x25519.getSharedSecret(ephPrivKey, randomRecipientPub);
  const recipientWrappedKey = xorBytes(
    noteAesKey,
    deriveRecipientWrapPad(sharedSecret, commitment)
  );
  const senderWrappedKey = xorBytes(
    noteAesKey,
    deriveSenderWrapPad(randomViewingKey, commitment)
  );

  const header = concatBytes(
    new Uint8Array([NOTE_WIRE_VERSION]),
    ephPubKey,
    recipientWrappedKey,
    senderWrappedKey
  );
  const aad = concatBytes(bigIntToBytes32BE(commitment), header);
  const nonce = derivePayloadNonce(noteAesKey, commitment);
  const plaintext = randomBytes(NOTE_PLAINTEXT_LENGTH);
  const ciphertext = await aesGcmEncrypt(noteAesKey, nonce, plaintext, aad);
  return concatBytes(header, ciphertext);
}

export type SenderVerificationStatus = "verified" | "anonymous" | "tampered";

export interface DecryptedNote {
  amount: bigint;
  assetId: bigint;
  ownerPubKey: bigint;
  blinding: bigint;
  commitment: bigint;
  memo: string;
  commitmentValid: boolean;
  senderStatus: SenderVerificationStatus;
  senderAddress?: string;
  senderSig?: Uint8Array;
}

function parseAndVerifyPlaintext(
  plaintext: Uint8Array,
  context: NoteContext
): DecryptedNote {
  if (plaintext.length !== NOTE_PLAINTEXT_LENGTH) {
    throw new Error(`Invalid decrypted plaintext length: ${plaintext.length}`);
  }

  const amount = bytesBEToUint64(plaintext.subarray(0, 8));
  const ownerPubKey = bytesToBigIntBE(plaintext.subarray(8, 40));
  const blinding = bytesToBigIntBE(plaintext.subarray(40, 72));
  const flags = plaintext[72];
  const memoLen = plaintext[73];

  const commitmentValid =
    ownerPubKey < SNARK_SCALAR_FIELD &&
    blinding < SNARK_SCALAR_FIELD &&
    computeNoteCommitment(amount, context.assetId, ownerPubKey, blinding) === context.commitment;

  if ((flags & FLAG_AUTHENTICATED_SENDER) !== 0) {
    if (memoLen > MAX_MEMO_BYTES_AUTHENTICATED) {
      return {
        amount,
        assetId: context.assetId,
        ownerPubKey,
        blinding,
        commitment: context.commitment,
        memo: "",
        commitmentValid: false,
        senderStatus: "tampered",
      };
    }
    const senderOwnerPubKey = bytesToBigIntBE(plaintext.subarray(74, 106));
    const senderEncPubKey = new Uint8Array(plaintext.subarray(106, 138));
    const senderAuthPubKey = new Uint8Array(plaintext.subarray(138, 170));
    const senderSig = new Uint8Array(plaintext.subarray(170, 234));
    const memoBytes = plaintext.subarray(234, 234 + memoLen);

    let memo = "";
    try {
      memo = UTF8_DECODER.decode(memoBytes);
    } catch {
      return {
        amount,
        assetId: context.assetId,
        ownerPubKey,
        blinding,
        commitment: context.commitment,
        memo: "",
        commitmentValid: false,
        senderStatus: "tampered",
      };
    }

    let senderAddress: string | undefined;
    let senderStatus: SenderVerificationStatus = "tampered";
    try {
      senderAddress = encodeShieldedAddress({
        ownerPubKey: senderOwnerPubKey,
        encPubKey: senderEncPubKey,
        authPubKey: senderAuthPubKey,
      });
      const sigOk = verifyNoteAttribution(senderAddress, senderSig, {
        chainId: context.chainId,
        poolAddress: context.poolAddress,
        commitment: context.commitment,
        amount,
        assetId: context.assetId,
        recipientOwnerPubKey: ownerPubKey,
        memo,
      });
      senderStatus = sigOk ? "verified" : "tampered";
    } catch {
      senderStatus = "tampered";
    }

    return {
      amount,
      assetId: context.assetId,
      ownerPubKey,
      blinding,
      commitment: context.commitment,
      memo,
      commitmentValid,
      senderStatus,
      senderAddress,
      senderSig,
    };
  }

  if (memoLen > MAX_MEMO_BYTES_ANONYMOUS) {
    return {
      amount,
      assetId: context.assetId,
      ownerPubKey,
      blinding,
      commitment: context.commitment,
      memo: "",
      commitmentValid: false,
      senderStatus: "anonymous",
    };
  }

  let memo = "";
  try {
    memo = UTF8_DECODER.decode(plaintext.subarray(74, 74 + memoLen));
  } catch {
    return {
      amount,
      assetId: context.assetId,
      ownerPubKey,
      blinding,
      commitment: context.commitment,
      memo: "",
      commitmentValid: false,
      senderStatus: "anonymous",
    };
  }

  return {
    amount,
    assetId: context.assetId,
    ownerPubKey,
    blinding,
    commitment: context.commitment,
    memo,
    commitmentValid,
    senderStatus: "anonymous",
  };
}

function parseEnvelope(encryptedNote: Uint8Array): {
  header: Uint8Array;
  ephPubKey: Uint8Array;
  recipientWrappedKey: Uint8Array;
  senderWrappedKey: Uint8Array;
  ciphertext: Uint8Array;
} | null {
  if (encryptedNote.length !== ENCRYPTED_NOTE_LENGTH) return null;
  if (encryptedNote[0] !== NOTE_WIRE_VERSION) return null;
  const header = encryptedNote.subarray(0, NOTE_HEADER_LENGTH);
  const ephPubKey = encryptedNote.subarray(1, 33);
  const recipientWrappedKey = encryptedNote.subarray(33, 65);
  const senderWrappedKey = encryptedNote.subarray(65, 97);
  const ciphertext = encryptedNote.subarray(NOTE_HEADER_LENGTH);
  return { header, ephPubKey, recipientWrappedKey, senderWrappedKey, ciphertext };
}

export async function decryptNoteForRecipient(
  encryptedNote: Uint8Array,
  context: NoteContext,
  encPrivKey: Uint8Array
): Promise<DecryptedNote | null> {
  const env = parseEnvelope(encryptedNote);
  if (!env) return null;

  let sharedSecret: Uint8Array;
  try {
    sharedSecret = x25519.getSharedSecret(encPrivKey, env.ephPubKey);
  } catch {
    return null;
  }

  const noteAesKey = xorBytes(
    env.recipientWrappedKey,
    deriveRecipientWrapPad(sharedSecret, context.commitment)
  );
  const nonce = derivePayloadNonce(noteAesKey, context.commitment);
  const aad = concatBytes(bigIntToBytes32BE(context.commitment), env.header);
  const plaintext = await aesGcmDecrypt(noteAesKey, nonce, env.ciphertext, aad);
  if (!plaintext) return null;

  return parseAndVerifyPlaintext(plaintext, context);
}

/**
 * Sender pre-submission verification helper: decrypts using the sender's ephemeral
 * private key and the recipient's X25519 public key.
 */
export async function decryptNoteWithEphPriv(
  encryptedNote: Uint8Array,
  context: NoteContext,
  ephPrivKey: Uint8Array,
  recipientEncPubKey: Uint8Array
): Promise<DecryptedNote | null> {
  const env = parseEnvelope(encryptedNote);
  if (!env) return null;

  const sharedSecret = x25519.getSharedSecret(ephPrivKey, recipientEncPubKey);
  const noteAesKey = xorBytes(
    env.recipientWrappedKey,
    deriveRecipientWrapPad(sharedSecret, context.commitment)
  );
  const nonce = derivePayloadNonce(noteAesKey, context.commitment);
  const aad = concatBytes(bigIntToBytes32BE(context.commitment), env.header);
  const plaintext = await aesGcmDecrypt(noteAesKey, nonce, env.ciphertext, aad);
  if (!plaintext) return null;

  return parseAndVerifyPlaintext(plaintext, context);
}

export async function decryptNoteForSender(
  encryptedNote: Uint8Array,
  context: NoteContext,
  senderViewingKey: Uint8Array
): Promise<DecryptedNote | null> {
  const env = parseEnvelope(encryptedNote);
  if (!env) return null;

  const noteAesKey = xorBytes(
    env.senderWrappedKey,
    deriveSenderWrapPad(senderViewingKey, context.commitment)
  );
  const nonce = derivePayloadNonce(noteAesKey, context.commitment);
  const aad = concatBytes(bigIntToBytes32BE(context.commitment), env.header);
  const plaintext = await aesGcmDecrypt(noteAesKey, nonce, env.ciphertext, aad);
  if (!plaintext) return null;

  return parseAndVerifyPlaintext(plaintext, context);
}

// ---------------------------------------------------------------------------
// Read-Only Viewing Bundle
// ---------------------------------------------------------------------------

export interface ViewingBundle {
  version: 1;
  shieldedAddress: string;
  ownerPubKey: bigint;
  encPrivKey: Uint8Array;
  viewingKey: Uint8Array;
}

export function exportViewingBundle(keys: ZebracatKeySet): ViewingBundle {
  return {
    version: 1,
    shieldedAddress: keys.shieldedAddress,
    ownerPubKey: keys.ownerPubKey,
    encPrivKey: new Uint8Array(keys.encPrivKey),
    viewingKey: new Uint8Array(keys.viewingKey),
  };
}

export function serializeViewingBundle(bundle: ViewingBundle): string {
  return JSON.stringify(
    {
      version: bundle.version,
      shieldedAddress: bundle.shieldedAddress,
      ownerPubKey: bundle.ownerPubKey.toString(),
      encPrivKey: bytesToHex(bundle.encPrivKey),
      viewingKey: bytesToHex(bundle.viewingKey),
    },
    null,
    2
  );
}

export function parseViewingBundle(jsonText: string): ViewingBundle {
  const raw = JSON.parse(jsonText) as {
    version?: number;
    shieldedAddress?: string;
    ownerPubKey?: string;
    encPrivKey?: string;
    viewingKey?: string;
  };
  if (
    raw.version !== 1 ||
    typeof raw.shieldedAddress !== "string" ||
    typeof raw.ownerPubKey !== "string" ||
    typeof raw.encPrivKey !== "string" ||
    typeof raw.viewingKey !== "string"
  ) {
    throw new Error("Invalid Viewing Bundle schema");
  }

  const addrParts = decodeShieldedAddress(raw.shieldedAddress);
  const ownerPubKey = BigInt(raw.ownerPubKey);
  const encPrivKey = hexToBytes(raw.encPrivKey);
  const viewingKey = hexToBytes(raw.viewingKey);

  if (ownerPubKey !== addrParts.ownerPubKey) {
    throw new Error("Viewing Bundle ownerPubKey does not match shieldedAddress");
  }
  if (encPrivKey.length !== 32 || viewingKey.length !== 32) {
    throw new Error("Viewing Bundle keys must be 32 bytes");
  }

  const derivedEncPub = x25519.getPublicKey(encPrivKey);
  for (let i = 0; i < 32; i++) {
    if (derivedEncPub[i] !== addrParts.encPubKey[i]) {
      throw new Error("Viewing Bundle encPrivKey does not match shieldedAddress encPubKey");
    }
  }

  return {
    version: 1,
    shieldedAddress: raw.shieldedAddress,
    ownerPubKey,
    encPrivKey,
    viewingKey,
  };
}

export async function decryptNoteWithViewingBundle(
  encryptedNote: Uint8Array,
  context: NoteContext,
  bundle: ViewingBundle
): Promise<{ direction: "incoming" | "outgoing"; note: DecryptedNote } | null> {
  const incoming = await decryptNoteForRecipient(encryptedNote, context, bundle.encPrivKey);
  if (incoming) {
    return { direction: "incoming", note: incoming };
  }
  const outgoing = await decryptNoteForSender(encryptedNote, context, bundle.viewingKey);
  if (outgoing) {
    return { direction: "outgoing", note: outgoing };
  }
  return null;
}

// ---------------------------------------------------------------------------
// Verifiable Payment Receipts
// ---------------------------------------------------------------------------

export interface PaymentReceipt {
  version: 1;
  chainId: bigint;
  poolAddress: string;
  txHash: string;
  leafIndex: number;
  commitment: bigint;
  noteFields: {
    amount: bigint;
    assetId: bigint;
    ownerPubKey: bigint;
    blinding: bigint;
    memo: string;
  };
  senderAddress?: string;
  senderSig?: Uint8Array;
}

export function createPaymentReceipt(params: {
  chainId: bigint;
  poolAddress: string;
  txHash: string;
  leafIndex: number;
  commitment: bigint;
  amount: bigint;
  assetId: bigint;
  ownerPubKey: bigint;
  blinding: bigint;
  memo?: string;
  senderAddress?: string;
  senderSig?: Uint8Array;
}): PaymentReceipt {
  return {
    version: 1,
    chainId: params.chainId,
    poolAddress: params.poolAddress,
    txHash: params.txHash,
    leafIndex: params.leafIndex,
    commitment: params.commitment,
    noteFields: {
      amount: params.amount,
      assetId: params.assetId,
      ownerPubKey: params.ownerPubKey,
      blinding: params.blinding,
      memo: params.memo ?? "",
    },
    senderAddress: params.senderAddress,
    senderSig: params.senderSig ? new Uint8Array(params.senderSig) : undefined,
  };
}

export function serializePaymentReceipt(receipt: PaymentReceipt): string {
  return JSON.stringify(
    {
      version: receipt.version,
      chainId: receipt.chainId.toString(),
      poolAddress: receipt.poolAddress,
      txHash: receipt.txHash,
      leafIndex: receipt.leafIndex,
      commitment: bigIntToBytes32BE(receipt.commitment).length
        ? bytesToHex(bigIntToBytes32BE(receipt.commitment))
        : "0x0",
      noteFields: {
        amount: receipt.noteFields.amount.toString(),
        assetId: receipt.noteFields.assetId.toString(),
        ownerPubKey: receipt.noteFields.ownerPubKey.toString(),
        blinding: receipt.noteFields.blinding.toString(),
        memo: receipt.noteFields.memo,
      },
      senderAddress: receipt.senderAddress,
      senderSig: receipt.senderSig ? bytesToHex(receipt.senderSig) : undefined,
    },
    null,
    2
  );
}

export function parsePaymentReceipt(jsonText: string): PaymentReceipt {
  const raw = JSON.parse(jsonText) as {
    version?: number;
    chainId?: string;
    poolAddress?: string;
    txHash?: string;
    leafIndex?: number;
    commitment?: string;
    noteFields?: {
      amount?: string;
      assetId?: string;
      ownerPubKey?: string;
      blinding?: string;
      memo?: string;
    };
    senderAddress?: string;
    senderSig?: string;
  };
  if (
    raw.version !== 1 ||
    !raw.chainId ||
    !raw.poolAddress ||
    !raw.txHash ||
    typeof raw.leafIndex !== "number" ||
    !raw.commitment ||
    !raw.noteFields?.amount ||
    !raw.noteFields?.assetId ||
    !raw.noteFields?.ownerPubKey ||
    !raw.noteFields?.blinding
  ) {
    throw new Error("Invalid Payment Receipt schema");
  }

  return {
    version: 1,
    chainId: BigInt(raw.chainId),
    poolAddress: raw.poolAddress,
    txHash: raw.txHash,
    leafIndex: raw.leafIndex,
    commitment: BigInt(raw.commitment),
    noteFields: {
      amount: BigInt(raw.noteFields.amount),
      assetId: BigInt(raw.noteFields.assetId),
      ownerPubKey: BigInt(raw.noteFields.ownerPubKey),
      blinding: BigInt(raw.noteFields.blinding),
      memo: raw.noteFields.memo ?? "",
    },
    senderAddress: raw.senderAddress,
    senderSig: raw.senderSig ? hexToBytes(raw.senderSig) : undefined,
  };
}

export interface ReceiptVerificationResult {
  commitmentValid: boolean;
  senderStatus: SenderVerificationStatus;
  onChainMatch?: boolean;
}

export function verifyPaymentReceiptOffline(
  receipt: PaymentReceipt
): ReceiptVerificationResult {
  const recomputed = computeNoteCommitment(
    receipt.noteFields.amount,
    receipt.noteFields.assetId,
    receipt.noteFields.ownerPubKey,
    receipt.noteFields.blinding
  );
  const commitmentValid = recomputed === receipt.commitment;

  let senderStatus: SenderVerificationStatus = "anonymous";
  if (receipt.senderAddress || receipt.senderSig) {
    if (!receipt.senderAddress || !receipt.senderSig) {
      senderStatus = "tampered";
    } else {
      const ok = verifyNoteAttribution(receipt.senderAddress, receipt.senderSig, {
        chainId: receipt.chainId,
        poolAddress: receipt.poolAddress,
        commitment: receipt.commitment,
        amount: receipt.noteFields.amount,
        assetId: receipt.noteFields.assetId,
        recipientOwnerPubKey: receipt.noteFields.ownerPubKey,
        memo: receipt.noteFields.memo,
      });
      senderStatus = ok ? "verified" : "tampered";
    }
  }

  return { commitmentValid, senderStatus };
}

export interface OnChainCommitmentLogMatch {
  commitment: bigint;
  leafIndex: number;
  transactionHash: string;
}

export async function verifyPaymentReceiptOnChain(
  receipt: PaymentReceipt,
  fetchCommitmentLogs: (commitmentHex: `0x${string}`) => Promise<OnChainCommitmentLogMatch[]>
): Promise<ReceiptVerificationResult> {
  const offline = verifyPaymentReceiptOffline(receipt);
  const commitmentHex = bytesToHex(bigIntToBytes32BE(receipt.commitment));
  const logs = await fetchCommitmentLogs(commitmentHex);
  const onChainMatch = logs.some(
    (entry) =>
      entry.commitment === receipt.commitment &&
      entry.leafIndex === receipt.leafIndex &&
      entry.transactionHash.toLowerCase() === receipt.txHash.toLowerCase()
  );
  return { ...offline, onChainMatch };
}
