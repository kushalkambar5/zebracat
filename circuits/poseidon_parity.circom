pragma circom 2.1.6;

include "circomlib/circuits/poseidon.circom";

template PoseidonParity() {
    signal input in1[1];
    signal input in2[2];
    signal input in3[3];
    signal input in4[4];

    signal output out1;
    signal output out2;
    signal output out3;
    signal output out4;

    component p1 = Poseidon(1);
    p1.inputs[0] <== in1[0];
    out1 <== p1.out;

    component p2 = Poseidon(2);
    p2.inputs[0] <== in2[0];
    p2.inputs[1] <== in2[1];
    out2 <== p2.out;

    component p3 = Poseidon(3);
    p3.inputs[0] <== in3[0];
    p3.inputs[1] <== in3[1];
    p3.inputs[2] <== in3[2];
    out3 <== p3.out;

    component p4 = Poseidon(4);
    p4.inputs[0] <== in4[0];
    p4.inputs[1] <== in4[1];
    p4.inputs[2] <== in4[2];
    p4.inputs[3] <== in4[3];
    out4 <== p4.out;
}

component main = PoseidonParity();
