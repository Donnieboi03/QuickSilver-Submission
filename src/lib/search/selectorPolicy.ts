import type { Agent } from "@/types/agent";

export interface SelectorPreferences {
  maxPriceBias?: number;
  minQualityBias?: number;
  latencyBias?: number;
}

export interface SelectorResult {
  chosen: Agent;
  explainability: {
    topK: string[];
    weights: Record<string, number>;
    scored: Array<{ agentId: string; score: number; price: number; rating: number; latency: number }>;
    rationale: string;
  };
}

const DEFAULT_PREFS: Required<SelectorPreferences> = {
  maxPriceBias: 0.5,
  minQualityBias: 0.35,
  latencyBias: 0.15,
};

function normalizePrefs(): Required<SelectorPreferences> {
  try {
    const raw = localStorage.getItem("qs.selector.preferences");
    if (!raw) return DEFAULT_PREFS;
    const parsed = JSON.parse(raw) as SelectorPreferences;
    return {
      maxPriceBias: Math.max(0, Math.min(1, parsed.maxPriceBias ?? DEFAULT_PREFS.maxPriceBias)),
      minQualityBias: Math.max(0, Math.min(1, parsed.minQualityBias ?? DEFAULT_PREFS.minQualityBias)),
      latencyBias: Math.max(0, Math.min(1, parsed.latencyBias ?? DEFAULT_PREFS.latencyBias)),
    };
  } catch {
    return DEFAULT_PREFS;
  }
}

function weightedScore(agent: Agent, prefs: Required<SelectorPreferences>): number {
  const p = Number(agent.price_usdc);
  const priceNorm = 1 - Math.min(p / 0.5, 1);
  const ratingNorm = Math.min(Number(agent.rating) / 5, 1);
  const latencyNorm = 1 - Math.min(agent.latency_ms / 5000, 1);
  return priceNorm * prefs.maxPriceBias + ratingNorm * prefs.minQualityBias + latencyNorm * prefs.latencyBias;
}

export function chooseTopK(candidates: Agent[], topK = 8): SelectorResult | null {
  if (!candidates.length) return null;
  const prefs = normalizePrefs();
  const slice = candidates.slice(0, topK);
  const scored = slice
    .map((a) => ({
      agent: a,
      score: weightedScore(a, prefs),
      price: Number(a.price_usdc),
      rating: Number(a.rating),
      latency: a.latency_ms,
    }))
    .sort((a, b) => b.score - a.score);
  const winner = scored[0];
  return {
    chosen: winner.agent,
    explainability: {
      topK: slice.map((a) => a.id),
      weights: {
        price: prefs.maxPriceBias,
        rating: prefs.minQualityBias,
        latency: prefs.latencyBias,
      },
      scored: scored.map((s) => ({
        agentId: s.agent.id,
        score: Number(s.score.toFixed(4)),
        price: s.price,
        rating: s.rating,
        latency: s.latency,
      })),
      rationale:
        "Selected from TopK using context-aware weighted policy (price, quality, latency).",
    },
  };
}
