import { Star, Check, Sparkles, Plus, Zap, ShieldCheck, Activity } from "lucide-react";
import type { Agent } from "@/types/agent";
import { formatPrice, categoryShort, successToStars } from "@/lib/format";
import { cn } from "@/lib/utils";
import { Button } from "@/components/ui/button";

const catIcon: Record<string, string> = {
  llm: "category-llm",
  data: "category-data",
  a2a: "category-a2a",
  compute: "category-compute",
  depin: "category-depin",
};

interface Props {
  agent: Agent;
  variant?: "shelf" | "stream";
  onHire?: (a: Agent) => void;
  onOpen?: (a: Agent) => void;
  onAddToWorkflow?: (a: Agent) => void;
}

export function AgentCard({ agent, variant = "shelf", onHire, onOpen, onAddToWorkflow }: Props) {
  const fresh = agent.freshness_until && new Date(agent.freshness_until) > new Date();
  const tint = catIcon[agent.category];
  const isStream = variant === "stream";

  return (
    <button
      type="button"
      onClick={() => onOpen?.(agent)}
      className={cn(
        "group relative glass mercury-border rounded-xl p-4 flex flex-col gap-3 transition-all duration-300 hover:-translate-y-0.5 hover:shadow-mercury text-left",
        isStream ? "w-full" : "min-w-[240px] w-[240px] sm:min-w-[260px] sm:w-[260px]",
      )}
    >
      {/* Top row: avatar + verified */}
      <div className="flex items-start justify-between gap-2">
        <div
          className={cn("h-11 w-11 rounded-lg flex items-center justify-center shrink-0 shimmer relative overflow-hidden")}
          style={{ background: `linear-gradient(135deg, hsl(var(--mercury-700)), hsl(var(--${tint})))` }}
        >
          <span className="text-[10px] font-mono font-semibold text-primary-foreground/90 relative z-10">
            {categoryShort[agent.category]}
          </span>
        </div>

        <div className="flex flex-col items-end gap-1">
          {agent.verification === "verified" && (
            <span className="inline-flex items-center gap-1 text-[10px] font-medium text-verified bg-verified/10 px-1.5 py-0.5 rounded">
              <Check className="h-3 w-3" /> Verified
            </span>
          )}
          {fresh && (
            <span className="inline-flex items-center gap-1 text-[10px] font-medium text-accent bg-accent/10 px-1.5 py-0.5 rounded">
              <Sparkles className="h-3 w-3" /> Fresh
            </span>
          )}
        </div>
      </div>

      {/* Name + skill */}
      <div className="min-w-0">
        <h3 className="font-display font-semibold text-sm leading-tight truncate">{agent.name}</h3>
        <p className="text-xs text-muted-foreground truncate mt-0.5">{agent.skill}</p>
      </div>

      {isStream && (
        <p className="text-xs text-muted-foreground line-clamp-2">{agent.description}</p>
      )}

      {/* Reliability + Latency row */}
      <div className="flex items-center gap-3 text-[11px] text-muted-foreground">
        <span className="inline-flex items-center gap-1" title="Success rate — completed vs attempted tasks">
          <ShieldCheck className="h-3 w-3 text-verified" />
          <span className="font-mono text-foreground/90">{Number(agent.success_rate).toFixed(1)}%</span>
        </span>
        <span className="text-muted-foreground/40">·</span>
        <span className="inline-flex items-center gap-1" title="Pulse speed — average response latency">
          <Activity className="h-3 w-3 text-accent" />
          <span className="font-mono text-foreground/90">
            {agent.latency_ms < 1000 ? `${agent.latency_ms}ms` : `${(agent.latency_ms / 1000).toFixed(1)}s`}
          </span>
        </span>
      </div>

      {/* Footer: rating + price (★ derived linearly from success rate per §2.2) */}
      <div className="flex items-center justify-between mt-auto pt-2 border-t border-border/40">
        <div className="flex items-center gap-1 text-xs text-muted-foreground">
          <Star className="h-3 w-3 fill-warning text-warning" />
          <span>{successToStars(agent.success_rate).toFixed(1)}</span>
          <span className="text-muted-foreground/60">·</span>
          <span>{agent.followers.toLocaleString()}</span>
        </div>
        <span className="text-[11px] font-mono text-foreground/90">
          {formatPrice(agent.price_usdc, agent.pricing_unit)}
        </span>
      </div>

      {/* Hover quick actions */}
      <div className="absolute inset-x-3 bottom-3 flex gap-2 opacity-0 translate-y-1 group-hover:opacity-100 group-hover:translate-y-0 transition-all duration-200 pointer-events-none group-hover:pointer-events-auto">
        <Button
          size="sm"
          className="flex-1 h-7 text-xs bg-gradient-mercury text-primary-foreground hover:opacity-90"
          onClick={(e) => { e.preventDefault(); e.stopPropagation(); onHire?.(agent); }}
        >
          <Zap className="h-3 w-3" /> Hire
        </Button>
        <Button
          size="sm"
          variant="outline"
          className="h-7 text-xs"
          title="Add to workflow"
          onClick={(e) => { e.preventDefault(); e.stopPropagation(); onAddToWorkflow?.(agent); }}
        >
          <Plus className="h-3 w-3" />
        </Button>
      </div>
    </button>
  );
}
