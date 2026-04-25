// Shared types for the QuickSilver Semantic Gateway state machine.

import type { Agent, AgentCategory } from "@/types/agent";
import type { ReceiptLine } from "@/lib/orchestrator";
import type { FieldDef, ParsedSchema } from "@/components/discovery/SchemaForm";

export type GatewayPhase =
  | "idle"
  | "intent"
  | "discover"
  | "choose"
  | "select"
  | "validate"
  | "gather"
  | "confirm"
  | "invoke"
  | "synthesize"
  | "done"
  | "error";

export interface AgentManifest {
  id: string;
  name: string;
  skill: string;
  category: AgentCategory;
  description: string;
  input_schema?: unknown;
  sample_output?: unknown;
  price_usdc: number;
  rating: number;
  latency_ms: number;
}

export interface Highlight {
  label: string;
  value: string;
  severity?: "info" | "good" | "warn" | "bad";
}

export interface GatewayContext {
  trace_id: string;
  max_budget: number;
  priority: "standard" | "high";
}

export interface GatewayEnvelope {
  agent_id: string;
  payload: Record<string, unknown>;
  context: GatewayContext;
}

export type GatewayMessage =
  | { id: string; role: "user"; text: string }
  | { id: string; role: "assistant"; text: string; highlights?: Highlight[]; agentName?: string }
  | { id: string; role: "system"; text: string }
  /** SLM has identified a single short follow-up question for the user. */
  | { id: string; role: "ask"; text: string; missingField: FieldDef }
  /** Multiple/complex fields missing → render embedded form. */
  | { id: string; role: "form"; parsed: ParsedSchema; agent: Agent; missingKeys: string[]; prefill: Record<string, unknown> }
  /** Top-N candidate cards — user picks which agent to invoke. */
  | { id: string; role: "choose"; candidates: AgentManifest[] }
  /** Receipt CTA after a successful run. */
  | { id: string; role: "receipt"; line: ReceiptLine };

export interface GatewayState {
  traceId: string;
  userText: string;
  refinedQuery?: string;
  category?: AgentCategory | "all";
  candidates?: AgentManifest[];
  chosenAgent?: Agent;
  /** Set when the user explicitly picks an agent from the choose step. */
  chosenAgentId?: string;
  parsedSchema?: ParsedSchema;
  /** Accumulated payload across turns (initial draft + user-provided answers). */
  payload: Record<string, unknown>;
  envelope?: GatewayEnvelope;
  receipt?: ReceiptLine;
  result?: { raw: unknown; nl: string; highlights: Highlight[] };
  error?: string;
}
