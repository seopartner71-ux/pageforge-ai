// Frontend-facing types and helpers for AI Traffic Monitor weekly client reports.
// The deterministic math itself lives in supabase/functions/_shared/ai-traffic-weekly.ts
// so that the server and the UI always agree.

import type {
  DeliverySummary,
  WeekBotRow,
  WeekPageRow,
  WeekReferralRow,
  WeekTotals,
  WeeklyNarrative,
  WoWDelta,
} from '../../../supabase/functions/_shared/ai-traffic-weekly';

export type {
  DeliverySummary,
  WeekBotRow,
  WeekPageRow,
  WeekReferralRow,
  WeekTotals,
  WeeklyNarrative,
  WeeklyRecommendation,
  WoWDelta,
} from '../../../supabase/functions/_shared/ai-traffic-weekly';

export {
  isoWeekStart,
  previousWeekStart,
  resolveWeekRange,
} from '../../../supabase/functions/_shared/ai-traffic-weekly';

export interface AiTrafficWeeklySnapshot {
  site: { domain: string; cms_type: string; plugin_version: string | null };
  week: {
    week_start: string;
    week_end: string;
    days_elapsed: number;
    days_with_data: number;
    previous_week_start: string;
    previous_week_end: string;
  };
  totals: WeekTotals;
  previous_week_totals: WeekTotals;
  week_over_week: {
    bot_hits: WoWDelta;
    referral_hits: WoWDelta;
    verified_hits: WoWDelta;
    suspicious_hits: WoWDelta;
  };
  bots: WeekBotRow[];
  previous_week_bots: WeekBotRow[];
  referrals: WeekReferralRow[];
  previous_week_referrals: WeekReferralRow[];
  top_pages: WeekPageRow[];
  error_pages: WeekPageRow[];
  delivery: DeliverySummary;
}

export interface AiTrafficWeeklyReportRow {
  id: string;
  site_id: string;
  user_id: string;
  week_start: string;
  week_end: string;
  metrics_snapshot: AiTrafficWeeklySnapshot;
  report_json: WeeklyNarrative;
  model_id: string | null;
  created_at: string;
  updated_at: string;
}

/** "+8 (+200%)" · "−6 (−75%)" · "5 (прошлая неделя без данных)" */
export function formatWoW(delta: WoWDelta | undefined, unit = ''): string {
  if (!delta) return '—';
  const abs = `${delta.abs > 0 ? '+' : delta.abs < 0 ? '−' : ''}${Math.abs(delta.abs)}${unit}`;
  if (delta.pct === null) return `${delta.abs === 0 ? '0' : abs} · прошлая неделя без данных`;
  const pct = `${delta.pct > 0 ? '+' : delta.pct < 0 ? '−' : ''}${Math.abs(Math.round(delta.pct))}%`;
  return `${abs} · ${pct}`;
}

export function formatIsoDate(dateIso: string): string {
  const [y, m, d] = dateIso.split('-');
  return `${d}.${m}.${y}`;
}

export function formatWeekRange(startIso: string, endIso: string): string {
  return `${formatIsoDate(startIso)} — ${formatIsoDate(endIso)}`;
}
