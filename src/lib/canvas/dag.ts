// V2 §6 — Cycle detection. The UI calls this on every new wire; cyclic
// connections in a DAG would let an item loop forever during execution.

interface EdgeLike {
  source: string;
  target: string;
}

export function wouldCreateCycle(edges: EdgeLike[], next: EdgeLike): boolean {
  if (next.source === next.target) return true;

  // Build adjacency including the candidate edge.
  const adj = new Map<string, string[]>();
  const addEdge = (s: string, t: string) => {
    const list = adj.get(s) ?? [];
    list.push(t);
    adj.set(s, list);
  };
  for (const e of edges) addEdge(e.source, e.target);
  addEdge(next.source, next.target);

  // DFS from the new target — if we can reach the new source again, it's a cycle.
  const stack = [next.target];
  const seen = new Set<string>();
  while (stack.length) {
    const cur = stack.pop()!;
    if (cur === next.source) return true;
    if (seen.has(cur)) continue;
    seen.add(cur);
    for (const n of adj.get(cur) ?? []) stack.push(n);
  }
  return false;
}
