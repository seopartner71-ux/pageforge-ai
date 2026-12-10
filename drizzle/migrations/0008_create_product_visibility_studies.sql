CREATE TABLE public.product_visibility_studies (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL DEFAULT auth.uid(),
  project_id uuid REFERENCES public.projects(id) ON DELETE SET NULL,
  domain text NOT NULL,
  title text NOT NULL,
  period_label text NOT NULL DEFAULT '',
  period_start date,
  period_end date,
  regions text NOT NULL DEFAULT '',
  specialist_comment text NOT NULL DEFAULT '',
  status text NOT NULL DEFAULT 'draft',
  sources jsonb NOT NULL DEFAULT '[]'::jsonb,
  metrics jsonb,
  issues jsonb NOT NULL DEFAULT '[]'::jsonb,
  ai jsonb,
  ai_status text NOT NULL DEFAULT 'none',
  ai_error text,
  tasks jsonb NOT NULL DEFAULT '[]'::jsonb,
  report_settings jsonb NOT NULL DEFAULT '{}'::jsonb,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX product_visibility_studies_user_created_idx ON public.product_visibility_studies (user_id, created_at DESC);
CREATE INDEX product_visibility_studies_project_idx ON public.product_visibility_studies (project_id);
ALTER TABLE public.product_visibility_studies ENABLE ROW LEVEL SECURITY;
CREATE POLICY "pv select own" ON public.product_visibility_studies FOR SELECT TO authenticated USING (user_id = (select auth.uid()));
CREATE POLICY "pv insert own" ON public.product_visibility_studies FOR INSERT TO authenticated WITH CHECK (
  user_id = (select auth.uid()) AND (project_id IS NULL OR project_id IN (select p.id from public.projects p where p.user_id = (select auth.uid()))));
CREATE POLICY "pv update own" ON public.product_visibility_studies FOR UPDATE TO authenticated USING (user_id = (select auth.uid())) WITH CHECK (
  user_id = (select auth.uid()) AND (project_id IS NULL OR project_id IN (select p.id from public.projects p where p.user_id = (select auth.uid()))));
CREATE POLICY "pv delete own" ON public.product_visibility_studies FOR DELETE TO authenticated USING (user_id = (select auth.uid()));
CREATE TRIGGER product_visibility_studies_updated_at BEFORE UPDATE ON public.product_visibility_studies FOR EACH ROW EXECUTE FUNCTION public.update_updated_at_column();

CREATE POLICY "pv files select own" ON storage.objects FOR SELECT TO authenticated USING (bucket_id = 'product-visibility' AND (storage.foldername(name))[1] = (select auth.uid())::text);
CREATE POLICY "pv files insert own" ON storage.objects FOR INSERT TO authenticated WITH CHECK (bucket_id = 'product-visibility' AND (storage.foldername(name))[1] = (select auth.uid())::text);
CREATE POLICY "pv files delete own" ON storage.objects FOR DELETE TO authenticated USING (bucket_id = 'product-visibility' AND (storage.foldername(name))[1] = (select auth.uid())::text);