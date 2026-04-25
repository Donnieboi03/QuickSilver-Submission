import { useEffect, useState } from "react";
import { Sheet, SheetContent, SheetHeader, SheetTitle, SheetDescription } from "@/components/ui/sheet";
import { Label } from "@/components/ui/label";
import { Input } from "@/components/ui/input";
import { Slider } from "@/components/ui/slider";
import { Textarea } from "@/components/ui/textarea";
import { Button } from "@/components/ui/button";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Trash2, Plus, X, Info } from "lucide-react";
import type { SkillBlockData, BlockConfig } from "@/lib/orchestrator";
import type { SplitterOp } from "@/lib/orchestrator/structural";
import { blockByKey } from "./blockTypes";
import { AgentPicker } from "./AgentPicker";
import { AgentDetailModal } from "@/components/discovery/AgentDetailModal";
import { supabase } from "@/integrations/supabase/client";
import { AGENT_PUBLIC_COLS, type Agent } from "@/types/agent";

interface Props {
  node: { id: string; data: SkillBlockData } | null;
  onClose: () => void;
  onChange: (id: string, patch: Partial<SkillBlockData>) => void;
  onDelete?: (id: string) => void;
  /** V2 §5 — list of dotted field paths available from upstream nodes. */
  upstreamFields?: string[];
}

export function BlockSidebar({ node, onClose, onChange, onDelete, upstreamFields = [] }: Props) {
  if (!node) return <Sheet open={false} onOpenChange={() => onClose()}><SheetContent /></Sheet>;
  const data = node.data;
  const meta = blockByKey(data.skillKey);
  const cfg = data.config;

  const patchCfg = (p: Partial<BlockConfig>) => onChange(node.id, { config: { ...cfg, ...p } });

  return (
    <Sheet open={!!node} onOpenChange={(o) => !o && onClose()}>
      <SheetContent className="glass mercury-border w-full sm:max-w-md overflow-y-auto">
        <SheetHeader className="space-y-1">
          <SheetTitle className="font-display">{data.label}</SheetTitle>
          <SheetDescription>{meta?.description ?? "Block configuration"}</SheetDescription>
        </SheetHeader>

        <div className="mt-6 space-y-6">
          <div>
            <Label className="text-xs">Block label</Label>
            <Input
              value={data.label}
              onChange={(e) => onChange(node.id, { label: e.target.value })}
              className="mt-1.5"
            />
          </div>

          {data.kind === "structural" ? (
            <StructuralEditor data={data} cfg={cfg} patchCfg={patchCfg} upstreamFields={upstreamFields} />
          ) : (
            <ServiceEditor
              data={data}
              cfg={cfg}
              patchCfg={patchCfg}
              upstreamFields={upstreamFields}
              onChange={(patch) => onChange(node.id, patch)}
              fallbackLabel={meta?.label ?? data.label}
            />
          )}

          {onDelete && (
            <div className="pt-4 border-t border-border/40">
              <Button
                variant="outline"
                size="sm"
                onClick={() => { onDelete(node.id); onClose(); }}
                className="w-full text-destructive border-destructive/40 hover:bg-destructive/10 hover:text-destructive"
              >
                <Trash2 className="h-3.5 w-3.5" /> Delete block
              </Button>
            </div>
          )}
        </div>
      </SheetContent>
    </Sheet>
  );
}

// ── Service Block editor (existing controls + autocomplete in prompt) ────
function ServiceEditor({
  data, cfg, patchCfg, upstreamFields, onChange, fallbackLabel,
}: {
  data: SkillBlockData;
  cfg: BlockConfig;
  patchCfg: (p: Partial<BlockConfig>) => void;
  upstreamFields: string[];
  onChange: (patch: Partial<SkillBlockData>) => void;
  fallbackLabel: string;
}) {
  const [detailAgent, setDetailAgent] = useState<Agent | null>(null);
  const [loadingDetail, setLoadingDetail] = useState(false);

  const openDetails = async () => {
    if (!data.pinnedAgentId) return;
    setLoadingDetail(true);
    const { data: row } = await supabase
      .from("agents")
      .select(AGENT_PUBLIC_COLS)
      .eq("id", data.pinnedAgentId)
      .maybeSingle();
    setLoadingDetail(false);
    if (row) setDetailAgent(row as Agent);
  };

  return (
    <>
      <AgentPicker
        category={data.category}
        searchTerm={data.searchTerm}
        pinnedAgentId={data.pinnedAgentId ?? null}
        onPin={(agentId, agent) => {
          if (agentId && agent) {
            onChange({
              pinnedAgentId: agentId,
              label: agent.name,
              hiredAgent: {
                name: agent.name,
                price: Number(agent.price_usdc),
                rating: Number(agent.rating),
                success_rate: Number(agent.success_rate),
                latency_ms: agent.latency_ms,
              },
            });
          } else {
            onChange({ pinnedAgentId: null, label: fallbackLabel, hiredAgent: undefined });
          }
        }}
      />

      {data.pinnedAgentId && (
        <Button
          variant="outline"
          size="sm"
          onClick={openDetails}
          disabled={loadingDetail}
          className="w-full"
        >
          <Info className="h-3.5 w-3.5" /> {loadingDetail ? "Loading…" : "View service details & contract"}
        </Button>
      )}

      <div>
        <Label className="text-xs">
          Target price · <span className="font-mono text-muted-foreground">${(cfg.targetPrice ?? 0.01).toFixed(3)} / exec</span>
        </Label>
        <Slider min={0.001} max={0.5} step={0.001} value={[cfg.targetPrice ?? 0.01]}
          onValueChange={([v]) => patchCfg({ targetPrice: v })} className="mt-3" />
      </div>

      <div>
        <Label className="text-xs">
          Min quality · <span className="font-mono text-muted-foreground">⭐ {(cfg.minQuality ?? 4).toFixed(1)}</span>
        </Label>
        <Slider min={1} max={5} step={0.1} value={[cfg.minQuality ?? 4]}
          onValueChange={([v]) => patchCfg({ minQuality: v })} className="mt-3" />
      </div>

      <div>
        <Label className="text-xs">
          Min success rate · <span className="font-mono text-muted-foreground">{(cfg.minSuccess ?? 95).toFixed(0)}%</span>
        </Label>
        <Slider min={50} max={100} step={1} value={[cfg.minSuccess ?? 95]}
          onValueChange={([v]) => patchCfg({ minSuccess: v })} className="mt-3" />
      </div>

      <div>
        <Label className="text-xs">
          Max latency · <span className="font-mono text-muted-foreground">{(cfg.maxLatency ?? 2000)}ms</span>
        </Label>
        <Slider min={100} max={10000} step={100} value={[cfg.maxLatency ?? 2000]}
          onValueChange={([v]) => patchCfg({ maxLatency: v })} className="mt-3" />
      </div>

      <div>
        <Label className="text-xs">Instructions / prompt</Label>
        <Textarea
          value={cfg.prompt ?? ""}
          onChange={(e) => patchCfg({ prompt: e.target.value })}
          placeholder='Use {{ $node["Block name"].json.field }} to reference upstream data.'
          className="mt-1.5 min-h-[100px] font-mono text-xs"
        />
        {upstreamFields.length > 0 && (
          <FieldChips fields={upstreamFields} hint="Insert reference" />
        )}
      </div>

      <AgentDetailModal agent={detailAgent} onClose={() => setDetailAgent(null)} />
    </>
  );
}

// ── Structural Block editor (per-skill) ──────────────────────────────────
function StructuralEditor({
  data, cfg, patchCfg, upstreamFields,
}: {
  data: SkillBlockData;
  cfg: BlockConfig;
  patchCfg: (p: Partial<BlockConfig>) => void;
  upstreamFields: string[];
}) {
  if (data.skillKey === "splitter") return <SplitterEditor cfg={cfg} patchCfg={patchCfg} upstreamFields={upstreamFields} />;
  if (data.skillKey === "iterator") return <IteratorEditor cfg={cfg} patchCfg={patchCfg} upstreamFields={upstreamFields} />;
  if (data.skillKey === "formatter") return <FormatterEditor cfg={cfg} patchCfg={patchCfg} upstreamFields={upstreamFields} />;
  // Collector has no config — just informational copy.
  return (
    <div className="text-xs text-muted-foreground bg-muted/30 rounded-lg p-3">
      Wire two or more branches into this Collector. Items from each input are tagged with <code>_source</code> and merged into a single stream for downstream blocks.
    </div>
  );
}

const SPLITTER_OPS: { v: SplitterOp; l: string }[] = [
  { v: "eq", l: "equals" },
  { v: "neq", l: "not equals" },
  { v: "gt", l: "greater than" },
  { v: "lt", l: "less than" },
  { v: "truthy", l: "is truthy" },
  { v: "exists", l: "exists" },
];

function SplitterEditor({ cfg, patchCfg, upstreamFields }: {
  cfg: BlockConfig; patchCfg: (p: Partial<BlockConfig>) => void; upstreamFields: string[];
}) {
  const rule = cfg.splitterRule ?? { field: upstreamFields[0] ?? "", op: "truthy" as SplitterOp };
  const showVal = !["truthy", "exists"].includes(rule.op);
  return (
    <div className="space-y-3">
      <p className="text-[10px] uppercase tracking-wider text-muted-foreground">Routing rule</p>
      <div>
        <Label className="text-xs">Field</Label>
        {upstreamFields.length ? (
          <Select value={rule.field} onValueChange={(v) => patchCfg({ splitterRule: { ...rule, field: v } })}>
            <SelectTrigger className="mt-1.5"><SelectValue placeholder="Pick a field" /></SelectTrigger>
            <SelectContent>
              {upstreamFields.map((f) => <SelectItem key={f} value={f}>{f}</SelectItem>)}
            </SelectContent>
          </Select>
        ) : (
          <Input value={rule.field} onChange={(e) => patchCfg({ splitterRule: { ...rule, field: e.target.value } })}
            placeholder="dotted.field.path" className="mt-1.5 font-mono text-xs" />
        )}
      </div>
      <div className="grid grid-cols-2 gap-2">
        <div>
          <Label className="text-xs">Operator</Label>
          <Select value={rule.op} onValueChange={(v) => patchCfg({ splitterRule: { ...rule, op: v as SplitterOp } })}>
            <SelectTrigger className="mt-1.5"><SelectValue /></SelectTrigger>
            <SelectContent>
              {SPLITTER_OPS.map((o) => <SelectItem key={o.v} value={o.v}>{o.l}</SelectItem>)}
            </SelectContent>
          </Select>
        </div>
        {showVal && (
          <div>
            <Label className="text-xs">Value</Label>
            <Input value={String(rule.value ?? "")}
              onChange={(e) => patchCfg({ splitterRule: { ...rule, value: e.target.value } })}
              className="mt-1.5 font-mono text-xs" />
          </div>
        )}
      </div>
      <p className="text-[10px] text-muted-foreground">
        Items matching the rule flow out the <span className="text-verified">match</span> handle, the rest go through <span className="text-foreground/80">rest</span>.
      </p>
    </div>
  );
}

function IteratorEditor({ cfg, patchCfg, upstreamFields }: {
  cfg: BlockConfig; patchCfg: (p: Partial<BlockConfig>) => void; upstreamFields: string[];
}) {
  return (
    <div className="space-y-3">
      <p className="text-[10px] uppercase tracking-wider text-muted-foreground">Flatten array</p>
      <div>
        <Label className="text-xs">Array field path</Label>
        {upstreamFields.length ? (
          <Select value={cfg.iteratorPath ?? ""} onValueChange={(v) => patchCfg({ iteratorPath: v })}>
            <SelectTrigger className="mt-1.5"><SelectValue placeholder="Pick a field" /></SelectTrigger>
            <SelectContent>
              {upstreamFields.map((f) => <SelectItem key={f} value={f}>{f}</SelectItem>)}
            </SelectContent>
          </Select>
        ) : (
          <Input value={cfg.iteratorPath ?? ""} onChange={(e) => patchCfg({ iteratorPath: e.target.value })}
            placeholder="e.g. links" className="mt-1.5 font-mono text-xs" />
        )}
      </div>
      <p className="text-[10px] text-muted-foreground">
        Each entry in the chosen array becomes its own item downstream — perfect for parallel LLM calls.
      </p>
    </div>
  );
}

function FormatterEditor({ cfg, patchCfg, upstreamFields }: {
  cfg: BlockConfig; patchCfg: (p: Partial<BlockConfig>) => void; upstreamFields: string[];
}) {
  const mappings = cfg.formatterMappings ?? {};
  const entries = Object.entries(mappings);
  const update = (next: Record<string, string>) => patchCfg({ formatterMappings: next });

  const [draftKey, setDraftKey] = useState("");
  const [draftPath, setDraftPath] = useState("");
  const add = () => {
    if (!draftKey || !draftPath) return;
    update({ ...mappings, [draftKey]: draftPath });
    setDraftKey(""); setDraftPath("");
  };

  return (
    <div className="space-y-3">
      <p className="text-[10px] uppercase tracking-wider text-muted-foreground">Field mapping</p>
      {entries.length === 0 && <p className="text-[10px] text-muted-foreground">Map upstream fields into a clean output shape to save tokens downstream.</p>}
      {entries.map(([k, v]) => (
        <div key={k} className="flex items-center gap-2">
          <Input value={k} disabled className="h-8 font-mono text-xs flex-1" />
          <span className="text-muted-foreground text-xs">←</span>
          <Input value={v} onChange={(e) => update({ ...mappings, [k]: e.target.value })}
            className="h-8 font-mono text-xs flex-1" />
          <Button size="icon" variant="ghost" className="h-7 w-7"
            onClick={() => { const { [k]: _, ...rest } = mappings; update(rest); }}>
            <X className="h-3 w-3" />
          </Button>
        </div>
      ))}
      <div className="flex items-center gap-2 pt-2 border-t border-border/40">
        <Input placeholder="newKey" value={draftKey} onChange={(e) => setDraftKey(e.target.value)}
          className="h-8 font-mono text-xs flex-1" />
        <span className="text-muted-foreground text-xs">←</span>
        {upstreamFields.length ? (
          <Select value={draftPath} onValueChange={setDraftPath}>
            <SelectTrigger className="h-8 flex-1"><SelectValue placeholder="field" /></SelectTrigger>
            <SelectContent>
              {upstreamFields.map((f) => <SelectItem key={f} value={f}>{f}</SelectItem>)}
            </SelectContent>
          </Select>
        ) : (
          <Input placeholder="dotted.path" value={draftPath} onChange={(e) => setDraftPath(e.target.value)}
            className="h-8 font-mono text-xs flex-1" />
        )}
        <Button size="icon" variant="outline" className="h-7 w-7" onClick={add}>
          <Plus className="h-3 w-3" />
        </Button>
      </div>
    </div>
  );
}

function FieldChips({ fields, hint }: { fields: string[]; hint: string }) {
  return (
    <div className="mt-2">
      <p className="text-[9px] uppercase tracking-wider text-muted-foreground mb-1">{hint}</p>
      <div className="flex flex-wrap gap-1">
        {fields.slice(0, 12).map((f) => (
          <button key={f}
            onClick={() => navigator.clipboard?.writeText(`{{ $node[".."].json.${f} }}`)}
            className="text-[10px] px-1.5 py-0.5 rounded bg-secondary/60 hover:bg-secondary border border-border/40 font-mono"
            title="Click to copy reference">
            {f}
          </button>
        ))}
      </div>
    </div>
  );
}

// suppress unused import warning until effects are needed
void useEffect;
