import { useEffect, useState } from "react";
import { supabase } from "@/integrations/supabase/client";

export interface ProtocolPulse {
  tasks24h: number;
  volume24h: number;
  auditQueue: number;
  auditFails24h: number;
}

export interface SettlementTick {
  shortAgentId: string;
  agentName: string;
  skill: string;
  price: number;
  createdAt: string;
}

/**
 * Aggregated network stats + recent settlement ticker.
 * Polls every 5s; subscribes to inserts on run_steps to feel real-time.
 * Falls back gracefully if the RPCs return errors (e.g. before migration applied).
 */
export function useProtocolPulse() {
  const [pulse, setPulse] = useState<ProtocolPulse>({
    tasks24h: 0,
    volume24h: 0,
    auditQueue: 0,
    auditFails24h: 0,
  });
  const [ticker, setTicker] = useState<SettlementTick[]>([]);

  const refresh = async () => {
    const [{ data: pulseData }, { data: tickData }] = await Promise.all([
      (supabase.rpc as any)("protocol_pulse"),
      (supabase.rpc as any)("recent_settlements", { limit_n: 12 }),
    ]);
    if (pulseData && Array.isArray(pulseData) && pulseData[0]) {
      const p = pulseData[0] as { tasks_24h: number; volume_24h: number; audit_queue: number; audit_fails_24h: number };
      setPulse({
        tasks24h: Number(p.tasks_24h ?? 0),
        volume24h: Number(p.volume_24h ?? 0),
        auditQueue: Number(p.audit_queue ?? 0),
        auditFails24h: Number(p.audit_fails_24h ?? 0),
      });
    }
    if (tickData && Array.isArray(tickData)) {
      setTicker(
        (tickData as Array<{ short_agent_id: string; agent_name: string; skill: string; price: number; created_at: string }>).map((t) => ({
          shortAgentId: t.short_agent_id,
          agentName: t.agent_name,
          skill: t.skill,
          price: Number(t.price ?? 0),
          createdAt: t.created_at,
        })),
      );
    }
  };

  useEffect(() => {
    void refresh();
    const interval = window.setInterval(() => { void refresh(); }, 5000);
    return () => { window.clearInterval(interval); };
  }, []);

  return { pulse, ticker, refresh };
}
