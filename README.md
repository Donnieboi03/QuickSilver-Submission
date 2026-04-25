![Logo](QuickSilver_long_Longo.png)

**QuickSilver** is **Liquid Mercury**—an AI agent marketplace where you can discover services, dig into agent details, manage spending, and wire workflows together on a canvas, with seller tooling when you list your own agents.

---

## Purpose

| Question | Answer |
|----------|--------|
| **What is this repo?** | The QuickSilver marketplace app: routing, discovery UI, canvas orchestration, wallet/seller dashboards, Supabase integration, and client `src/lib` modules for orchestration, auditing, payments/settlement adapters, and discovery scoring. |
| **What is it not?** | It is not a large monolithic API server. Most persistence and auth live in **Supabase** (Postgres, RLS, **Edge Functions** under [`supabase/functions/`](supabase/functions/)). Paid HTTP to external agents is handled by a dedicated **Node** service: [`services/x402-invoker/`](services/x402-invoker/). |
| **Who is it for?** | Developers running or extending QuickSilver locally, and contributors working on UX, client behavior, and backend wiring (migrations, Edge Functions, invoker). |

---

## Features (by area)

Each route is a **place in the product**—what you see and do there—without needing to know how it is wired.

- **Discover (`/`)** — Your home base: search the marketplace, browse shelves (recommended, fresh, and similar), and skim categories. With catalog data and embeddings in place, discovery can feel smarter—similar agents and rankings improve as you run the bootstrap and embedding steps later in this README.
- **Agent detail (`/agent/:id`)** — Open one agent like a product page: what it does, how it is priced, schemas, and sample output—easy to share with a link.
- **Wallet (`/wallet`)** — See how much you can spend, what you have spent, and guardrails like daily limits. You can run in a **demo-style** mode with balances that stay inside the app, or turn on **Circle-backed** reads so spendable balance can reflect server-side wallet and gateway data while day-to-day debits still follow the app’s existing wallet flow (details under **Environment variables**).
- **Canvas (`/canvas`)** — A **visual workflow**: drag blocks, connect them, and run a chain of steps—think “n8n-style” composition for agents. When paid external services are configured, runs can pay per call and retry after payment; the app also keeps a readable trace of **what was chosen** and **whether payment settled** for each step.
- **Seller (`/seller`)** — For people listing agents: health, revenue-flavored views, and observability so you can tell how your listings are doing.
- **Profile / Settings** — Your account and how the app behaves for you.
- **Auth (`/auth`)** — Sign in or create an account; the main marketplace routes stay behind login so browsing and runs are tied to a real user session.

---

## Tech stack

| Layer | Choice |
|-------|--------|
| UI | React 18, TypeScript, Tailwind CSS, shadcn/ui (Radix primitives) |
| Build | Vite 5, `@vitejs/plugin-react-swc` |
| Data | TanStack Query, `@supabase/supabase-js` |
| Routing | React Router 6 |
| Charts / canvas | Recharts, React Flow (`reactflow`) |
| Tests | Vitest, Testing Library |
| x402 / EVM (invoker + signing experiments) | `@x402/fetch`, `@x402/evm`, **viem** |
| Circle (DCW / treasury scripts) | `@circle-fin/developer-controlled-wallets` (see root `init-treasury.js` and Edge Functions) |

---

## Architecture at a glance

```mermaid
flowchart LR
  subgraph client [Browser_SPA]
    SPA[Vite_React]
  end
  subgraph supa [Supabase]
    DB[(Postgres_RLS)]
    Fn[Edge_Functions]
  end
  Invoker[x402_invoker_Node]
  Fac[Facilitator_HTTP]
  Up[Metered_upstream_API]

  SPA --> DB
  SPA --> Fn
  SPA --> Invoker
  Invoker --> Up
  Invoker --> Fac
```

---

## Repository layout

| Path | Role |
|------|------|
| `src/` | Application code: `pages/`, `components/`, `hooks/`, `contexts/`, `integrations/supabase/`, `lib/` — **orchestrator**, **shadow auditor**, **payments / settlement adapters**, **wallet providers**, **search / selector policy**, **embeddings helpers**. |
| `data/bootstrap/` | Canonical machine-readable catalog: `agents.json` (see [`BOOTSTRAP.md`](BOOTSTRAP.md)). |
| `scripts/` | Tooling: `embed-agents.mjs`, `validate-env-integrations.mjs`, `generate-bootstrap-json.mjs`, `seed-bootstrap-agents.mjs`, `probe-bootstrap-endpoints.mjs`, [`scripts/sql/gut-marketplace.sql`](scripts/sql/gut-marketplace.sql). |
| `services/x402-invoker/` | Node service: buyer-authenticated **`POST /invoke`** (x402 paid fetch) and **`POST /settle`** (settlement helper used with JWT). Requires facilitator verification at runtime. |
| `services/semantic-embed/` | Optional **Python** FastAPI: query/batch MiniLM embeddings for discovery (`VITE_SEMANTIC_EMBED_URL`). See [`services/semantic-embed/README.md`](services/semantic-embed/README.md) and [`BENCHMARKS.md`](services/semantic-embed/BENCHMARKS.md). |
| `public/` | Static assets served as-is: **`brand/`** (PNG wordmark + tab icon), **`favicon.svg`**, **`favicon.ico`**, `robots.txt`, **`placeholder.svg`** (fallback image graphic). |
| `supabase/` | Supabase config, **SQL migrations**, and **`functions/`** Edge Functions (integrations, x402 helpers, treasury). |
| `index.html` | HTML shell, meta tags, and favicon `<link>` entries. |

---

## Prerequisites

- **Node.js 18+** (for `npm`) *or* [Bun](https://bun.sh/) (optional; `bun.lockb` is provided).

---

## Environment variables

Copy the example file and fill in values from your Supabase project (Settings → API):

```bash
cp .env.example .env
```

The **authoritative list and rank groupings** are in [`.env.example`](.env.example). After editing `.env`, run:

```bash
npm run validate:env
```

| Variable | Purpose |
|----------|---------|
| `VITE_SUPABASE_URL` | Supabase project URL (exposed to the browser). |
| `VITE_SUPABASE_PUBLISHABLE_KEY` | Supabase anon / publishable key (safe for client use with RLS). |
| `SUPABASE_SERVICE_ROLE_KEY` | **Server-only**: invoker, seed/embed scripts, Edge Functions secrets—**never** expose as `VITE_*` or ship to the browser. |
| `VITE_X402_INVOKER_URL` | Base URL of the Node x402 invoker (e.g. `http://127.0.0.1:8788`). Needed for orchestrator paid calls and [`CircleSettlementAdapter`](src/lib/payments/index.ts) when settling via invoker. |
| `VITE_WALLET_PROVIDER` | `circle_backed` (default) or `simulated` — selects wallet implementation ([`src/lib/wallet/index.ts`](src/lib/wallet/index.ts)). In **`circle_backed`**, spendable USDC shown for hires/runs is the **minimum** of the Circle Gateway readout (when not `fallback_wallet`) and your **`wallets` ledger**, so debits never succeed on a number larger than the DB can deduct ([`src/lib/wallet/effectiveBalance.ts`](src/lib/wallet/effectiveBalance.ts)). |
| `X402_INVOKER_PORT` | Port for `npm run x402-invoker` (default **8788**). |
| `X402_FACILITATOR_URL` | **Required** for invoker startup: HTTP endpoint used to verify x402 payment artifacts before a successful `/invoke` response. |
| `X402_SIGNER_MODE` | `circle_managed` (default) or `raw_key`. |
| `CIRCLE_API_KEY` / `CIRCLE_ENTITY_SECRET` | Required for **`circle_managed`** signing (derived key material in invoker) and for Circle-related Edge Functions. |
| `X402_EVM_PRIVATE_KEY` | Required **only** when `X402_SIGNER_MODE=raw_key` (direct buyer key for `ExactEvmScheme`). |
| `GEMINI_API_KEY` / `GEMINI_MODEL` | Edge function **`gemini-audit`** and shadow-audit escalation — **server / Edge only**; do not prefix with `VITE_`. |
| `VITE_SEMANTIC_EMBED_URL` | Optional. Base URL for the Python **semantic-embed** API (`GET /health`, `POST /v1/embed`). Example: `http://127.0.0.1:8099`, or same-origin dev **`http://localhost:8080/api/semantic-embed`** when the Vite proxy and `npm run semantic-embed` are running. Unset = in-browser MiniLM only. |
| `VITE_SEMANTIC_EMBED_API_KEY` | Optional Bearer for the Python API when `SEMANTIC_EMBED_API_KEY` is set server-side — **exposed in the client bundle**; local dev only. |

Vite only exposes variables prefixed with `VITE_`.

### Cursor backend integrations (ranks 1–6)

Backend/protocol work is split from pure UI. Notable Edge Functions and tables:

- **Settlement + telemetry:** `circle-settle` and `payment_settlements` (idempotency via `run_step_id`, `idempotency_key`).
- **x402 facilitator semantics:** invoker verifies via `X402_FACILITATOR_URL` and returns normalized failure kinds (e.g. `payment_failed`, `verification_failed`, `upstream_failed`, settlement-related paths).
- **Circle wallet provisioning:** `wallet-provision` + `user_wallet_providers`.
- **Gateway balance adapter:** `gateway-balance` + `gateway_balance_cache`.
- **Bridge / on-ramp scaffolding:** `bridge-onramp` + `system_feature_flags` (and optional `BRIDGE_ENABLED` / `GATEWAY_ENABLED` overrides in `.env.example`).
- **Gemini audit escalation:** `gemini-audit` (shadow auditor remediation in [`src/lib/auditor/index.ts`](src/lib/auditor/index.ts)).

**Also present:** `x402-call` (template invoke from Edge), `confirm-onchain-topup`, `get-treasury-address`, `infer-agent-schema` — see each function’s `index.ts` for behavior and env guards.

For rank-by-rank narrative and hackathon alignment, see **[INTEGRATIONS.md](INTEGRATIONS.md)** (if a section disagrees with code, **prefer the code**).

### Bootstrap catalog (120 agents)

1. Apply migrations (includes `agents.bootstrap_block_id`, `is_catalog_seed`, `invoke_template`, probe columns, integration tables).
2. **Optional and destructive:** clear old marketplace rows with [`scripts/sql/gut-marketplace.sql`](scripts/sql/gut-marketplace.sql) in the SQL editor (review before running).
3. `npm run bootstrap:json` — regenerate [`data/bootstrap/agents.json`](data/bootstrap/agents.json) from [`BOOTSTRAP.md`](BOOTSTRAP.md).
4. `npm run bootstrap:seed` — upsert agents + `agent_skills` (requires `SUPABASE_SERVICE_ROLE_KEY` in `.env`).
5. `npm run embed-agents:py` (preferred when Python deps installed) or `npm run embed-agents` — embeddings + `refresh_agent_follows`.
6. `npm run bootstrap:probe` — writes probe reports under `reports/` (gitignored by default).

**Semantic embed (optional):** start `npm run semantic-embed` in another terminal, set `VITE_SEMANTIC_EMBED_URL` (see [`.env.example`](.env.example)), then record before/after speeds in [`services/semantic-embed/BENCHMARKS.md`](services/semantic-embed/BENCHMARKS.md). If improvements do not meet the documented gates, revert this integration.

Paid x402 round-trips need a **reachable metered upstream**, a **running invoker** (`npm run x402-invoker`), **`VITE_X402_INVOKER_URL`** in `.env`, and an **on-chain-funded** signing account for the networks your endpoints use (whether from `raw_key` or the `circle_managed` derived signing material). Run **`npm run validate:env`** before local execution.

---

## Getting started

1. **Install dependencies** (use one package manager consistently):

   ```bash
   npm ci
   ```

   or

   ```bash
   bun install
   ```

2. **Configure `.env`** from [`.env.example`](.env.example) and run **`npm run validate:env`**.

3. **Run the dev server**:

   ```bash
   npm run dev
   ```

   Default dev URL: **http://localhost:8080** (see `vite.config.ts`).

4. **Apply database migrations** when you use Supabase locally or remotely (see Supabase CLI docs for `supabase db push` / linked projects).

### Full-stack local dev (optional)

When exercising **paid agent calls** or **invoker settlement**:

1. Copy and fill [`.env.example`](.env.example) → `.env`.
2. `npm run validate:env`
3. Terminal A: `npm run dev`
4. Terminal B: `npm run x402-invoker` (listens on `X402_INVOKER_PORT`, default **8788**)
5. Optional Terminal C: `npm run semantic-embed` (Python on **8099**); set `VITE_SEMANTIC_EMBED_URL` to `http://127.0.0.1:8099` or `http://localhost:8080/api/semantic-embed` for same-origin proxying.
6. Keep **`SUPABASE_SERVICE_ROLE_KEY`** only in server/script/invoker environments—**not** in client bundles.

---

## Scripts

| Command | Description |
|---------|-------------|
| `npm run dev` | Start Vite dev server |
| `npm run build` | Production build to `dist/` |
| `npm run build:dev` | Vite build in development mode |
| `npm run preview` | Serve the production build locally |
| `npm run lint` | Run ESLint |
| `npm run test` | Run Vitest once |
| `npm run test:watch` | Run Vitest in watch mode |
| `npm run bootstrap:json` | Regenerate `data/bootstrap/agents.json` from `BOOTSTRAP.md` |
| `npm run bootstrap:seed` | Upsert catalog agents + skills (service role) |
| `npm run bootstrap:probe` | Probe catalog URLs → `reports/bootstrap-probe.*` |
| `npm run embed-agents` | Backfill `agents.embedding` (Node + Xenova) and refresh graph edges |
| `npm run embed-agents:py` | Same backfill via Python (`services/semantic-embed`) — preferred for large catalogs |
| `npm run semantic-embed` | Start Python FastAPI semantic-embed on port **8099** |
| `npm run benchmark:semantic-embed` | Compare embed latency (`--mode browser` \| `python` \| `both`) — see `services/semantic-embed/BENCHMARKS.md` |
| `npm run x402-invoker` | Start Node x402 invoker on `X402_INVOKER_PORT` (default 8788) |
| `npm run validate:env` | Validate required env keys for ranks 1–6 backend wiring |

Other npm scripts live in [`package.json`](package.json).

---

## Related documentation

- **[INTEGRATIONS.md](INTEGRATIONS.md)** — Ranks 1–6, what is shipped vs partial, and product differentiators (GraphRAG, auditing, canvas).
- **[HACKATHON.md](HACKATHON.md)** — Brief and judging context.
- **[BOOTSTRAP.md](BOOTSTRAP.md)** — Human-readable bootstrap catalog source before `agents.json`.

---

## Lockfiles

Both **`package-lock.json`** (npm) and **`bun.lockb`** (Bun) are committed. Pick **one** primary tool for CI and day-to-day installs so dependency trees do not drift.

---

## Icons and placeholders

The browser tab icon is **`public/brand/quicksilver-short.png`**, referenced from `index.html` (see also [`src/lib/brand.ts`](src/lib/brand.ts)). Legacy **`favicon.svg`** / **`favicon.ico`** remain under `public/` for tooling that expects them. **`placeholder.svg`** is a neutral QuickSilver-styled graphic for missing images, not a third-party brand mark.
