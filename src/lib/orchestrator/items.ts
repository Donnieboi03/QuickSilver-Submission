// V2 §1 — Standardized Data Wrapper.
// Every block emits an array of these items; structural blocks route them
// individually so the DAG behaves like a "Data Conveyor Belt".

export interface ConveyorItem {
  json: Record<string, unknown>;
  binary_id?: string | null;
}

export const wrap = (json: Record<string, unknown>, binary_id?: string | null): ConveyorItem => ({
  json,
  binary_id: binary_id ?? null,
});

export function flatten(streams: ConveyorItem[][]): ConveyorItem[] {
  return ([] as ConveyorItem[]).concat(...streams);
}

/** Resolves a dotted path like "user.address.city" or "links" against an item. */
export function pick(item: ConveyorItem, path: string): unknown {
  if (!path) return item.json;
  return path.split(".").reduce<unknown>((acc, key) => {
    if (acc && typeof acc === "object" && key in (acc as Record<string, unknown>)) {
      return (acc as Record<string, unknown>)[key];
    }
    return undefined;
  }, item.json);
}

/** Trim items into a small, JSON-safe preview suitable for LivePulse / run_steps. */
export function previewItems(items: ConveyorItem[], max = 3): string {
  try {
    const slice = items.slice(0, max);
    const out = JSON.stringify(slice);
    return out.length > 600 ? out.slice(0, 600) + "…" : out;
  } catch {
    return `[${items.length} items]`;
  }
}

/** Synthesize 1–5 mock items from a JSON-Schema-ish output_schema. Pure, no I/O. */
export function synthesizeFromSchema(schema: unknown, count = 3): ConveyorItem[] {
  const props =
    schema && typeof schema === "object" && "properties" in (schema as Record<string, unknown>)
      ? ((schema as { properties: Record<string, { type?: string }> }).properties)
      : null;
  const items: ConveyorItem[] = [];
  for (let i = 0; i < count; i++) {
    const json: Record<string, unknown> = {};
    let binaryId: string | null = null;
    if (props) {
      for (const [key, def] of Object.entries(props)) {
        const t = def?.type ?? "string";
        if (key === "binary" || t === "binary") {
          binaryId = `bin_${cryptoIsh()}`;
          continue;
        }
        json[key] = mock(t, key, i);
      }
    } else {
      json.value = `item-${i}`;
    }
    items.push({ json, binary_id: binaryId });
  }
  return items;
}

function mock(type: string, key: string, i: number): unknown {
  switch (type) {
    case "number":
    case "integer":
      return Math.round((Math.random() * 100 + i) * 100) / 100;
    case "boolean":
      return Math.random() > 0.5;
    case "array":
      return [`${key}-a-${i}`, `${key}-b-${i}`];
    case "object":
      return { id: `${key}-${i}`, ok: true };
    default:
      return `${key}_${i + 1}`;
  }
}

function cryptoIsh(): string {
  // Cheap UUID-ish; we don't need crypto strength for synthetic pointers.
  return "xxxxxxxxxxxx".replace(/x/g, () => Math.floor(Math.random() * 16).toString(16));
}
