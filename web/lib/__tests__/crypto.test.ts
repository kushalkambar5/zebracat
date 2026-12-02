import { poseidon1, poseidon3, poseidon4 } from "poseidon-lite";
import { describe, expect, it } from "vitest";
import {
  computeNoteCommitment,
  createPaymentReceipt,
  decryptNoteForRecipient,
  decryptNoteForSender,
  decryptNoteWithEphPriv,
  decryptNoteWithViewingBundle,
  ENCRYPTED_NOTE_LENGTH,
  encryptDummyNote,
  encryptNote,
  exportViewingBundle,
  MAX_MEMO_BYTES_ANONYMOUS,
  MAX_MEMO_BYTES_AUTHENTICATED,
  parsePaymentReceipt,
  parseViewingBundle,
  serializePaymentReceipt,
  serializeViewingBundle,
  verifyPaymentReceiptOffline,
  verifyPaymentReceiptOnChain,
} from "../crypto";
import {
  bytesToBigIntBE,
  bytesToHex,
  decodeShieldedAddress,
  deriveKeysFromSignature,
  encodeShieldedAddress,
  isValidShieldedAddress,
  SNARK_SCALAR_FIELD,
} from "../keys";

const CHAIN_ID = 44005n;
const POOL_ADDRESS = "0x1111111111111111111111111111111111111111";
const ASSET_ID = BigInt("0x456569838f1d43009A91ebA4263147Afd7233483");

function mockEip191Sig(seedByte: number): `0x${string}` {
  const sig = new Uint8Array(65);
  for (let i = 0; i < 64; i++) {
    sig[i] = (seedByte * 31 + i * 17) & 0xff;
  }
  sig[64] = 27;
  return bytesToHex(sig);
}

describe("keys.ts — Deterministic EIP-191 Derivation & Extended Bech32m zc1...", () => {
  it("regenerates identical keys and zc1... address from the same EIP-191 signature", () => {
    const sigA = mockEip191Sig(1);
    const first = deriveKeysFromSignature(sigA);
    const second = deriveKeysFromSignature(sigA);

    expect(first.spendingKey).toBe(second.spendingKey);
    expect(first.ownerPubKey).toBe(second.ownerPubKey);
    expect(first.shieldedAddress).toBe(second.shieldedAddress);
    expect(first.identityCommitment).toBe(second.identityCommitment);
    expect(first.identityFingerprint).toBe(second.identityFingerprint);
    expect(first.viewingKey).toEqual(second.viewingKey);
    expect(first.encPrivKey).toEqual(second.encPrivKey);
    expect(first.authPrivKey).toEqual(second.authPrivKey);
    expect(first.backupEncKey).toEqual(second.backupEncKey);

    expect(first.ownerPubKey).toBe(poseidon1([first.spendingKey]));
    expect(first.spendingKey < SNARK_SCALAR_FIELD).toBe(true);
    expect(first.identityCommitment).toBe(
      poseidon3([
        first.ownerPubKey,
        bytesToBigIntBE(first.encPubKey) % SNARK_SCALAR_FIELD,
        bytesToBigIntBE(first.authPubKey) % SNARK_SCALAR_FIELD,
      ])
    );

    const other = deriveKeysFromSignature(mockEip191Sig(2));
    expect(other.shieldedAddress).not.toBe(first.shieldedAddress);
    expect(other.spendingKey).not.toBe(first.spendingKey);
  });

  it("round-trips Extended Bech32m zc1... addresses (97B payload, limit=256) and rejects invalid ones", () => {
    const keys = deriveKeysFromSignature(mockEip191Sig(42));
    expect(keys.shieldedAddress.startsWith("zc1")).toBe(true);
    expect(keys.shieldedAddress.length).toBeGreaterThan(150);
    expect(isValidShieldedAddress(keys.shieldedAddress)).toBe(true);

    const decoded = decodeShieldedAddress(keys.shieldedAddress);
    expect(decoded.version).toBe(1);
    expect(decoded.ownerPubKey).toBe(keys.ownerPubKey);
    expect(decoded.encPubKey).toEqual(keys.encPubKey);
    expect(decoded.authPubKey).toEqual(keys.authPubKey);

    // Checksum bit flip rejected
    const lastChar = keys.shieldedAddress.slice(-1);
    const flipped = keys.shieldedAddress.slice(0, -1) + (lastChar === "q" ? "p" : "q");
    expect(isValidShieldedAddress(flipped)).toBe(false);

    // Wrong HRP or version rejected
    expect(isValidShieldedAddress("bc1qar0srrr7xfkvy5l643lydnw9re59gtzzwf5mdq")).toBe(false);
    expect(() =>
      encodeShieldedAddress({
        version: 2,
        ownerPubKey: keys.ownerPubKey,
        encPubKey: keys.encPubKey,
        authPubKey: keys.authPubKey,
      })
    ).toThrow();
    expect(() =>
      encodeShieldedAddress({
        ownerPubKey: SNARK_SCALAR_FIELD,
        encPubKey: keys.encPubKey,
        authPubKey: keys.authPubKey,
      })
    ).toThrow();
  });
});

describe("crypto.ts — Uniform 384B Notes, Ed25519 Sender Auth, Viewing Bundle & Receipts", () => {
  const alice = deriveKeysFromSignature(mockEip191Sig(10));
  const bob = deriveKeysFromSignature(mockEip191Sig(20));
  const charlie = deriveKeysFromSignature(mockEip191Sig(30));

  it("produces uniform 384-byte ciphertexts for authenticated, anonymous, and dummy notes", async () => {
    const authRes = await encryptNote({
      chainId: CHAIN_ID,
      poolAddress: POOL_ADDRESS,
      assetId: ASSET_ID,
      amount: 50_000_000n,
      recipientAddress: bob.shieldedAddress,
      blinding: 123456789n,
      senderViewingKey: alice.viewingKey,
      memo: "Invoice #42",
      senderAuth: {
        senderAddress: alice.shieldedAddress,
        authPrivKey: alice.authPrivKey,
      },
    });

    const anonRes = await encryptNote({
      chainId: CHAIN_ID,
      poolAddress: POOL_ADDRESS,
      assetId: ASSET_ID,
      amount: 25_000_000n,
      recipientAddress: bob.shieldedAddress,
      blinding: 987654321n,
      senderViewingKey: alice.viewingKey,
      memo: "Anon payment with longer memo supported up to 197 bytes",
    });

    const dummyCipher = await encryptDummyNote(9999999n);

    expect(authRes.encryptedNote.length).toBe(ENCRYPTED_NOTE_LENGTH);
    expect(anonRes.encryptedNote.length).toBe(ENCRYPTED_NOTE_LENGTH);
    expect(dummyCipher.length).toBe(ENCRYPTED_NOTE_LENGTH);
    expect(MAX_MEMO_BYTES_AUTHENTICATED).toBe(37);
    expect(MAX_MEMO_BYTES_ANONYMOUS).toBe(197);
  });

  it("supports recipient decryption, sender outgoing decryption, and pre-submission ephPriv check", async () => {
    const blinding = 77777777n;
    const amount = 50_000_000n;
    const enc = await encryptNote({
      chainId: CHAIN_ID,
      poolAddress: POOL_ADDRESS,
      assetId: ASSET_ID,
      amount,
      recipientAddress: bob.shieldedAddress,
      blinding,
      senderViewingKey: alice.viewingKey,
      memo: "Payroll Dec",
      senderAuth: {
        senderAddress: alice.shieldedAddress,
        authPrivKey: alice.authPrivKey,
      },
    });

    const expectedC = poseidon4([amount, ASSET_ID, bob.ownerPubKey, blinding]);
    expect(enc.commitment).toBe(expectedC);

    const ctx = {
      chainId: CHAIN_ID,
      poolAddress: POOL_ADDRESS,
      assetId: ASSET_ID,
      commitment: expectedC,
    };

    // Recipient decrypts and verifies Ed25519 sender signature
    const recNote = await decryptNoteForRecipient(enc.encryptedNote, ctx, bob.encPrivKey);
    expect(recNote).not.toBeNull();
    expect(recNote!.commitmentValid).toBe(true);
    expect(recNote!.amount).toBe(amount);
    expect(recNote!.ownerPubKey).toBe(bob.ownerPubKey);
    expect(recNote!.blinding).toBe(blinding);
    expect(recNote!.memo).toBe("Payroll Dec");
    expect(recNote!.senderStatus).toBe("verified");
    expect(recNote!.senderAddress).toBe(alice.shieldedAddress);

    // Sender pre-submission verification via ephPrivKey + recipient encPubKey
    const precheckNote = await decryptNoteWithEphPriv(
      enc.encryptedNote,
      ctx,
      enc.ephPrivKey,
      bob.encPubKey
    );
    expect(precheckNote).not.toBeNull();
    expect(precheckNote!.commitmentValid).toBe(true);
    expect(precheckNote!.senderStatus).toBe("verified");

    // Sender outgoing recovery via viewingKey
    const outNote = await decryptNoteForSender(enc.encryptedNote, ctx, alice.viewingKey);
    expect(outNote).not.toBeNull();
    expect(outNote!.commitmentValid).toBe(true);
    expect(outNote!.amount).toBe(amount);
    expect(outNote!.senderStatus).toBe("verified");

    // Third party fails to decrypt
    expect(await decryptNoteForRecipient(enc.encryptedNote, ctx, charlie.encPrivKey)).toBeNull();
    expect(await decryptNoteForSender(enc.encryptedNote, ctx, charlie.viewingKey)).toBeNull();
  });

  it("rejects tampered ciphertext bytes, commitment mismatches, and tampered senderSig contexts", async () => {
    const blinding = 55555n;
    const amount = 10_000_000n;
    const enc = await encryptNote({
      chainId: CHAIN_ID,
      poolAddress: POOL_ADDRESS,
      assetId: ASSET_ID,
      amount,
      recipientAddress: bob.shieldedAddress,
      blinding,
      senderViewingKey: alice.viewingKey,
      memo: "Audit",
      senderAuth: {
        senderAddress: alice.shieldedAddress,
        authPrivKey: alice.authPrivKey,
      },
    });
    const ctx = {
      chainId: CHAIN_ID,
      poolAddress: POOL_ADDRESS,
      assetId: ASSET_ID,
      commitment: enc.commitment,
    };

    // Flipping any ciphertext or header byte breaks AES-GCM authentication
    const corrupted = new Uint8Array(enc.encryptedNote);
    corrupted[200] ^= 0x01;
    expect(await decryptNoteForRecipient(corrupted, ctx, bob.encPrivKey)).toBeNull();

    // Wrong commitment in context breaks AAD authentication
    expect(
      await decryptNoteForRecipient(
        enc.encryptedNote,
        { ...ctx, commitment: enc.commitment + 1n },
        bob.encPrivKey
      )
    ).toBeNull();

    // Tampered senderSig (wrong chainId / wrong poolAddress) flags senderStatus === "tampered"
    const wrongChainDecrypted = await decryptNoteForRecipient(
      enc.encryptedNote,
      { ...ctx, chainId: 1n },
      bob.encPrivKey
    );
    expect(wrongChainDecrypted).not.toBeNull();
    expect(wrongChainDecrypted!.commitmentValid).toBe(true);
    expect(wrongChainDecrypted!.senderStatus).toBe("tampered");
  });

  it("flags malformed Poseidon4 commitment as commitmentValid === false", async () => {
    const amount = 40_000_000n;
    const blinding = 888n;
    const enc = await encryptNote({
      chainId: CHAIN_ID,
      poolAddress: POOL_ADDRESS,
      assetId: ASSET_ID,
      amount,
      recipientAddress: bob.shieldedAddress,
      blinding,
      senderViewingKey: alice.viewingKey,
    });

    // If an attacker encrypted against a different assetId, Poseidon4 check under pool's assetId fails
    const badAsset = await decryptNoteForRecipient(
      enc.encryptedNote,
      {
        chainId: CHAIN_ID,
        poolAddress: POOL_ADDRESS,
        assetId: ASSET_ID + 1n,
        commitment: enc.commitment,
      },
      bob.encPrivKey
    );
    expect(badAsset).not.toBeNull();
    expect(badAsset!.commitmentValid).toBe(false);
    expect(computeNoteCommitment(amount, ASSET_ID, bob.ownerPubKey, blinding)).toBe(enc.commitment);
  });

  it("exports read-only Viewing Bundle excluding spendingKey and decrypts both directions", async () => {
    const bundle = exportViewingBundle(alice);
    const json = serializeViewingBundle(bundle);
    expect(json.includes("spendingKey")).toBe(false);
    expect(json.includes(alice.spendingKey.toString())).toBe(false);

    const parsed = parseViewingBundle(json);
    expect(parsed.shieldedAddress).toBe(alice.shieldedAddress);

    // Outgoing note from Alice -> Bob
    const outEnc = await encryptNote({
      chainId: CHAIN_ID,
      poolAddress: POOL_ADDRESS,
      assetId: ASSET_ID,
      amount: 15_000_000n,
      recipientAddress: bob.shieldedAddress,
      blinding: 111n,
      senderViewingKey: alice.viewingKey,
      memo: "Out",
    });
    const outView = await decryptNoteWithViewingBundle(
      outEnc.encryptedNote,
      { chainId: CHAIN_ID, poolAddress: POOL_ADDRESS, assetId: ASSET_ID, commitment: outEnc.commitment },
      parsed
    );
    expect(outView?.direction).toBe("outgoing");
    expect(outView?.note.amount).toBe(15_000_000n);

    // Incoming note from Bob -> Alice
    const inEnc = await encryptNote({
      chainId: CHAIN_ID,
      poolAddress: POOL_ADDRESS,
      assetId: ASSET_ID,
      amount: 20_000_000n,
      recipientAddress: alice.shieldedAddress,
      blinding: 222n,
      senderViewingKey: bob.viewingKey,
      memo: "In",
      senderAuth: {
        senderAddress: bob.shieldedAddress,
        authPrivKey: bob.authPrivKey,
      },
    });
    const inView = await decryptNoteWithViewingBundle(
      inEnc.encryptedNote,
      { chainId: CHAIN_ID, poolAddress: POOL_ADDRESS, assetId: ASSET_ID, commitment: inEnc.commitment },
      parsed
    );
    expect(inView?.direction).toBe("incoming");
    expect(inView?.note.amount).toBe(20_000_000n);
    expect(inView?.note.senderStatus).toBe("verified");
  });

  it("creates, serializes, and verifies Payment Receipts offline and against mocked logs", async () => {
    const amount = 50_000_000n;
    const blinding = 33333n;
    const enc = await encryptNote({
      chainId: CHAIN_ID,
      poolAddress: POOL_ADDRESS,
      assetId: ASSET_ID,
      amount,
      recipientAddress: bob.shieldedAddress,
      blinding,
      senderViewingKey: alice.viewingKey,
      memo: "INV-1001",
      senderAuth: {
        senderAddress: alice.shieldedAddress,
        authPrivKey: alice.authPrivKey,
      },
    });

    const txHash = "0xaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa";
    const receipt = createPaymentReceipt({
      chainId: CHAIN_ID,
      poolAddress: POOL_ADDRESS,
      txHash,
      leafIndex: 4,
      commitment: enc.commitment,
      amount,
      assetId: ASSET_ID,
      ownerPubKey: bob.ownerPubKey,
      blinding,
      memo: "INV-1001",
      senderAddress: alice.shieldedAddress,
      senderSig: enc.senderSig,
    });

    const reparsed = parsePaymentReceipt(serializePaymentReceipt(receipt));
    const offlineOk = verifyPaymentReceiptOffline(reparsed);
    expect(offlineOk.commitmentValid).toBe(true);
    expect(offlineOk.senderStatus).toBe("verified");

    const onChainOk = await verifyPaymentReceiptOnChain(reparsed, async () => [
      { commitment: enc.commitment, leafIndex: 4, transactionHash: txHash },
    ]);
    expect(onChainOk.commitmentValid).toBe(true);
    expect(onChainOk.senderStatus).toBe("verified");
    expect(onChainOk.onChainMatch).toBe(true);

    // Tampered memo in receipt fails senderSig
    const tampered = {
      ...reparsed,
      noteFields: { ...reparsed.noteFields, memo: "INV-9999" },
    };
    const tamperedCheck = verifyPaymentReceiptOffline(tampered);
    expect(tamperedCheck.commitmentValid).toBe(true);
    expect(tamperedCheck.senderStatus).toBe("tampered");

    // Tampered amount fails both commitmentValid and senderStatus
    const tamperedAmt = {
      ...reparsed,
      noteFields: { ...reparsed.noteFields, amount: amount + 1n },
    };
    const amtCheck = verifyPaymentReceiptOffline(tamperedAmt);
    expect(amtCheck.commitmentValid).toBe(false);
    expect(amtCheck.senderStatus).toBe("tampered");
  });
});
