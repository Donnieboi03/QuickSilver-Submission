// Generate a SQL INSERT script for the 104 AIsa endpoints from scripts/aisa-catalog.ts
// Usage: node scripts/generate-aisa-seed-sql.mjs > /tmp/aisa-seed.sql
import { readFileSync, writeFileSync } from "node:fs";
import { execSync } from "node:child_process";

// Transpile the .ts catalog to JS via a quick bun build (or eval with esbuild-less hack):
// Easiest: just import via tsx-equivalent. We use bun.
const out = execSync("bun run --silent scripts/aisa-catalog.ts || true", { encoding: "utf8" });
// The above won't print; instead, dynamically import with Bun.
// We'll use a small bun-loader approach instead:
const tmp = "/tmp/_aisa-cat-loader.mjs";
writeFileSync(
  tmp,
  `import { AISA_ENDPOINTS } from "${process.cwd()}/scripts/aisa-catalog.ts";\nprocess.stdout.write(JSON.stringify(AISA_ENDPOINTS));\n`
);
const json = execSync(`bun run ${tmp}`, { encoding: "utf8" });
const endpoints = JSON.parse(json);

const sqlEsc = (s) => String(s).replace(/'/g, "''");
const jsonLit = (obj) => `'${sqlEsc(JSON.stringify(obj))}'::jsonb`;

const lines = [];
lines.push("-- AIsa x402 catalog seed (104 verified endpoints)");
lines.push("-- Wipes prior aisa_x402 rows then re-inserts.");
lines.push("BEGIN;");
lines.push(
  "DELETE FROM public.agents WHERE invoke_template ? 'aisa_x402' AND (invoke_template->>'aisa_x402')::boolean = true;"
);

for (const ep of endpoints) {
  const upstream = Number(ep.upstreamUsd);
  const qsFee = +(upstream * 0.10).toFixed(6);
  const total = +Math.ceil((upstream + qsFee) * 1e6) / 1e6;
  const tmpl = {
    aisa_x402: true,
    provider: ep.provider,
    upstream_price_usd: upstream,
    qs_fee_usd: qsFee,
    httpMethod: ep.method,
    pathParams: ep.pathParams ?? [],
    query: ep.query ?? [],
    body: ep.body ?? [],
    requiresOAuth: !!ep.requiresOAuth,
  };
  // Build a minimal input_schema reflecting required path/query/body fields
  const props = {};
  const required = [];
  for (const p of ep.pathParams ?? []) {
    props[p] = { type: "string", description: `path parameter: ${p}` };
    required.push(p);
  }
  for (const q of ep.query ?? []) {
    props[q.name] = { type: "string", description: `query parameter: ${q.name}` };
    if (q.required) required.push(q.name);
  }
  for (const b of ep.body ?? []) {
    props[b.name] = { type: "string", description: `body field: ${b.name}` };
    if (b.required) required.push(b.name);
  }
  const inputSchema = { type: "object", properties: props, required };
  const url = `https://api.aisa.one${ep.path}`;
  lines.push(
    `INSERT INTO public.agents (name, skill, category, description, endpoint_url, pricing_unit, price_usdc, verification, latency_ms, success_rate, is_catalog_seed, is_demo_fixture, invoke_template, input_schema) VALUES (` +
      `'${sqlEsc(ep.name)}', ` +
      `'${sqlEsc(ep.skill)}', ` +
      `'${ep.category}'::agent_category, ` +
      `'${sqlEsc(ep.description)}', ` +
      `'${sqlEsc(url)}', ` +
      `'request'::pricing_unit, ` +
      `${total}, ` +
      `'verified'::verification_status, ` +
      `${ep.latencyMs}, ` +
      `99.0, ` +
      `true, false, ` +
      `${jsonLit(tmpl)}, ` +
      `${jsonLit(inputSchema)}` +
      `);`
  );
}
lines.push("COMMIT;");
process.stdout.write(lines.join("\n") + "\n");
