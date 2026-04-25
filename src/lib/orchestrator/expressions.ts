// V2 §6 — Expression runtime. Resolves {{ $node["Name"].json.field }}
// references at runtime against the live item streams produced by upstream
// nodes during a simulated run.

import type { ConveyorItem } from "./items";
import { pick } from "./items";

export type RunContext = Map<string, ConveyorItem[]>; // nodeLabel → emitted items

const EXPR_RE = /\{\{\s*\$node\["([^"]+)"\]\.json(?:\.([\w.]+))?\s*\}\}/g;

export function resolveExpression(template: string, ctx: RunContext): string {
  if (!template || !template.includes("{{")) return template;
  return template.replace(EXPR_RE, (_, nodeLabel: string, path: string | undefined) => {
    const items = ctx.get(nodeLabel);
    if (!items || items.length === 0) return "";
    const v = pick(items[0], path ?? "");
    if (v == null) return "";
    return typeof v === "string" ? v : JSON.stringify(v);
  });
}

/** Lists the variable references inside a template (for autocomplete / lint). */
export function listReferences(template: string): Array<{ node: string; path: string }> {
  const out: Array<{ node: string; path: string }> = [];
  if (!template) return out;
  let m: RegExpExecArray | null;
  const re = new RegExp(EXPR_RE.source, "g");
  while ((m = re.exec(template))) out.push({ node: m[1], path: m[2] ?? "" });
  return out;
}
