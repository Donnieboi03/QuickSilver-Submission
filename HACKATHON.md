# Hackathon brief (context for QuickSilver)

This document captures official hackathon requirements, constraints, timeline, and prizes so the team can align the product and demo without hunting through chat.

---

## Required technologies

- **Arc** — EVM-compatible L1 blockchain; all transactions must settle here.
- **USDC** — Native gas token and stablecoin; used for all transfers, gas, and smart contract interactions.
- **Circle Nanopayments** — Required infrastructure for sub-cent, high-frequency transactions.

---

## Recommended / suggested tools

- **Circle Wallets** — Primary wallet infrastructure for users and agents.
- **Circle Gateway** — Unified USDC balance accessible cross-chain.
- **Circle Bridge Kit** — Moving USDC across chains.
- **x402 facilitator** — Verifying and submitting x402 payments.
- **Gemini (via Google AI Studio or Gemini API)** — For agent reasoning, multimodal understanding, and function calling with Circle APIs.
- **Featherless AI** — Specialized AI models (coding, medical, legal, multilingual); $25 credits per participant (first 1,000).
- **AI/ML API** — Unified API for Gemini, Claude, and others; $10 credits per participant (first 1,000).
- **Vyper tooling** — `circle-titanoboa-sdk`, `vyper-agentic-payments`, `ERC-8004-vyper` for trustless agent infrastructure.

---

## Tracks (pick at least one)

| Track | Focus |
| --- | --- |
| 🪙 Per-API Monetization Engine | API charging per request via USDC |
| 🤖 Agent-to-Agent Payment Loop | Autonomous agents paying each other in real time |
| 🧮 Usage-Based Compute Billing | Charge per query / compute unit / task |
| 🛒 Real-Time Micro-Commerce Flow | Buyer/seller experiences settled per interaction |

---

## Submission requirements

- Project title, short + long description, tech/category tags
- Cover image, video presentation, slide presentation
- Public GitHub repo + live demo URL
- **Circle Product Feedback** field (required — also eligible for **$500 USDC** incentive)
- **Transaction flow demo video** showing end-to-end USDC transaction via Circle Developer Console + verified on Arc Block Explorer

### Hard requirements (all submissions)

- Real per-action pricing **≤ $0.01**
- At least **50+ on-chain transactions** shown in demo
- **Margin explanation** — why this fails under traditional gas costs

---

## Prizes

### Main hackathon (on-site)

| Place | Prize |
| --- | --- |
| 1st | $3,000 USDC |
| 2nd | $1,500 USDC |
| 3rd | $1,000 USDC |

### Main hackathon (online)

| Place | Prize |
| --- | --- |
| 1st | $2,500 USDC |
| 2nd | $1,500 USDC |

### Google prizes (on-site)

| Place | Prize |
| --- | --- |
| 1st | $2,000 |
| 2nd | $1,400 |
| 3rd | $800 |

### Google prizes (online)

| Place | Prize |
| --- | --- |
| 1st | $1,200 |
| 2nd | $600 |

### Featherless prizes

| Place | Prize |
| --- | --- |
| 1st | 500 inference credits |
| 2nd | 300 inference credits |
| 3rd | 100 inference credits |

### Product feedback incentive (all participants)

- **$500 USDC** split among teams with the most detailed Circle product feedback.

---

## Judging criteria

1. **Application of technology** — How well the tools are actually integrated.
2. **Presentation** — Clarity and effectiveness.
3. **Business value** — Real-world impact and fit.
4. **Originality** — Creativity and uniqueness.

---

## Full timeline

### April 20 — Kickoff day (online)

| Time (PDT) | Event |
| --- | --- |
| 10:00 AM | Hackathon kicks off |
| 10:05 AM | lablab.ai opening words |
| 10:10 AM | Circle opening words |
| 10:12 AM | AI/ML API opening words |
| 10:15 AM | Vyper opening words |
| 10:20 AM | Featherless AI opening words |
| 10:25 AM | AIsa opening words |
| 10:30 AM | Challenge introduction |
| 10:35 AM | Hackathon guide walkthrough |
| 11:15 AM | Discord Q&A session |

### April 20–24 — Build period (online)

- Teams build, iterate, and test on lablab.ai platform and Discord.
- Set up Circle Developer Account, Arc testnet, and chosen tech stack.
- Aim for 50+ on-chain transactions and sub-cent pricing in your demo.

### April 25 — Final build day + submission deadline (on-site in SF)

| Time (PDT) | Event |
| --- | --- |
| 10:00 AM | Doors open (SF) |
| 10:30 AM | Welcoming remarks |
| 11:10 AM | Workshop — project submission walkthrough |
| 5:00 PM | Submissions close |
| 5:00 PM | Networking begins |
| 8:00 PM | Doors close |

### April 26 — Demo + awards day (on-site in SF)

| Time (PDT) | Event |
| --- | --- |
| 10:00 AM | Doors open |
| 10:30 AM | Live on-stage pitching |
| 3:00 PM | Winners ceremony |
| 5:00 PM | Doors close |

---

## Other important notes

- Register on both **lablab.ai platform** and **lablab.ai Discord**.
- Create a **Circle Developer Account** using the same email as hackathon registration.
- Featherless credits: $25, first 1,000 participants, 1 month from activation.
- AI/ML API credits: $10, first 1,000 participants, valid until April 26.
- If you use AI/ML API, **cancel the subscription** after the hackathon to avoid charges.
- Google Cloud new accounts get **$300 free credits** valid for 90 days.
- Winners announced **April 26**.
