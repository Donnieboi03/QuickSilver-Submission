import { corsHeaders } from "https://esm.sh/@supabase/supabase-js@2.95.0/cors";

type Body = {
  reason: string;
  schema?: unknown;
  sample?: unknown;
};

async function callGemini(prompt: string): Promise<string | null> {
  const apiKey = Deno.env.get("GEMINI_API_KEY");
  if (!apiKey) return null;
  const model = Deno.env.get("GEMINI_MODEL") ?? "gemini-1.5-flash";
  const url = `https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent?key=${apiKey}`;
  const res = await fetch(url, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      contents: [{ role: "user", parts: [{ text: prompt }] }],
      generationConfig: { temperature: 0.2, maxOutputTokens: 320 },
    }),
  });
  if (!res.ok) return null;
  const json = await res.json();
  return json?.candidates?.[0]?.content?.parts?.[0]?.text ?? null;
}

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: corsHeaders });
  if (req.method !== "POST") return json({ ok: false, reason: "method_not_allowed" }, 405);
  if (!Deno.env.get("GEMINI_API_KEY")) {
    return json({
      ok: false,
      reason: "missing_gemini_env",
      required: ["GEMINI_API_KEY"],
    }, 500);
  }
  const body = (await req.json().catch(() => null)) as Body | null;
  if (!body?.reason) return json({ ok: false, reason: "invalid_body" }, 400);

  const prompt = [
    "You are an API conformance auditor.",
    "Generate concise remediation guidance for sellers.",
    `Failure reason: ${body.reason}`,
    `Schema: ${JSON.stringify(body.schema ?? null)}`,
    `Sample payload: ${JSON.stringify(body.sample ?? null)}`,
    "Return 1 short summary sentence and 3 bullet actions in plain text.",
  ].join("\n");

  const llm = await callGemini(prompt);
  if (!llm) return json({ ok: false, reason: "gemini_request_failed" }, 502);

  const lines = llm.split("\n").map((l: string) => l.trim()).filter(Boolean);
  const summary = lines[0] ?? "Review schema conformance.";
  const actions = lines.slice(1, 4).map((l: string) => l.replace(/^[-*]\s*/, ""));
  return json({ ok: true, summary, actions, provider: "gemini" });
});

function json(payload: unknown, status = 200) {
  return new Response(JSON.stringify(payload), {
    headers: { ...corsHeaders, "Content-Type": "application/json" },
    status,
  });
}
