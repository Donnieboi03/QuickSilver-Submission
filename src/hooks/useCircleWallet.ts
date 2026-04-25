import { useCallback, useEffect, useState } from "react";
import { useAuth } from "@/contexts/AuthContext";
import { supabase } from "@/integrations/supabase/client";
import { authenticatedInvoke } from "@/lib/edge/authenticatedInvoke";

export interface CircleWallet {
  address: string | null;
  chain: string;
  status: "pending" | "active" | "failed";
  walletId: string | null;
}

export function useCircleWallet() {
  const { user } = useAuth();
  const [wallet, setWallet] = useState<CircleWallet | null>(null);
  const [loading, setLoading] = useState(false);

  const refresh = useCallback(async () => {
    if (!user) { setWallet(null); return; }
    setLoading(true);
    const { data } = await supabase
      .from("circle_wallets")
      .select("address,chain,status,circle_wallet_id")
      .eq("user_id", user.id)
      .maybeSingle();
    if (data) {
      setWallet({
        address: data.address,
        chain: data.chain,
        status: (data.status as CircleWallet["status"]) ?? "pending",
        walletId: data.circle_wallet_id,
      });
    } else {
      setWallet(null);
    }
    setLoading(false);
  }, [user?.id]);

  useEffect(() => { refresh(); }, [refresh]);

  useEffect(() => {
    if (!user) return;
    const ch = supabase
      .channel(`circle-wallet-${user.id}-${Math.random().toString(36).slice(2)}`)
      .on(
        "postgres_changes",
        { event: "*", schema: "public", table: "circle_wallets", filter: `user_id=eq.${user.id}` },
        () => { refresh(); },
      )
      .subscribe();
    return () => { supabase.removeChannel(ch); };
  }, [user?.id, refresh]);

  const provision = useCallback(async () => {
    const { data: userData, error: userErr } = await supabase.auth.getUser();
    if (userErr || !userData.user) {
      return { ok: false, reason: "unauthorized" };
    }

    try {
      const data = await authenticatedInvoke<{ ok: boolean; reason?: string }>("wallet-provision", {});
      if (!data?.ok) {
        return { ok: false, reason: data?.reason ?? "provision_failed" };
      }
      await refresh();
      return { ok: true };
    } catch (error) {
      return { ok: false, reason: error instanceof Error ? error.message : "provision_failed" };
    }
  }, [refresh]);

  return { wallet, loading, refresh, provision };
}
