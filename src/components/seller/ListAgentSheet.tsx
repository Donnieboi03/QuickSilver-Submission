import { useState } from "react";
import { Sheet, SheetContent, SheetHeader, SheetTitle, SheetDescription } from "@/components/ui/sheet";
import { Label } from "@/components/ui/label";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { Button } from "@/components/ui/button";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/contexts/AuthContext";
import { toast } from "sonner";
import { Loader2, Sparkles } from "lucide-react";
import type { Agent, AgentCategory, PricingUnitDb } from "@/types/agent";

const DEFAULT_INPUT_SCHEMA = `{
  "type": "object",
  "properties": {
    "prompt": {
      "type": "string",
      "description": "What you want the agent to do",
      "format": "textarea"
    }
  },
  "required": ["prompt"]
}`;

interface Props {
  open: boolean;
  onOpenChange: (o: boolean) => void;
  onCreated: (a: Agent) => void;
}

const cats: { v: AgentCategory; l: string }[] = [
  { v: "llm", l: "LLM Inference" },
  { v: "data", l: "Data & Intelligence" },
  { v: "a2a", l: "Agent-to-Agent" },
  { v: "compute", l: "Compute" },
  { v: "depin", l: "DePIN / Storage" },
];

const units: { v: PricingUnitDb; l: string }[] = [
  { v: "task", l: "per task" },
  { v: "request", l: "per request" },
  { v: "token_1k", l: "per 1k tokens" },
  { v: "ms", l: "per ms" },
  { v: "mb", l: "per MB" },
];

export function ListAgentSheet({ open, onOpenChange, onCreated }: Props) {
  const { user } = useAuth();
  const [name, setName] = useState("");
  const [skill, setSkill] = useState("");
  const [description, setDescription] = useState("");
  const [endpoint, setEndpoint] = useState("");
  const [category, setCategory] = useState<AgentCategory>("data");
  const [unit, setUnit] = useState<PricingUnitDb>("task");
  const [price, setPrice] = useState("0.005");
  const [latency, setLatency] = useState("400");
  const [success, setSuccess] = useState("99");
  const [sampleJson, setSampleJson] = useState('{\n  "title": "Example",\n  "url": "https://example.com",\n  "score": 0.92\n}');
  const [inputSchemaJson, setInputSchemaJson] = useState(DEFAULT_INPUT_SCHEMA);
  const [schemaError, setSchemaError] = useState<string | null>(null);
  const [inputSchemaError, setInputSchemaError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [inferring, setInferring] = useState(false);

  const reset = () => {
    setName(""); setSkill(""); setDescription(""); setEndpoint("");
    setCategory("data"); setUnit("task"); setPrice("0.005");
    setLatency("400"); setSuccess("99");
    setSampleJson('{\n  "title": "Example",\n  "url": "https://example.com",\n  "score": 0.92\n}');
    setInputSchemaJson(DEFAULT_INPUT_SCHEMA);
    setSchemaError(null);
    setInputSchemaError(null);
  };

  // V2 §5 — infer JSON Schema from the sample so buyers see a Mock Item.
  const parsedSample = (() => {
    try { return JSON.parse(sampleJson); } catch { return null; }
  })();

  const parsedInputSchema = (() => {
    if (!inputSchemaJson.trim()) return null;
    try {
      const obj = JSON.parse(inputSchemaJson);
      if (!obj || typeof obj !== "object" || obj.type !== "object" || !obj.properties) {
        return { __invalid: "Schema must be an object with type:'object' and properties." };
      }
      return obj;
    } catch (e) {
      return { __invalid: (e as Error).message };
    }
  })();

  const handleInferSchema = async () => {
    if (!name.trim() || !description.trim()) {
      toast.error("Add a name and description first", {
        description: "AI needs context to infer the input shape.",
      });
      return;
    }
    setInferring(true);
    try {
      const { data, error } = await supabase.functions.invoke("infer-agent-schema", {
        body: {
          raw: {
            name,
            skill: skill || name.toLowerCase().replace(/\s+/g, "-"),
            category,
            description,
            sample_output: parsedSample ?? undefined,
          },
        },
      });
      if (error) throw error;
      if (!data?.ok) throw new Error(data?.reason ?? "inference_failed");
      setInputSchemaJson(JSON.stringify(data.schema, null, 2));
      setInputSchemaError(null);
      toast.success("Schema inferred", { description: data.reasoning });
    } catch (e) {
      toast.error("Couldn't infer schema", {
        description: (e as Error).message ?? "Try editing the JSON directly.",
      });
    } finally {
      setInferring(false);
    }
  };

  const submit = async () => {
    if (!user) return;
    if (!name || !skill) { toast.error("Name and skill are required"); return; }
    if (sampleJson.trim() && parsedSample === null) {
      setSchemaError("Sample output is not valid JSON");
      return;
    }
    let input_schema: unknown = null;
    if (inputSchemaJson.trim()) {
      const v = parsedInputSchema as { __invalid?: string } | null;
      if (v && typeof v === "object" && "__invalid" in v && v.__invalid) {
        setInputSchemaError(v.__invalid);
        toast.error("Input schema is invalid", { description: v.__invalid });
        return;
      }
      input_schema = parsedInputSchema;
    }
    setSubmitting(true);
    const { inferSchema } = await import("@/lib/orchestrator/schemaRegistry");
    const output_schema = parsedSample ? inferSchema(parsedSample) : null;
    const { data, error } = await supabase.from("agents").insert({
      owner_id: user.id, name, skill, description, category,
      endpoint_url: endpoint || null,
      pricing_unit: unit,
      price_usdc: parseFloat(price) || 0,
      latency_ms: parseInt(latency) || 500,
      success_rate: parseFloat(success) || 99,
      verification: "unverified",
      rating: 0, rating_count: 0, followers: 0,
      input_schema,
      output_schema,
      sample_output: parsedSample,
    } as never).select().single();
    setSubmitting(false);
    if (error || !data) { toast.error("Listing failed", { description: error?.message }); return; }
    toast.success("Listing created", { description: "Run the Auditor handshake to go live." });
    onCreated(data as Agent);
    reset();
    onOpenChange(false);
  };

  return (
    <Sheet open={open} onOpenChange={onOpenChange}>
      <SheetContent className="glass mercury-border w-full sm:max-w-lg overflow-y-auto">
        <SheetHeader>
          <SheetTitle className="font-display">List a new agent</SheetTitle>
          <SheetDescription>Fill out your service details. You'll run the Auditor next to earn the Verified badge.</SheetDescription>
        </SheetHeader>

        <div className="mt-6 space-y-4">
          <div>
            <Label className="text-xs">Name</Label>
            <Input value={name} onChange={(e) => setName(e.target.value)} placeholder="Lightning Scraper v2" className="mt-1.5" />
          </div>

          <div>
            <Label className="text-xs">Skill (short tag)</Label>
            <Input value={skill} onChange={(e) => setSkill(e.target.value)} placeholder="scrape" className="mt-1.5" />
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div>
              <Label className="text-xs">Category</Label>
              <Select value={category} onValueChange={(v) => setCategory(v as AgentCategory)}>
                <SelectTrigger className="mt-1.5"><SelectValue /></SelectTrigger>
                <SelectContent>{cats.map((c) => <SelectItem key={c.v} value={c.v}>{c.l}</SelectItem>)}</SelectContent>
              </Select>
            </div>
            <div>
              <Label className="text-xs">Pricing unit</Label>
              <Select value={unit} onValueChange={(v) => setUnit(v as PricingUnitDb)}>
                <SelectTrigger className="mt-1.5"><SelectValue /></SelectTrigger>
                <SelectContent>{units.map((u) => <SelectItem key={u.v} value={u.v}>{u.l}</SelectItem>)}</SelectContent>
              </Select>
            </div>
          </div>

          <div>
            <Label className="text-xs">Description</Label>
            <Textarea value={description} onChange={(e) => setDescription(e.target.value)} placeholder="What it does, in one sentence" className="mt-1.5 min-h-[80px]" />
          </div>

          <div>
            <Label className="text-xs">Endpoint URL</Label>
            <Input value={endpoint} onChange={(e) => setEndpoint(e.target.value)} placeholder="https://api.example.com/run" className="mt-1.5 font-mono text-xs" />
          </div>

          <div className="grid grid-cols-3 gap-3">
            <div>
              <Label className="text-xs">Price (USDC)</Label>
              <Input value={price} onChange={(e) => setPrice(e.target.value)} type="number" step="0.001" className="mt-1.5 font-mono" />
            </div>
            <div>
              <Label className="text-xs">Latency (ms)</Label>
              <Input value={latency} onChange={(e) => setLatency(e.target.value)} type="number" className="mt-1.5 font-mono" />
            </div>
            <div>
              <Label className="text-xs">Success %</Label>
              <Input value={success} onChange={(e) => setSuccess(e.target.value)} type="number" step="0.1" className="mt-1.5 font-mono" />
            </div>
          </div>

          <div className="border-t border-border/40 pt-4">
            <div className="flex items-center justify-between">
              <Label className="text-xs">Input contract — JSON Schema</Label>
              <Button
                type="button"
                size="sm"
                variant="ghost"
                onClick={handleInferSchema}
                disabled={inferring}
                className="h-7 gap-1.5 text-[11px]"
              >
                {inferring ? (
                  <Loader2 className="h-3 w-3 animate-spin" />
                ) : (
                  <Sparkles className="h-3 w-3 text-accent" />
                )}
                {inferring ? "Inferring…" : "AI-infer from description"}
              </Button>
            </div>
            <Textarea
              value={inputSchemaJson}
              onChange={(e) => { setInputSchemaJson(e.target.value); setInputSchemaError(null); }}
              placeholder={DEFAULT_INPUT_SCHEMA}
              className="mt-1.5 min-h-[140px] font-mono text-xs"
            />
            {inputSchemaError && <p className="text-[10px] text-destructive mt-1">{inputSchemaError}</p>}
            {parsedInputSchema && typeof parsedInputSchema === "object" && "__invalid" in parsedInputSchema && (
              <p className="text-[10px] text-destructive mt-1">{(parsedInputSchema as { __invalid: string }).__invalid}</p>
            )}
            <p className="text-[10px] text-muted-foreground mt-1">
              Defines the form buyers see when they hire this agent. Required fields block submission until valid.
            </p>
          </div>

          <div className="border-t border-border/40 pt-4">
            <Label className="text-xs">Data contract — sample output JSON</Label>
            <Textarea
              value={sampleJson}
              onChange={(e) => { setSampleJson(e.target.value); setSchemaError(null); }}
              placeholder='{ "title": "...", "url": "..." }'
              className="mt-1.5 min-h-[100px] font-mono text-xs"
            />
            {schemaError && <p className="text-[10px] text-destructive mt-1">{schemaError}</p>}
            {parsedSample && (
              <div className="mt-2 rounded-lg bg-secondary/40 p-2">
                <p className="text-[10px] text-muted-foreground mb-1">Mock Item preview</p>
                <pre className="text-[10px] font-mono overflow-x-auto max-h-32">{JSON.stringify(parsedSample, null, 2)}</pre>
              </div>
            )}
            <p className="text-[10px] text-muted-foreground mt-1">
              Buyers see this shape on the listing card. Drift slashes your trust weight.
            </p>
          </div>

          <Button
            onClick={submit}
            disabled={submitting}
            className="w-full bg-gradient-mercury text-primary-foreground hover:opacity-90"
          >
            {submitting ? "Creating…" : "Create listing"}
          </Button>
        </div>
      </SheetContent>
    </Sheet>
  );
}
