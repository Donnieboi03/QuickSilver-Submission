DELETE FROM public.trust_events WHERE run_step_id IS NOT NULL;
DELETE FROM public.reviews;
DELETE FROM public.run_steps;
DELETE FROM public.runs;