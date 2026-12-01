import { useMemo, useState } from 'react';
import { Card } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { Input } from '@/components/ui/input';
import { Download, Trash2, Search } from 'lucide-react';
import {
  VERIFICATION_META,
  type AiTrafficEventRow,
  type AiTrafficSite,
  type VerificationStatus,
} from '@/lib/aiTraffic/types';
import { exportEventsCsv } from '@/lib/aiTraffic/exportReport';

interface Props {
  site: AiTrafficSite;
  events: AiTrafficEventRow[];
  purgingTests: boolean;
  onPurgeTests: () => void;
}

export function AiTrafficEventsTab({ site, events, purgingTests, onPurgeTests }: Props) {
  const [typeFilter, setTypeFilter] = useState<'all' | 'ai_bot' | 'ai_referral'>('all');
  const [verFilter, setVerFilter] = useState<'all' | VerificationStatus>('all');
  const [showTest, setShowTest] = useState(true);
  const [query, setQuery] = useState('');

  const testCount = useMemo(() => events.filter((e) => e.is_test).length, [events]);

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    return events.filter((e) => {
      if (!showTest && e.is_test) return false;
      if (typeFilter !== 'all' && e.event_type !== typeFilter) return false;
      if (verFilter !== 'all' && e.verification_status !== verFilter) return false;
      if (q) {
        const hay = `${e.url_path} ${e.bot_name ?? ''} ${e.referral_source ?? ''} ${e.user_agent ?? ''} ${e.referrer_host ?? ''}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }, [events, showTest, typeFilter, verFilter, query]);

  return (
    <Card className="border-border bg-card overflow-hidden">
      <div className="p-4 border-b border-border space-y-3">
        <div className="flex items-center justify-between flex-wrap gap-2">
          <div>
            <h3 className="text-sm font-semibold text-foreground">
              Журнал событий ({filtered.length} из {events.length})
            </h3>
            <p className="text-xs text-muted-foreground">
              Хранятся последние {site.raw_retention_days} дн. Оригинальный IP удаляется сразу после проверки CIDR — сохраняется только HMAC-псевдоним.
            </p>
          </div>
          <div className="flex items-center gap-2 flex-wrap">
            {testCount > 0 && (
              <Button size="sm" variant="outline" onClick={onPurgeTests} disabled={purgingTests}>
                <Trash2 className="w-3.5 h-3.5 mr-1.5" />
                Удалить тестовые ({testCount})
              </Button>
            )}
            <Button
              size="sm"
              variant="outline"
              onClick={() => exportEventsCsv(site, filtered)}
              disabled={filtered.length === 0}
            >
              <Download className="w-3.5 h-3.5 mr-1.5" />
              CSV
            </Button>
          </div>
        </div>

        <div className="flex items-center gap-2 flex-wrap">
          <div className="relative flex-1 min-w-[200px]">
            <Search className="w-3.5 h-3.5 absolute left-2.5 top-1/2 -translate-y-1/2 text-muted-foreground" />
            <Input
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Поиск по URL, боту, Referer…"
              className="pl-8 h-8 text-xs"
            />
          </div>

          <div className="flex items-center gap-1 flex-wrap">
            {(
              [
                ['all', 'Все'],
                ['ai_bot', 'AI-боты'],
                ['ai_referral', 'Переходы'],
              ] as const
            ).map(([val, lbl]) => (
              <Button
                key={val}
                size="sm"
                variant={typeFilter === val ? 'default' : 'outline'}
                className="h-8 text-xs px-2.5"
                onClick={() => setTypeFilter(val)}
              >
                {lbl}
              </Button>
            ))}
          </div>

          <select
            aria-label="Фильтр по верификации"
            value={verFilter}
            onChange={(e) => setVerFilter(e.target.value as 'all' | VerificationStatus)}
            className="h-8 rounded-md border border-input bg-background px-2 text-xs text-foreground"
          >
            <option value="all">Любая верификация</option>
            <option value="verified">Verified</option>
            <option value="probable">Probable</option>
            <option value="unverified">Unverified</option>
            <option value="suspicious">Suspicious</option>
          </select>

          {testCount > 0 && (
            <Button
              size="sm"
              variant={showTest ? 'secondary' : 'outline'}
              className="h-8 text-xs"
              onClick={() => setShowTest((v) => !v)}
            >
              {showTest ? 'Скрыть тесты' : 'Показать тесты'}
            </Button>
          )}
        </div>
      </div>

      {filtered.length === 0 ? (
        <div className="p-8 text-center text-sm text-muted-foreground">
          Событий по текущим фильтрам нет.
        </div>
      ) : (
        <div className="overflow-x-auto">
          <table className="w-full text-xs">
            <thead className="bg-muted/40 text-muted-foreground border-b border-border">
              <tr>
                <th className="text-left font-medium px-3 py-2">Время</th>
                <th className="text-left font-medium px-3 py-2">Тип / Актор</th>
                <th className="text-left font-medium px-3 py-2">URL</th>
                <th className="text-right font-medium px-2 py-2">HTTP</th>
                <th className="text-left font-medium px-3 py-2">Верификация</th>
                <th className="text-left font-medium px-3 py-2">IP-псевдоним</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-border/60">
              {filtered.slice(0, 200).map((ev) => (
                <tr key={ev.id} className="hover:bg-muted/20">
                  <td className="px-3 py-2 text-muted-foreground whitespace-nowrap font-mono text-[11px]">
                    {new Date(ev.occurred_at).toLocaleString('ru-RU')}
                  </td>
                  <td className="px-3 py-2">
                    <div className="flex items-center gap-1.5 flex-wrap">
                      <Badge
                        variant="outline"
                        className={
                          ev.event_type === 'ai_bot'
                            ? 'bg-primary/10 text-primary border-primary/30'
                            : 'bg-emerald-500/10 text-emerald-400 border-emerald-500/30'
                        }
                      >
                        {ev.event_type === 'ai_bot' ? 'Бот' : 'Переход'}
                      </Badge>
                      <span className="font-medium text-foreground">
                        {ev.event_type === 'ai_bot' ? ev.bot_name ?? ev.bot_code : ev.referral_source}
                      </span>
                      {ev.is_test && (
                        <Badge variant="outline" className="bg-amber-500/15 text-amber-400 border-amber-500/30">
                          Тест
                        </Badge>
                      )}
                    </div>
                  </td>
                  <td className="px-3 py-2 font-mono text-foreground max-w-[240px] truncate" title={ev.url_path}>
                    {ev.url_path}
                  </td>
                  <td
                    className={`px-2 py-2 text-right font-mono ${
                      (ev.http_status ?? 0) >= 400 ? 'text-red-400 font-semibold' : 'text-muted-foreground'
                    }`}
                  >
                    {ev.http_status ?? '—'}
                  </td>
                  <td className="px-3 py-2">
                    <div className="space-y-0.5">
                      <Badge variant="outline" className={VERIFICATION_META[ev.verification_status].tone}>
                        {VERIFICATION_META[ev.verification_status].short}
                      </Badge>
                      {ev.verification_reason && (
                        <div className="text-[11px] text-muted-foreground max-w-[260px]">
                          {ev.verification_reason}
                        </div>
                      )}
                    </div>
                  </td>
                  <td className="px-3 py-2 font-mono text-[11px] text-muted-foreground">
                    {ev.ip_pseudo ?? '—'}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </Card>
  );
}