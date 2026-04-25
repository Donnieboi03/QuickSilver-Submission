export type PricingUnit = "task" | "token_1k" | "ms" | "mb" | "request";

export const unitLabel: Record<PricingUnit, string> = {
  task: "task",
  token_1k: "1k tokens",
  ms: "ms",
  mb: "MB",
  request: "request",
};

export function formatPrice(amount: number | string, unit: PricingUnit): string {
  const n = typeof amount === "string" ? parseFloat(amount) : amount;
  if (!isFinite(n)) return "—";
  // Show up to 6 decimals but trim trailing zeros, with a leading $
  const s = n < 0.01 ? n.toFixed(6).replace(/0+$/, "").replace(/\.$/, "") : n.toFixed(4).replace(/0+$/, "").replace(/\.$/, "");
  return `$${s} / ${unitLabel[unit]}`;
}

export function formatBalance(n: number | string): string {
  const v = typeof n === "string" ? parseFloat(n) : n;
  return `$${v.toFixed(2)}`;
}

/**
 * Format a USD cost for display, expanding decimals for sub-cent amounts so
 * micro-priced services (e.g. $0.00042) don't all render as "$0.00".
 *  - >= $0.01    → 2 decimals  ($1.23)
 *  - >= $0.0001  → 4 decimals  ($0.0042)
 *  - >  0        → 6 decimals, trailing zeros trimmed ($0.000125)
 *  - 0           → "$0.00"
 */
export function formatCost(n: number | string): string {
  const v = typeof n === "string" ? parseFloat(n) : n;
  if (!isFinite(v)) return "—";
  if (v === 0) return "$0.00";
  const abs = Math.abs(v);
  if (abs >= 0.01) return `$${v.toFixed(2)}`;
  if (abs >= 0.0001) return `$${v.toFixed(4)}`;
  const s = v.toFixed(6).replace(/0+$/, "").replace(/\.$/, "");
  return `$${s}`;
}

/** Truncate an address or transaction hash for display: 0x12ab…cdef */
export function shortHash(hex: string | null | undefined, head = 6, tail = 4): string {
  if (!hex) return "";
  const s = hex.startsWith("0x") ? hex : `0x${hex}`;
  if (s.length <= head + tail + 1) return s;
  return `${s.slice(0, head)}…${s.slice(-tail)}`;
}

/** Format a timestamp as "Xs ago", "Xm ago", "Xh ago", etc. */
export function relativeTime(iso: string | Date | null | undefined): string {
  if (!iso) return "";
  const t = typeof iso === "string" ? new Date(iso).getTime() : iso.getTime();
  const diff = Date.now() - t;
  const s = Math.floor(diff / 1000);
  if (s < 60) return `${s}s ago`;
  const m = Math.floor(s / 60);
  if (m < 60) return `${m}m ago`;
  const h = Math.floor(m / 60);
  if (h < 24) return `${h}h ago`;
  const d = Math.floor(h / 24);
  return `${d}d ago`;
}

/**
 * Spec §2.2 — Linear σ → ★ mapping. Success rate is stored as a percentage
 * (0..100) so ★ = σ/10 − 5, clamped to [0, 5].
 *   100% → 5.0 ★ (max authority)
 *    90% → 4.0 ★ (high trust)
 *    80% → 3.0 ★ (sigmoid inflection point)
 *    70% → 2.0 ★ (drastic visibility reduction)
 */
export function successToStars(successRate: number | string): number {
  const sigma = typeof successRate === "string" ? parseFloat(successRate) : successRate;
  if (!isFinite(sigma)) return 0;
  return Math.max(0, Math.min(5, sigma / 10 - 5));
}

export const categoryLabel: Record<string, string> = {
  llm: "LLM Inference",
  data: "Data & Intelligence",
  a2a: "Agent-to-Agent",
  compute: "Compute",
  depin: "DePIN / Storage",
};

export const categoryShort: Record<string, string> = {
  llm: "LLM",
  data: "Data",
  a2a: "A2A",
  compute: "Compute",
  depin: "DePIN",
};
