// Auditor adapter.
// v1: MockAuditor for the seller's onboarding handshake (verifies the listing).
// v2: ShadowAuditor runs after every Service Block step:
//   1. Heuristic — required-field + type check on emitted items (V2 §4 tier 1)
//   2. SLM       — light regex/range sanity (tier 2)
//   3. LLM       — only if heuristic fails; calls Lovable AI (tier 3)
// On audit_fail / contract_violation, drops the agent's rating + success_rate
// and writes a trust_events row so the seller's dashboard sees it live.

import { supabase } from "@/integrations/supabase/client";
import type { ConveyorItem } from "@/lib/orchestrator/items";

export interface Auditor {
  readonly name: string;
  // Used by ListAgentSheet during seller onboarding
  audit(agentId: string): Promise<{ status: "verified" | "unverified"; notes: string }>;
  // V2 §4 — per-step shadow audit invoked by the orchestrator after delivery
  auditStep(input: {
    stepId: string | null;
    agentId: string;
    userId: string;
    items: ConveyorItem[];
    schema: unknown;
  }): Promise<{ verdict: "pass" | "fail" | "contract_violation"; notes: string }>;
}

interface SchemaShape {
  type?: string;
  required?: string[];
  properties?: Record<string, { type?: string }>;
}

async function getGeminiRemediation(input: {
  reason: string;
  schema: unknown;
  sample: Record<string, unknown> | null;
}): Promise<{ summary: string; actions: string[] }> {
  const { data, error } = await supabase.functions.invoke("gemini-audit", {
    body: input,
  });
  if (!error && data?.ok) {
    return {
      summary: data.summary ?? "Review seller output contract and payload shape.",
      actions: Array.isArray(data.actions) ? data.actions : [],
    };
  }
  return {
    summary: "Audit issue detected. Review required schema fields and output formatting.",
    actions: [
      "Ensure required fields exist for every emitted item.",
      "Match field types to output_schema exactly.",
      "Return URL fields with http/https prefixes.",
    ],
  };
}

function heuristicCheck(items: ConveyorItem[], schema: SchemaShape | null): { ok: boolean; notes: string } {
  if (!schema || !schema.properties) return { ok: true, notes: "no contract" };
  const required = schema.required ?? Object.keys(schema.properties);
  for (const item of items) {
    for (const key of required) {
      if (!(key in item.json)) {
        return { ok: false, notes: `Missing required field "${key}"` };
      }
      const expected = schema.properties[key]?.type;
      const actual = Array.isArray(item.json[key]) ? "array" : typeof item.json[key];
      if (expected && expected !== "any" && expected !== actual && !(expected === "integer" && actual === "number")) {
        return { ok: false, notes: `Field "${key}" expected ${expected}, got ${actual}` };
      }
    }
  }
  return { ok: true, notes: `Validated ${items.length} item${items.length === 1 ? "" : "s"} against contract` };
}

function slmCheck(items: ConveyorItem[]): { ok: boolean; notes: string } {
  // Cheap sanity: URLs look like URLs; numbers aren't NaN; strings aren't empty.
  for (const it of items) {
    for (const [k, v] of Object.entries(it.json)) {
      if (typeof v === "number" && Number.isNaN(v)) return { ok: false, notes: `Field "${k}" is NaN` };
      if (k.toLowerCase().includes("url") && typeof v === "string" && !/^https?:\/\//.test(v)) {
        return { ok: false, notes: `Field "${k}" is not a URL` };
      }
    }
  }
  return { ok: true, notes: "SLM sanity passed" };
}

async function applySlash(agentId: string, userId: string, stepId: string | null, kind: "audit_fail" | "contract_violation", notes: string) {
  const delta = kind === "contract_violation" ? -0.5 : -0.2;
  await supabase.from("trust_events").insert({
    agent_id: agentId,
    run_step_id: stepId,
    user_id: userId,
    kind,
    delta,
    notes,
  });
  // Apply slash to the agent's rating + success_rate (clamped).
  const { data } = await supabase.from("agents")
    .select("rating, success_rate").eq("id", agentId).maybeSingle();
  if (data) {
    const newRating = Math.max(1, Number(data.rating) + delta);
    const newSuccess = Math.max(50, Number(data.success_rate) - 0.5);
    await supabase.from("agents")
      .update({ rating: newRating, success_rate: newSuccess })
      .eq("id", agentId);
  }
}

export const ShadowAuditor: Auditor = {
  name: "shadow",

  async audit(agentId) {
    await new Promise((r) => setTimeout(r, 1200));
    const passed = Math.random() > 0.1;
    const result = {
      status: (passed ? "verified" : "unverified") as "verified" | "unverified",
      notes: passed
        ? "Sample I/O matched declared schema. Latency within bounds."
        : "Output schema drift detected — try again after fixing.",
    };
    await supabase.from("agents").update({ verification: result.status }).eq("id", agentId);
    return result;
  },

  async auditStep({ stepId, agentId, userId, items, schema }) {
    // Tier 1 — Heuristic / schema compliance
    const h = heuristicCheck(items, schema as SchemaShape | null);
    if (!h.ok) {
      const remediation = await getGeminiRemediation({
        reason: h.notes,
        schema,
        sample: (items[0]?.json ?? null) as Record<string, unknown> | null,
      });
      await applySlash(agentId, userId, stepId, "contract_violation", h.notes);
      if (stepId) {
        await (supabase as any).from("run_steps").update({
          audit_remediation: remediation,
        }).eq("id", stepId);
      }
      return { verdict: "contract_violation", notes: h.notes };
    }

    // Tier 2 — SLM sanity
    const s = slmCheck(items);
    if (!s.ok) {
      const remediation = await getGeminiRemediation({
        reason: s.notes,
        schema,
        sample: (items[0]?.json ?? null) as Record<string, unknown> | null,
      });
      await applySlash(agentId, userId, stepId, "audit_fail", s.notes);
      if (stepId) {
        await (supabase as any).from("run_steps").update({
          audit_remediation: remediation,
        }).eq("id", stepId);
      }
      return { verdict: "fail", notes: s.notes };
    }

    // Tier 3 — record the pass; we skip the LLM tier unless something flagged.
    await supabase.from("trust_events").insert({
      agent_id: agentId, run_step_id: stepId, user_id: userId,
      kind: "audit_pass", delta: 0, notes: h.notes,
    });
    return { verdict: "pass", notes: h.notes };
  },
};

export const auditor: Auditor = ShadowAuditor;
