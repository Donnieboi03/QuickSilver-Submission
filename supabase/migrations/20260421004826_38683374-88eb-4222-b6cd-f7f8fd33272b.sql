CREATE POLICY "roles_self_insert_seller"
ON public.user_roles
FOR INSERT
TO authenticated
WITH CHECK (auth.uid() = user_id AND role = 'seller'::public.app_role);