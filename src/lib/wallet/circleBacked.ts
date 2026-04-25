import { supabase } from "@/integrations/supabase/client";
import type { WalletProvider, WalletSnapshot } from "./types";
import { authenticatedInvoke } from "@/lib/edge/authenticatedInvoke";

let provisionedUsers = new Set<string>();

type GatewayBalanceResponse = {
  ok: boolean;
  spendableBalanceUsdc?: number;
  source?: string;
  stale?: boolean;
};

async function getCircleSnapshot(userId: string): Promise<WalletSnapshot | null> {
  const { data: userData, error: userErr } = await supabase.auth.getUser();
  if (userErr || !userData.user) {
    return null;
  }

  const { data: walletRow } = await supabase
    .from("wallets")
    .select("max_daily_spend, max_per_task, kill_switch")
    .eq("user_id", userId)
    .maybeSingle();

  if (!provisionedUsers.has(userId)) {
    provisionedUsers.add(userId);
    void authenticatedInvoke("wallet-provision", {}).catch(() => {
      provisionedUsers.delete(userId);
    });
  }

  const data = await authenticatedInvoke<GatewayBalanceResponse>("gateway-balance", {});
  if (!data?.ok) {
    return null;
  }

  return {
    balanceUsdc: Number(data.spendableBalanceUsdc ?? 0),
    maxDailySpend: Number(walletRow?.max_daily_spend ?? 5),
    maxPerTask: Number(walletRow?.max_per_task ?? 0.5),
    killSwitch: Boolean(walletRow?.kill_switch ?? false),
    provider: `circle:${data.source ?? "gateway"}`,
  };
}

export const CircleBackedWalletProvider: WalletProvider = {
  name: "circle_backed",

  async getSnapshot(userId: string) {
    return getCircleSnapshot(userId);
  },

  async debit(userId, amount, _memo) {
    const snap = await getCircleSnapshot(userId);
    if (!snap) return { ok: false, reason: "no wallet" };
    if (snap.killSwitch) return { ok: false, reason: "kill switch on" };
    if (amount > snap.maxPerTask) return { ok: false, reason: "exceeds per-task cap" };
    if (snap.balanceUsdc < amount) return { ok: false, reason: "insufficient balance" };
    return { ok: true, newBalance: snap.balanceUsdc - amount };
  },

  async credit(userId, _amount, _memo) {
    const snap = await getCircleSnapshot(userId);
    return { ok: true, newBalance: snap?.balanceUsdc ?? 0 };
  },
};
