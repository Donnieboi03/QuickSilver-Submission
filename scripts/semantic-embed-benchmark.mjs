#!/usr/bin/env node
/**
 * Warm embed latency: browser stack (Xenova in Node) vs Python /v1/embed.
 * Usage:
 *   npm run benchmark:semantic-embed -- --mode browser
 *   npm run benchmark:semantic-embed -- --mode python --url http://127.0.0.1:8099
 */
import { performance } from "node:perf_hooks";
import { pipeline } from "@xenova/transformers";

const QUERY = "semantic search benchmark query";
const RUNS = 10;
const MODEL = "Xenova/all-MiniLM-L6-v2";

function pctl(sorted, p) {
  const idx = Math.min(sorted.length - 1, Math.ceil((p / 100) * sorted.length) - 1);
  return sorted[Math.max(0, idx)];
}

async function benchBrowser() {
  console.log("Loading Xenova pipeline…");
  const tLoad = performance.now();
  const pipe = await pipeline("feature-extraction", MODEL);
  console.log(`load_ms=${(performance.now() - tLoad).toFixed(0)}`);
  const times = [];
  for (let i = 0; i < RUNS + 1; i++) {
    const t0 = performance.now();
    await pipe(QUERY, { pooling: "mean", normalize: true });
    const ms = performance.now() - t0;
    if (i > 0) times.push(ms);
  }
  times.sort((a, b) => a - b);
  console.log("mode=browser_stack (Xenova in Node, warm discard first run)");
  console.log(`runs=${RUNS} query=${JSON.stringify(QUERY)}`);
  console.log(`p50_ms=${pctl(times, 50).toFixed(1)} p90_ms=${pctl(times, 90).toFixed(1)} min=${times[0].toFixed(1)} max=${times[times.length - 1].toFixed(1)}`);
}

async function benchPython(baseUrl) {
  const url = `${baseUrl.replace(/\/$/, "")}/v1/embed`;
  const times = [];
  for (let i = 0; i < RUNS + 1; i++) {
    const t0 = performance.now();
    const r = await fetch(url, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ text: QUERY }),
    });
    if (!r.ok) throw new Error(`HTTP ${r.status} ${await r.text()}`);
    await r.json();
    const ms = performance.now() - t0;
    if (i > 0) times.push(ms);
  }
  times.sort((a, b) => a - b);
  console.log(`mode=python url=${url}`);
  console.log(`runs=${RUNS} query=${JSON.stringify(QUERY)}`);
  console.log(`p50_ms=${pctl(times, 50).toFixed(1)} p90_ms=${pctl(times, 90).toFixed(1)} min=${times[0].toFixed(1)} max=${times[times.length - 1].toFixed(1)}`);
}

const args = process.argv.slice(2);
let mode = "browser";
let url = "http://127.0.0.1:8099";
for (let i = 0; i < args.length; i++) {
  if (args[i] === "--mode" && args[i + 1]) mode = args[++i];
  else if (args[i] === "--url" && args[i + 1]) url = args[++i];
}

if (mode === "both") {
  console.log("--- baseline (Xenova in Node) ---\n");
  await benchBrowser();
  console.log("\n--- candidate (Python HTTP) ---\n");
  await benchPython(url);
  console.log("\nCopy numbers into services/semantic-embed/BENCHMARKS.md and check plan gates.");
} else if (mode === "python") {
  await benchPython(url);
} else {
  await benchBrowser();
}
