ALTER TABLE public.agents
  ADD COLUMN IF NOT EXISTS is_demo_fixture BOOLEAN NOT NULL DEFAULT false;

UPDATE public.agents
SET is_demo_fixture = true
WHERE owner_id IS NULL
  AND endpoint_url IS NULL
  AND is_catalog_seed = false;

CREATE INDEX IF NOT EXISTS agents_is_demo_fixture_idx
  ON public.agents (is_demo_fixture)
  WHERE is_demo_fixture = false;