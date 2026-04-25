import { useQuery } from "@tanstack/react-query";
import { useEffect, useState } from "react";
import { supabase } from "@/integrations/supabase/client";
import { AGENT_PUBLIC_COLS, type Agent, type AgentFilters, type PriceBucket, type LatencyBucket } from "@/types/agent";
import { discoverAgents } from "@/lib/discovery/discover";

const PRICE_RANGES: Record<PriceBucket, { gte?: number; lt?: number }> = {
  any: {},
  lt_001: { lt: 0.001 },
  "001_01": { gte: 0.001, lt: 0.01 },
  "01_10": { gte: 0.01, lt: 0.1 },
  gt_10: { gte: 0.1 },
};

const LATENCY_RANGES: Record<LatencyBucket, { gte?: number; lt?: number }> = {
  any: {},
  lightning: { lt: 200 },
  fast: { gte: 200, lt: 1000 },
  standard: { gte: 1000, lt: 3000 },
  heavy: { gte: 3000 },
};

function applyFilters(q: any, f: AgentFilters) {
  // Always exclude legacy demo-fixture rows from discovery surfaces.
  let out = q.eq("is_demo_fixture", false);
  if (f.category !== "all") out = out.eq("category", f.category);
  const p = PRICE_RANGES[f.price];
  if (p.gte !== undefined) out = out.gte("price_usdc", p.gte);
  if (p.lt !== undefined) out = out.lt("price_usdc", p.lt);
  const l = LATENCY_RANGES[f.latency];
  if (l.gte !== undefined) out = out.gte("latency_ms", l.gte);
  if (l.lt !== undefined) out = out.lt("latency_ms", l.lt);
  return out;
}



export function useShelves(filters: AgentFilters) {
  const key = [filters.category, filters.price, filters.latency];

  const recommended = useQuery({
    queryKey: ["shelf", "recommended", ...key],
    queryFn: async () => {
      const { data } = await applyFilters(
        supabase
          .from("agents")
          .select(AGENT_PUBLIC_COLS)
          .or("verification.eq.verified,is_catalog_seed.eq.true")
          .order("followers", { ascending: false }),
        filters,
      ).limit(12);
      return (data as Agent[]) ?? [];
    },
  });

  const trending = useQuery({
    queryKey: ["shelf", "trending", ...key],
    queryFn: async () => {
      const { data } = await applyFilters(
        supabase.from("agents").select(AGENT_PUBLIC_COLS).order("rating_count", { ascending: false }),
        filters,
      ).limit(12);
      return (data as Agent[]) ?? [];
    },
  });

  const topRated = useQuery({
    queryKey: ["shelf", "top", ...key],
    queryFn: async () => {
      const { data } = await applyFilters(
        supabase.from("agents").select(AGENT_PUBLIC_COLS).order("rating", { ascending: false }).order("followers", { ascending: false }),
        filters,
      ).limit(12);
      return (data as Agent[]) ?? [];
    },
  });

  const fresh = useQuery({
    queryKey: ["shelf", "fresh", ...key],
    queryFn: async () => {
      const nowIso = new Date().toISOString();
      const { data: verifiedFresh } = await applyFilters(
        supabase
          .from("agents")
          .select(AGENT_PUBLIC_COLS)
          .eq("verification", "verified")
          .gt("freshness_until", nowIso)
          .order("created_at", { ascending: false }),
        filters,
      ).limit(8);
      const { data: catalog } = await applyFilters(
        supabase
          .from("agents")
          .select(AGENT_PUBLIC_COLS)
          .eq("is_catalog_seed", true)
          .order("created_at", { ascending: false }),
        filters,
      ).limit(8);
      const merged = [...((verifiedFresh as Agent[]) ?? []), ...((catalog as Agent[]) ?? [])];
      const dedup = Array.from(new Map(merged.map((a) => [a.id, a])).values());
      return dedup.slice(0, 12);
    },
  });

  const together = useQuery({
    queryKey: ["shelf", "together", ...key],
    queryFn: async () => {
      const { data } = await applyFilters(
        supabase
          .from("agents")
          .select(AGENT_PUBLIC_COLS)
          .or("verification.eq.verified,is_catalog_seed.eq.true")
          .order("price_usdc", { ascending: true }),
        filters,
      ).limit(12);
      return (data as Agent[]) ?? [];
    },
  });

  return { recommended, trending, topRated, fresh, together };
}

const SEARCH_DEBOUNCE_MS = 380;

export function useSearchAgents(query: string, filters: AgentFilters) {
  const [debounced, setDebounced] = useState(query);

  useEffect(() => {
    const t = window.setTimeout(() => setDebounced(query), SEARCH_DEBOUNCE_MS);
    return () => window.clearTimeout(t);
  }, [query]);

  return useQuery({
    queryKey: ["search-agents", debounced, filters.category, filters.price, filters.latency],
    enabled: debounced.trim().length > 0,
    queryFn: async () => {
      const p = PRICE_RANGES[filters.price];
      const l = LATENCY_RANGES[filters.latency];
      const { agents } = await discoverAgents({
        query: debounced.trim(),
        category: filters.category,
        priceMin: p.gte,
        priceMax: p.lt,
        latencyMin: l.gte,
        latencyMax: l.lt,
        limit: 40,
      });
      return agents;
    },
  });
}
