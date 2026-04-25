// QuickSilver Semantic Gateway — chat-style entry point.
// Collapsed: looks/behaves like the old IntentSearch (free-text filtering of shelves).
// Expanded (after Enter): runs the state-graph; renders message thread + inline form.

import { useEffect, useRef, useState } from "react";
import { Search, Mic, X, Sparkles, Loader2, Receipt, Star, Zap, Tag } from "lucide-react";
import { Input } from "@/components/ui/input";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { cn } from "@/lib/utils";
import { useAuth } from "@/contexts/AuthContext";
import { useWallet } from "@/hooks/useWallet";
import { toast } from "@/hooks/use-toast";
import { GatewayRuntime, type GatewayEvent } from "@/lib/gateway/graph";
import type { AgentManifest, GatewayMessage, GatewayPhase, Highlight } from "@/lib/gateway/types";
import { ReceiptDrawer } from "@/components/canvas/ReceiptDrawer";
import {
  SchemaForm,
  buildZodSchema,
  coerceValues,
  parseAnswerForField,
  type FieldDef,
  type ParsedSchema,
} from "./SchemaForm";
import type { ReceiptLine } from "@/lib/orchestrator";
import { AGENT_PUBLIC_COLS, type Agent } from "@/types/agent";
import { supabase } from "@/integrations/supabase/client";

interface Props {
  /** Free-text value for the collapsed (filter) mode — controlled by CommandCenter. */
  value: string;
  onChange: (v: string) => void;
  /** When the user picks one of the top-N candidates, hand the full agent up to
   *  the parent so it can open its existing AgentDetailModal (Hire / Add to workflow). */
  onPickAgent?: (agent: Agent) => void;
}

const PHASE_LABEL: Record<GatewayPhase, string> = {
  idle: "Ready",
  intent: "Understanding intent",
  discover: "Discovering agents",
  choose: "Pick a service",
  select: "Locking in choice",
  validate: "Checking inputs",
  gather: "Gathering details",
  confirm: "Confirming budget",
  invoke: "Invoking agent",
  synthesize: "Summarizing result",
  done: "Done",
  error: "Error",
};

function genId() {
  return Math.random().toString(36).slice(2);
}

function HighlightChip({ h }: { h: Highlight }) {
  const tone =
    h.severity === "bad" ? "bg-destructive/15 text-destructive border-destructive/40" :
    h.severity === "warn" ? "bg-yellow-500/15 text-yellow-600 dark:text-yellow-400 border-yellow-500/40" :
    h.severity === "good" ? "bg-verified/15 text-verified border-verified/40" :
    "bg-secondary/40 text-foreground border-border/60";
  return (
    <Badge variant="outline" className={cn("h-6 font-mono text-[10px]", tone)}>
      <span className="opacity-70 mr-1">{h.label}:</span>{h.value}
    </Badge>
  );
}

export function SemanticGateway({ value, onChange, onPickAgent }: Props) {
  const { user } = useAuth();
  const { snapshot } = useWallet();
  const [focused, setFocused] = useState(false);
  const [expanded, setExpanded] = useState(false);
  const [phase, setPhase] = useState<GatewayPhase>("idle");
  const [messages, setMessages] = useState<GatewayMessage[]>([]);
  const [busy, setBusy] = useState(false);
  const [receiptLine, setReceiptLine] = useState<ReceiptLine | null>(null);
  const runtimeRef = useRef<GatewayRuntime | null>(null);
  const pendingFieldRef = useRef<FieldDef | null>(null);
  const scrollerRef = useRef<HTMLDivElement | null>(null);

  // Inline-form local state (one form active at a time).
  const [formCtx, setFormCtx] = useState<null | {
    parsed: ParsedSchema;
    agent: Agent;
    missingKeys: string[];
    values: Record<string, unknown>;
    errors: Record<string, string>;
  }>(null);

  useEffect(() => {
    if (scrollerRef.current) {
      scrollerRef.current.scrollTop = scrollerRef.current.scrollHeight;
    }
  }, [messages, formCtx]);

  const handleEvent = (ev: GatewayEvent) => {
    if (ev.type === "phase") setPhase(ev.phase);
    else if (ev.type === "assistant") {
      setMessages((m) => [...m, { id: genId(), role: "assistant", text: ev.text, highlights: ev.highlights, agentName: ev.agentName }]);
    } else if (ev.type === "system") {
      setMessages((m) => [...m, { id: genId(), role: "system", text: ev.text }]);
    } else if (ev.type === "ask") {
      pendingFieldRef.current = ev.missingField;
      setMessages((m) => [...m, { id: genId(), role: "ask", text: ev.question, missingField: ev.missingField }]);
      setBusy(false);
    } else if (ev.type === "form") {
      const init: Record<string, unknown> = { ...ev.prefill };
      for (const f of ev.parsed.fields) {
        if (init[f.key] === undefined) init[f.key] = f.kind === "boolean" ? false : "";
      }
      setFormCtx({ parsed: ev.parsed, agent: ev.agent, missingKeys: ev.missingKeys, values: init, errors: {} });
      setMessages((m) => [...m, { id: genId(), role: "form", parsed: ev.parsed, agent: ev.agent, missingKeys: ev.missingKeys, prefill: ev.prefill }]);
      setBusy(false);
    } else if (ev.type === "choose") {
      setMessages((m) => [...m, { id: genId(), role: "choose", candidates: ev.candidates }]);
      setBusy(false);
    } else if (ev.type === "receipt") {
      setMessages((m) => [...m, { id: genId(), role: "receipt", line: ev.line }]);
    } else if (ev.type === "error") {
      setMessages((m) => [...m, { id: genId(), role: "system", text: `⚠️ ${ev.message}` }]);
      setBusy(false);
    } else if (ev.type === "done") {
      setBusy(false);
    }
  };

  const pickCandidate = async (candidate: AgentManifest) => {
    // Echo the pick into the thread, then stop the gateway runtime and hand
    // the user off to the full Agent Detail card (Hire / Add to workflow).
    setMessages((m) => [
      ...m,
      { id: genId(), role: "user", text: `→ ${candidate.name}` },
      { id: genId(), role: "system", text: "Opening agent details — review and hire from the card." },
    ]);
    setBusy(true);
    try {
      const { data, error } = await supabase
        .from("agents")
        .select(AGENT_PUBLIC_COLS)
        .eq("id", candidate.id)
        .maybeSingle();
      if (error) throw error;
      if (!data) throw new Error("Agent no longer available.");
      // Stop the in-flight runtime — no more chat-form prompts after a pick.
      runtimeRef.current?.cancel();
      runtimeRef.current = null;
      pendingFieldRef.current = null;
      setPhase("done");
      setBusy(false);
      onPickAgent?.(data as Agent);
    } catch (e) {
      setBusy(false);
      handleEvent({ type: "error", message: (e as Error).message ?? "Could not load agent." });
    }
  };

  const startConversation = async () => {
    const text = value.trim();
    if (!text) return;
    if (!user) {
      toast({ title: "Sign in required", description: "Sign in to use the QuickSilver gateway.", variant: "destructive" });
      return;
    }
    setExpanded(true);
    setBusy(true);
    setMessages([{ id: genId(), role: "user", text }]);
    setFormCtx(null);
    pendingFieldRef.current = null;
    runtimeRef.current = new GatewayRuntime(text, {
      userId: user.id,
      maxPerTask: snapshot?.maxPerTask,
      balance: snapshot?.balanceUsdc,
      emit: handleEvent,
    });
    try {
      await runtimeRef.current.start();
    } catch (e) {
      handleEvent({ type: "error", message: (e as Error).message ?? "Gateway crashed." });
    }
  };

  const sendChatReply = async (raw: string) => {
    const field = pendingFieldRef.current;
    const runtime = runtimeRef.current;
    if (!field || !runtime) return;
    setMessages((m) => [...m, { id: genId(), role: "user", text: raw }]);
    pendingFieldRef.current = null;
    setBusy(true);
    const parsed = parseAnswerForField(field, raw);
    onChange("");
    try {
      await runtime.answerField(field, parsed);
    } catch (e) {
      handleEvent({ type: "error", message: (e as Error).message });
    }
  };

  const submitInlineForm = async () => {
    if (!formCtx || !runtimeRef.current) return;
    const coerced = coerceValues(formCtx.parsed.fields, formCtx.values);
    const z = buildZodSchema(formCtx.parsed.fields);
    const r = z.safeParse(coerced);
    if (!r.success) {
      const errs: Record<string, string> = {};
      for (const issue of r.error.issues) {
        const k = issue.path[0];
        if (typeof k === "string" && !errs[k]) errs[k] = issue.message;
      }
      setFormCtx({ ...formCtx, errors: errs });
      return;
    }
    const data = r.data as Record<string, unknown>;
    setMessages((m) => [...m, { id: genId(), role: "user", text: "✓ Details submitted" }]);
    setFormCtx(null);
    setBusy(true);
    try {
      await runtimeRef.current.submitForm(data);
    } catch (e) {
      handleEvent({ type: "error", message: (e as Error).message });
    }
  };

  const reset = () => {
    runtimeRef.current?.cancel();
    runtimeRef.current = null;
    pendingFieldRef.current = null;
    setMessages([]);
    setFormCtx(null);
    setExpanded(false);
    setPhase("idle");
    setBusy(false);
    onChange("");
  };

  const placeholder = pendingFieldRef.current
    ? `Reply to: ${pendingFieldRef.current.label}…`
    : 'Describe what you need — "Audit this contract: 0xabc…"';

  const onKey = (e: React.KeyboardEvent<HTMLInputElement>) => {
    if (e.key !== "Enter" || busy) return;
    e.preventDefault();
    if (pendingFieldRef.current) void sendChatReply(value);
    else void startConversation();
  };

  return (
    <>
      <div
        className={cn(
          "relative glass mercury-border rounded-2xl transition-all duration-300",
          focused && "shadow-mercury",
        )}
      >
        <Search className="absolute left-5 top-1/2 -translate-y-1/2 h-5 w-5 text-muted-foreground" />
        <Input
          value={value}
          onChange={(e) => onChange(e.target.value)}
          onFocus={() => setFocused(true)}
          onBlur={() => setFocused(false)}
          onKeyDown={onKey}
          placeholder={placeholder}
          disabled={busy}
          className="h-14 pl-14 pr-32 bg-transparent border-0 text-base placeholder:text-muted-foreground/70 focus-visible:ring-0 focus-visible:ring-offset-0"
        />
        <div className="absolute right-3 top-1/2 -translate-y-1/2 flex items-center gap-1">
          {expanded && (
            <Button variant="ghost" size="sm" className="h-8 text-[11px]" onClick={reset}>
              Reset
            </Button>
          )}
          {value && !expanded && (
            <Button variant="ghost" size="icon" className="h-8 w-8" onClick={() => onChange("")}>
              <X className="h-4 w-4" />
            </Button>
          )}
          <Button
            variant="ghost"
            size="icon"
            className="h-9 w-9 rounded-xl"
            onClick={() => (pendingFieldRef.current ? sendChatReply(value) : startConversation())}
            disabled={busy || !value.trim()}
            title="Run gateway"
          >
            {busy ? <Loader2 className="h-4 w-4 animate-spin" /> : <Sparkles className="h-4 w-4 text-primary" />}
          </Button>
          <Button variant="ghost" size="icon" className="h-9 w-9 rounded-xl" title="Voice (coming soon)" disabled>
            <Mic className="h-4 w-4" />
          </Button>
        </div>
      </div>

      {expanded && (
        <div className="mt-3 glass mercury-border rounded-2xl overflow-hidden animate-fade-in">
          <div className="flex items-center justify-between px-4 py-2 border-b border-border/40 bg-secondary/30">
            <div className="flex items-center gap-2 text-[11px] uppercase tracking-wider text-muted-foreground">
              <Sparkles className="h-3 w-3 text-primary" />
              QuickSilver Gateway
            </div>
            <Badge variant="outline" className="h-5 text-[10px] font-mono">
              {busy && <Loader2 className="h-2.5 w-2.5 animate-spin mr-1" />}
              {PHASE_LABEL[phase]}
            </Badge>
          </div>

          <div ref={scrollerRef} className="max-h-[460px] overflow-y-auto px-4 py-4 space-y-3">
            {messages.map((m) => {
              if (m.role === "user") {
                return (
                  <div key={m.id} className="flex justify-end">
                    <div className="max-w-[85%] rounded-2xl rounded-tr-sm bg-primary/10 border border-primary/30 px-3 py-2 text-sm">
                      {m.text}
                    </div>
                  </div>
                );
              }
              if (m.role === "system") {
                return (
                  <div key={m.id} className="text-[11px] text-muted-foreground italic px-1">{m.text}</div>
                );
              }
              if (m.role === "ask") {
                return (
                  <div key={m.id} className="max-w-[85%] rounded-2xl rounded-tl-sm bg-secondary/40 border border-border/40 px-3 py-2 text-sm">
                    {m.text}
                  </div>
                );
              }
              if (m.role === "form") {
                if (!formCtx || formCtx.agent.id !== m.agent.id) return null;
                return (
                  <div key={m.id} className="rounded-2xl rounded-tl-sm bg-secondary/40 border border-border/40 px-3 py-3 space-y-3">
                    <p className="text-[11px] text-muted-foreground">
                      I need a few details for <span className="font-medium text-foreground">{m.agent.name}</span>:
                    </p>
                    <SchemaForm
                      parsed={formCtx.parsed}
                      values={formCtx.values}
                      errors={formCtx.errors}
                      onChange={(k, v) => setFormCtx({ ...formCtx, values: { ...formCtx.values, [k]: v }, errors: { ...formCtx.errors, [k]: "" } })}
                      visibleKeys={formCtx.missingKeys}
                      dense
                    />
                    <Button size="sm" className="bg-gradient-mercury text-primary-foreground" onClick={submitInlineForm}>
                      Continue
                    </Button>
                  </div>
                );
              }
              if (m.role === "receipt") {
                return (
                  <div key={m.id} className="flex justify-start">
                    <Button variant="outline" size="sm" className="h-7 text-[11px]" onClick={() => setReceiptLine(m.line)}>
                      <Receipt className="h-3 w-3 mr-1.5" /> View receipt
                    </Button>
                  </div>
                );
              }
              if (m.role === "choose") {
                return (
                  <div key={m.id} className="space-y-2">
                    <p className="text-[11px] text-muted-foreground px-1">
                      Top {m.candidates.length} matches — pick one to continue:
                    </p>
                    <div className="grid gap-2">
                      {m.candidates.map((c, idx) => (
                        <button
                          key={c.id}
                          onClick={() => pickCandidate(c)}
                          disabled={busy}
                          className={cn(
                            "w-full text-left rounded-xl border border-border/50 bg-secondary/30",
                            "hover:bg-secondary/60 hover:border-primary/50 transition-colors",
                            "px-3 py-2.5 group disabled:opacity-50 disabled:cursor-not-allowed",
                          )}
                        >
                          <div className="flex items-start justify-between gap-3">
                            <div className="min-w-0 flex-1">
                              <div className="flex items-center gap-2">
                                <Badge variant="outline" className="h-4 px-1.5 text-[9px] font-mono">
                                  #{idx + 1}
                                </Badge>
                                <span className="font-medium text-sm truncate">{c.name}</span>
                              </div>
                              <p className="text-[11px] text-muted-foreground line-clamp-2 mt-0.5">
                                {c.description}
                              </p>
                            </div>
                            <div className="flex flex-col items-end gap-1 shrink-0">
                              <Badge variant="outline" className="h-5 text-[10px] font-mono">
                                <Tag className="h-2.5 w-2.5 mr-0.5" />${c.price_usdc.toFixed(4)}
                              </Badge>
                              <div className="flex items-center gap-1.5 text-[10px] text-muted-foreground font-mono">
                                <span className="flex items-center gap-0.5">
                                  <Star className="h-2.5 w-2.5" />{Number(c.rating).toFixed(1)}
                                </span>
                                <span className="flex items-center gap-0.5">
                                  <Zap className="h-2.5 w-2.5" />{c.latency_ms}ms
                                </span>
                              </div>
                            </div>
                          </div>
                        </button>
                      ))}
                    </div>
                  </div>
                );
              }
              // assistant
              return (
                <div key={m.id} className="space-y-2 max-w-[90%]">
                  <div className="rounded-2xl rounded-tl-sm bg-secondary/30 border border-border/40 px-3 py-2 text-sm whitespace-pre-wrap">
                    {m.text}
                  </div>
                  {m.highlights && m.highlights.length > 0 && (
                    <div className="flex flex-wrap gap-1.5">
                      {m.highlights.map((h, i) => <HighlightChip key={i} h={h} />)}
                    </div>
                  )}
                  {m.agentName && (
                    <div className="text-[10px] text-muted-foreground">via {m.agentName}</div>
                  )}
                </div>
              );
            })}
          </div>
        </div>
      )}

      <ReceiptDrawer line={receiptLine} onClose={() => setReceiptLine(null)} />
    </>
  );
}
