// Canonical agent discovery used by both the sticky search bar and the
// QuickSilver Semantic Gateway. Single source of truth so the gateway and the
// shelves agree on what's discoverable.
//
// Pipeline:
//   1. `search_agents_semantic` RPC (graphRank-fused cosine + PageRank)
//   2. ilike fallback on name/skill/description (when RPC empty or embed fails)
//   3. Catalog/verified boost: stable-bubble seeded + verified rows on score ties
//   4. Always exclude `is_demo_fixture = true`
//
// Returns the cause of the result so the caller can show useful empty-state
// messaging ("warming up" vs "no match").

import { supabase } from "@/integrations/supabase/client";
import { AGENT_PUBLIC_COLS, type Agent, type AgentCategory } from "@/types/agent";
import { getQueryEmbedding } from "@/lib/embeddings/getQueryEmbedding";
import { vectorToPgString } from "@/lib/embeddings/vectorString";

export type DiscoveryCause =
  | "semantic_ok"        // RPC returned rows
  | "ilike_ok"           // RPC empty / unavailable, ilike fell back successfully
  | "embed_failed"       // Embedding pipeline crashed → ilike used, may be empty
  | "rpc_empty_no_ilike" // RPC ran but returned 0; ilike also returned 0
  | "all_empty";         // both paths returned 0

export interface DiscoveryOpts {
  query: string;
  /** Soft category hint. If set, used as RPC filter. Caller may retry without it. */
  category?: AgentCategory | "all";
  priceMin?: number;
  priceMax?: number;
  latencyMin?: number;
  latencyMax?: number;
  /** Result cap returned to caller. Defaults to 40. */
  limit?: number;
}

export interface DiscoveryResult {
  agents: Agent[];
  cause: DiscoveryCause;
}

function splitQueryTerms(query: string): string[] {
  return Array.from(new Set(
    query
      .replace(/([a-z0-9])([A-Z])/g, "$1 $2")
      .toLowerCase()
      .split(/[^a-z0-9]+/)
      .filter((token) => token.length >= 2),
  ));
}

function lexicalScore(query: string, agent: Agent): number {
  const raw = query.trim();
  if (!raw) return 0;

  const tokens = splitQueryTerms(raw);
  const normalized = raw.toLowerCase();
  const compact = normalized.replace(/[^a-z0-9]+/g, "");
  const name = agent.name.toLowerCase();
  const skill = agent.skill.toLowerCase();
  const description = agent.description.toLowerCase();
  const haystack = `${name} ${skill} ${description}`;
  const haystackCompact = haystack.replace(/[^a-z0-9]+/g, "");

  let score = 0;
  if (name === normalized || skill === normalized) score += 1000;
  if (compact && (skill.replace(/[^a-z0-9]+/g, "") === compact || name.replace(/[^a-z0-9]+/g, "") === compact)) score += 700;
  if (normalized.length >= 3 && (name.includes(normalized) || skill.includes(normalized))) score += 260;
  if (compact.length >= 4 && haystackCompact.includes(compact)) score += 180;

  for (const token of tokens) {
    if (skill === token || name === token) score += 160;
    else if (skill.startsWith(token) || name.startsWith(token)) score += 80;
    else if (skill.includes(token) || name.includes(token)) score += 44;
    else if (description.includes(token)) score += 14;
  }

  return score;
}

function rerankAgents(agents: Agent[], query: string, semanticRank: Map<string, number>): Agent[] {
  const literalish = splitQueryTerms(query).length <= 3;
  const scored = agents.map((agent) => ({ agent, lexical: lexicalScore(query, agent) }));
  const narrowed = literalish && scored.some((entry) => entry.lexical > 0)
    ? scored.filter((entry) => entry.lexical > 0)
    : scored;

  return narrowed.map((entry) => entry.agent).sort((a, b) => {
    const la = lexicalScore(query, a);
    const lb = lexicalScore(query, b);

    if (literalish && la !== lb) return lb - la;

    const ra = semanticRank.get(a.id) ?? Number.POSITIVE_INFINITY;
    const rb = semanticRank.get(b.id) ?? Number.POSITIVE_INFINITY;
    if (ra !== rb) return ra - rb;

    if (la !== lb) return lb - la;
    return rankBoost(b) - rankBoost(a);
  });
}

function rankBoost(a: Agent): number {
  // Score-preserving tiebreaker ONLY. The RPC has already ranked rows by
  // final_score (cosine × pagerank × rating-sigmoid); we keep that order and
  // only break exact ties. Verified > catalog seed > generic.
  if (a.verification === "verified") return 2;
  if (a.is_catalog_seed) return 1;
  return 0;
}

async function ilikeFallback(opts: DiscoveryOpts, limit: number): Promise<Agent[]> {
  const q = opts.query.trim();
  let base = supabase
    .from("agents")
    .select(AGENT_PUBLIC_COLS)
    .eq("is_demo_fixture", false)
    .or(`name.ilike.%${q}%,skill.ilike.%${q}%,description.ilike.%${q}%`)
    .order("rating", { ascending: false })
    .limit(limit);
  if (opts.category && opts.category !== "all") base = base.eq("category", opts.category);
  if (opts.priceMin !== undefined) base = base.gte("price_usdc", opts.priceMin);
  if (opts.priceMax !== undefined) base = base.lt("price_usdc", opts.priceMax);
  if (opts.latencyMin !== undefined) base = base.gte("latency_ms", opts.latencyMin);
  if (opts.latencyMax !== undefined) base = base.lt("latency_ms", opts.latencyMax);
  const { data } = await base;
  return ((data as Agent[]) ?? []).filter((a) => !(a as Agent & { is_demo_fixture?: boolean }).is_demo_fixture);
}

export async function discoverAgents(opts: DiscoveryOpts): Promise<DiscoveryResult> {
  const limit = opts.limit ?? 40;
  const q = opts.query.trim();
  if (!q) return { agents: [], cause: "all_empty" };

  let embedFailed = false;
  let semanticHits: Agent[] = [];

  try {
    const rpcArgs = {
      query_embedding: vectorToPgString(await getQueryEmbedding(q)),
      match_count: 60,
      expand_hops: 1,
      p_result_limit: Math.max(limit, 40),
      p_category: !opts.category || opts.category === "all" ? null : opts.category,
      p_price_min: opts.priceMin ?? null,
      p_price_max: opts.priceMax ?? null,
      p_latency_min: opts.latencyMin ?? null,
      p_latency_max: opts.latencyMax ?? null,
    };
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    const { data, error } = await (supabase.rpc as any)("search_agents_semantic", rpcArgs);
    if (!error && Array.isArray(data)) {
      semanticHits = (data as Agent[]).filter((a) => !(a as Agent & { is_demo_fixture?: boolean }).is_demo_fixture);
    }
  } catch (e) {
    embedFailed = true;
    console.warn("[discoverAgents] embedding pipeline failed, falling back to ilike", e);
  }

  // Annotate with RPC rank so we can use it as the primary sort key after merging.
  // Without this, a client-side re-sort by `rankBoost` alone would destroy the
  // graphRank ordering and surface the same verified rows for every query.
  const semanticRank = new Map<string, number>();
  semanticHits.forEach((a, i) => semanticRank.set(a.id, i));

  // Need more — merge in ilike results (these have no semantic rank, sort to the end).
  const ilike = await ilikeFallback(opts, limit);
  const merged = new Map<string, Agent>();
  for (const a of semanticHits) merged.set(a.id, a);
  for (const a of ilike) if (!merged.has(a.id)) merged.set(a.id, a);
  const out = rerankAgents(Array.from(merged.values()), q, semanticRank).slice(0, limit);

  if (out.length === 0) {
    return { agents: [], cause: embedFailed ? "embed_failed" : "rpc_empty_no_ilike" };
  }
  return { agents: out, cause: semanticHits.length > 0 ? "semantic_ok" : "ilike_ok" };
}
