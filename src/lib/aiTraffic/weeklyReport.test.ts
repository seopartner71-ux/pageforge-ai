import { describe, expect, it } from 'vitest';
import {
  addDaysIso,
  aggregateWeekBots,
  aggregateWeekPages,
  aggregateWeekReferrals,
  aggregateWeekTotals,
  diffDaysIso,
  filterDailyInWeek,
  isoWeekStart,
  previousWeekStart,
  resolveWeekRange,
  sanitizeWeeklyNarrativeBrand,
  summarizeDelivery,
  validateWeeklyNarrative,
  wowDelta,
  type WeeklyDailyRow,
  type WeeklyNarrative,
  type WeeklyPageRow,
} from '../../../supabase/functions/_shared/ai-traffic-weekly';

function daily(over: Partial<WeeklyDailyRow>): WeeklyDailyRow {
  return {
    stat_date: '2026-11-23',
    event_type: 'ai_bot',
    actor_key: 'gptbot',
    actor_name: 'GPTBot',
    actor_vendor: 'OpenAI',
    bot_category: 'training',
    verification_status: 'verified',
    hits_total: 1,
    status_2xx: 1,
    status_3xx: 0,
    status_403: 0,
    status_404: 0,
    status_5xx: 0,
    ...over,
  };
}

describe('isoWeekStart', () => {
  it('maps a Tuesday to the Monday of the same week', () => {
    expect(isoWeekStart('2026-12-01')).toBe('2026-11-30');
  });

  it('keeps Monday unchanged and rolls Sunday back to Monday', () => {
    expect(isoWeekStart('2026-11-30')).toBe('2026-11-30');
    expect(isoWeekStart('2026-12-06')).toBe('2026-11-30');
  });

  it('crosses the year boundary', () => {
    expect(isoWeekStart('2027-01-01')).toBe('2026-12-28');
  });
});

describe('resolveWeekRange', () => {
  it('covers the full seven days once the week is complete', () => {
    const range = resolveWeekRange('2026-11-23', '2026-12-01');
    expect(range).toEqual({ weekStart: '2026-11-23', weekEnd: '2026-11-29', daysElapsed: 7 });
  });

  it('never extends the current week into the future', () => {
    const range = resolveWeekRange('2026-11-30', '2026-12-01');
    expect(range).toEqual({ weekStart: '2026-11-30', weekEnd: '2026-12-01', daysElapsed: 2 });
  });

  it('rejects a week that has not started yet', () => {
    expect(() => resolveWeekRange('2026-12-07', '2026-12-01')).toThrow();
  });

  it('steps back exactly one week', () => {
    expect(previousWeekStart('2026-11-30')).toBe('2026-11-23');
    expect(addDaysIso('2026-12-31', 1)).toBe('2027-01-01');
    expect(diffDaysIso('2026-11-23', '2026-11-29')).toBe(6);
  });
});

describe('week aggregation', () => {
  const rows: WeeklyDailyRow[] = [
    daily({ stat_date: '2026-11-23', hits_total: 4, status_2xx: 3, status_403: 1 }),
    daily({ stat_date: '2026-11-24', actor_key: 'perplexitybot', actor_name: 'PerplexityBot', verification_status: 'probable', hits_total: 2, status_404: 2 }),
    daily({
      stat_date: '2026-11-24',
      event_type: 'ai_referral',
      actor_key: 'chatgpt.com',
      actor_name: 'ChatGPT',
      actor_vendor: null,
      bot_category: null,
      verification_status: 'unverified',
      hits_total: 3,
      status_2xx: 3,
    }),
    daily({ stat_date: '2026-11-25', verification_status: 'suspicious', hits_total: 1, status_2xx: 0, status_5xx: 1 }),
    // outside the requested week
    daily({ stat_date: '2026-11-22', hits_total: 99 }),
    daily({ stat_date: '2026-11-30', hits_total: 99 }),
  ];

  it('keeps only the days inside the week', () => {
    const week = filterDailyInWeek(rows, resolveWeekRange('2026-11-23', '2026-11-29'));
    expect(week.map((r) => r.stat_date)).toEqual(['2026-11-23', '2026-11-24', '2026-11-24', '2026-11-25']);
  });

  it('separates bots from human referrals and counts verification buckets and active days', () => {
    const week = filterDailyInWeek(rows, resolveWeekRange('2026-11-23', '2026-11-29'));
    const totals = aggregateWeekTotals(week);
    expect(totals.botHits).toBe(7);
    expect(totals.referralHits).toBe(3);
    expect(totals.verified).toBe(4);
    expect(totals.probable).toBe(2);
    expect(totals.unverified).toBe(3);
    expect(totals.suspicious).toBe(1);
    expect(totals.err403).toBe(1);
    expect(totals.err404).toBe(2);
    expect(totals.err5xx).toBe(1);
    expect(totals.activeDays).toBe(3);
  });

  it('groups bots and referrals by actor, sorted by hits', () => {
    const week = filterDailyInWeek(rows, resolveWeekRange('2026-11-23', '2026-11-29'));
    const bots = aggregateWeekBots(week);
    expect(bots.map((b) => b.actorKey)).toEqual(['gptbot', 'perplexitybot']);
    expect(bots[0]).toMatchObject({ hits: 5, verified: 4, suspicious: 1, err403: 1, vendor: 'OpenAI' });
    const refs = aggregateWeekReferrals(week);
    expect(refs).toEqual([{ actorKey: 'chatgpt.com', name: 'ChatGPT', hits: 3, probable: 0, unverified: 3 }]);
  });

  it('merges page rows across days and sorts by total attention', () => {
    const pages: WeeklyPageRow[] = [
      { stat_date: '2026-11-23', url_path: '/uslugi/', bot_hits: 2, verified_bot_hits: 2, suspicious_bot_hits: 0, referral_hits: 0, status_2xx: 2, status_3xx: 0, status_403: 0, status_404: 0, status_5xx: 0 },
      { stat_date: '2026-11-24', url_path: '/uslugi/', bot_hits: 1, verified_bot_hits: 1, suspicious_bot_hits: 0, referral_hits: 1, status_2xx: 2, status_3xx: 0, status_403: 0, status_404: 0, status_5xx: 0 },
      { stat_date: '2026-11-24', url_path: '/blog/a', bot_hits: 0, verified_bot_hits: 0, suspicious_bot_hits: 0, referral_hits: 5, status_2xx: 4, status_3xx: 0, status_403: 0, status_404: 1, status_5xx: 0 },
    ];
    const merged = aggregateWeekPages(pages);
    expect(merged.map((p) => p.urlPath)).toEqual(['/blog/a', '/uslugi/']);
    expect(merged[1]).toMatchObject({ botHits: 3, referralHits: 1, verifiedBotHits: 3 });
  });

  it('summarizes delivery batches', () => {
    const s = summarizeDelivery([
      { received_count: 10, accepted_count: 8, duplicate_count: 2, rejected_count: 0, created_at: '2026-11-24T09:00:00Z' },
      { received_count: 5, accepted_count: 4, duplicate_count: 0, rejected_count: 1, created_at: '2026-11-25T09:00:00Z' },
    ]);
    expect(s).toEqual({
      batches: 2,
      received: 15,
      accepted: 12,
      duplicates: 2,
      rejected: 1,
      lastBatchAt: '2026-11-25T09:00:00Z',
    });
  });
});

describe('wowDelta', () => {
  it('reports percent change against a non-empty previous week', () => {
    expect(wowDelta(12, 4)).toEqual({ abs: 8, pct: 200 });
    expect(wowDelta(2, 8)).toEqual({ abs: -6, pct: -75 });
  });

  it('leaves percent empty when the previous week had no data', () => {
    expect(wowDelta(5, 0)).toEqual({ abs: 5, pct: null });
  });
});

describe('validateWeeklyNarrative', () => {
  const base: WeeklyNarrative = {
    executive_summary: 's',
    week_over_week: 'w',
    bot_access_assessment: 'b',
    referral_performance: 'r',
    data_quality_assessment: 'd',
    recommendations: [],
    caveats: ['  ', 'ok'],
  };
  const known = ['/uslugi/', '/blog/a', '/'];

  it('drops a recommendation that cites a URL the crawler never saw', () => {
    const out = validateWeeklyNarrative(
      {
        ...base,
        recommendations: [
          { priority: 'P1', title: 'Линк', evidence: 'Со страницы /blog/a на /uslugi', action: 'Поставить ссылку', url_path: '/uslugi' },
          { priority: 'P2', title: 'Выдумка', evidence: 'Открыть /netornaya-stranica', action: 'Исправить', url_path: null },
        ],
      },
      known,
    );
    expect(out.recommendations).toHaveLength(1);
    expect(out.recommendations[0].title).toBe('Линк');
    expect(out.recommendations[0].url_path).toBe('/uslugi');
  });

  it('nulls an unknown url_path but keeps the recommendation text', () => {
    const out = validateWeeklyNarrative(
      {
        ...base,
        recommendations: [
          { priority: 'P3', title: 'Проверить', evidence: 'Страница отдаёт 403', action: 'Открыть /blog/a', url_path: '/netest' },
        ],
      },
      known,
    );
    expect(out.recommendations).toHaveLength(1);
    expect(out.recommendations[0].url_path).toBeNull();
  });

  it('treats a path with trailing punctuation or query as the known page', () => {
    const out = validateWeeklyNarrative(
      {
        ...base,
        recommendations: [
          { priority: 'P2', title: 'ТЗ', evidence: 'Ошибка на /uslugi/.', action: 'Проверить /uslugi/?utm=1', url_path: '/uslugi/' },
        ],
      },
      known,
    );
    expect(out.recommendations).toHaveLength(1);
    expect(out.recommendations[0].url_path).toBe('/uslugi');
  });

  it('trims empty caveats', () => {
    expect(validateWeeklyNarrative(base, known).caveats).toEqual(['ok']);
  });
});

describe('sanitizeWeeklyNarrativeBrand', () => {
  const narrative: WeeklyNarrative = {
    executive_summary: 'AI Traffic Monitor зафиксировал 4 обращения ботов.',
    week_over_week: 'По данным AITM рост на 4 обращения.',
    bot_access_assessment: 'b',
    referral_performance: 'r',
    data_quality_assessment: 'd',
    recommendations: [
      {
        priority: 'P1',
        title: 'Открыть AI Traffic Monitor',
        evidence: 'AITM показывает 2 перехода',
        action: 'Проверить настройки AI traffic monitor',
        url_path: '/uslugi',
      },
    ],
    caveats: ['Данные AI Traffic Monitor неполные', '  '],
  };

  it('replaces the service name with the client brand in every text field', () => {
    const out = sanitizeWeeklyNarrativeBrand(narrative);
    expect(out.executive_summary).toBe('Системное SEO зафиксировал 4 обращения ботов.');
    expect(out.week_over_week).toBe('По данным Системное SEO рост на 4 обращения.');
    expect(out.recommendations[0].title).toBe('Открыть Системное SEO');
    expect(out.recommendations[0].evidence).toBe('Системное SEO показывает 2 перехода');
    expect(out.recommendations[0].action).toBe('Проверить настройки Системное SEO');
    expect(out.caveats).toEqual(['Данные Системное SEO неполные']);
  });

  it('keeps numbers, urls and fields without the service name untouched', () => {
    const out = sanitizeWeeklyNarrativeBrand(narrative);
    expect(out.bot_access_assessment).toBe('b');
    expect(out.recommendations[0].url_path).toBe('/uslugi');
    expect(out.recommendations[0].priority).toBe('P1');
  });
});
