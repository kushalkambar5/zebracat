pragma circom 2.1.6;

include "circomlib/circuits/poseidon.circom";
include "circomlib/circuits/bitify.circom";
include "circomlib/circuits/comparators.circom";
include "circomlib/circuits/switcher.circom";

/**
 * Verifies a Poseidon2 Merkle authentication path for `levels` levels.
 * `pathIndex` is the scalar leaf index in [0, 2^levels - 1]; its LSB is level 0.
 */
template MerkleTreeChecker(levels) {
    signal input leaf;
    signal input pathIndex;
    signal input pathElements[levels];
    signal output root;

    component indexBits = Num2Bits(levels);
    indexBits.in <== pathIndex;

    component switchers[levels];
    component hashers[levels];

    signal hashes[levels + 1];
    hashes[0] <== leaf;

    for (var l = 0; l < levels; l++) {
        switchers[l] = Switcher();
        switchers[l].sel <== indexBits.out[l];
        switchers[l].L <== hashes[l];
        switchers[l].R <== pathElements[l];

        hashers[l] = Poseidon(2);
        hashers[l].inputs[0] <== switchers[l].outL;
        hashers[l].inputs[1] <== switchers[l].outR;

        hashes[l + 1] <== hashers[l].out;
    }

    root <== hashes[levels];
}

/**
 * Unified zero-fee 2-in-2-out Join-Split circuit for Shield, Private Transfer, and Unshield.
 *
 * All 9 public inputs are declared in exact locked order with zero `main` outputs so
 * Groth16 `publicSignals[0..8]` matches `ShieldedPool.sol` 1:1:
 *   [root, publicInflow, publicOutflow, assetId, extDataHash,
 *    inputNullifiers[0], inputNullifiers[1], outputCommitments[0], outputCommitments[1]]
 */
template Transact(levels, nIns, nOuts) {
    // Public inputs (9 field elements)
    signal input root;
    signal input publicInflow;
    signal input publicOutflow;
    signal input assetId;
    signal input extDataHash;
    signal input inputNullifiers[nIns];
    signal input outputCommitments[nOuts];

    // Private inputs
    signal input inAmount[nIns];
    signal input inSpendingKey[nIns];
    signal input inBlinding[nIns];
    signal input inPathIndices[nIns];
    signal input inPathElements[nIns][levels];

    signal input outAmount[nOuts];
    signal input outPubKey[nOuts];
    signal input outBlinding[nOuts];

    // 1. Non-negative uint64 range checks on publicInflow and publicOutflow + mutual exclusion
    component inflowBits = Num2Bits(64);
    inflowBits.in <== publicInflow;

    component outflowBits = Num2Bits(64);
    outflowBits.in <== publicOutflow;

    publicInflow * publicOutflow === 0;

    // 2. Verify input notes, Merkle membership (only if non-zero), and nullifiers
    component inAmountBits[nIns];
    component inPubKeyHasher[nIns];
    component inCommitHasher[nIns];
    component merkleCheckers[nIns];
    component inAmountIsZero[nIns];
    component rootCheckers[nIns];
    component nullifierHasher[nIns];

    var sumIns = 0;
    for (var i = 0; i < nIns; i++) {
        inAmountBits[i] = Num2Bits(64);
        inAmountBits[i].in <== inAmount[i];

        inPubKeyHasher[i] = Poseidon(1);
        inPubKeyHasher[i].inputs[0] <== inSpendingKey[i];

        inCommitHasher[i] = Poseidon(4);
        inCommitHasher[i].inputs[0] <== inAmount[i];
        inCommitHasher[i].inputs[1] <== assetId;
        inCommitHasher[i].inputs[2] <== inPubKeyHasher[i].out;
        inCommitHasher[i].inputs[3] <== inBlinding[i];

        merkleCheckers[i] = MerkleTreeChecker(levels);
        merkleCheckers[i].leaf <== inCommitHasher[i].out;
        merkleCheckers[i].pathIndex <== inPathIndices[i];
        for (var l = 0; l < levels; l++) {
            merkleCheckers[i].pathElements[l] <== inPathElements[i][l];
        }

        inAmountIsZero[i] = IsZero();
        inAmountIsZero[i].in <== inAmount[i];

        // Enforce Merkle root inclusion strictly when inAmount[i] != 0
        rootCheckers[i] = ForceEqualIfEnabled();
        rootCheckers[i].enabled <== 1 - inAmountIsZero[i].out;
        rootCheckers[i].in[0] <== merkleCheckers[i].root;
        rootCheckers[i].in[1] <== root;

        nullifierHasher[i] = Poseidon(3);
        nullifierHasher[i].inputs[0] <== inCommitHasher[i].out;
        nullifierHasher[i].inputs[1] <== inPathIndices[i];
        nullifierHasher[i].inputs[2] <== inSpendingKey[i];
        nullifierHasher[i].out === inputNullifiers[i];

        sumIns += inAmount[i];
    }

    // 3. Verify output notes and 64-bit range checks
    component outAmountBits[nOuts];
    component outCommitHasher[nOuts];

    var sumOuts = 0;
    for (var j = 0; j < nOuts; j++) {
        outAmountBits[j] = Num2Bits(64);
        outAmountBits[j].in <== outAmount[j];

        outCommitHasher[j] = Poseidon(4);
        outCommitHasher[j].inputs[0] <== outAmount[j];
        outCommitHasher[j].inputs[1] <== assetId;
        outCommitHasher[j].inputs[2] <== outPubKey[j];
        outCommitHasher[j].inputs[3] <== outBlinding[j];
        outCommitHasher[j].out === outputCommitments[j];

        sumOuts += outAmount[j];
    }

    // 4. Zero-fee value conservation
    sumIns + publicInflow === sumOuts + publicOutflow;

    // 5. Explicit quadratic constraint on extDataHash so optimizer cannot eliminate it
    signal extDataHashSquare <== extDataHash * extDataHash;
}

component main { public [
    root,
    publicInflow,
    publicOutflow,
    assetId,
    extDataHash,
    inputNullifiers,
    outputCommitments
] } = Transact(20, 2, 2);
