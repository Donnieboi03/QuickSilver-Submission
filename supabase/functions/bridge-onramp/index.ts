import { createClient } from "https://esm.sh/@supabase/supabase-js@2.95.0";
import { corsHeaders } from "https://esm.sh/@supabase/supabase-js@2.95.0/cors";

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: corsHeaders });
  if (req.method !== "POST") return json({ ok: false, reason: "method_not_allowed" }, 405);

  const authHeader = req.headers.get("Authorization");
  if (!authHeader?.startsWith("Bearer ")) return json({ ok: false, reason: "unauthorized" }, 401);
  const body = await req.json().catch(() => null);
  const amount = Number(body?.amount ?? 0);
  const sourceChain = String(body?.sourceChain ?? "base");
  if (!Number.isFinite(amount) || amount <= 0) return json({ ok: false, reason: "invalid_amount" }, 400);

  const SUPABASE_URL = Deno.env.get("SUPABASE_URL");
  const SERVICE = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY");
  if (!SUPABASE_URL || !SERVICE) {
    return json({
      ok: false,
      reason: "missing_server_env",
      required: ["SUPABASE_URL", "SUPABASE_SERVICE_ROLE_KEY"],
    }, 500);
  }
  if (!Deno.env.get("CIRCLE_API_KEY") || !Deno.env.get("CIRCLE_ENTITY_SECRET")) {
    return json({
      ok: false,
      reason: "missing_bridge_env",
      required: ["CIRCLE_API_KEY", "CIRCLE_ENTITY_SECRET"],
    }, 500);
  }
  const admin = createClient(SUPABASE_URL, SERVICE);
  const envGate = Deno.env.get("BRIDGE_ENABLED");
  if (envGate && envGate.toLowerCase() !== "true") {
    return json({ ok: false, reason: "bridge_disabled_env" }, 403);
  }
  const { data: flag } = await admin
    .from("system_feature_flags")
    .select("enabled")
    .eq("key", "bridge_enabled")
    .maybeSingle();
  if (!flag?.enabled) return json({ ok: false, reason: "bridge_disabled" }, 403);

  const quote = {
    sourceChain,
    targetChain: "arc",
    amountUsdc: amount,
    estimatedFeeUsdc: Number((Math.max(0.01, amount * 0.0025)).toFixed(6)),
    estimatedReceiveUsdc: Number((amount - Math.max(0.01, amount * 0.0025)).toFixed(6)),
    routeId: `route_${crypto.randomUUID().slice(0, 12)}`,
    expiresAt: new Date(Date.now() + 60_000).toISOString(),
  };
  return json({ ok: true, quote });
});

function json(payload: unknown, status = 200) {
  return new Response(JSON.stringify(payload), {
    headers: { ...corsHeaders, "Content-Type": "application/json" },
    status,
  });
}
