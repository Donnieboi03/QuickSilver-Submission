// Convert single-row INSERTs into one multi-row INSERT per chunk for compactness.
import { readFileSync, writeFileSync } from "node:fs";
const N_CHUNKS = 4;
for (let i = 0; i < N_CHUNKS; i++) {
  const src = readFileSync(`/tmp/aisa-seed-${i}.sql`, "utf8");
  const lines = src.split("\n").filter((l) => l.startsWith("INSERT"));
  const valuesParts = lines.map((l) => {
    const m = l.match(/VALUES \((.*)\);$/);
    return "(" + m[1] + ")";
  });
  const head =
    "INSERT INTO public.agents (name, skill, category, description, endpoint_url, pricing_unit, price_usdc, verification, latency_ms, success_rate, is_catalog_seed, is_demo_fixture, invoke_template, input_schema) VALUES\n";
  const sql = head + valuesParts.join(",\n") + ";\n";
  writeFileSync(`/tmp/aisa-multi-${i}.sql`, sql);
  console.log(`chunk ${i}: rows=${valuesParts.length} bytes=${sql.length}`);
}
