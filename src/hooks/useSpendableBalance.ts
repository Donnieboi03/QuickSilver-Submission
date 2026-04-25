import { useEffect, useRef, useState } from "react";
import { useAuth } from "@/contexts/AuthContext";
import { authenticatedInvoke } from "@/lib/edge/authenticatedInvoke";

export interface SpendableBalance {
  amount: number;
  source: string;
  stale: boolean;
  fetchedAt: string;
}

type GatewayBalanceResponse = {
  ok: boolean;
  spendableBalanceUsdc?: number;
  source?: string;
  stale?: boolean;
  fetchedAt?: string;
};

export function useSpendableBalance(intervalMs = 30_000) {
  const { user } = useAuth();
  const [data, setData] = useState<SpendableBalance | null>(null);
  const [loading, setLoading] = useState(false);
  const timer = useRef<number | null>(null);

  useEffect(() => {
    if (!user) {
      setData(null);
      return;
    }
    let cancelled = false;

    const tick = async () => {
      setLoading(true);
      try {
        const resp = await authenticatedInvoke<GatewayBalanceResponse>("gateway-balance", {});
        if (cancelled) return;
        if (resp?.ok) {
          setData({
            amount: Number(resp.spendableBalanceUsdc ?? 0),
            source: String(resp.source ?? "circle"),
            stale: Boolean(resp.stale),
            fetchedAt: String(resp.fetchedAt ?? new Date().toISOString()),
          });
        } else {
          setData(null);
        }
      } catch {
        if (!cancelled) setData(null);
      } finally {
        if (!cancelled) setLoading(false);
      }
    };

    void tick();
    timer.current = window.setInterval(tick, intervalMs);
    return () => {
      cancelled = true;
      if (timer.current) window.clearInterval(timer.current);
    };
  }, [user?.id, intervalMs]);

  return { data, loading };
}
