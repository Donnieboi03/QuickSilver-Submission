import { getDefaultConfig } from "@rainbow-me/rainbowkit";
import { base } from "wagmi/chains";
import { http } from "wagmi";

// Base mainnet USDC (native USDC, 6 decimals)
export const USDC_BASE = "0x833589fCD6eDb6E08f4c7C32D4f71b54bdA02913" as const;
export const USDC_DECIMALS = 6;

const projectId =
  (import.meta.env.VITE_WALLETCONNECT_PROJECT_ID as string | undefined)?.trim() ||
  // Falls back to a public dev id if missing — modal still opens but WC QR will warn.
  "00000000000000000000000000000000";

export const wagmiConfig = getDefaultConfig({
  appName: "QuickSilver",
  projectId,
  chains: [base],
  transports: {
    [base.id]: http(),
  },
  ssr: false,
});

export const SUPPORTED_CHAIN = base;
