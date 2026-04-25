// Builds the canonical x402 JSON envelope sent to agents.
// {
//   "agent_id": "uuid",
//   "payload": { ... mapped to agent.input_schema ... },
//   "context": { "trace_id": "...", "max_budget": 0.01, "priority": "standard" }
// }

import type { GatewayContext, GatewayEnvelope } from "./types";

export function newTraceId(): string {
  // RFC4122 v4-ish — good enough for trace correlation, not for crypto.
  if (typeof crypto !== "undefined" && "randomUUID" in crypto) {
    return crypto.randomUUID();
  }
  return "tr-" + Math.random().toString(36).slice(2) + Date.now().toString(36);
}

export function buildEnvelope(
  agentId: string,
  payload: Record<string, unknown>,
  ctx: GatewayContext,
): GatewayEnvelope {
  return { agent_id: agentId, payload, context: ctx };
}
