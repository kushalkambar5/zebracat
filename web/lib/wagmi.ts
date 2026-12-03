import {
  createPublicClient,
  defineChain,
  erc20Abi,
  http,
  zeroAddress,
  type Address,
} from "viem";
import { createConfig, http as wagmiHttp } from "wagmi";
import { injected } from "wagmi/connectors/injected";
import { walletConnect } from "wagmi/connectors/walletConnect";

export const qdayAevum = defineChain({
  id: 44005,
  name: "QDay Aevum Testnet",
  nativeCurrency: {
    name: "Test QDAY",
    symbol: "tQDAY",
    decimals: 18,
  },
  rpcUrls: {
    default: {
      http: ["https://rpc-test.qday.info"],
      webSocket: ["wss://rpc-test.qday.info"],
    },
  },
  blockExplorers: {
    default: {
      name: "Aevum Explorer",
      url: "https://explorer-test.qday.info",
    },
  },
  testnet: true,
});

export const TUSD8_ADDRESS =
  "0x456569838f1d43009A91ebA4263147Afd7233483" as const;

export const TUSD8_ASSET_ID = BigInt(TUSD8_ADDRESS);
export const QDAY_AEVUM_MAX_LOG_RANGE = 1000n;

export const SHIELDED_POOL_ADDRESS = ((process.env.NEXT_PUBLIC_SHIELDED_POOL_ADDRESS ||
  zeroAddress) as Address);

export const SHIELDED_POOL_DEPLOY_BLOCK = BigInt(
  process.env.NEXT_PUBLIC_SHIELDED_POOL_DEPLOY_BLOCK || "0"
);

export function isPoolConfigured(): boolean {
  return SHIELDED_POOL_ADDRESS.toLowerCase() !== zeroAddress.toLowerCase();
}

export const ERC20_ABI = erc20Abi;

export const SHIELDED_POOL_ABI = [
  {
    type: "function",
    name: "assetId",
    stateMutability: "view",
    inputs: [],
    outputs: [{ name: "", type: "uint256" }],
  },
  {
    type: "function",
    name: "tUSD8",
    stateMutability: "view",
    inputs: [],
    outputs: [{ name: "", type: "address" }],
  },
  {
    type: "function",
    name: "nextIndex",
    stateMutability: "view",
    inputs: [],
    outputs: [{ name: "", type: "uint32" }],
  },
  {
    type: "function",
    name: "getLastRoot",
    stateMutability: "view",
    inputs: [],
    outputs: [{ name: "", type: "uint256" }],
  },
  {
    type: "function",
    name: "isKnownRoot",
    stateMutability: "view",
    inputs: [{ name: "_root", type: "uint256" }],
    outputs: [{ name: "", type: "bool" }],
  },
  {
    type: "function",
    name: "nullifierSpent",
    stateMutability: "view",
    inputs: [{ name: "", type: "bytes32" }],
    outputs: [{ name: "", type: "bool" }],
  },
  {
    type: "function",
    name: "paused",
    stateMutability: "view",
    inputs: [],
    outputs: [{ name: "", type: "bool" }],
  },
  {
    type: "function",
    name: "transact",
    stateMutability: "nonpayable",
    inputs: [
      {
        name: "proof",
        type: "tuple",
        components: [
          { name: "pA", type: "uint256[2]" },
          { name: "pB", type: "uint256[2][2]" },
          { name: "pC", type: "uint256[2]" },
          { name: "root", type: "uint256" },
          { name: "publicInflow", type: "uint256" },
          { name: "publicOutflow", type: "uint256" },
          { name: "extDataHash", type: "uint256" },
          { name: "inputNullifiers", type: "bytes32[2]" },
          { name: "outputCommitments", type: "bytes32[2]" },
        ],
      },
      {
        name: "extData",
        type: "tuple",
        components: [
          { name: "recipient", type: "address" },
          { name: "publicInflow", type: "uint256" },
          { name: "publicOutflow", type: "uint256" },
          { name: "submitter", type: "address" },
          { name: "deadline", type: "uint256" },
          { name: "encryptedNotesHash", type: "bytes32" },
        ],
      },
      {
        name: "encryptedNotes",
        type: "bytes[2]",
      },
    ],
    outputs: [],
  },
  {
    type: "event",
    name: "NewCommitment",
    anonymous: false,
    inputs: [
      { indexed: true, name: "commitment", type: "bytes32" },
      { indexed: true, name: "leafIndex", type: "uint32" },
      { indexed: false, name: "encryptedNote", type: "bytes" },
    ],
  },
  {
    type: "event",
    name: "NewNullifier",
    anonymous: false,
    inputs: [{ indexed: true, name: "nullifier", type: "bytes32" }],
  },
  {
    type: "event",
    name: "Transact",
    anonymous: false,
    inputs: [
      { indexed: true, name: "submitter", type: "address" },
      { indexed: false, name: "publicInflow", type: "uint256" },
      { indexed: false, name: "publicOutflow", type: "uint256" },
      { indexed: false, name: "firstLeafIndex", type: "uint32" },
    ],
  },
] as const;

export function createAevumPublicClient(rpcUrl = "https://rpc-test.qday.info") {
  return createPublicClient({
    chain: qdayAevum,
    transport: http(rpcUrl),
    cacheTime: 0,
  });
}

export const WALLETCONNECT_PROJECT_ID = (
  process.env.NEXT_PUBLIC_WALLETCONNECT_PROJECT_ID || ""
).trim();

export const isWalletConnectConfigured = WALLETCONNECT_PROJECT_ID.length > 0;

export const QDAY_AEVUM_ADD_CHAIN_PARAM = {
  chainName: qdayAevum.name,
  nativeCurrency: qdayAevum.nativeCurrency,
  rpcUrls: [...qdayAevum.rpcUrls.default.http],
  blockExplorerUrls: [qdayAevum.blockExplorers.default.url],
};

export async function addQdayAevumNetwork(connector?: {
  getProvider?: () => Promise<unknown>;
}) {
  type Eip1193Provider = {
    request: (args: { method: string; params?: unknown[] }) => Promise<unknown>;
  };

  let provider: Eip1193Provider | undefined;

  if (connector?.getProvider) {
    const resolved = await connector.getProvider();
    if (
      resolved &&
      typeof resolved === "object" &&
      "request" in resolved &&
      typeof (resolved as Eip1193Provider).request === "function"
    ) {
      provider = resolved as Eip1193Provider;
    }
  }

  if (!provider && typeof window !== "undefined") {
    provider = (window as Window & { ethereum?: Eip1193Provider }).ethereum;
  }

  if (!provider) {
    throw new Error("No wallet provider available to add QDay Aevum Testnet.");
  }

  await provider.request({
    method: "wallet_addEthereumChain",
    params: [
      {
        chainId: `0x${qdayAevum.id.toString(16)}`,
        chainName: qdayAevum.name,
        nativeCurrency: qdayAevum.nativeCurrency,
        rpcUrls: qdayAevum.rpcUrls.default.http,
        blockExplorerUrls: [qdayAevum.blockExplorers.default.url],
      },
    ],
  });
}

const wagmiConnectors = [
  injected(),
  ...(isWalletConnectConfigured
    ? [
        walletConnect({
          projectId: WALLETCONNECT_PROJECT_ID,
          showQrModal: true,
          metadata: {
            name: "Zebracat",
            description: "Private shielded tUSD8 payments on QDay Aevum",
            url:
              typeof window !== "undefined"
                ? window.location.origin
                : "https://zebracat.app",
            icons: [],
          },
        }),
      ]
    : []),
];

export const wagmiConfig = createConfig({
  chains: [qdayAevum],
  connectors: wagmiConnectors,
  transports: {
    [qdayAevum.id]: wagmiHttp("https://rpc-test.qday.info"),
  },
  ssr: true,
});
