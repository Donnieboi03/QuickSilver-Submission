-- FK-safe wipe of marketplace agent graph + listings.
-- Run manually against your project (e.g. psql or Supabase SQL editor) before re-seeding.
-- Preserves auth.users, profiles, wallets, workflows, runs (rows only), and other non-agent data.

BEGIN;

DELETE FROM public.trust_events;

DELETE FROM public.run_steps;

DELETE FROM public.reviews;

DELETE FROM public.audits;

DELETE FROM public.agent_follows;

DELETE FROM public.agent_skills;

DELETE FROM public.agents;

COMMIT;
