CREATE POLICY "audits_owner_insert"
ON public.audits
FOR INSERT
TO authenticated
WITH CHECK (
  EXISTS (
    SELECT 1 FROM public.agents a
    WHERE a.id = audits.agent_id AND a.owner_id = auth.uid()
  )
);