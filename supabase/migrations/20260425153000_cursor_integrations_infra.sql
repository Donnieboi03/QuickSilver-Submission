-- Cursor-only integrations infra: settlement telemetry, wallet provisioning,
-- gateway/bridge feature flags, and selector/audit explainability payloads.

ALTER TABLE public.run_steps
  ADD COLUMN IF NOT EXISTS payment_status text,
  ADD COLUMN IF NOT EXISTS payment_failure_kind text,
  ADD COLUMN IF NOT EXISTS payment_receipt jsonb,
  ADD COLUMN IF NOT EXISTS payment_tx_hash text,
  ADD COLUMN IF NOT EXISTS facilitator_verified boolean,
  ADD COLUMN IF NOT EXISTS facilitator_reason text,
  ADD COLUMN IF NOT EXISTS selector_explainability jsonb,
  ADD COLUMN IF NOT EXISTS audit_remediation jsonb;

CREATE TABLE IF NOT EXISTS public.payment_settlements (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  run_step_id uuid NOT NULL REFERENCES public.run_steps(id) ON DELETE CASCADE,
  user_id uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  amount_usdc numeric(18,6) NOT NULL,
  status text NOT NULL CHECK (status IN ('attempted','verified','settled','refunded','failed')),
  tx_hash text,
  provider text NOT NULL DEFAULT 'circle',
  provider_ref text,
  idempotency_key text NOT NULL,
  receipt jsonb NOT NULL DEFAULT '{}'::jsonb,
  failure_kind text,
  failure_reason text,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (run_step_id, idempotency_key)
);

CREATE TABLE IF NOT EXISTS public.user_wallet_providers (
  user_id uuid PRIMARY KEY REFERENCES auth.users(id) ON DELETE CASCADE,
  provider text NOT NULL DEFAULT 'circle',
  wallet_set_id text,
  wallet_id text,
  wallet_address text,
  status text NOT NULL DEFAULT 'provisioned',
  metadata jsonb NOT NULL DEFAULT '{}'::jsonb,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS public.gateway_balance_cache (
  user_id uuid PRIMARY KEY REFERENCES auth.users(id) ON DELETE CASCADE,
  spendable_balance_usdc numeric(18,6) NOT NULL DEFAULT 0,
  source text NOT NULL DEFAULT 'fallback',
  stale boolean NOT NULL DEFAULT true,
  provider_ref text,
  fetched_at timestamptz NOT NULL DEFAULT now(),
  raw_payload jsonb NOT NULL DEFAULT '{}'::jsonb
);

CREATE TABLE IF NOT EXISTS public.system_feature_flags (
  key text PRIMARY KEY,
  enabled boolean NOT NULL DEFAULT false,
  metadata jsonb NOT NULL DEFAULT '{}'::jsonb,
  updated_at timestamptz NOT NULL DEFAULT now()
);

INSERT INTO public.system_feature_flags (key, enabled)
VALUES
  ('bridge_enabled', false),
  ('gateway_enabled', false)
ON CONFLICT (key) DO NOTHING;

ALTER TABLE public.payment_settlements ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.user_wallet_providers ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.gateway_balance_cache ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.system_feature_flags ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS payment_settlements_select_self ON public.payment_settlements;
CREATE POLICY payment_settlements_select_self ON public.payment_settlements
  FOR SELECT USING (auth.uid() = user_id);
DROP POLICY IF EXISTS payment_settlements_service_write ON public.payment_settlements;
CREATE POLICY payment_settlements_service_write ON public.payment_settlements
  FOR ALL TO service_role USING (true) WITH CHECK (true);

DROP POLICY IF EXISTS user_wallet_providers_select_self ON public.user_wallet_providers;
CREATE POLICY user_wallet_providers_select_self ON public.user_wallet_providers
  FOR SELECT USING (auth.uid() = user_id);
DROP POLICY IF EXISTS user_wallet_providers_service_write ON public.user_wallet_providers;
CREATE POLICY user_wallet_providers_service_write ON public.user_wallet_providers
  FOR ALL TO service_role USING (true) WITH CHECK (true);

DROP POLICY IF EXISTS gateway_balance_cache_select_self ON public.gateway_balance_cache;
CREATE POLICY gateway_balance_cache_select_self ON public.gateway_balance_cache
  FOR SELECT USING (auth.uid() = user_id);
DROP POLICY IF EXISTS gateway_balance_cache_service_write ON public.gateway_balance_cache;
CREATE POLICY gateway_balance_cache_service_write ON public.gateway_balance_cache
  FOR ALL TO service_role USING (true) WITH CHECK (true);

DROP POLICY IF EXISTS system_feature_flags_select_all ON public.system_feature_flags;
CREATE POLICY system_feature_flags_select_all ON public.system_feature_flags
  FOR SELECT USING (true);
DROP POLICY IF EXISTS system_feature_flags_service_write ON public.system_feature_flags;
CREATE POLICY system_feature_flags_service_write ON public.system_feature_flags
  FOR ALL TO service_role USING (true) WITH CHECK (true);
