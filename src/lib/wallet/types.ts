// Wallet provider adapter interface.
// v1: SimulatedWalletProvider (DB-backed simulated balance).
// Later: DynamicWalletProvider, CircleWalletProvider — drop in via env keys.

export interface WalletSnapshot {
  balanceUsdc: number;
  maxDailySpend: number;
  maxPerTask: number;
  killSwitch: boolean;
  provider: string;
}

export type WalletDebitOptions = {
  /** Skip `maxPerTask` check (e.g. seller audit flat fee larger than per-task cap). */
  bypassPerTaskCap?: boolean;
};

export interface WalletProvider {
  readonly name: string;
  getSnapshot(userId: string): Promise<WalletSnapshot | null>;
  debit(
    userId: string,
    amount: number,
    memo: string,
    opts?: WalletDebitOptions,
  ): Promise<{ ok: boolean; reason?: string; newBalance?: number }>;
  /** Refund/credit — used when an x402 step never delivered and we owe the buyer back. */
  credit(userId: string, amount: number, memo: string): Promise<{ ok: boolean; reason?: string; newBalance?: number }>;
}
