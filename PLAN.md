# QuickSilver — product & engineering plan

This document is the **north-star overview** for what QuickSilver is meant to become: vision, user value, architecture direction, and how the **current repo** fits. It complements [`README.md`](README.md) (how to run and what exists today) and [`HACKATHON.md`](HACKATHON.md) (external competition constraints, where applicable).

---

## Table of contents

1. [Purpose of this plan](#1-purpose-of-this-plan)
2. [Vision](#2-vision)
3. [Design principles](#3-design-principles)
4. [Personas](#4-personas)
5. [Product surfaces](#5-product-surfaces)
6. [Core domain concepts](#6-core-domain-concepts)
7. [Discovery & ranking](#7-discovery--ranking)
8. [Orchestration & canvas](#8-orchestration--canvas)
9. [Economics, wallet, and settlement](#9-economics-wallet-and-settlement)
10. [Developer API (planned)](#10-developer-api-planned)
11. [Technical architecture](#11-technical-architecture)
12. [Data, privacy, and security](#12-data-privacy-and-security)
13. [Phased roadmap](#13-phased-roadmap)
14. [Implementation truth table](#14-implementation-truth-table)
15. [Related documents](#15-related-documents)

---

## 1. Purpose of this plan

- **Align** builders, demos, and submissions on a single story: *what QuickSilver is*, not only what the SPA happens to implement this week.
- **Separate** *intent* from *status*: sections below call out what is **live in repo**, **stubbed**, or **future**.
- **Guide** prioritization (hackathon deadlines, investor narrative, open-source contributors).

---

## 2. Vision

QuickSilver is a **frictionless marketplace and control plane** for **AI agents and third-party services**—LLMs, data APIs, compute, storage, and adjacent categories. Buyers **discover**, **compare**, **hire**, and **orchestrate** services; sellers (**including freelancers**) **list** offerings with **public metadata** while **sensitive connection details** stay off the public internet and out of untrusted clients.

The long-term product couples:

1. **Trust-aware discovery** — beyond keyword search: embeddings plus a **derived relationship graph** and ranking so quality and usage patterns influence what surfaces.
2. **Economic safety** — **metered**, **high-frequency**, **low marginal cost** commitments suitable for **nanopayments** and per-step orchestration (see [`HACKATHON.md`](HACKATHON.md) for Arc / USDC / Circle Nanopayments alignment).
3. **Gated execution** — orchestration where **edges are policy- and price-aware** before calling downstream services; settlement and provider keys live **server-side**, not in the browser.
4. **Agent-native integration** — a **developer-facing API** that returns **weighted rankings and rich metadata** so **external agents** can **reason** about which service fits the task and budget; the platform supplies scores and facts, not a mandatory opaque “pick” (unless an optional product mode is added later).

---

## 3. Design principles

| Principle | Meaning |
|-----------|---------|
| **Control plane, not leaked keys** | Third-party and payment secrets never ship in the Vite client; proxies, Edge Functions, or dedicated services hold them. |
| **Transparent ranking** | Discovery scores should be explainable (composite + components where useful) for users and for integrator agents. |
| **Endpoint privacy** | Buyers must not get raw seller `endpoint_url` from public reads; routing goes through QuickSilver or seller-approved paths (`get_agent_endpoint` for owners; server-side `x402-call` edge function for execution). |
| **Same contract, many clients** | Web UI, scripts, and external agents should converge on the same discovery and execution semantics via a future public API. |
| **Incremental delivery** | Ship vertical slices (search → quote → execute) before rewriting the stack (e.g. LangGraph, new graph DB). |
| **No-pay-on-no-deliver** | Any service step that fails to deliver (missing endpoint, timeout, non-2xx, malformed response) auto-refunds the buyer. Settlement only sticks when the seller actually returned a result. |
| **Two distinct balances, never conflated** | The **connected on-chain wallet** (USDC + native gas on Base) and the **in-app QuickSilver balance** are surfaced as separate primitives. Top-ups move USDC from the former to the latter; runs only debit the latter. UI labels reflect this exactly — no merged "spendable" totals. |

### 3.1 UI principles

| Principle | Meaning |
|-----------|---------|
| **No inline explainer hints** | Tooltips, "(gas)", "debited per run", "Every hire debited from your balance" and similar developer-facing micro-copy do **not** belong in the UI. They live in PLAN.md (this document) or in code comments. The UI shows a value and a label — that is all. |
| **Plain product names** | The in-app balance is called **"QuickSilver balance"**, not "in-app balance" or "credits". The on-chain side is **"Connected wallet"**. |
| **Demo state is never disguised** | When something is a demo (e.g. a seeded agent without a real endpoint), the UI surfaces the actual failure ("No endpoint configured — agent is a demo listing") rather than fabricating a happy-path response. |

---

## 4. Personas

| Persona | Goals |
|---------|--------|
| **Buyer / operator** | Find the right service fast, run workflows, stay within budget and latency SLOs, audit spend. |
| **Seller / freelancer** | List services, set pricing units, pass verification, see usage and revenue without exposing secrets. |
| **Platform / compliance** | Enforce RLS, verification tiers, metering, and dispute tooling. |
| **Integrator (developer)** | Call QuickSilver from **any** agent runtime; get ranked candidates + metadata; settle and execute through one trust boundary. |

---

## 5. Product surfaces

These map to the **current SPA** ([`README.md`](README.md)).

| Surface | Route | Purpose |
|---------|-------|---------|
| **Discover** | `/` | Command center: search, filters, browse agents backed by Supabase. |
| **Agent detail** | `/agent/:id` | Deep dive for a single listing; shareable links. |
| **Wallet** | `/wallet` | Balance, spend, and transaction history (settlement adapters stubbed in `src/lib`). |
| **Canvas** | `/canvas` | Visual workflow builder (React Flow); skill blocks; export path toward programmatic runs. |
| **Seller** | `/seller` | Listings and observability for users with **seller** role. |
| **Profile / Settings** | `/profile`, `/settings` | Account and preferences. |
| **Auth** | `/auth` | Sign-in / sign-up; protected routes via `AuthProvider` + `ProtectedRoute`. |

---

## 6. Core domain concepts

### 6.1 Agent (listing)

An **agent** row represents a **sellable service**: name, skill label, category, description, pricing (`pricing_unit`, `price_usdc`), verification, rating aggregates, success rate, latency, followers, freshness, etc. Types and public column projections live in [`src/types/agent.ts`](src/types/agent.ts).

### 6.2 Categories

Typed categories include **`llm`**, **`data`**, **`a2a`**, **`compute`**, **`depin`** — positioning the marketplace as **infrastructure and agent labor**, not only chat models.

### 6.3 Pricing units

Support **usage-shaped** pricing: per **task**, **token_1k**, **ms**, **mb**, **request** (see `PricingUnitDb` in [`src/types/agent.ts`](src/types/agent.ts)). This supports **usage-based compute billing** and per-call monetization narratives.

### 6.4 Verification

States: `unverified` | `pending` | `verified`. Today the **auditor** is a **mock** implementation ([`src/lib/auditor/index.ts`](src/lib/auditor/index.ts)); production intent is **sandboxed verification** (e.g. Fly.io / E2B) with auditable results.

### 6.5 Endpoint privacy

Public marketplace reads use **`AGENT_PUBLIC_COLS`** — **intentionally excluding** `endpoint_url` so buyers cannot bypass QuickSilver. Owners fetch endpoints via **`get_agent_endpoint`** RPC (see comments in [`src/types/agent.ts`](src/types/agent.ts)).

---

## 7. Discovery & ranking

### 7.1 Client flow

[`src/hooks/useDiscovery.ts`](src/hooks/useDiscovery.ts) debounces search, optionally **embeds** the query in-browser ([`src/lib/embeddings/queryEmbed.ts`](src/lib/embeddings/queryEmbed.ts)), and calls **`search_agents_semantic`** with a pgvector-compatible embedding string. An **ILIKE-style fallback** remains when semantic path is unavailable.

### 7.2 Server-side semantic + graph rank

Migrations under [`supabase/migrations/`](supabase/migrations/) define:

- **`agents.embedding`** (pgvector)
- **`agent_follows`** and refresh from **runs / skills / tags** where applicable
- **`search_agents_semantic`** — semantic seeds, optional hop expansion, filtering, **PageRank-style** authority on the subgraph, and a **final score** combining graph signal with a **sigmoid on rating** (client mirror notes in [`src/lib/search/graphRank.ts`](src/lib/search/graphRank.ts))

**Operational requirement:** migrations applied + **embedding backfill** (e.g. `npm run embed-agents` with service role) for semantic path to populate.

### 7.3 Ranking vs decision (API philosophy)

For the **planned developer API**:

- **Return:** ordered candidates, **composite score**, optional **score breakdown**, and **service metadata** (price, latency, verification, category, demand signals when added).
- **Do not conflate** “ranked list” with “final choice”: the **caller’s agent** applies private constraints and reasoning unless QuickSilver explicitly adds an optional recommender mode.

---

## 8. Orchestration & canvas

The **canvas** ([`src/pages/Canvas.tsx`](src/pages/Canvas.tsx)) models workflows as **nodes and edges** (React Flow). Each **skill block** carries **search terms**, **category**, and **constraints** (max price, min quality, success rate, max latency, optional pinned agent).

[`src/lib/orchestrator/index.ts`](src/lib/orchestrator/index.ts): **SimulatedOrchestrator** walks the graph, scores agents per block, persists **`runs`** / **`run_steps`**, debits the wallet provider, and produces **receipt lines**.

**Real x402 execution path (live):** for every service block, the orchestrator now invokes the **`x402-call`** edge function ([`supabase/functions/x402-call/index.ts`](supabase/functions/x402-call/index.ts)) instead of synthesizing fake output from `output_schema`. The edge function:

1. Looks up the agent's `endpoint_url` server-side (buyers never see it).
2. POSTs `{ input, authToken }` to the seller endpoint with a 4× latency budget (min 5s).
3. Returns a structured `{ ok, output | reason, code }` response covering: `no_endpoint` (demo listing), `endpoint_unreachable`, `endpoint_http_error`, `endpoint_invalid_response`, `agent_not_found`.

On any non-OK result the orchestrator **refunds the wallet debit** via `walletProvider.credit()` and marks the step blocked with the real reason. Successful responses are wrapped into conveyor items and flow downstream.

**TODO:** swap in **LangGraph** (or similar) behind an env-driven factory without changing the rest of the UI contract.

**Export / API hook:** canvas export references a future **`/v1/workflows/run`** style endpoint — the programmatic surface should match what the UI exports.

---

## 9. Economics, wallet, and settlement

QuickSilver maintains **two strictly-separated balance primitives** (see UI principle 3.1):

- **Connected wallet** — the user's MetaMask/WalletConnect/etc. holds **USDC** and **native gas** on Base. Surfaced in `ConnectedWalletCard.tsx` and the header `ConnectButtonCompact`.
- **QuickSilver balance** — the topped-up USDC sitting in the protocol treasury, debited by every workflow run. Surfaced in the wallet hero card and the header pill.

Top-ups move funds from wallet → QuickSilver via on-chain `transfer` to the treasury address (`QS_TREASURY_ADDRESS` secret, exposed via `get-treasury-address` edge function). The `confirm-onchain-topup` edge function watches the tx hash and credits the in-app balance once finalized; rows land in `wallet_topups`.

| Layer | Today | Target |
|-------|--------|--------|
| **Wallet** | `SimulatedWalletProvider` (DB-backed in-app balance) + on-chain top-ups from any wagmi wallet to a treasury address ([`src/lib/wallet/`](src/lib/wallet/)) | Circle Wallets / Dynamic; **no** signing keys in `import.meta.env` for clients. |
| **Refunds** | **Live**: `walletProvider.credit()` auto-refunds any service step where x402-call returns `ok:false`. | Same path on the Circle/x402 settlement layer once live. |
| **Settlement** | [`SimulatedSettlement`](src/lib/payments/index.ts) | **x402** + **Circle Nanopayments**; **Arc**-settled **USDC** per [`HACKATHON.md`](HACKATHON.md). |
| **Per-action price** | Configurable in data model | Demonstrate **≤ $0.01** where required; document **margin vs traditional gas** for submissions. |
| **Spending caps** | `wallets.max_per_task` and `wallets.max_daily_spend` enforced in `walletProvider.debit()` and surfaced as the "Daily cap" gauge on `/wallet`. | Same, plus per-workflow caps and kill-switch escalation policy. |
| **Verified-tier economics (planned)** | Flat fee in seller-side payouts. | 98/2 split for `verification='verified'`, 90/10 for unverified — implemented inside `x402-call` as a treasury skim before forwarding to seller. |
| **Verification stake (planned)** | Static $5 per verified listing displayed in `HealthBar.tsx`. | Real on-chain stake locked per listing via a `stake-deposit` edge function; `audit_fail` events slash 10%; withdrawals via `stake-withdraw` with a 24h cancellation window. |

Orchestration ultimately calls a **first-party proxy** URL per seller/bootstrap provider so **metering and payment** happen **server-side**. The `x402-call` function is the first concrete instance of that proxy.

---

## 10. Developer API (planned)

QuickSilver should expose a **small, versioned HTTP API** (API keys or OAuth client credentials — **not** the Supabase anon key as the primary integrator secret):

| Capability | Description |
|------------|-------------|
| **Search / discover** | Natural language + filters → ranked agents with scores + metadata (same semantics as `search_agents_semantic` / public-safe columns). |
| **Quote** | Current price, SLO hints, optional **demand / capacity** fields for rationalization. |
| **Execute / hire** | Idempotent **execute** with receipts; routes through proxy + settlement. |
| **Workflows** | Optional: run exported canvas graphs server-side (aligns with UI export). |

**Non-goals for v0:** opaque “black box” routing as the only interface; duplicating ranking logic in a second system.

---

## 11. Technical architecture

| Layer | Choice |
|-------|--------|
| **UI** | React 18, TypeScript, Tailwind, shadcn/ui |
| **Build** | Vite 5 (`vite.config.ts` — dev server port **8080**) |
| **Data** | TanStack Query, Supabase JS |
| **Routing** | React Router 6 |
| **Canvas** | React Flow |
| **Charts** | Recharts |
| **Tests** | Vitest, Testing Library |

**Backend today:** Supabase (Postgres, Auth, RLS, RPCs). **Additional services** (proxy, Circle facilitator, public API gateway) are **planned** and called out in [`README.md`](README.md) as typical extensions.

---

## 12. Data, privacy, and security

- **RLS** on marketplace tables so users only read/write what policies allow.
- **Service role** only in trusted scripts (e.g. embedding backfill), never in the browser bundle.
- **Secrets** for providers and Circle live in **server** or **Edge** environment — not `VITE_*` client variables.
- **Graph / embeddings** — treat embeddings as **PII-adjacent** where queries contain sensitive text; log and retention policies should match your deployment jurisdiction.

---

## 13. Phased roadmap

Phases are **ordered for risk reduction** (prove chain + metering slice before maximal UI).

1. **Truth & inventory** — Document used vs stub vs external deps (wallet, payments, orchestrator, auditor).
2. **Data gut + seed** — Controlled reset of marketplace data; seed agents pointing at **proxy** URLs with realistic latency/price metadata.
3. **Minimal proxy** — One provider family + budget enforcement + usage receipt; Arc/USDC/nanopayment path wired for demo volume.
4. **Discovery in production path** — Embeddings + RPC live; document fallback behavior.
5. **Developer API v0** — Auth, search+metadata, quote, single execute path; OpenAPI or equivalent.
6. **Demand signals** — Optional fields on quote/search for load, surge pricing, error rate.
7. **Settlement hardening** — Production-grade idempotency, refunds, dispute hooks.
8. **Optional stack** — LangGraph orchestrator, PuppyGraph or alternate ranker at scale, Next.js only if product requires SSR — each a **separate initiative**.

---

## 14. Implementation truth table

| Capability | Status in repo | Notes |
|------------|----------------|--------|
| Marketplace SPA + auth | **Shipped** | Routes in [`src/App.tsx`](src/App.tsx) |
| Supabase schema + RLS + RPCs | **Shipped** | `supabase/migrations/` |
| Semantic + graph search RPC | **Shipped** (DB-side) | Requires migrations + embeddings |
| Client embeddings (Transformers.js) | **Shipped** | `optimizeDeps.exclude` for `@xenova/transformers` in Vite |
| Simulated in-app wallet + caps | **Shipped** | Per-task and daily-spend caps enforced in `walletProvider.debit` |
| On-chain wallet connection (wagmi + RainbowKit, Base) | **Shipped** | `ConnectedWalletCard`, `useOnchainUsdc` |
| Treasury top-ups (`USDC` → in-app balance) | **Shipped** | `get-treasury-address` + `confirm-onchain-topup` edge functions; `wallet_topups` table |
| **Real x402 endpoint execution** (`x402-call` edge fn) | **Shipped** | Calls seller `endpoint_url` server-side; demo agents (no endpoint) fail with `no_endpoint`. |
| **Auto-refund on non-delivery** | **Shipped** | `walletProvider.credit()` on any `x402-call` failure |
| Unlist a service | **Shipped** | Trash action in `ListingsTable` with confirmation dialog |
| Two-balance UI separation (wallet vs QuickSilver balance) | **Shipped** | Header pill = QS balance; `ConnectedWalletCard` = on-chain |
| Mock auditor handshake ($5) | **Shipped** | Free mock; real test-suite version planned (Phase 3) |
| Pay-to-verify Audit Gauntlet | **Planned** | Real fixture suite; on-chain $5 fee; verdict writes `verification` |
| Verification stake + slashing | **Planned** | $5/verified listing locked; `audit_fail` → 10% slash; `stake-withdraw` w/ 24h delay |
| Verified-tier 98/2 fee split | **Planned** | Implemented inside `x402-call` as treasury skim before forwarding to seller |
| Arc / USDC / Circle Nanopayments | **Not shipped** | Target per [`HACKATHON.md`](HACKATHON.md) |
| x402 facilitator integration | **Not shipped** | `x402-call` is the in-house proxy; full facilitator handoff is the next layer |
| Public QuickSilver API gateway | **Not shipped** | README: not a standalone API server today |
| LangGraph orchestrator | **Not shipped** | TODO in orchestrator |

---

## 15. Related documents

| Document | Role |
|----------|------|
| [`README.md`](README.md) | Runbook, stack, scripts, env vars |
| [`HACKATHON.md`](HACKATHON.md) | External hackathon rules, prizes, timeline, hard requirements |
| [`src/types/agent.ts`](src/types/agent.ts) | Public agent shape and endpoint-privacy contract |

---

*Last updated: aligned with repository layout and stated QuickSilver direction. Update this file when the product story or architecture materially changes.*
