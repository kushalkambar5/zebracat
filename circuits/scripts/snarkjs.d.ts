declare module "circomlibjs" {
  export function buildPoseidon(): Promise<{
    (inputs: bigint[]): unknown;
    F: { toObject(val: unknown): bigint };
  }>;
}

declare module "snarkjs" {
  export interface Logger {
    info?: (msg: string) => void;
    warn?: (msg: string) => void;
    error?: (msg: string) => void;
    debug?: (msg: string) => void;
  }

  export interface R1csInfo {
    nVars: number;
    nConstraints: number;
    nPrvInputs: number;
    nPubInputs: number;
    nLabels: number;
    nOutputs: number;
  }

  export interface Groth16Proof {
    pi_a: [string, string, string];
    pi_b: [[string, string], [string, string], [string, string]];
    pi_c: [string, string, string];
    protocol: string;
    curve: string;
  }

  export interface VerificationKey {
    protocol: string;
    curve: string;
    nPublic: number;
    vk_alpha_1: [string, string, string];
    vk_beta_2: [[string, string], [string, string], [string, string]];
    vk_gamma_2: [[string, string], [string, string], [string, string]];
    vk_delta_2: [[string, string], [string, string], [string, string]];
    vk_alphabeta_12: unknown;
    IC: Array<[string, string, string]>;
  }

  export const curves: {
    getCurveFromName(name: string): Promise<{ terminate(): Promise<void> }>;
  };

  export const r1cs: {
    info(r1csName: string, logger?: Logger): Promise<R1csInfo>;
  };

  export const powersOfTau: {
    newAccumulator(
      curve: unknown,
      power: number,
      fileName: string,
      logger?: Logger
    ): Promise<void>;
    contribute(
      oldPtauFilename: string,
      newPtauFilename: string,
      name: string,
      entropy: string,
      logger?: Logger
    ): Promise<void>;
    preparePhase2(
      oldPtauFilename: string,
      newPtauFilename: string,
      logger?: Logger
    ): Promise<void>;
  };

  export const zKey: {
    newZKey(
      r1csName: string,
      ptauName: string,
      zkeyName: string,
      logger?: Logger
    ): Promise<void>;
    beacon(
      zkeyNameOld: string,
      zkeyNameNew: string,
      name: string,
      beaconHashStr: string,
      numIterationsExp: number,
      logger?: Logger
    ): Promise<void>;
    verifyFromR1cs(
      r1csFileName: string,
      pTauFileName: string,
      zkeyFileName: string,
      logger?: Logger
    ): Promise<boolean>;
    exportVerificationKey(
      zkeyName: string,
      logger?: Logger
    ): Promise<VerificationKey>;
    exportSolidityVerifier(
      zkeyName: string,
      templates: { groth16: string; plonk?: string; fflonk?: string },
      logger?: Logger
    ): Promise<string>;
  };

  export const groth16: {
    fullProve(
      input: Record<string, unknown>,
      wasmFile: string | Uint8Array,
      zkeyFileName: string | Uint8Array,
      logger?: Logger
    ): Promise<{ proof: Groth16Proof; publicSignals: string[] }>;
    verify(
      vKey: VerificationKey,
      publicSignals: string[],
      proof: Groth16Proof,
      logger?: Logger
    ): Promise<boolean>;
    exportSolidityCallData(
      proof: Groth16Proof,
      publicSignals: string[]
    ): Promise<string>;
  };
}
