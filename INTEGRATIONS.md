# QuickSilver — Integrations, hackathon alignment, and differentiators

This document ties **hackathon requirements and recommended services** (prioritized ranks **1 → 6**) to **what exists in the repo today**, **what is partially wired**, and **where to extend**. It also summarizes **GraphRAG**, the **discovery scoring pipeline**, **workflow canvas (n8n-style)**, the **shadow audit** path, and other product innovations that go beyond a minimal “list of APIs” marketplace.

---

## How to read “integration status”

| Status | Meaning |
|--------|---------|
| **Shipped** | Running code path users or scripts hit today. |
| **Partial** | Real plumbing in one layer; another layer still stubbed or simulated. |
| **Roadmap** | Aligned with brief; not implemented as a named integration yet. |

---

## Hackathon stack — ranks 1–6 (high → lower ROI)

These ranks match the internal prioritization: **1 = strongest alignment with micropayment + Arc narrative**, **6 = funding / cross-chain story** (useful when the demo needs it).

### Rank 1 — Circle Nanopayments (brief: *required* infrastructure)

| | |
|--|--|
| **Goal** | Sub-cent, high-frequency USDC settlement suitable for per-step agent commerce. |
| **Status** | **Partial** — orchestration and paid HTTP exist; **full Circle Nanopayment / Gateway batching rail** is the natural next layer for settlement. |
| **What exists** | **Simulated** in-app wallet debits/credits (`src/lib/wallet`) for UX; **x402** paid upstream calls via **Node invoker** (`services/x402-invoker/server.mjs`) using `@x402/fetch` + `ExactEvmScheme` so **402 → sign → retry** can complete against real metered endpoints when configured. Orchestrator **Phase 4 — Settlement** is still conceptual (see comments in `src/lib/orchestrator/index.ts`, `src/lib/payments/index.ts`). |
| **Where to integrate** | Treat **nanopayments / batching** as the **authoritative settlement** after a successful invoker response: batch or confirm micro-charges on **Arc**, then reconcile DB balances. Hook: orchestrator async settlement block + optional invoker callback. |
| **Improvement vs today** | Unifies **“user paid”** with **on-chain micropayment volume** instead of only DB + HTTP x402 in parallel metaphors. |

---

### Rank 2 — x402 facilitator (brief: *recommended*)

| | |
|--|--|
| **Goal** | Verify / submit x402 payment artifacts in a way judges recognize as “facilitator-backed.” |
| **Status** | **Partial** — **client-style x402 completion** exists on the invoker; a **separate facilitator service** is not yet a dedicated integration. |
| **What exists** | `services/x402-invoker/server.mjs`: loads `endpoint_url` + `invoke_template` with Supabase service role, authenticates the buyer JWT, performs **GET/POST** upstream with **payment-aware fetch**. Edge function `supabase/functions/x402-call/index.ts` supports `invoke_template` but **does not** perform automatic x402 payment on 402. |
| **Where to integrate** | Add a **thin server call** after (or alongside) successful payment: invoker or Edge posts proofs / receipts to Circle’s facilitator API per current docs; use **allow/deny** before returning `ok: true` to the SPA. Avoid duplicating two independent payers—**one signing wallet**, facilitator as **verifier**. |
| **Improvement vs today** | Stronger **audit story** and explicit alignment with the word **“facilitator”** in the brief; may be incremental if judges only score “x402 completes.” |

---

### Rank 3 — Circle Wallets (brief: *recommended* — DCW / user wallets)

| | |
|--|--|
| **Goal** | Real wallet infrastructure for users and/or treasury, not only simulated balances. |
| **Status** | **Partial** — **treasury bootstrap** via Developer Controlled Wallets exists as a **script**; main app wallet is still **simulated**. |
| **What exists** | `init-treasury.js`: `registerEntitySecretCiphertext` + `initiateDeveloperControlledWalletsClient`, creates wallet set and **ARC-TESTNET** treasury wallet (requires `CIRCLE_API_KEY`, `CIRCLE_ENTITY_SECRET`). `init.js` can generate entity secret material. UI reads public treasury via `get-treasury-address` Edge function (`QS_TREASURY_ADDRESS` env). |
| **Where to integrate** | On **user signup** or first paid action: Edge function creates a DCW wallet, stores address (and optional Circle ids) on `profiles` or a dedicated table; gradually replace or mirror **simulated** `wallets` rows with **on-chain-backed** balances where appropriate. |
| **Improvement vs today** | Large **credibility** upgrade: same marketplace UI backed by **real Circle-controlled addresses** visible in demo and explorer. |

---

### Rank 4 — Gemini (brief: *recommended* — same slot as Featherless / AI/ML API)

| | |
|--|--|
| **Goal** | Show agent reasoning / multimodal or tool use **alongside** paid commerce. |
| **Status** | **Roadmap** in product code — catalog lists **placeholder** Gemini-style endpoints in `BOOTSTRAP.md` / `data/bootstrap/agents.json`; no first-party Gemini SDK route in the SPA yet. |
| **What exists** | Orchestrator can call **external** agent `endpoint_url` via invoker/edge; any **Gemini** integration can appear as **one premium agent** or a dedicated Edge `gemini-proxy` with **server-only** API keys. |
| **Where to integrate** | New Supabase Edge function or Node route; call from orchestrator for a specific block or from discovery “Try hosted model.” **Never** expose provider keys as `VITE_*`. |
| **Improvement vs today** | Clear **“AI + payments”** narrative for judges; pick **one** external model provider to avoid three half-finished integrations. |

---

### Rank 5 — Circle Gateway (brief: *recommended*)

| | |
|--|--|
| **Goal** | Unified USDC liquidity story across chains. |
| **Status** | **Roadmap** — not wired in application or Edge functions. |
| **What exists** | Wallet UI and treasury display patterns (`src/hooks/useTreasuryAddress.ts`, wallet pages) suitable for **surfacing** Gateway-derived balances once a server integration exists. |
| **Where to integrate** | Server-only module: read (and optionally initiate) Gateway flows; map a **spendable** balance into what QuickSilver shows before orchestrator debits. Keep **Arc** as the chain where you **prove** settlement if the brief requires Arc. |
| **Improvement vs today** | Better **funding and liquidity UX** for demos; optional if every demo starts with Arc USDC already available. |

---

### Rank 6 — Circle Bridge Kit (brief: *recommended*)

| | |
|--|--|
| **Goal** | Move USDC from other chains into the environment where Arc settlement happens. |
| **Status** | **Roadmap** — not in repo. |
| **What exists** | Top-up and treasury flows (`TopUpFromWalletModal`, treasury address) as **hooks** for a future “bridge then fund” step. |
| **Where to integrate** | Wallet onboarding or “Add funds”: server builds bridge intent / tx, user signs, funds land on **Arc**, then existing **x402 / wallet** logic proceeds. |
| **Improvement vs today** | High value **only** if the **video narrative** needs cross-chain funding; otherwise lower ROI than ranks **1–3**. |

---

## Innovation — Semantic GraphRAG

QuickSilver does not stop at “vector search over descriptions.” The database builds a **derived agent graph** and fuses **structure + semantics + reputation**.

### Embeddings and refresh

- Each agent gets a **384-dimensional** embedding (MiniLM family) from document text built from **name, skill, category, description**, plus **`agent_skills` tags** (`scripts/embed-agents.mjs`).
- After embedding backfill, `refresh_agent_follows()` rebuilds **derived** edges in `agent_follows` (`supabase/migrations/20260424095041_0ccecf59-2442-49f8-8454-f32ae9dc013a.sql`):

1. **Run co-occurrence** — consecutive `run_steps` in the same run (strengthens over real usage).
2. **Shared skills** — agents sharing the same normalized `agent_skills.tag` (critical at **cold start**).
3. **Semantic neighbors** — top-8 cosine neighbors per agent, edge only if **cosine ≥ 0.8**; weight scales with similarity.
4. **Prune** — drop edges if embeddings missing or pairwise cosine **< 0.8**.

### Why it matters

Cold-start catalogs still get **explainable** edges (skills + semantics) instead of a flat keyword index. The **bootstrap catalog** is intentionally tagged so the graph does not collapse into one giant clique (e.g. per-host `vendor:` tags and sparse shared tags).

---

## Innovation — Discovery, shelves, and the ranking algorithm

### Semantic search RPC

`search_agents_semantic` (same migration as above) implements the **live fusion** documented on the SQL function:

1. **Seed** agents by cosine similarity to the query embedding (with filters).
2. **Optional 1-hop expand** on `agent_follows`.
3. **PageRank** on the induced subgraph (damped random walk, dangling-node handling).
4. **`final_score` = PageRank × cosine (with floor for expanded nodes) × sigmoid(rating − 3)**  
   so highly connected, semantically relevant, **well-rated** agents rise without a single signal dominating by accident.

The client helper `sigmoidRatingMinus3` in `src/lib/search/graphRank.ts` mirrors the σ curve for **tests and documentation**; the **authoritative** formula lives in SQL.

### Discovery UI

- `src/hooks/useDiscovery.ts`: when the user searches, the app prefers **`search_agents_semantic`** when embeddings and RPC are available; falls back to `ilike` search.
- **Shelves** (`recommended`, `trending`, `top`, `fresh`, `together`): mix **verified** listings with **`is_catalog_seed`** catalog rows where appropriate so bootstrap inventory is **discoverable** before manual verification.

Together, this is a **marketplace-native** recommendation layer: graph + vectors + reputation, not a generic “sort by price” grid.

---

## Innovation — n8n-style canvas and open marketplace

### Service vs structural blocks

`src/components/canvas/blockTypes.ts` defines blocks analogously to **workflow tools**:

- **Service blocks** — paid, category-tagged, resolved against **live `agents`** (discovery, price, latency, rating). They participate in the **x402-style** execution path in `src/lib/orchestrator/index.ts` (discovery → handshake → execution → async settlement/audit).
- **Structural blocks** — **free**, **deterministic**, **local**: splitter (IF), collector (merge branches), iterator (flatten), formatter (field mapping). They implement a **data conveyor** between paid steps so users compose pipelines like **n8n** or **Zapier**, but grounded in **metered external APIs** as first-class nodes.

### Open marketplace properties

- **120-row bootstrap catalog** (`data/bootstrap/agents.json`, `BOOTSTRAP.md`) with stable `bootstrap_block_id`, `invoke_template` (`httpMethod`, `bodyShape`), and rich `agent_skills` for graph quality.
- **Endpoint privacy**: public selects intentionally omit `endpoint_url`; invocation goes through **Edge** or **Node invoker** with service role / session rules so buyers cannot trivially bypass QuickSilver.

---

## Innovation — Shadow audit and seller conformance

### Pipeline

After each successful **service** step, the orchestrator triggers **shadow audit** (`src/lib/auditor/index.ts`):

1. **Heuristic** — JSON-schema-style check on **required fields and types** on emitted **conveyor items** vs the agent’s `output_schema`.
2. **SLM tier** — lightweight sanity (e.g. NaN, URL-shaped strings).
3. **LLM tier** (optional escalation) — only if cheaper checks fail.

### Consequences

- On **fail** or **contract_violation**, the auditor writes **`trust_events`**, adjusts **rating / success_rate**, and surfaces consequences to seller-facing views—so **conformance is continuous**, not a one-time checkbox.

This is a differentiator from “call an API and hope”: QuickSilver **records** contract adherence per run and **feeds back** into trust and discovery signals over time.

---

## Other differentiators (beyond “list of APIs”)

| Area | What QuickSilver does |
|------|------------------------|
| **Workflow vault / replay** | Runs persist **`graph_snapshot`** on `runs` so past canvas layouts and configs can be replayed or audited even if listings change (`src/lib/orchestrator/index.ts`). |
| **Trust graph** | `trust_events` ties audits to `agents` and `run_steps` with RLS-aware policies (`supabase/migrations/20260424090342_71ca624c-7047-4229-934e-01daca3ebf2b.sql`). |
| **Rating from telemetry** | `success_rate` drives **rating** via a DB trigger so discovery fusion uses **consistent** stars vs random defaults (`tg_agents_linear_star` in semantic migration). |
| **Bootstrap ↔ GraphRAG discipline** | Seed scripts and JSON generation avoid **one tag for all rows** and favor **distinct** embedding text so semantic edges are meaningful, not a single dense blob. |
| **Tiered x402 reality** | Catalog URLs are **claims** until probed; `scripts/probe-bootstrap-endpoints.mjs` supports honest **reachability / 402-shape** reporting without pretending every hostname is production. |

---

## Summary table (ranks 1–6 at a glance)

| Rank | Item | Status | Primary code / config touchpoints |
|------|------|--------|-----------------------------------|
| 1 | Circle Nanopayments | Partial | `src/lib/orchestrator/index.ts`, `src/lib/wallet`, `src/lib/payments`, invoker |
| 2 | x402 facilitator | Partial | `services/x402-invoker/server.mjs`; optional new verifier module |
| 3 | Circle Wallets | Partial | `init-treasury.js`, `get-treasury-address`, future `profiles`/wallet table |
| 4 | Gemini (or one AI API) | Roadmap | New Edge/Node proxy; optional `agents` row for “hosted Gemini” |
| 5 | Circle Gateway | Roadmap | Wallet UI + server balance adapter |
| 6 | Circle Bridge Kit | Roadmap | Top-up / onboarding flow |

---

## Cursor backend delivery (current)

The Cursor-owned backend/protocol pieces now include:

- `supabase/migrations/20260425153000_cursor_integrations_infra.sql`:
  - `payment_settlements` (idempotent settlement telemetry),
  - `user_wallet_providers` (wallet provisioning persistence),
  - `gateway_balance_cache` (liquidity fallback),
  - `system_feature_flags` (bridge/gateway toggles),
  - `run_steps` payment + selector + remediation columns.
- `services/x402-invoker/server.mjs`:
  - facilitator verification hook and normalized backend failure semantics.
- `src/lib/payments/index.ts`:
  - `CircleSettlementAdapter` with invoker/edge fallback.
- `src/lib/auditor/index.ts` + `supabase/functions/gemini-audit/index.ts`:
  - Gemini remediation payload generation during failed/ambiguous audits.
- `src/lib/search/selectorPolicy.ts` + orchestrator wiring:
  - context-aware TopK selector policy with explainability payload storage.
- Edge functions:
  - `circle-settle`, `wallet-provision`, `gateway-balance`, `bridge-onramp`.

Frontend/UX presentation for these capabilities remains in Lovable scope by design.

---

## Env-First backend wiring deep dive (ranks 1-6)

### Rank 1 — Circle Nanopayments settlement

- **Objective:** settle paid run steps with idempotent telemetry and tx metadata.
- **Backend wiring:** `src/lib/payments/index.ts`, `src/lib/orchestrator/index.ts`, `supabase/functions/circle-settle/index.ts`, `payment_settlements`.
- **Required env:** `VITE_X402_INVOKER_URL`, `X402_INVOKER_PORT`, `X402_SIGNER_MODE`, plus Supabase core envs.
- **Signer mode contract:** `circle_managed` (default) requires `CIRCLE_API_KEY` + `CIRCLE_ENTITY_SECRET`; `raw_key` mode requires `X402_EVM_PRIVATE_KEY`.
- **Runtime behavior:** orchestrator execution updates `run_steps.payment_status`; settlement writes `payment_settlements` row keyed by `idempotency_key`.
- **Fallback semantics:** none for missing server env; returns explicit `missing_server_env` errors.
- **Shipped when:** real Circle settlement call replaces simulated tx hash generation and writes verifiable Arc tx refs.

### Rank 2 — x402 facilitator

- **Objective:** mandatory backend verification step after x402 paid call.
- **Backend wiring:** `services/x402-invoker/server.mjs` (`verifyFacilitator`).
- **Required env:** `X402_FACILITATOR_URL`.
- **Runtime behavior:** invoker startup fails if facilitator URL missing; paid calls fail as `verification_failed` when facilitator fails.
- **Fallback semantics:** no optional bypass in env-first mode.
- **Shipped when:** facilitator endpoint is production-connected and verification artifacts are persisted.

### Rank 3 — Circle Wallets

- **Objective:** provision and persist Circle-linked wallet identity per user.
- **Backend wiring:** `supabase/functions/wallet-provision/index.ts`, `user_wallet_providers`, `src/lib/wallet/circleBacked.ts`.
- **Required env:** `CIRCLE_API_KEY`, `CIRCLE_ENTITY_SECRET`, `VITE_WALLET_PROVIDER=circle_backed`.
- **Runtime behavior:** wallet provisioning function refuses to run without Circle creds; provider mode resolves invalid values to `circle_backed`.
- **Fallback semantics:** debit/credit remains compatibility-routed through existing wallet table until full ledger migration.
- **Shipped when:** wallet provisioning uses real Circle wallet APIs and source-of-truth balance migration is complete.

### Rank 4 — Gemini auditor + selector policy

- **Objective:** LLM remediation hints for failed audits and explainable TopK policy output.
- **Backend wiring:** `supabase/functions/gemini-audit/index.ts`, `src/lib/auditor/index.ts`, `src/lib/search/selectorPolicy.ts`.
- **Required env:** `GEMINI_API_KEY` (`GEMINI_MODEL` optional).
- **Runtime behavior:** gemini-audit returns hard config error if key missing; auditor persists remediation payload to `run_steps.audit_remediation`.
- **Fallback semantics:** no silent pass-through on missing key in env-first mode.
- **Shipped when:** Gemini path is stable in production with monitored error rates and adjudication quality gates.

### Rank 5 — Circle Gateway adapter

- **Objective:** backend normalized spendable balance feed with explicit freshness semantics.
- **Backend wiring:** `supabase/functions/gateway-balance/index.ts`, `gateway_balance_cache`.
- **Required env:** `CIRCLE_API_KEY`, `CIRCLE_ENTITY_SECRET` (and optional `GATEWAY_ENABLED` env override).
- **Runtime behavior:** returns `missing_gateway_env` if Circle creds absent; can be disabled by env override or DB feature flag.
- **Fallback semantics:** DB wallet-derived fallback path remains (`source: fallback_wallet`, `stale: true`) when live read is unavailable.
- **Shipped when:** live Gateway reads populate non-stale cache and fallback only triggers on transient errors.

### Rank 6 — Bridge/on-ramp backend

- **Objective:** server quote/initiation path for optional bridge-to-Arc flow under feature control.
- **Backend wiring:** `supabase/functions/bridge-onramp/index.ts`, `system_feature_flags`.
- **Required env:** `CIRCLE_API_KEY`, `CIRCLE_ENTITY_SECRET` (and optional `BRIDGE_ENABLED` env override).
- **Runtime behavior:** bridge endpoint returns `bridge_disabled` unless enabled in DB/override; validates amount payloads.
- **Fallback semantics:** bridge is optional and isolated from core run execution path.
- **Shipped when:** bridge function uses live bridge provider intents/receipts and final crediting logic is on verified completion.

---

## Related docs

- [`HACKATHON.md`](HACKATHON.md) — event requirements, tracks, and prizes.
- [`BOOTSTRAP.md`](BOOTSTRAP.md) — human-readable catalog; canonical JSON under `data/bootstrap/`.
- [`README.md`](README.md) — env vars, scripts (`bootstrap:*`, `embed-agents`, `x402-invoker`, `validate:env`).
