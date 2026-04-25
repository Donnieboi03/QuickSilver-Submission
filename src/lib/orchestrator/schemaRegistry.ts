// V2 §5 — Schema-driven UI. Walks the canvas DAG and resolves the upstream
// output schema for every node so structural blocks (Splitter / Formatter)
// and LLM prompts can offer field autocomplete instead of hard-coded keys.

import { supabase } from "@/integrations/supabase/client";
import type { CanvasGraph, SkillBlockData } from ".";

export type JsonSchema = {
  type?: string;
  properties?: Record<string, JsonSchema>;
  required?: string[];
  items?: JsonSchema;
};

export interface ResolvedSchema {
  fields: string[];      // dotted field names available downstream
  schema: JsonSchema | null;
  source: "agent" | "structural" | "passthrough" | "unknown";
}

/** Infer a JSON Schema from a sample value (used by the seller's contract editor). */
export function inferSchema(value: unknown): JsonSchema {
  if (value === null || value === undefined) return { type: "string" };
  if (Array.isArray(value)) {
    const sample = value.length ? value[0] : null;
    return { type: "array", items: inferSchema(sample) };
  }
  const t = typeof value;
  if (t === "object") {
    const props: Record<string, JsonSchema> = {};
    for (const [k, v] of Object.entries(value as Record<string, unknown>)) {
      props[k] = inferSchema(v);
    }
    return { type: "object", properties: props, required: Object.keys(props) };
  }
  if (t === "number") return { type: "number" };
  if (t === "boolean") return { type: "boolean" };
  return { type: "string" };
}

/** Flatten an object schema into "a", "a.b", "a.b.c" dotted field paths. */
export function listFields(schema: JsonSchema | null, prefix = "", depth = 0): string[] {
  if (!schema || depth > 3) return [];
  if (schema.type !== "object" || !schema.properties) return prefix ? [prefix] : [];
  const out: string[] = [];
  for (const [k, child] of Object.entries(schema.properties)) {
    const path = prefix ? `${prefix}.${k}` : k;
    out.push(path);
    if (child.type === "object") out.push(...listFields(child, path, depth + 1));
  }
  return out;
}

/**
 * Build a Map<nodeId, ResolvedSchema> for the given graph. Service blocks pull
 * their declared output_schema from the agents table; structural blocks adapt
 * the upstream schema (Iterator unwraps arrays, Formatter rewrites keys, etc.).
 */
export async function buildRegistry(graph: CanvasGraph): Promise<Map<string, ResolvedSchema>> {
  const registry = new Map<string, ResolvedSchema>();

  // 1. Pre-fetch all pinned-agent schemas in one query.
  const pinnedIds = Array.from(
    new Set(
      graph.nodes
        .map((n) => n.data.pinnedAgentId)
        .filter((id): id is string => !!id),
    ),
  );
  const agentSchemas = new Map<string, JsonSchema | null>();
  if (pinnedIds.length) {
    const { data } = await supabase
      .from("agents")
      .select("id,output_schema")
      .in("id", pinnedIds);
    for (const row of data ?? []) {
      agentSchemas.set(row.id as string, (row.output_schema ?? null) as JsonSchema | null);
    }
  }

  // 2. Process nodes in definition order — fine for v1, the UI builds linear DAGs.
  const incoming = new Map<string, string[]>();
  for (const e of graph.edges) {
    const list = incoming.get(e.target) ?? [];
    list.push(e.source);
    incoming.set(e.target, list);
  }

  for (const node of graph.nodes) {
    const data = node.data as SkillBlockData;
    const upstreamSchemas = (incoming.get(node.id) ?? [])
      .map((src) => registry.get(src)?.schema ?? null)
      .filter((s): s is JsonSchema => !!s);

    let resolved: ResolvedSchema;

    if (data.kind === "structural") {
      resolved = resolveStructural(data, upstreamSchemas);
    } else if (data.pinnedAgentId && agentSchemas.has(data.pinnedAgentId)) {
      const schema = agentSchemas.get(data.pinnedAgentId) ?? null;
      resolved = { schema, fields: listFields(schema), source: "agent" };
    } else {
      // Unknown — fall back to upstream so prompt autocomplete still works.
      const passthrough = upstreamSchemas[0] ?? null;
      resolved = { schema: passthrough, fields: listFields(passthrough), source: "passthrough" };
    }

    registry.set(node.id, resolved);
  }

  return registry;
}

function resolveStructural(data: SkillBlockData, upstream: JsonSchema[]): ResolvedSchema {
  const first = upstream[0] ?? null;
  switch (data.skillKey) {
    case "iterator": {
      // Unwrap the array at iteratorPath
      const path = data.config.iteratorPath?.split(".") ?? [];
      let cur: JsonSchema | null = first;
      for (const k of path) {
        cur = cur?.properties?.[k] ?? null;
      }
      const itemSchema = cur?.items ?? null;
      return { schema: itemSchema, fields: listFields(itemSchema), source: "structural" };
    }
    case "formatter": {
      const m = data.config.formatterMappings ?? {};
      const props: Record<string, JsonSchema> = {};
      for (const k of Object.keys(m)) props[k] = { type: "string" };
      const schema: JsonSchema = { type: "object", properties: props };
      return { schema, fields: Object.keys(props), source: "structural" };
    }
    case "collector":
    case "splitter":
    default:
      return { schema: first, fields: listFields(first), source: "structural" };
  }
}
