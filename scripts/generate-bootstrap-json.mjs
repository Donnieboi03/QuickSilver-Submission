#!/usr/bin/env node
/**
 * Parses BOOTSTRAP.md catalog table and writes data/bootstrap/agents.json
 * with GraphRAG-friendly tags, pricing_unit, invoke_template, and descriptions.
 */
import { readFileSync, writeFileSync, mkdirSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const __dirname = dirname(fileURLToPath(import.meta.url));
const root = join(__dirname, "..");

function slug(s) {
  return s
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-|-$/g, "");
}

function vendorTag(url) {
  try {
    const host = new URL(url).hostname.replace(/^www\./, "");
    return `vendor:${host.replace(/[^a-z0-9.-]/gi, "-").slice(0, 64)}`;
  } catch {
    return "vendor:unknown";
  }
}

function pricingUnitFor(id) {
  if (id >= 56 && id <= 58) return "ms";
  if (id >= 66 && id <= 69) return "mb";
  if (id >= 1 && id <= 15) return "request";
  if (id >= 91 && id <= 100) return "request";
  return "request";
}

function httpMethodFor(url, id) {
  const u = url.toLowerCase();
  if (u.includes("/oracle/") || u.includes("sentiment") || u.includes("/index") || u.includes("/live"))
    return "GET";
  if (u.includes("/yields") || u.includes("/pair") || u.includes("/search") && !u.includes("chat"))
    return "GET";
  return "POST";
}

const md = readFileSync(join(root, "BOOTSTRAP.md"), "utf8");
const rows = [];
for (const line of md.split("\n")) {
  const m = line.match(/^\| (\d+) \|/);
  if (!m) continue;
  const parts = line.split("|").map((s) => s.trim());
  if (parts.length < 6) continue;
  const id = parseInt(parts[1], 10);
  if (!id) continue;
  const name = parts[2];
  const category = parts[3];
  const price = parseFloat(parts[4]);
  const rest = parts.slice(5).join("|");
  const um = rest.match(/`([^`]+)`/);
  if (!um) continue;
  const endpoint_url = um[1].trim();
  const skill = slug(name);
  const desc = `${name} — x402-native ${category} service on QuickSilver catalog block ${id}. Listed price ${price} USDC per ${pricingUnitFor(id)} (see pricing_unit). Invoke via metered proxy; buyer authenticates with Supabase session.`;
  const tags = Array.from(
    new Set([
      "qs-bootstrap",
      `cat:${category}`,
      `block:${id}`,
      vendorTag(endpoint_url),
      `cap:${skill.slice(0, 32)}`,
    ]),
  );
  const pricing_unit = pricingUnitFor(id);
  const httpMethod = httpMethodFor(endpoint_url, id);
  rows.push({
    bootstrap_block_id: id,
    name,
    skill,
    category,
    description: desc,
    price_usdc: price,
    pricing_unit,
    endpoint_url,
    invoke_template: {
      httpMethod,
      bodyShape: httpMethod === "GET" ? "none" : "quicksilver_input",
    },
    input_schema: { type: "object", properties: { input: { type: "array" } } },
    output_schema: { type: "object" },
    sample_output: null,
    tags,
    success_rate: Math.min(99.5, 88 + (id % 11) * 0.9 + (id % 3) * 0.1),
    latency_ms: 320 + ((id * 47) % 2800),
  });
}

rows.sort((a, b) => a.bootstrap_block_id - b.bootstrap_block_id);
if (rows.length !== 120) {
  console.error("Expected 120 rows, got", rows.length);
  process.exit(1);
}

const outDir = join(root, "data", "bootstrap");
mkdirSync(outDir, { recursive: true });
const outPath = join(outDir, "agents.json");
writeFileSync(outPath, JSON.stringify({ version: 1, agents: rows }, null, 2));
console.log("Wrote", outPath);
