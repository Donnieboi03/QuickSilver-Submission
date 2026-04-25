import { createClient } from "https://esm.sh/@supabase/supabase-js@2.95.0";
import { corsHeaders } from "https://esm.sh/@supabase/supabase-js@2.95.0/cors";

type SettleBody = {
  from: string;
  to: string;
  amount: number;
  memo?: string;
  runStepId: string;
  idempotencyKey: string;
};

function fakeTxHash(seed: string): string {
  const bytes = new TextEncoder().encode(seed);
  let h = 2166136261;
  for (const b of bytes) {
    h ^= b;
    h = Math.imul(h, 16777619);
  }
  return `0x${(h >>> 0).toString(16).padStart(8, "0")}${crypto.randomUUID().replaceAll("-", "")}`;
}

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: corsHeaders });
  if (req.method !== "POST") return json({ ok: false, reason: "method_not_allowed" }, 405);

  const authHeader = req.headers.get("Authorization");
  if (!authHeader?.startsWith("Bearer ")) return json({ ok: false, reason: "unauthorized" }, 401);

  const SUPABASE_URL = Deno.env.get("SUPABASE_URL");
  const SERVICE = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY");
  const ANON = Deno.env.get("SUPABASE_ANON_KEY") ?? Deno.env.get("SUPABASE_PUBLISHABLE_KEY");
  if (!SUPABASE_URL || !SERVICE || !ANON) {
    return json({
      ok: false,
      reason: "missing_server_env",
      required: ["SUPABASE_URL", "SUPABASE_SERVICE_ROLE_KEY", "SUPABASE_ANON_KEY|SUPABASE_PUBLISHABLE_KEY"],
    }, 500);
  }

  const userClient = createClient(SUPABASE_URL, ANON, {
    global: { headers: { Authorization: authHeader } },
  });
  const { data: userData, error: userErr } = await userClient.auth.getUser();
  if (userErr || !userData.user) return json({ ok: false, reason: "unauthorized" }, 401);

  const body = (await req.json().catch(() => null)) as SettleBody | null;
  if (!body?.runStepId || !body?.idempotencyKey || !Number.isFinite(body.amount)) {
    return json({ ok: false, reason: "invalid_body" }, 400);
  }

  const admin = createClient(SUPABASE_URL, SERVICE);
  const { data: prior } = await admin
    .from("payment_settlements")
    .select("id,tx_hash,status")
    .eq("run_step_id", body.runStepId)
    .eq("idempotency_key", body.idempotencyKey)
    .maybeSingle();
  if (prior) {
    return json({
      ok: true,
      receiptId: prior.id,
      txHash: prior.tx_hash,
      status: prior.status,
      idempotent: true,
    });
  }

  const txHash = fakeTxHash(`${body.idempotencyKey}:${body.amount}`);
  const receipt = {
    from: body.from,
    to: body.to,
    amount: body.amount,
    memo: body.memo ?? "",
    network: "arc",
    mode: Deno.env.get("CIRCLE_API_KEY") ? "circle" : "simulated_eip3009",
    signedAt: new Date().toISOString(),
  };

  const { data: inserted, error: insErr } = await admin
    .from("payment_settlements")
    .insert({
      run_step_id: body.runStepId,
      user_id: userData.user.id,
      amount_usdc: body.amount,
      status: "settled",
      tx_hash: txHash,
      provider: "circle",
      provider_ref: receipt.mode,
      idempotency_key: body.idempotencyKey,
      receipt,
    })
    .select("id")
    .single();
  if (insErr) return json({ ok: false, reason: "insert_failed", detail: insErr.message }, 500);

  await admin
    .from("run_steps")
    .update({
      payment_status: "settled",
      payment_tx_hash: txHash,
      payment_receipt: receipt,
    })
    .eq("id", body.runStepId);

  return json({
    ok: true,
    receiptId: inserted.id,
    txHash,
    status: "settled",
  });
});

function json(payload: unknown, status = 200) {
  return new Response(JSON.stringify(payload), {
    headers: { ...corsHeaders, "Content-Type": "application/json" },
    status,
  });
}
