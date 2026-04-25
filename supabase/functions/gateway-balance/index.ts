// Spendable USDC for UI: reads the live on-chain USDC balance for the user's
// Circle wallet address on Arc Testnet via JSON-RPC `eth_call(balanceOf)`.
// This is the same data the wallet UI was reading client-side, but moved
// server-side so all consumers (Wallet hero, header, hire dialog, preflight,
// orchestrator debit) share one source of truth.
import { createClient } from "https://esm.sh/@supabase/supabase-js@2.95.0";
import { corsHeaders } from "https://esm.sh/@supabase/supabase-js@2.95.0/cors";

const ARC_TESTNET_RPC = "https://rpc.testnet.arc.network";
const USDC_ARC = "0x3600000000000000000000000000000000000000";
const USDC_DECIMALS = 6;
// keccak256("balanceOf(address)").slice(0,10)
const BALANCE_OF_SELECTOR = "0x70a08231";

function encodeBalanceOf(address: string): string {
  const clean = address.toLowerCase().replace(/^0x/, "").padStart(64, "0");
  return `${BALANCE_OF_SELECTOR}${clean}`;
}

async function readUsdcBalance(address: string): Promise<number | null> {
  try {
    const resp = await fetch(ARC_TESTNET_RPC, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        jsonrpc: "2.0",
        id: 1,
        method: "eth_call",
        params: [
          { to: USDC_ARC, data: encodeBalanceOf(address) },
          "latest",
        ],
      }),
    });
    if (!resp.ok) return null;
    const payload = await resp.json();
    const hex = (payload?.result as string | undefined) ?? null;
    if (!hex || !hex.startsWith("0x")) return null;
    const raw = BigInt(hex);
    // Convert from 6-decimal USDC to a human number.
    const divisor = BigInt(10) ** BigInt(USDC_DECIMALS);
    const whole = Number(raw / divisor);
    const frac = Number(raw % divisor) / Number(divisor);
    return whole + frac;
  } catch (_e) {
    return null;
  }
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
  const uid = userData.user.id;
  const admin = createClient(SUPABASE_URL, SERVICE);

  const envGate = Deno.env.get("GATEWAY_ENABLED");
  if (envGate && envGate.toLowerCase() !== "true") {
    return json({ ok: false, reason: "gateway_disabled_env" }, 403);
  }

  // Look up the user's Circle wallet address. Fall back to the QS treasury
  // (shared treasury mode) if no per-user row exists yet.
  const { data: cw } = await admin
    .from("circle_wallets")
    .select("address,circle_wallet_id,chain")
    .eq("user_id", uid)
    .maybeSingle();

  const walletAddress = cw?.address ?? Deno.env.get("QS_TREASURY_ADDRESS") ?? null;

  if (!walletAddress) {
    return json({
      ok: false,
      reason: "no_wallet_address",
      detail: "User has no provisioned wallet and no shared treasury is configured.",
    }, 404);
  }

  const liveBalance = await readUsdcBalance(walletAddress);

  if (liveBalance != null) {
    await admin.from("gateway_balance_cache").upsert({
      user_id: uid,
      spendable_balance_usdc: liveBalance,
      source: "arc_onchain",
      stale: false,
      fetched_at: new Date().toISOString(),
      raw_payload: { walletAddress, chain: cw?.chain ?? "arc" },
    });
    return json({
      ok: true,
      spendableBalanceUsdc: liveBalance,
      source: "arc_onchain",
      stale: false,
      walletAddress,
    });
  }

  // RPC failed — return last cached value if we have one.
  const { data: cached } = await admin
    .from("gateway_balance_cache")
    .select("spendable_balance_usdc,source,stale,fetched_at")
    .eq("user_id", uid)
    .maybeSingle();
  if (cached) {
    return json({
      ok: true,
      spendableBalanceUsdc: Number(cached.spendable_balance_usdc),
      source: cached.source,
      stale: true,
      walletAddress,
    });
  }

  return json({
    ok: false,
    reason: "rpc_unavailable",
    walletAddress,
  }, 502);
});

function json(payload: unknown, status = 200) {
  return new Response(JSON.stringify(payload), {
    headers: { ...corsHeaders, "Content-Type": "application/json" },
    status,
  });
}
