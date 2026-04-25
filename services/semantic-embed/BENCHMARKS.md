# Semantic embed benchmarks (before / after Python path)

Use this file to record **baseline** (browser + Node) and **candidate** (Python API + `embed-agents:py`) on the **same machine** and same Supabase project (or staging clone with the same row count `N`).

## Gate (from project plan)

Keep the Python integration only if **both** are true after measurement:

- **Live path:** p50 end-to-end discovery (embed + RPC) improves by **≥ 30%** vs warm browser baseline **or** absolute p50 drops by **≥ 200 ms**.
- **Batch path:** total wall time for embedding all agents improves by **≥ 25%** vs Node on the same `N`.

If either fails, or embedding parity is unacceptable, **revert** the Python tree and client wiring; note the decision under **Outcome** below.

---

## 1. Baseline — live query (browser `@xenova/transformers`)

**Method**

- **Cold:** optional — hard reload / fresh profile; time until first successful `embedQuery`-style run completes.
- **Warm:** after one throwaway embed, run **10** encodes of a fixed string (e.g. `"semantic search benchmark query"`).
- Record **p50 / p90** of embed-only latency (ms), or use:

```bash
npm run benchmark:semantic-embed -- --mode browser
```

**Results (fill in)**

| Metric | Value |
|--------|------|
| Date | |
| Query string | |
| Cold first embed (ms) | |
| Warm p50 (ms) | |
| Warm p90 (ms) | |

---

## 2. Baseline — batch (Node `embed-agents.mjs`)

```bash
time npm run embed-agents
```

**Results (fill in)**

| Metric | Value |
|--------|------|
| Date | |
| Agent count `N` | |
| Wall clock (s) | |

---

## 3. Candidate — live query (Python `POST /v1/embed`)

1. Start API: `npm run semantic-embed` (or `uvicorn` from `services/semantic-embed`).
2. Warm: `curl -s http://127.0.0.1:8099/health` then discard one `POST /v1/embed`.
3. Set `VITE_SEMANTIC_EMBED_URL` (see `.env.example`) and repeat the same 10-run measurement, or:

```bash
npm run benchmark:semantic-embed -- --mode python --url http://127.0.0.1:8099
# Or baseline + candidate in one go (Python API must be running):
npm run benchmark:semantic-embed -- --mode both --url http://127.0.0.1:8099
```

**Results (fill in)**

| Metric | Value |
|--------|------|
| Date | |
| Warm p50 (ms) | |
| Warm p90 (ms) | |
| Meets live gate? | yes / no |

---

## 4. Candidate — batch (`embed-agents:py`)

```bash
time npm run embed-agents:py
```

**Results (fill in)**

| Metric | Value |
|--------|------|
| Date | |
| Agent count `N` | |
| Wall clock (s) | |
| Meets batch gate? | yes / no |

---

## 5. Parity (optional but recommended)

Compare one `docText` string: cosine similarity between Node Xenova vector and Python vector should be **≥ 0.999** (or spot-check a few rows after re-embed).

---

## Outcome

| Decision | Date | Notes |
|----------|------|-------|
| **Kept** / **Reverted** | | |

If **Reverted**, add one line to the main README under discovery: Python embed path evaluated and rolled back; baseline retained.
