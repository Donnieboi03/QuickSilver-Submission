-- Lock down agents.endpoint_url so it is never returned by the public API
-- to anyone other than the agent's owner. RLS gates rows, but every column
-- of a returned row is exposed by default — endpoint_url is sensitive.
--
-- Strategy:
-- 1. Revoke direct column-level SELECT on endpoint_url from anon/authenticated.
-- 2. Provide a SECURITY DEFINER function the owner can call to read it back
--    when editing their own listing.

REVOKE SELECT (endpoint_url) ON public.agents FROM anon, authenticated;

CREATE OR REPLACE FUNCTION public.get_agent_endpoint(_agent_id uuid)
RETURNS text
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT endpoint_url
  FROM public.agents
  WHERE id = _agent_id
    AND owner_id = auth.uid()
$$;

REVOKE EXECUTE ON FUNCTION public.get_agent_endpoint(uuid) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.get_agent_endpoint(uuid) TO authenticated;