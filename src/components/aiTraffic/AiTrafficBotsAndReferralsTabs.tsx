import { useState } from 'react';
import { Card } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { RefreshCw, ExternalLink, AlertCircle } from 'lucide-react';
import {
  BOT_CATEGORY_LABELS,
  type BotRuleRow,
} from '@/lib/aiTraffic/types';
import type {
  BotSummaryRow,
  PageSummaryRow,
  ReferralSummaryRow,
} from '@/lib/aiTraffic/exportReport';

export function AiTrafficBotsTab({
  bots,
  rules,
  syncingCidrs,
  onSyncCidrs,
}: {
  bots: BotSummaryRow[];
  rules: BotRuleRow[];
  syncingCidrs: boolean;
  onSyncCidrs: () => void;
}) {
  return (
    <div className="space-y-6">
      <Card className="border-border bg-card overflow-hidden">
        <div className="p-4 border-b border-border flex items-center justify-between flex-wrap gap-2">
          <div>
            <h3 className="text-sm font-semibold text-foreground">Активность AI-ботов за период</h3>
            <p className="text-xs text-muted-foreground">
              Включает training, search_indexing и user_triggered_fetch (ChatGPT-User, Perplexity-User)
            </p>
          </div>
        </div>
        {bots.length === 0 ? (
          <div className="p-8 text-center text-sm text-muted-foreground">
            За выбранный период обращения AI-ботов не зафиксированы.
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-xs">
              <thead className="bg-muted/40 text-muted-foreground border-b border-border">
                <tr>
                  <th className="text-left font-medium px-4 py-2.5">Бот</th>
                  <th className="text-left font-medium px-3 py-2.5">Категория</th>
                  <th className="text-right font-medium px-3 py-2.5">Всего</th>
                  <th className="text-right font-medium px-3 py-2.5">Verified</th>
                  <th className="text-right font-medium px-3 py-2.5">Probable</th>
                  <th className="text-right font-medium px-3 py-2.5">Suspicious</th>
                  <th className="text-right font-medium px-4 py-2.5">403 / 404 / 5xx</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-border/60">
                {bots.map((b) => (
                  <tr key={b.actorKey} className="hover:bg-muted/20">
                    <td className="px-4 py-2.5 font-medium text-foreground">
                      {b.name}{' '}
                      <span className="text-muted-foreground font-normal">({b.vendor})</span>
                    </td>
                    <td className="px-3 py-2.5 text-muted-foreground">
                      {BOT_CATEGORY_LABELS[b.category] ?? b.category}
                    </td>
                    <td className="px-3 py-2.5 text-right font-mono text-foreground">{b.hits}</td>
                    <td className="px-3 py-2.5 text-right font-mono text-emerald-400">{b.verified}</td>
                    <td className="px-3 py-2.5 text-right font-mono text-blue-400">{b.probable}</td>
                    <td className={`px-3 py-2.5 text-right font-mono ${b.suspicious > 0 ? 'text-red-400 font-semibold' : 'text-muted-foreground'}`}>
                      {b.suspicious}
                    </td>
                    <td className={`px-4 py-2.5 text-right font-mono ${b.err403 + b.err5xx > 0 ? 'text-amber-400' : 'text-muted-foreground'}`}>
                      {b.err403} / {b.err404} / {b.err5xx}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </Card>

      <Card className="border-border bg-card overflow-hidden">
        <div className="p-4 border-b border-border flex items-center justify-between flex-wrap gap-3">
          <div>
            <h3 className="text-sm font-semibold text-foreground">
              Централизованный справочник AI-ботов и кэш официальных CIDR
            </h3>
            <p className="text-xs text-muted-foreground">
              Проверка IP идёт по кэшу правил без внешних запросов на каждый хит
            </p>
          </div>
          <Button size="sm" variant="outline" onClick={onSyncCidrs} disabled={syncingCidrs}>
            <RefreshCw className={`w-3.5 h-3.5 mr-1.5 ${syncingCidrs ? 'animate-spin' : ''}`} />
            {syncingCidrs ? 'Синхронизация…' : 'Обновить официальные IP (OpenAI / Perplexity)'}
          </Button>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-xs">
            <thead className="bg-muted/40 text-muted-foreground border-b border-border">
              <tr>
                <th className="text-left font-medium px-4 py-2">Бот</th>
                <th className="text-left font-medium px-3 py-2">Категория</th>
                <th className="text-left font-medium px-3 py-2">Метод проверки</th>
                <th className="text-right font-medium px-3 py-2">CIDR в кэше</th>
                <th className="text-left font-medium px-4 py-2">Обновлено</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-border/60">
              {rules.map((r) => (
                <tr key={r.id} className="hover:bg-muted/20">
                  <td className="px-4 py-2 font-medium text-foreground">
                    <div className="flex items-center gap-1.5">
                      <span>{r.display_name}</span>
                      <span className="text-muted-foreground font-normal">· {r.vendor}</span>
                      {r.source_url && (
                        <a
                          href={r.source_url}
                          target="_blank"
                          rel="noreferrer"
                          className="text-muted-foreground hover:text-primary"
                          title="Официальный источник"
                        >
                          <ExternalLink className="w-3 h-3" />
                        </a>
                      )}
                    </div>
                  </td>
                  <td className="px-3 py-2 text-muted-foreground">
                    {BOT_CATEGORY_LABELS[r.bot_category] ?? r.bot_category}
                  </td>
                  <td className="px-3 py-2">
                    {r.verification_method === 'official_ip_ranges' ? (
                      <Badge variant="outline" className="bg-emerald-500/10 text-emerald-400 border-emerald-500/30">
                        Официальные CIDR
                      </Badge>
                    ) : (
                      <Badge variant="outline" className="bg-blue-500/10 text-blue-400 border-blue-500/30">
                        Только UA (Probable)
                      </Badge>
                    )}
                  </td>
                  <td className="px-3 py-2 text-right font-mono text-foreground">
                    {r.verification_method === 'official_ip_ranges' ? r.official_ip_cidrs.length : '—'}
                  </td>
                  <td className="px-4 py-2 text-muted-foreground">
                    {r.verified_at ? new Date(r.verified_at).toLocaleString('ru-RU') : 'Не синхронизировано'}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </Card>
    </div>
  );
}

export function AiTrafficReferralsTab({ referrals }: { referrals: ReferralSummaryRow[] }) {
  return (
    <Card className="border-border bg-card overflow-hidden">
      <div className="p-4 border-b border-border space-y-1">
        <h3 className="text-sm font-semibold text-foreground">Реальные переходы людей из ИИ</h3>
        <p className="text-xs text-muted-foreground">
          Фиксируются по Referer (ChatGPT, Perplexity, Claude, Gemini, Copilot, Алиса/Нейро) и UTM-меткам. Обращения ботов вроде ChatGPT-User сюда не попадают.
        </p>
      </div>
      {referrals.length === 0 ? (
        <div className="p-8 text-center text-sm text-muted-foreground">
          Переходы пользователей из AI-систем за выбранный период не зафиксированы.
        </div>
      ) : (
        <div className="overflow-x-auto">
          <table className="w-full text-xs">
            <thead className="bg-muted/40 text-muted-foreground border-b border-border">
              <tr>
                <th className="text-left font-medium px-4 py-2.5">AI-платформа</th>
                <th className="text-right font-medium px-3 py-2.5">Всего переходов</th>
                <th className="text-right font-medium px-3 py-2.5">По Referer (Probable)</th>
                <th className="text-right font-medium px-4 py-2.5">Только UTM (Unverified)</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-border/60">
              {referrals.map((r) => (
                <tr key={r.actorKey} className="hover:bg-muted/20">
                  <td className="px-4 py-2.5 font-medium text-foreground">{r.name}</td>
                  <td className="px-3 py-2.5 text-right font-mono text-foreground">{r.hits}</td>
                  <td className="px-3 py-2.5 text-right font-mono text-emerald-400">{r.probable}</td>
                  <td className="px-4 py-2.5 text-right font-mono text-amber-400">{r.unverified}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </Card>
  );
}

export function AiTrafficPagesTab({ pages }: { pages: PageSummaryRow[] }) {
  const [errorsOnly, setErrorsOnly] = useState(false);

  const visible = errorsOnly
    ? pages.filter((p) => p.status403 + p.status404 + p.status5xx > 0)
    : pages;

  return (
    <Card className="border-border bg-card overflow-hidden">
      <div className="p-4 border-b border-border flex items-center justify-between flex-wrap gap-3">
        <div>
          <h3 className="text-sm font-semibold text-foreground">Страницы и HTTP-статусы</h3>
          <p className="text-xs text-muted-foreground">
            Какие разделы сайта обходят AI-боты, куда приходят люди и где возникают ошибки доступа
          </p>
        </div>
        <Button
          size="sm"
          variant={errorsOnly ? 'default' : 'outline'}
          onClick={() => setErrorsOnly((v) => !v)}
        >
          <AlertCircle className="w-3.5 h-3.5 mr-1.5" />
          Только с ошибками 4xx/5xx
        </Button>
      </div>
      {visible.length === 0 ? (
        <div className="p-8 text-center text-sm text-muted-foreground">
          {errorsOnly ? 'Страниц с HTTP-ошибками 403/404/5xx не обнаружено.' : 'Нет данных по страницам за период.'}
        </div>
      ) : (
        <div className="overflow-x-auto">
          <table className="w-full text-xs">
            <thead className="bg-muted/40 text-muted-foreground border-b border-border">
              <tr>
                <th className="text-left font-medium px-4 py-2.5">URL-путь</th>
                <th className="text-right font-medium px-3 py-2.5">AI-боты</th>
                <th className="text-right font-medium px-3 py-2.5">Verified</th>
                <th className="text-right font-medium px-3 py-2.5">Переходы</th>
                <th className="text-right font-medium px-3 py-2.5">2xx / 3xx</th>
                <th className="text-right font-medium px-3 py-2.5">403 / 404 / 5xx</th>
                <th className="text-right font-medium px-4 py-2.5">Последний визит</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-border/60">
              {visible.slice(0, 100).map((p) => {
                const hasErr = p.status403 + p.status404 + p.status5xx > 0;
                return (
                  <tr key={p.urlPath} className="hover:bg-muted/20">
                    <td className="px-4 py-2.5 font-mono text-foreground max-w-[320px] truncate" title={p.urlPath}>
                      {p.urlPath}
                    </td>
                    <td className="px-3 py-2.5 text-right font-mono text-foreground">{p.botHits}</td>
                    <td className="px-3 py-2.5 text-right font-mono text-emerald-400">{p.verifiedBotHits}</td>
                    <td className="px-3 py-2.5 text-right font-mono text-blue-400">{p.referralHits}</td>
                    <td className="px-3 py-2.5 text-right font-mono text-muted-foreground">
                      {p.status2xx} / {p.status3xx}
                    </td>
                    <td className={`px-3 py-2.5 text-right font-mono ${hasErr ? 'text-red-400 font-semibold' : 'text-muted-foreground'}`}>
                      {p.status403} / {p.status404} / {p.status5xx}
                    </td>
                    <td className="px-4 py-2.5 text-right text-muted-foreground whitespace-nowrap">
                      {new Date(p.lastSeenAt).toLocaleString('ru-RU')}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}
    </Card>
  );
}