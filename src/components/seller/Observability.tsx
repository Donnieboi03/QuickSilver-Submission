import { Activity, Zap, TrendingUp, Gauge } from "lucide-react";
import {
  Area, AreaChart, Bar, BarChart, CartesianGrid, ResponsiveContainer,
  Tooltip, XAxis, YAxis,
} from "recharts";
import type { TimePoint, Window } from "@/hooks/useSellerStats";
import type { Agent } from "@/types/agent";
import { cn } from "@/lib/utils";

interface Props {
  series: TimePoint[];
  totalRequests: number;
  earnings: number;
  avgLatency: number;
  successRate: number;
  agents: Agent[];
  requestsByAgent: Record<string, number>;
  window: Window;
}

const windowLabel: Record<Window, string> = {
  today: "today",
  "7d": "last 7 days",
  all: "last 30 days",
};

function Stat({
  icon: Icon, label, value, sub, accent,
}: {
  icon: typeof Activity; label: string; value: string; sub?: string; accent?: string;
}) {
  return (
    <div className="glass mercury-border rounded-xl p-4">
      <div className="flex items-center justify-between">
        <p className="text-[10px] uppercase tracking-wider text-muted-foreground">{label}</p>
        <Icon className={cn("h-3.5 w-3.5", accent ?? "text-muted-foreground")} />
      </div>
      <p className="font-mono text-2xl font-semibold mt-1.5">{value}</p>
      {sub && <p className="text-[11px] text-muted-foreground mt-0.5">{sub}</p>}
    </div>
  );
}

export function Observability({
  series, totalRequests, earnings, avgLatency, successRate,
  agents, requestsByAgent, window,
}: Props) {
  const peak = series.reduce((m, p) => Math.max(m, p.requests), 0);
  const peakBucket = series.find((p) => p.requests === peak && peak > 0)?.bucket ?? "—";

  const top = agents
    .map((a) => ({ name: a.name, skill: a.skill, requests: requestsByAgent[a.id] ?? 0 }))
    .filter((x) => x.requests > 0)
    .sort((a, b) => b.requests - a.requests)
    .slice(0, 5);

  return (
    <section className="space-y-3">
      <div className="flex items-center justify-between">
        <h2 className="text-sm uppercase tracking-wider text-muted-foreground">Observability</h2>
        <span className="text-[11px] text-muted-foreground">{windowLabel[window]}</span>
      </div>

      <div className="grid gap-3 grid-cols-2 lg:grid-cols-4">
        <Stat
          icon={Activity}
          label="Requests"
          value={totalRequests.toLocaleString()}
          sub={peak > 0 ? `Peak ${peak} @ ${peakBucket}` : "No traffic yet"}
          accent="text-primary"
        />
        <Stat
          icon={TrendingUp}
          label="Avg / bucket"
          value={(totalRequests / Math.max(1, series.length)).toFixed(1)}
          sub={`${series.length} buckets`}
          accent="text-verified"
        />
        <Stat
          icon={Gauge}
          label="Success rate"
          value={`${successRate.toFixed(1)}%`}
          sub="Across all agents"
          accent="text-verified"
        />
        <Stat
          icon={Zap}
          label="Avg latency"
          value={`${Math.round(avgLatency)}ms`}
          sub="P50 self-reported"
          accent="text-warning"
        />
      </div>

      <div className="grid gap-3 lg:grid-cols-3">
        <div className="glass mercury-border rounded-xl p-5 lg:col-span-2">
          <div className="flex items-center justify-between mb-3">
            <div>
              <p className="text-[10px] uppercase tracking-wider text-muted-foreground">Requests over time</p>
              <p className="text-xs text-muted-foreground mt-0.5">
                Live feed of run_step events for your agents
              </p>
            </div>
            <span className="font-mono text-xs text-muted-foreground">
              ${earnings.toFixed(4)} earned
            </span>
          </div>
          <div className="h-56">
            <ResponsiveContainer width="100%" height="100%">
              <AreaChart data={series} margin={{ top: 4, right: 8, left: -12, bottom: 0 }}>
                <defs>
                  <linearGradient id="reqFill" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="0%" stopColor="hsl(var(--primary))" stopOpacity={0.4} />
                    <stop offset="100%" stopColor="hsl(var(--primary))" stopOpacity={0} />
                  </linearGradient>
                </defs>
                <CartesianGrid stroke="hsl(var(--border))" strokeOpacity={0.3} vertical={false} />
                <XAxis
                  dataKey="bucket"
                  tick={{ fill: "hsl(var(--muted-foreground))", fontSize: 10 }}
                  tickLine={false}
                  axisLine={false}
                />
                <YAxis
                  tick={{ fill: "hsl(var(--muted-foreground))", fontSize: 10 }}
                  tickLine={false}
                  axisLine={false}
                  allowDecimals={false}
                  width={32}
                />
                <Tooltip
                  cursor={{ stroke: "hsl(var(--border))" }}
                  contentStyle={{
                    background: "hsl(var(--card))",
                    border: "1px solid hsl(var(--border))",
                    borderRadius: 8,
                    fontSize: 12,
                  }}
                  labelStyle={{ color: "hsl(var(--muted-foreground))" }}
                />
                <Area
                  type="monotone"
                  dataKey="requests"
                  stroke="hsl(var(--primary))"
                  strokeWidth={2}
                  fill="url(#reqFill)"
                />
              </AreaChart>
            </ResponsiveContainer>
          </div>
        </div>

        <div className="glass mercury-border rounded-xl p-5">
          <p className="text-[10px] uppercase tracking-wider text-muted-foreground mb-3">
            Top agents by requests
          </p>
          {top.length === 0 ? (
            <div className="h-56 flex items-center justify-center text-xs text-muted-foreground">
              No requests yet
            </div>
          ) : (
            <div className="h-56">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={top} layout="vertical" margin={{ top: 4, right: 8, left: 0, bottom: 0 }}>
                  <CartesianGrid stroke="hsl(var(--border))" strokeOpacity={0.3} horizontal={false} />
                  <XAxis
                    type="number"
                    tick={{ fill: "hsl(var(--muted-foreground))", fontSize: 10 }}
                    tickLine={false}
                    axisLine={false}
                    allowDecimals={false}
                  />
                  <YAxis
                    type="category"
                    dataKey="name"
                    tick={{ fill: "hsl(var(--muted-foreground))", fontSize: 10 }}
                    tickLine={false}
                    axisLine={false}
                    width={90}
                  />
                  <Tooltip
                    cursor={{ fill: "hsl(var(--muted) / 0.3)" }}
                    contentStyle={{
                      background: "hsl(var(--card))",
                      border: "1px solid hsl(var(--border))",
                      borderRadius: 8,
                      fontSize: 12,
                    }}
                  />
                  <Bar dataKey="requests" fill="hsl(var(--primary))" radius={[0, 4, 4, 0]} />
                </BarChart>
              </ResponsiveContainer>
            </div>
          )}
        </div>
      </div>
    </section>
  );
}
