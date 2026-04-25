#!/usr/bin/env node
import { existsSync, readFileSync } from "node:fs";
import { join } from "node:path";

const root = process.cwd();
const envPath = join(root, ".env");
const raw = existsSync(envPath) ? readFileSync(envPath, "utf8") : "";
const env = {};
for (const line of raw.split("\n")) {
  const m = line.match(/^\s*([^#=\s]+)\s*=(.*)$/);
  if (!m) continue;
  env[m[1]] = m[2].trim().replace(/^['"]|['"]$/g, "");
}

const groups = [
  {
    rank: "core",
    required: ["VITE_SUPABASE_URL", "VITE_SUPABASE_PUBLISHABLE_KEY", "SUPABASE_SERVICE_ROLE_KEY"],
  },
  {
    rank: "rank1_nanopayments",
    required: ["VITE_X402_INVOKER_URL", "X402_INVOKER_PORT", "X402_SIGNER_MODE"],
  },
  {
    rank: "rank2_facilitator",
    required: ["X402_FACILITATOR_URL"],
  },
  {
    rank: "rank3_wallets",
    required: ["CIRCLE_API_KEY", "CIRCLE_ENTITY_SECRET", "VITE_WALLET_PROVIDER"],
  },
  {
    rank: "rank4_gemini",
    required: ["GEMINI_API_KEY"],
    optional: ["GEMINI_MODEL"],
  },
];

let failed = false;
for (const g of groups) {
  const missing = g.required.filter((k) => !env[k]);
  if (missing.length) {
    failed = true;
    console.error(`✗ ${g.rank}: missing ${missing.join(", ")}`);
  } else {
    console.log(`✓ ${g.rank}: required vars present`);
  }
}

const signerMode = env.X402_SIGNER_MODE || "circle_managed";
if (signerMode === "raw_key") {
  if (!env.X402_EVM_PRIVATE_KEY) {
    failed = true;
    console.error("✗ rank1_nanopayments(raw_key): missing X402_EVM_PRIVATE_KEY");
  } else {
    console.log("✓ rank1_nanopayments(raw_key): signer key present");
  }
} else if (signerMode === "circle_managed") {
  const missing = ["CIRCLE_API_KEY", "CIRCLE_ENTITY_SECRET"].filter((k) => !env[k]);
  if (missing.length) {
    failed = true;
    console.error(`✗ rank1_nanopayments(circle_managed): missing ${missing.join(", ")}`);
  } else {
    console.log("✓ rank1_nanopayments(circle_managed): circle signer env present");
  }
} else {
  failed = true;
  console.error(`✗ rank1_nanopayments: unsupported X402_SIGNER_MODE=${signerMode}`);
}

if (failed) {
  console.error("\nSet missing variables in .env before running backend integrations.");
  process.exit(1);
}
console.log("\nEnvironment validation passed.");

if (env.VITE_SEMANTIC_EMBED_URL) {
  console.log(
    "\nℹ optional semantic-embed: VITE_SEMANTIC_EMBED_URL is set — run `npm run semantic-embed` (Python on :8099) or your deployed URL so discovery embed calls succeed.",
  );
  console.log(
    "  Record before/after timings in services/semantic-embed/BENCHMARKS.md; revert if gates in that doc are not met.",
  );
}
