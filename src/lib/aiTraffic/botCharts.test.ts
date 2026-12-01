import { describe, expect, it } from 'vitest';
import { aggregateBotCharts } from './botCharts';
import type { DailyStatRow } from './types';

function row(overrides: Partial<DailyStatRow> = {}): DailyStatRow {
  return {
    id: 'row', site_id: 'site', stat_date: '2026-12-01', event_type: 'ai_bot',
    actor_key: 'chatgpt-user', actor_name: 'ChatGPT-User', actor_vendor: 'OpenAI',
    bot_category: 'user_triggered_fetch', verification_status: 'verified', hits_total: 2,
    status_2xx: 2, status_3xx: 0, status_403: 0, status_404: 0, status_5xx: 0,
    ...overrides,
  };
}
describe('bot charts', () => {
  it('counts bots separately and excludes human AI referrals', () => {
    const result = aggregateBotCharts([row(), row({actor_key: 'perplexitybot', actor_name: 'PerplexityBot', bot_category: 'search_indexing'}), row({event_type: 'ai_referral', hits_total: 50})]);
    expect(result.total).toBe(4);
    expect(result.series.map(bot => [bot.name, bot.total])).toEqual([['ChatGPT-User', 2], ['PerplexityBot', 2]]);
    expect(result.categories).toEqual([{key: 'search_indexing', total: 2}, {key: 'user_triggered_fetch', total: 2}]);
  });
  it('combines verification statuses without creating extra bots, and sorts dates', () => {
    const result = aggregateBotCharts([row(), row({verification_status: 'probable', hits_total: 3}), row({stat_date: '2026-11-30', hits_total: 1})]);
    expect(result.series).toHaveLength(1);
    expect(result.series[0].total).toBe(6);
    expect(result.daily).toEqual([{date:'11-30', bot0:1}, {date:'12-01', bot0:5}]);
  });
  it('does not fabricate traffic for absent bots or empty data', () => {
    expect(aggregateBotCharts([])).toEqual({series:[], daily:[], total:0, categories:[]});
    expect(aggregateBotCharts([row({bot_category:null})]).categories).toEqual([{key:'other', total:2}]);
  });
});