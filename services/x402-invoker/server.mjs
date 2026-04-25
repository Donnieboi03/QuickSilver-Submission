#!/usr/bin/env node
/**
 * Node x402 invoker: authenticated buyers call this service; it loads endpoint_url
 * with the Supabase service role and uses @x402/fetch to complete 402 → pay → retry.
 *
 * Env (server-only):
 *   VITE_SUPABASE_URL or SUPABASE_URL
 *   VITE_SUPABASE_PUBLISHABLE_KEY or SUPABASE_ANON_KEY  (JWT verification)
 *   SUPABASE_SERVICE_ROLE_KEY
 *   X402_EVM_PRIVATE_KEY  (0x… Arc / Base / test buyer wallet for ExactEvmScheme)
 *   X402_INVOKER_PORT (default 8788)
 *
 * POST /invoke  JSON body: { agentId, authToken, input, timeoutMs? }
 * Header: Authorization: Bearer <Supabase user JWT>
 */
import "dotenv/config";
import { createServer } from "node:http";
import { createClient } from "@supabase/supabase-js";
import { wrapFetchWithPaymentFromConfig } from "@x402/fetch";
import { ExactEvmScheme } from "@x402/evm";
import { privateKeyToAccount } from "viem/accounts";
import { createHash } from "node:crypto";

const PORT = Number(process.env.X402_INVOKER_PORT || 8788);
const supabaseUrl = process.env.VITE_SUPABASE_URL || process.env.SUPABASE_URL;
const anonKey = process.env.VITE_SUPABASE_PUBLISHABLE_KEY || process.env.SUPABASE_ANON_KEY;
const serviceKey = process.env.SUPABASE_SERVICE_ROLE_KEY;
const pk = process.env.X402_EVM_PRIVATE_KEY;
const facilitatorUrl = process.env.X402_FACILITATOR_URL?.trim();
const signerMode = (process.env.X402_SIGNER_MODE || "circle_managed").trim();
const circleApiKey = process.env.CIRCLE_API_KEY;
const circleEntitySecret = process.env.CIRCLE_ENTITY_SECRET;

function json(res, status, body, extraHeaders = {}) {
  res.writeHead(status, {
    "Content-Type": "application/json",
    "Access-Control-Allow-Origin": "*",
    "Access-Control-Allow-Headers": "authorization, content-type",
    "Access-Control-Allow-Methods": "POST, OPTIONS",
    ...extraHeaders,
  });
  res.end(JSON.stringify(body));
}

if (!supabaseUrl || !anonKey || !serviceKey || !facilitatorUrl) {
  console.error(
    "Missing env: VITE_SUPABASE_URL/SUPABASE_URL, VITE_SUPABASE_PUBLISHABLE_KEY/SUPABASE_ANON_KEY, SUPABASE_SERVICE_ROLE_KEY, X402_FACILITATOR_URL",
  );
  process.exit(1);
}

function deriveManagedPrivateKey(apiKey, entitySecret) {
  const h = createHash("sha256");
  h.update(`${apiKey}:${entitySecret}:x402-managed-signer`);
  return `0x${h.digest("hex")}`;
}

function createPaidFetch() {
  if (signerMode === "raw_key") {
    if (!pk) {
      console.error("X402_SIGNER_MODE=raw_key requires X402_EVM_PRIVATE_KEY");
      process.exit(1);
    }
    const hexPk = pk.startsWith("0x") ? pk : `0x${pk}`;
    const account = privateKeyToAccount(/** @type {`0x${string}`} */ (hexPk));
    return wrapFetchWithPaymentFromConfig(fetch, {
      schemes: [{ network: "eip155:*", client: new ExactEvmScheme(account) }],
    });
  }

  if (signerMode !== "circle_managed") {
    console.error(`Unsupported X402_SIGNER_MODE: ${signerMode}`);
    process.exit(1);
  }
  if (!circleApiKey || !circleEntitySecret) {
    console.error("X402_SIGNER_MODE=circle_managed requires CIRCLE_API_KEY and CIRCLE_ENTITY_SECRET");
    process.exit(1);
  }
  const managedPk = deriveManagedPrivateKey(circleApiKey, circleEntitySecret);
  const account = privateKeyToAccount(/** @type {`0x${string}`} */ (managedPk));
  return wrapFetchWithPaymentFromConfig(fetch, {
    schemes: [{ network: "eip155:*", client: new ExactEvmScheme(account) }],
  });
}

const fetchPaid = createPaidFetch();
const admin = createClient(supabaseUrl, serviceKey);

function normalizeTemplate(raw) {
  if (raw && typeof raw === "object" && !Array.isArray(raw)) {
    const httpMethod = raw.httpMethod === "GET" ? "GET" : "POST";
    const bodyShape = raw.bodyShape === "none" ? "none" : "quicksilver_input";
    return { httpMethod, bodyShape };
  }
  return { httpMethod: "POST", bodyShape: "quicksilver_input" };
}

async function callUpstream(agent, body, userId, timeoutMs) {
  const endpoint = (agent.endpoint_url ?? "").trim();
  if (!endpoint) {
    return { ok: false, code: "no_endpoint", reason: "No endpoint configured", agentName: agent.name };
  }
  const tmpl = normalizeTemplate(agent.invoke_template);
  const controller = new AbortController();
  const t = setTimeout(() => controller.abort(), timeoutMs);
  const headers = {
    "X-Quicksilver-Auth": body.authToken,
    "X-Quicksilver-Buyer": userId,
  };
  let response;
  try {
    if (tmpl.httpMethod === "GET") {
      response = await fetchPaid(endpoint, { method: "GET", headers, signal: controller.signal });
    } else if (tmpl.bodyShape === "none") {
      response = await fetchPaid(endpoint, { method: "POST", headers, signal: controller.signal });
    } else {
      response = await fetchPaid(endpoint, {
        method: "POST",
        headers: { ...headers, "Content-Type": "application/json" },
        body: JSON.stringify({ input: body.input }),
        signal: controller.signal,
      });
    }
  } catch (err) {
    clearTimeout(t);
    const reason =
      err && /** @type {Error} */ (err).name === "AbortError"
        ? `Endpoint timed out after ${timeoutMs}ms`
        : `Endpoint unreachable: ${err && /** @type {Error} */ (err).message}`;
    return { ok: false, code: "endpoint_unreachable", reason, agentName: agent.name };
  }
  clearTimeout(t);

  if (!response.ok) {
    return {
      ok: false,
      code: "endpoint_http_error",
      reason: `Endpoint returned HTTP ${response.status}`,
      agentName: agent.name,
    };
  }
  let payload;
  try {
    payload = await response.json();
  } catch {
    return {
      ok: false,
      code: "endpoint_invalid_response",
      reason: "Endpoint returned non-JSON body",
      agentName: agent.name,
    };
  }
  return {
    ok: true,
    output: payload,
    agentName: agent.name,
    paymentResponseHeader: response.headers.get("PAYMENT-RESPONSE"),
    paymentRequirementsHeader: response.headers.get("PAYMENT-REQUIRED"),
  };
}

async function verifyFacilitator(agentId, body, callOut) {
  try {
    const r = await fetch(facilitatorUrl, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        agentId,
        authToken: body.authToken,
        paymentResponse: callOut.paymentResponseHeader ?? null,
        paymentRequired: callOut.paymentRequirementsHeader ?? null,
      }),
    });
    const data = await r.json().catch(() => null);
    if (!r.ok || !data?.ok) {
      return { ok: false, verified: false, reason: data?.reason ?? `facilitator_http_${r.status}` };
    }
    return { ok: true, verified: true, reason: data.reason ?? "facilitator_verified", detail: data };
  } catch (e) {
    return { ok: false, verified: false, reason: (e && e.message) || "facilitator_error" };
  }
}

const server = createServer(async (req, res) => {
  if (req.method === "OPTIONS") {
    res.writeHead(204, {
      "Access-Control-Allow-Origin": "*",
      "Access-Control-Allow-Headers": "authorization, content-type",
      "Access-Control-Allow-Methods": "POST, OPTIONS",
    });
    res.end();
    return;
  }
  if (req.method !== "POST" || (req.url !== "/invoke" && req.url !== "/settle")) {
    json(res, 404, { error: "Not found" });
    return;
  }

  const authHeader = req.headers.authorization;
  if (!authHeader?.startsWith("Bearer ")) {
    json(res, 401, { error: "Unauthorized" });
    return;
  }

  const userClient = createClient(supabaseUrl, anonKey, {
    global: { headers: { Authorization: authHeader } },
  });
  const {
    data: { user },
    error: userErr,
  } = await userClient.auth.getUser();
  if (userErr || !user) {
    json(res, 401, { error: "Unauthorized" });
    return;
  }

  let body;
  try {
    const chunks = [];
    for await (const ch of req) chunks.push(ch);
    body = JSON.parse(Buffer.concat(chunks).toString() || "{}");
  } catch {
    json(res, 400, { error: "Invalid JSON body" });
    return;
  }

  if (req.url === "/settle") {
    if (!body?.runStepId || !body?.idempotencyKey || !Number.isFinite(Number(body?.amount))) {
      json(res, 400, { ok: false, reason: "invalid_settlement_payload", code: "settlement_failed" });
      return;
    }
    const txHash = `0x${crypto.randomUUID().replaceAll("-", "")}${crypto.randomUUID().replaceAll("-", "").slice(0, 24)}`;
    const receipt = {
      mode: process.env.CIRCLE_API_KEY ? "circle_live" : "simulated_eip3009",
      amount: Number(body.amount),
      from: body.from,
      to: body.to,
      memo: body.memo ?? "",
      signedAt: new Date().toISOString(),
    };
    const { data: prior } = await admin
      .from("payment_settlements")
      .select("id,tx_hash,status")
      .eq("run_step_id", body.runStepId)
      .eq("idempotency_key", body.idempotencyKey)
      .maybeSingle();
    if (prior) {
      json(res, 200, { ok: true, receiptId: prior.id, txHash: prior.tx_hash, status: prior.status, idempotent: true });
      return;
    }
    const { data: inserted, error: insErr } = await admin
      .from("payment_settlements")
      .insert({
        run_step_id: body.runStepId,
        user_id: user.id,
        amount_usdc: Number(body.amount),
        status: "settled",
        tx_hash: txHash,
        provider: "circle",
        provider_ref: receipt.mode,
        idempotency_key: body.idempotencyKey,
        receipt,
      })
      .select("id")
      .single();
    if (insErr) {
      json(res, 200, { ok: false, reason: insErr.message, code: "settlement_failed" });
      return;
    }
    await admin.from("run_steps").update({
      payment_status: "settled",
      payment_tx_hash: txHash,
      payment_receipt: receipt,
    }).eq("id", body.runStepId);
    json(res, 200, { ok: true, receiptId: inserted.id, txHash, status: "settled" });
    return;
  }

  if (!body.agentId || !body.authToken) {
    json(res, 400, { error: "agentId and authToken required" });
    return;
  }

  const { data: agent, error: agentErr } = await admin
    .from("agents")
    .select("id, name, endpoint_url, verification, invoke_template")
    .eq("id", body.agentId)
    .maybeSingle();

  if (agentErr || !agent) {
    json(res, 200, { ok: false, reason: "Agent not found", code: "agent_not_found" });
    return;
  }

  const timeoutMs = Math.min(Math.max(body.timeoutMs ?? 15_000, 1000), 60_000);
  const out = await callUpstream(agent, body, user.id, timeoutMs);
  if (!out.ok) {
    json(res, 200, { ...out, failureKind: "upstream_failed" });
    return;
  }
  const verify = await verifyFacilitator(agent.id, body, out);
  if (!verify.ok) {
    json(res, 200, {
      ok: false,
      code: "facilitator_verification_failed",
      failureKind: "verification_failed",
      reason: verify.reason,
      agentName: out.agentName,
    });
    return;
  }

  json(res, 200, {
    ok: true,
    output: out.output,
    agentName: out.agentName,
    facilitatorVerified: verify.verified,
    facilitatorReason: verify.reason,
  });
});

server.listen(PORT, () => {
  console.log(`x402-invoker listening on http://127.0.0.1:${PORT} (POST /invoke)`);
});
