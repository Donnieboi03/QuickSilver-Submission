/** σ(r − 3) with σ(t) = 1 / (1 + e^(−t)); used in client-side ranking helpers. */
export function sigmoidRatingMinus3(rating: number): number {
  return 1 / (1 + Math.exp(-(rating - 3)));
}

/**
 * Toy PageRank (same damping + dangling handling as DB) for unit tests.
 * `edges[i]` = list of [j, weight] for i → j. Row-normalized by out-weight sum.
 */
export function pageRankScores(
  n: number,
  edges: Map<number, [number, number][]>,
  iterations = 40,
  damping = 0.85,
): number[] {
  const outSum = new Array(n).fill(0);
  for (let i = 0; i < n; i++) {
    for (const [, w] of edges.get(i) ?? []) outSum[i] += w;
  }

  let r = new Array(n).fill(1 / n);
  for (let it = 0; it < iterations; it++) {
    const dangling = r.reduce((acc, ri, i) => acc + (outSum[i] <= 0 ? ri : 0), 0);
    const next = new Array(n).fill(((1 - damping) / n) + (damping * dangling) / n);
    for (let i = 0; i < n; i++) {
      const outs = edges.get(i) ?? [];
      const s = outSum[i];
      if (s <= 0) continue;
      for (const [j, w] of outs) {
        next[j] += damping * r[i] * (w / s);
      }
    }
    r = next;
  }
  return r;
}
