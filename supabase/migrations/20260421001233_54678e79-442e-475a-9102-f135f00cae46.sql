ALTER TABLE public.agents
  ADD COLUMN IF NOT EXISTS success_rate numeric NOT NULL DEFAULT 99.0,
  ADD COLUMN IF NOT EXISTS latency_ms integer NOT NULL DEFAULT 500;

UPDATE public.agents SET
  success_rate = round((97 + random() * 2.9)::numeric, 1),
  latency_ms = (150 + floor(random() * 4800))::int
WHERE success_rate = 99.0 AND latency_ms = 500;