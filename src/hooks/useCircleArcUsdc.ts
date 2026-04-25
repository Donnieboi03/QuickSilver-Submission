import { useMemo } from "react";
import { useCircleWallet } from "./useCircleWallet";
import { useSpendableBalance } from "./useSpendableBalance";

/**
 * Single source of truth for visible Circle USDC balance in the UI.
 * Uses the authenticated `gateway-balance` function rather than a separate
 * chain RPC read so preflight + displayed balance always match.
 */
export function useCircleArcUsdc(intervalMs = 15_000) {
  const { wallet } = useCircleWallet();
  const { data, loading } = useSpendableBalance(intervalMs);

  const error = useMemo(() => {
    if (wallet?.address && !loading && !data) return "Could not read Circle balance";
    return null;
  }, [wallet?.address, loading, data]);

  return {
    balance: data?.amount ?? null,
    loading,
    error,
    address: wallet?.address ?? null,
  };
}
