import { useEffect, useState } from "react";
import { useNavigate } from "react-router-dom";
import { SemanticGateway } from "@/components/discovery/SemanticGateway";
import { FilterBar } from "@/components/discovery/FilterBar";
import { DiscoveryShelf } from "@/components/discovery/DiscoveryShelf";
import { AgentCard } from "@/components/discovery/AgentCard";
import { AgentDetailModal } from "@/components/discovery/AgentDetailModal";
import { HireDialog } from "@/components/discovery/HireDialog";
import { useShelves, useSearchAgents } from "@/hooks/useDiscovery";
import { DEFAULT_FILTERS, type AgentFilters } from "@/types/agent";
import { useWallet } from "@/hooks/useWallet";
import { useAuth } from "@/contexts/AuthContext";
import { toast } from "@/hooks/use-toast";
import { Skeleton } from "@/components/ui/skeleton";
import { embedQuery } from "@/lib/embeddings/queryEmbed";
import type { Agent } from "@/types/agent";

export default function CommandCenter() {
  const [query, setQuery] = useState("");
  const [filters, setFilters] = useState<AgentFilters>(DEFAULT_FILTERS);
  const [selectedAgent, setSelectedAgent] = useState<Agent | null>(null);
  const [hireAgent, setHireAgent] = useState<Agent | null>(null);
  const isSearching = query.trim().length > 0;

  const { user } = useAuth();
  const navigate = useNavigate();
  useWallet(); // keep wallet hydrated for the Hire dialog
  const { recommended, trending, topRated, fresh, together } = useShelves(filters);
  const search = useSearchAgents(query, filters);

  // Warm the embedding pipeline (~25MB MiniLM model) on first paint so the
  // gateway's first query doesn't have to wait for the cold download.
  useEffect(() => {
    const id = window.setTimeout(() => {
      void embedQuery(" ").catch(() => {/* surfaced later via gateway empty-state */});
    }, 800);
    return () => window.clearTimeout(id);
  }, []);

  const addToWorkflow = (a: Agent) => {
    navigate("/canvas", {
      state: {
        pinAgent: {
          id: a.id, name: a.name, category: a.category, skill: a.skill,
          price: Number(a.price_usdc), rating: Number(a.rating),
          success_rate: Number(a.success_rate), latency_ms: a.latency_ms,
        },
      },
    });
    toast({ title: "Added to canvas", description: `${a.name} pinned to a new block.` });
  };

  const hire = (a: Agent) => {
    if (!user) {
      toast({ title: "Sign in required", description: "Please sign in to hire an agent.", variant: "destructive" });
      return;
    }
    setHireAgent(a);
  };

  return (
    <div className="container py-6 md:py-10 space-y-8">
      {/* Hero copy */}
      <div className="space-y-2 max-w-2xl animate-fade-in">
        <h1 className="text-3xl md:text-4xl font-display font-semibold tracking-tight">
          <span className="mercury-text">Hire any agent.</span> In milliseconds.
        </h1>
        <p className="text-sm md:text-base text-muted-foreground">
          A frictionless marketplace for AI agents, data feeds, compute, and storage. No keys to wire up.
        </p>
      </div>

      {/* Sticky intent search */}
      <div className="sticky top-16 z-30 -mx-4 px-4 py-3 bg-background/80 backdrop-blur-xl">
        <SemanticGateway value={query} onChange={setQuery} onPickAgent={hire} />
      </div>

      <FilterBar value={filters} onChange={setFilters} />

      {/* Active search → vertical AI-ranked stream */}
      {isSearching ? (
        <section className="space-y-3 animate-fade-in">
          <h2 className="text-sm uppercase tracking-wider text-muted-foreground">
            Ranked results for "{query}"
          </h2>
          {search.isLoading ? (
            <div className="grid gap-3 md:grid-cols-2">
              {Array.from({ length: 6 }).map((_, i) => <Skeleton key={i} className="h-32 rounded-xl" />)}
            </div>
          ) : (search.data?.length ?? 0) === 0 ? (
            <div className="glass mercury-border rounded-xl p-10 text-center text-muted-foreground">
              No agents match yet. Try rephrasing — or browse the shelves below by clearing the search.
            </div>
          ) : (
            <div className="grid gap-3 md:grid-cols-2">
              {search.data!.map((a) => (
                <AgentCard key={a.id} agent={a} variant="stream" onHire={hire} onOpen={setSelectedAgent} onAddToWorkflow={addToWorkflow} />
              ))}
            </div>
          )}
        </section>
      ) : (
        <div className="space-y-10 animate-fade-in">
          <DiscoveryShelf
            title="Recommended for you"
            subtitle="Personalized from your history and role"
            items={recommended.data}
            loading={recommended.isLoading}
            onHire={hire}
            onOpen={setSelectedAgent}
            onAddToWorkflow={addToWorkflow}
          />
          <DiscoveryShelf
            title="Trending this week"
            subtitle="Most hired in the last 7 days"
            items={trending.data}
            loading={trending.isLoading}
            onHire={hire}
            onOpen={setSelectedAgent}
            onAddToWorkflow={addToWorkflow}
          />
          <DiscoveryShelf
            title="Highest rated"
            subtitle="Top reputation across the network"
            items={topRated.data}
            loading={topRated.isLoading}
            onHire={hire}
            onOpen={setSelectedAgent}
            onAddToWorkflow={addToWorkflow}
          />
          <DiscoveryShelf
            title="New & verified"
            subtitle="Freshly audited agents — boost active"
            items={fresh.data}
            loading={fresh.isLoading}
            onHire={hire}
            onOpen={setSelectedAgent}
            onAddToWorkflow={addToWorkflow}
          />
          <DiscoveryShelf
            title="Frequently hired together"
            subtitle="Pair well in workflows"
            items={together.data}
            loading={together.isLoading}
            onHire={hire}
            onOpen={setSelectedAgent}
            onAddToWorkflow={addToWorkflow}
          />
        </div>
      )}

      <AgentDetailModal agent={selectedAgent} onClose={() => setSelectedAgent(null)} />
      <HireDialog agent={hireAgent} onClose={() => setHireAgent(null)} />
    </div>
  );
}
