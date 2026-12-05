DROP POLICY IF EXISTS "Public can view site config" ON public.site_config;

CREATE POLICY "Anon can view public footer links"
ON public.site_config
FOR SELECT
TO anon
USING (key = 'footer_links');

CREATE POLICY "Authenticated can view public config and admins all"
ON public.site_config
FOR SELECT
TO authenticated
USING (
  key = 'footer_links'
  OR public.has_role(auth.uid(), 'admin'::public.app_role)
);

DROP POLICY IF EXISTS "Authenticated read ai_traffic_bot_rules" ON public.ai_traffic_bot_rules;

CREATE POLICY "Approved users and admins can view bot rules"
ON public.ai_traffic_bot_rules
FOR SELECT
TO authenticated
USING (
  public.has_role(auth.uid(), 'admin'::public.app_role)
  OR (
    is_active = true
    AND EXISTS (
      SELECT 1
      FROM public.profiles p
      WHERE p.user_id = auth.uid()
        AND p.is_approved = true
    )
  )
);