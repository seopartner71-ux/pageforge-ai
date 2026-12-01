export type VerificationStatus = 'verified' | 'probable' | 'unverified' | 'suspicious';
export type BotCategory = 'training' | 'search_indexing' | 'user_triggered_fetch' | 'assistant' | 'other';

export interface AiTrafficSite {
  id: string;
  user_id: string;
  name: string;
  domain: string;
  cms_type: string;
  key_prefix: string;
  public_token: string;
  status: 'active' | 'paused';
  monthly_event_limit: number;
  events_this_month: number;
  month_reset_at: string;
  raw_retention_days: number;
  collect_js_referrals: boolean;
  plugin_version: string | null;
  last_event_at: string | null;
  last_heartbeat_at: string | null;
  created_at: string;
  updated_at: string;
}

export interface SiteCredentials {
  api_key: string;
  signing_secret: string;
  public_token: string;
  ingest_url: string;
}

export interface BotRuleRow {
  id: string;
  code: string;
  display_name: string;
  vendor: string;
  bot_category: BotCategory;
  ua_patterns: string[];
  verification_method: 'official_ip_ranges' | 'ua_only';
  official_ip_cidrs: string[];
  source_url: string | null;
  rule_version: string;
  verified_at: string | null;
  is_active: boolean;
  notes: string | null;
}

export interface AiTrafficEventRow {
  id: string;
  site_id: string;
  event_id: string;
  event_type: 'ai_bot' | 'ai_referral';
  source_channel: 'wordpress_php' | 'js_beacon' | 'diagnostic_ping';
  occurred_at: string;
  received_at: string;
  url_path: string;
  http_status: number | null;
  request_method: string | null;
  bot_code: string | null;
  bot_name: string | null;
  bot_vendor: string | null;
  bot_category: string | null;
  referral_source: string | null;
  referrer_host: string | null;
  utm_source: string | null;
  utm_medium: string | null;
  utm_campaign: string | null;
  verification_status: VerificationStatus;
  verification_reason: string | null;
  rule_version: string | null;
  ip_pseudo: string | null;
  user_agent: string | null;
  response_ms: number | null;
  is_test: boolean;
}

export interface DailyStatRow {
  id: string;
  site_id: string;
  stat_date: string;
  event_type: 'ai_bot' | 'ai_referral';
  actor_key: string;
  actor_name: string;
  actor_vendor: string | null;
  bot_category: string | null;
  verification_status: VerificationStatus;
  hits_total: number;
  status_2xx: number;
  status_3xx: number;
  status_403: number;
  status_404: number;
  status_5xx: number;
}

export interface PageStatRow {
  id: string;
  site_id: string;
  stat_date: string;
  url_path: string;
  bot_hits: number;
  verified_bot_hits: number;
  suspicious_bot_hits: number;
  referral_hits: number;
  status_2xx: number;
  status_3xx: number;
  status_403: number;
  status_404: number;
  status_5xx: number;
  last_seen_at: string;
}

export interface IngestBatchRow {
  id: string;
  batch_id: string;
  source_channel: string;
  received_count: number;
  accepted_count: number;
  duplicate_count: number;
  rejected_count: number;
  plugin_version: string | null;
  created_at: string;
}

export interface AiTrafficInsightPayload {
  executive_summary: string;
  bot_access_assessment: string;
  verification_hygiene: string;
  referral_performance: string;
  critical_issues: Array<{
    priority: 'P1' | 'P2' | 'P3';
    title: string;
    evidence: string;
    action: string;
  }>;
  plugin_visibility_caveats: string[];
}

export interface AiTrafficInsightRecord {
  id: string;
  site_id: string;
  period_days: number;
  insight_json: AiTrafficInsightPayload;
  model_id: string | null;
  created_at: string;
}

export const VERIFICATION_META: Record<
  VerificationStatus,
  { label: string; short: string; tone: string }
> = {
  verified: {
    label: 'Подтверждён (IP/CIDR)',
    short: 'Verified',
    tone: 'bg-emerald-500/15 text-emerald-400 border-emerald-500/30',
  },
  probable: {
    label: 'Вероятный (UA / Referer)',
    short: 'Probable',
    tone: 'bg-blue-500/15 text-blue-400 border-blue-500/30',
  },
  unverified: {
    label: 'Не проверен',
    short: 'Unverified',
    tone: 'bg-amber-500/15 text-amber-400 border-amber-500/30',
  },
  suspicious: {
    label: 'Подозрительный (IP ≠ CIDR)',
    short: 'Suspicious',
    tone: 'bg-red-500/15 text-red-400 border-red-500/30',
  },
};

export const BOT_CATEGORY_LABELS: Record<string, string> = {
  training: 'Обучение ИИ',
  search_indexing: 'AI-поиск / индексация',
  user_triggered_fetch: 'Запрос по действию пользователя',
  assistant: 'AI-ассистент',
  other: 'Прочее',
};