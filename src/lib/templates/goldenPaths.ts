// Hard-coded "Golden Path" workflow templates surfaced in the Workflow Vault.
// Each template materializes into a CanvasGraph (reactflow nodes + edges)
// when the user clicks it, using the same `makeNode` shape as the Canvas.

import type { CanvasGraph, SkillBlockData } from "@/lib/orchestrator";
import { blockByKey } from "@/components/canvas/blockTypes";
import {
  Sparkles,
  TrendingUp,
  Newspaper,
  UserPlus,
  Bitcoin,
  type LucideIcon,
} from "lucide-react";

export interface WorkflowTemplate {
  id: string;
  name: string;
  description: string;
  icon: LucideIcon;
  /** Blocks listed in left-to-right order; wires connect them sequentially. */
  blocks: Array<{ skillKey: string; label?: string }>;
}

export const GOLDEN_PATHS: WorkflowTemplate[] = [
  {
    id: "social-sentiment",
    name: "Social Sentiment Analysis",
    description: "Scrape posts → summarize → flag bad sentiment",
    icon: Sparkles,
    blocks: [
      { skillKey: "scrape", label: "Scrape Mentions" },
      { skillKey: "llm", label: "Sentiment Score" },
      { skillKey: "splitter", label: "Negative branch" },
      { skillKey: "email", label: "Alert Team" },
    ],
  },
  {
    id: "wallet-tracker",
    name: "Wallet Tracking",
    description: "Watch on-chain wallet → enrich → notify",
    icon: TrendingUp,
    blocks: [
      { skillKey: "scrape", label: "Fetch tx feed" },
      { skillKey: "transform", label: "Normalize" },
      { skillKey: "llm", label: "Summarize moves" },
      { skillKey: "email", label: "Push alert" },
    ],
  },
  {
    id: "rss-summary",
    name: "RSS → Summary → Notify",
    description: "Daily digest from your feeds",
    icon: Newspaper,
    blocks: [
      { skillKey: "scrape", label: "Pull RSS" },
      { skillKey: "iterator", label: "Per article" },
      { skillKey: "llm", label: "Summarize" },
      { skillKey: "collector", label: "Combine" },
      { skillKey: "email", label: "Send digest" },
    ],
  },
  {
    id: "lead-enrichment",
    name: "Lead Enrichment",
    description: "Look up new leads → enrich data → score",
    icon: UserPlus,
    blocks: [
      { skillKey: "scrape", label: "Fetch leads" },
      { skillKey: "vector", label: "Match profiles" },
      { skillKey: "transform", label: "Enrich" },
      { skillKey: "llm", label: "Score & rank" },
    ],
  },
  {
    id: "crypto-brief",
    name: "Daily Crypto Brief",
    description: "News + prices → AI brief",
    icon: Bitcoin,
    blocks: [
      { skillKey: "scrape", label: "Crypto news" },
      { skillKey: "compute", label: "Pull prices" },
      { skillKey: "collector", label: "Combine" },
      { skillKey: "llm", label: "Daily brief" },
    ],
  },
];

const defaultConfig = {
  targetPrice: 0.01, minQuality: 4, minSuccess: 95, maxLatency: 2000, prompt: "",
};

/** Materialize a template into a CanvasGraph laid out left-to-right. */
export function materialize(template: WorkflowTemplate): CanvasGraph {
  const nodes = template.blocks.map((b, i) => {
    const meta = blockByKey(b.skillKey);
    if (!meta) {
      throw new Error(`Template ${template.id} references unknown block ${b.skillKey}`);
    }
    const data: SkillBlockData = {
      label: b.label ?? meta.label,
      skillKey: meta.key,
      kind: meta.kind,
      category: meta.category,
      searchTerm: meta.searchTerm,
      config: { ...defaultConfig },
      status: "idle",
    };
    return {
      id: `n_${template.id}_${i}_${Math.random().toString(36).slice(2, 7)}`,
      type: "skill",
      position: { x: 80 + i * 220, y: 160 },
      data,
    };
  });

  const edges = nodes.slice(0, -1).map((n, i) => ({
    id: `e_${template.id}_${i}`,
    source: n.id,
    target: nodes[i + 1].id,
    animated: false,
  }));

  return { nodes, edges };
}
