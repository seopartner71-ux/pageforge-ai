import { useMemo } from 'react';
import { BarChart, Bar, XAxis, YAxis, Tooltip, ResponsiveContainer, CartesianGrid } from 'recharts';
import { aggregateBotCharts } from '@/lib/aiTraffic/botCharts';
import { BOT_CATEGORY_LABELS, type DailyStatRow } from '@/lib/aiTraffic/types';

const COLORS = ['hsl(var(--primary))', 'hsl(var(--success))', 'hsl(var(--warning))', 'hsl(var(--destructive))', 'hsl(var(--foreground))', 'hsl(var(--muted-foreground))'];

export function AiTrafficBotCharts({ dailyStats }: { dailyStats: DailyStatRow[] }) {
  const data = useMemo(() => aggregateBotCharts(dailyStats), [dailyStats]);
  if (!data.total) return null;
  return (
    <section className="border-y border-border py-5 grid grid-cols-1 lg:grid-cols-2 gap-8 min-w-0" aria-label="Графики по видам AI-ботов">
      <div className="min-w-0 space-y-3">
        <h3 className="text-sm font-semibold text-foreground">Динамика по видам AI-ботов</h3>
        <div className="h-[240px] w-full min-w-0">
          <ResponsiveContainer width="100%" height="100%">
            <BarChart data={data.daily} margin={{ top: 8, right: 12, left: -20, bottom: 0 }}>
              <CartesianGrid strokeDasharray="3 3" stroke="hsl(var(--border))" vertical={false} />
              <XAxis dataKey="date" tick={{ fontSize: 11, fill: 'hsl(var(--muted-foreground))' }} />
              <YAxis allowDecimals={false} tick={{ fontSize: 11, fill: 'hsl(var(--muted-foreground))' }} />
              <Tooltip cursor={false} contentStyle={{ backgroundColor: 'hsl(var(--card))', color: 'hsl(var(--foreground))', border: '1px solid hsl(var(--border))', borderRadius: 8, fontSize: 12 }} />
              {data.series.map((bot, index) => (
                <Bar key={bot.key} dataKey={bot.dataKey} name={bot.name} stackId="bots" maxBarSize={48} fill={COLORS[index % COLORS.length]} />
              ))}
            </BarChart>
          </ResponsiveContainer>
        </div>
        <ul className="flex flex-wrap gap-x-5 gap-y-2 text-xs">
          {data.series.map((bot, index) => (
            <li key={bot.key} className="flex items-center gap-2 min-w-0 text-muted-foreground">
              <svg width="10" height="10" className="shrink-0" aria-hidden="true"><rect width="10" height="10" fill={COLORS[index % COLORS.length]} /></svg>
              <span className="break-all">{bot.name}</span><span className="text-foreground font-mono">{bot.total.toLocaleString('ru-RU')}</span>
            </li>
          ))}
        </ul>
      </div>
      <div className="min-w-0 space-y-5">
        <h3 className="text-sm font-semibold text-foreground">Обращения по назначению ботов</h3>
        {data.categories.map(category => {
          const share = category.total / data.total * 100;
          return (
            <div key={category.key} className="space-y-2">
              <div className="flex items-start justify-between gap-3 text-xs">
                <span className="text-muted-foreground break-words">{BOT_CATEGORY_LABELS[category.key] ?? category.key}</span>
                <span className="text-foreground font-mono shrink-0">{category.total.toLocaleString('ru-RU')} · {Math.round(share)}%</span>
              </div>
              <div role="meter" aria-label={BOT_CATEGORY_LABELS[category.key] ?? category.key} aria-valuenow={category.total} aria-valuemin={0} aria-valuemax={data.total} className="h-3 bg-muted overflow-hidden rounded-sm">
                <div className="h-full bg-primary" style={{ width: `${share}%` }} />
              </div>
            </div>
          );
        })}
      </div>
    </section>
  );
}