import type { DailyStatRow } from './types';

export function aggregateBotCharts(rows: DailyStatRow[]) {
  const bots = new Map<string, { key: string; name: string; total: number }>();
  const days = new Map<string, Map<string, number>>();
  const categories = new Map<string, number>();
  for (const row of rows) {
    if (row.event_type !== 'ai_bot' || row.hits_total <= 0) continue;
    const bot = bots.get(row.actor_key) ?? { key: row.actor_key, name: row.actor_name, total: 0 };
    bot.total += row.hits_total;
    bots.set(row.actor_key, bot);
    const day = days.get(row.stat_date) ?? new Map<string, number>();
    day.set(row.actor_key, (day.get(row.actor_key) ?? 0) + row.hits_total);
    days.set(row.stat_date, day);
    const category = row.bot_category || 'other';
    categories.set(category, (categories.get(category) ?? 0) + row.hits_total);
  }
  const series = [...bots.values()].sort((a, b) => b.total - a.total || a.key.localeCompare(b.key))
    .map((bot, index) => ({ ...bot, dataKey: `bot${index}` }));
  const daily = [...days.entries()].sort(([a], [b]) => a.localeCompare(b)).map(([date, counts]) => ({
    date: date.slice(5),
    ...Object.fromEntries(series.map(bot => [bot.dataKey, counts.get(bot.key) ?? 0])),
  }));
  return {
    series,
    daily,
    total: series.reduce((sum, bot) => sum + bot.total, 0),
    categories: [...categories.entries()].map(([key, total]) => ({ key, total }))
      .sort((a, b) => b.total - a.total || a.key.localeCompare(b.key)),
  };
}