// Wallet provider entry point.
// Switch implementations via VITE_WALLET_PROVIDER later.
// TODO: DynamicWalletProvider, CircleWalletProvider
import { SimulatedWalletProvider } from "./simulated";
import { CircleBackedWalletProvider } from "./circleBacked";
import type { WalletProvider } from "./types";

const walletMode = (import.meta.env.VITE_WALLET_PROVIDER as string | undefined)?.trim() ?? "circle_backed";
const resolvedWalletMode = walletMode === "simulated" || walletMode === "circle_backed"
  ? walletMode
  : "circle_backed";
export const walletProvider: WalletProvider =
  resolvedWalletMode === "simulated" ? SimulatedWalletProvider : CircleBackedWalletProvider;
export type { WalletProvider, WalletSnapshot } from "./types";
