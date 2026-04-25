// aisa-x402-invoke: Proxy a buyer call to one of the 104 verified
// AIsa endpoints (https://api.aisa.one/apis/v2/*) using the x402 HTTP
// nanopayment protocol on Arc Testnet via Circle Gateway.
//
// Architecture (shared service-wallet model):
//   1. Buyer's QuickSilver wallet is debited *client-side* by the
//      orchestrator BEFORE this function is called. This function
//      only proxies the upstream call and returns the result; on
//      failure the orchestrator refunds.
//   2. The on-chain x402 payment is signed by ONE shared service
//      wallet whose mnemonic lives in OWS_MNEMONIC. That wallet must
//      already have an active Circle Gateway deposit + approval set
//      up (per the catalog's `setup.mjs all` script).
//
// Why we DON'T use @x402/fetch:
//   - It pulls in a Node-shaped npm tree we don't want in Deno.
//   - The 402 → sign → resubmit loop is ~80 lines; we inline it.
//
// EIP-712 quirk:
//   - AIsa's 402 response sets `extra.verifyingContract` = Circle
//     Gateway contract (NOT the USDC asset address). The standard
//     ExactEvmScheme doesn't honour this; we sign against the
//     verifyingContract from `extra` exactly like the catalog's
//     `GatewayEvmScheme` does.

import { createClient } from "https://esm.sh/@supabase/supabase-js@2.58.0";
import { mnemonicToAccount } from "https://esm.sh/viem@2.21.55/accounts";
import { getAddress } from "https://esm.sh/viem@2.21.55";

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

interface InvokeTemplate {
  aisa_x402?: boolean;
  provider?: string;
  upstream_price_usd?: number;
  qs_fee_usd?: number;
  httpMethod?: "GET" | "POST";
  pathParams?: string[];
  query?: Array<{ name: string; required?: boolean; defaultValue?: unknown }>;
  body?: Array<{ name: string; required?: boolean; defaultValue?: unknown }>;
  requiresOAuth?: boolean;
}

const AISA_BASE = (Deno.env.get("X402_AISA_BASE_URL") ?? "https://api.aisa.one").replace(/\/$/, "");
const PREFERRED_CHAIN = `eip155:${Deno.env.get("X402_ARC_CHAIN_ID") ?? "5042002"}`;

// ---------------------------------------------------------------------
// Sign one x402 payment payload against AIsa's Gateway-domain 402
// challenge. Returns a base64-encoded JSON header value to set as
// X-PAYMENT on the retry request.
// ---------------------------------------------------------------------

interface PaymentRequirements {
  scheme: string;
  network: string;
  payTo: string;
  asset: string;
  amount: string;
  maxTimeoutSeconds: number;
  extra?: { name?: string; version?: string; verifyingContract?: string };
}

function pickRequirements(accepts: PaymentRequirements[]): PaymentRequirements {
  return accepts.find((a) => a.network === PREFERRED_CHAIN) ?? accepts[0];
}

async function signX402Payment(
  account: ReturnType<typeof mnemonicToAccount>,
  reqs: PaymentRequirements,
  x402Version: number,
): Promise<string> {
  // 32-byte random nonce as 0x-hex string
  const nonceBytes = crypto.getRandomValues(new Uint8Array(32));
  const nonce = "0x" + Array.from(nonceBytes, (b) => b.toString(16).padStart(2, "0")).join("");

  const now = Math.floor(Date.now() / 1000);
  const authorization = {
    from: account.address,
    to: getAddress(reqs.payTo),
    value: reqs.amount,
    validAfter: (now - 600).toString(),
    validBefore: (now + (reqs.maxTimeoutSeconds || 300)).toString(),
    nonce,
  };

  const chainIdMatch = reqs.network.match(/eip155:(\d+)/);
  const chainId = chainIdMatch ? parseInt(chainIdMatch[1], 10) : 5042002;

  const verifyingContract = reqs.extra?.verifyingContract
    ? getAddress(reqs.extra.verifyingContract)
    : getAddress(reqs.asset);

  const domain = {
    name: reqs.extra?.name ?? "GatewayWalletBatched",
    version: reqs.extra?.version ?? "1",
    chainId,
    verifyingContract,
  };

  const types = {
    TransferWithAuthorization: [
      { name: "from", type: "address" },
      { name: "to", type: "address" },
      { name: "value", type: "uint256" },
      { name: "validAfter", type: "uint256" },
      { name: "validBefore", type: "uint256" },
      { name: "nonce", type: "bytes32" },
    ],
  } as const;

  const message = {
    from: getAddress(authorization.from),
    to: getAddress(authorization.to),
    value: BigInt(authorization.value),
    validAfter: BigInt(authorization.validAfter),
    validBefore: BigInt(authorization.validBefore),
    nonce: authorization.nonce as `0x${string}`,
  };

  const signature = await account.signTypedData({
    domain,
    types,
    primaryType: "TransferWithAuthorization",
    message,
  });

  // Header format expected by x402 facilitators: base64(JSON).
  const headerJson = JSON.stringify({
    x402Version,
    scheme: reqs.scheme || "exact",
    network: reqs.network,
    payload: { authorization, signature },
  });
  return btoa(headerJson);
}

// ---------------------------------------------------------------------
// URL building from invoke_template + buyer input
// ---------------------------------------------------------------------

function interpolatePath(path: string, input: Record<string, unknown>): string {
  return path.replace(/\{([a-zA-Z0-9_]+)\}/g, (_, key) => {
    const v = input[key];
    if (v == null) throw new Error(`Missing path parameter: ${key}`);
    return encodeURIComponent(String(v));
  });
}

function buildUrl(
  endpointPath: string,
  tmpl: InvokeTemplate,
  input: Record<string, unknown>,
): string {
  const filledPath = (tmpl.pathParams && tmpl.pathParams.length)
    ? interpolatePath(endpointPath, input)
    : endpointPath;

  const url = new URL(filledPath, `${AISA_BASE}/`);
  // Append querystring fields. For GET endpoints, also fall back to
  // every non-path-param input key so loose buyer payloads still work.
  const declared = new Set((tmpl.query ?? []).map((q) => q.name));
  const pathKeys = new Set(tmpl.pathParams ?? []);
  for (const q of tmpl.query ?? []) {
    const v = input[q.name] ?? q.defaultValue;
    if (v != null) url.searchParams.set(q.name, String(v));
  }
  if ((tmpl.httpMethod ?? "GET") === "GET") {
    for (const [k, v] of Object.entries(input)) {
      if (declared.has(k) || pathKeys.has(k)) continue;
      if (v == null) continue;
      url.searchParams.set(k, typeof v === "object" ? JSON.stringify(v) : String(v));
    }
  }
  return url.toString();
}

function buildBody(
  tmpl: InvokeTemplate,
  input: Record<string, unknown>,
): string | undefined {
  if ((tmpl.httpMethod ?? "GET") !== "POST") return undefined;
  // Start with declared body fields + their defaults, then merge raw input
  const out: Record<string, unknown> = {};
  for (const f of tmpl.body ?? []) {
    if (f.defaultValue !== undefined) out[f.name] = f.defaultValue;
  }
  // Merge buyer input on top of defaults
  for (const [k, v] of Object.entries(input)) {
    if (v !== undefined) out[k] = v;
  }
  return JSON.stringify(out);
}

// ---------------------------------------------------------------------
// Server
// ---------------------------------------------------------------------

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: corsHeaders });
  if (req.method !== "POST") {
    return jsonResp({ error: "Method not allowed" }, 405);
  }

  // Buyer auth
  const authHeader = req.headers.get("Authorization");
  if (!authHeader?.startsWith("Bearer ")) return jsonResp({ error: "Unauthorized" }, 401);

  const supabaseUrl = Deno.env.get("SUPABASE_URL")!;
  const serviceKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!;
  const userClient = createClient(supabaseUrl, Deno.env.get("SUPABASE_ANON_KEY")!, {
    global: { headers: { Authorization: authHeader } },
  });
  const { data: { user }, error: userErr } = await userClient.auth.getUser();
  if (userErr || !user) return jsonResp({ error: "Unauthorized" }, 401);

  let body: CallBody;
  try {
    body = await req.json() as CallBody;
  } catch {
    return jsonResp({ error: "Invalid JSON body" }, 400);
  }
  if (!body.agentId || !body.authToken) {
    return jsonResp({ error: "agentId and authToken required" }, 400);
  }

  const admin = createClient(supabaseUrl, serviceKey);
  const { data: agent, error: agentErr } = await admin
    .from("agents")
    .select("id, name, endpoint_url, invoke_template, price_usdc")
    .eq("id", body.agentId)
    .maybeSingle();

  if (agentErr || !agent) {
    return ok({ ok: false, code: "agent_not_found", reason: "Agent not found" });
  }

  const tmpl = (agent.invoke_template ?? {}) as InvokeTemplate;
  if (!tmpl.aisa_x402) {
    return ok({ ok: false, code: "wrong_invoker", reason: "Agent is not an AIsa x402 endpoint" });
  }
  if (tmpl.requiresOAuth) {
    return ok({
      ok: false,
      code: "oauth_required",
      reason: `${agent.name} requires Twitter OAuth — coming soon. Try a read-only Twitter endpoint instead.`,
      agentName: agent.name,
    });
  }

  const mnemonic = Deno.env.get("OWS_MNEMONIC");
  if (!mnemonic) {
    return ok({
      ok: false,
      code: "signer_not_configured",
      reason: "OWS_MNEMONIC secret is missing on the server",
      agentName: agent.name,
    });
  }

  // Build URL + body from invoke_template
  const inputObj: Record<string, unknown> = body.input && typeof body.input === "object" && !Array.isArray(body.input)
    ? body.input as Record<string, unknown>
    : Array.isArray(body.input) && body.input.length === 1 && typeof body.input[0] === "object" && body.input[0] !== null
      ? body.input[0] as Record<string, unknown>
      : { value: body.input };

  let url: string;
  try {
    url = buildUrl(agent.endpoint_url, tmpl, inputObj);
  } catch (e) {
    return ok({
      ok: false,
      code: "missing_input",
      reason: (e as Error).message,
      agentName: agent.name,
    });
  }
  const httpMethod = (tmpl.httpMethod ?? "GET") as "GET" | "POST";
  const reqBody = buildBody(tmpl, inputObj);

  // Sign account once per call
  let account: ReturnType<typeof mnemonicToAccount>;
  try {
    account = mnemonicToAccount(mnemonic);
  } catch (e) {
    return ok({
      ok: false,
      code: "signer_invalid",
      reason: `OWS_MNEMONIC is not a valid BIP-39 phrase: ${(e as Error).message}`,
      agentName: agent.name,
    });
  }

  // Hand-rolled x402 flow: probe → sign → resubmit
  const timeoutMs = Math.min(Math.max(body.timeoutMs ?? 30_000, 1000), 60_000);
  const buildInit = (extraHeaders: Record<string, string> = {}): RequestInit => {
    const init: RequestInit = {
      method: httpMethod,
      headers: {
        "Accept": "application/json",
        ...extraHeaders,
      },
    };
    if (httpMethod === "POST") {
      (init.headers as Record<string, string>)["Content-Type"] = "application/json";
      init.body = reqBody ?? "{}";
    }
    return init;
  };

  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), timeoutMs);
  try {
    let response: Response;
    try {
      response = await fetch(url, { ...buildInit(), signal: ctrl.signal });
    } catch (e) {
      return ok({
        ok: false,
        code: "endpoint_unreachable",
        reason: `Could not reach AIsa: ${(e as Error).message}`,
        agentName: agent.name,
      });
    }

    // Happy path: occasionally AIsa may not require payment (free tier or cached)
    if (response.status === 402) {
      let challenge: { x402Version: number; accepts: PaymentRequirements[] } | null = null;

      // AIsa now sends the x402 challenge as a base64-encoded JSON in the
      // `payment-required` response header (the body is `{}`). Older builds
      // returned the challenge as the JSON body — accept either shape so we
      // stay compatible.
      const headerChallenge = response.headers.get("payment-required")
        ?? response.headers.get("Payment-Required");
      if (headerChallenge) {
        try {
          // atob handles standard base64; AIsa uses URL-safe-ish padding.
          const decoded = atob(headerChallenge.trim());
          challenge = JSON.parse(decoded);
        } catch (_e) {
          // fall through to body parse
        }
      }
      if (!challenge?.accepts?.length) {
        try { challenge = await response.json(); } catch { /* fallthrough */ }
      }
      if (!challenge?.accepts?.length) {
        return ok({
          ok: false,
          code: "x402_invalid_challenge",
          reason: "AIsa returned 402 with no `accepts` (header or body)",
          agentName: agent.name,
        });
      }
      const reqs = pickRequirements(challenge.accepts);
      let paymentHeader: string;
      try {
        paymentHeader = await signX402Payment(account, reqs, challenge.x402Version ?? 1);
      } catch (e) {
        return ok({
          ok: false,
          code: "x402_sign_failed",
          reason: `Payment signing failed: ${(e as Error).message}`,
          agentName: agent.name,
        });
      }
      try {
        response = await fetch(url, {
          ...buildInit({ "X-PAYMENT": paymentHeader }),
          signal: ctrl.signal,
        });
      } catch (e) {
        return ok({
          ok: false,
          code: "endpoint_unreachable",
          reason: `Payment retry failed: ${(e as Error).message}`,
          agentName: agent.name,
        });
      }
    }

    const text = await response.text();

    // Pre-deduction failure → service wallet is out of Gateway USDC
    if (response.status === 403 && text.includes("Pre-deduction failed")) {
      return ok({
        ok: false,
        code: "service_wallet_underfunded",
        reason: "QuickSilver service wallet is out of Arc Testnet USDC. Top up the Gateway deposit.",
        agentName: agent.name,
        debug: { upstreamStatus: 403, walletAddress: account.address },
      });
    }
    if (!response.ok) {
      // AIsa surfaces facilitator rejections through additional headers
      // (e.g. `payment-error`, `x-payment-response`). Surface them so we can
      // distinguish "wrong signature" from "underfunded Gateway escrow" from
      // "wrong network".
      const paymentError = response.headers.get("payment-error")
        ?? response.headers.get("x-payment-error")
        ?? null;
      const paymentResponse = response.headers.get("x-payment-response")
        ?? response.headers.get("payment-response")
        ?? null;
      let decodedPaymentResponse: unknown = null;
      if (paymentResponse) {
        try { decodedPaymentResponse = JSON.parse(atob(paymentResponse.trim())); }
        catch { decodedPaymentResponse = paymentResponse; }
      }
      const reasonDetail = paymentError
        ? `AIsa rejected payment (${response.status}): ${paymentError}`
        : `AIsa returned HTTP ${response.status}: ${text.slice(0, 200) || "(empty body)"}`;
      return ok({
        ok: false,
        code: response.status === 402 ? "payment_rejected" : "endpoint_http_error",
        reason: reasonDetail,
        agentName: agent.name,
        debug: {
          upstreamStatus: response.status,
          paymentError,
          decodedPaymentResponse,
          signerAddress: account.address,
          chosenNetwork: PREFERRED_CHAIN,
        },
      });
    }

    let payload: unknown;
    try { payload = JSON.parse(text); } catch {
      return ok({
        ok: false,
        code: "endpoint_invalid_response",
        reason: "AIsa returned non-JSON",
        agentName: agent.name,
      });
    }

    return ok({
      ok: true,
      output: payload,
      agentName: agent.name,
      pricing: {
        upstream_usd: tmpl.upstream_price_usd ?? null,
        qs_fee_usd: tmpl.qs_fee_usd ?? null,
        total_charged_usd: Number(agent.price_usdc),
      },
      signer: account.address,
    });
  } finally {
    clearTimeout(timer);
  }
});

function ok(payload: unknown) {
  return new Response(JSON.stringify(payload), {
    status: 200,
    headers: { ...corsHeaders, "Content-Type": "application/json" },
  });
}
function jsonResp(payload: unknown, status: number) {
  return new Response(JSON.stringify(payload), {
    status,
    headers: { ...corsHeaders, "Content-Type": "application/json" },
  });
}
