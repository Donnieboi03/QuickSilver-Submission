import { supabase } from "@/integrations/supabase/client";
import type { WalletDebitOptions, WalletProvider, WalletSnapshot } from "./types";

export const SimulatedWalletProvider: WalletProvider = {
  name: "simulated",

  async getSnapshot(userId: string): Promise<WalletSnapshot | null> {
    const { data, error } = await supabase
      .from("wallets")
      .select("balance_usdc, max_daily_spend, max_per_task, kill_switch, provider")
      .eq("user_id", userId)
      .maybeSingle();
    if (error || !data) return null;
    return {
      balanceUsdc: Number(data.balance_usdc),
      maxDailySpend: Number(data.max_daily_spend),
      maxPerTask: Number(data.max_per_task),
      killSwitch: data.kill_switch,
      provider: data.provider,
    };
  },

  async debit(userId, amount, _memo, opts?: WalletDebitOptions) {
    const snap = await this.getSnapshot(userId);
    if (!snap) return { ok: false, reason: "no wallet" };
    if (snap.killSwitch) return { ok: false, reason: "kill switch on" };
    if (!opts?.bypassPerTaskCap && amount > snap.maxPerTask) return { ok: false, reason: "exceeds per-task cap" };
    if (snap.balanceUsdc < amount) return { ok: false, reason: "insufficient balance" };
    const newBalance = snap.balanceUsdc - amount;
    const { error } = await supabase
      .from("wallets")
      .update({ balance_usdc: newBalance })
      .eq("user_id", userId);
    if (error) return { ok: false, reason: error.message };
    return { ok: true, newBalance };
  },

  async credit(userId, amount, _memo) {
    const snap = await this.getSnapshot(userId);
    if (!snap) return { ok: false, reason: "no wallet" };
    const newBalance = snap.balanceUsdc + amount;
    const { error } = await supabase
      .from("wallets")
      .update({ balance_usdc: newBalance })
      .eq("user_id", userId);
    if (error) return { ok: false, reason: error.message };
    return { ok: true, newBalance };
  },
};
