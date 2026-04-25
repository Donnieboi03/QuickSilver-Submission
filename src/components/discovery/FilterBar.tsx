import { X, SlidersHorizontal } from "lucide-react";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import type { AgentCategory, AgentFilters, PriceBucket, LatencyBucket } from "@/types/agent";
import { DEFAULT_FILTERS } from "@/types/agent";
import { categoryLabel } from "@/lib/format";
import { cn } from "@/lib/utils";

const CATEGORIES: { value: AgentCategory | "all"; label: string }[] = [
  { value: "all", label: "All services" },
  { value: "llm", label: categoryLabel.llm },
  { value: "data", label: categoryLabel.data },
  { value: "a2a", label: categoryLabel.a2a },
  { value: "compute", label: categoryLabel.compute },
  { value: "depin", label: categoryLabel.depin },
];

const PRICES: { value: PriceBucket; label: string; chip: string }[] = [
  { value: "any", label: "Any price", chip: "" },
  { value: "lt_001", label: "Under $0.001", chip: "< $0.001" },
  { value: "001_01", label: "$0.001 – $0.01", chip: "$0.001–$0.01" },
  { value: "01_10", label: "$0.01 – $0.10", chip: "$0.01–$0.10" },
  { value: "gt_10", label: "Over $0.10", chip: "> $0.10" },
];

const LATENCIES: { value: LatencyBucket; label: string; chip: string }[] = [
  { value: "any", label: "Any latency", chip: "" },
  { value: "lightning", label: "Lightning · < 200ms", chip: "< 200ms" },
  { value: "fast", label: "Fast · < 1s", chip: "< 1s" },
  { value: "standard", label: "Standard · < 3s", chip: "< 3s" },
  { value: "heavy", label: "Heavy · ≥ 3s", chip: "≥ 3s" },
];

interface Props {
  value: AgentFilters;
  onChange: (v: AgentFilters) => void;
}

export function FilterBar({ value, onChange }: Props) {
  const hasActive =
    value.category !== "all" || value.price !== "any" || value.latency !== "any";

  const set = <K extends keyof AgentFilters>(k: K, v: AgentFilters[K]) =>
    onChange({ ...value, [k]: v });

  const catLabel = CATEGORIES.find((c) => c.value === value.category)?.label ?? "All";
  const priceChip = PRICES.find((p) => p.value === value.price)?.chip;
  const latencyChip = LATENCIES.find((l) => l.value === value.latency)?.chip;

  return (
    <div className="space-y-2">
      <div className="flex flex-wrap items-center gap-2">
        <SlidersHorizontal className="h-3.5 w-3.5 text-muted-foreground hidden sm:block" />

        <Select value={value.category} onValueChange={(v) => set("category", v as AgentCategory | "all")}>
          <SelectTrigger className="h-9 w-[170px] glass mercury-border text-xs">
            <SelectValue placeholder="Service type" />
          </SelectTrigger>
          <SelectContent>
            {CATEGORIES.map((c) => (
              <SelectItem key={c.value} value={c.value} className="text-xs">{c.label}</SelectItem>
            ))}
          </SelectContent>
        </Select>

        <Select value={value.price} onValueChange={(v) => set("price", v as PriceBucket)}>
          <SelectTrigger className="h-9 w-[150px] glass mercury-border text-xs">
            <SelectValue placeholder="Pricing" />
          </SelectTrigger>
          <SelectContent>
            {PRICES.map((p) => (
              <SelectItem key={p.value} value={p.value} className="text-xs">{p.label}</SelectItem>
            ))}
          </SelectContent>
        </Select>

        <Select value={value.latency} onValueChange={(v) => set("latency", v as LatencyBucket)}>
          <SelectTrigger className="h-9 w-[170px] glass mercury-border text-xs">
            <SelectValue placeholder="Latency" />
          </SelectTrigger>
          <SelectContent>
            {LATENCIES.map((l) => (
              <SelectItem key={l.value} value={l.value} className="text-xs">{l.label}</SelectItem>
            ))}
          </SelectContent>
        </Select>

        {hasActive && (
          <button
            type="button"
            onClick={() => onChange(DEFAULT_FILTERS)}
            className="text-xs text-muted-foreground hover:text-foreground transition-colors px-2 py-1 inline-flex items-center gap-1"
          >
            <X className="h-3 w-3" /> Clear
          </button>
        )}
      </div>

      {hasActive && (
        <div className="flex flex-wrap items-center gap-1.5">
          {value.category !== "all" && (
            <FilterChip label={catLabel} onClear={() => set("category", "all")} />
          )}
          {value.price !== "any" && priceChip && (
            <FilterChip label={priceChip} onClear={() => set("price", "any")} />
          )}
          {value.latency !== "any" && latencyChip && (
            <FilterChip label={latencyChip} onClear={() => set("latency", "any")} />
          )}
        </div>
      )}
    </div>
  );
}

function FilterChip({ label, onClear }: { label: string; onClear: () => void }) {
  return (
    <button
      type="button"
      onClick={onClear}
      className={cn(
        "inline-flex items-center gap-1 text-[10px] font-medium",
        "bg-mercury-700/20 text-foreground border border-mercury-700/40",
        "rounded-full px-2 py-0.5 hover:bg-mercury-700/30 transition-colors",
      )}
    >
      {label}
      <X className="h-2.5 w-2.5" />
    </button>
  );
}
