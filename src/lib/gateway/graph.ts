// QuickSilver Semantic Gateway — in-house typed state graph.
//
// Nodes are pure async functions: (state) => Partial<state> | { goto } | { yield }.
// The runtime calls them in order, threading state, and surfaces lifecycle events
// to the UI (phase chips, message thread, inline forms).
//
// We intentionally avoid a heavyweight LangGraph dep — the graph is tiny, fully
// typed, easy to unit-test, and ships zero new runtime bytes to the client.

import { supabase } from "@/integrations/supabase/client";
import { AGENT_PUBLIC_COLS, type Agent, type AgentCategory } from "@/types/agent";
import { discoverAgents, type DiscoveryCause } from "@/lib/discovery/discover";
import { orchestrator, type CanvasGraph, type ReceiptLine } from "@/lib/orchestrator";
import {
  buildZodSchema,
  coerceValues,
  gatherStrategy,
  missingRequired,
  parseInputSchema,
  type FieldDef,
  type ParsedSchema,
} from "@/components/discovery/SchemaForm";
import { gatewayClient } from "./client";
import { buildEnvelope, newTraceId } from "./envelope";
import type {
  AgentManifest,
  GatewayEnvelope,
  GatewayPhase,
  GatewayState,
  Highlight,
} from "./types";

// ── Public events ─────────────────────────────────────────────────────────

export type GatewayEvent =
  | { type: "phase"; phase: GatewayPhase }
  | { type: "assistant"; text: string; highlights?: Highlight[]; agentName?: string }
  | { type: "system"; text: string }
  | { type: "ask"; question: string; missingField: FieldDef }
  | { type: "form"; parsed: ParsedSchema; agent: Agent; missingKeys: string[]; prefill: Record<string, unknown> }
  | { type: "choose"; candidates: AgentManifest[] }
  | { type: "receipt"; line: ReceiptLine }
  | { type: "error"; message: string }
  | { type: "done" };

export interface GatewayDeps {
  userId: string;
  /** wallet.maxPerTask, used by the confirm node. */
  maxPerTask?: number;
  /** wallet balance, used by the confirm node. */
  balance?: number;
  emit: (event: GatewayEvent) => void;
}

// ── Node return types ─────────────────────────────────────────────────────

type NodeName =
  | "intent"
  | "discover"
  | "choose"
  | "select"
  | "validate"
  | "gather"
  | "confirm"
  | "invoke"
  | "synthesize"
  | "end";

type NodeResult =
  | { patch?: Partial<GatewayState>; goto: NodeName }
  | { patch?: Partial<GatewayState>; yieldFor: "user_input" | "form_input" | "budget_confirm" | "agent_choice" }
  | { patch?: Partial<GatewayState>; done: true }
  | { error: string };

// ── Helpers ───────────────────────────────────────────────────────────────

async function fetchAgentById(id: string): Promise<Agent | null> {
  const { data } = await supabase
    .from("agents")
    .select(AGENT_PUBLIC_COLS)
    .eq("id", id)
    .maybeSingle();
  return (data as Agent | null) ?? null;
}

async function semanticDiscover(
  refinedQuery: string,
  category: AgentCategory | "all" | undefined,
): Promise<{ manifests: AgentManifest[]; cause: DiscoveryCause }> {
  // Try the canonical discoverer with the SLM's category hint…
  const limit = 10;
  const hinted = await discoverAgents({ query: refinedQuery, category, limit });
  if (hinted.agents.length > 0) {
    return { manifests: hinted.agents.map(toManifest), cause: hinted.cause };
  }
  // …if the hint starves the funnel, retry across all categories.
  if (category && category !== "all") {
    const broad = await discoverAgents({ query: refinedQuery, limit });
    if (broad.agents.length > 0) {
      return { manifests: broad.agents.map(toManifest), cause: broad.cause };
    }
    return { manifests: [], cause: broad.cause };
  }
  return { manifests: [], cause: hinted.cause };
}

function toManifest(a: Agent): AgentManifest {
  return {
    id: a.id,
    name: a.name,
    skill: a.skill,
    category: a.category,
    description: a.description,
    input_schema: a.input_schema,
    sample_output: a.sample_output,
    price_usdc: Number(a.price_usdc),
    rating: Number(a.rating),
    latency_ms: a.latency_ms,
  };
}

function validatePayload(parsed: ParsedSchema, raw: Record<string, unknown>): {
  ok: true;
  data: Record<string, unknown>;
} | {
  ok: false;
  errors: Record<string, string>;
  missing: FieldDef[];
} {
  const coerced = coerceValues(parsed.fields, raw);
  const z = buildZodSchema(parsed.fields);
  const r = z.safeParse(coerced);
  if (r.success) return { ok: true, data: r.data as Record<string, unknown> };
  const errors: Record<string, string> = {};
  for (const issue of r.error.issues) {
    const k = issue.path[0];
    if (typeof k === "string" && !errors[k]) errors[k] = issue.message;
  }
  return { ok: false, errors, missing: missingRequired(parsed, coerced) };
}

// ── Nodes ─────────────────────────────────────────────────────────────────

const nodes: Record<NodeName, (state: GatewayState, deps: GatewayDeps) => Promise<NodeResult>> = {
  async intent(state, deps) {
    deps.emit({ type: "phase", phase: "intent" });
    const r = await gatewayClient.classify(state.userText);
    return {
      patch: { refinedQuery: r.refinedQuery, category: (r.category as GatewayState["category"]) ?? "all" },
      goto: "discover",
    };
  },

  async discover(state, deps) {
    deps.emit({ type: "phase", phase: "discover" });
    const { manifests, cause } = await semanticDiscover(
      state.refinedQuery ?? state.userText,
      state.category,
    );
    if (manifests.length === 0) {
      const msg =
        cause === "embed_failed"
          ? "The semantic ranker is warming up — please retry in a few seconds."
          : `I searched the marketplace but no agents matched "${state.refinedQuery ?? state.userText}". Try a more specific phrase, or browse the shelves below.`;
      deps.emit({ type: "assistant", text: msg });
      return { patch: { candidates: [] }, done: true };
    }
    return { patch: { candidates: manifests }, goto: "choose" };
  },

  async choose(state, deps) {
    deps.emit({ type: "phase", phase: "choose" });
    const top = (state.candidates ?? []).slice(0, 3);
    if (top.length === 0) {
      return { error: "No candidates to choose from." };
    }
    // If the user already picked one (resuming after choice), skip the prompt.
    if (state.chosenAgentId) {
      return { goto: "select" };
    }
    deps.emit({ type: "choose", candidates: top });
    return { yieldFor: "agent_choice" };
  },

  async select(state, deps) {
    deps.emit({ type: "phase", phase: "select" });
    const candidates = state.candidates ?? [];
    // If the user explicitly picked an agent in the `choose` step, honor it
    // without re-running the SLM ranker (it would just re-pick the same row).
    const forcedId = state.chosenAgentId;
    let agent: Agent | null = null;
    let rationale = "";
    let payloadDraft: Record<string, unknown> = {};
    if (forcedId) {
      agent = await fetchAgentById(forcedId);
      if (!agent) return { error: `Selected agent ${forcedId} not found.` };
      rationale = "Picked by you from the top matches.";
    } else {
      const r = await gatewayClient.select({
        refinedQuery: state.refinedQuery ?? state.userText,
        userText: state.userText,
        candidates,
        knownPayload: state.payload,
      });
      agent = await fetchAgentById(r.agent_id);
      if (!agent) return { error: `Selected agent ${r.agent_id} not found.` };
      rationale = r.rationale;
      payloadDraft = r.payload_draft;
    }
    const parsed = parseInputSchema(agent.input_schema, agent.skill);
    // Merge SLM draft over any prior payload — user-confirmed values win.
    const mergedPayload = { ...payloadDraft, ...state.payload };
    deps.emit({
      type: "system",
      text: `Selected **${agent.name}** — ${rationale}`,
    });
    return {
      patch: { chosenAgent: agent, parsedSchema: parsed, payload: mergedPayload },
      goto: "validate",
    };
  },

  async validate(state, deps) {
    deps.emit({ type: "phase", phase: "validate" });
    const parsed = state.parsedSchema!;
    const result = validatePayload(parsed, state.payload);
    if (result.ok) {
      return { patch: { payload: result.data }, goto: "confirm" };
    }
    return { patch: {}, goto: "gather" };
  },

  async gather(state, deps) {
    deps.emit({ type: "phase", phase: "gather" });
    const parsed = state.parsedSchema!;
    const missing = missingRequired(parsed, state.payload);
    if (missing.length === 0) {
      // Validation failed for a non-missing reason (bad type / range). Render form so the user can correct.
      deps.emit({
        type: "form",
        parsed,
        agent: state.chosenAgent!,
        missingKeys: parsed.fields.map((f) => f.key),
        prefill: state.payload,
      });
      return { yieldFor: "form_input" };
    }
    const strategy = gatherStrategy(missing);
    if (strategy === "ask") {
      const f = missing[0];
      const enumHint = f.enumValues?.length ? ` Options: ${f.enumValues.join(", ")}.` : "";
      const question = `What should I use for **${f.label}**?${enumHint}${f.description ? ` (${f.description})` : ""}`;
      deps.emit({ type: "ask", question, missingField: f });
      return { yieldFor: "user_input" };
    }
    deps.emit({
      type: "form",
      parsed,
      agent: state.chosenAgent!,
      missingKeys: missing.map((f) => f.key),
      prefill: state.payload,
    });
    return { yieldFor: "form_input" };
  },

  async confirm(state, deps) {
    deps.emit({ type: "phase", phase: "confirm" });
    const price = Number(state.chosenAgent!.price_usdc);
    if (deps.balance !== undefined && deps.balance < price) {
      const err = `Wallet balance $${deps.balance.toFixed(4)} is below the price $${price.toFixed(4)}. Top up to continue.`;
      deps.emit({ type: "error", message: err });
      return { error: err };
    }
    if (deps.maxPerTask !== undefined && price > deps.maxPerTask) {
      const err = `Price $${price.toFixed(4)} exceeds your per-task cap of $${deps.maxPerTask.toFixed(4)}. Raise it in Wallet settings to continue.`;
      deps.emit({ type: "error", message: err });
      return { error: err };
    }
    const ctx = {
      trace_id: state.traceId,
      max_budget: deps.maxPerTask ?? price * 1.5,
      priority: "standard" as const,
    };
    return {
      patch: { envelope: buildEnvelope(state.chosenAgent!.id, state.payload, ctx) },
      goto: "invoke",
    };
  },

  async invoke(state, deps) {
    deps.emit({ type: "phase", phase: "invoke" });
    const agent = state.chosenAgent!;
    const envelope = state.envelope as GatewayEnvelope;
    const nodeId = "gateway-1";
    const graph: CanvasGraph = {
      nodes: [
        {
          id: nodeId,
          type: "skillBlock",
          position: { x: 0, y: 0 },
          data: {
            label: agent.skill,
            skillKey: "gateway",
            kind: "service",
            category: agent.category,
            searchTerm: agent.skill,
            config: {},
            pinnedAgentId: agent.id,
            hiredAgent: {
              name: agent.name,
              price: Number(agent.price_usdc),
              rating: Number(agent.rating),
              success_rate: Number(agent.success_rate),
              latency_ms: agent.latency_ms,
            },
          },
        },
      ],
      edges: [],
    };
    try {
      const { lines } = await orchestrator.simulateRun(graph, deps.userId, null, {}, {
        seedInputs: { [nodeId]: [{ json: envelope.payload }] },
      });
      const line = lines[0] ?? null;
      if (!line || line.status === "blocked") {
        const reason = line?.rationale ?? "Run blocked.";
        deps.emit({ type: "error", message: reason });
        return { error: reason };
      }
      deps.emit({ type: "receipt", line });
      return { patch: { receipt: line }, goto: "synthesize" };
    } catch (e) {
      const msg = (e as Error).message ?? "Invocation failed.";
      deps.emit({ type: "error", message: msg });
      return { error: msg };
    }
  },

  async synthesize(state, deps) {
    deps.emit({ type: "phase", phase: "synthesize" });
    const receipt = state.receipt!;
    const agentName = receipt.agentName;
    const synthesisInput = receipt.rawOutput ?? { preview: receipt.outputPreview, rationale: receipt.rationale, price: receipt.price };
    try {
      const synth = await gatewayClient.synthesize({
        userQuery: state.userText,
        agentName,
        output: synthesisInput,
      });
      deps.emit({
        type: "assistant",
        text: synth.short_answer,
        highlights: synth.highlights,
        agentName,
      });
      return { patch: { result: { raw: synthesisInput, nl: synth.short_answer, highlights: synth.highlights } }, done: true };
    } catch (e) {
      // Synthesis is best-effort — fall back to a plain receipt summary.
      deps.emit({
        type: "assistant",
        text: receipt.outputPreview?.trim() || `${agentName} completed your request. Tap "View receipt" for details.`,
        agentName,
      });
      return { done: true, patch: { error: (e as Error).message, result: { raw: synthesisInput, nl: receipt.outputPreview ?? "", highlights: [] } } };
    }
  },

  async end(_state, deps) {
    deps.emit({ type: "phase", phase: "done" });
    deps.emit({ type: "done" });
    return { done: true };
  },
};

// ── Runtime ───────────────────────────────────────────────────────────────

export class GatewayRuntime {
  private state: GatewayState;
  private deps: GatewayDeps;
  /** When yieldFor is set, the runtime is waiting for an external signal. */
  private waiting: "user_input" | "form_input" | "budget_confirm" | "agent_choice" | null = null;
  /** Node to resume into after the user provides input. */
  private resumeAt: NodeName = "validate";

  constructor(userText: string, deps: GatewayDeps) {
    this.deps = deps;
    this.state = {
      traceId: newTraceId(),
      userText,
      payload: {},
    };
  }

  /** Kick off the graph from the top. */
  async start(): Promise<void> {
    await this.runFrom("intent");
  }

  /** Provide a single field answer (from chat reply). */
  async answerField(field: FieldDef, raw: unknown): Promise<void> {
    if (this.waiting !== "user_input") return;
    this.state.payload = { ...this.state.payload, [field.key]: raw };
    this.waiting = null;
    await this.runFrom(this.resumeAt);
  }

  /** Provide a fully-validated payload patch from the inline form. */
  async submitForm(values: Record<string, unknown>): Promise<void> {
    if (this.waiting !== "form_input") return;
    this.state.payload = { ...this.state.payload, ...values };
    this.waiting = null;
    await this.runFrom(this.resumeAt);
  }

  /** User picked one of the top-N candidates from the choose step. */
  async pickAgent(agentId: string): Promise<void> {
    if (this.waiting !== "agent_choice") return;
    this.state.chosenAgentId = agentId;
    this.waiting = null;
    await this.runFrom("select");
  }

  /** Cancel — no further events will fire. */
  cancel(): void {
    this.waiting = null;
  }

  private async runFrom(start: NodeName): Promise<void> {
    let next: NodeName | null = start;
    while (next) {
      const fn = nodes[next];
      const result: NodeResult = await fn(this.state, this.deps);
      if ("error" in result) {
        this.state.error = result.error;
        this.deps.emit({ type: "error", message: result.error });
        this.deps.emit({ type: "phase", phase: "error" });
        return;
      }
      if (result.patch) {
        this.state = { ...this.state, ...result.patch };
      }
      if ("done" in result && result.done) {
        this.deps.emit({ type: "phase", phase: "done" });
        this.deps.emit({ type: "done" });
        return;
      }
      if ("yieldFor" in result) {
        this.waiting = result.yieldFor;
        // After form/chat input, re-validate. Agent choice resumes at select.
        this.resumeAt = result.yieldFor === "agent_choice" ? "select" : "validate";
        return;
      }
      next = "goto" in result ? result.goto : null;
    }
  }
}
