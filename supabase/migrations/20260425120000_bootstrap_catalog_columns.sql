-- Bootstrap catalog: stable block id, catalog shelf flag, probe metadata, invoke hints for x402 executor.

ALTER TABLE public.agents
  ADD COLUMN IF NOT EXISTS bootstrap_block_id integer,
  ADD COLUMN IF NOT EXISTS is_catalog_seed boolean NOT NULL DEFAULT false,
  ADD COLUMN IF NOT EXISTS probe_status text,
  ADD COLUMN IF NOT EXISTS probed_at timestamptz,
  ADD COLUMN IF NOT EXISTS invoke_template jsonb NOT NULL DEFAULT '{"httpMethod":"POST","bodyShape":"quicksilver_input"}'::jsonb;

COMMENT ON COLUMN public.agents.bootstrap_block_id IS 'Stable 1–120 id from data/bootstrap/agents.json; null for non-catalog agents.';
COMMENT ON COLUMN public.agents.is_catalog_seed IS 'When true, discovery shelves may surface the row even if verification is unverified.';
COMMENT ON COLUMN public.agents.probe_status IS 'Last automated probe outcome (e.g. ok_402_shape, timeout); optional.';
COMMENT ON COLUMN public.agents.probed_at IS 'Timestamp of last probe.';
COMMENT ON COLUMN public.agents.invoke_template IS 'HTTP contract: { httpMethod, bodyShape } for x402-call / x402-invoker.';

CREATE UNIQUE INDEX IF NOT EXISTS agents_bootstrap_block_id_uidx
  ON public.agents (bootstrap_block_id)
  WHERE bootstrap_block_id IS NOT NULL;
