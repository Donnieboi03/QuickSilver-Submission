import { useEffect, useState } from "react";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/contexts/AuthContext";

export interface WalletTransaction {
  id: string;
  createdAt: string;
  skill: string;
  agentName: string | null;
  price: number;
  rationale: string | null;
  runId: string;
  runStatus: string;
}

/**
 * Derives a transaction history from run_steps + runs.
 * Each step is a debit; we surface the agent that earned it,
 * the skill it covered, and the rationale used to pick it.
 */
export function useWalletTransactions(limit = 50) {
  const { user } = useAuth();
  const [transactions, setTransactions] = useState<WalletTransaction[]>([]);
  const [loading, setLoading] = useState(false);

  const refresh = async () => {
    if (!user) {
      setTransactions([]);
      return;
    }
    setLoading(true);
    // Pull the user's runs first, then steps for those runs.
    const { data: runs, error: runsErr } = await supabase
      .from("runs")
      .select("id, status, created_at")
      .eq("user_id", user.id)
      .order("created_at", { ascending: false })
      .limit(100);
    if (runsErr || !runs || runs.length === 0) {
      setTransactions([]);
      setLoading(false);
      return;
    }
    const runIds = runs.map((r) => r.id);
    const runMeta = new Map(runs.map((r) => [r.id, r]));

    const { data: steps, error: stepsErr } = await supabase
      .from("run_steps")
      .select("id, run_id, skill, price, rationale, agent_id, created_at")
      .in("run_id", runIds)
      .order("created_at", { ascending: false })
      .limit(limit);
    if (stepsErr || !steps) {
      setTransactions([]);
      setLoading(false);
      return;
    }

    // Resolve agent names in one batch.
    const agentIds = Array.from(
      new Set(steps.map((s) => s.agent_id).filter((x): x is string => !!x)),
    );
    const nameById = new Map<string, string>();
    if (agentIds.length > 0) {
      const { data: agents } = await supabase
        .from("agents")
        .select("id, name")
        .in("id", agentIds);
      agents?.forEach((a) => nameById.set(a.id, a.name));
    }

    setTransactions(
      steps.map((s) => ({
        id: s.id,
        createdAt: s.created_at,
        skill: s.skill,
        agentName: s.agent_id ? nameById.get(s.agent_id) ?? null : null,
        price: Number(s.price),
        rationale: s.rationale,
        runId: s.run_id,
        runStatus: runMeta.get(s.run_id)?.status ?? "unknown",
      })),
    );
    setLoading(false);
  };

  useEffect(() => {
    refresh();
  }, [user?.id]);

  // Refresh when wallet balance changes (a debit just landed).
  useEffect(() => {
    if (!user) return;
    const ch = supabase.channel(`wallet-tx-${user.id}-${Math.random().toString(36).slice(2)}`);
    ch.on(
      "postgres_changes",
      { event: "*", schema: "public", table: "wallets", filter: `user_id=eq.${user.id}` },
      () => {
        refresh();
      },
    ).subscribe();
    return () => {
      supabase.removeChannel(ch);
    };
  }, [user?.id]);

  return { transactions, loading, refresh };
}
