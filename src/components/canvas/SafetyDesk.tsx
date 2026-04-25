import { useEffect, useState } from "react";
import { useWallet } from "@/hooks/useWallet";
import { useTodaySpend } from "@/hooks/useTodaySpend";
import { useAuth } from "@/contexts/AuthContext";
import { supabase } from "@/integrations/supabase/client";
import { ShieldAlert, Square } from "lucide-react";
import { Slider } from "@/components/ui/slider";
import { cn } from "@/lib/utils";
import { toast } from "sonner";


export function SafetyDesk() {
  const { user } = useAuth();
  const { snapshot, refresh } = useWallet();
  const { spent } = useTodaySpend();
  const [daily, setDaily] = useState(5);

  useEffect(() => { if (snapshot) setDaily(snapshot.maxDailySpend); }, [snapshot?.maxDailySpend]);

  const kill = !!snapshot?.killSwitch;
  const pct = Math.min(100, (spent / Math.max(daily, 0.001)) * 100);

  const toggleKill = async () => {
    if (!user) return;
    const next = !kill;
    await supabase.from("wallets").update({ kill_switch: next }).eq("user_id", user.id);
    refresh();
    toast[next ? "warning" : "success"](next ? "Global Stop engaged" : "Global Stop released", {
      description: next ? "All hires frozen across the workspace." : "Pipelines may resume.",
    });
  };

  const saveDaily = async (v: number) => {
    if (!user) return;
    await supabase.from("wallets").update({ max_daily_spend: v }).eq("user_id", user.id);
    refresh();
  };

  return (
    <aside className="glass mercury-border rounded-xl p-3 w-64 space-y-3">
      <div className="flex items-center justify-between">
        <p className="text-[10px] uppercase tracking-wider text-muted-foreground">Safety Desk</p>
        <span className={cn("h-2 w-2 rounded-full", kill ? "bg-destructive animate-mercury-pulse" : "bg-verified")} />
      </div>

      <button
        onClick={toggleKill}
        className={cn(
          "w-full flex items-center justify-center gap-2 py-2 rounded-lg text-sm font-medium border transition-all",
          kill
            ? "bg-destructive/15 border-destructive text-destructive shadow-[0_0_20px_hsl(var(--destructive)/0.4)]"
            : "bg-secondary/40 border-border text-foreground hover:bg-secondary",
        )}
      >
        <Square className="h-3.5 w-3.5 fill-current" />
        {kill ? "Stop active — release" : "Global Stop"}
      </button>

      <div className="space-y-1.5">
        <div className="flex items-center justify-between text-[10px] text-muted-foreground">
          <span>Today's spend</span>
          <span className="font-mono text-foreground/90">${spent.toFixed(4)} / ${daily.toFixed(2)}</span>
        </div>
        <div className="h-1.5 rounded-full bg-secondary overflow-hidden">
          <div
            className={cn(
              "h-full rounded-full transition-all",
              pct > 90 ? "bg-destructive" : pct > 60 ? "bg-warning" : "bg-gradient-mercury",
            )}
            style={{ width: `${pct}%` }}
          />
        </div>
      </div>

      <div>
        <p className="text-[10px] text-muted-foreground mb-2">
          Daily limit · <span className="font-mono text-foreground/90">${daily.toFixed(2)}</span>
        </p>
        <Slider
          min={0.5} max={50} step={0.5}
          value={[daily]}
          onValueChange={([v]) => setDaily(v)}
          onValueCommit={([v]) => saveDaily(v)}
        />
      </div>

      {snapshot && (
        <div className="text-[10px] text-muted-foreground border-t border-border/40 pt-2 flex items-center gap-1.5">
          <ShieldAlert className="h-3 w-3" />
          Per-task cap: <span className="font-mono text-foreground/80">${snapshot.maxPerTask.toFixed(3)}</span>
        </div>
      )}
    </aside>
  );
}
