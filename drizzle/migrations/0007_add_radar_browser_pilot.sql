CREATE TABLE public.radar_browser_batches (
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
 user_id uuid NOT NULL,
 project_id uuid NOT NULL REFERENCES public.radar_projects(id) ON DELETE CASCADE,
 status text NOT NULL DEFAULT 'queued' CHECK (status IN ('queued','running','completed','cancelled','failed')),
 max_cost_per_check numeric NOT NULL DEFAULT 0.25 CHECK (max_cost_per_check > 0 AND max_cost_per_check <= 1),
 created_at timestamptz NOT NULL DEFAULT now(),
 completed_at timestamptz,
 error_message text
);
GRANT SELECT ON public.radar_browser_batches TO authenticated;
GRANT ALL ON public.radar_browser_batches TO service_role;
ALTER TABLE public.radar_browser_batches ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Owners read browser batches" ON public.radar_browser_batches FOR SELECT TO authenticated USING (user_id = (SELECT auth.uid()));
CREATE UNIQUE INDEX radar_browser_one_active ON public.radar_browser_batches(user_id) WHERE status IN ('queued','running');
CREATE INDEX radar_browser_batches_project ON public.radar_browser_batches(project_id, created_at DESC);
CREATE TABLE public.radar_browser_checks (
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
 batch_id uuid NOT NULL REFERENCES public.radar_browser_batches(id) ON DELETE CASCADE,
 user_id uuid NOT NULL,
 platform text NOT NULL CHECK (platform IN ('chatgpt','gemini','perplexity')),
 query_text text NOT NULL CHECK (char_length(query_text) BETWEEN 2 AND 1000),
 sequence integer NOT NULL,
 status text NOT NULL DEFAULT 'queued' CHECK (status IN ('queued','starting','running','captured','unavailable','failed','cancelled','uncertain')),
 provider_run_id uuid,
 provider_session_id uuid,
 provider_workspace_id uuid,
 answer_text text,
 answer_url text,
 sources jsonb NOT NULL DEFAULT '[]',
 evidence_files jsonb NOT NULL DEFAULT '[]',
 brand_mentioned boolean,
 domain_linked boolean,
 competitor_domains text[] NOT NULL DEFAULT '{}',
 model_cost_usd numeric,
 error_message text,
 started_at timestamptz,
 checked_at timestamptz,
 created_at timestamptz NOT NULL DEFAULT now(),
 UNIQUE(batch_id, sequence)
);
GRANT SELECT ON public.radar_browser_checks TO authenticated;
GRANT ALL ON public.radar_browser_checks TO service_role;
ALTER TABLE public.radar_browser_checks ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Owners read browser checks" ON public.radar_browser_checks FOR SELECT TO authenticated USING (user_id = (SELECT auth.uid()));
CREATE INDEX radar_browser_checks_batch ON public.radar_browser_checks(batch_id, sequence);
CREATE UNIQUE INDEX radar_browser_one_dispatch ON public.radar_browser_checks(batch_id) WHERE status IN ('starting','running','uncertain');
COMMENT ON TABLE public.radar_browser_checks IS 'Browser-observed pilot evidence; unavailable/error checks have null metrics and are never mixed with API radar results.';