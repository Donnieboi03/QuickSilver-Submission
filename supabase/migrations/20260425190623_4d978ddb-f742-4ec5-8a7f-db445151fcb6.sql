-- search_agents_semantic uses CREATE TEMP TABLE internally (it materializes
-- the candidate set, runs PageRank iterations, and returns the fused score).
-- Postgres rejects DDL like CREATE TABLE inside STABLE functions, so the RPC
-- has been failing with `0A000: CREATE TABLE AS is not allowed in a
-- non-volatile function` on every search call. The client falls back to
-- substring match, which means natural-language queries like "Google LLM
-- Model capabilities" return zero hits because no agent literally contains
-- that phrase. Marking the function VOLATILE is the correct fix.
ALTER FUNCTION public.search_agents_semantic(
  vector, integer, integer, text, numeric, numeric, integer, integer, integer
) VOLATILE;