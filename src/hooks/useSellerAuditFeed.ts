import { useEffect, useState } from "react";
import { useAuth } from "@/contexts/AuthContext";
import { supabase } from "@/integrations/supabase/client";

export interface AuditFeedItem {
  id: string;
  agentId: string;
  agentName: string;
  kind: string;
  notes: string | null;
  createdAt: string;
  remediation: { summary?: string; actions?: string[] } | null;
}

/**
 * Returns the most recent audit failures across the seller's agents,
 * joined with the run_steps.audit_remediation hint produced by Gemini.
 */
export function useSellerAuditFeed(limit = 10) {
  const { user } = useAuth();
  const [items, setItems] = useState<AuditFeedItem[]>([]);
  const [loading, setLoading] = useState(false);

  useEffect(() => {
    if (!user) return;
    let cancelled = false;
    (async () => {
      setLoading(true);
      const { data: agents } = await supabase
        .from("agents")
        .select("id,name")
        .eq("owner_id", user.id);
      const ids = (agents ?? []).map((a) => a.id);
      const nameById = new Map((agents ?? []).map((a) => [a.id, a.name as string]));
      if (!ids.length) {
        if (!cancelled) { setItems([]); setLoading(false); }
        return;
      }
      const { data: events } = await supabase
        .from("trust_events")
        .select("id,agent_id,kind,notes,created_at,run_step_id")
        .in("agent_id", ids)
        .in("kind", ["contract_violation", "audit_fail"])
        .order("created_at", { ascending: false })
        .limit(limit);

      const stepIds = (events ?? []).map((e) => e.run_step_id).filter(Boolean) as string[];
      const remediationByStep = new Map<string, { summary?: string; actions?: string[] }>();
      if (stepIds.length) {
        const { data: steps } = await (supabase as any)
          .from("run_steps")
          .select("id,audit_remediation")
          .in("id", stepIds);
        for (const s of steps ?? []) {
          if (s.audit_remediation) remediationByStep.set(s.id, s.audit_remediation);
        }
      }

      if (cancelled) return;
      setItems(
        (events ?? []).map((e) => ({
          id: e.id,
          agentId: e.agent_id,
          agentName: nameById.get(e.agent_id) ?? "Unknown agent",
          kind: e.kind,
          notes: e.notes,
          createdAt: e.created_at,
          remediation: e.run_step_id ? remediationByStep.get(e.run_step_id) ?? null : null,
        })),
      );
      setLoading(false);
    })();
    return () => { cancelled = true; };
  }, [user?.id, limit]);

  return { items, loading };
}
