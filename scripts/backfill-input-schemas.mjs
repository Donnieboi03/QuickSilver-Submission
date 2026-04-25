#!/usr/bin/env node
/**
 * Backfills `agents.input_schema` for the 120 bootstrap agents by calling the
 * `infer-agent-schema` edge function with the service-role key.
 *
 * Usage:
 *   SUPABASE_URL=... SUPABASE_SERVICE_ROLE_KEY=... \
 *   node scripts/backfill-input-schemas.mjs [--limit=N] [--force]
 *
 * Defaults to skipping agents whose input_schema already has > 1 property
 * (i.e. already enriched). Pass --force to overwrite.
 */
import { createClient } from "@supabase/supabase-js";

const SUPABASE_URL = process.env.SUPABASE_URL;
const SERVICE_ROLE = process.env.SUPABASE_SERVICE_ROLE_KEY;
if (!SUPABASE_URL || !SERVICE_ROLE) {
  console.error("Set SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY env vars.");
  process.exit(1);
}

const args = new Set(process.argv.slice(2));
const limitArg = [...args].find((a) => a.startsWith("--limit="));
const LIMIT = limitArg ? parseInt(limitArg.split("=")[1], 10) : 120;
const FORCE = args.has("--force");

const supa = createClient(SUPABASE_URL, SERVICE_ROLE, { auth: { persistSession: false } });
const fnUrl = `${SUPABASE_URL.replace(/\/$/, "")}/functions/v1/infer-agent-schema`;

function isEnriched(schema) {
  if (!schema || typeof schema !== "object") return false;
  const props = schema.properties;
  if (!props || typeof props !== "object") return false;
  const keys = Object.keys(props);
  // The bootstrap default is { properties: { input: { type: "array" } } } — 1 key.
  return keys.length > 1 || (keys.length === 1 && keys[0] !== "input");
}

async function main() {
  const { data: agents, error } = await supa
    .from("agents")
    .select("id, name, skill, category, description, input_schema, sample_output, bootstrap_block_id")
    .not("bootstrap_block_id", "is", null)
    .order("bootstrap_block_id", { ascending: true })
    .limit(LIMIT);
  if (error) throw error;
  console.log(`Loaded ${agents.length} bootstrap agents.`);

  let inferred = 0, skipped = 0, failed = 0;
  for (const a of agents) {
    if (!FORCE && isEnriched(a.input_schema)) {
      skipped++;
      continue;
    }
    process.stdout.write(`[${a.bootstrap_block_id}] ${a.name} … `);
    try {
      const res = await fetch(fnUrl, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${SERVICE_ROLE}`,
        },
        body: JSON.stringify({
          raw: {
            name: a.name,
            skill: a.skill,
            category: String(a.category),
            description: a.description,
            sample_output: a.sample_output ?? undefined,
          },
        }),
      });
      const json = await res.json();
      if (!res.ok || !json?.ok) {
        console.log(`FAIL (${json?.reason ?? res.status})`);
        failed++;
        continue;
      }
      const { error: upErr } = await supa
        .from("agents")
        .update({ input_schema: json.schema })
        .eq("id", a.id);
      if (upErr) {
        console.log(`UPDATE FAIL (${upErr.message})`);
        failed++;
        continue;
      }
      const fieldCount = Object.keys(json.schema?.properties ?? {}).length;
      console.log(`ok (${fieldCount} fields)`);
      inferred++;
      // gentle pacing — Lovable AI rate-limits per minute.
      await new Promise((r) => setTimeout(r, 600));
    } catch (e) {
      console.log(`ERR (${e.message})`);
      failed++;
    }
  }
  console.log(`\nDone. inferred=${inferred} skipped=${skipped} failed=${failed}`);
}

main().catch((e) => { console.error(e); process.exit(1); });
