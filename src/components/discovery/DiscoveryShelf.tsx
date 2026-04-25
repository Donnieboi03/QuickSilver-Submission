import { useRef } from "react";
import { ChevronLeft, ChevronRight, ArrowRight } from "lucide-react";
import { AgentCard } from "./AgentCard";
import type { Agent } from "@/types/agent";

interface Props {
  title: string;
  subtitle?: string;
  items: Agent[] | undefined;
  loading?: boolean;
  onSeeAll?: () => void;
  onHire?: (a: Agent) => void;
  onOpen?: (a: Agent) => void;
  onAddToWorkflow?: (a: Agent) => void;
}

export function DiscoveryShelf({ title, subtitle, items, loading, onSeeAll, onHire, onOpen, onAddToWorkflow }: Props) {
  const railRef = useRef<HTMLDivElement>(null);

  const scroll = (dir: -1 | 1) => {
    const el = railRef.current;
    if (!el) return;
    el.scrollBy({ left: dir * (el.clientWidth * 0.85), behavior: "smooth" });
  };

  return (
    <section className="space-y-3 group/shelf" aria-label={title}>
      <div className="flex items-end justify-between px-1">
        <div>
          <h2 className="text-lg font-display font-semibold tracking-tight">{title}</h2>
          {subtitle && <p className="text-xs text-muted-foreground mt-0.5">{subtitle}</p>}
        </div>
        <div className="flex items-center gap-1">
          <button
            type="button"
            aria-label="Scroll left"
            onClick={() => scroll(-1)}
            className="hidden md:inline-flex h-8 w-8 items-center justify-center rounded-md text-muted-foreground hover:text-foreground hover:bg-secondary opacity-0 group-hover/shelf:opacity-100 transition-opacity"
          >
            <ChevronLeft className="h-4 w-4" />
          </button>
          <button
            type="button"
            aria-label="Scroll right"
            onClick={() => scroll(1)}
            className="hidden md:inline-flex h-8 w-8 items-center justify-center rounded-md text-muted-foreground hover:text-foreground hover:bg-secondary opacity-0 group-hover/shelf:opacity-100 transition-opacity"
          >
            <ChevronRight className="h-4 w-4" />
          </button>
          {onSeeAll && (
            <button
              type="button"
              onClick={onSeeAll}
              className="inline-flex items-center gap-1 text-xs text-muted-foreground hover:text-foreground transition-colors px-2 py-1"
            >
              See all <ArrowRight className="h-3 w-3" />
            </button>
          )}
        </div>
      </div>

      <div
        ref={railRef}
        className="scroll-rail flex gap-3 overflow-x-auto pb-2 -mx-1 px-1 snap-x"
      >
        {loading && Array.from({ length: 6 }).map((_, i) => (
          <div key={i} className="min-w-[240px] w-[240px] h-[170px] rounded-xl bg-muted animate-pulse" />
        ))}
        {!loading && items?.map((a) => (
          <AgentCard key={a.id} agent={a} variant="shelf" onHire={onHire} onOpen={onOpen} onAddToWorkflow={onAddToWorkflow} />
        ))}
        {!loading && items && items.length === 0 && (
          <div className="text-sm text-muted-foreground py-8 px-2">Nothing here yet.</div>
        )}
      </div>
    </section>
  );
}
