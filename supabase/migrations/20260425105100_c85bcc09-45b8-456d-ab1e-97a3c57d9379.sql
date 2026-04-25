-- run_steps telemetry columns the orchestrator + circle-settle already write
ALTER TABLE public.run_steps
  ADD COLUMN IF NOT EXISTS payment_status text,
  ADD COLUMN IF NOT EXISTS payment_tx_hash text,
  ADD COLUMN IF NOT EXISTS payment_receipt jsonb,
  ADD COLUMN IF NOT EXISTS audit_remediation jsonb,
  ADD COLUMN IF NOT EXISTS selector_explainability jsonb;

-- payment_settlements
CREATE TABLE IF NOT EXISTS public.payment_settlements (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  run_step_id uuid REFERENCES public.run_steps(id) ON DELETE CASCADE,
  user_id uuid NOT NULL,
  amount_usdc numeric(18,6) NOT NULL,
  status text NOT NULL,
  tx_hash text,
  provider text,
  provider_ref text,
  idempotency_key text NOT NULL,
  receipt jsonb,
  created_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (run_step_id, idempotency_key)
);
ALTER TABLE public.payment_settlements ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS settlements_select_self ON public.payment_settlements;
CREATE POLICY settlements_select_self ON public.payment_settlements
  FOR SELECT USING (auth.uid() = user_id);
CREATE INDEX IF NOT EXISTS idx_settlements_user ON public.payment_settlements(user_id);
CREATE INDEX IF NOT EXISTS idx_settlements_run_step ON public.payment_settlements(run_step_id);

-- gateway_balance_cache
CREATE TABLE IF NOT EXISTS public.gateway_balance_cache (
  user_id uuid PRIMARY KEY,
  spendable_balance_usdc numeric(18,6) NOT NULL DEFAULT 0,
  source text NOT NULL DEFAULT 'fallback',
  stale boolean NOT NULL DEFAULT true,
  fetched_at timestamptz NOT NULL DEFAULT now()
);
ALTER TABLE public.gateway_balance_cache ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS gateway_cache_select_self ON public.gateway_balance_cache;
CREATE POLICY gateway_cache_select_self ON public.gateway_balance_cache
  FOR SELECT USING (auth.uid() = user_id);

-- system_feature_flags
CREATE TABLE IF NOT EXISTS public.system_feature_flags (
  key text PRIMARY KEY,
  enabled boolean NOT NULL DEFAULT false,
  updated_at timestamptz NOT NULL DEFAULT now()
);
ALTER TABLE public.system_feature_flags ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS flags_select_all ON public.system_feature_flags;
CREATE POLICY flags_select_all ON public.system_feature_flags
  FOR SELECT USING (true);
INSERT INTO public.system_feature_flags (key, enabled) VALUES
  ('bridge_enabled', false),
  ('gateway_enabled', true),
  ('circle_wallet_provisioning', true)
ON CONFLICT (key) DO NOTHING;

-- circle_wallets
CREATE TABLE IF NOT EXISTS public.circle_wallets (
  user_id uuid PRIMARY KEY,
  circle_wallet_id text,
  address text,
  chain text NOT NULL DEFAULT 'arc',
  status text NOT NULL DEFAULT 'pending',
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);
ALTER TABLE public.circle_wallets ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS circle_wallets_select_self ON public.circle_wallets;
CREATE POLICY circle_wallets_select_self ON public.circle_wallets
  FOR SELECT USING (auth.uid() = user_id);

-- Realtime for the live-updating UIs
ALTER PUBLICATION supabase_realtime ADD TABLE public.payment_settlements;
ALTER PUBLICATION supabase_realtime ADD TABLE public.gateway_balance_cache;
ALTER PUBLICATION supabase_realtime ADD TABLE public.system_feature_flags;
ALTER PUBLICATION supabase_realtime ADD TABLE public.circle_wallets;