#!/usr/bin/env node
/**
 * Lightweight reachability probe for catalog endpoint_url values (no payment).
 * Reads data/bootstrap/agents.json, issues HEAD then GET (configurable), records status/latency.
 *
 * Output: reports/bootstrap-probe.json + reports/bootstrap-probe.md
 * Env: PROBE_METHOD=head|get|both (default both), PROBE_TIMEOUT_MS (default 12000)
 */
import { readFileSync, writeFileSync, mkdirSync, existsSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const __dirname = dirname(fileURLToPath(import.meta.url));
const root = join(__dirname, "..");

function loadEnv() {
  const envPath = join(root, ".env");
  if (!existsSync(envPath)) return;
  const raw = readFileSync(envPath, "utf8");
  for (const line of raw.split("\n")) {
    const m = line.match(/^([^#=]+)=(.*)$/);
    if (!m) continue;
    const k = m[1].trim();
    const v = m[2].trim().replace(/^["']|["']$/g, "");
    if (!(k in process.env)) process.env[k] = v;
  }
}

loadEnv();

const METHOD = (process.env.PROBE_METHOD || "both").toLowerCase();
const TIMEOUT_MS = Math.min(60_000, Math.max(2000, Number(process.env.PROBE_TIMEOUT_MS) || 12_000));

const catalogPath = join(root, "data", "bootstrap", "agents.json");
const agents = JSON.parse(readFileSync(catalogPath, "utf8")).agents;

function bucket(status, errName) {
  if (errName === "AbortError") return "timeout";
  if (errName && /ENOTFOUND|getaddrinfo/i.test(String(errName))) return "nxdomain";
  if (errName && /CERT|TLS|SSL/i.test(String(errName))) return "tls_error";
  if (status === 402) return "http_402";
  if (status != null && status >= 200 && status < 300) return "http_2xx";
  if (status != null && status >= 300 && status < 400) return "http_3xx";
  if (status != null && status >= 400) return "http_4xx_5xx";
  if (errName) return "network_error";
  return "unknown";
}

async function tryOnce(url, method) {
  const controller = new AbortController();
  const t = setTimeout(() => controller.abort(), TIMEOUT_MS);
  const started = performance.now();
  try {
    const res = await fetch(url, { method, signal: controller.signal, redirect: "manual" });
    clearTimeout(t);
    return {
      ok: true,
      status: res.status,
      paymentRequired: res.headers.get("payment-required") || res.headers.get("PAYMENT-REQUIRED"),
      latency_ms: Math.round(performance.now() - started),
    };
  } catch (e) {
    clearTimeout(t);
    return {
      ok: false,
      status: null,
      error: (e && e.message) || String(e),
      errName: e && e.name,
      latency_ms: Math.round(performance.now() - started),
    };
  }
}

async function probeRow(a) {
  const url = (a.endpoint_url ?? "").trim();
  if (!url) {
    return { bootstrap_block_id: a.bootstrap_block_id, url: null, bucket: "no_url", attempts: [] };
  }
  const attempts = [];
  const wantHead = METHOD === "head" || METHOD === "both";
  const wantGet = METHOD === "get" || METHOD === "both";
  if (wantHead) attempts.push({ method: "HEAD", ...(await tryOnce(url, "HEAD")) });
  if (wantGet) attempts.push({ method: "GET", ...(await tryOnce(url, "GET")) });
  const best = attempts.find((x) => x.ok && x.status && x.status < 500) ?? attempts[attempts.length - 1];
  const status = best?.status ?? null;
  const b = bucket(status, best?.errName);
  return {
    bootstrap_block_id: a.bootstrap_block_id,
    name: a.name,
    url,
    bucket: b,
    attempts,
  };
}

async function main() {
  const reportsDir = join(root, "reports");
  mkdirSync(reportsDir, { recursive: true });
  const results = [];
  for (const a of agents) {
    process.stdout.write(`\rProbe ${a.bootstrap_block_id}/120`);
    results.push(await probeRow(a));
    await new Promise((r) => setTimeout(r, 80));
  }
  console.log("\nDone.");

  const counts = {};
  for (const r of results) {
    counts[r.bucket] = (counts[r.bucket] || 0) + 1;
  }

  const out = {
    generated_at: new Date().toISOString(),
    probe_method: METHOD,
    timeout_ms: TIMEOUT_MS,
    counts,
    results,
  };
  writeFileSync(join(reportsDir, "bootstrap-probe.json"), JSON.stringify(out, null, 2));

  const md = [
    "# Bootstrap endpoint probe",
    "",
    `- Generated: ${out.generated_at}`,
    `- Method: ${METHOD}, timeout: ${TIMEOUT_MS}ms`,
    "",
    "## Counts",
    "",
    ...Object.entries(counts).map(([k, v]) => `- **${k}**: ${v}`),
    "",
  ].join("\n");
  writeFileSync(join(reportsDir, "bootstrap-probe.md"), md);
  console.log("Wrote reports/bootstrap-probe.json and reports/bootstrap-probe.md");
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
