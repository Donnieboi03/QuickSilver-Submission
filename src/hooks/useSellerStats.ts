import { useEffect, useState, useCallback } from "react";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/contexts/AuthContext";
import { AGENT_PUBLIC_COLS, type Agent } from "@/types/agent";

export type Window = "today" | "7d" | "all";

export interface TimePoint {
  bucket: string; // ISO label
  requests: number;
  earnings: number;
}

export interface SellerStats {
  agents: Agent[];
  earnings: number;
  earningsByAgent: Record<string, number>;
  requestsByAgent: Record<string, number>;
  totalRequests: number;
  series: TimePoint[];
  avgRating: number;
  avgSuccess: number;
  totalRatingCount: number;
  refunds: number;
  loading: boolean;
}

const empty: SellerStats = {
  agents: [], earnings: 0, earningsByAgent: {}, requestsByAgent: {},
  totalRequests: 0, series: [], avgRating: 0,
  avgSuccess: 0, totalRatingCount: 0, refunds: 0, loading: true,
};

function buildBuckets(window: Window): { keys: string[]; keyOf: (d: Date) => string; label: (k: string) => string } {
  if (window === "today") {
    // 24 hourly buckets
    const now = new Date();
    const start = new Date(now); start.setHours(0, 0, 0, 0);
    const keys: string[] = [];
    for (let h = 0; h <= now.getHours(); h++) {
      const d = new Date(start); d.setHours(h);
      keys.push(d.toISOString().slice(0, 13)); // YYYY-MM-DDTHH
    }
    return {
      keys,
      keyOf: (d) => d.toISOString().slice(0, 13),
      label: (k) => `${k.slice(11, 13)}:00`,
    };
  }
  if (window === "7d") {
    const keys: string[] = [];
    const today = new Date(); today.setHours(0, 0, 0, 0);
    for (let i = 6; i >= 0; i--) {
      const d = new Date(today); d.setDate(today.getDate() - i);
      keys.push(d.toISOString().slice(0, 10));
    }
    return {
      keys,
      keyOf: (d) => d.toISOString().slice(0, 10),
      label: (k) => new Date(k).toLocaleDateString(undefined, { weekday: "short" }),
    };
  }
  // all → 30 daily buckets ending today
  const keys: string[] = [];
  const today = new Date(); today.setHours(0, 0, 0, 0);
  for (let i = 29; i >= 0; i--) {
    const d = new Date(today); d.setDate(today.getDate() - i);
    keys.push(d.toISOString().slice(0, 10));
  }
  return {
    keys,
    keyOf: (d) => d.toISOString().slice(0, 10),
    label: (k) => new Date(k).toLocaleDateString(undefined, { month: "short", day: "numeric" }),
  };
}

export function useSellerStats(window: Window = "7d") {
  const { user } = useAuth();
  const [stats, setStats] = useState<SellerStats>(empty);

  const load = useCallback(async () => {
    if (!user) { setStats({ ...empty, loading: false }); return; }
    setStats((s) => ({ ...s, loading: true }));

    const { data: agents } = await supabase
      .from("agents").select(AGENT_PUBLIC_COLS).eq("owner_id", user.id);
    const list = (agents ?? []) as Agent[];
    const ids = list.map((a) => a.id);

    let earnings = 0;
    let totalRequests = 0;
    const earningsByAgent: Record<string, number> = {};
    const requestsByAgent: Record<string, number> = {};
    const { keys, keyOf, label } = buildBuckets(window);
    const bucketMap = new Map<string, { requests: number; earnings: number }>(
      keys.map((k) => [k, { requests: 0, earnings: 0 }]),
    );

    if (ids.length) {
      let q = supabase.from("run_steps").select("agent_id, price, created_at").in("agent_id", ids);
      if (window === "today") {
        const d = new Date(); d.setHours(0, 0, 0, 0);
        q = q.gte("created_at", d.toISOString());
      } else if (window === "7d") {
        const d = new Date(); d.setDate(d.getDate() - 7); d.setHours(0, 0, 0, 0);
        q = q.gte("created_at", d.toISOString());
      } else {
        const d = new Date(); d.setDate(d.getDate() - 30); d.setHours(0, 0, 0, 0);
        q = q.gte("created_at", d.toISOString());
      }
      const { data: steps } = await q;
      (steps ?? []).forEach((s) => {
        const p = Number(s.price);
        earnings += p;
        totalRequests += 1;
        if (s.agent_id) {
          earningsByAgent[s.agent_id] = (earningsByAgent[s.agent_id] ?? 0) + p;
          requestsByAgent[s.agent_id] = (requestsByAgent[s.agent_id] ?? 0) + 1;
        }
        const k = keyOf(new Date(s.created_at));
        const slot = bucketMap.get(k);
        if (slot) { slot.requests += 1; slot.earnings += p; }
      });
    }

    const series: TimePoint[] = keys.map((k) => ({
      bucket: label(k),
      requests: bucketMap.get(k)?.requests ?? 0,
      earnings: Number((bucketMap.get(k)?.earnings ?? 0).toFixed(6)),
    }));

    const totalRatingCount = list.reduce((s, a) => s + a.rating_count, 0);
    const avgRating = totalRatingCount > 0
      ? list.reduce((s, a) => s + Number(a.rating) * a.rating_count, 0) / totalRatingCount
      : list.length ? list.reduce((s, a) => s + Number(a.rating), 0) / list.length : 0;
    const avgSuccess = list.length
      ? list.reduce((s, a) => s + Number(a.success_rate), 0) / list.length
      : 0;

    setStats({
      agents: list, earnings, earningsByAgent, requestsByAgent,
      totalRequests, series, avgRating, avgSuccess,
      totalRatingCount, refunds: 0, loading: false,
    });
  }, [user?.id, window]);

  useEffect(() => { load(); }, [load]);

  // Realtime: when a new run_step for one of my agents lands, reload.
  useEffect(() => {
    if (!user) return;
    const ch = supabase.channel(`seller-${user.id}-${Math.random().toString(36).slice(2)}`);
    ch.on("postgres_changes", { event: "INSERT", schema: "public", table: "run_steps" }, (payload) => {
      const aid = (payload.new as { agent_id?: string }).agent_id;
      if (aid && stats.agents.some((a) => a.id === aid)) load();
    }).on("postgres_changes", { event: "*", schema: "public", table: "agents", filter: `owner_id=eq.${user.id}` }, () => load())
      .subscribe();
    return () => { supabase.removeChannel(ch); };
  }, [user?.id, stats.agents, load]);

  return { stats, refresh: load };
}
