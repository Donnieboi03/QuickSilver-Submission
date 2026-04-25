#!/usr/bin/env python3
"""
Backfill public.agents.embedding (384-d MiniLM) — Python path.
Loads .env from QuickSilver repo root (two levels up from this file).

Requires: VITE_SUPABASE_URL, SUPABASE_SERVICE_ROLE_KEY
"""
from __future__ import annotations

import os
import sys
from pathlib import Path

from dotenv import load_dotenv

# services/semantic-embed/cli_embed_agents.py -> repo root is parents[2]
_ROOT = Path(__file__).resolve().parents[2]
load_dotenv(_ROOT / ".env")

from supabase import create_client

from embed_core import doc_text, encode_batch, get_model, vector_to_pg_literal

BATCH = 32


def main() -> None:
    url = os.environ.get("VITE_SUPABASE_URL") or os.environ.get("SUPABASE_URL")
    key = os.environ.get("SUPABASE_SERVICE_ROLE_KEY")
    if not url or not key:
        print("Set VITE_SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY in repo .env", file=sys.stderr)
        sys.exit(1)

    supabase = create_client(url, key)

    print("Loading embedding model…")
    get_model()

    agents_res = supabase.table("agents").select("id,name,skill,category,description").execute()
    agents = agents_res.data or []
    if not agents:
        print("No agents to embed.")
        return

    skills_res = supabase.table("agent_skills").select("agent_id,tag").execute()
    skills = skills_res.data or []
    tags_by_agent: dict[str, list[str]] = {}
    for s in skills:
        aid = s["agent_id"]
        tags_by_agent.setdefault(aid, []).append(s["tag"])

    ok = 0
    n = len(agents)
    for start in range(0, n, BATCH):
        chunk = agents[start : start + BATCH]
        texts = [doc_text(row, tags_by_agent.get(row["id"], [])) for row in chunk]
        vectors = encode_batch(texts)
        for row, vec in zip(chunk, vectors, strict=True):
            literal = vector_to_pg_literal(vec)
            try:
                supabase.table("agents").update({"embedding": literal}).eq("id", row["id"]).execute()
            except Exception as ex:  # noqa: BLE001
                print("Update failed", row["id"], ex, file=sys.stderr)
                continue
            ok += 1
        if ok and ok % 10 == 0:
            print(f"Embedded {ok}/{n}…")

    print(f"Done. Updated {ok}/{n} agents.")

    try:
        supabase.rpc("refresh_agent_follows", {}).execute()
        print("refresh_agent_follows OK.")
    except Exception as ex:  # noqa: BLE001
        print("refresh_agent_follows:", ex, file=sys.stderr)


if __name__ == "__main__":
    main()
