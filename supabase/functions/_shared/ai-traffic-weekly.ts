// Pure, deterministic week math for AI Traffic Monitor weekly client reports.
// No npm imports here: this file is imported by both Edge Functions and the frontend.

export type WeeklyVerificationStatus = "verified" | "probable" | "unverified" | "suspicious";

export interface WeeklyDailyRow {
  stat_date: string;
  event_type: "ai_bot" | "ai_referral";
  actor_key: string;
  actor_name: string;
  actor_vendor: string | null;
  bot_category: string | null;
  verification_status: WeeklyVerificationStatus;
  hits_total: number;
  status_2xx: number;
  status_3xx: number;
  status_403: number;
  status_404: number;
  status_5xx: number;
}

export interface WeeklyPageRow {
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
}

export interface WeekRange {
  weekStart: string;
  weekEnd: string;
  daysElapsed: number;
}

export interface WeekTotals {
  botHits: number;
  referralHits: number;
  verified: number;
  probable: number;
  unverified: number;
  suspicious: number;
  s2xx: number;
  s3xx: number;
  err403: number;
  err404: number;
  err5xx: number;
  activeDays: number;
}

export interface WeekBotRow {
  actorKey: string;
  name: string;
  vendor: string;
  category: string;
  hits: number;
  verified: number;
  probable: number;
  unverified: number;
  suspicious: number;
  err403: number;
  err404: number;
  err5xx: number;
}

export interface WeekReferralRow {
  actorKey: string;
  name: string;
  hits: number;
  probable: number;
  unverified: number;
}

export interface WeekPageRow {
  urlPath: string;
  botHits: number;
  verifiedBotHits: number;
  suspiciousBotHits: number;
  referralHits: number;
  err403: number;
  err404: number;
  err5xx: number;
}

export interface WoWDelta {
  abs: number;
  pct: number | null;
}

const DATE_RE = /^\d{4}-\d{2}-\d{2}$/;

function assertDate(value: string, label: string): void {
  if (!DATE_RE.test(value)) {
    throw new Error(`${label} must be YYYY-MM-DD`);
  }
}

export function addDaysIso(dateIso: string, days: number): string {
  assertDate(dateIso, "date");
  const [y, m, d] = dateIso.split("-").map(Number);
  const dt = new Date(Date.UTC(y, m - 1, d));
  dt.setUTCDate(dt.getUTCDate() + days);
  return dt.toISOString().slice(0, 10);
}

export function diffDaysIso(fromIso: string, toIso: string): number {
  assertDate(fromIso, "from");
  assertDate(toIso, "to");
  const [fy, fm, fd] = fromIso.split("-").map(Number);
  const [ty, tm, td] = toIso.split("-").map(Number);
  return Math.round(
    (Date.UTC(ty, tm - 1, td) - Date.UTC(fy, fm - 1, fd)) / 86_400_000,
  );
}

/** Monday of the ISO week containing the given date. */
export function isoWeekStart(dateIso: string): string {
  assertDate(dateIso, "date");
  const [y, m, d] = dateIso.split("-").map(Number);
  const weekday = new Date(Date.UTC(y, m - 1, d)).getUTCDay(); // 0 = Sunday
  const offsetToMonday = weekday === 0 ? -6 : 1 - weekday;
  return addDaysIso(dateIso, offsetToMonday);
}

/**
 * Resolves the requested week against "today": the week never extends into the
 * future, so a report for the current week covers Monday..today only.
 */
export function resolveWeekRange(weekStartIso: string, todayIso: string): WeekRange {
  assertDate(weekStartIso, "weekStart");
  assertDate(todayIso, "today");
  const plannedEnd = addDaysIso(weekStartIso, 6);
  const weekEnd = plannedEnd <= todayIso ? plannedEnd : todayIso;
  const daysElapsed = diffDaysIso(weekStartIso, weekEnd) + 1;
  if (daysElapsed < 1) {
    throw new Error("weekStart is in the future");
  }
  return { weekStart: weekStartIso, weekEnd, daysElapsed };
}

export function previousWeekStart(weekStartIso: string): string {
  return addDaysIso(weekStartIso, -7);
}

function inRange(dateIso: string, range: WeekRange): boolean {
  return dateIso >= range.weekStart && dateIso <= range.weekEnd;
}

export function filterDailyInWeek(rows: WeeklyDailyRow[], range: WeekRange): WeeklyDailyRow[] {
  return rows.filter((r) => inRange(r.stat_date, range));
}

export function filterPagesInWeek(rows: WeeklyPageRow[], range: WeekRange): WeeklyPageRow[] {
  return rows.filter((r) => inRange(r.stat_date, range));
}

export function aggregateWeekTotals(daily: WeeklyDailyRow[]): WeekTotals {
  const totals: WeekTotals = {
    botHits: 0,
    referralHits: 0,
    verified: 0,
    probable: 0,
    unverified: 0,
    suspicious: 0,
    s2xx: 0,
    s3xx: 0,
    err403: 0,
    err404: 0,
    err5xx: 0,
    activeDays: 0,
  };
  const days = new Set<string>();
  for (const r of daily) {
    if (r.event_type === "ai_bot") totals.botHits += r.hits_total;
    else totals.referralHits += r.hits_total;
    if (r.verification_status === "verified") totals.verified += r.hits_total;
    else if (r.verification_status === "probable") totals.probable += r.hits_total;
    else if (r.verification_status === "unverified") totals.unverified += r.hits_total;
    else if (r.verification_status === "suspicious") totals.suspicious += r.hits_total;
    totals.s2xx += r.status_2xx;
    totals.s3xx += r.status_3xx;
    totals.err403 += r.status_403;
    totals.err404 += r.status_404;
    totals.err5xx += r.status_5xx;
    if (r.hits_total > 0) days.add(r.stat_date);
  }
  totals.activeDays = days.size;
  return totals;
}

export function aggregateWeekBots(daily: WeeklyDailyRow[]): WeekBotRow[] {
  const map = new Map<string, WeekBotRow>();
  for (const r of daily) {
    if (r.event_type !== "ai_bot") continue;
    const cur =
      map.get(r.actor_key) ??
      ({
        actorKey: r.actor_key,
        name: r.actor_name,
        vendor: r.actor_vendor ?? "—",
        category: r.bot_category ?? "other",
        hits: 0,
        verified: 0,
        probable: 0,
        unverified: 0,
        suspicious: 0,
        err403: 0,
        err404: 0,
        err5xx: 0,
      } satisfies WeekBotRow);
    cur.hits += r.hits_total;
    if (r.verification_status === "verified") cur.verified += r.hits_total;
    if (r.verification_status === "probable") cur.probable += r.hits_total;
    if (r.verification_status === "unverified") cur.unverified += r.hits_total;
    if (r.verification_status === "suspicious") cur.suspicious += r.hits_total;
    cur.err403 += r.status_403;
    cur.err404 += r.status_404;
    cur.err5xx += r.status_5xx;
    map.set(r.actor_key, cur);
  }
  return Array.from(map.values()).sort((a, b) => b.hits - a.hits);
}

export function aggregateWeekReferrals(daily: WeeklyDailyRow[]): WeekReferralRow[] {
  const map = new Map<string, WeekReferralRow>();
  for (const r of daily) {
    if (r.event_type !== "ai_referral") continue;
    const cur =
      map.get(r.actor_key) ??
      ({ actorKey: r.actor_key, name: r.actor_name, hits: 0, probable: 0, unverified: 0 } satisfies WeekReferralRow);
    cur.hits += r.hits_total;
    if (r.verification_status === "probable") cur.probable += r.hits_total;
    if (r.verification_status === "unverified") cur.unverified += r.hits_total;
    map.set(r.actor_key, cur);
  }
  return Array.from(map.values()).sort((a, b) => b.hits - a.hits);
}

export function aggregateWeekPages(pages: WeeklyPageRow[]): WeekPageRow[] {
  const map = new Map<string, WeekPageRow>();
  for (const p of pages) {
    const cur =
      map.get(p.url_path) ??
      ({
        urlPath: p.url_path,
        botHits: 0,
        verifiedBotHits: 0,
        suspiciousBotHits: 0,
        referralHits: 0,
        err403: 0,
        err404: 0,
        err5xx: 0,
      } satisfies WeekPageRow);
    cur.botHits += p.bot_hits;
    cur.verifiedBotHits += p.verified_bot_hits;
    cur.suspiciousBotHits += p.suspicious_bot_hits;
    cur.referralHits += p.referral_hits;
    cur.err403 += p.status_403;
    cur.err404 += p.status_404;
    cur.err5xx += p.status_5xx;
    map.set(p.url_path, cur);
  }
  return Array.from(map.values()).sort(
    (a, b) => b.botHits + b.referralHits - (a.botHits + a.referralHits),
  );
}

/** Absolute and relative change; pct is null when the previous week had no data. */
export function wowDelta(current: number, previous: number): WoWDelta {
  if (previous === 0) return { abs: current, pct: null };
  return { abs: current - previous, pct: ((current - previous) / previous) * 100 };
}

export interface DeliverySummary {
  batches: number;
  received: number;
  accepted: number;
  duplicates: number;
  rejected: number;
  lastBatchAt: string | null;
}

export interface DeliveryBatchRow {
  received_count: number;
  accepted_count: number;
  duplicate_count: number;
  rejected_count: number;
  created_at: string;
}

export function summarizeDelivery(batches: DeliveryBatchRow[]): DeliverySummary {
  const out: DeliverySummary = {
    batches: 0,
    received: 0,
    accepted: 0,
    duplicates: 0,
    rejected: 0,
    lastBatchAt: null,
  };
  for (const b of batches) {
    out.batches += 1;
    out.received += b.received_count;
    out.accepted += b.accepted_count;
    out.duplicates += b.duplicate_count;
    out.rejected += b.rejected_count;
    if (!out.lastBatchAt || b.created_at > out.lastBatchAt) out.lastBatchAt = b.created_at;
  }
  return out;
}

// ---------------------------------------------------------------------------
// AI narrative validation
// ---------------------------------------------------------------------------

export interface WeeklyRecommendation {
  priority: "P1" | "P2" | "P3";
  title: string;
  evidence: string;
  action: string;
  url_path: string | null;
}

export interface WeeklyNarrative {
  executive_summary: string;
  week_over_week: string;
  bot_access_assessment: string;
  referral_performance: string;
  data_quality_assessment: string;
  recommendations: WeeklyRecommendation[];
  caveats: string[];
}

const PATH_TOKEN_RE = /(?:^|[\s(,;:«"'])(\/[^\s,;.)»"']{2,})/g;

function normalizeKnownPath(path: string): string {
  return path
    .split("?")[0]
    .split("#")[0]
    .replace(/[.,:;!?»"'»]+$/, "")
    .replace(/\/+$/, "") || "/";
}

/**
 * Drops any recommendation that references a URL path the crawler never saw.
 * Keeps the report free of invented addresses (same rule as the internal-link TZ).
 */
export function validateWeeklyNarrative(
  narrative: WeeklyNarrative,
  knownPaths: Iterable<string>,
): WeeklyNarrative {
  const known = new Set<string>();
  for (const p of knownPaths) known.add(normalizeKnownPath(p));

  const isKnown = (token: string): boolean => {
    const clean = normalizeKnownPath(token);
    if (known.has(clean)) return true;
    for (const k of known) {
      if (k !== "/" && (clean.startsWith(k + "/") || k.startsWith(clean + "/"))) return true;
    }
    return false;
  };

  const kept: WeeklyRecommendation[] = [];
  for (const rec of narrative.recommendations ?? []) {
    const text = `${rec.title ?? ""} ${rec.evidence ?? ""} ${rec.action ?? ""}`;
    let fabricated = false;
    for (const match of text.matchAll(PATH_TOKEN_RE)) {
      const token = match[1];
      if (!token) continue;
      if (!isKnown(token)) {
        fabricated = true;
        break;
      }
    }
    if (fabricated) continue;

    const declared = typeof rec.url_path === "string" && rec.url_path.trim() !== "" ? rec.url_path.trim() : null;
    kept.push({
      priority: rec.priority === "P1" || rec.priority === "P2" ? rec.priority : "P3",
      title: (rec.title ?? "").trim(),
      evidence: (rec.evidence ?? "").trim(),
      action: (rec.action ?? "").trim(),
      url_path: declared && isKnown(declared) ? normalizeKnownPath(declared) : null,
    });
  }

  return {
    ...narrative,
    recommendations: kept,
    caveats: (narrative.caveats ?? []).map((c) => String(c).trim()).filter(Boolean),
  };
}

// ---------------------------------------------------------------------------
// Client-facing branding
// ---------------------------------------------------------------------------

/** Client reports are signed with the agency brand, never with the tool name. */
export const REPORT_BRAND = "Системное SEO";

const SERVICE_NAME_RE = /AI\s*Traffic\s*Monitor|AITM/gi;

function brandText(value: unknown): string {
  return String(value ?? "")
    .replace(SERVICE_NAME_RE, REPORT_BRAND)
    .replace(/[ \t]{2,}/g, " ")
    .trim();
}

/**
 * Rewrites any mention of the internal service name in the AI narrative to the
 * client-facing brand, so a generated report can never be signed by the tool.
 */
export function sanitizeWeeklyNarrativeBrand(narrative: WeeklyNarrative): WeeklyNarrative {
  return {
    executive_summary: brandText(narrative.executive_summary),
    week_over_week: brandText(narrative.week_over_week),
    bot_access_assessment: brandText(narrative.bot_access_assessment),
    referral_performance: brandText(narrative.referral_performance),
    data_quality_assessment: brandText(narrative.data_quality_assessment),
    recommendations: (narrative.recommendations ?? []).map((rec) => ({
      ...rec,
      title: brandText(rec.title),
      evidence: brandText(rec.evidence),
      action: brandText(rec.action),
    })),
    caveats: (narrative.caveats ?? []).map(brandText).filter(Boolean),
  };
}
