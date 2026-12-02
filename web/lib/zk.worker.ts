/// <reference lib="webworker" />

export interface ZkWorkerRequest {
  id: number;
  circuitInput: Record<string, unknown>;
  wasmUrl: string;
  zkeyUrl: string;
}

export interface ZkWorkerResponse {
  id: number;
  ok: boolean;
  proof?: {
    pi_a: [string, string, string];
    pi_b: [[string, string], [string, string], [string, string]];
    pi_c: [string, string, string];
    protocol: string;
    curve: string;
  };
  publicSignals?: string[];
  error?: string;
}

self.onmessage = async (event: MessageEvent<ZkWorkerRequest>) => {
  const { id, circuitInput, wasmUrl, zkeyUrl } = event.data;
  try {
    const snarkjs = await import("snarkjs");
    const { proof, publicSignals } = await snarkjs.groth16.fullProve(
      circuitInput,
      wasmUrl,
      zkeyUrl
    );
    const response: ZkWorkerResponse = {
      id,
      ok: true,
      proof,
      publicSignals,
    };
    self.postMessage(response);
  } catch (err) {
    const response: ZkWorkerResponse = {
      id,
      ok: false,
      error: err instanceof Error ? err.message : String(err),
    };
    self.postMessage(response);
  }
};
