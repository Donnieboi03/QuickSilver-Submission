DROP INDEX IF EXISTS public.agents_bootstrap_block_id_uidx;

ALTER TABLE public.agents
  ADD CONSTRAINT agents_bootstrap_block_id_key UNIQUE (bootstrap_block_id);