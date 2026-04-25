-- V2: Data Contracts on agents + Trust Graph events for shadow audit

ALTER TABLE public.agents
  ADD COLUMN IF NOT EXISTS input_schema jsonb,
  ADD COLUMN IF NOT EXISTS output_schema jsonb,
  ADD COLUMN IF NOT EXISTS sample_output jsonb;

CREATE TABLE IF NOT EXISTS public.trust_events (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  agent_id uuid NOT NULL REFERENCES public.agents(id) ON DELETE CASCADE,
  run_step_id uuid REFERENCES public.run_steps(id) ON DELETE CASCADE,
  user_id uuid REFERENCES auth.users(id) ON DELETE SET NULL,
  kind text NOT NULL CHECK (kind IN ('audit_pass','audit_fail','contract_violation','slash')),
  delta numeric(4,2) NOT NULL DEFAULT 0,
  notes text,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_trust_events_agent ON public.trust_events(agent_id);
CREATE INDEX IF NOT EXISTS idx_trust_events_user ON public.trust_events(user_id);

ALTER TABLE public.trust_events ENABLE ROW LEVEL SECURITY;

-- Buyers: can read trust events tied to their own runs
CREATE POLICY trust_events_select_buyer ON public.trust_events
  FOR SELECT USING (auth.uid() = user_id);

-- Sellers: can read trust events about their own agents
CREATE POLICY trust_events_select_seller ON public.trust_events
  FOR SELECT USING (
    EXISTS (SELECT 1 FROM public.agents a WHERE a.id = trust_events.agent_id AND a.owner_id = auth.uid())
  );

-- Buyers: can insert audit results from their own run steps
CREATE POLICY trust_events_insert_buyer ON public.trust_events
  FOR INSERT WITH CHECK (
    auth.uid() = user_id
    AND EXISTS (
      SELECT 1 FROM public.run_steps rs
      JOIN public.runs r ON r.id = rs.run_id
      WHERE rs.id = trust_events.run_step_id AND r.user_id = auth.uid()
    )
  );

ALTER PUBLICATION supabase_realtime ADD TABLE public.trust_events;
ALTER TABLE public.trust_events REPLICA IDENTITY FULL;