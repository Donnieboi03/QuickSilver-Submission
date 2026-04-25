import type { AgentCategory } from "@/types/agent";
import type { LucideIcon } from "lucide-react";
import { Globe, Brain, Search, Mail, Cpu, FileText, GitBranch, Merge, Repeat, Wand2 } from "lucide-react";

export type BlockKind = "service" | "structural";

export interface BlockType {
  key: string;            // skillKey (slug)
  label: string;
  category: AgentCategory;
  searchTerm: string;     // matched against agents.skill ilike (service blocks only)
  icon: LucideIcon;
  tint: string;           // e.g. "category-data"
  description: string;
  kind: BlockKind;        // V2 §2 — service vs. structural (logic) block
}

export const BLOCK_TYPES: BlockType[] = [
  // ── Service Blocks (paid, audited) ────────────────────────────────────
  { key: "scrape",   label: "Web Scrape",      category: "data",    searchTerm: "news",     icon: Globe,    tint: "category-data",    description: "Extract data from URLs", kind: "service" },
  { key: "llm",      label: "LLM Summary",     category: "llm",     searchTerm: "llm",      icon: Brain,    tint: "category-llm",     description: "Summarize / transform text", kind: "service" },
  { key: "vector",   label: "Vector Search",   category: "llm",     searchTerm: "embed",    icon: Search,   tint: "category-llm",     description: "Semantic retrieval", kind: "service" },
  { key: "email",    label: "Email Dispatch",  category: "a2a",     searchTerm: "translat", icon: Mail,     tint: "category-a2a",     description: "Send transactional email", kind: "service" },
  { key: "compute",  label: "Compute Job",     category: "compute", searchTerm: "gpu",      icon: Cpu,      tint: "category-compute", description: "Run a containerized task", kind: "service" },
  { key: "transform",label: "Data Transform",  category: "a2a",     searchTerm: "extract",  icon: FileText, tint: "category-a2a",     description: "Clean / reshape data", kind: "service" },

  // ── Structural Blocks (free, deterministic, local runtime) ────────────
  { key: "splitter", label: "Splitter (IF)",   category: "data",    searchTerm: "",         icon: GitBranch,tint: "muted",            description: "Route items by field condition", kind: "structural" },
  { key: "collector",label: "Collector",       category: "data",    searchTerm: "",         icon: Merge,    tint: "muted",            description: "Merge multiple branches", kind: "structural" },
  { key: "iterator", label: "Iterator",        category: "data",    searchTerm: "",         icon: Repeat,   tint: "muted",            description: "Flatten nested arrays", kind: "structural" },
  { key: "formatter",label: "Formatter",       category: "data",    searchTerm: "",         icon: Wand2,    tint: "muted",            description: "Map & clean fields", kind: "structural" },
];

export const blockByKey = (key: string) => BLOCK_TYPES.find((b) => b.key === key);

export const SERVICE_BLOCKS = BLOCK_TYPES.filter((b) => b.kind === "service");
export const STRUCTURAL_BLOCKS = BLOCK_TYPES.filter((b) => b.kind === "structural");
