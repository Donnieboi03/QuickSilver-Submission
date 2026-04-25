#!/usr/bin/env node
/**
 * Backfill public.agents.embedding (384-d MiniLM) using the same model as the browser.
 * Requires: VITE_SUPABASE_URL + SUPABASE_SERVICE_ROLE_KEY in env (.env loaded manually or exported).
 *
 * Prefer the Python path for large catalogs (native torch, batched encode):
 *   npm run embed-agents:py
 * See services/semantic-embed/README.md and BENCHMARKS.md (revert gate).
 */
import { createClient } from "@supabase/supabase-js";
import { pipeline } from "@xenova/transformers";
import { readFileSync, existsSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { dirname, join } from "node:path";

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

const url = process.env.VITE_SUPABASE_URL;
const serviceKey = process.env.SUPABASE_SERVICE_ROLE_KEY;
if (!url || !serviceKey) {
  console.error("Set VITE_SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY (service role) to run embed-agents.");
  process.exit(1);
}

const supabase = createClient(url, serviceKey);
const MODEL = "Xenova/all-MiniLM-L6-v2";

function docText(row, tags) {
  const tagLine = tags.length ? ` Tags: ${tags.join(", ")}.` : "";
  return `${row.name}. ${row.skill}. Category ${row.category}. ${row.description}${tagLine}`.slice(0, 8000);
}

async function main() {
  console.log("Loading embedding model…");
  const pipe = await pipeline("feature-extraction", MODEL);

  const { data: agents, error: aErr } = await supabase.from("agents").select("id,name,skill,category,description");
  if (aErr) throw aErr;
  if (!agents?.length) {
    console.log("No agents to embed.");
    return;
  }

  const { data: skills, error: sErr } = await supabase.from("agent_skills").select("agent_id,tag");
  if (sErr) throw sErr;
  const tagsByAgent = new Map();
  for (const s of skills ?? []) {
    const list = tagsByAgent.get(s.agent_id) ?? [];
    list.push(s.tag);
    tagsByAgent.set(s.agent_id, list);
  }

  let ok = 0;
  for (const row of agents) {
    const text = docText(row, tagsByAgent.get(row.id) ?? []);
    const out = await pipe(text, { pooling: "mean", normalize: true });
    const vec = Array.from(out.data);
    const literal = `[${vec.join(",")}]`;
    const { error: uErr } = await supabase.from("agents").update({ embedding: literal }).eq("id", row.id);
    if (uErr) {
      console.error("Update failed", row.id, uErr.message);
      continue;
    }
    ok++;
    if (ok % 10 === 0) console.log(`Embedded ${ok}/${agents.length}…`);
  }

  console.log(`Done. Updated ${ok}/${agents.length} agents.`);

  const { error: rfErr } = await supabase.rpc("refresh_agent_follows");
  if (rfErr) console.warn("refresh_agent_follows:", rfErr.message);
  else console.log("refresh_agent_follows OK.");
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
