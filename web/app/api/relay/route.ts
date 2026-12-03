import { NextRequest, NextResponse } from "next/server";
import {
  BaseError,
  createPublicClient,
  createWalletClient,
  formatEther,
  http,
  parseEther,
  type Hex,
} from "viem";
import { privateKeyToAccount } from "viem/accounts";
import { deserializeAndValidateRelayRequest } from "@/lib/relayer";
import {
  isPoolConfigured,
  qdayAevum,
  SHIELDED_POOL_ABI,
  SHIELDED_POOL_ADDRESS,
} from "@/lib/wagmi";

const DEFAULT_RPC_URL = "https://rpc-test.qday.info";
const LOW_BALANCE_THRESHOLD = parseEther("0.01");
const RATE_LIMIT_WINDOW_MS = 60_000;
const rateLimitBuckets = new Map<string, number[]>();

function getRelayerPrivateKey(): Hex | null {
  const raw = process.env.RELAYER_PRIVATE_KEY?.trim();
  if (!raw) return null;
  const normalized = raw.startsWith("0x") ? raw : `0x${raw}`;
  if (!/^0x[0-9a-fA-F]{64}$/.test(normalized)) {
    return null;
  }
  return normalized as Hex;
}

function getRelayerRpcUrl(): string {
  return process.env.RELAYER_RPC_URL?.trim() || DEFAULT_RPC_URL;
}

function getMaxRequestsPerMin(): number {
  const parsed = Number.parseInt(process.env.RELAYER_MAX_REQUESTS_PER_MIN || "10", 10);
  return Number.isFinite(parsed) && parsed > 0 ? parsed : 10;
}

function checkRateLimit(clientKey: string): boolean {
  const now = Date.now();
  const maxReqs = getMaxRequestsPerMin();
  const recent = (rateLimitBuckets.get(clientKey) ?? []).filter(
    (ts) => now - ts < RATE_LIMIT_WINDOW_MS
  );
  if (recent.length >= maxReqs) {
    rateLimitBuckets.set(clientKey, recent);
    return false;
  }
  recent.push(now);
  rateLimitBuckets.set(clientKey, recent);
  return true;
}

function getClientIp(req: NextRequest): string {
  const forwarded = req.headers.get("x-forwarded-for");
  if (forwarded) {
    return forwarded.split(",")[0]?.trim() || "unknown";
  }
  return req.headers.get("x-real-ip")?.trim() || "unknown";
}

function formatRpcError(err: unknown): string {
  if (err instanceof BaseError) {
    return err.shortMessage || err.message;
  }
  if (err instanceof Error) {
    return err.message;
  }
  return "Relayer transaction failed";
}

function isNonceError(err: unknown): boolean {
  const msg = formatRpcError(err).toLowerCase();
  return (
    msg.includes("nonce too low") ||
    msg.includes("replacement transaction underpriced") ||
    msg.includes("already known")
  );
}

export async function GET() {
  const privateKey = getRelayerPrivateKey();
  if (!privateKey) {
    return NextResponse.json({
      enabled: false,
      relayerAddress: null,
      reason: "RELAYER_PRIVATE_KEY is not configured on the server.",
    });
  }

  if (!isPoolConfigured()) {
    return NextResponse.json({
      enabled: false,
      relayerAddress: null,
      reason: "NEXT_PUBLIC_SHIELDED_POOL_ADDRESS is not configured.",
    });
  }

  const account = privateKeyToAccount(privateKey);
  const publicClient = createPublicClient({
    chain: qdayAevum,
    transport: http(getRelayerRpcUrl()),
    cacheTime: 0,
  });

  try {
    const balance = await publicClient.getBalance({ address: account.address });
    const balanceTqday = Number(formatEther(balance)).toFixed(4);
    const lowBalance = balance < LOW_BALANCE_THRESHOLD;

    return NextResponse.json({
      enabled: balance > 0n,
      relayerAddress: account.address,
      balanceTqday,
      lowBalance,
      ...(balance === 0n
        ? { reason: "Relayer wallet has 0 tQDAY for gas. Fund it or use Direct Wallet mode." }
        : {}),
    });
  } catch (err) {
    return NextResponse.json({
      enabled: true,
      relayerAddress: account.address,
      reason: `Balance check unavailable: ${formatRpcError(err)}`,
    });
  }
}

export async function POST(req: NextRequest) {
  const privateKey = getRelayerPrivateKey();
  if (!privateKey) {
    return NextResponse.json(
      { error: "Relayer is not enabled on this deployment." },
      { status: 503 }
    );
  }

  if (!isPoolConfigured()) {
    return NextResponse.json(
      { error: "ShieldedPool contract address is not configured." },
      { status: 503 }
    );
  }

  const clientIp = getClientIp(req);
  if (!checkRateLimit(clientIp)) {
    return NextResponse.json(
      { error: "Too many relay requests. Please wait a minute and try again." },
      { status: 429 }
    );
  }

  let body: unknown;
  try {
    body = await req.json();
  } catch {
    return NextResponse.json({ error: "Invalid JSON payload." }, { status: 400 });
  }

  const account = privateKeyToAccount(privateKey);
  let validated;
  try {
    validated = deserializeAndValidateRelayRequest(body, account.address);
  } catch (err) {
    return NextResponse.json({ error: formatRpcError(err) }, { status: 400 });
  }

  const rpcUrl = getRelayerRpcUrl();
  const publicClient = createPublicClient({
    chain: qdayAevum,
    transport: http(rpcUrl),
    cacheTime: 0,
  });
  const walletClient = createWalletClient({
    account,
    chain: qdayAevum,
    transport: http(rpcUrl),
  });

  // Always simulate before spending gas so invalid/double-spent proofs fail cleanly.
  let simulation;
  try {
    simulation = await publicClient.simulateContract({
      address: SHIELDED_POOL_ADDRESS,
      abi: SHIELDED_POOL_ABI,
      functionName: "transact",
      args: [validated.proof, validated.extData, validated.encryptedNotes],
      account,
    });
  } catch (err) {
    return NextResponse.json(
      { error: `Proof/contract validation failed: ${formatRpcError(err)}` },
      { status: 400 }
    );
  }

  // Broadcast immediately and return txHash so serverless execution stays fast.
  // Retry once on nonce collision in case of concurrent requests.
  for (let attempt = 0; attempt < 2; attempt++) {
    try {
      const nonce = await publicClient.getTransactionCount({
        address: account.address,
        blockTag: "pending",
      });
      const txHash = await walletClient.writeContract({
        ...simulation.request,
        nonce,
      });
      return NextResponse.json({
        txHash,
        relayerAddress: account.address,
      });
    } catch (err) {
      if (attempt === 0 && isNonceError(err)) {
        continue;
      }
      return NextResponse.json(
        { error: `Relayer broadcast failed: ${formatRpcError(err)}` },
        { status: 502 }
      );
    }
  }

  return NextResponse.json(
    { error: "Relayer failed to broadcast transaction after retry." },
    { status: 502 }
  );
}
