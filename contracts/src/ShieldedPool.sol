// SPDX-License-Identifier: MIT
pragma solidity ^0.8.28;

import "@openzeppelin/contracts/access/Ownable.sol";
import "@openzeppelin/contracts/token/ERC20/IERC20.sol";
import "@openzeppelin/contracts/token/ERC20/utils/SafeERC20.sol";
import "@openzeppelin/contracts/utils/Pausable.sol";
import "@openzeppelin/contracts/utils/ReentrancyGuard.sol";
import "poseidon-solidity/PoseidonT3.sol";

interface IGroth16Verifier {
    function verifyProof(
        uint256[2] calldata _pA,
        uint256[2][2] calldata _pB,
        uint256[2] calldata _pC,
        uint256[9] calldata _pubSignals
    ) external view returns (bool);
}

/**
 * @title ShieldedPool
 * @notice Zero-infrastructure, zero-protocol-fee Groth16 shielded tUSD8 pool on QDay Aevum.
 *         Uses a 20-level PoseidonT3 incremental Merkle tree with a 512-root ring buffer,
 *         nullifierSpent mapping, and on-chain event emission of encrypted notes.
 */
contract ShieldedPool is ReentrancyGuard, Pausable, Ownable {
    using SafeERC20 for IERC20;

    uint256 public constant SNARK_SCALAR_FIELD =
        21888242871839275222246405745257275088548364400416034343698204186575808495617;

    uint256 public constant ZERO_VALUE = uint256(keccak256("zebracat")) % SNARK_SCALAR_FIELD;
    uint32 public constant TREE_DEPTH = 20;
    uint32 public constant MAX_LEAVES = 1 << 20;
    uint32 public constant ROOT_HISTORY_SIZE = 512;

    IERC20 public immutable tUSD8;
    IGroth16Verifier public immutable verifier;
    uint256 public immutable assetId;

    uint32 public nextIndex;
    uint32 public currentRootIndex;
    uint256[20] public zeros;
    uint256[20] public filledSubtrees;
    uint256[512] public roots;

    mapping(bytes32 => bool) public nullifierSpent;

    struct Proof {
        uint256[2] pA;
        uint256[2][2] pB;
        uint256[2] pC;
        uint256 root;
        uint256 publicInflow;
        uint256 publicOutflow;
        uint256 extDataHash;
        bytes32[2] inputNullifiers;
        bytes32[2] outputCommitments;
    }

    struct ExtData {
        address recipient;
        uint256 publicInflow;
        uint256 publicOutflow;
        address submitter;
        uint256 deadline;
        bytes32 encryptedNotesHash;
    }

    event NewCommitment(
        bytes32 indexed commitment,
        uint32 indexed leafIndex,
        bytes encryptedNote
    );
    event NewNullifier(bytes32 indexed nullifier);
    event Transact(
        address indexed submitter,
        uint256 publicInflow,
        uint256 publicOutflow,
        uint32 firstLeafIndex
    );

    constructor(
        address _tUSD8,
        address _verifier,
        address _initialOwner
    ) Ownable(_initialOwner) {
        require(_tUSD8 != address(0), "Invalid tUSD8");
        require(_verifier != address(0), "Invalid verifier");

        tUSD8 = IERC20(_tUSD8);
        verifier = IGroth16Verifier(_verifier);
        assetId = uint256(uint160(_tUSD8));

        uint256 currentZero = ZERO_VALUE;
        zeros[0] = currentZero;
        filledSubtrees[0] = currentZero;

        for (uint256 i = 1; i < 20; i++) {
            currentZero = PoseidonT3.hash([currentZero, currentZero]);
            zeros[i] = currentZero;
            filledSubtrees[i] = currentZero;
        }

        roots[0] = PoseidonT3.hash([currentZero, currentZero]);
    }

    function getLastRoot() external view returns (uint256) {
        return roots[currentRootIndex];
    }

    function isKnownRoot(uint256 _root) public view returns (bool) {
        if (_root == 0) {
            return false;
        }
        uint32 idx = currentRootIndex;
        for (uint32 i = 0; i < ROOT_HISTORY_SIZE; i++) {
            if (roots[idx] == _root) {
                return true;
            }
            idx = idx == 0 ? ROOT_HISTORY_SIZE - 1 : idx - 1;
        }
        return false;
    }

    function computeEncryptedNotesHash(
        bytes[2] calldata encryptedNotes
    ) public pure returns (bytes32) {
        return keccak256(abi.encode(encryptedNotes[0], encryptedNotes[1]));
    }

    function computeExtDataHash(ExtData calldata extData) public pure returns (uint256) {
        return uint256(keccak256(abi.encode(extData))) % SNARK_SCALAR_FIELD;
    }

    function pause() external onlyOwner {
        _pause();
    }

    function unpause() external onlyOwner {
        _unpause();
    }

    /**
     * @notice Executes a Shield, Private Transfer, or Unshield transaction with zero protocol fees.
     *         Unshields (publicOutflow > 0) remain permitted even when paused.
     */
    function transact(
        Proof calldata proof,
        ExtData calldata extData,
        bytes[2] calldata encryptedNotes
    ) external nonReentrant {
        // Emergency pause blocks Shields and Private Transfers only; Unshields are never blocked.
        require(!paused() || extData.publicOutflow > 0, "Pool is paused");
        require(block.timestamp <= extData.deadline, "Transaction expired");
        require(extData.submitter == msg.sender, "Invalid submitter");
        require(
            extData.publicInflow == 0 || extData.publicOutflow == 0,
            "Inflow and outflow mutually exclusive"
        );
        require(extData.publicInflow <= type(uint64).max, "Inflow exceeds uint64");
        require(extData.publicOutflow <= type(uint64).max, "Outflow exceeds uint64");
        require(uint256(nextIndex) + 2 <= MAX_LEAVES, "Merkle tree full");

        require(
            computeEncryptedNotesHash(encryptedNotes) == extData.encryptedNotesHash,
            "Encrypted notes hash mismatch"
        );

        uint256 expectedExtDataHash = computeExtDataHash(extData);
        require(proof.extDataHash == expectedExtDataHash, "ExtData hash mismatch");
        require(proof.root < SNARK_SCALAR_FIELD, "Root out of field");
        require(isKnownRoot(proof.root), "Unknown Merkle root");

        bytes32 nf0 = proof.inputNullifiers[0];
        bytes32 nf1 = proof.inputNullifiers[1];
        require(nf0 != nf1, "Duplicate input nullifiers");
        require(uint256(nf0) < SNARK_SCALAR_FIELD, "Nullifier 0 out of field");
        require(uint256(nf1) < SNARK_SCALAR_FIELD, "Nullifier 1 out of field");
        require(!nullifierSpent[nf0], "Nullifier already spent");
        require(!nullifierSpent[nf1], "Nullifier already spent");

        bytes32 cm0 = proof.outputCommitments[0];
        bytes32 cm1 = proof.outputCommitments[1];
        require(uint256(cm0) < SNARK_SCALAR_FIELD, "Commitment 0 out of field");
        require(uint256(cm1) < SNARK_SCALAR_FIELD, "Commitment 1 out of field");

        require(proof.publicInflow == extData.publicInflow, "Public inflow mismatch");
        require(proof.publicOutflow == extData.publicOutflow, "Public outflow mismatch");

        require(_verifyProof(proof, expectedExtDataHash), "Invalid ZK proof");

        nullifierSpent[nf0] = true;
        nullifierSpent[nf1] = true;

        uint32 firstLeafIndex = _insertPair(uint256(cm0), uint256(cm1));

        if (extData.publicInflow > 0) {
            tUSD8.safeTransferFrom(msg.sender, address(this), extData.publicInflow);
        } else if (extData.publicOutflow > 0) {
            require(extData.recipient != address(0), "Invalid recipient");
            tUSD8.safeTransfer(extData.recipient, extData.publicOutflow);
        }

        emit NewCommitment(cm0, firstLeafIndex, encryptedNotes[0]);
        emit NewCommitment(cm1, firstLeafIndex + 1, encryptedNotes[1]);
        emit NewNullifier(nf0);
        emit NewNullifier(nf1);
        emit Transact(msg.sender, extData.publicInflow, extData.publicOutflow, firstLeafIndex);
    }

    function _verifyProof(
        Proof calldata proof,
        uint256 expectedExtDataHash
    ) internal view returns (bool) {
        uint256[9] memory pubSignals = [
            proof.root,
            proof.publicInflow,
            proof.publicOutflow,
            assetId,
            expectedExtDataHash,
            uint256(proof.inputNullifiers[0]),
            uint256(proof.inputNullifiers[1]),
            uint256(proof.outputCommitments[0]),
            uint256(proof.outputCommitments[1])
        ];
        return verifier.verifyProof(proof.pA, proof.pB, proof.pC, pubSignals);
    }

    /**
     * @dev Appends a pair of leaves (leaf0 at even index, leaf1 at odd index) into the
     *      20-level Poseidon tree and pushes 1 updated root into the 512-root ring buffer.
     */
    function _insertPair(
        uint256 leaf0,
        uint256 leaf1
    ) internal returns (uint32 firstLeafIndex) {
        firstLeafIndex = nextIndex;
        // Level 0 pair: leaf0 sits at even slot, leaf1 at odd slot
        filledSubtrees[0] = leaf0;
        uint256 currentHash = PoseidonT3.hash([leaf0, leaf1]);

        uint32 currentLevelIndex = firstLeafIndex >> 1;
        for (uint256 level = 1; level < 20; level++) {
            if ((currentLevelIndex & 1) == 0) {
                filledSubtrees[level] = currentHash;
                currentHash = PoseidonT3.hash([currentHash, zeros[level]]);
            } else {
                currentHash = PoseidonT3.hash([filledSubtrees[level], currentHash]);
            }
            currentLevelIndex >>= 1;
        }

        nextIndex = firstLeafIndex + 2;
        uint32 newRootIndex = (currentRootIndex + 1) % ROOT_HISTORY_SIZE;
        currentRootIndex = newRootIndex;
        roots[newRootIndex] = currentHash;
    }
}
