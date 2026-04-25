import { useParams, Link, useNavigate } from "react-router-dom";
import { useQuery } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { AGENT_PUBLIC_COLS, type Agent } from "@/types/agent";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { ArrowLeft, Star, Check, Zap, ShieldCheck, Activity, ChevronDown, Link2, FileJson, Calendar, Sparkles, Clock, Tag } from "lucide-react";
import { formatPrice, categoryLabel } from "@/lib/format";
import { useAuth } from "@/contexts/AuthContext";
import { walletProvider } from "@/lib/wallet";
import { toast } from "@/hooks/use-toast";
import { Collapsible, CollapsibleContent, CollapsibleTrigger } from "@/components/ui/collapsible";
import { Badge } from "@/components/ui/badge";
import { useState } from "react";

function formatDate(iso: string) {
  return new Date(iso).toLocaleDateString(undefined, { year: "numeric", month: "short", day: "numeric" });
}

function inferOutputFormat(category: string): string {
  switch (category) {
    case "llm": return "text/plain · streamed tokens";
    case "data": return "application/json · structured rows";
    case "a2a": return "application/json · agent envelope";
    case "compute": return "application/octet-stream · job artifact";
    case "depin": return "application/json · CID + metadata";
    default: return "application/json";
  }
}

export default function AgentDetail() {
  const { id } = useParams();
  const { user } = useAuth();
  const navigate = useNavigate();
  const [open, setOpen] = useState(false);
  const { data: agent, isLoading } = useQuery({
    queryKey: ["agent", id],
    enabled: !!id,
    queryFn: async () => {
      const { data } = await supabase.from("agents").select(AGENT_PUBLIC_COLS).eq("id", id!).maybeSingle();
      return data as Agent | null;
    },
  });

  const addToWorkflow = () => {
    if (!agent) return;
    navigate("/canvas", {
      state: {
        pinAgent: {
          id: agent.id,
          name: agent.name,
          category: agent.category,
          skill: agent.skill,
          price: Number(agent.price_usdc),
          rating: Number(agent.rating),
          success_rate: Number(agent.success_rate),
          latency_ms: agent.latency_ms,
        },
      },
    });
    toast({ title: "Added to canvas", description: `${agent.name} pinned to a new block.` });
  };

  const hire = async () => {
    if (!user || !agent) return;
    const price = Number(agent.price_usdc);
    const res = await walletProvider.debit(user.id, price, `Hired ${agent.name}`);
    if (!res.ok) return toast({ title: "Hire blocked", description: res.reason, variant: "destructive" });
    const { data: run } = await supabase.from("runs").insert({ user_id: user.id, status: "complete", total_cost: price }).select().single();
    if (run) {
      await supabase.from("run_steps").insert({
        run_id: run.id, step_index: 0, skill: agent.skill, agent_id: agent.id, price,
        rationale: `Hired direct from agent page · Verified ✓`,
        output_preview: "Simulated run complete.",
      });
    }
    toast({ title: `Hired ${agent.name}`, description: `Charged $${price.toFixed(4)}` });
  };

  if (isLoading) return <div className="container py-16 text-muted-foreground">Loading…</div>;
  if (!agent) return <div className="container py-16">Agent not found.</div>;

  return (
    <div className="container py-8 max-w-3xl space-y-6">
      <Link to="/" className="inline-flex items-center gap-1.5 text-sm text-muted-foreground hover:text-foreground">
        <ArrowLeft className="h-4 w-4" /> Back to discovery
      </Link>

      <Card className="glass mercury-border p-8">
        <div className="flex items-start gap-5">
          <div className="h-16 w-16 rounded-xl bg-gradient-mercury shadow-mercury shrink-0" />
          <div className="flex-1 min-w-0">
            <div className="flex items-center gap-2 flex-wrap">
              <h1 className="text-2xl font-display font-semibold">{agent.name}</h1>
              {agent.verification === "verified" && (
                <span className="inline-flex items-center gap-1 text-xs text-verified bg-verified/10 px-2 py-0.5 rounded">
                  <Check className="h-3 w-3" /> QuickSilver Verified
                </span>
              )}
            </div>
            <p className="text-sm text-muted-foreground mt-1">{categoryLabel[agent.category]} · {agent.skill}</p>
            <div className="flex items-center gap-3 mt-3 text-sm">
              <span className="inline-flex items-center gap-1"><Star className="h-3.5 w-3.5 fill-warning text-warning" /> {Number(agent.rating).toFixed(1)} ({agent.rating_count})</span>
              <span className="text-muted-foreground">·</span>
              <span className="text-muted-foreground">{agent.followers.toLocaleString()} followers</span>
            </div>
          </div>
        </div>

        <p className="text-sm leading-relaxed mt-6">{agent.description}</p>

        <div className="grid grid-cols-2 md:grid-cols-3 gap-3 mt-6">
          <div className="glass p-4 rounded-lg">
            <p className="text-xs text-muted-foreground uppercase tracking-wider">Price</p>
            <p className="font-mono text-lg mt-1">{formatPrice(agent.price_usdc, agent.pricing_unit)}</p>
          </div>
          <div className="glass p-4 rounded-lg">
            <p className="text-xs text-muted-foreground uppercase tracking-wider flex items-center gap-1">
              <ShieldCheck className="h-3 w-3 text-verified" /> Success rate
            </p>
            <p className="font-mono text-lg mt-1">{Number(agent.success_rate).toFixed(1)}%</p>
          </div>
          <div className="glass p-4 rounded-lg">
            <p className="text-xs text-muted-foreground uppercase tracking-wider flex items-center gap-1">
              <Activity className="h-3 w-3 text-accent" /> Pulse speed
            </p>
            <p className="font-mono text-lg mt-1">
              {agent.latency_ms < 1000 ? `${agent.latency_ms}ms` : `${(agent.latency_ms / 1000).toFixed(2)}s`}
            </p>
          </div>
        </div>

        <Collapsible open={open} onOpenChange={setOpen} className="mt-6">
          <CollapsibleTrigger className="w-full flex items-center justify-between glass mercury-border rounded-lg px-4 py-3 hover:bg-secondary/40 transition-colors">
            <span className="text-sm font-medium inline-flex items-center gap-2">
              <FileJson className="h-4 w-4 text-accent" /> Technical details
            </span>
            <ChevronDown className={`h-4 w-4 text-muted-foreground transition-transform ${open ? "rotate-180" : ""}`} />
          </CollapsibleTrigger>
          <CollapsibleContent className="mt-3 space-y-3 animate-accordion-down">
            <div className="glass p-4 rounded-lg space-y-3">
              <div className="flex items-start gap-3">
                <Link2 className="h-4 w-4 text-muted-foreground mt-0.5 shrink-0" />
                <div className="min-w-0 flex-1">
                  <p className="text-xs text-muted-foreground uppercase tracking-wider">Invocation</p>
                  <p className="font-mono text-xs mt-1 break-all">
                    quicksilver://agent/{agent.id.slice(0, 8)}
                  </p>
                  <p className="text-[10px] text-muted-foreground/70 mt-1">
                    Routed through QuickSilver. The seller's endpoint is private.
                  </p>
                </div>
              </div>

              <div className="flex items-start gap-3">
                <FileJson className="h-4 w-4 text-muted-foreground mt-0.5 shrink-0" />
                <div className="min-w-0 flex-1">
                  <p className="text-xs text-muted-foreground uppercase tracking-wider">Output format</p>
                  <p className="font-mono text-xs mt-1">{inferOutputFormat(agent.category)}</p>
                </div>
              </div>

              <div className="flex items-start gap-3">
                <Tag className="h-4 w-4 text-muted-foreground mt-0.5 shrink-0" />
                <div className="min-w-0 flex-1">
                  <p className="text-xs text-muted-foreground uppercase tracking-wider">Pricing model</p>
                  <p className="font-mono text-xs mt-1">
                    {formatPrice(agent.price_usdc, agent.pricing_unit)} · settled in USDC per call
                  </p>
                </div>
              </div>

              <div className="grid grid-cols-2 gap-3 pt-1">
                <div className="flex items-start gap-2">
                  <Calendar className="h-4 w-4 text-muted-foreground mt-0.5 shrink-0" />
                  <div className="min-w-0">
                    <p className="text-[10px] text-muted-foreground uppercase tracking-wider">Listed</p>
                    <p className="text-xs mt-0.5">{formatDate(agent.created_at)}</p>
                  </div>
                </div>
                <div className="flex items-start gap-2">
                  <Clock className="h-4 w-4 text-muted-foreground mt-0.5 shrink-0" />
                  <div className="min-w-0">
                    <p className="text-[10px] text-muted-foreground uppercase tracking-wider">Last updated</p>
                    <p className="text-xs mt-0.5">{formatDate(agent.updated_at)}</p>
                  </div>
                </div>
                {agent.freshness_until && (
                  <div className="flex items-start gap-2">
                    <Sparkles className="h-4 w-4 text-accent mt-0.5 shrink-0" />
                    <div className="min-w-0">
                      <p className="text-[10px] text-muted-foreground uppercase tracking-wider">Fresh until</p>
                      <p className="text-xs mt-0.5">{formatDate(agent.freshness_until)}</p>
                    </div>
                  </div>
                )}
                <div className="flex items-start gap-2">
                  <ShieldCheck className="h-4 w-4 text-verified mt-0.5 shrink-0" />
                  <div className="min-w-0">
                    <p className="text-[10px] text-muted-foreground uppercase tracking-wider">Verification</p>
                    <p className="text-xs mt-0.5 capitalize">{agent.verification}</p>
                  </div>
                </div>
              </div>

              <div className="pt-2 border-t border-border/40">
                <p className="text-[10px] text-muted-foreground uppercase tracking-wider mb-2">Identifiers</p>
                <div className="flex flex-wrap gap-1.5">
                  <Badge variant="outline" className="font-mono text-[10px]">id: {agent.id.slice(0, 12)}…</Badge>
                  <Badge variant="outline" className="font-mono text-[10px]">cat: {agent.category}</Badge>
                  <Badge variant="outline" className="font-mono text-[10px]">unit: {agent.pricing_unit}</Badge>
                </div>
              </div>
            </div>
          </CollapsibleContent>
        </Collapsible>

        <div className="flex gap-3 mt-6">
          <Button onClick={hire} className="flex-1 bg-gradient-mercury text-primary-foreground hover:opacity-90 shadow-mercury">
            <Zap className="h-4 w-4" /> Hire once
          </Button>
          <Button variant="outline" className="flex-1" onClick={addToWorkflow}>Add to workflow</Button>
        </div>
      </Card>
    </div>
  );
}
