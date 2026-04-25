import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { Button } from "@/components/ui/button";
import { Sparkles, Trophy } from "lucide-react";

export interface SelectorScored {
  agentId: string;
  score: number;
  price: number;
  rating: number;
  latency: number;
}

export interface SelectorExplain {
  topK?: string[];
  weights?: Record<string, number>;
  scored?: SelectorScored[];
  rationale?: string;
}

interface Props {
  explain: SelectorExplain | null;
  chosenAgentId?: string;
}

function winningFactor(weights?: Record<string, number>): string {
  if (!weights) return "balanced";
  const entries = Object.entries(weights);
  entries.sort((a, b) => b[1] - a[1]);
  return entries[0]?.[0] ?? "balanced";
}

export function SelectorExplainability({ explain, chosenAgentId }: Props) {
  if (!explain || !explain.scored?.length) return null;
  const top3 = explain.scored.slice(0, 3);
  const factor = winningFactor(explain.weights);
  return (
    <Popover>
      <PopoverTrigger asChild>
        <Button variant="ghost" size="sm" className="h-7 px-2 text-[11px] gap-1.5">
          <Sparkles className="h-3 w-3" /> Why this agent?
        </Button>
      </PopoverTrigger>
      <PopoverContent className="w-80 glass mercury-border">
        <div className="space-y-3">
          <div>
            <p className="text-xs font-medium">Selector reasoning</p>
            <p className="text-[11px] text-muted-foreground mt-0.5">{explain.rationale}</p>
          </div>
          <div className="text-[11px] text-muted-foreground">
            Winning factor: <span className="text-foreground font-medium">{factor}</span>
          </div>
          <div className="space-y-1.5">
            {top3.map((s, idx) => {
              const won = s.agentId === chosenAgentId || idx === 0;
              return (
                <div
                  key={s.agentId}
                  className={`flex items-center justify-between rounded-md p-2 text-[11px] ${won ? "bg-verified/10 border border-verified/30" : "bg-secondary/40"}`}
                >
                  <div className="flex items-center gap-1.5">
                    {won && <Trophy className="h-3 w-3 text-verified" />}
                    <span className="font-mono">{s.agentId.slice(0, 8)}</span>
                  </div>
                  <div className="flex items-center gap-3 font-mono">
                    <span title="score">★ {s.score.toFixed(3)}</span>
                    <span title="rating" className="text-muted-foreground">{s.rating.toFixed(1)}</span>
                    <span title="price" className="text-muted-foreground">${s.price.toFixed(3)}</span>
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      </PopoverContent>
    </Popover>
  );
}
