import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import ReactFlow, {
  Background, Controls, MiniMap, ReactFlowProvider, addEdge, applyEdgeChanges, applyNodeChanges,
  type Connection, type Edge, type EdgeChange, type Node, type NodeChange, type ReactFlowInstance,
} from "reactflow";
import "reactflow/dist/style.css";
import { BlockPalette } from "@/components/canvas/BlockPalette";
import { SkillBlockNode } from "@/components/canvas/SkillBlockNode";
import { BlockSidebar } from "@/components/canvas/BlockSidebar";
import { SafetyDesk } from "@/components/canvas/SafetyDesk";
import { LivePulse } from "@/components/canvas/LivePulse";
import { SafetyGateModal } from "@/components/safety/SafetyGateModal";
import { ReceiptDrawer } from "@/components/canvas/ReceiptDrawer";
import { BLOCK_TYPES, blockByKey } from "@/components/canvas/blockTypes";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Save, Play, Loader2, Trash2, Download } from "lucide-react";
import { orchestrator, type CanvasGraph, type ReceiptLine, type SkillBlockData } from "@/lib/orchestrator";
import { wouldCreateCycle } from "@/lib/canvas/dag";
import type { Json } from "@/integrations/supabase/types";
import { useAuth } from "@/contexts/AuthContext";
import { useWallet } from "@/hooks/useWallet";
import { useTodaySpend } from "@/hooks/useTodaySpend";
import { supabase } from "@/integrations/supabase/client";
import { toast } from "sonner";
import { useLocation, useNavigate } from "react-router-dom";
import type { AgentCategory } from "@/types/agent";

const nodeTypes = { skill: SkillBlockNode };

const defaultConfig = {
  targetPrice: 0.01, minQuality: 4, minSuccess: 95, maxLatency: 2000, prompt: "",
};

function makeNode(skillKey: string, position: { x: number; y: number }, overrides?: Partial<SkillBlockData>): Node<SkillBlockData> {
  const meta = blockByKey(skillKey)!;
  return {
    id: `n_${Math.random().toString(36).slice(2, 9)}`,
    type: "skill",
    position,
    data: {
      label: meta.label,
      skillKey: meta.key,
      kind: meta.kind,
      category: meta.category,
      searchTerm: meta.searchTerm,
      config: { ...defaultConfig },
      status: "idle",
      ...overrides,
    },
  };
}

function pickBlockKeyForCategory(category: AgentCategory): string {
  const match = BLOCK_TYPES.find((b) => b.category === category);
  return match?.key ?? "llm";
}

const STARTER: { nodes: Node<SkillBlockData>[]; edges: Edge[] } = {
  nodes: [makeNode("scrape", { x: 100, y: 140 }), makeNode("llm", { x: 380, y: 140 })],
  edges: [],
};
STARTER.edges = [{ id: "e1", source: STARTER.nodes[0].id, target: STARTER.nodes[1].id, animated: false }];

function CanvasInner() {
  const { user } = useAuth();
  const { snapshot: wallet, refresh: refreshWallet } = useWallet();
  const { spent: todaySpend } = useTodaySpend();
  const wrapperRef = useRef<HTMLDivElement>(null);
  const [rfi, setRfi] = useState<ReactFlowInstance | null>(null);
  const location = useLocation();
  const navigate = useNavigate();

  const [workflowId, setWorkflowId] = useState<string | null>(null);
  const [name, setName] = useState("Untitled workflow");
  const [nodes, setNodes] = useState<Node<SkillBlockData>[]>(STARTER.nodes);
  const [edges, setEdges] = useState<Edge[]>(STARTER.edges);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [initialLoadComplete, setInitialLoadComplete] = useState(false);

  const [running, setRunning] = useState(false);
  const [lines, setLines] = useState<ReceiptLine[]>([]);
  const [total, setTotal] = useState(0);
  const [gateOpen, setGateOpen] = useState(false);
  const [replayMode, setReplayMode] = useState(false);
  const [openReceipt, setOpenReceipt] = useState<ReceiptLine | null>(null);

  // Load the most recent workflow first so pending marketplace pins don't get overwritten.
  useEffect(() => {
    if (!user) {
      setInitialLoadComplete(true);
      return;
    }

    let cancelled = false;

    (async () => {
      try {
        const { data } = await supabase
          .from("workflows")
          .select("*")
          .eq("owner_id", user.id)
          .order("updated_at", { ascending: false })
          .limit(1)
          .maybeSingle();

        if (cancelled) return;

        if (data && data.graph) {
          const g = data.graph as unknown as CanvasGraph;
          if (g.nodes?.length) {
            setWorkflowId(data.id);
            setName(data.name);
            setNodes(g.nodes as Node<SkillBlockData>[]);
            setEdges(g.edges as Edge[]);
          }
        }
      } finally {
        if (!cancelled) setInitialLoadComplete(true);
      }
    })();

    return () => {
      cancelled = true;
    };
  }, [user?.id]);

  // Handle "Add to workflow" navigation from agent detail page
  useEffect(() => {
    type PinPayload = {
      id: string; name: string; category: AgentCategory; skill: string;
      price?: number; rating?: number; success_rate?: number; latency_ms?: number;
    };
    const pin = (location.state as { pinAgent?: PinPayload } | null)?.pinAgent;
    if (!initialLoadComplete || !pin || !rfi || !wrapperRef.current) return;
    const bounds = wrapperRef.current.getBoundingClientRect();
    // Place new node well above the MiniMap (bottom-right) and Controls (bottom-left)
    const position = rfi.screenToFlowPosition({
      x: bounds.left + bounds.width / 2,
      y: bounds.top + bounds.height * 0.35,
    });
    position.x += (Math.random() - 0.5) * 80;
    position.y += (Math.random() - 0.5) * 60;
    const blockKey = pickBlockKeyForCategory(pin.category);
    const overrides: Partial<SkillBlockData> = { pinnedAgentId: pin.id, label: pin.name };
    if (pin.price !== undefined && pin.rating !== undefined) {
      overrides.hiredAgent = {
        name: pin.name,
        price: pin.price,
        rating: pin.rating,
        success_rate: pin.success_rate ?? 99,
        latency_ms: pin.latency_ms ?? 400,
      };
    }
    const newNode = makeNode(blockKey, position, overrides);
    setNodes((n) => [...n, newNode]);
    setSelectedId(newNode.id);
    // Pan camera to the new node after the layout settles so it's visible
    requestAnimationFrame(() => {
      rfi.setCenter(position.x, position.y, { zoom: Math.max(rfi.getZoom(), 1), duration: 500 });
    });
    toast.success(`Pinned ${pin.name}`, { description: "Added as a new block on the canvas." });
    // Clear the state so a refresh doesn't re-add
    navigate(location.pathname, { replace: true, state: null });
  }, [initialLoadComplete, location.state, rfi, navigate, location.pathname]);

  const onNodesChange = useCallback((c: NodeChange[]) => setNodes((n) => applyNodeChanges(c, n)), []);
  const onEdgesChange = useCallback((c: EdgeChange[]) => setEdges((e) => applyEdgeChanges(c, e)), []);
  const onConnect = useCallback((c: Connection) => {
    if (!c.source || !c.target) return;
    if (wouldCreateCycle(edges as { source: string; target: string }[], { source: c.source, target: c.target })) {
      toast.error("Cycle blocked", { description: "QuickSilver workflows must be acyclic — that wire would loop." });
      return;
    }
    setEdges((e) => addEdge({ ...c, animated: false }, e));
  }, [edges]);

  const onDragOver = useCallback((e: React.DragEvent) => {
    e.preventDefault(); e.dataTransfer.dropEffect = "move";
  }, []);

  const onDrop = useCallback((e: React.DragEvent) => {
    e.preventDefault();
    const key = e.dataTransfer.getData("application/qs-block");
    if (!key || !rfi) return;
    const position = rfi.screenToFlowPosition({ x: e.clientX, y: e.clientY });
    const newNode = makeNode(key, position);
    setNodes((n) => [...n, newNode]);
    setSelectedId(newNode.id);
  }, [rfi]);

  const addBlockAtCenter = useCallback((key: string) => {
    if (!rfi || !wrapperRef.current) return;
    const bounds = wrapperRef.current.getBoundingClientRect();
    // Place into the upper-middle of the visible canvas, away from MiniMap/Controls
    const position = rfi.screenToFlowPosition({
      x: bounds.left + bounds.width / 2,
      y: bounds.top + bounds.height * 0.35,
    });
    // small jitter so stacked clicks don't perfectly overlap
    position.x += (Math.random() - 0.5) * 60;
    position.y += (Math.random() - 0.5) * 40;
    const newNode = makeNode(key, position);
    setNodes((n) => [...n, newNode]);
    setSelectedId(newNode.id);
    // Pan camera to the new node so it's visible even if user has zoomed/panned away
    requestAnimationFrame(() => {
      rfi.setCenter(position.x, position.y, { zoom: Math.max(rfi.getZoom(), 1), duration: 500 });
    });
  }, [rfi]);

  const deleteNode = useCallback((id: string) => {
    setNodes((n) => n.filter((nd) => nd.id !== id));
    setEdges((e) => e.filter((ed) => ed.source !== id && ed.target !== id));
    setSelectedId((cur) => (cur === id ? null : cur));
  }, []);

  const exportWorkflow = useCallback(() => {
    const payload = {
      version: "1.0",
      exportedAt: new Date().toISOString(),
      workflow: {
        id: workflowId,
        name,
        nodes: nodes.map((n) => ({ id: n.id, type: n.type, position: n.position, data: n.data })),
        edges: edges.map((e) => ({ id: e.id, source: e.source, target: e.target, animated: e.animated })),
      },
      api: {
        endpoint: "https://api.quicksilver.dev/v1/workflows/run",
        method: "POST",
        note: "Hook this payload into the QuickSilver API to run the workflow programmatically.",
      },
    };
    const blob = new Blob([JSON.stringify(payload, null, 2)], { type: "application/json" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    const safeName = (name || "workflow").replace(/[^a-z0-9-_]+/gi, "_").toLowerCase();
    a.href = url;
    a.download = `${safeName}.quicksilver.json`;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
    toast.success("Workflow exported", { description: "Downloaded as JSON for the QuickSilver API." });
  }, [name, nodes, edges, workflowId]);

  const clearAll = useCallback(() => {
    setNodes([]);
    setEdges([]);
    setSelectedId(null);
    setWorkflowId(null);
    setName("Untitled workflow");
    toast.info("Canvas cleared", { description: "Start fresh with a new workflow." });
  }, []);

  const updateNode = (id: string, patch: Partial<SkillBlockData>) =>
    setNodes((n) => n.map((nd) => (nd.id === id ? { ...nd, data: { ...nd.data, ...patch } } : nd)));

  const setStatus = (id: string, status: SkillBlockData["status"]) => updateNode(id, { status });

  const animateEdgeInto = (nodeId: string, on: boolean) =>
    setEdges((e) => e.map((ed) => (ed.target === nodeId ? { ...ed, animated: on } : ed)));

  // Delete key removes selected node
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if ((e.key === "Delete" || e.key === "Backspace") && selectedId) {
        const tag = (e.target as HTMLElement)?.tagName;
        if (tag === "INPUT" || tag === "TEXTAREA") return;
        e.preventDefault();
        deleteNode(selectedId);
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [selectedId, deleteNode]);

  // Debounced auto-save
  const saveTimer = useRef<number | null>(null);
  useEffect(() => {
    if (!user || !initialLoadComplete) return;
    if (saveTimer.current) window.clearTimeout(saveTimer.current);
    saveTimer.current = window.setTimeout(() => { void persist(false); }, 1200);
    return () => { if (saveTimer.current) window.clearTimeout(saveTimer.current); };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [nodes, edges, name, initialLoadComplete]);

  const persist = async (showToast: boolean) => {
    if (!user) return;
    const graph: CanvasGraph = {
      nodes: nodes.map((n) => ({ id: n.id, type: n.type, position: n.position, data: n.data })),
      edges: edges.map((e) => ({ id: e.id, source: e.source, target: e.target, animated: e.animated })),
    };
    const graphJson = graph as unknown as Json;
    if (workflowId) {
      const { error } = await supabase.from("workflows")
        .update({ name, graph: graphJson, updated_at: new Date().toISOString() })
        .eq("id", workflowId);
      if (error) { if (showToast) toast.error("Save failed", { description: error.message }); return; }
    } else {
      const { data, error } = await supabase.from("workflows")
        .insert({ owner_id: user.id, name, graph: graphJson })
        .select().single();
      if (error) { if (showToast) toast.error("Save failed", { description: error.message }); return; }
      if (data) setWorkflowId(data.id);
    }
    if (showToast) toast.success("Workflow saved");
  };

  const requestRun = () => {
    if (!user || nodes.length === 0 || running) return;
    setGateOpen(true);
  };

  const executeRun = async () => {
    if (!user || nodes.length === 0) return;
    setGateOpen(false);
    setRunning(true);
    setLines([]);
    setTotal(0);
    nodes.forEach((n) => setStatus(n.id, "idle"));
    setEdges((e) => e.map((ed) => ({ ...ed, animated: false })));

    await persist(false);

    const graph: CanvasGraph = {
      nodes: nodes.map((n) => ({ id: n.id, type: n.type, position: n.position, data: n.data })),
      edges: edges.map((e) => ({ id: e.id, source: e.source, target: e.target })),
    };

    await orchestrator.simulateRun(graph, user.id, workflowId, {
      onNodeStart: (id) => { setStatus(id, "running"); animateEdgeInto(id, true); },
      onNodeDone: (id, line) => {
        setStatus(id, "done");
        animateEdgeInto(id, false);
        if (line.kind === "service" && line.agentName !== "—") {
          updateNode(id, {
            hiredAgent: {
              name: line.agentName, price: line.price,
              rating: 4.5, success_rate: 99, latency_ms: 400,
            },
          });
        }
        setLines((l) => [...l, line]);
        setTotal((t) => t + line.price);
        refreshWallet();
      },
      onAudit: (id, audit) => {
        setLines((l) => l.map((ln) => (ln.nodeId === id && !ln.audit ? { ...ln, audit } : ln)));
        if (audit.verdict !== "pass") {
          toast.warning("Audit flagged a step", { description: audit.notes });
        }
      },
      onSettlement: (id, update) => {
        setLines((l) => l.map((ln) => (ln.nodeId === id
          ? { ...ln, paymentStatus: update.paymentStatus, paymentTxHash: update.txHash ?? ln.paymentTxHash, paymentFailureKind: update.failureKind ?? ln.paymentFailureKind }
          : ln)));
      },
      onPaymentFailure: (_id, kind, reason, facilitatorReason) => {
        if (kind === "payment_failed") {
          toast.error("Payment failed", { description: "Wallet was not debited. " + reason });
        } else if (kind === "facilitator_verification_failed") {
          toast.warning("Facilitator could not verify", { description: facilitatorReason ?? reason });
        } else if (kind === "settlement_failed") {
          toast.warning("Settlement failed", { description: reason });
        } else {
          toast.error("Endpoint failed", { description: reason + " · Refunded automatically." });
        }
      },
      onBlocked: (id, reason) => {
        setStatus(id, "blocked");
        animateEdgeInto(id, false);
        const node = nodes.find((n) => n.id === id);
        setLines((l) => [...l, {
          nodeId: id, skill: node?.data.label ?? "",
          agentName: "—", price: 0, rationale: reason, status: "blocked",
          kind: node?.data.kind ?? "service",
        }]);
      },
      onComplete: (cost) => {
        toast.success("Simulation complete", { description: `Total cost $${cost.toFixed(4)}` });
      },
    });
    setRunning(false);
  };

  // Estimate the cost & agent tally for the Safety Gate stage 1 summary.
  const runEstimate = useMemo(() => {
    const agentList: { name: string; price: number }[] = [];
    let total = 0;
    for (const n of nodes) {
      if (n.data.kind !== "service") continue;
      const hired = n.data.hiredAgent;
      // Use hired agent if present, otherwise fall back to the configured target price.
      const price = hired?.price ?? n.data.config.targetPrice ?? 0.01;
      const name = hired?.name ?? `Auto-pick · ${n.data.label}`;
      agentList.push({ name, price });
      total += price;
    }
    return { agents: agentList, total };
  }, [nodes]);

  const loadFromVault = useCallback((g: CanvasGraph, wfName: string, wfId: string | null) => {
    setNodes(g.nodes as Node<SkillBlockData>[]);
    setEdges(g.edges as Edge[]);
    setName(wfName);
    setWorkflowId(wfId);
    setReplayMode(false);
    setLines([]);
    setTotal(0);
    toast.success(wfId ? "Workflow loaded" : "Template materialized", {
      description: wfName,
    });
  }, []);

  const replayRunFromVault = useCallback((g: CanvasGraph, replayLines: ReceiptLine[], replayTotal: number) => {
    setNodes(g.nodes.map((n) => ({ ...n, data: { ...n.data, status: "done" } })) as Node<SkillBlockData>[]);
    setEdges((g.edges as Edge[]).map((e) => ({ ...e, animated: false })));
    setLines(replayLines);
    setTotal(replayTotal);
    setName(`Replay · ${new Date().toLocaleTimeString()}`);
    setWorkflowId(null);
    setReplayMode(true);
    toast.info("Replay loaded", {
      description: "Read-only snapshot of a past run. Click Clear all to start fresh.",
    });
  }, []);

  const selectedNode = useMemo(
    () => nodes.find((n) => n.id === selectedId) ?? null,
    [nodes, selectedId],
  );

  // V2 §5 — Resolve upstream fields for the currently-selected node so the
  // sidebar can offer schema-driven autocomplete (Splitter / Iterator / Formatter).
  const [upstreamFields, setUpstreamFields] = useState<string[]>([]);
  useEffect(() => {
    if (!selectedNode) { setUpstreamFields([]); return; }
    let cancelled = false;
    (async () => {
      const graph: CanvasGraph = {
        nodes: nodes.map((n) => ({ id: n.id, type: n.type, position: n.position, data: n.data })),
        edges: edges.map((e) => ({ id: e.id, source: e.source, target: e.target })),
      };
      const { buildRegistry, listFields } = await import("@/lib/orchestrator/schemaRegistry");
      const reg = await buildRegistry(graph);
      const incoming = edges.filter((e) => e.target === selectedNode.id).map((e) => e.source);
      const merged = new Set<string>();
      for (const src of incoming) {
        const r = reg.get(src);
        if (r) for (const f of listFields(r.schema)) merged.add(f);
      }
      if (!cancelled) setUpstreamFields(Array.from(merged));
    })();
    return () => { cancelled = true; };
  }, [selectedNode?.id, nodes, edges]);

  return (
    <div className="h-[calc(100vh-4rem)] flex flex-col">
      {/* Top toolbar */}
      <div className="border-b border-border/60 px-4 py-2.5 flex items-center gap-3 glass">
        <Input
          value={name}
          onChange={(e) => setName(e.target.value)}
          className="max-w-xs h-9 bg-transparent border-border/60"
        />
        <div className="flex-1" />
        <Button variant="ghost" size="sm" onClick={clearAll} disabled={running || nodes.length === 0}>
          <Trash2 className="h-3.5 w-3.5" /> Clear all
        </Button>
        <Button variant="outline" size="sm" onClick={exportWorkflow} disabled={nodes.length === 0}>
          <Download className="h-3.5 w-3.5" /> Export
        </Button>
        <Button variant="outline" size="sm" onClick={() => persist(true)}>
          <Save className="h-3.5 w-3.5" /> Save
        </Button>
        <Button
          size="sm"
          onClick={requestRun}
          disabled={running || nodes.length === 0}
          className="bg-gradient-mercury text-primary-foreground hover:opacity-90"
        >
          {running ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Play className="h-3.5 w-3.5" />}
          {running ? "Running…" : "Simulate Run"}
        </Button>
      </div>

      {replayMode && (
        <div className="px-4 py-1.5 bg-accent/10 border-b border-accent/30 text-[11px] text-accent flex items-center justify-center gap-2">
          <span className="font-medium">Replay mode</span>
          <span className="text-muted-foreground">— viewing a snapshot of a past run. Click Clear all to start fresh.</span>
        </div>
      )}

      {/* Body */}
      <div className="flex-1 grid grid-cols-[14rem_1fr_16rem] gap-3 p-3 min-h-0">
        <BlockPalette onAdd={addBlockAtCenter} />


        <div ref={wrapperRef} className="relative rounded-xl overflow-hidden mercury-border glass" onDrop={onDrop} onDragOver={onDragOver}>
          <ReactFlow
            nodes={nodes}
            edges={edges}
            nodeTypes={nodeTypes}
            onInit={setRfi}
            onNodesChange={onNodesChange}
            onEdgesChange={onEdgesChange}
            onConnect={onConnect}
            onNodeClick={(_, n) => setSelectedId(n.id)}
            onPaneClick={() => setSelectedId(null)}
            fitView
            proOptions={{ hideAttribution: true }}
            defaultEdgeOptions={{
              style: { stroke: "hsl(var(--mercury-300) / 0.5)", strokeWidth: 1.5 },
            }}
          >
            <Background gap={20} size={1} color="hsl(var(--border))" />
            <Controls className="!bg-secondary/80 !border-border/60 !shadow-lg [&>button]:!bg-secondary/80 [&>button]:!border-border/40 [&>button]:!text-foreground [&>button:hover]:!bg-secondary [&>button:hover]:!text-primary [&>button>svg]:!fill-foreground" />
            <MiniMap
              className="!bg-card/90 !border-border/60 !rounded-lg"
              style={{ width: 140, height: 90 }}
              pannable
              zoomable
              nodeColor={() => "hsl(var(--mercury-500))"}
              maskColor="hsl(var(--background) / 0.6)"
            />
          </ReactFlow>

          {nodes.length === 0 && (
            <div className="absolute inset-0 flex items-center justify-center pointer-events-none">
              <p className="text-sm text-muted-foreground">Drag a Skill Block from the palette to start</p>
            </div>
          )}
        </div>

        <div className="space-y-3">
          <SafetyDesk />
          <LivePulse lines={lines} total={total} running={running} />
        </div>
      </div>

      <BlockSidebar
        node={selectedNode ? { id: selectedNode.id, data: selectedNode.data } : null}
        onClose={() => setSelectedId(null)}
        onChange={updateNode}
        onDelete={deleteNode}
        upstreamFields={upstreamFields}
      />

      <SafetyGateModal
        open={gateOpen}
        onOpenChange={setGateOpen}
        mode="run"
        currentBalance={Number(wallet?.balanceUsdc ?? 0)}
        amount={runEstimate.total}
        agents={runEstimate.agents}
        perTaskCap={Number(wallet?.maxPerTask ?? 0) || undefined}
        dailyCap={Number(wallet?.maxDailySpend ?? 0) || undefined}
        todaySpend={todaySpend}
        onConfirm={executeRun}
        busy={running}
      />
    </div>
  );
}

export default function Canvas() {
  return (
    <ReactFlowProvider>
      <CanvasInner />
    </ReactFlowProvider>
  );
}
