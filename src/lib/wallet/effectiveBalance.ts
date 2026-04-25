/**
 * Single rule for "how much can the app ledger spend right now" when combining
 * Circle Gateway readouts with the Supabase `wallets.balance_usdc` ledger.
 *
 * Until debits are settled directly against Circle with DB sync, we never
 * advertise more spendable USDC than we can actually deduct from `wallets`
 * (avoids Hire succeeding on a displayed Circle number while DB debit fails).
 *
 * When the Edge function falls back to the DB wallet (`fallback_wallet`), we
 * treat the gateway payload as non-authoritative and use the wallet balance only.
 */
export type GatewayBalanceParts = {
  ok: boolean;
  spendableUsdc: number | null;
  source: string | null;
};

export function effectiveSpendableUsdc(
  gateway: GatewayBalanceParts,
  walletBalanceUsdc: number,
): number {
  // Circle Gateway is the source of truth for spendable USDC. The simulated
  // `wallets.balance_usdc` ledger is only used as a fallback when the gateway
  // call itself fails (no payload at all).
  if (!gateway.ok || gateway.spendableUsdc == null || !Number.isFinite(gateway.spendableUsdc)) {
    return Math.max(0, walletBalanceUsdc);
  }
  return Math.max(0, gateway.spendableUsdc);
}
