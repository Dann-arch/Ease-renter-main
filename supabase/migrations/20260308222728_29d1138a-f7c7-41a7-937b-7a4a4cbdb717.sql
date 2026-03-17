
-- Allow tenants to read their own payments via profile_id
CREATE POLICY "Tenants read own payments" ON public.payments
  FOR SELECT TO authenticated USING (
    EXISTS (
      SELECT 1 FROM public.tenants
      WHERE tenants.id = payments.tenant_id
      AND tenants.profile_id = auth.uid()
    )
  );

-- Allow tenants to read their own tenant record
CREATE POLICY "Tenants read own record" ON public.tenants
  FOR SELECT TO authenticated USING (profile_id = auth.uid());
