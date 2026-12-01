import { defineChain } from "viem";
import { createConfig, http } from "wagmi";
import { injected } from "wagmi/connectors/injected";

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

export const wagmiConfig = createConfig({
  chains: [qdayAevum],
  connectors: [injected()],
  transports: {
    [qdayAevum.id]: http("https://rpc-test.qday.info"),
  },
  ssr: true,
});
