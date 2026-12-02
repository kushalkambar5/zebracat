// SPDX-License-Identifier: MIT
pragma solidity ^0.8.28;

import "poseidon-solidity/PoseidonT3.sol";

contract PoseidonT3Harness {
    uint256 public constant SNARK_SCALAR_FIELD =
        21888242871839275222246405745257275088548364400416034343698204186575808495617;

    uint256 public constant ZERO_VALUE = uint256(keccak256("zebracat")) % SNARK_SCALAR_FIELD;

    function hash2(uint256 left, uint256 right) external pure returns (uint256) {
        return PoseidonT3.hash([left, right]);
    }

    function computeEmptyTreeRoot()
        external
        pure
        returns (uint256[20] memory zeros, uint256 root)
    {
        zeros[0] = ZERO_VALUE;
        for (uint256 i = 1; i < 20; i++) {
            zeros[i] = PoseidonT3.hash([zeros[i - 1], zeros[i - 1]]);
        }
        root = PoseidonT3.hash([zeros[19], zeros[19]]);
    }
}
