ALTER TABLE public.agents
  ADD COLUMN IF NOT EXISTS bootstrap_block_id INTEGER,
  ADD COLUMN IF NOT EXISTS invoke_template JSONB;

CREATE UNIQUE INDEX IF NOT EXISTS agents_bootstrap_block_id_uidx
  ON public.agents (bootstrap_block_id)
  WHERE bootstrap_block_id IS NOT NULL;