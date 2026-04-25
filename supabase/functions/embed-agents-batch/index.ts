// One-shot edge function to (re-)embed all public.agents using the
// Supabase Edge Runtime built-in `gte-small` (384-d). Must use the SAME
// model as `semantic-gateway`'s embed mode so cosine similarity is valid.
//
// Auth: requires service-role bearer token (admin tool, not exposed to users).

import { createClient } from "https://esm.sh/@supabase/supabase-js@2.58.0";

// deno-lint-ignore no-explicit-any
const session = new (globalThis as any).Supabase.ai.Session("gte-small");

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
};

function jsonResp(payload: unknown, status = 200) {
  return new Response(JSON.stringify(payload), {
    status,
    headers: { ...corsHeaders, "Content-Type": "application/json" },
  });
}

function vectorToPgString(vec: number[]) {
  return `[${vec.map((v) => Number(v).toFixed(8)).join(",")}]`;
}

function docText(row: { name: string; skill: string; category: string; description: string }, tags: string[]) {
  const tagLine = tags.length ? ` Tags: ${tags.join(", ")}.` : "";
  return `${row.name}. ${row.skill}. Category ${row.category}. ${row.description}${tagLine}`.slice(0, 8000);
}

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: corsHeaders });
  if (req.method !== "POST") return jsonResp({ ok: false, reason: "method_not_allowed" }, 405);

  // Admin one-shot: accept either the service-role bearer OR a shared admin
  // token configured as `EMBED_BATCH_ADMIN_TOKEN`. This lets the function be
  // invoked from tooling that does not have direct access to the service role
  // key (e.g. the Lovable Cloud curl tool) while keeping it gated.
  // Accept either:
  //  (a) the new short-form `sb_secret_*` service role key from Deno.env, OR
  //  (b) the legacy long-form service-role JWT (still valid on this project), OR
  //  (c) a shared `EMBED_BATCH_ADMIN_TOKEN` for tooling.
  // We verify (b) by attempting a service-role-only read; only the real key
  // can read `auth.users` via the admin API.
  const auth = req.headers.get("authorization") ?? "";
  const adminTokenHeader = req.headers.get("x-admin-token") ?? "";
  const adminToken = Deno.env.get("EMBED_BATCH_ADMIN_TOKEN") ?? "";
  const serviceRole = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY") ?? "";
  const supaUrl = Deno.env.get("SUPABASE_URL")!;
  const bearer = auth.toLowerCase().startsWith("bearer ") ? auth.slice(7).trim() : "";

  let ok = false;
  if (serviceRole && bearer === serviceRole) ok = true;
  else if (adminToken && (bearer === adminToken || adminTokenHeader === adminToken)) ok = true;
  else if (bearer && bearer.startsWith("eyJ")) {
    // Legacy JWT path: confirm it has admin power.
    try {
      const probe = createClient(supaUrl, bearer);
      const { error } = await probe.auth.admin.listUsers({ page: 1, perPage: 1 });
      if (!error) ok = true;
    } catch (_) { /* fallthrough */ }
  }
  if (!ok) return jsonResp({ ok: false, reason: "admin_token_required" }, 401);

  // Use the bearer the caller provided when it works (legacy JWT path),
  // otherwise fall back to the env service role.
  const serviceKey = serviceRole || bearer;
  const admin = createClient(supaUrl, serviceKey);

  // Pagination params from body. `since` re-embeds only rows updated before
  // this ISO timestamp (used to skip already-processed rows in subsequent
  // chunks). `limit` caps how many rows we touch in this invocation to stay
  // under the edge-function CPU budget.
  let body: { limit?: number; since?: string; refreshGraph?: boolean } = {};
  try { body = await req.json(); } catch (_) { /* empty body ok */ }
  const limit = Math.max(1, Math.min(40, body.limit ?? 25));
  const since = body.since ?? new Date().toISOString();

  const { data: agents, error: aErr } = await admin
    .from("agents")
    .select("id,name,skill,category,description,updated_at")
    .lt("updated_at", since)
    .order("updated_at", { ascending: true })
    .limit(limit);
  if (aErr) return jsonResp({ ok: false, reason: aErr.message }, 500);
  if (!agents?.length) {
    if (body.refreshGraph !== false) {
      try { await admin.rpc("refresh_agent_follows"); } catch (_) { /* optional */ }
    }
    return jsonResp({ ok: true, embedded: 0, done: true });
  }

  const ids = agents.map((a) => a.id);
  const { data: skills } = await admin.from("agent_skills").select("agent_id,tag").in("agent_id", ids);
  const tagsByAgent = new Map<string, string[]>();
  for (const s of skills ?? []) {
    const list = tagsByAgent.get(s.agent_id) ?? [];
    list.push(s.tag);
    tagsByAgent.set(s.agent_id, list);
  }

  let count = 0;
  let failed = 0;
  for (const a of agents) {
    try {
      const text = docText(a, tagsByAgent.get(a.id) ?? []);
      const vec = await session.run(text, { mean_pool: true, normalize: true });
      const arr = Array.isArray(vec) ? vec : Array.from(vec as Float32Array);
      const { error } = await admin
        .from("agents")
        .update({ embedding: vectorToPgString(arr) })
        .eq("id", a.id);
      if (error) { failed++; console.error("update", a.id, error.message); continue; }
      count++;
    } catch (e) {
      failed++;
      console.error("embed", a.id, (e as Error).message);
    }
  }

  return jsonResp({ ok: true, embedded: count, failed, processed: agents.length, done: false });
});
