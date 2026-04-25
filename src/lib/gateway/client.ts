// Thin wrapper around the semantic-gateway edge function.
import { supabase } from "@/integrations/supabase/client";
import type { AgentManifest, Highlight } from "./types";

export interface ClassifyResult {
  category: "llm" | "data" | "a2a" | "compute" | "depin" | "all";
  refinedQuery: string;
  hint?: string;
}

export interface SelectResult {
  agent_id: string;
  rationale: string;
  payload_draft: Record<string, unknown>;
  missing_fields: string[];
  ask_user_question?: string;
}

export interface SynthesizeResult {
  short_answer: string;
  highlights: Highlight[];
}

async function call<T>(body: Record<string, unknown>): Promise<T> {
  const { data, error } = await supabase.functions.invoke("semantic-gateway", { body });
  if (error) throw new Error(error.message ?? "semantic-gateway invoke failed");
  if (!data || typeof data !== "object" || (data as { ok?: boolean }).ok === false) {
    const reason = (data as { reason?: string } | null)?.reason ?? "semantic-gateway returned !ok";
    throw new Error(reason);
  }
  return data as T;
}

export const gatewayClient = {
  classify(text: string) {
    return call<{ ok: true } & ClassifyResult>({ mode: "classify", text });
  },
  select(args: {
    refinedQuery: string;
    userText: string;
    candidates: AgentManifest[];
    knownPayload?: Record<string, unknown>;
  }) {
    return call<{ ok: true } & SelectResult>({ mode: "select", ...args });
  },
  synthesize(args: { userQuery: string; agentName: string; output: unknown }) {
    return call<{ ok: true } & SynthesizeResult>({ mode: "synthesize", ...args });
  },
};
