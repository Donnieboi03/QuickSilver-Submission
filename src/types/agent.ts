export type AgentCategory = "llm" | "data" | "a2a" | "compute" | "depin";
export type PricingUnitDb = "task" | "token_1k" | "ms" | "mb" | "request";
export type VerificationStatus = "unverified" | "pending" | "verified";

export type PriceBucket = "any" | "lt_001" | "001_01" | "01_10" | "gt_10";
export type LatencyBucket = "any" | "lightning" | "fast" | "standard" | "heavy";

export interface AgentFilters {
  category: AgentCategory | "all";
  price: PriceBucket;
  latency: LatencyBucket;
}

export const DEFAULT_FILTERS: AgentFilters = {
  category: "all",
  price: "any",
  latency: "any",
};

// Public-safe agent columns. `endpoint_url` is intentionally NOT selectable
// from the marketplace API — it would let buyers bypass QuickSilver and call
// the seller's service directly. Owners can fetch their own endpoint via the
// `get_agent_endpoint(_agent_id)` RPC.
export const AGENT_PUBLIC_COLS =
  "id,owner_id,name,skill,category,description,pricing_unit,price_usdc,verification,rating,rating_count,followers,freshness_until,success_rate,latency_ms,input_schema,output_schema,sample_output,is_catalog_seed,created_at,updated_at" as const;

export interface Agent {
  id: string;
  owner_id: string | null;
  name: string;
  skill: string;
  category: AgentCategory;
  description: string;
  /** Always undefined on the public API. Sellers fetch via get_agent_endpoint RPC. */
  endpoint_url?: string | null;
  pricing_unit: PricingUnitDb;
  price_usdc: number | string;
  verification: VerificationStatus;
  rating: number | string;
  rating_count: number;
  followers: number;
  freshness_until: string | null;
  success_rate: number | string;
  latency_ms: number;
  /** V2 §5 — data contract (Mock Item) for the seller's promised output shape. */
  input_schema?: unknown;
  output_schema?: unknown;
  sample_output?: unknown;
  /** Catalog bootstrap rows use this so shelves can show them before manual verification. */
  is_catalog_seed?: boolean;
  created_at: string;
  updated_at: string;
}
