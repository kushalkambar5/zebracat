// SPDX-License-Identifier: MIT
pragma solidity ^0.8.28;

import "../ShieldedPool.sol";

contract MockVerifier is IGroth16Verifier {
    function verifyProof(
        uint256[2] calldata,
        uint256[2][2] calldata,
        uint256[2] calldata,
        uint256[9] calldata
    ) external pure override returns (bool) {
        return true;
    }
}
