import { useState } from "react";
import { useNavigate } from "react-router-dom";
import * as DialogPrimitive from "@radix-ui/react-dialog";
import { Star, Check, Zap, ShieldCheck, Activity, ChevronDown, Link2, FileJson, Calendar, Sparkles, Clock, Tag, X, Copy } from "lucide-react";
import type { Agent } from "@/types/agent";
import { formatPrice, categoryLabel } from "@/lib/format";
import { Button } from "@/components/ui/button";

import { Collapsible, CollapsibleContent, CollapsibleTrigger } from "@/components/ui/collapsible";
import { useAuth } from "@/contexts/AuthContext";
import { walletProvider } from "@/lib/wallet";
import { supabase } from "@/integrations/supabase/client";
import { toast } from "@/hooks/use-toast";
import { cn } from "@/lib/utils";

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

function inferContract(agent: Agent): unknown {
  const explicit =
    (agent as unknown as { sample_output?: unknown }).sample_output ??
    (agent as unknown as { output_schema?: unknown }).output_schema;
  if (explicit) return explicit;
  // Category-derived Mock Item so buyers always see the V2 data contract shape.
  switch (agent.category) {
    case "llm":
      return [{ json: { text: "<streamed completion>", tokens_in: 0, tokens_out: 0, model: agent.skill }, binary_id: null }];
    case "data":
      return [{ json: { rows: [{ id: "row_1", value: 0 }], source: agent.skill, fetched_at: "<iso8601>" }, binary_id: null }];
    case "a2a":
      return [{ json: { envelope: { from: agent.name, to: "<peer>", intent: agent.skill, payload: {} } }, binary_id: null }];
    case "compute":
      return [{ json: { job_id: "<uuid>", status: "complete", duration_ms: agent.latency_ms }, binary_id: "<artifact-uuid>" }];
    case "depin":
      return [{ json: { cid: "<ipfs-cid>", provider: agent.name, region: "<geo>" }, binary_id: "<cid-pointer>" }];
    default:
      return [{ json: {}, binary_id: null }];
  }
}

interface Props {
  agent: Agent | null;
  onClose: () => void;
}

export function AgentDetailModal({ agent, onClose }: Props) {
  const { user } = useAuth();
  const navigate = useNavigate();
  const [open, setOpen] = useState(false);
  const [contractOpen, setContractOpen] = useState(false);

  const isOpen = !!agent;

  const hire = async () => {
    if (!user || !agent) return;
    const price = Number(agent.price_usdc);
    const res = await walletProvider.debit(user.id, price, `Hired ${agent.name}`);
    if (!res.ok) return toast({ title: "Hire blocked", description: res.reason, variant: "destructive" });
    const { data: run } = await supabase.from("runs").insert({ user_id: user.id, status: "complete", total_cost: price }).select().single();
    if (run) {
      await supabase.from("run_steps").insert({
        run_id: run.id, step_index: 0, skill: agent.skill, agent_id: agent.id, price,
        rationale: `Hired from discovery modal · Verified ✓`,
        output_preview: "Simulated run complete.",
      });
    }
    toast({ title: `Hired ${agent.name}`, description: `Charged $${price.toFixed(4)}` });
    onClose();
  };

  const addToWorkflow = () => {
    if (!agent) return;
    navigate("/canvas", {
      state: {
        pinAgent: {
          id: agent.id, name: agent.name, category: agent.category, skill: agent.skill,
          price: Number(agent.price_usdc), rating: Number(agent.rating),
          success_rate: Number(agent.success_rate), latency_ms: agent.latency_ms,
        },
      },
    });
    toast({ title: "Added to canvas", description: `${agent.name} pinned to a new block.` });
    onClose();
  };

  return (
    <DialogPrimitive.Root open={isOpen} onOpenChange={(o) => !o && onClose()}>
      <DialogPrimitive.Portal>
        <DialogPrimitive.Overlay
          className={cn(
            "fixed inset-0 z-50 bg-background/40 backdrop-blur-md",
            "data-[state=open]:animate-in data-[state=closed]:animate-out",
            "data-[state=closed]:fade-out-0 data-[state=open]:fade-in-0",
          )}
        />
        <DialogPrimitive.Content
          style={{ perspective: "1200px" }}
          className={cn(
            "fixed left-[50%] top-[50%] z-50 w-[calc(100%-2rem)] max-w-2xl max-h-[85vh]",
            "translate-x-[-50%] translate-y-[-50%]",
            "glass mercury-border rounded-2xl shadow-2xl shadow-mercury-700/30",
            "overflow-hidden flex flex-col",
            "transition-all",
            "data-[state=open]:animate-modal-flip-in data-[state=closed]:animate-modal-flip-out",
          )}
        >
          {!agent ? null : (
            <>
              <DialogPrimitive.Close className="absolute right-3 top-3 z-10 rounded-md p-1.5 text-muted-foreground hover:text-foreground hover:bg-secondary/60 transition-colors">
                <X className="h-4 w-4" />
                <span className="sr-only">Close</span>
              </DialogPrimitive.Close>

              <div className="overflow-y-auto px-6 py-6 sm:px-8 sm:py-8">
                <div className="flex items-start gap-4">
                  <div className="h-14 w-14 rounded-xl bg-gradient-mercury shadow-mercury shrink-0" />
                  <div className="flex-1 min-w-0 pr-8">
                    <div className="flex items-center gap-2 flex-wrap">
                      <DialogPrimitive.Title className="text-xl font-display font-semibold leading-tight">
                        {agent.name}
                      </DialogPrimitive.Title>
                      {agent.verification === "verified" && (
                        <span className="inline-flex items-center gap-1 text-[10px] text-verified bg-verified/10 px-2 py-0.5 rounded">
                          <Check className="h-3 w-3" /> Verified
                        </span>
                      )}
                    </div>
                    <DialogPrimitive.Description className="text-xs text-muted-foreground mt-1">
                      {categoryLabel[agent.category]} · {agent.skill}
                    </DialogPrimitive.Description>
                    <div className="flex items-center gap-2 mt-2 text-xs">
                      <span className="inline-flex items-center gap-1">
                        <Star className="h-3 w-3 fill-warning text-warning" />
                        {Number(agent.rating).toFixed(1)} ({agent.rating_count})
                      </span>
                      <span className="text-muted-foreground/60">·</span>
                      <span className="text-muted-foreground">{agent.followers.toLocaleString()} followers</span>
                    </div>
                  </div>
                </div>

                <p className="text-sm leading-relaxed mt-5 text-foreground/90">{agent.description}</p>

                <div className="grid grid-cols-3 gap-2 mt-5">
                  <div className="glass p-3 rounded-lg">
                    <p className="text-[10px] text-muted-foreground uppercase tracking-wider">Price</p>
                    <p className="font-mono text-sm mt-1">{formatPrice(agent.price_usdc, agent.pricing_unit)}</p>
                  </div>
                  <div className="glass p-3 rounded-lg">
                    <p className="text-[10px] text-muted-foreground uppercase tracking-wider flex items-center gap-1">
                      <ShieldCheck className="h-3 w-3 text-verified" /> Success
                    </p>
                    <p className="font-mono text-sm mt-1">{Number(agent.success_rate).toFixed(1)}%</p>
                  </div>
                  <div className="glass p-3 rounded-lg">
                    <p className="text-[10px] text-muted-foreground uppercase tracking-wider flex items-center gap-1">
                      <Activity className="h-3 w-3 text-accent" /> Latency
                    </p>
                    <p className="font-mono text-sm mt-1">
                      {agent.latency_ms < 1000 ? `${agent.latency_ms}ms` : `${(agent.latency_ms / 1000).toFixed(2)}s`}
                    </p>
                  </div>
                </div>

                <Collapsible open={open} onOpenChange={setOpen} className="mt-5">
                  <CollapsibleTrigger className="w-full flex items-center justify-between glass mercury-border rounded-lg px-3 py-2 hover:bg-secondary/40 transition-colors">
                    <span className="text-xs font-medium inline-flex items-center gap-2">
                      <FileJson className="h-3.5 w-3.5 text-accent" /> Technical details
                    </span>
                    <ChevronDown className={`h-3.5 w-3.5 text-muted-foreground transition-transform ${open ? "rotate-180" : ""}`} />
                  </CollapsibleTrigger>
                  <CollapsibleContent className="mt-2 animate-accordion-down">
                    <div className="glass p-3 rounded-lg space-y-3 text-xs">
                      <div className="flex items-start gap-2">
                        <Link2 className="h-3.5 w-3.5 text-muted-foreground mt-0.5 shrink-0" />
                        <div className="min-w-0 flex-1">
                          <p className="text-[10px] text-muted-foreground uppercase tracking-wider">Invocation</p>
                          <p className="font-mono mt-0.5 break-all">quicksilver://agent/{agent.id.slice(0, 8)}</p>
                        </div>
                      </div>
                      <div className="flex items-start gap-2">
                        <FileJson className="h-3.5 w-3.5 text-muted-foreground mt-0.5 shrink-0" />
                        <div className="min-w-0 flex-1">
                          <p className="text-[10px] text-muted-foreground uppercase tracking-wider">Output format</p>
                          <p className="font-mono mt-0.5">{inferOutputFormat(agent.category)}</p>
                        </div>
                      </div>
                      <div className="grid grid-cols-2 gap-3 pt-1 border-t border-border/40">
                        <div className="flex items-start gap-2">
                          <Calendar className="h-3.5 w-3.5 text-muted-foreground mt-0.5 shrink-0" />
                          <div>
                            <p className="text-[10px] text-muted-foreground uppercase tracking-wider">Listed</p>
                            <p className="mt-0.5">{formatDate(agent.created_at)}</p>
                          </div>
                        </div>
                        <div className="flex items-start gap-2">
                          <Clock className="h-3.5 w-3.5 text-muted-foreground mt-0.5 shrink-0" />
                          <div>
                            <p className="text-[10px] text-muted-foreground uppercase tracking-wider">Updated</p>
                            <p className="mt-0.5">{formatDate(agent.updated_at)}</p>
                          </div>
                        </div>
                        {agent.freshness_until && (
                          <div className="flex items-start gap-2">
                            <Sparkles className="h-3.5 w-3.5 text-accent mt-0.5 shrink-0" />
                            <div>
                              <p className="text-[10px] text-muted-foreground uppercase tracking-wider">Fresh until</p>
                              <p className="mt-0.5">{formatDate(agent.freshness_until)}</p>
                            </div>
                          </div>
                        )}
                        <div className="flex items-start gap-2">
                          <Tag className="h-3.5 w-3.5 text-muted-foreground mt-0.5 shrink-0" />
                          <div>
                            <p className="text-[10px] text-muted-foreground uppercase tracking-wider">Pricing unit</p>
                            <p className="mt-0.5 capitalize">{agent.pricing_unit}</p>
                          </div>
                        </div>
                      </div>
                      <div className="pt-2 border-t border-border/40">
                        <Collapsible open={contractOpen} onOpenChange={setContractOpen}>
                          <CollapsibleTrigger className="w-full flex items-center justify-between rounded px-1 py-1 hover:bg-secondary/40 transition-colors">
                            <span className="text-[10px] text-muted-foreground uppercase tracking-wider flex items-center gap-1">
                              <FileJson className="h-3 w-3 text-accent" /> Data contract
                            </span>
                            <ChevronDown className={`h-3 w-3 text-muted-foreground transition-transform ${contractOpen ? "rotate-180" : ""}`} />
                          </CollapsibleTrigger>
                          <CollapsibleContent className="mt-1.5 animate-accordion-down">
                            <pre className="text-[10px] font-mono bg-secondary/40 rounded p-2 overflow-x-auto max-h-40 leading-relaxed">
{JSON.stringify(inferContract(agent), null, 2)}
                            </pre>
                          </CollapsibleContent>
                        </Collapsible>
                      </div>
                      <div className="pt-2 border-t border-border/40">
                        <button
                          type="button"
                          onClick={() => {
                            navigator.clipboard.writeText(agent.id);
                            toast({ title: "Agent ID copied", description: agent.id });
                          }}
                          className="group inline-flex items-center gap-1.5 font-mono text-[10px] px-2 py-1 rounded border border-border/60 bg-secondary/30 hover:bg-secondary/60 hover:border-border transition-colors max-w-full"
                          title="Click to copy agent ID"
                        >
                          <span className="text-muted-foreground">id:</span>
                          <span className="truncate">{agent.id}</span>
                          <Copy className="h-3 w-3 text-muted-foreground group-hover:text-foreground shrink-0" />
                        </button>
                      </div>
                    </div>
                  </CollapsibleContent>
                </Collapsible>


                <div className="flex gap-2 mt-5">
                  <Button onClick={hire} className="flex-1 bg-gradient-mercury text-primary-foreground hover:opacity-90 shadow-mercury">
                    <Zap className="h-4 w-4" /> Hire once
                  </Button>
                  <Button variant="outline" className="flex-1" onClick={addToWorkflow}>
                    Add to workflow
                  </Button>
                </div>
              </div>
            </>
          )}
        </DialogPrimitive.Content>
      </DialogPrimitive.Portal>
    </DialogPrimitive.Root>
  );
}
