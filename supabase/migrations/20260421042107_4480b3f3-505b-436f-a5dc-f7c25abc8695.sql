-- 1. Wallets: missing INSERT policy (defense in depth — handle_new_user trigger is SECURITY DEFINER and unaffected)
CREATE POLICY "wallets_insert_self"
  ON public.wallets
  FOR INSERT
  TO authenticated
  WITH CHECK (auth.uid() = user_id);

-- 2. Realtime: lock down channel subscriptions so each user only receives their own data.
-- Enable RLS on realtime.messages (no-op if already enabled) and add a tight policy.
ALTER TABLE realtime.messages ENABLE ROW LEVEL SECURITY;

-- Drop any prior policy with the same name to keep the migration idempotent.
DROP POLICY IF EXISTS "realtime_authenticated_self_only" ON realtime.messages;

-- Allow authenticated users to receive Realtime messages only on topics
-- that explicitly encode their own user_id (e.g. "wallet-<uid>-...").
-- This blocks subscriptions to other users' postgres_changes streams.
CREATE POLICY "realtime_authenticated_self_only"
  ON realtime.messages
  FOR SELECT
  TO authenticated
  USING (
    realtime.topic() LIKE ('%' || auth.uid()::text || '%')
  );