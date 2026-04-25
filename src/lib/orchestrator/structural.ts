// V2 §2.2 — Structural Blocks. Free, deterministic, run locally; never
// debit the wallet, never emit an audit event.

import type { ConveyorItem } from "./items";
import { pick } from "./items";

export type SplitterOp = "eq" | "neq" | "gt" | "lt" | "truthy" | "exists";

export interface SplitterRule {
  field: string;            // dotted path
  op: SplitterOp;
  value?: string | number;  // ignored for truthy/exists
}

/** Routes items into named output handles based on the first matching rule. */
export function runSplitter(
  items: ConveyorItem[],
  rule: SplitterRule,
): { match: ConveyorItem[]; rest: ConveyorItem[] } {
  const match: ConveyorItem[] = [];
  const rest: ConveyorItem[] = [];
  for (const it of items) {
    (testRule(it, rule) ? match : rest).push(it);
  }
  return { match, rest };
}

function testRule(item: ConveyorItem, r: SplitterRule): boolean {
  const v = pick(item, r.field);
  switch (r.op) {
    case "exists": return v !== undefined && v !== null;
    case "truthy": return Boolean(v);
    case "eq":     return String(v) === String(r.value ?? "");
    case "neq":    return String(v) !== String(r.value ?? "");
    case "gt":     return Number(v) > Number(r.value ?? 0);
    case "lt":     return Number(v) < Number(r.value ?? 0);
  }
}

/** Synchronization barrier — concatenates streams from multiple inputs. */
export function runCollector(streams: ConveyorItem[][]): ConveyorItem[] {
  return streams.flatMap((s, idx) =>
    s.map((it) => ({ ...it, json: { ...it.json, _source: idx } })),
  );
}

/** Flattens a nested array at `path` into individual items for parallelization. */
export function runIterator(items: ConveyorItem[], path: string): ConveyorItem[] {
  const out: ConveyorItem[] = [];
  for (const it of items) {
    const arr = pick(it, path);
    if (Array.isArray(arr)) {
      for (const entry of arr) {
        const json =
          entry && typeof entry === "object" && !Array.isArray(entry)
            ? (entry as Record<string, unknown>)
            : { value: entry };
        out.push({ json, binary_id: null });
      }
    } else {
      out.push(it); // pass through if path isn't an array
    }
  }
  return out;
}

/** Maps + cleans fields. mappings = { newKey: "$.dotted.path" }. */
export function runFormatter(
  items: ConveyorItem[],
  mappings: Record<string, string>,
): ConveyorItem[] {
  const entries = Object.entries(mappings);
  if (entries.length === 0) return items;
  return items.map((it) => {
    const json: Record<string, unknown> = {};
    for (const [newKey, expr] of entries) {
      const path = expr.replace(/^\$\.?/, "");
      json[newKey] = pick(it, path);
    }
    return { json, binary_id: it.binary_id ?? null };
  });
}
