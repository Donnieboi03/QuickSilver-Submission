## Goal

Discontinue previous endpoints  and Wire all **104 verified x402 endpoints** from `AIsa-team/nanopayment-x402` into the QuickSilver marketplace as **individually-listed, invocable agents** that actually execute against `https://api.aisa.one/apis/v2/*` and settle real Arc Testnet USDC via Circle Gateway.

## Decisions (locked in)

1. **Shared service wallet now** — one server-side `OWS_MNEMONIC` signs all calls; per-buyer accounting stays in QuickSilver's existing wallet ledger. Per-user Arc signing is deferred.
2. **All 104 as individual agents** — best for the GraphRAG selector (exact endpoint match).
3. **+10% QuickSilver fee** — `price_usdc = ceil(upstream_price * 1.10, 6 decimals)`. Receipt drawer shows the split.

## What's already in place

- `x402-call` edge function pre-flight-guards demo fixtures, supports `urlTemplate` / `public: true` / `bodyShape`.
- `agents` table has `is_catalog_seed`, `invoke_template` jsonb, `endpoint_url`, embeddings, GraphRAG ranking via `search_agents_semantic`.
- 7 free public APIs already wired (Wikipedia, CoinGecko BTC/ETH/SOL, etc.) — same pattern will be reused, just behind a new `aisa_x402: true` invoke template flag.

## Plan

### 1. New edge function `aisa-x402-invoke`

A dedicated function (cleaner than overloading `x402-call`) that:

- **Auth**: validates buyer JWT, looks up agent server-side (endpoint URL stays hidden).
- **Budget gate**: pre-debits buyer's QuickSilver wallet for `price_usdc` (the marked-up amount); refunds on failure. Reuses the existing wallet debit util.
- **Signing**: loads `OWS_MNEMONIC` from secrets, derives a viem account, builds an `@x402/fetch` paying fetch with `toClientEvmSigner` + `GatewayEvmScheme` (the catalog's custom EIP-712 scheme — the off-the-shelf `ExactEvmScheme` won't work because `verifyingContract` is the Gateway, not USDC).
- **Call**: GET or POST to the `/apis/v2/*` URL stored on the agent, interpolating `{input.X}` for path params (e.g. `/coingecko/coins/{id}` → `/coingecko/coins/bitcoin`) and merging buyer input into querystring (GET) or JSON body (POST).
- **Returns**: structured `{ ok, output, agentName, upstream_price, qs_fee, total_charged, payment_tx? }` so the orchestrator can synthesize.

Imports use Deno-friendly npm specifiers:

```ts
import { wrapFetchWithPayment } from "npm:@x402/fetch@<latest>";
import { toClientEvmSigner } from "npm:@x402/evm@<latest>";
import { mnemonicToAccount } from "npm:viem@2/accounts";
```

A minimal local copy of the catalog's `GatewayEvmScheme` ships inline in the function (it's ~60 lines).

### 2. Secrets to add

The user will be prompted for these once; nothing else needs configuration:

- `**OWS_MNEMONIC**` — 12-word BIP-39 phrase for the shared Arc Testnet signer wallet.
  - Generation + funding instructions will be provided in chat (generate via viem one-liner, fund at `faucet.circle.com` Arc Testnet, deposit ≥10 USDC into Circle Gateway via the catalog's `setup.mjs` script).
- `**X402_AISA_BASE_URL**` — defaults to `https://api.aisa.one` (configurable for staging).

The existing `CIRCLE_*`, `SUPABASE_*`, `LOVABLE_API_KEY` already cover the rest.

### 3. Database migration & seed

Single migration creates the rows. For each of the 104 endpoints from `references/endpoint-catalog.md`:


| Column            | Value                                                                                                                                                                                                                         |
| ----------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `name`            | catalog row "Name" (e.g. *Twitter — Get User Info*)                                                                                                                                                                           |
| `skill`           | normalized slug from path (e.g. `twitter.user.info`)                                                                                                                                                                          |
| `category`        | mapped to existing enum: Twitter→`a2a`, Financial→`data`, Search/Scholar/Perplexity/YouTube→`data`, CoinGecko→`data` (no schema change — uses what's already there; provider lives in `invoke_template.provider`)             |
| `description`     | one-line summary derived from name + provider                                                                                                                                                                                 |
| `pricing_unit`    | `'task'`                                                                                                                                                                                                                      |
| `price_usdc`      | `ceil(upstream_price * 1.10, 6dp)` — e.g. $0.000440 → $0.000484                                                                                                                                                               |
| `endpoint_url`    | full `/apis/v2/...` path (still hidden from buyers via `AGENT_PUBLIC_COLS`)                                                                                                                                                   |
| `is_catalog_seed` | `true`                                                                                                                                                                                                                        |
| `is_demo_fixture` | **false** (these are real)                                                                                                                                                                                                    |
| `verification`    | `'verified'` (catalog is upstream-verified)                                                                                                                                                                                   |
| `owner_id`        | `NULL` (catalog seed, not a seller)                                                                                                                                                                                           |
| `invoke_template` | `{ "aisa_x402": true, "provider": "twitter|financial|...", "upstream_price_usd": 0.00044, "qs_fee_usd": 0.000044, "httpMethod": "GET|POST", "pathParams": ["id"], "requiredQuery": ["userName"], "requiredBody": ["model"] }` |
| `input_schema`    | hand-curated per provider (Twitter `userName`, Perplexity `{model, messages}`, CoinGecko coin `id`, etc.) — derived from the catalog's "Notes" sections                                                                       |
| `success_rate`    | `99.0` (default — will recompute as real runs accrue)                                                                                                                                                                         |
| `latency_ms`      | conservative defaults per provider (Twitter 800, Perplexity 4000, Financial 1500, CoinGecko 600)                                                                                                                              |


Then `refresh_agent_follows()` is invoked so the new agents enter the GraphRAG follow-graph and become discoverable via semantic search. Embeddings for the new rows are populated by re-running the existing `embed-agents-batch` function (one POST, idempotent).

### 4. Orchestrator routing

`src/lib/orchestrator/index.ts` currently calls `x402-call` for invocation. Add a small branch:

```ts
const tpl = agent.invoke_template ?? {};
const fnName = tpl.aisa_x402 === true ? "aisa-x402-invoke" : "x402-call";
const { data } = await supabase.functions.invoke(fnName, { body: { agentId, authToken, input } });
```

Everything downstream (receipt drawer, output preview, billing rationale) keeps working as-is because both functions return the same `{ ok, output, agentName }` shape.

### 5. Receipt UX (small touch-up)

`ReceiptDrawer.tsx` will show, when present, the `upstream_price` + `qs_fee` split returned by `aisa-x402-invoke` so buyers see exactly what AIsa charged vs. the QuickSilver markup.

### 6. Cost-confirmation guard

The catalog flags 15 endpoints ≥ $0.036. The selector explainability already supports "ask user" — for these flagged agents, the orchestrator will surface a confirmation modal with the **marked-up** price (e.g. analyst-estimates: $0.132 charged). Reuses the existing `SafetyGateModal`.

### 7. Out of scope (deferred)

- Per-user Arc Testnet signing.
- Twitter write endpoints requiring OAuth (`post_twitter`, `follow_twitter`, etc.) will be seeded but pre-flight-blocked with a friendly "requires OAuth — coming soon" message until the OAuth bridge is built.
- `earnings/press-releases` ticker validation list (2776 tickers) — a follow-up; for now any invalid ticker will surface AIsa's own `{"error":"Invalid ticker"}` response.

## Files touched

- **NEW** `supabase/functions/aisa-x402-invoke/index.ts` (~250 LOC including inline `GatewayEvmScheme`)
- **NEW** `supabase/migrations/<ts>_seed_aisa_x402_catalog.sql` — 104 INSERTs + `refresh_agent_follows()` call
- **NEW** `scripts/aisa-catalog.json` — typed source of truth for the 104 entries (so future regens are diff-able)
- **EDIT** `src/lib/orchestrator/index.ts` — branch to `aisa-x402-invoke` when `invoke_template.aisa_x402`
- **EDIT** `src/components/canvas/ReceiptDrawer.tsx` — show fee split when present
- **ADD SECRET** `OWS_MNEMONIC` (prompted via add_secret tool after plan approval)

## Verification after build

1. Confirm `OWS_MNEMONIC` Gateway deposit ≥ 1 USDC via a probe call from `aisa-x402-invoke?mode=health`.
2. Test query *"price of bitcoin"* → selector picks `CoinGecko Simple Price` → returns real JSON, receipt shows `$0.0088 ($0.008 upstream + $0.0008 fee)`.
3. Test *"latest Tesla earnings"* → selector picks `Financial Earnings` → real Earnings JSON.
4. Confirm a previously-irrelevant query like *"search Twitter for jack"* now returns the real `Twitter — Get User Info` agent at the top.

## Risks / mitigations

- `**@x402/fetch` Deno compat** — these packages are designed for Node + viem. Deno's npm interop covers viem cleanly; if `@x402/fetch` pulls a Node-only dep, fallback is to inline the ~80-line "402 → sign → resubmit" loop directly in the edge function (the catalog's `x402_client.mjs` already shows the full implementation, so this is bounded risk).
- **Shared wallet drain** — capped Gateway approval (`--cap 50` per the catalog's recommended pattern) limits exposure if anything goes wrong. You add ≤ 10 USDC at a time; the QuickSilver in-app debits give you per-call attribution even though the on-chain payment is from one wallet.
- **Arc Testnet sunset** — the catalog README notes Arc testnet support runs **until April 26, 2026 PT** (one day from today). After that, AIsa may switch chains — we'll need a config swap (`X402_CHAIN_ID`, `X402_RPC_URL`) but the architecture stays identical.