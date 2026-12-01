import { Card } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { FileText, Download, Sparkles, Loader2, AlertTriangle } from 'lucide-react';
import type {
  AiTrafficEventRow,
  AiTrafficInsightRecord,
  AiTrafficSite,
} from '@/lib/aiTraffic/types';
import {
  exportAiTrafficDocx,
  exportEventsCsv,
  type BotSummaryRow,
  type PageSummaryRow,
  type ReferralSummaryRow,
} from '@/lib/aiTraffic/exportReport';

interface Props {
  site: AiTrafficSite;
  periodDays: number;
  totals: {
    botHits: number;
    referralHits: number;
    verifiedHits: number;
    probableHits: number;
    unverifiedHits: number;
    suspiciousHits: number;
    err403: number;
    err404: number;
    err5xx: number;
  };
  bots: BotSummaryRow[];
  referrals: ReferralSummaryRow[];
  pages: PageSummaryRow[];
  events: AiTrafficEventRow[];
  insights: AiTrafficInsightRecord[];
  generatingInsight: boolean;
  onGenerateInsight: () => void;
}

export function AiTrafficReportsTab({
  site,
  periodDays,
  totals,
  bots,
  referrals,
  pages,
  events,
  insights,
  generatingInsight,
  onGenerateInsight,
}: Props) {
  const latest = insights[0] ?? null;
  const hasRealData = totals.botHits + totals.referralHits > 0;

  const handleDocx = () => {
    exportAiTrafficDocx({
      site,
      periodDays,
      totals,
      bots,
      referrals,
      pages,
      insight: latest?.insight_json ?? null,
    });
  };

  return (
    <div className="space-y-6">
      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
        <Card className="p-5 border-border bg-card space-y-3">
          <div className="flex items-center gap-2">
            <FileText className="w-4 h-4 text-primary" />
            <h3 className="text-sm font-semibold text-foreground">Выгрузка отчёта для клиента</h3>
          </div>
          <p className="text-xs text-muted-foreground leading-relaxed">
            Word-документ включает KPI за {periodDays} дн., таблицы AI-ботов и AI-переходов, проблемные URL (403/404/5xx), статусы верификации, ограничения WordPress-плагина и последнее ИИ-заключение.
          </p>
          <div className="flex items-center gap-2 flex-wrap pt-1">
            <Button size="sm" onClick={handleDocx}>
              <Download className="w-3.5 h-3.5 mr-1.5" />
              Скачать Word (.docx)
            </Button>
            <Button
              size="sm"
              variant="outline"
              onClick={() => exportEventsCsv(site, events)}
              disabled={events.length === 0}
            >
              <Download className="w-3.5 h-3.5 mr-1.5" />
              Журнал событий (.csv)
            </Button>
          </div>
        </Card>

        <Card className="p-5 border-border bg-card space-y-3">
          <div className="flex items-center gap-2">
            <Sparkles className="w-4 h-4 text-primary" />
            <h3 className="text-sm font-semibold text-foreground">Экспертный ИИ-разбор</h3>
          </div>
          <p className="text-xs text-muted-foreground leading-relaxed">
            ИИ не считает метрики — он получает готовую детерминированную сводку с сервера, разбирает ошибки доступа, подозрительный трафик (спуфинг UA) и формирует приоритетный план действий.
          </p>
          <div className="pt-1">
            <Button
              size="sm"
              onClick={onGenerateInsight}
              disabled={generatingInsight || !hasRealData}
            >
              {generatingInsight ? (
                <>
                  <Loader2 className="w-3.5 h-3.5 mr-1.5 animate-spin" />
                  Анализирую реальные данные…
                </>
              ) : (
                <>
                  <Sparkles className="w-3.5 h-3.5 mr-1.5" />
                  Сформировать ИИ-разбор за {periodDays} дн.
                </>
              )}
            </Button>
            {!hasRealData && (
              <p className="text-[11px] text-muted-foreground mt-2">
                Доступно после получения первых реальных событий с WordPress-сайта.
              </p>
            )}
          </div>
        </Card>
      </div>

      {latest && (
        <Card className="p-5 border-border bg-card space-y-5">
          <div className="flex items-center justify-between flex-wrap gap-2 border-b border-border pb-3">
            <div>
              <h3 className="text-sm font-semibold text-foreground">
                Последний экспертный ИИ-разбор (период {latest.period_days} дн.)
              </h3>
              <p className="text-xs text-muted-foreground">
                Создан: {new Date(latest.created_at).toLocaleString('ru-RU')}
              </p>
            </div>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-4 text-xs leading-relaxed">
            <div className="space-y-1">
              <div className="font-semibold text-foreground">Общий вывод</div>
              <p className="text-muted-foreground">{latest.insight_json.executive_summary}</p>
            </div>
            <div className="space-y-1">
              <div className="font-semibold text-foreground">Доступность для AI-ботов</div>
              <p className="text-muted-foreground">{latest.insight_json.bot_access_assessment}</p>
            </div>
            <div className="space-y-1">
              <div className="font-semibold text-foreground">Гигиена и верификация трафика</div>
              <p className="text-muted-foreground">{latest.insight_json.verification_hygiene}</p>
            </div>
            <div className="space-y-1">
              <div className="font-semibold text-foreground">Переходы людей из ИИ</div>
              <p className="text-muted-foreground">{latest.insight_json.referral_performance}</p>
            </div>
          </div>

          {latest.insight_json.critical_issues.length > 0 && (
            <div className="space-y-2.5">
              <div className="text-xs font-semibold text-foreground">Приоритетные задачи</div>
              <div className="space-y-2">
                {latest.insight_json.critical_issues.map((item, idx) => (
                  <div
                    key={idx}
                    className="p-3 rounded-lg border border-border bg-muted/20 space-y-1 text-xs"
                  >
                    <div className="flex items-center gap-2 flex-wrap">
                      <Badge
                        variant="outline"
                        className={
                          item.priority === 'P1'
                            ? 'bg-red-500/15 text-red-400 border-red-500/30'
                            : item.priority === 'P2'
                              ? 'bg-amber-500/15 text-amber-400 border-amber-500/30'
                              : 'bg-blue-500/15 text-blue-400 border-blue-500/30'
                        }
                      >
                        {item.priority}
                      </Badge>
                      <span className="font-semibold text-foreground">{item.title}</span>
                    </div>
                    <div className="text-muted-foreground">
                      <span className="text-foreground/80 font-medium">Факты:</span> {item.evidence}
                    </div>
                    <div className="text-muted-foreground">
                      <span className="text-foreground/80 font-medium">Действие:</span> {item.action}
                    </div>
                  </div>
                ))}
              </div>
            </div>
          )}

          {latest.insight_json.plugin_visibility_caveats.length > 0 && (
            <div className="p-3 rounded-lg border border-amber-500/30 bg-amber-500/5 space-y-1.5 text-xs">
              <div className="flex items-center gap-1.5 font-semibold text-amber-400">
                <AlertTriangle className="w-3.5 h-3.5" />
                Ограничения видимости WordPress-пилота
              </div>
              <ul className="list-disc pl-4 text-muted-foreground space-y-1">
                {latest.insight_json.plugin_visibility_caveats.map((c, i) => (
                  <li key={i}>{c}</li>
                ))}
              </ul>
            </div>
          )}
        </Card>
      )}
    </div>
  );
}