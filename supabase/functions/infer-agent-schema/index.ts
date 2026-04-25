// Infer a JSON Schema for an agent's input from natural-language metadata.
// Owner-gated: only the agent owner (or unauthenticated callers passing raw
// metadata, used by the bootstrap backfill script) can invoke it.
import { createClient } from "https://esm.sh/@supabase/supabase-js@2.45.0";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers":
    "authorization, x-client-info, apikey, content-type",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
};

interface Body {
  agent_id?: string;
  // Used by the bootstrap script (no agent row yet, or service-role caller).
  raw?: {
    name: string;
    skill: string;
    category: string;
    description: string;
    sample_output?: unknown;
  };
}

const SYSTEM = [
  "You are an API contract designer for an x402 agent marketplace.",
  "Given an agent's name, category, description, and (optional) sample output,",
  "infer the JSON Schema for its INPUT — what a buyer must send to invoke it.",
  "Rules:",
  "- Use type:'object' with explicit `properties` and `required` arrays.",
  "- Prefer 1–4 fields. Only include fields you are confident the agent needs.",
  "- Use enum when the field has a small fixed set of values (e.g. ticker symbols, models).",
  "- Use `description` on every field — keep it under 80 chars.",
  "- Use `format:'textarea'` for free-form prompts > 200 chars expected.",
  "- Use type:'number' for numeric inputs, type:'boolean' for flags.",
  "- DO NOT invent auth, api_key, or wallet fields — payment is handled by the protocol.",
  "- DO NOT add output fields. Input only.",
].join("\n");

async function inferSchema(input: {
  name: string;
  skill: string;
  category: string;
  description: string;
  sample_output?: unknown;
}): Promise<{ schema: unknown; reasoning: string } | null> {
  const apiKey = Deno.env.get("LOVABLE_API_KEY");
  if (!apiKey) return null;

  const userMsg = [
    `Agent: ${input.name}`,
    `Skill tag: ${input.skill}`,
    `Category: ${input.category}`,
    `Description: ${input.description}`,
    input.sample_output != null
      ? `Sample OUTPUT (for context only — do not mirror in input): ${JSON.stringify(input.sample_output).slice(0, 600)}`
      : "",
  ]
    .filter(Boolean)
    .join("\n");

  const res = await fetch("https://ai.gateway.lovable.dev/v1/chat/completions", {
    method: "POST",
    headers: {
      Authorization: `Bearer ${apiKey}`,
      "Content-Type": "application/json",
    },
    body: JSON.stringify({
      model: "google/gemini-2.5-flash",
      messages: [
        { role: "system", content: SYSTEM },
        { role: "user", content: userMsg },
      ],
      tools: [
        {
          type: "function",
          function: {
            name: "set_input_schema",
            description: "Return the inferred JSON Schema for agent input.",
            parameters: {
              type: "object",
              properties: {
                schema: {
                  type: "object",
                  description: "JSON Schema object describing the input.",
                  properties: {
                    type: { type: "string", enum: ["object"] },
                    properties: { type: "object" },
                    required: { type: "array", items: { type: "string" } },
                  },
                  required: ["type", "properties"],
                },
                reasoning: {
                  type: "string",
                  description: "1-sentence rationale for the chosen fields.",
                },
              },
              required: ["schema", "reasoning"],
            },
          },
        },
      ],
      tool_choice: { type: "function", function: { name: "set_input_schema" } },
    }),
  });

  if (!res.ok) {
    console.error("AI gateway error", res.status, await res.text());
    return null;
  }
  const json = await res.json();
  const call = json?.choices?.[0]?.message?.tool_calls?.[0];
  if (!call?.function?.arguments) return null;
  try {
    const parsed = JSON.parse(call.function.arguments);
    if (!parsed?.schema || typeof parsed.schema !== "object") return null;
    return { schema: parsed.schema, reasoning: parsed.reasoning ?? "" };
  } catch {
    return null;
  }
}

function jsonResp(payload: unknown, status = 200) {
  return new Response(JSON.stringify(payload), {
    status,
    headers: { ...corsHeaders, "Content-Type": "application/json" },
  });
}

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: corsHeaders });
  if (req.method !== "POST") return jsonResp({ ok: false, reason: "method_not_allowed" }, 405);

  const body = (await req.json().catch(() => null)) as Body | null;
  if (!body) return jsonResp({ ok: false, reason: "invalid_body" }, 400);

  const supaUrl = Deno.env.get("SUPABASE_URL")!;
  const serviceRole = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!;
  const anonKey = Deno.env.get("SUPABASE_ANON_KEY")!;
  const auth = req.headers.get("authorization") ?? "";

  // Path A: caller provided raw metadata.
  // Allowed when (a) the caller is the service role (bootstrap script), or
  // (b) the caller is an authenticated user (sellers drafting a listing).
  if (body.raw) {
    const isServiceRole = auth.includes(serviceRole);
    if (!isServiceRole) {
      const userClient = createClient(supaUrl, anonKey, {
        global: { headers: { Authorization: auth } },
      });
      const { data: userData } = await userClient.auth.getUser();
      if (!userData?.user) {
        return jsonResp({ ok: false, reason: "auth_required_for_raw" }, 401);
      }
    }
    const out = await inferSchema(body.raw);
    if (!out) return jsonResp({ ok: false, reason: "ai_inference_failed" }, 502);
    return jsonResp({ ok: true, ...out });
  }

  // Path B: agent_id — verify the caller owns the agent.
  if (!body.agent_id) return jsonResp({ ok: false, reason: "agent_id_required" }, 400);

  const userClient = createClient(supaUrl, anonKey, {
    global: { headers: { Authorization: req.headers.get("authorization") ?? "" } },
  });
  const { data: userData } = await userClient.auth.getUser();
  if (!userData?.user) return jsonResp({ ok: false, reason: "unauthorized" }, 401);

  const admin = createClient(supaUrl, serviceRole);
  const { data: agent, error } = await admin
    .from("agents")
    .select("id, owner_id, name, skill, category, description, sample_output")
    .eq("id", body.agent_id)
    .maybeSingle();
  if (error || !agent) return jsonResp({ ok: false, reason: "agent_not_found" }, 404);
  if (agent.owner_id !== userData.user.id) {
    return jsonResp({ ok: false, reason: "not_owner" }, 403);
  }

  const out = await inferSchema({
    name: agent.name,
    skill: agent.skill,
    category: String(agent.category),
    description: agent.description,
    sample_output: agent.sample_output,
  });
  if (!out) return jsonResp({ ok: false, reason: "ai_inference_failed" }, 502);
  return jsonResp({ ok: true, ...out });
});
