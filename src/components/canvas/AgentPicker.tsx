import { useEffect, useMemo, useState } from "react";
import { supabase } from "@/integrations/supabase/client";
import { Label } from "@/components/ui/label";
import { Input } from "@/components/ui/input";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Loader2, Search, X, BadgeCheck } from "lucide-react";
import { cn } from "@/lib/utils";
import type { AgentCategory } from "@/types/agent";

interface AgentRow {
  id: string;
  name: string;
  skill: string;
  price_usdc: number;
  rating: number;
  success_rate: number;
  latency_ms: number;
  verification: string;
  category: AgentCategory;
}

interface Props {
  category: AgentCategory;
  searchTerm: string;
  pinnedAgentId?: string | null;
  onPin: (agentId: string | null, agent?: AgentRow) => void;
}

export function AgentPicker({ category, searchTerm, pinnedAgentId, onPin }: Props) {
  const [agents, setAgents] = useState<AgentRow[]>([]);
  const [loading, setLoading] = useState(false);
  const [query, setQuery] = useState("");

  useEffect(() => {
    let ignore = false;
    (async () => {
      setLoading(true);
      // Pull a generous candidate pool: same category OR matching skill term.
      const { data } = await supabase
        .from("agents")
        .select("id,name,skill,price_usdc,rating,success_rate,latency_ms,verification,category")
        .eq("is_demo_fixture", false)
        .or(`category.eq.${category},skill.ilike.%${searchTerm}%`)
        .order("rating", { ascending: false })
        .limit(60);
      if (!ignore) {
        setAgents((data ?? []) as AgentRow[]);
        setLoading(false);
      }
    })();
    return () => { ignore = true; };
  }, [category, searchTerm]);

  const pinned = useMemo(
    () => agents.find((a) => a.id === pinnedAgentId) ?? null,
    [agents, pinnedAgentId],
  );

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return agents;
    return agents.filter(
      (a) => a.name.toLowerCase().includes(q) || a.skill.toLowerCase().includes(q),
    );
  }, [agents, query]);

  return (
    <div>
      <div className="flex items-center justify-between mb-1.5">
        <Label className="text-xs">Specific service</Label>
        {pinned && (
          <button
            type="button"
            onClick={() => onPin(null)}
            className="text-[10px] text-muted-foreground hover:text-foreground inline-flex items-center gap-1"
          >
            <X className="h-3 w-3" /> Auto-hire
          </button>
        )}
      </div>

      {pinned ? (
        <div className="rounded-lg border border-primary/40 bg-primary/5 p-2.5">
          <div className="flex items-center gap-2">
            <p className="text-xs font-semibold truncate flex-1">{pinned.name}</p>
            {pinned.verification === "verified" && (
              <BadgeCheck className="h-3.5 w-3.5 text-verified shrink-0" />
            )}
          </div>
          <div className="mt-1 flex items-center gap-3 text-[10px] font-mono text-muted-foreground">
            <span>⭐ {Number(pinned.rating).toFixed(1)}</span>
            <span>{Number(pinned.success_rate).toFixed(0)}%</span>
            <span>{pinned.latency_ms}ms</span>
            <span className="ml-auto text-foreground/90">${Number(pinned.price_usdc).toFixed(4)}</span>
          </div>
        </div>
      ) : (
        <p className="text-[10px] text-muted-foreground mb-2">
          Auto-hires the best match. Pick one below to lock it.
        </p>
      )}

      <div className="relative mt-2">
        <Search className="h-3.5 w-3.5 absolute left-2.5 top-1/2 -translate-y-1/2 text-muted-foreground" />
        <Input
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          placeholder="Search agents…"
          className="h-8 pl-8 text-xs"
        />
      </div>

      <div className="mt-2 max-h-56 overflow-y-auto rounded-lg border border-border/60 divide-y divide-border/40">
        {loading && (
          <div className="flex items-center justify-center py-6 text-muted-foreground">
            <Loader2 className="h-4 w-4 animate-spin" />
          </div>
        )}
        {!loading && filtered.length === 0 && (
          <p className="p-3 text-xs text-muted-foreground text-center">No matching agents.</p>
        )}
        {!loading && filtered.map((a) => {
          const isPinned = a.id === pinnedAgentId;
          return (
            <button
              key={a.id}
              type="button"
              onClick={() => onPin(isPinned ? null : a.id, isPinned ? undefined : a)}
              className={cn(
                "w-full text-left px-2.5 py-2 hover:bg-secondary/60 transition-colors",
                isPinned && "bg-primary/10",
              )}
            >
              <div className="flex items-center gap-2">
                <p className="text-xs font-medium truncate flex-1">{a.name}</p>
                {a.verification === "verified" && (
                  <BadgeCheck className="h-3 w-3 text-verified shrink-0" />
                )}
                <Badge variant="outline" className="text-[9px] px-1 py-0 h-4 shrink-0">
                  {a.category}
                </Badge>
              </div>
              <div className="mt-0.5 flex items-center gap-3 text-[10px] font-mono text-muted-foreground">
                <span>⭐ {Number(a.rating).toFixed(1)}</span>
                <span>{Number(a.success_rate).toFixed(0)}%</span>
                <span>{a.latency_ms}ms</span>
                <span className="ml-auto text-foreground/90">${Number(a.price_usdc).toFixed(4)}</span>
              </div>
            </button>
          );
        })}
      </div>
    </div>
  );
}
