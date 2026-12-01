import { useMemo } from 'react';
import { Card } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import {
  BarChart,
  Bar,
  XAxis,
  YAxis,
  Tooltip,
  ResponsiveContainer,
  CartesianGrid,
  Legend,
} from 'recharts';
import {
  Bot,
  MousePointerClick,
  ShieldCheck,
  AlertTriangle,
  Plug,
  Info,
} from 'lucide-react';
import { VERIFICATION_META, type DailyStatRow, type AiTrafficSite } from '@/lib/aiTraffic/types';
import { AiTrafficBotCharts } from './AiTrafficBotCharts';

interface Props {
  site: AiTrafficSite;
  dailyStats: DailyStatRow[];
  periodDays: number;
  onGoToSetup: () => void;
}

export function AiTrafficDashboardTab({ site, dailyStats, periodDays, onGoToSetup }: Props) {
  const summary = useMemo(() => {
    let botHits = 0;
    let referralHits = 0;
    let verified = 0;
    let probable = 0;
    let unverified = 0;
    let suspicious = 0;
    let err403 = 0;
    let err404 = 0;
    let err5xx = 0;

    const byDate = new Map<string, { date: string; bots: number; referrals: number }>();

    for (const r of dailyStats) {
      if (r.event_type === 'ai_bot') botHits += r.hits_total;
      else referralHits += r.hits_total;

      if (r.verification_status === 'verified') verified += r.hits_total;
      else if (r.verification_status === 'probable') probable += r.hits_total;
      else if (r.verification_status === 'unverified') unverified += r.hits_total;
      else if (r.verification_status === 'suspicious') suspicious += r.hits_total;

      err403 += r.status_403;
      err404 += r.status_404;
      err5xx += r.status_5xx;

      const cur = byDate.get(r.stat_date) ?? { date: r.stat_date.slice(5), bots: 0, referrals: 0 };
      if (r.event_type === 'ai_bot') cur.bots += r.hits_total;
      else cur.referrals += r.hits_total;
      byDate.set(r.stat_date, cur);
    }

    const chartData = Array.from(byDate.entries())
      .sort(([a], [b]) => a.localeCompare(b))
      .map(([, v]) => v);

    return {
      botHits,
      referralHits,
      total: botHits + referralHits,
      verified,
      probable,
      unverified,
      suspicious,
      err403,
      err404,
      err5xx,
      chartData,
    };
  }, [dailyStats]);

  if (summary.total === 0) {
    return (
      <div className="space-y-4">
        <Card className="p-8 border-border bg-card text-center space-y-4">
          <div className="w-12 h-12 rounded-xl bg-primary/10 text-primary flex items-center justify-center mx-auto">
            <Plug className="w-6 h-6" />
          </div>
          <div className="space-y-1.5 max-w-xl mx-auto">
            <h2 className="text-lg font-semibold text-foreground">
              Реальных событий по сайту {site.domain} пока нет
            </h2>
            <p className="text-sm text-muted-foreground">
              Сервис не показывает выдуманные демо-цифры. Установите WordPress-плагин на сайт, вставьте API-ключ и Signing Secret — после первых обращений AI-ботов или переходов статистика появится автоматически.
            </p>
          </div>
          <div className="flex items-center justify-center gap-3 flex-wrap">
            <Button onClick={onGoToSetup}>Настроить WordPress-плагин</Button>
          </div>
          <div className="text-xs text-muted-foreground pt-2">
            Отсутствие визитов AI-ботов не означает их блокировку: проверьте доставку пакетов во вкладке «Подключение WordPress» и сверьте с <code className="font-mono">access.log</code>.
          </div>
        </Card>
      </div>
    );
  }

  const totalErrors = summary.err403 + summary.err404 + summary.err5xx;

  return (
    <div className="space-y-6">
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
        <Card className="p-4 border-border bg-card space-y-1">
          <div className="flex items-center justify-between text-xs text-muted-foreground">
            <span>Обращения AI-ботов</span>
            <Bot className="w-4 h-4 text-primary" />
          </div>
          <div className="text-2xl font-semibold text-foreground tabular-nums">
            {summary.botHits.toLocaleString('ru-RU')}
          </div>
          <div className="text-[11px] text-muted-foreground">
            За {periodDays} дн. (включая ChatGPT-User)
          </div>
        </Card>

        <Card className="p-4 border-border bg-card space-y-1">
          <div className="flex items-center justify-between text-xs text-muted-foreground">
            <span>AI-переходы людей</span>
            <MousePointerClick className="w-4 h-4 text-emerald-400" />
          </div>
          <div className="text-2xl font-semibold text-foreground tabular-nums">
            {summary.referralHits.toLocaleString('ru-RU')}
          </div>
          <div className="text-[11px] text-muted-foreground">
            По Referer и UTM отдельно от ботов
          </div>
        </Card>

        <Card className="p-4 border-border bg-card space-y-1">
          <div className="flex items-center justify-between text-xs text-muted-foreground">
            <span>Verified (офиц. CIDR)</span>
            <ShieldCheck className="w-4 h-4 text-emerald-400" />
          </div>
          <div className="text-2xl font-semibold text-foreground tabular-nums">
            {summary.verified.toLocaleString('ru-RU')}
          </div>
          <div className="text-[11px] text-muted-foreground">
            Подозрительных (спуфинг):{' '}
            <span className={summary.suspicious > 0 ? 'text-red-400 font-medium' : ''}>
              {summary.suspicious}
            </span>
          </div>
        </Card>

        <Card className="p-4 border-border bg-card space-y-1">
          <div className="flex items-center justify-between text-xs text-muted-foreground">
            <span>HTTP-ошибки (403/404/5xx)</span>
            <AlertTriangle className={`w-4 h-4 ${totalErrors > 0 ? 'text-amber-400' : 'text-muted-foreground'}`} />
          </div>
          <div className="text-2xl font-semibold text-foreground tabular-nums">
            {totalErrors.toLocaleString('ru-RU')}
          </div>
          <div className="text-[11px] text-muted-foreground">
            403: {summary.err403} · 404: {summary.err404} · 5xx: {summary.err5xx}
          </div>
        </Card>
      </div>

      <Card className="p-5 border-border bg-card space-y-3">
        <div className="flex items-center justify-between flex-wrap gap-2">
          <div>
            <h3 className="text-sm font-semibold text-foreground">
              Динамика по дням: AI-боты и реальные переходы
            </h3>
            <p className="text-xs text-muted-foreground">
              Только реальные события без тестовых пингов
            </p>
          </div>
        </div>
        <div className="h-[260px] w-full">
          <ResponsiveContainer width="100%" height="100%">
            <BarChart data={summary.chartData} margin={{ top: 8, right: 12, left: -12, bottom: 0 }}>
              <CartesianGrid strokeDasharray="3 3" stroke="hsl(var(--border))" vertical={false} />
              <XAxis dataKey="date" tick={{ fontSize: 11, fill: 'hsl(var(--muted-foreground))' }} />
              <YAxis tick={{ fontSize: 11, fill: 'hsl(var(--muted-foreground))' }} allowDecimals={false} />
              <Tooltip
                cursor={false}
                contentStyle={{
                  backgroundColor: 'hsl(var(--card))',
                  border: '1px solid hsl(var(--border))',
                  borderRadius: 8,
                  fontSize: 12,
                }}
              />
              <Legend wrapperStyle={{ fontSize: 12 }} />
              <Bar dataKey="bots" name="AI-боты" fill="hsl(var(--primary))" maxBarSize={48} radius={[4, 4, 0, 0]} />
              <Bar dataKey="referrals" name="AI-переходы людей" fill="hsl(var(--success))" maxBarSize={48} radius={[4, 4, 0, 0]} />
            </BarChart>
          </ResponsiveContainer>
        </div>
      </Card>

      <AiTrafficBotCharts dailyStats={dailyStats} />

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
        <Card className="p-5 border-border bg-card space-y-3">
          <h3 className="text-sm font-semibold text-foreground">Распределение по подлинности</h3>
          <div className="space-y-2.5 text-xs">
            {(
              [
                ['verified', summary.verified],
                ['probable', summary.probable],
                ['unverified', summary.unverified],
                ['suspicious', summary.suspicious],
              ] as const
            ).map(([key, count]) => {
              const pct = summary.total > 0 ? Math.round((count / summary.total) * 100) : 0;
              return (
                <div key={key} className="space-y-1">
                  <div className="flex items-center justify-between gap-2">
                    <Badge variant="outline" className={VERIFICATION_META[key].tone}>
                      {VERIFICATION_META[key].label}
                    </Badge>
                    <span className="font-mono text-foreground">
                      {count.toLocaleString('ru-RU')} ({pct}%)
                    </span>
                  </div>
                  <div className="h-1.5 rounded-full bg-muted overflow-hidden">
                    <div
                      className="h-full bg-primary transition-all"
                      style={{ width: `${pct}%` }}
                    />
                  </div>
                </div>
              );
            })}
          </div>
        </Card>

        <Card className="p-5 border-border bg-card space-y-2.5">
          <div className="flex items-center gap-2 text-sm font-semibold text-foreground">
            <Info className="w-4 h-4 text-primary shrink-0" />
            Границы наблюдения WordPress-плагина
          </div>
          <ul className="text-xs text-muted-foreground space-y-2 list-disc pl-4 leading-relaxed">
            <li>
              Плагин фиксирует только запросы, дошедшие до PHP WordPress. Статика, ранние блокировки Nginx/WAF/Cloudflare (403/429) и full-page CDN-кэш не попадают в PHP.
            </li>
            <li>
              <code className="font-mono text-foreground">ChatGPT-User</code> и{' '}
              <code className="font-mono text-foreground">Perplexity-User</code> учитываются в AI-ботах как запросы по действию пользователя, а не как человеческие визиты.
            </li>
            <li>
              Статус <strong>Verified</strong> присваивается только при попадании IP-адреса в синхронизированный официальный CIDR владельца бота.
            </li>
            <li>
              Оригинальные IP-адреса не сохраняются в базе: после проверки CIDR в журнал пишется только защищённый HMAC-псевдоним.
            </li>
          </ul>
        </Card>
      </div>
    </div>
  );
}