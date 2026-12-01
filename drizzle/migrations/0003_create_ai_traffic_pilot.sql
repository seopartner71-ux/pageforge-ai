-- 1. Connected WordPress sites
CREATE TABLE public.ai_traffic_sites (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL,
  name TEXT NOT NULL,
  domain TEXT NOT NULL,
  cms_type TEXT NOT NULL DEFAULT 'wordpress',
  key_prefix TEXT NOT NULL,
  public_token TEXT NOT NULL UNIQUE,
  status TEXT NOT NULL DEFAULT 'active',
  monthly_event_limit INTEGER NOT NULL DEFAULT 250000 CHECK (monthly_event_limit >= 1000 AND monthly_event_limit <= 5000000),
  events_this_month INTEGER NOT NULL DEFAULT 0 CHECK (events_this_month >= 0),
  month_reset_at TIMESTAMPTZ NOT NULL DEFAULT date_trunc('month', now()),
  raw_retention_days INTEGER NOT NULL DEFAULT 14 CHECK (raw_retention_days >= 1 AND raw_retention_days <= 90),
  collect_js_referrals BOOLEAN NOT NULL DEFAULT true,
  plugin_version TEXT,
  last_event_at TIMESTAMPTZ,
  last_heartbeat_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX idx_ai_traffic_sites_user_id ON public.ai_traffic_sites (user_id);
CREATE INDEX idx_ai_traffic_sites_domain ON public.ai_traffic_sites (domain);

GRANT SELECT, INSERT, UPDATE, DELETE ON public.ai_traffic_sites TO authenticated;
GRANT ALL ON public.ai_traffic_sites TO service_role;

ALTER TABLE public.ai_traffic_sites ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Users read own ai_traffic_sites"
  ON public.ai_traffic_sites FOR SELECT TO authenticated
  USING (auth.uid() = user_id);

CREATE POLICY "Users insert own ai_traffic_sites"
  ON public.ai_traffic_sites FOR INSERT TO authenticated
  WITH CHECK (auth.uid() = user_id);

CREATE POLICY "Users update own ai_traffic_sites"
  ON public.ai_traffic_sites FOR UPDATE TO authenticated
  USING (auth.uid() = user_id)
  WITH CHECK (auth.uid() = user_id);

CREATE POLICY "Users delete own ai_traffic_sites"
  ON public.ai_traffic_sites FOR DELETE TO authenticated
  USING (auth.uid() = user_id);

-- 2. Server-only secrets for ingest HMAC & API key verification
CREATE TABLE public.ai_traffic_site_secrets (
  site_id UUID PRIMARY KEY REFERENCES public.ai_traffic_sites(id) ON DELETE CASCADE,
  api_key_hash TEXT NOT NULL UNIQUE,
  signing_secret TEXT NOT NULL,
  ip_salt TEXT NOT NULL,
  rotated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

GRANT ALL ON public.ai_traffic_site_secrets TO service_role;

ALTER TABLE public.ai_traffic_site_secrets ENABLE ROW LEVEL SECURITY;

-- 3. Centralized AI bot rules & cached official IP ranges
CREATE TABLE public.ai_traffic_bot_rules (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  code TEXT NOT NULL UNIQUE,
  display_name TEXT NOT NULL,
  vendor TEXT NOT NULL,
  bot_category TEXT NOT NULL CHECK (bot_category IN ('training', 'search_indexing', 'user_triggered_fetch', 'assistant', 'other')),
  ua_patterns TEXT[] NOT NULL DEFAULT '{}',
  verification_method TEXT NOT NULL CHECK (verification_method IN ('official_ip_ranges', 'ua_only')),
  official_ip_cidrs TEXT[] NOT NULL DEFAULT '{}',
  source_url TEXT,
  rule_version TEXT NOT NULL DEFAULT '1.0',
  verified_at TIMESTAMPTZ,
  is_active BOOLEAN NOT NULL DEFAULT true,
  notes TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

GRANT SELECT ON public.ai_traffic_bot_rules TO authenticated;
GRANT ALL ON public.ai_traffic_bot_rules TO service_role;

ALTER TABLE public.ai_traffic_bot_rules ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Authenticated read ai_traffic_bot_rules"
  ON public.ai_traffic_bot_rules FOR SELECT TO authenticated
  USING (true);

INSERT INTO public.ai_traffic_bot_rules
  (code, display_name, vendor, bot_category, ua_patterns, verification_method, official_ip_cidrs, source_url, rule_version, notes)
VALUES
  ('gptbot', 'GPTBot', 'OpenAI', 'training', ARRAY['GPTBot'], 'official_ip_ranges', '{}', 'https://openai.com/gptbot.json', '1.0', 'Краулер обучения моделей OpenAI. Подлинность проверяется по официальным CIDR OpenAI.'),
  ('oai_searchbot', 'OAI-SearchBot', 'OpenAI', 'search_indexing', ARRAY['OAI-SearchBot'], 'official_ip_ranges', '{}', 'https://openai.com/searchbot.json', '1.0', 'Поисковый индексатор ChatGPT Search. Подлинность проверяется по официальным CIDR OpenAI.'),
  ('chatgpt_user', 'ChatGPT-User', 'OpenAI', 'user_triggered_fetch', ARRAY['ChatGPT-User'], 'official_ip_ranges', '{}', 'https://openai.com/chatgpt-user.json', '1.0', 'Запрос страницы по действию пользователя в ChatGPT (не переход человека на сайт). Проверяется по официальным CIDR OpenAI.'),
  ('perplexitybot', 'PerplexityBot', 'Perplexity', 'search_indexing', ARRAY['PerplexityBot'], 'official_ip_ranges', '{}', 'https://www.perplexity.ai/perplexitybot.json', '1.0', 'Поисковый краулер Perplexity. Подлинность проверяется по официальным CIDR Perplexity.'),
  ('perplexity_user', 'Perplexity-User', 'Perplexity', 'user_triggered_fetch', ARRAY['Perplexity-User'], 'official_ip_ranges', '{}', 'https://www.perplexity.ai/perplexity-user.json', '1.0', 'Запрос страницы по действию пользователя в Perplexity (не переход человека). Проверяется по официальным CIDR Perplexity.'),
  ('claudebot', 'ClaudeBot', 'Anthropic', 'training', ARRAY['ClaudeBot', 'anthropic-ai'], 'ua_only', '{}', 'https://support.anthropic.com', '1.0', 'Краулер Anthropic. Официальный машиночитаемый список CIDR не кэширован — максимальный статус Probable.'),
  ('claude_searchbot', 'Claude-SearchBot', 'Anthropic', 'search_indexing', ARRAY['Claude-SearchBot'], 'ua_only', '{}', 'https://support.anthropic.com', '1.0', 'Поисковый бот Anthropic. Проверка по User-Agent (статус Probable).'),
  ('claude_user', 'Claude-User', 'Anthropic', 'user_triggered_fetch', ARRAY['Claude-User', 'Claude-Web'], 'ua_only', '{}', 'https://support.anthropic.com', '1.0', 'Запрос страницы по действию пользователя Claude (не человеческий визит). Статус Probable.'),
  ('google_extended', 'Google-Extended', 'Google', 'training', ARRAY['Google-Extended'], 'ua_only', '{}', 'https://developers.google.com/search/docs/crawling-indexing/google-common-crawlers', '1.0', 'Токен доступа Google для AI-моделей. Статус Probable без rDNS-подтверждения.'),
  ('applebot_extended', 'Applebot-Extended', 'Apple', 'training', ARRAY['Applebot-Extended'], 'ua_only', '{}', 'https://support.apple.com/en-us/119829', '1.0', 'Расширенный краулер Apple Intelligence. Статус Probable.'),
  ('bytespider', 'Bytespider', 'ByteDance', 'training', ARRAY['Bytespider'], 'ua_only', '{}', NULL, '1.0', 'Краулер ByteDance. Официальные диапазоны IP не публикуются — статус Probable.'),
  ('meta_externalagent', 'Meta-ExternalAgent', 'Meta', 'training', ARRAY['meta-externalagent', 'Meta-ExternalFetcher', 'FacebookBot'], 'ua_only', '{}', 'https://developers.facebook.com/docs/sharing/webmasters/web-crawlers', '1.0', 'AI-краулер Meta. Статус Probable.'),
  ('amazonbot', 'Amazonbot', 'Amazon', 'search_indexing', ARRAY['Amazonbot'], 'ua_only', '{}', 'https://developer.amazon.com/support/amazonbot', '1.0', 'Краулер Amazon / Alexa. Статус Probable.'),
  ('deepseekbot', 'DeepSeekBot', 'DeepSeek', 'training', ARRAY['DeepSeekBot'], 'ua_only', '{}', NULL, '1.0', 'Краулер DeepSeek. Официальные диапазоны IP не публикуются — статус Probable.'),
  ('yandex_additional', 'YandexAdditionalBot', 'Яндекс', 'assistant', ARRAY['YandexAdditionalBot', 'YandexAdditional'], 'ua_only', '{}', 'https://yandex.ru/support/webmaster/robot-workings/check-yandex-robots.html', '1.0', 'Дополнительный робот Яндекса (Нейро / Алиса). Проверка в WordPress-пилоте по UA (статус Probable).')
ON CONFLICT (code) DO NOTHING;

-- 4. Raw events log (short retention, no raw IP stored)
CREATE TABLE public.ai_traffic_events (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  site_id UUID NOT NULL REFERENCES public.ai_traffic_sites(id) ON DELETE CASCADE,
  user_id UUID NOT NULL,
  event_id TEXT NOT NULL,
  event_type TEXT NOT NULL CHECK (event_type IN ('ai_bot', 'ai_referral')),
  source_channel TEXT NOT NULL CHECK (source_channel IN ('wordpress_php', 'js_beacon', 'diagnostic_ping')),
  occurred_at TIMESTAMPTZ NOT NULL,
  received_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  url_path TEXT NOT NULL,
  http_status SMALLINT,
  request_method TEXT DEFAULT 'GET',
  bot_code TEXT,
  bot_name TEXT,
  bot_vendor TEXT,
  bot_category TEXT,
  referral_source TEXT,
  referrer_host TEXT,
  utm_source TEXT,
  utm_medium TEXT,
  utm_campaign TEXT,
  verification_status TEXT NOT NULL CHECK (verification_status IN ('verified', 'probable', 'unverified', 'suspicious')),
  verification_reason TEXT,
  rule_version TEXT,
  ip_pseudo TEXT,
  user_agent TEXT,
  response_ms INTEGER,
  session_id TEXT,
  is_test BOOLEAN NOT NULL DEFAULT false,
  UNIQUE (site_id, event_id)
);

CREATE INDEX idx_ai_traffic_events_site_time ON public.ai_traffic_events (site_id, occurred_at DESC);
CREATE INDEX idx_ai_traffic_events_site_type ON public.ai_traffic_events (site_id, event_type, occurred_at DESC);
CREATE INDEX idx_ai_traffic_events_user ON public.ai_traffic_events (user_id);

GRANT SELECT, DELETE ON public.ai_traffic_events TO authenticated;
GRANT ALL ON public.ai_traffic_events TO service_role;

ALTER TABLE public.ai_traffic_events ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Users read own ai_traffic_events"
  ON public.ai_traffic_events FOR SELECT TO authenticated
  USING (auth.uid() = user_id);

CREATE POLICY "Users delete own ai_traffic_events"
  ON public.ai_traffic_events FOR DELETE TO authenticated
  USING (auth.uid() = user_id);

-- 5. Daily aggregates per actor & verification status
CREATE TABLE public.ai_traffic_daily_stats (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  site_id UUID NOT NULL REFERENCES public.ai_traffic_sites(id) ON DELETE CASCADE,
  user_id UUID NOT NULL,
  stat_date DATE NOT NULL,
  event_type TEXT NOT NULL CHECK (event_type IN ('ai_bot', 'ai_referral')),
  actor_key TEXT NOT NULL,
  actor_name TEXT NOT NULL,
  actor_vendor TEXT,
  bot_category TEXT,
  verification_status TEXT NOT NULL CHECK (verification_status IN ('verified', 'probable', 'unverified', 'suspicious')),
  hits_total INTEGER NOT NULL DEFAULT 0,
  status_2xx INTEGER NOT NULL DEFAULT 0,
  status_3xx INTEGER NOT NULL DEFAULT 0,
  status_403 INTEGER NOT NULL DEFAULT 0,
  status_404 INTEGER NOT NULL DEFAULT 0,
  status_5xx INTEGER NOT NULL DEFAULT 0,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  UNIQUE (site_id, stat_date, event_type, actor_key, verification_status)
);

CREATE INDEX idx_ai_traffic_daily_site_date ON public.ai_traffic_daily_stats (site_id, stat_date DESC);

GRANT SELECT, DELETE ON public.ai_traffic_daily_stats TO authenticated;
GRANT ALL ON public.ai_traffic_daily_stats TO service_role;

ALTER TABLE public.ai_traffic_daily_stats ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Users read own ai_traffic_daily_stats"
  ON public.ai_traffic_daily_stats FOR SELECT TO authenticated
  USING (auth.uid() = user_id);

CREATE POLICY "Users delete own ai_traffic_daily_stats"
  ON public.ai_traffic_daily_stats FOR DELETE TO authenticated
  USING (auth.uid() = user_id);

-- 6. Daily page-level aggregates
CREATE TABLE public.ai_traffic_page_stats (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  site_id UUID NOT NULL REFERENCES public.ai_traffic_sites(id) ON DELETE CASCADE,
  user_id UUID NOT NULL,
  stat_date DATE NOT NULL,
  url_path TEXT NOT NULL,
  bot_hits INTEGER NOT NULL DEFAULT 0,
  verified_bot_hits INTEGER NOT NULL DEFAULT 0,
  suspicious_bot_hits INTEGER NOT NULL DEFAULT 0,
  referral_hits INTEGER NOT NULL DEFAULT 0,
  status_2xx INTEGER NOT NULL DEFAULT 0,
  status_3xx INTEGER NOT NULL DEFAULT 0,
  status_403 INTEGER NOT NULL DEFAULT 0,
  status_404 INTEGER NOT NULL DEFAULT 0,
  status_5xx INTEGER NOT NULL DEFAULT 0,
  last_seen_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  UNIQUE (site_id, stat_date, url_path)
);

CREATE INDEX idx_ai_traffic_page_site_date ON public.ai_traffic_page_stats (site_id, stat_date DESC);

GRANT SELECT, DELETE ON public.ai_traffic_page_stats TO authenticated;
GRANT ALL ON public.ai_traffic_page_stats TO service_role;

ALTER TABLE public.ai_traffic_page_stats ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Users read own ai_traffic_page_stats"
  ON public.ai_traffic_page_stats FOR SELECT TO authenticated
  USING (auth.uid() = user_id);

CREATE POLICY "Users delete own ai_traffic_page_stats"
  ON public.ai_traffic_page_stats FOR DELETE TO authenticated
  USING (auth.uid() = user_id);

-- 7. Ingest batches log for delivery diagnostics and replay protection
CREATE TABLE public.ai_traffic_ingest_batches (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  site_id UUID NOT NULL REFERENCES public.ai_traffic_sites(id) ON DELETE CASCADE,
  user_id UUID NOT NULL,
  batch_id TEXT NOT NULL,
  source_channel TEXT NOT NULL,
  received_count INTEGER NOT NULL DEFAULT 0,
  accepted_count INTEGER NOT NULL DEFAULT 0,
  duplicate_count INTEGER NOT NULL DEFAULT 0,
  rejected_count INTEGER NOT NULL DEFAULT 0,
  plugin_version TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  UNIQUE (site_id, batch_id)
);

CREATE INDEX idx_ai_traffic_batches_site_time ON public.ai_traffic_ingest_batches (site_id, created_at DESC);

GRANT SELECT ON public.ai_traffic_ingest_batches TO authenticated;
GRANT ALL ON public.ai_traffic_ingest_batches TO service_role;

ALTER TABLE public.ai_traffic_ingest_batches ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Users read own ai_traffic_ingest_batches"
  ON public.ai_traffic_ingest_batches FOR SELECT TO authenticated
  USING (auth.uid() = user_id);

-- 8. Saved AI expert insights over real aggregates
CREATE TABLE public.ai_traffic_insights (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  site_id UUID NOT NULL REFERENCES public.ai_traffic_sites(id) ON DELETE CASCADE,
  user_id UUID NOT NULL,
  period_days INTEGER NOT NULL DEFAULT 30,
  metrics_snapshot JSONB NOT NULL DEFAULT '{}'::jsonb,
  insight_json JSONB NOT NULL,
  model_id TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX idx_ai_traffic_insights_site_time ON public.ai_traffic_insights (site_id, created_at DESC);

GRANT SELECT, DELETE ON public.ai_traffic_insights TO authenticated;
GRANT ALL ON public.ai_traffic_insights TO service_role;

ALTER TABLE public.ai_traffic_insights ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Users read own ai_traffic_insights"
  ON public.ai_traffic_insights FOR SELECT TO authenticated
  USING (auth.uid() = user_id);

CREATE POLICY "Users delete own ai_traffic_insights"
  ON public.ai_traffic_insights FOR DELETE TO authenticated
  USING (auth.uid() = user_id);

-- 9. Atomic batch aggregate upsert RPC (service_role only)
CREATE OR REPLACE FUNCTION public.ai_traffic_apply_batch_aggregates(
  p_site_id UUID,
  p_user_id UUID,
  p_accepted_real INTEGER,
  p_plugin_version TEXT,
  p_daily JSONB,
  p_pages JSONB
)
RETURNS VOID
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_month_start TIMESTAMPTZ := date_trunc('month', now());
  v_row JSONB;
BEGIN
  UPDATE public.ai_traffic_sites
  SET
    events_this_month = CASE
      WHEN month_reset_at < v_month_start THEN GREATEST(p_accepted_real, 0)
      ELSE events_this_month + GREATEST(p_accepted_real, 0)
    END,
    month_reset_at = CASE
      WHEN month_reset_at < v_month_start THEN v_month_start
      ELSE month_reset_at
    END,
    last_event_at = CASE WHEN p_accepted_real > 0 THEN now() ELSE last_event_at END,
    last_heartbeat_at = now(),
    plugin_version = COALESCE(NULLIF(p_plugin_version, ''), plugin_version),
    updated_at = now()
  WHERE id = p_site_id;

  IF p_daily IS NOT NULL AND jsonb_typeof(p_daily) = 'array' THEN
    FOR v_row IN SELECT * FROM jsonb_array_elements(p_daily)
    LOOP
      INSERT INTO public.ai_traffic_daily_stats (
        site_id, user_id, stat_date, event_type, actor_key, actor_name, actor_vendor,
        bot_category, verification_status, hits_total,
        status_2xx, status_3xx, status_403, status_404, status_5xx, updated_at
      )
      VALUES (
        p_site_id,
        p_user_id,
        (v_row->>'stat_date')::date,
        v_row->>'event_type',
        v_row->>'actor_key',
        v_row->>'actor_name',
        v_row->>'actor_vendor',
        v_row->>'bot_category',
        v_row->>'verification_status',
        COALESCE((v_row->>'hits_total')::int, 0),
        COALESCE((v_row->>'status_2xx')::int, 0),
        COALESCE((v_row->>'status_3xx')::int, 0),
        COALESCE((v_row->>'status_403')::int, 0),
        COALESCE((v_row->>'status_404')::int, 0),
        COALESCE((v_row->>'status_5xx')::int, 0),
        now()
      )
      ON CONFLICT (site_id, stat_date, event_type, actor_key, verification_status)
      DO UPDATE SET
        hits_total = public.ai_traffic_daily_stats.hits_total + EXCLUDED.hits_total,
        status_2xx = public.ai_traffic_daily_stats.status_2xx + EXCLUDED.status_2xx,
        status_3xx = public.ai_traffic_daily_stats.status_3xx + EXCLUDED.status_3xx,
        status_403 = public.ai_traffic_daily_stats.status_403 + EXCLUDED.status_403,
        status_404 = public.ai_traffic_daily_stats.status_404 + EXCLUDED.status_404,
        status_5xx = public.ai_traffic_daily_stats.status_5xx + EXCLUDED.status_5xx,
        updated_at = now();
    END LOOP;
  END IF;

  IF p_pages IS NOT NULL AND jsonb_typeof(p_pages) = 'array' THEN
    FOR v_row IN SELECT * FROM jsonb_array_elements(p_pages)
    LOOP
      INSERT INTO public.ai_traffic_page_stats (
        site_id, user_id, stat_date, url_path,
        bot_hits, verified_bot_hits, suspicious_bot_hits, referral_hits,
        status_2xx, status_3xx, status_403, status_404, status_5xx, last_seen_at
      )
      VALUES (
        p_site_id,
        p_user_id,
        (v_row->>'stat_date')::date,
        v_row->>'url_path',
        COALESCE((v_row->>'bot_hits')::int, 0),
        COALESCE((v_row->>'verified_bot_hits')::int, 0),
        COALESCE((v_row->>'suspicious_bot_hits')::int, 0),
        COALESCE((v_row->>'referral_hits')::int, 0),
        COALESCE((v_row->>'status_2xx')::int, 0),
        COALESCE((v_row->>'status_3xx')::int, 0),
        COALESCE((v_row->>'status_403')::int, 0),
        COALESCE((v_row->>'status_404')::int, 0),
        COALESCE((v_row->>'status_5xx')::int, 0),
        COALESCE((v_row->>'last_seen_at')::timestamptz, now())
      )
      ON CONFLICT (site_id, stat_date, url_path)
      DO UPDATE SET
        bot_hits = public.ai_traffic_page_stats.bot_hits + EXCLUDED.bot_hits,
        verified_bot_hits = public.ai_traffic_page_stats.verified_bot_hits + EXCLUDED.verified_bot_hits,
        suspicious_bot_hits = public.ai_traffic_page_stats.suspicious_bot_hits + EXCLUDED.suspicious_bot_hits,
        referral_hits = public.ai_traffic_page_stats.referral_hits + EXCLUDED.referral_hits,
        status_2xx = public.ai_traffic_page_stats.status_2xx + EXCLUDED.status_2xx,
        status_3xx = public.ai_traffic_page_stats.status_3xx + EXCLUDED.status_3xx,
        status_403 = public.ai_traffic_page_stats.status_403 + EXCLUDED.status_403,
        status_404 = public.ai_traffic_page_stats.status_404 + EXCLUDED.status_404,
        status_5xx = public.ai_traffic_page_stats.status_5xx + EXCLUDED.status_5xx,
        last_seen_at = GREATEST(public.ai_traffic_page_stats.last_seen_at, EXCLUDED.last_seen_at);
    END LOOP;
  END IF;
END;
$$;

REVOKE ALL ON FUNCTION public.ai_traffic_apply_batch_aggregates(UUID, UUID, INTEGER, TEXT, JSONB, JSONB) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.ai_traffic_apply_batch_aggregates(UUID, UUID, INTEGER, TEXT, JSONB, JSONB) TO service_role;