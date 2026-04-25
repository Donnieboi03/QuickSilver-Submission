# QuickSilver `semantic-embed` (Python)

Fast **MiniLM L6 v2** (384-d, L2-normalized) embeddings compatible with `search_agents_semantic` and [`scripts/embed-agents.mjs`](../../scripts/embed-agents.mjs).

## Setup

From repo root:

```bash
cd services/semantic-embed
python3 -m venv .venv
source .venv/bin/activate   # Windows: .venv\Scripts\activate
pip install -r requirements.txt
```

## Run API (live query embeds)

Default port **8099**:

```bash
cd services/semantic-embed
source .venv/bin/activate
uvicorn server:app --host 127.0.0.1 --port 8099
```

Or: `npm run semantic-embed` from repo root (uses `python3 -m uvicorn`; ensure deps are installed in that environment).

**Env (optional)**

| Variable | Purpose |
|----------|---------|
| `SEMANTIC_EMBED_API_KEY` | If set, `POST /v1/embed` requires `Authorization: Bearer <key>`. |
| `SEMANTIC_EMBED_CORS_ORIGINS` | Comma-separated allowed origins (default includes `http://localhost:8080`). |

**Client:** set `VITE_SEMANTIC_EMBED_URL=http://127.0.0.1:8099` in repo `.env`, or use the Vite dev proxy path `http://localhost:8080/api/semantic-embed` (see root `vite.config.ts`).

## Run batch backfill

Uses `VITE_SUPABASE_URL` + `SUPABASE_SERVICE_ROLE_KEY` from repo **root** `.env`:

```bash
npm run embed-agents:py
```

## Benchmarks and revert gate

See [BENCHMARKS.md](./BENCHMARKS.md). From repo root:

```bash
npm run benchmark:semantic-embed -- --mode browser
npm run benchmark:semantic-embed -- --mode python --url http://127.0.0.1:8099
npm run benchmark:semantic-embed -- --mode both --url http://127.0.0.1:8099
```

If results do not meet the plan thresholds, revert the integration and keep the Node/browser paths.
