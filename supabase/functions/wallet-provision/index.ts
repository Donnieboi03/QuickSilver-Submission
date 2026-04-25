import { createClient } from "https://esm.sh/@supabase/supabase-js@2.95.0";
import { corsHeaders } from "https://esm.sh/@supabase/supabase-js@2.95.0/cors";

// Shared-treasury mode: every user is mapped to the same QuickSilver service
// wallet (QS_TREASURY_ADDRESS). Per-user wallets will be wired later.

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

  const uid = userData.user.id;
  const admin = createClient(SUPABASE_URL, SERVICE);

  const circleApiKey = Deno.env.get("CIRCLE_API_KEY");
  const circleEntitySecret = Deno.env.get("CIRCLE_ENTITY_SECRET");
  const treasuryAddress = Deno.env.get("QS_TREASURY_ADDRESS");
  const liveMode = !!circleApiKey && !!circleEntitySecret;

  // Until per-user wallets are wired, top-ups go to the shared QS treasury
  // (whose private key the QuickSilver invoker controls via OWS_MNEMONIC).
  // Falling back to the pseudo-address would mean burning user funds, so we
  // refuse to provision when the treasury secret is missing.
  if (!treasuryAddress) {
    return json({
      ok: false,
      reason: "missing_treasury",
      detail: "QS_TREASURY_ADDRESS secret is not configured.",
    }, 500);
  }

  const walletAddress = treasuryAddress;
  const walletId = `cw_${uid.slice(0, 12)}`;
  const walletSetId = `ws_${uid.slice(0, 12)}`;
  const mode = liveMode ? "circle_live" : "shared_treasury";

  // Best-effort upsert into legacy table; ignore if it doesn't exist.
  try {
    await admin.from("user_wallet_providers").upsert({
      user_id: uid,
      provider: "circle",
      wallet_set_id: walletSetId,
      wallet_id: walletId,
      wallet_address: walletAddress,
      status: "provisioned",
      metadata: { mode, provisioned_at: new Date().toISOString() },
    });
  } catch (_e) {
    // table may not exist — non-fatal
  }

  // Source of truth read by the UI.
  const { error: cwErr } = await admin.from("circle_wallets").upsert({
    user_id: uid,
    circle_wallet_id: walletId,
    address: walletAddress,
    chain: "arc",
    status: "active",
    updated_at: new Date().toISOString(),
  });
  if (cwErr) return json({ ok: false, reason: cwErr.message }, 500);

  return json({
    ok: true,
    provider: "circle",
    walletSetId,
    walletId,
    walletAddress,
    mode,
  });
});

function json(payload: unknown, status = 200) {
  return new Response(JSON.stringify(payload), {
    headers: { ...corsHeaders, "Content-Type": "application/json" },
    status,
  });
}
