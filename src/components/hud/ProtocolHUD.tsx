import { useEffect, useState } from "react";
import { useProtocolPulse } from "@/hooks/useProtocolPulse";
import { RollingNumber } from "./RollingNumber";
import { TickerMarquee } from "./TickerMarquee";
import { Activity, ShieldCheck, Zap } from "lucide-react";

/**
 * Top-of-app live network HUD. Shows tasks completed (rolling), 24h volume,
 * audit heartbeat, and a marquee of the most recent settlements.
 */
export function ProtocolHUD() {
  const { pulse, ticker } = useProtocolPulse();
  const [now, setNow] = useState(Date.now());

  useEffect(() => {
    const id = window.setInterval(() => setNow(Date.now()), 30000);
    return () => window.clearInterval(id);
  }, []);

  const tickerLines = ticker.map((t) => {
    const ageS = Math.max(1, Math.round((now - new Date(t.createdAt).getTime()) / 1000));
    const ago = ageS < 60 ? `${ageS}s` : `${Math.round(ageS / 60)}m`;
    return `Agent ${t.shortAgentId} settled $${t.price.toFixed(4)} for ${t.skill} · ${ago} ago`;
  });

  const auditHealthy = pulse.auditFails24h === 0;

  return (
    <div className="border-b border-border/40 glass">
      <div className="container flex items-center gap-4 h-9 text-[11px]">
        {/* Global Pulse */}
        <div className="flex items-center gap-1.5 shrink-0">
          <Zap className="h-3 w-3 text-accent" />
          <span className="text-muted-foreground">Tasks 24h</span>
          <RollingNumber value={pulse.tasks24h} className="font-mono font-medium text-foreground" />
        </div>

        <Divider />

        {/* Volume Tracker */}
        <div className="flex items-center gap-1.5 shrink-0">
          <Activity className="h-3 w-3 text-verified" />
          <span className="text-muted-foreground">Volume</span>
          <RollingNumber
            value={pulse.volume24h}
            format={(n) => `$${n.toFixed(4)}`}
            className="font-mono font-medium text-foreground"
          />
        </div>

        <Divider />

        {/* Audit Heartbeat */}
        <div className="flex items-center gap-1.5 shrink-0">
          <ShieldCheck className={auditHealthy ? "h-3 w-3 text-verified" : "h-3 w-3 text-destructive"} />
          <span className="relative flex h-2 w-2">
            <span
              className={`animate-ping absolute inline-flex h-full w-full rounded-full opacity-75 ${
                auditHealthy ? "bg-verified" : "bg-destructive"
              }`}
            />
            <span
              className={`relative inline-flex rounded-full h-2 w-2 ${
                auditHealthy ? "bg-verified" : "bg-destructive"
              }`}
            />
          </span>
          <span className="text-muted-foreground">
            Auditor: {pulse.auditQueue} queued · {pulse.auditFails24h} fails
          </span>
        </div>

        <Divider />

        {/* Marquee — flex-1 so it eats remaining space */}
        <div className="flex-1 min-w-0">
          <TickerMarquee items={tickerLines} />
        </div>
      </div>
    </div>
  );
}

function Divider() {
  return <span className="h-3 w-px bg-border/60 shrink-0" />;
}
