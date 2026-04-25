// x402-call: Invoke a seller's agent endpoint on behalf of a buyer.
// Returns a structured result. Wallet debit/refund is handled by the caller.
//
// Why this lives server-side:
// - agent.endpoint_url is intentionally hidden from buyers (see AGENT_PUBLIC_COLS).
//   Only QuickSilver's backend should know how to reach it; the buyer just gets
//   the response. This protects sellers from being bypassed.

import { createClient } from "https://esm.sh/@supabase/supabase-js@2.58.0";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers":
    "authorization, x-client-info, apikey, content-type",
};

interface CallBody {
  agentId: string;
  authToken: string;
  input: unknown;
  timeoutMs?: number;
}

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") {
    return new Response("ok", { headers: corsHeaders });
  }
  if (req.method !== "POST") {
    return new Response(JSON.stringify({ error: "Method not allowed" }), {
      status: 405,
      headers: { ...corsHeaders, "Content-Type": "application/json" },
    });
  }

  // Validate JWT — the buyer must be authenticated.
  const authHeader = req.headers.get("Authorization");
  if (!authHeader?.startsWith("Bearer ")) {
    return new Response(JSON.stringify({ error: "Unauthorized" }), {
      status: 401,
      headers: { ...corsHeaders, "Content-Type": "application/json" },
    });
  }

  const supabaseUrl = Deno.env.get("SUPABASE_URL")!;
  const serviceKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!;
  const userClient = createClient(supabaseUrl, Deno.env.get("SUPABASE_ANON_KEY")!, {
    global: { headers: { Authorization: authHeader } },
  });
  const { data: { user }, error: userErr } = await userClient.auth.getUser();
  if (userErr || !user) {
    return new Response(JSON.stringify({ error: "Unauthorized" }), {
      status: 401,
      headers: { ...corsHeaders, "Content-Type": "application/json" },
    });
  }

  let body: CallBody;
  try {
    body = await req.json() as CallBody;
  } catch {
    return new Response(JSON.stringify({ error: "Invalid JSON body" }), {
      status: 400,
      headers: { ...corsHeaders, "Content-Type": "application/json" },
    });
  }

  if (!body.agentId || !body.authToken) {
    return new Response(JSON.stringify({ error: "agentId and authToken required" }), {
      status: 400,
      headers: { ...corsHeaders, "Content-Type": "application/json" },
    });
  }

  // Service-role lookup: we need endpoint_url which the buyer cannot read.
  const admin = createClient(supabaseUrl, serviceKey);
  const { data: agent, error: agentErr } = await admin
    .from("agents")
    .select("id, name, endpoint_url, verification, invoke_template, is_demo_fixture, owner_id")
    .eq("id", body.agentId)
    .maybeSingle();

  if (agentErr || !agent) {
    return new Response(JSON.stringify({
      ok: false,
      reason: "Agent not found",
      code: "agent_not_found",
    }), {
      status: 200, // structured error, not an HTTP failure
      headers: { ...corsHeaders, "Content-Type": "application/json" },
    });
  }

  // Pre-flight demo guard: catalog seeds without a real working endpoint are
  // marked is_demo_fixture=true. Refuse to invoke them so users never see DNS
  // errors from placeholder hostnames like x402.<vendor>.io.
  if ((agent as { is_demo_fixture?: boolean }).is_demo_fixture === true) {
    return new Response(JSON.stringify({
      ok: false,
      reason: `${agent.name} is a demo listing — no live endpoint. Try a seller-owned agent or one of the verified public-API seeds.`,
      code: "demo_listing",
      agentName: agent.name,
    }), {
      status: 200,
      headers: { ...corsHeaders, "Content-Type": "application/json" },
    });
  }

  const tmplRaw = (agent as { invoke_template?: unknown }).invoke_template;
  const tmpl =
    tmplRaw && typeof tmplRaw === "object" && !Array.isArray(tmplRaw)
      ? tmplRaw as Record<string, unknown>
      : {};
  const httpMethod = tmpl.httpMethod === "GET" ? "GET" : "POST";
  const bodyShape = tmpl.bodyShape === "none" ? "none" : "quicksilver_input";
  // Public APIs (CoinGecko, Wikipedia, etc.) reject unexpected headers and
  // require no auth. Owner-less seeds with `public: true` skip QuickSilver
  // headers entirely so the upstream sees a vanilla request.
  const isPublic = tmpl.public === true && !agent.owner_id;
  // Optional URL template with simple {input.field} interpolation. Lets seeded
  // public endpoints accept buyer input as querystring (e.g. Wikipedia search).
  const urlTemplate = typeof tmpl.urlTemplate === "string" ? tmpl.urlTemplate : null;

  const endpoint = (agent.endpoint_url ?? "").trim();
  if (!endpoint) {
    return new Response(JSON.stringify({
      ok: false,
      reason: "No endpoint configured — agent is a demo listing",
      code: "no_endpoint",
      agentName: agent.name,
    }), {
      status: 200,
      headers: { ...corsHeaders, "Content-Type": "application/json" },
    });
  }

  // Resolve final URL by interpolating {input.x} tokens if a template is set.
  // Falls back to raw endpoint when no template / no input fields referenced.
  function interpolate(str: string, input: unknown): string {
    if (!input || typeof input !== "object") return str;
    return str.replace(/\{input\.([a-zA-Z0-9_]+)\}/g, (_, key) => {
      const v = (input as Record<string, unknown>)[key];
      return v == null ? "" : encodeURIComponent(String(v));
    });
  }
  const finalUrl = urlTemplate ? interpolate(urlTemplate, body.input) : endpoint;

  // Real HTTP call to the seller's endpoint.
  const timeoutMs = Math.min(Math.max(body.timeoutMs ?? 15_000, 1000), 60_000);
  const controller = new AbortController();
  const t = setTimeout(() => controller.abort(), timeoutMs);

  const baseHeaders: Record<string, string> = isPublic
    ? { "Accept": "application/json" }
    : {
        "X-Quicksilver-Auth": body.authToken,
        "X-Quicksilver-Buyer": user.id,
      };

  let response: Response;
  try {
    if (httpMethod === "GET") {
      response = await fetch(finalUrl, {
        method: "GET",
        headers: baseHeaders,
        signal: controller.signal,
      });
    } else if (bodyShape === "none") {
      response = await fetch(finalUrl, {
        method: "POST",
        headers: baseHeaders,
        signal: controller.signal,
      });
    } else {
      response = await fetch(finalUrl, {
        method: "POST",
        headers: { ...baseHeaders, "Content-Type": "application/json" },
        body: JSON.stringify({ input: body.input }),
        signal: controller.signal,
      });
    }
  } catch (err) {
    clearTimeout(t);
    const reason = (err as Error).name === "AbortError"
      ? `Endpoint timed out after ${timeoutMs}ms`
      : `Endpoint unreachable: ${(err as Error).message}`;
    return new Response(JSON.stringify({
      ok: false,
      reason,
      code: "endpoint_unreachable",
      agentName: agent.name,
    }), {
      status: 200,
      headers: { ...corsHeaders, "Content-Type": "application/json" },
    });
  }
  clearTimeout(t);

  if (!response.ok) {
    return new Response(JSON.stringify({
      ok: false,
      reason: `Endpoint returned HTTP ${response.status}`,
      code: "endpoint_http_error",
      agentName: agent.name,
    }), {
      status: 200,
      headers: { ...corsHeaders, "Content-Type": "application/json" },
    });
  }

  let payload: unknown;
  try {
    payload = await response.json();
  } catch {
    return new Response(JSON.stringify({
      ok: false,
      reason: "Endpoint returned non-JSON body",
      code: "endpoint_invalid_response",
      agentName: agent.name,
    }), {
      status: 200,
      headers: { ...corsHeaders, "Content-Type": "application/json" },
    });
  }

  return new Response(JSON.stringify({
    ok: true,
    output: payload,
    agentName: agent.name,
  }), {
    status: 200,
    headers: { ...corsHeaders, "Content-Type": "application/json" },
  });
});
