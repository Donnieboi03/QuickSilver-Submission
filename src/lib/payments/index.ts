// Settlement adapter. v1: simulated.
// TODO: X402Settlement (Circle x402), ArcL1Settlement.
import { supabase } from "@/integrations/supabase/client";

export interface Settlement {
  readonly name: string;
  settle(opts: {
    from: string;
    to: string;
    amount: number;
    memo: string;
    runStepId: string;
    idempotencyKey: string;
  }): Promise<{ ok: boolean; receiptId?: string; txHash?: string; reason?: string; raw?: unknown }>;
}

export const SimulatedSettlement: Settlement = {
  name: "simulated",
  async settle({ amount }) {
    // No real settlement — wallet debit happens in walletProvider.
    return { ok: true, receiptId: `sim_${Date.now()}_${amount}` };
  },
};

export const CircleSettlementAdapter: Settlement = {
  name: "circle",
  async settle({ from, to, amount, memo, runStepId, idempotencyKey }) {
    const payload = { from, to, amount, memo, runStepId, idempotencyKey };
    const invokerBase = (import.meta.env.VITE_X402_INVOKER_URL as string | undefined)?.trim();
    if (invokerBase) {
      const { data: { session } } = await supabase.auth.getSession();
      const token = session?.access_token;
      if (token) {
        try {
          const r = await fetch(`${invokerBase.replace(/\/$/, "")}/settle`, {
            method: "POST",
            headers: {
              "Content-Type": "application/json",
              Authorization: `Bearer ${token}`,
            },
            body: JSON.stringify(payload),
          });
          const body = await r.json().catch(() => null);
          if (r.ok && body?.ok) {
            return {
              ok: true,
              receiptId: body.receiptId,
              txHash: body.txHash,
              raw: body,
            };
          }
          return { ok: false, reason: body?.reason ?? `settle_http_${r.status}`, raw: body };
        } catch (e) {
          return { ok: false, reason: (e as Error).message };
        }
      }
    }

    const { data, error } = await supabase.functions.invoke("circle-settle", { body: payload });
    if (error || !data?.ok) return { ok: false, reason: error?.message ?? data?.reason ?? "settlement_failed", raw: data };
    return {
      ok: true,
      receiptId: data.receiptId,
      txHash: data.txHash,
      raw: data,
    };
  },
};

export const settlement: Settlement = CircleSettlementAdapter;
