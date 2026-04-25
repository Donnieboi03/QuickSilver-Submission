ALTER PUBLICATION supabase_realtime ADD TABLE public.run_steps;
ALTER TABLE public.run_steps REPLICA IDENTITY FULL;