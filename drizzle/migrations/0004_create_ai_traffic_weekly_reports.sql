CREATE TABLE public.ai_traffic_weekly_reports (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  site_id UUID NOT NULL REFERENCES public.ai_traffic_sites(id) ON DELETE CASCADE,
  user_id UUID NOT NULL,
  week_start DATE NOT NULL,
  week_end DATE NOT NULL,
  metrics_snapshot JSONB NOT NULL DEFAULT '{}'::jsonb,
  report_json JSONB NOT NULL,
  model_id TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  UNIQUE (site_id, week_start),
  CHECK (week_end >= week_start)
);

CREATE INDEX idx_ai_traffic_weekly_site_week
  ON public.ai_traffic_weekly_reports (site_id, week_start DESC);

GRANT SELECT, DELETE ON public.ai_traffic_weekly_reports TO authenticated;
GRANT ALL ON public.ai_traffic_weekly_reports TO service_role;

ALTER TABLE public.ai_traffic_weekly_reports ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Users read own ai_traffic_weekly_reports"
  ON public.ai_traffic_weekly_reports FOR SELECT TO authenticated
  USING (auth.uid() = user_id);

CREATE POLICY "Users delete own ai_traffic_weekly_reports"
  ON public.ai_traffic_weekly_reports FOR DELETE TO authenticated
  USING (auth.uid() = user_id);