import { useEffect, useState } from "react";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/contexts/AuthContext";

export function useTodaySpend() {
  const { user } = useAuth();
  const [spent, setSpent] = useState(0);

  const refresh = async () => {
    if (!user) { setSpent(0); return; }
    const start = new Date(); start.setHours(0, 0, 0, 0);
    const { data } = await supabase
      .from("runs")
      .select("total_cost")
      .eq("user_id", user.id)
      .gte("created_at", start.toISOString());
    const total = (data ?? []).reduce((s, r) => s + Number(r.total_cost), 0);
    setSpent(total);
  };

  useEffect(() => { refresh(); }, [user?.id]);

  useEffect(() => {
    if (!user) return;
    const ch = supabase.channel(`today-spend-${user.id}-${Math.random().toString(36).slice(2)}`);
    ch.on(
      "postgres_changes",
      { event: "*", schema: "public", table: "runs", filter: `user_id=eq.${user.id}` },
      () => { refresh(); },
    ).subscribe();
    return () => { supabase.removeChannel(ch); };
  }, [user?.id]);

  return { spent, refresh };
}
