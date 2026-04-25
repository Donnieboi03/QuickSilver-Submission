#!/usr/bin/env node
/**
 * Upserts catalog agents from data/bootstrap/agents.json using the service role (bypasses RLS).
 * Env: VITE_SUPABASE_URL (or SUPABASE_URL), SUPABASE_SERVICE_ROLE_KEY.
 * Optional: QS_BOOTSTRAP_OWNER_UUID — real auth.users id so that user can edit rows in-app.
 *
 * Run after applying migrations and (optionally) scripts/sql/gut-marketplace.sql.
 * Then: npm run embed-agents
 */
import { createClient } from "@supabase/supabase-js";
import { readFileSync, existsSync } from "node:fs";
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

const url = process.env.VITE_SUPABASE_URL || process.env.SUPABASE_URL;
const serviceKey = process.env.SUPABASE_SERVICE_ROLE_KEY;
const ownerRaw = process.env.QS_BOOTSTRAP_OWNER_UUID?.trim();
const ownerId = ownerRaw && ownerRaw.length > 0 ? ownerRaw : null;

if (!url || !serviceKey) {
  console.error("Set VITE_SUPABASE_URL (or SUPABASE_URL) and SUPABASE_SERVICE_ROLE_KEY.");
  process.exit(1);
}

const supabase = createClient(url, serviceKey);
const catalogPath = join(root, "data", "bootstrap", "agents.json");
const raw = JSON.parse(readFileSync(catalogPath, "utf8"));
const agents = raw.agents;
if (!Array.isArray(agents) || agents.length !== 120) {
  console.error("Expected data/bootstrap/agents.json with agents[] length 120.");
  process.exit(1);
}

async function main() {
  const { data: existing } = await supabase.from("agents").select("id").not("bootstrap_block_id", "is", null);
  if (existing?.length) {
    const ids = existing.map((r) => r.id);
    await supabase.from("agent_skills").delete().in("agent_id", ids);
  }

  const rows = agents.map((a) => ({
    bootstrap_block_id: a.bootstrap_block_id,
    name: a.name,
    skill: a.skill,
    category: a.category,
    description: a.description,
    endpoint_url: (a.endpoint_url ?? "").trim() || null,
    pricing_unit: a.pricing_unit,
    price_usdc: a.price_usdc,
    verification: "unverified",
    success_rate: a.success_rate,
    latency_ms: Math.round(a.latency_ms),
    input_schema: a.input_schema ?? null,
    output_schema: a.output_schema ?? null,
    sample_output: a.sample_output ?? null,
    owner_id: ownerId,
    is_catalog_seed: true,
    invoke_template: a.invoke_template ?? { httpMethod: "POST", bodyShape: "quicksilver_input" },
  }));

  const { data: upserted, error: uErr } = await supabase
    .from("agents")
    .upsert(rows, { onConflict: "bootstrap_block_id" })
    .select("id,bootstrap_block_id");
  if (uErr) throw uErr;
  if (!upserted?.length) throw new Error("Upsert returned no rows");

  const byBlock = new Map(agents.map((a) => [a.bootstrap_block_id, a]));
  const skillRows = [];
  for (const row of upserted) {
    const src = byBlock.get(row.bootstrap_block_id);
    if (!src?.tags) continue;
    for (const tag of src.tags) {
      skillRows.push({ agent_id: row.id, tag });
    }
  }
  const { error: sErr } = await supabase.from("agent_skills").insert(skillRows);
  if (sErr) throw sErr;

  console.log(`Seeded ${upserted.length} agents and ${skillRows.length} agent_skills rows.`);
  console.log("Next: npm run embed-agents");
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
