// SPDX-License-Identifier: GPL-3.0
/*
    Copyright 2021 0KIMS association.

    This file is generated with [snarkJS](https://github.com/iden3/snarkjs).

    snarkJS is a free software: you can redistribute it and/or modify it
    under the terms of the GNU General Public License as published by
    the Free Software Foundation, either version 3 of the License, or
    (at your option) any later version.

    snarkJS is distributed in the hope that it will be useful, but WITHOUT
    ANY WARRANTY; without even the implied warranty of MERCHANTABILITY
    or FITNESS FOR A PARTICULAR PURPOSE. See the GNU General Public
    License for more details.

    You should have received a copy of the GNU General Public License
    along with snarkJS. If not, see <https://www.gnu.org/licenses/>.
*/

pragma solidity >=0.7.0 <0.9.0;

contract Groth16Verifier {
    // Scalar field size
    uint256 constant r    = 21888242871839275222246405745257275088548364400416034343698204186575808495617;
    // Base field size
    uint256 constant q   = 21888242871839275222246405745257275088696311157297823662689037894645226208583;

    // Verification Key data
    uint256 constant alphax  = 13313786765434449664537862463230304409862391134782991544292530244610998459886;
    uint256 constant alphay  = 19714030374734692113924666274749192000384296510217533431510872022453167895499;
    uint256 constant betax1  = 10989996626040605361139653877795811161586742067532537005700030015906319826669;
    uint256 constant betax2  = 13549716341071236951371990552503859340719244872174263418050682676685509082801;
    uint256 constant betay1  = 1797234018959943602649203095098303573197666374025448548213543300034681480744;
    uint256 constant betay2  = 18650281046166007820326303782436004887657443053700384374399677806799301575482;
    uint256 constant gammax1 = 11559732032986387107991004021392285783925812861821192530917403151452391805634;
    uint256 constant gammax2 = 10857046999023057135944570762232829481370756359578518086990519993285655852781;
    uint256 constant gammay1 = 4082367875863433681332203403145435568316851327593401208105741076214120093531;
    uint256 constant gammay2 = 8495653923123431417604973247489272438418190587263600148770280649306958101930;
    uint256 constant deltax1 = 3983870692859664152003740485887854090021030843778702996397145332860780562451;
    uint256 constant deltax2 = 13356730984110412365278552916939011976597114475704266355761916415798999552574;
    uint256 constant deltay1 = 16851961287877675163727275770191886445211080373797633314739212677765420176687;
    uint256 constant deltay2 = 10397050240148496517967257009138536796644057564504580844096511415175982721876;

    
    uint256 constant IC0x = 10918049937732909229544815255071525752237599837463384229440542491158109330054;
    uint256 constant IC0y = 14871456817696838218521851854821813803617599500500860362957001921325697592363;
    
    uint256 constant IC1x = 1943555601578465102114557546368998441698512324141404211421536917502999055096;
    uint256 constant IC1y = 5052924603910928953519365368716753146927726917742619095982409695726124320509;
    
    uint256 constant IC2x = 16409435724259230152345289971748120002027479381093832684188781257022718485770;
    uint256 constant IC2y = 20623437754695460485143647756968967391888129168751333806660749534038697408660;
    
    uint256 constant IC3x = 10602349876602605214958843723320263311435307791174546652327840577724087042884;
    uint256 constant IC3y = 348335613106096474106512413699528759343789252297206859313008180029930671447;
    
    uint256 constant IC4x = 10689970986479804862893011761092600366168502086671592724484143492034386844993;
    uint256 constant IC4y = 9845300847313451091171852057875743857823654564404365983661877975681333546585;
    
    uint256 constant IC5x = 13310034125196793688620377892980139798334513019714019658259883599644339233641;
    uint256 constant IC5y = 3976484802325715695526298841388312498465315296123790379818977593875391155807;
    
    uint256 constant IC6x = 9994211717406839229018577180791904761619168074284060280016310391624616024693;
    uint256 constant IC6y = 17499519754871064243599543254151812665271375801156411995853411324789732219584;
    
    uint256 constant IC7x = 21143844312652654213825067981302365435269933786737821810794124917311571492840;
    uint256 constant IC7y = 8598856628124374139047383935291652763173636131209752745917893864869667878058;
    
    uint256 constant IC8x = 12182622594628156810133629176046624324181230611934365874957876729426848391383;
    uint256 constant IC8y = 9283553704770293107989912116250616934012826257996951818623790304590712082427;
    
    uint256 constant IC9x = 7033884073722351122170416062635737508119811108386687491936149478339787594822;
    uint256 constant IC9y = 2559106936738127166581926036496920552598580230203757944748446711567268836003;
    
 
    // Memory data
    uint16 constant pVk = 0;
    uint16 constant pPairing = 128;

    uint16 constant pLastMem = 896;

    function verifyProof(uint[2] calldata _pA, uint[2][2] calldata _pB, uint[2] calldata _pC, uint[9] calldata _pubSignals) public view returns (bool) {
        assembly {
            function checkField(v) {
                if iszero(lt(v, r)) {
                    mstore(0, 0)
                    return(0, 0x20)
                }
            }
            
            // G1 function to multiply a G1 value(x,y) to value in an address
            function g1_mulAccC(pR, x, y, s) {
                let success
                let mIn := mload(0x40)
                mstore(mIn, x)
                mstore(add(mIn, 32), y)
                mstore(add(mIn, 64), s)

                success := staticcall(sub(gas(), 2000), 7, mIn, 96, mIn, 64)

                if iszero(success) {
                    mstore(0, 0)
                    return(0, 0x20)
                }

                mstore(add(mIn, 64), mload(pR))
                mstore(add(mIn, 96), mload(add(pR, 32)))

                success := staticcall(sub(gas(), 2000), 6, mIn, 128, pR, 64)

                if iszero(success) {
                    mstore(0, 0)
                    return(0, 0x20)
                }
            }

            function checkPairing(pA, pB, pC, pubSignals, pMem) -> isOk {
                let _pPairing := add(pMem, pPairing)
                let _pVk := add(pMem, pVk)

                mstore(_pVk, IC0x)
                mstore(add(_pVk, 32), IC0y)

                // Compute the linear combination vk_x
                
                g1_mulAccC(_pVk, IC1x, IC1y, calldataload(add(pubSignals, 0)))
                
                g1_mulAccC(_pVk, IC2x, IC2y, calldataload(add(pubSignals, 32)))
                
                g1_mulAccC(_pVk, IC3x, IC3y, calldataload(add(pubSignals, 64)))
                
                g1_mulAccC(_pVk, IC4x, IC4y, calldataload(add(pubSignals, 96)))
                
                g1_mulAccC(_pVk, IC5x, IC5y, calldataload(add(pubSignals, 128)))
                
                g1_mulAccC(_pVk, IC6x, IC6y, calldataload(add(pubSignals, 160)))
                
                g1_mulAccC(_pVk, IC7x, IC7y, calldataload(add(pubSignals, 192)))
                
                g1_mulAccC(_pVk, IC8x, IC8y, calldataload(add(pubSignals, 224)))
                
                g1_mulAccC(_pVk, IC9x, IC9y, calldataload(add(pubSignals, 256)))
                

                // -A
                mstore(_pPairing, calldataload(pA))
                mstore(add(_pPairing, 32), mod(sub(q, calldataload(add(pA, 32))), q))

                // B
                mstore(add(_pPairing, 64), calldataload(pB))
                mstore(add(_pPairing, 96), calldataload(add(pB, 32)))
                mstore(add(_pPairing, 128), calldataload(add(pB, 64)))
                mstore(add(_pPairing, 160), calldataload(add(pB, 96)))

                // alpha1
                mstore(add(_pPairing, 192), alphax)
                mstore(add(_pPairing, 224), alphay)

                // beta2
                mstore(add(_pPairing, 256), betax1)
                mstore(add(_pPairing, 288), betax2)
                mstore(add(_pPairing, 320), betay1)
                mstore(add(_pPairing, 352), betay2)

                // vk_x
                mstore(add(_pPairing, 384), mload(add(pMem, pVk)))
                mstore(add(_pPairing, 416), mload(add(pMem, add(pVk, 32))))


                // gamma2
                mstore(add(_pPairing, 448), gammax1)
                mstore(add(_pPairing, 480), gammax2)
                mstore(add(_pPairing, 512), gammay1)
                mstore(add(_pPairing, 544), gammay2)

                // C
                mstore(add(_pPairing, 576), calldataload(pC))
                mstore(add(_pPairing, 608), calldataload(add(pC, 32)))

                // delta2
                mstore(add(_pPairing, 640), deltax1)
                mstore(add(_pPairing, 672), deltax2)
                mstore(add(_pPairing, 704), deltay1)
                mstore(add(_pPairing, 736), deltay2)


                let success := staticcall(sub(gas(), 2000), 8, _pPairing, 768, _pPairing, 0x20)

                isOk := and(success, mload(_pPairing))
            }

            let pMem := mload(0x40)
            mstore(0x40, add(pMem, pLastMem))

            // Validate that all evaluations ∈ F
            
            checkField(calldataload(add(_pubSignals, 0)))
            
            checkField(calldataload(add(_pubSignals, 32)))
            
            checkField(calldataload(add(_pubSignals, 64)))
            
            checkField(calldataload(add(_pubSignals, 96)))
            
            checkField(calldataload(add(_pubSignals, 128)))
            
            checkField(calldataload(add(_pubSignals, 160)))
            
            checkField(calldataload(add(_pubSignals, 192)))
            
            checkField(calldataload(add(_pubSignals, 224)))
            
            checkField(calldataload(add(_pubSignals, 256)))
            

            // Validate all evaluations
            let isValid := checkPairing(_pA, _pB, _pC, _pubSignals, pMem)

            mstore(0, isValid)
             return(0, 0x20)
         }
     }
 }
