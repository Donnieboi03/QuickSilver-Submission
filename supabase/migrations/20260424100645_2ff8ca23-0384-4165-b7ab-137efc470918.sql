-- ─────────────────────────────────────────────────────────────────────────
-- Active Protocol HUD + Workflow Vault foundations
-- ─────────────────────────────────────────────────────────────────────────

-- Snapshot the canvas at run time so the Vault can replay a past run as-is.
ALTER TABLE public.runs
  ADD COLUMN IF NOT EXISTS graph_snapshot jsonb;

COMMENT ON COLUMN public.runs.graph_snapshot IS
  'Frozen CanvasGraph (nodes+edges+positions) at run start. Used by Workflow Vault to restore exact past sessions even if agents have since updated.';

-- Aggregate-only network pulse. SECURITY DEFINER so anon/auth users get global
-- counts without bypassing the per-row RLS on run_steps / trust_events.
CREATE OR REPLACE FUNCTION public.protocol_pulse()
RETURNS TABLE (
  tasks_24h integer,
  volume_24h numeric,
  audit_queue integer,
  audit_fails_24h integer
)
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT
    (SELECT count(*)::integer FROM public.run_steps WHERE created_at > now() - interval '24 hours'),
    (SELECT coalesce(sum(price), 0)::numeric FROM public.run_steps WHERE created_at > now() - interval '24 hours'),
    (SELECT count(*)::integer FROM public.audits WHERE status = 'pending'),
    (SELECT count(*)::integer FROM public.trust_events
       WHERE kind IN ('audit_fail', 'contract_violation')
         AND created_at > now() - interval '24 hours');
$$;

REVOKE ALL ON FUNCTION public.protocol_pulse() FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.protocol_pulse() TO anon, authenticated;

-- Anonymized recent settlements for the marquee ticker. Returns short_agent_id
-- (first 6 chars of UUID) and skill — no user_ids, no full agent ids.
CREATE OR REPLACE FUNCTION public.recent_settlements(limit_n integer DEFAULT 12)
RETURNS TABLE (
  short_agent_id text,
  agent_name text,
  skill text,
  price numeric,
  created_at timestamptz
)
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT
    substr(rs.agent_id::text, 1, 8) AS short_agent_id,
    coalesce(a.name, 'unknown') AS agent_name,
    rs.skill,
    rs.price,
    rs.created_at
  FROM public.run_steps rs
  LEFT JOIN public.agents a ON a.id = rs.agent_id
  WHERE rs.agent_id IS NOT NULL
  ORDER BY rs.created_at DESC
  LIMIT greatest(1, least(limit_n, 50));
$$;

REVOKE ALL ON FUNCTION public.recent_settlements(integer) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.recent_settlements(integer) TO anon, authenticated;