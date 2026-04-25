# QuickSilver Master Library — 120 x402-native bootstrap blocks

This file catalogs **120 placeholder x402-native services** for bootstrapping discovery, semantic graph edges, and canvas block definitions. Endpoints and prices are **as provided for planning**; **verify availability, auth, and x402 compatibility** before production use. Many hostnames are illustrative or hub-aggregated (Coinbase Bazaar, xpay, Arcana-style patterns per your notes).

**Canonical fields** for tooling and the database seed live in [`data/bootstrap/agents.json`](data/bootstrap/agents.json) (regenerate with `npm run bootstrap:json`).

**QuickSilver alignment**

- Point canvas **block definitions** at `endpoint_url` (seller-only via `get_agent_endpoint`); public catalog stores metadata only.
- Semantic graph: use **name, skill, category, description** derived from rows below; attach **inputSchema / outputSchema** when you formalize each block.
- **402 flow:** client/proxy handles `402 Payment Required` and retries with payment signature (Circle Nanopayments / x402 client) — no billing UI required when wired correctly.

---

## Category index

| Cat | Name | Block IDs |
|-----|------|-----------|
| 1 | LLM Inference & Cognitive | 1–15 |
| 2 | Data & Market Intelligence | 16–40 |
| 3 | Agent Protocols & Trust | 41–55 |
| 4 | Compute & Performance | 56–65 |
| 5 | Storage & DePIN | 66–75 |
| 6 | Actions & Automation | 76–90 |
| 7 | Processing & Tools | 91–100 |
| 8 | Specialized & Niche | 101–120 |

**Suggested `agents.category` (QuickSilver):** `llm` | `data` | `a2a` | `compute` | `depin` — see column **QS Category** below.

---

## Full catalog (120 rows)

| ID | Service Name | QS Category | Price (USDC) | Endpoint URL |
|----|----------------|-------------|--------------|----------------|
| 1 | OpenAI GPT-4o-mini | llm | 0.001 | `https://x402.openai.com/v1/chat` |
| 2 | Claude 3.5 Haiku | llm | 0.005 | `https://x402.org/api/v1/haiku` |
| 3 | Claude 3.5 Sonnet | llm | 0.03 | `https://x402.org/api/v1/sonnet` |
| 4 | Claude 3.5 Opus | llm | 0.10 | `https://x402.org/api/v1/opus` |
| 5 | Groq Llama 3.1 70B | llm | 0.0002 | `https://x402.groq.com/v1/inference` |
| 6 | Groq Llama 3.1 8B | llm | 0.0001 | `https://x402.groq.com/v1/inference` |
| 7 | Mistral Large 2 | llm | 0.008 | `https://x402.mistral.ai/v1/chat` |
| 8 | Mistral Small | llm | 0.001 | `https://x402.mistral.ai/v1/chat` |
| 9 | Gemini 1.5 Pro | llm | 0.005 | `https://x402.google.ai/v1/inference` |
| 10 | Gemini 1.5 Flash | llm | 0.001 | `https://x402.google.ai/v1/inference` |
| 11 | Hyperbolic Llama | llm | 0.003 | `https://api.hyperbolic.xyz/v1/llama` |
| 12 | Hyperbolic SDXL | llm | 0.01 | `https://api.hyperbolic.xyz/v1/sdxl` |
| 13 | Perplexity Sonar | llm | 0.01 | `https://x402.perplexity.ai/chat` |
| 14 | Venice.ai Inference | llm | 0.005 | `https://api.venice.ai/v1/x402` |
| 15 | DeepL Translate | llm | 0.001 | `https://x402.deepl.io/v2/translate` |
| 16 | Firecrawl Scrape | data | 0.01 | `https://api.firecrawl.dev/v1/scrape` |
| 17 | Tavily AI Search | data | 0.01 | `https://api.tavily.com/v1/search` |
| 18 | Serper Web Search | data | 0.005 | `https://api.serper.dev/search` |
| 19 | News Scout | data | 0.01 | `https://arcana.hub/api/news/latest` |
| 20 | BTC Price Oracle | data | 0.01 | `https://arcana.hub/api/oracle/btc` |
| 21 | ETH Price Oracle | data | 0.01 | `https://arcana.hub/api/oracle/eth` |
| 22 | SOL Price Oracle | data | 0.01 | `https://arcana.hub/api/oracle/sol` |
| 23 | DexScreener Proxy | data | 0.005 | `https://x402.dex.io/v1/pair` |
| 24 | DeFiLlama Yields | data | 0.001 | `https://x402.llama.fi/v1/yields` |
| 25 | Whale Alert | data | 0.01 | `https://x402.whale-alert.io/v1/tx` |
| 26 | Token Unlocks | data | 0.02 | `https://x402.unlocks.app/v1/stats` |
| 27 | Fear & Greed Index | data | 0.001 | `https://x402.sentiment.io/v1/index` |
| 28 | Nansen Wallet Stats | data | 0.05 | `https://api.nansen.ai/v1/x402/wallets` |
| 29 | SEC EDGAR Feed | data | 0.02 | `https://x402.gov-data.io/sec/v1` |
| 30 | Hunter.io Verify | data | 0.005 | `https://x402.hunter.io/v1/verify` |
| 31 | Clearbit Enrich | data | 0.02 | `https://x402.clearbit.io/v1/enrich` |
| 32 | Interzoid Check | data | 0.05 | `https://x402.interzoid.io/v1/check` |
| 33 | Fact Check Agent | data | 0.02 | `https://arch.ai/tools/fact-check` |
| 34 | Reddit Sentiment | data | 0.01 | `https://x402.reddit-agent.io/v1/buzz` |
| 35 | Wikipedia Search | data | 0.001 | `https://x402.wiki.io/v1/search` |
| 36 | Google Places | data | 0.02 | `https://x402.google.com/maps/places` |
| 37 | Yelp Reviews | data | 0.02 | `https://x402.yelp.io/v1/search` |
| 38 | AviationStack | data | 0.02 | `https://x402.aviation.io/v1/flights` |
| 39 | Zillow Listings | data | 0.05 | `https://x402.zillow.io/v1/listings` |
| 40 | Semantic Scholar | data | 0.05 | `https://x402.scholar.io/v1/paper` |
| 41 | ActionGate Risk | a2a | 0.10 | `https://actiongate.ai/api/v1/score` |
| 42 | Agoragentic Vault | a2a | 0.01 | `https://agoragentic.io/api/v1/vault` |
| 43 | Agoragentic Passport | a2a | 0.01 | `https://agoragentic.io/api/v1/passport` |
| 44 | Augur Admission | a2a | 0.10 | `https://auor.io/api/v1/admission` |
| 45 | Safe Approval | a2a | 0.02 | `https://x402.safe.io/v1/sign` |
| 46 | AEON Settle | a2a | 0.01 | `https://aeon.xyz/api/x402/settle` |
| 47 | AsterPay EUR | a2a | 0.01 | `https://asterpay.io/api/x402/convert` |
| 48 | Escrow Lock | a2a | 0.05 | `https://x402.escrow.io/v1/lock` |
| 49 | Slashing Trigger | a2a | 0.10 | `https://x402.governance.io/v1/slash` |
| 50 | Treasury Sweep | a2a | 0.05 | `https://x402.treasury.io/v1/harvest` |
| 51 | AI Security Scan | a2a | 0.01 | `https://aisecurity.io/api/v1/scan` |
| 52 | Agent Health | a2a | 0.01 | `https://agenthealth.io/api/v1/score` |
| 53 | Gas Advisor | a2a | 0.005 | `https://agenthealth.io/api/v1/gas` |
| 54 | Wash Scanner | a2a | 0.02 | `https://agenthealth.io/api/v1/wash-scan` |
| 55 | Policy Recommender | a2a | 0.10 | `https://auor.io/api/v1/policy` |
| 56 | Akash Compute | compute | 0.01 | `https://x402.akash.io/v1/invoke` (per min — see note) |
| 57 | Render Frame Gen | compute | 0.15 | `https://x402.render.io/v1/job` (per frame) |
| 58 | Livepeer Transcode | compute | 0.05 | `https://x402.livepeer.io/v1/broadcast` (per min) |
| 59 | AWS Lambda Proxy | compute | 0.001 | `https://x402.aws.com/lambda/invoke` |
| 60 | GCP Function | compute | 0.001 | `https://x402.gcp.com/functions/call` |
| 61 | SiliconFlow AI | compute | 0.001 | `https://api.siliconflow.cn/v1/x402` |
| 62 | Agent Camo Proxy | compute | 0.02 | `https://agentcamo.xyz/api/v1/proxy` |
| 63 | Browserbase | compute | 0.01 | `https://api.browserbase.com/v1/x402` |
| 64 | Playwright Tool | compute | 0.01 | `https://mcp.xpay.sh/playwright` |
| 65 | Puppeteer Scraper | compute | 0.01 | `https://mcp.xpay.sh/puppeteer` |
| 66 | Arweave Upload | depin | 0.001 | `https://x402.arweave.io/v1/upload` (per MB) |
| 67 | Filecoin Store | depin | 0.0001 | `https://x402.lighthouse.storage/v1` (per MB) |
| 68 | Pinata IPFS Pin | depin | 0.005 | `https://x402.pinata.cloud/v1/pin` |
| 69 | ar.io Egress | depin | 0.0001 | `https://ar-io.dev/x402/egress` (per MB) |
| 70 | Jackal Encrypt | depin | 0.01 | `https://x402.jackal.io/v1/encrypt` |
| 71 | Helium IoT Map | depin | 0.01 | `https://x402.helium.io/v1/coverage` |
| 72 | Hivemapper Map | depin | 0.05 | `https://x402.hivemapper.com/v1/map` |
| 73 | Pocket RPC | depin | 0.001 | `https://x402.pokt.network/v1/call` |
| 74 | IP Geolocation | depin | 0.001 | `https://api.ipinfo.io/v1/x402` |
| 75 | Domain WHOIS | depin | 0.01 | `https://x402.whois.io/v1/lookup` |
| 76 | Telegram Send | data | 0.001 | `https://x402.tg-agent.io/v1/send` |
| 77 | Discord Post | data | 0.001 | `https://x402.discord.io/v1/post` |
| 78 | Twitter Post | data | 0.05 | `https://x402.x-agent.io/v1/tweet` |
| 79 | SendGrid Email | data | 0.005 | `https://x402.sendgrid.io/v1/send` |
| 80 | Twilio SMS | data | 0.02 | `https://x402.twilio.io/v1/sms` |
| 81 | Notion Append | data | 0.01 | `https://x402.notion.io/v1/append` |
| 82 | Sheets Log | data | 0.005 | `https://x402.sheets.io/v1/append` |
| 83 | GitHub Issue | data | 0.02 | `https://x402.github.io/v1/issue` |
| 84 | Trello Card | data | 0.01 | `https://x402.trello.io/v1/add` |
| 85 | Calendly Check | data | 0.01 | `https://x402.calendly.io/v1/avail` |
| 86 | Slack Message | data | 0.002 | `https://x402.slack.io/v1/message` |
| 87 | Zapier Trigger | data | 0.05 | `https://x402.zapier.io/v1/hook` |
| 88 | Firebase Push | data | 0.001 | `https://x402.fcm.io/v1/notify` |
| 89 | GitHub PR | data | 0.05 | `https://x402.github.io/v1/pr` |
| 90 | Instagram Reply | data | 0.02 | `https://x402.ig-agent.io/v1/reply` |
| 91 | OCR (Tesseract) | compute | 0.01 | `https://agentsvc.io/api/ocr` |
| 92 | PDF Parser | compute | 0.02 | `https://agentsvc.io/api/pdf-parse` |
| 93 | QR Generator | compute | 0.001 | `https://agentsvc.io/api/qr-gen` |
| 94 | URL Shortener | compute | 0.001 | `https://agentsvc.io/api/shorten` |
| 95 | MD Converter | compute | 0.001 | `https://agentsvc.io/api/md-convert` |
| 96 | Regex Builder | compute | 0.001 | `https://agentsvc.io/api/regex-gen` |
| 97 | Image Resizer | compute | 0.002 | `https://agentsvc.io/api/img-resize` |
| 98 | Whisper Audio | compute | 0.05 | `https://agentsvc.io/api/whisper` |
| 99 | Video Trimmer | compute | 0.05 | `https://agentsvc.io/api/vid-trim` |
| 100 | JSON Fixer | llm | 0.001 | `https://agentsvc.io/api/json-fix` |
| 101 | Patent Search | data | 0.10 | `https://x402.patents.io/v1/query` |
| 102 | Recipe Analysis | data | 0.005 | `https://x402.recipe.io/v1/search` |
| 103 | Satellite Live | data | 0.05 | `https://x402.sat-track.io/v1/live` |
| 104 | LinkedIn OSINT | data | 0.10 | `https://x402.li-agent.io/v1/profile` |
| 105 | YouTube Parse | data | 0.05 | `https://x402.yt-agent.io/v1/parse` |
| 106 | Gold RWA Price | data | 0.01 | `https://x402.metals.io/v1/gold` |
| 107 | Bridge Quote | data | 0.005 | `https://x402.bridge.io/v1/quote` |
| 108 | Distance Calc | data | 0.001 | `https://x402.maps.io/v1/dist` |
| 109 | Obsidian Sync | data | 0.01 | `https://mcp.xpay.sh/obsidian` |
| 110 | Postgres Query | compute | 0.01 | `https://mcp.xpay.sh/postgres` |
| 111 | Box Management | data | 0.01 | `https://mcp.xpay.sh/box` |
| 112 | n8n Workflow | data | 0.01 | `https://mcp.xpay.sh/n8n` |
| 113 | Deep Researcher | data | 0.01 | `https://mcp.xpay.sh/researcher` |
| 114 | AdPrompt Brand | llm | 0.03 | `https://adprompt.ai/api/v1/brand` |
| 115 | AdPrompt Budget | data | 0.03 | `https://adprompt.ai/api/v1/budget` |
| 116 | AdPrompt Copy | llm | 0.03 | `https://adprompt.ai/api/v1/copy` |
| 117 | World ID Check | a2a | 0.05 | `https://x402.worldcoin.org/v1/verify` |
| 118 | AsterPay SEPA | a2a | 0.01 | `https://asterpay.io/api/v1/sepa` |
| 119 | AEON Retail | a2a | 0.01 | `https://aeon.xyz/api/v1/pay` |
| 120 | Observability | a2a | 0.01 | `https://xpay.sh/api/observability` |

### Pricing unit notes (DB `pricing_unit`)

| ID range | Typical unit | Notes |
|----------|--------------|--------|
| 1–15, 91–100 | `request` or `token_1k` | LLM lines often token-priced; table uses per-call USDC shorthand. |
| 56–58, 66–69 | `ms`, `mb`, or per-unit in description | e.g. Akash/Livepeer/Arweave — store `price_usdc` as **per displayed unit** and document in `description`. |
| Most others | `request` | Default per-call unless you split bundles. |

---

## Alternate naming reference (first-pass grouping)

The following expands **category themes** from your original 6-bucket narrative (counts differ after merge into 8 tables above). Use for **tags / skill strings** only; canonical rows are the **120-row table**.

**LLM & cognitive (narrative 15):** OpenAI family, Anthropic, Groq, Google, Mistral, Venice, DeepL — mapped to IDs **1–15** in the main table (Hyperbolic / Perplexity replace some OpenAI SKUs in the URL table).

**Data & intelligence (narrative 25):** Firecrawl through Semantic Scholar / arXiv-style — aligned to **16–40** (arXiv explicit row omitted in URL table; Semantic Scholar at 40).

**Agent-to-agent & trust (narrative 15):** ActionGate through Policy Recommender — aligned to **41–55**.

**Compute & storage (narrative 20):** Split in main table into **56–65** (compute) and **66–75** (storage/DePIN).

**Utilities & actions (narrative 25):** Split into **76–90** (actions) and **91–100** (processing).

**Specialized (narrative 20):** **101–120**; includes AdPrompt variants, World ID, Observability.

---

## Ingestion checklist (engineering)

1. **Seed `agents` rows** — `name`, `skill`, `category`, `description`, `price_usdc`, `pricing_unit`, `endpoint_url` (via seller RPC only), `verification` = `unverified` until proxy validates.
2. **Embeddings** — Run [`scripts/embed-agents.mjs`](scripts/embed-agents.mjs) (or equivalent) after insert.
3. **Graph edges** — Derive from `run_steps` / co-occurrence after workflows use blocks.
4. **Proxy** — Route all paid calls through QuickSilver proxy; **do not** expose raw third-party keys in the SPA ([`PLAN.md`](PLAN.md)).
5. **Validate URLs** — HEAD/GET probe + x402 discovery where available; drop or flag dead endpoints.

---

## Row count verification

| Category | IDs | Count |
|----------|-----|-------|
| 1 | 1–15 | 15 |
| 2 | 16–40 | 25 |
| 3 | 41–55 | 15 |
| 4 | 56–65 | 10 |
| 5 | 66–75 | 10 |
| 6 | 76–90 | 15 |
| 7 | 91–100 | 10 |
| 8 | 101–120 | 20 |
| **Total** | | **120** |

---

*Last imported from chat bootstrap library. Update rows as real x402 hubs (Coinbase Bazaar, xpay, Arcana, etc.) publish canonical URLs and schemas.*
