// Semantic Gateway — three-mode SLM endpoint that powers the QuickSilver
// natural-language → x402-envelope pipeline.
//
//   mode "classify"   →  user free text                 → { category, refinedQuery }
//   mode "select"     →  refined query + 5 manifests    → { agent_id, payload_draft, missing_fields, ask_user_question }
//   mode "synthesize" →  raw agent output               → { short_answer, highlights[] }
//
// The function never sees more than the top-K candidate manifests, implementing
// the Self-Discovery / Manifest-Injection pattern (no context stuffing).

import { createClient } from "https://esm.sh/@supabase/supabase-js@2.58.0";
// Use Supabase Edge Runtime's built-in AI inference for `gte-small` (384-d).
// No external libraries — native, fast, and the only embedding model the
// runtime currently supports. Agent embeddings are re-backfilled with the
// same model via `embed-agents-batch` so cosine similarity stays meaningful.
// deno-lint-ignore-file no-explicit-any
const _embedSession = new (globalThis as any).Supabase.ai.Session("gte-small");

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers":
    "authorization, x-client-info, apikey, content-type",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
};

type ClassifyBody = {
  mode: "classify";
  text: string;
};

type CandidateManifest = {
  id: string;
  name: string;
  skill: string;
  category: string;
  description: string;
  input_schema?: unknown;
  sample_output?: unknown;
};

type SelectBody = {
  mode: "select";
  refinedQuery: string;
  userText: string;
  candidates: CandidateManifest[];
  /** Already-collected partial payload (from prior turns / form). */
  knownPayload?: Record<string, unknown>;
};

type SynthesizeBody = {
  mode: "synthesize";
  userQuery: string;
  agentName: string;
  output: unknown;
};

type EmbedBody = {
  mode: "embed";
  text: string;
};

type Body = ClassifyBody | SelectBody | SynthesizeBody | EmbedBody;

const AI_GATEWAY = "https://ai.gateway.lovable.dev/v1/chat/completions";
const MODEL = "google/gemini-2.5-flash";
const EMBED_MODEL = "gte-small";
const EMBED_DIM = 384;

async function embedText(text: string): Promise<number[]> {
  const input = text.trim().length ? text.trim() : " ";
  const out = await _embedSession.run(input, { mean_pool: true, normalize: true });
  const arr = Array.isArray(out) ? out : Array.from(out as Float32Array);
  if (arr.length !== EMBED_DIM) throw new Error(`Expected ${EMBED_DIM}-d embedding, got ${arr.length}`);
  return arr as number[];
}

function jsonResp(payload: unknown, status = 200) {
  return new Response(JSON.stringify(payload), {
    status,
    headers: { ...corsHeaders, "Content-Type": "application/json" },
  });
}

async function callAI(messages: unknown[], tool: {
  name: string;
  description: string;
  parameters: unknown;
}): Promise<Record<string, unknown> | null> {
  const apiKey = Deno.env.get("LOVABLE_API_KEY");
  if (!apiKey) return null;
  const res = await fetch(AI_GATEWAY, {
    method: "POST",
    headers: {
      Authorization: `Bearer ${apiKey}`,
      "Content-Type": "application/json",
    },
    body: JSON.stringify({
      model: MODEL,
      messages,
      tools: [{ type: "function", function: tool }],
      tool_choice: { type: "function", function: { name: tool.name } },
    }),
  });
  if (!res.ok) {
    console.error("AI gateway", res.status, await res.text());
    return null;
  }
  const json = await res.json();
  const args = json?.choices?.[0]?.message?.tool_calls?.[0]?.function?.arguments;
  if (!args) return null;
  try {
    return JSON.parse(args);
  } catch {
    return null;
  }
}

// ── Mode handlers ────────────────────────────────────────────────────────

async function handleClassify(body: ClassifyBody) {
  const result = await callAI(
    [
      {
        role: "system",
        content: [
          "You are the QuickSilver intent classifier.",
          "Given the user's free-text request, identify which agent category and produce a refined search query for semantic retrieval.",
          "Categories: llm (text/reasoning), data (oracles, scrape, feeds), a2a (agent-to-agent actions, audits, on-chain), compute (heavy work), depin (decentralized infra/storage).",
          "If the user is being conversational (greeting, off-topic), still pick the closest category and a generic query.",
        ].join("\n"),
      },
      { role: "user", content: body.text },
    ],
    {
      name: "set_intent",
      description: "Return the inferred category and a refined search query.",
      parameters: {
        type: "object",
        properties: {
          category: { type: "string", enum: ["llm", "data", "a2a", "compute", "depin", "all"] },
          refinedQuery: { type: "string", description: "Concise 2-8 word phrase optimized for semantic search." },
          hint: { type: "string", description: "Optional 1-sentence note for downstream nodes." },
        },
        required: ["category", "refinedQuery"],
      },
    },
  );
  if (!result) return jsonResp({ ok: false, reason: "ai_failed" }, 502);
  return jsonResp({ ok: true, ...result });
}

async function handleSelect(body: SelectBody) {
  // Only inject the top candidates' metadata + schemas — bounded context.
  const slim = body.candidates.slice(0, 5).map((c) => ({
    id: c.id,
    name: c.name,
    skill: c.skill,
    category: c.category,
    description: (c.description ?? "").slice(0, 280),
    input_schema: c.input_schema ?? { type: "object", properties: {} },
    sample_output: c.sample_output ?? null,
  }));

  const result = await callAI(
    [
      {
        role: "system",
        content: [
          "You are the QuickSilver Semantic Gateway.",
          "Map natural-language user intent into a strict JSON envelope for an x402-native agent.",
          "Rules:",
          "1. Pick exactly ONE agent from the provided candidates whose input_schema best fits the user's request.",
          "2. Map the user's words strictly to the chosen agent's input_schema fields. Use enum values verbatim when present.",
          "3. NEVER invent fields that are not in the schema. NEVER guess required values you don't have.",
          "4. List every required field that you could not confidently fill in `missing_fields` with the field key.",
          "5. If — and ONLY if — at least one required field is missing AND a single short follow-up question would resolve it, set `ask_user_question` to that question. Otherwise leave it empty.",
          "6. Respond ONLY through the tool call. No prose.",
        ].join("\n"),
      },
      {
        role: "user",
        content: [
          `User intent: ${body.userText}`,
          `Refined query: ${body.refinedQuery}`,
          body.knownPayload && Object.keys(body.knownPayload).length
            ? `Already collected (do not re-ask): ${JSON.stringify(body.knownPayload)}`
            : "",
          `Candidates (pick one):\n${JSON.stringify(slim, null, 2)}`,
        ].filter(Boolean).join("\n\n"),
      },
    ],
    {
      name: "select_agent",
      description: "Pick an agent and propose a payload draft.",
      parameters: {
        type: "object",
        properties: {
          agent_id: { type: "string", description: "Must be one of the candidate ids." },
          rationale: { type: "string", description: "1 sentence why this agent fits." },
          payload_draft: { type: "object", description: "Best-guess payload mapped to the chosen agent's input_schema." },
          missing_fields: { type: "array", items: { type: "string" }, description: "Required field keys you could not fill." },
          ask_user_question: { type: "string", description: "Follow-up question to resolve missing fields, or empty." },
        },
        required: ["agent_id", "rationale", "payload_draft", "missing_fields"],
      },
    },
  );
  if (!result) return jsonResp({ ok: false, reason: "ai_failed" }, 502);

  // Validate the agent_id is actually in the candidate set (defense in depth).
  const ids = new Set(body.candidates.map((c) => c.id));
  if (!ids.has(String(result.agent_id))) {
    return jsonResp({ ok: false, reason: "ai_picked_unknown_agent", agent_id: result.agent_id }, 502);
  }
  return jsonResp({ ok: true, ...result });
}

async function handleSynthesize(body: SynthesizeBody) {
  const truncated = JSON.stringify(body.output ?? null).slice(0, 4000);
  const result = await callAI(
    [
      {
        role: "system",
        content: [
          "You are the QuickSilver result synthesizer.",
          "Given an agent's raw JSON output, produce a short natural-language answer for the user and a list of structured highlights.",
          "Be concrete. No marketing fluff. If the output indicates a failure or empty result, say so plainly.",
          "Highlights should be the 1-4 most important facts (e.g. metrics, counts, severities). Skip if the output has no notable structure.",
        ].join("\n"),
      },
      {
        role: "user",
        content: [
          `User originally asked: ${body.userQuery}`,
          `Agent: ${body.agentName}`,
          `Raw output (JSON, possibly truncated): ${truncated}`,
        ].join("\n\n"),
      },
    ],
    {
      name: "summarize",
      description: "Return a short NL summary plus structured highlights.",
      parameters: {
        type: "object",
        properties: {
          short_answer: { type: "string", description: "1-3 sentences answering the user." },
          highlights: {
            type: "array",
            items: {
              type: "object",
              properties: {
                label: { type: "string" },
                value: { type: "string" },
                severity: { type: "string", enum: ["info", "good", "warn", "bad"] },
              },
              required: ["label", "value"],
            },
          },
        },
        required: ["short_answer", "highlights"],
      },
    },
  );
  if (!result) return jsonResp({ ok: false, reason: "ai_failed" }, 502);
  return jsonResp({ ok: true, ...result });
}

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: corsHeaders });
  if (req.method !== "POST") return jsonResp({ ok: false, reason: "method_not_allowed" }, 405);

  // Auth — require a valid user JWT (function deploys with verify_jwt=false; we check in code).
  const auth = req.headers.get("authorization") ?? "";
  if (!auth.toLowerCase().startsWith("bearer ")) {
    return jsonResp({ ok: false, reason: "unauthorized" }, 401);
  }
  const supaUrl = Deno.env.get("SUPABASE_URL")!;
  const anonKey = Deno.env.get("SUPABASE_ANON_KEY")!;
  const userClient = createClient(supaUrl, anonKey, {
    global: { headers: { Authorization: auth } },
  });
  const { data: userData, error: userErr } = await userClient.auth.getUser();
  if (userErr || !userData?.user) return jsonResp({ ok: false, reason: "unauthorized" }, 401);

  const body = (await req.json().catch(() => null)) as Body | null;
  if (!body || typeof body !== "object" || !("mode" in body)) {
    return jsonResp({ ok: false, reason: "invalid_body" }, 400);
  }

  try {
    if (body.mode === "classify") {
      if (typeof body.text !== "string" || !body.text.trim()) {
        return jsonResp({ ok: false, reason: "text_required" }, 400);
      }
      return await handleClassify(body);
    }
    if (body.mode === "select") {
      if (!Array.isArray(body.candidates) || body.candidates.length === 0) {
        return jsonResp({ ok: false, reason: "no_candidates" }, 400);
      }
      return await handleSelect(body);
    }
    if (body.mode === "synthesize") {
      return await handleSynthesize(body);
    }
    if (body.mode === "embed") {
      if (typeof body.text !== "string") {
        return jsonResp({ ok: false, reason: "text_required" }, 400);
      }
      const embedding = await embedText(body.text);
      return jsonResp({ ok: true, embedding, dim: embedding.length, model: EMBED_MODEL });
    }
    return jsonResp({ ok: false, reason: "unknown_mode" }, 400);
  } catch (e) {
    console.error("semantic-gateway error", e);
    return jsonResp({ ok: false, reason: (e as Error).message ?? "internal_error" }, 500);
  }
});
