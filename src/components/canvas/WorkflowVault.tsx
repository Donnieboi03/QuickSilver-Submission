import { useEffect, useState } from "react";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/contexts/AuthContext";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { ScrollArea } from "@/components/ui/scroll-area";
import { GOLDEN_PATHS, materialize, type WorkflowTemplate } from "@/lib/templates/goldenPaths";
import type { CanvasGraph, ReceiptLine } from "@/lib/orchestrator";
import { History, Sparkles, ChevronLeft, ChevronRight, FileClock } from "lucide-react";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";

interface WorkflowRow {
  id: string;
  name: string;
  updated_at: string;
}

interface RunRow {
  id: string;
  status: string;
  total_cost: number;
  created_at: string;
  workflow_id: string | null;
}

interface Props {
  onLoadGraph: (graph: CanvasGraph, name: string, workflowId: string | null) => void;
  onReplayRun: (graph: CanvasGraph, lines: ReceiptLine[], total: number) => void;
}

export function WorkflowVault({ onLoadGraph, onReplayRun }: Props) {
  const { user } = useAuth();
  const [collapsed, setCollapsed] = useState(false);
  const [workflows, setWorkflows] = useState<WorkflowRow[]>([]);
  const [runs, setRuns] = useState<RunRow[]>([]);
  const [loading, setLoading] = useState(false);

  const refresh = async () => {
    if (!user) return;
    setLoading(true);
    const [{ data: wf }, { data: rn }] = await Promise.all([
      supabase
        .from("workflows")
        .select("id,name,updated_at")
        .eq("owner_id", user.id)
        .order("updated_at", { ascending: false })
        .limit(20),
      supabase
        .from("runs")
        .select("id,status,total_cost,created_at,workflow_id")
        .eq("user_id", user.id)
        .order("created_at", { ascending: false })
        .limit(20),
    ]);
    setWorkflows((wf as WorkflowRow[]) ?? []);
    setRuns((rn as RunRow[]) ?? []);
    setLoading(false);
  };

  useEffect(() => { void refresh(); }, [user?.id]);

  const loadTemplate = (t: WorkflowTemplate) => {
    const graph = materialize(t);
    onLoadGraph(graph, t.name, null);
  };

  const loadWorkflow = async (wfId: string) => {
    const { data } = await supabase
      .from("workflows")
      .select("id,name,graph")
      .eq("id", wfId)
      .maybeSingle();
    if (!data || !data.graph) return;
    const g = data.graph as unknown as CanvasGraph;
    onLoadGraph(g, data.name, data.id);
  };

  const loadRun = async (runId: string) => {
    const { data: run } = await supabase
      .from("runs")
      .select("id,total_cost,graph_snapshot")
      .eq("id", runId)
      .maybeSingle();
    const { data: steps } = await supabase
      .from("run_steps")
      .select("step_index,skill,price,rationale,output_preview,agent_id")
      .eq("run_id", runId)
      .order("step_index", { ascending: true });
    if (!run?.graph_snapshot) return;
    const lines: ReceiptLine[] = (steps ?? []).map((s, i) => ({
      nodeId: `replay_${i}`,
      skill: s.skill,
      agentName: s.agent_id ? s.agent_id.toString().slice(0, 8) : "—",
      price: Number(s.price ?? 0),
      rationale: s.rationale ?? "",
      status: "ok" as const,
      kind: "service" as const,
      phasesComplete: ["discovery", "handshake", "execution", "settlement"],
    }));
    onReplayRun(run.graph_snapshot as unknown as CanvasGraph, lines, Number(run.total_cost ?? 0));
  };

  if (collapsed) {
    return (
      <aside className="glass mercury-border rounded-xl p-2 w-10 h-fit flex flex-col items-center gap-2">
        <Button size="icon" variant="ghost" onClick={() => setCollapsed(false)} title="Open Vault">
          <ChevronRight className="h-3.5 w-3.5" />
        </Button>
        <FileClock className="h-4 w-4 text-muted-foreground" />
      </aside>
    );
  }

  return (
    <aside className="glass mercury-border rounded-xl p-3 w-56 h-fit space-y-2 max-h-[calc(100vh-7rem)] overflow-hidden flex flex-col">
      <div className="flex items-center justify-between">
        <p className="text-[10px] uppercase tracking-wider text-muted-foreground">Vault</p>
        <Button size="icon" variant="ghost" className="h-5 w-5" onClick={() => setCollapsed(true)} title="Collapse">
          <ChevronLeft className="h-3 w-3" />
        </Button>
      </div>

      <Tabs defaultValue="templates" className="flex-1 flex flex-col min-h-0">
        <TabsList className="grid grid-cols-2 h-7 p-0.5">
          <TabsTrigger value="templates" className="text-[10px] data-[state=active]:bg-secondary">
            <Sparkles className="h-3 w-3 mr-1" /> Templates
          </TabsTrigger>
          <TabsTrigger value="history" className="text-[10px] data-[state=active]:bg-secondary">
            <History className="h-3 w-3 mr-1" /> History
          </TabsTrigger>
        </TabsList>

        <TabsContent value="templates" className="flex-1 mt-2 m-0 min-h-0">
          <ScrollArea className="h-[300px] pr-2 -mr-2">
            <div className="space-y-1.5">
              {GOLDEN_PATHS.map((t) => (
                <button
                  key={t.id}
                  type="button"
                  onClick={() => loadTemplate(t)}
                  className="w-full text-left p-2 rounded-lg bg-secondary/40 hover:bg-secondary border border-transparent hover:border-border transition-colors group"
                  title={t.description}
                >
                  <div className="flex items-start gap-2">
                    <t.icon className="h-3.5 w-3.5 text-accent mt-0.5 shrink-0" />
                    <div className="min-w-0">
                      <p className="text-xs font-medium truncate">{t.name}</p>
                      <p className="text-[10px] text-muted-foreground truncate">{t.description}</p>
                    </div>
                  </div>
                </button>
              ))}
            </div>
          </ScrollArea>
        </TabsContent>

        <TabsContent value="history" className="flex-1 mt-2 m-0 min-h-0">
          <ScrollArea className="h-[300px] pr-2 -mr-2">
            {loading && <p className="text-[10px] text-muted-foreground">Loading…</p>}
            {!loading && workflows.length === 0 && runs.length === 0 && (
              <p className="text-[10px] text-muted-foreground italic">
                No workflows yet — start from a template.
              </p>
            )}

            {workflows.length > 0 && (
              <div className="space-y-1">
                <p className="text-[9px] uppercase tracking-wider text-muted-foreground/70 px-1">
                  Saved workflows
                </p>
                {workflows.map((w) => (
                  <button
                    key={w.id}
                    onClick={() => loadWorkflow(w.id)}
                    className="w-full text-left p-1.5 rounded hover:bg-secondary/60 border border-transparent hover:border-border/50 transition-colors"
                  >
                    <p className="text-xs font-medium truncate">{w.name}</p>
                    <p className="text-[9px] text-muted-foreground">
                      {new Date(w.updated_at).toLocaleString(undefined, { month: "short", day: "numeric", hour: "2-digit", minute: "2-digit" })}
                    </p>
                  </button>
                ))}
              </div>
            )}

            {runs.length > 0 && (
              <div className="space-y-1 mt-3">
                <p className="text-[9px] uppercase tracking-wider text-muted-foreground/70 px-1">
                  Past runs
                </p>
                {runs.map((r) => (
                  <button
                    key={r.id}
                    onClick={() => loadRun(r.id)}
                    className={cn(
                      "w-full text-left p-1.5 rounded hover:bg-secondary/60 border border-transparent hover:border-border/50 transition-colors",
                    )}
                    title="Replay this run on the canvas"
                  >
                    <div className="flex items-center justify-between text-xs">
                      <span className={cn(r.status === "complete" ? "text-verified" : "text-muted-foreground")}>
                        {r.status}
                      </span>
                      <span className="font-mono text-[10px]">${Number(r.total_cost).toFixed(4)}</span>
                    </div>
                    <p className="text-[9px] text-muted-foreground">
                      {new Date(r.created_at).toLocaleString(undefined, { month: "short", day: "numeric", hour: "2-digit", minute: "2-digit" })}
                    </p>
                  </button>
                ))}
              </div>
            )}
          </ScrollArea>
        </TabsContent>
      </Tabs>
    </aside>
  );
}
