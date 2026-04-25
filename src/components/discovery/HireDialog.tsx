import { useEffect, useMemo, useState } from "react";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Loader2, Zap, Sparkles, BadgeCheck, Activity } from "lucide-react";
import type { Agent } from "@/types/agent";
import { formatPrice } from "@/lib/format";
import { orchestrator, type ReceiptLine, type CanvasGraph } from "@/lib/orchestrator";
import { useAuth } from "@/contexts/AuthContext";
import { useCircleArcUsdc } from "@/hooks/useCircleArcUsdc";
import { toast } from "@/hooks/use-toast";
import { ReceiptDrawer } from "@/components/canvas/ReceiptDrawer";
import {
  SchemaForm,
  parseInputSchema,
  buildZodSchema,
  coerceValues,
  useSchemaFormState,
  type ParsedSchema,
} from "./SchemaForm";

interface Props {
  agent: Agent | null;
  onClose: () => void;
}

type RunPhase = "form" | "running" | "done";

export function HireDialog({ agent, onClose }: Props) {
  const { user } = useAuth();
  const { balance: arcBalance } = useCircleArcUsdc();
  const [phase, setPhase] = useState<RunPhase>("form");
  const [phaseLabel, setPhaseLabel] = useState<string>("");
  const [receipt, setReceipt] = useState<ReceiptLine | null>(null);

  const parsed = useMemo<ParsedSchema | null>(
    () => (agent ? parseInputSchema(agent.input_schema, agent.skill) : null),
    [agent],
  );

  const { values, errors, setErrors, setField } = useSchemaFormState(parsed, agent?.id ?? null);

  useEffect(() => {
    if (!agent) return;
    setPhase("form");
    setReceipt(null);
  }, [agent]);

  if (!agent || !parsed) return null;

  const open = !!agent && !receipt;
  const price = Number(agent.price_usdc);
  const balance = arcBalance ?? 0;
  const insufficient = balance < price;

  const handleRun = async () => {
    if (!user) {
      toast({ title: "Sign in required", description: "Please sign in to hire an agent.", variant: "destructive" });
      return;
    }
    const coerced = coerceValues(parsed.fields, values);
    const zSchema = buildZodSchema(parsed.fields);
    const result = zSchema.safeParse(coerced);
    if (!result.success) {
      const fieldErrors: Record<string, string> = {};
      for (const issue of result.error.issues) {
        const k = issue.path[0];
        if (typeof k === "string" && !fieldErrors[k]) fieldErrors[k] = issue.message;
      }
      setErrors(fieldErrors);
      return;
    }

    try {
      localStorage.setItem(`qs.hire.lastInput.${agent.id}`, JSON.stringify(result.data));
    } catch {
      /* storage may be full / disabled — non-fatal */
    }

    setPhase("running");
    setPhaseLabel("Discovering agent…");

    const nodeId = "hire-1";
    const graph: CanvasGraph = {
      nodes: [
        {
          id: nodeId,
          type: "skillBlock",
          position: { x: 0, y: 0 },
          data: {
            label: agent.skill,
            skillKey: "hire",
            kind: "service",
            category: agent.category,
            searchTerm: agent.skill,
            config: {},
            pinnedAgentId: agent.id,
            hiredAgent: {
              name: agent.name,
              price,
              rating: Number(agent.rating),
              success_rate: Number(agent.success_rate),
              latency_ms: agent.latency_ms,
            },
          },
        },
      ],
      edges: [],
    };

    try {
      const { lines } = await orchestrator.simulateRun(
        graph,
        user.id,
        null,
        {
          onPhase: (_n, p) => {
            const label =
              p === "discovery" ? "Discovering agent…" :
              p === "handshake" ? "Authorizing payment…" :
              p === "execution" ? "Running…" :
              "Settling on-chain…";
            setPhaseLabel(label);
          },
          onBlocked: (_n, reason) => {
            toast({ title: "Run blocked", description: reason, variant: "destructive" });
          },
        },
        { seedInputs: { [nodeId]: [{ json: result.data }] } },
      );
      const line = lines[0] ?? null;
      setReceipt(line);
      setPhase("done");
      // Circle Arc balance auto-refreshes via useCircleArcUsdc polling.
    } catch (e) {
      toast({
        title: "Hire failed",
        description: (e as Error).message ?? "Unknown error",
        variant: "destructive",
      });
      setPhase("form");
    }
  };

  return (
    <>
      <Dialog
        open={open}
        onOpenChange={(o) => {
          if (!o && phase !== "running") onClose();
        }}
      >
        <DialogContent className="glass mercury-border max-w-lg">
          <DialogHeader>
            <DialogTitle className="font-display flex items-center gap-2">
              <Zap className="h-4 w-4 text-primary" /> Hire {agent.name}
            </DialogTitle>
            <DialogDescription className="flex items-center gap-2 flex-wrap">
              <span className="truncate">{agent.skill}</span>
              {agent.verification === "verified" && (
                <Badge variant="outline" className="bg-verified/10 text-verified border-verified/40 h-5">
                  <BadgeCheck className="h-3 w-3 mr-1" /> Verified
                </Badge>
              )}
              <Badge variant="outline" className="h-5 font-mono">
                <Activity className="h-3 w-3 mr-1" />
                {agent.latency_ms < 1000 ? `${agent.latency_ms}ms` : `${(agent.latency_ms / 1000).toFixed(1)}s`}
              </Badge>
              <Badge variant="outline" className="h-5 font-mono ml-auto">
                {formatPrice(agent.price_usdc, agent.pricing_unit)}
              </Badge>
            </DialogDescription>
          </DialogHeader>

          <div className="space-y-4 py-2">
            {parsed.isFallback && (
              <p className="text-[11px] text-muted-foreground inline-flex items-center gap-1.5">
                <Sparkles className="h-3 w-3 text-accent" />
                This agent didn't publish a schema — describe the task in plain language.
              </p>
            )}

            <SchemaForm
              parsed={parsed}
              values={values}
              errors={errors}
              onChange={setField}
              disabled={phase === "running"}
            />

            {insufficient && phase === "form" && (
              <p className="text-[11px] text-destructive">
                Wallet balance ${balance.toFixed(4)} is below the price ${price.toFixed(4)}. Top up to continue.
              </p>
            )}

            {phase === "running" && (
              <div className="flex items-center gap-2 text-xs text-muted-foreground rounded-md border border-border/40 bg-secondary/30 px-3 py-2">
                <Loader2 className="h-3.5 w-3.5 animate-spin text-primary" />
                {phaseLabel}
              </div>
            )}
          </div>

          <DialogFooter>
            <Button variant="ghost" onClick={onClose} disabled={phase === "running"}>
              Cancel
            </Button>
            <Button
              onClick={handleRun}
              disabled={phase === "running" || insufficient || !user}
              className="bg-gradient-mercury text-primary-foreground hover:opacity-90"
            >
              {phase === "running" ? (
                <><Loader2 className="h-3.5 w-3.5 animate-spin" /> Running…</>
              ) : (
                <><Zap className="h-3.5 w-3.5" /> Run for {formatPrice(agent.price_usdc, agent.pricing_unit)}</>
              )}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <ReceiptDrawer
        line={receipt}
        onClose={() => {
          setReceipt(null);
          onClose();
        }}
      />
    </>
  );
}
