import { useState } from 'react';
import { Card } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import {
  AlertTriangle,
  CalendarDays,
  Download,
  FileSpreadsheet,
  Loader2,
  Sparkles,
  Trash2,
} from 'lucide-react';
import type { AiTrafficSite } from '@/lib/aiTraffic/types';
import {
  exportAiTrafficWeeklyCsv,
  exportAiTrafficWeeklyDocx,
} from '@/lib/aiTraffic/exportWeeklyReport';
import {
  formatWeekRange,
  formatWoW,
  type AiTrafficWeeklyReportRow,
} from '@/lib/aiTraffic/weeklyReport';
import {
  isoWeekStart,
  previousWeekStart,
  resolveWeekRange,
} from '../../../supabase/functions/_shared/ai-traffic-weekly';

interface Props {
  site: AiTrafficSite;
  reports: AiTrafficWeeklyReportRow[];
  generating: boolean;
  onGenerate: (week: 'current' | 'previous') => void;
  onDelete: (id: string) => void;
}

function priorityClass(priority: string) {
  if (priority === 'P1') return 'bg-red-500/15 text-red-400 border-red-500/30';
  if (priority === 'P2') return 'bg-amber-500/15 text-amber-400 border-amber-500/30';
  return 'bg-blue-500/15 text-blue-400 border-blue-400/30';
}

export function AiTrafficWeeklyTab({ site, reports, generating, onGenerate, onDelete }: Props) {
  const [openId, setOpenId] = useState<string>(reports[0]?.id ?? '');
  const today = new Date().toISOString().slice(0, 10);
  const currentMonday = isoWeekStart(today);
  const currentRange = resolveWeekRange(currentMonday, today);
  const previousRange = resolveWeekRange(previousWeekStart(currentMonday), today);

  return (
    <div className="space-y-6">
      <Card className="p-5 border-border bg-card space-y-3">
        <div className="flex items-center gap-2">
          <CalendarDays className="w-4 h-4 text-primary" />
          <h3 className="text-sm font-semibold text-foreground">Недельный отчёт для клиента</h3>
        </div>
        <p className="text-xs text-muted-foreground leading-relaxed">
          Отчёт собирается за календарную неделю (понедельник — воскресенье) из реальных событий сайта
          {` ${site.domain} `}
          и подписывается ИИ-выводом. Цифры считаются детерминированно: ИИ не придумывает показатели и не
          добавляет страницы, которых не было в данных.
        </p>
        <div className="flex items-center gap-2 flex-wrap pt-1">
          <Button size="sm" onClick={() => onGenerate('previous')} disabled={generating}>
            {generating ? (
              <Loader2 className="w-3.5 h-3.5 mr-1.5 animate-spin" />
            ) : (
              <Sparkles className="w-3.5 h-3.5 mr-1.5" />
            )}
            Прошлая неделя · {formatWeekRange(previousRange.weekStart, previousRange.weekEnd)}
          </Button>
          <Button
            size="sm"
            variant="outline"
            onClick={() => onGenerate('current')}
            disabled={generating}
          >
            Текущая неделя · {formatWeekRange(currentRange.weekStart, currentRange.weekEnd)} (
            {currentRange.daysElapsed} дн.)
          </Button>
        </div>
        <p className="text-[11px] text-muted-foreground">
          Кнопка «Прошлая неделя» сравнивает неделю с предыдущей. Если данных мало, отчёт честно покажет
          покрытие днями и не будет делать выводов о тренде.
        </p>
      </Card>

      {reports.length === 0 && (
        <Card className="p-8 text-center text-sm text-muted-foreground border-border bg-card">
          Недельных отчётов пока нет. Сформруйте первый — он сохранится и будет доступен для выгрузки в Word
          и CSV.
        </Card>
      )}

      {reports.map((report) => {
        const snap = report.metrics_snapshot;
        const isOpen = openId === report.id;
        return (
          <Card key={report.id} className="p-5 border-border bg-card space-y-4">
            <div className="flex items-start justify-between gap-3 flex-wrap border-b border-border pb-3">
              <div>
                <h3 className="text-sm font-semibold text-foreground">
                  {formatWeekRange(snap.week.week_start, snap.week.week_end)}
                </h3>
                <p className="text-xs text-muted-foreground">
                  Дней с данными: {snap.week.days_with_data} из {snap.week.days_elapsed} · создан{' '}
                  {new Date(report.created_at).toLocaleString('ru-RU')}
                </p>
              </div>
              <div className="flex items-center gap-2 flex-wrap">
                <Button size="sm" onClick={() => exportAiTrafficWeeklyDocx(report)}>
                  <Download className="w-3.5 h-3.5 mr-1.5" />
                  Word (.docx)
                </Button>
                <Button size="sm" variant="outline" onClick={() => exportAiTrafficWeeklyCsv(report)}>
                  <FileSpreadsheet className="w-3.5 h-3.5 mr-1.5" />
                  CSV
                </Button>
                <Button
                  size="sm"
                  variant="ghost"
                  className="text-red-400 hover:text-red-300"
                  onClick={() => onDelete(report.id)}
                >
                  <Trash2 className="w-3.5 h-3.5" />
                </Button>
              </div>
            </div>

            <div className="grid grid-cols-2 md:grid-cols-4 gap-3 text-xs">
              <div className="p-3 rounded-lg border border-border bg-muted/20 space-y-0.5">
                <div className="text-muted-foreground">Обращения AI-ботов</div>
                <div className="text-lg font-semibold text-foreground font-mono">{snap.totals.botHits}</div>
                <div className="text-[11px] text-muted-foreground">
                  {formatWoW(snap.week_over_week.bot_hits)}
                </div>
              </div>
              <div className="p-3 rounded-lg border border-border bg-muted/20 space-y-0.5">
                <div className="text-muted-foreground">Переходы людей из ИИ</div>
                <div className="text-lg font-semibold text-foreground font-mono">{snap.totals.referralHits}</div>
                <div className="text-[11px] text-muted-foreground">
                  {formatWoW(snap.week_over_week.referral_hits)}
                </div>
              </div>
              <div className="p-3 rounded-lg border border-border bg-muted/20 space-y-0.5">
                <div className="text-muted-foreground">Подтверждённые IP</div>
                <div className="text-lg font-semibold text-emerald-400 font-mono">{snap.totals.verified}</div>
                <div className="text-[11px] text-muted-foreground">
                  {formatWoW(snap.week_over_week.verified_hits)}
                </div>
              </div>
              <div className="p-3 rounded-lg border border-border bg-muted/20 space-y-0.5">
                <div className="text-muted-foreground">Подозрительные</div>
                <div
                  className={`text-lg font-semibold font-mono ${snap.totals.suspicious > 0 ? 'text-red-400' : 'text-foreground'}`}
                >
                  {snap.totals.suspicious}
                </div>
                <div className="text-[11px] text-muted-foreground">
                  {formatWoW(snap.week_over_week.suspicious_hits)}
                </div>
              </div>
            </div>

            <div className="space-y-1.5">
              <div className="text-xs font-semibold text-foreground">Общий вывод</div>
              <p className="text-xs text-muted-foreground leading-relaxed">
                {report.report_json.executive_summary}
              </p>
            </div>

            <div className="flex items-center gap-2">
              <Button size="sm" variant="outline" onClick={() => setOpenId(isOpen ? '' : report.id)}>
                {isOpen ? 'Свернуть детали' : 'Показать разбор и план работ'}
              </Button>
            </div>

            {isOpen && (
              <div className="space-y-4 pt-1">
                <div className="grid grid-cols-1 md:grid-cols-2 gap-4 text-xs leading-relaxed">
                  <div className="space-y-1">
                    <div className="font-semibold text-foreground">Сравнение с предыдущей неделей</div>
                    <p className="text-muted-foreground">{report.report_json.week_over_week}</p>
                  </div>
                  <div className="space-y-1">
                    <div className="font-semibold text-foreground">Доступность для AI-ботов</div>
                    <p className="text-muted-foreground">{report.report_json.bot_access_assessment}</p>
                  </div>
                  <div className="space-y-1">
                    <div className="font-semibold text-foreground">Переходы людей из ИИ</div>
                    <p className="text-muted-foreground">{report.report_json.referral_performance}</p>
                  </div>
                  <div className="space-y-1">
                    <div className="font-semibold text-foreground">Качество данных</div>
                    <p className="text-muted-foreground">{report.report_json.data_quality_assessment}</p>
                  </div>
                </div>

                {snap.bots.length > 0 && (
                  <div className="space-y-1.5">
                    <div className="text-xs font-semibold text-foreground">AI-боты за неделю</div>
                    <div className="flex items-center gap-2 flex-wrap">
                      {snap.bots.map((b) => (
                        <Badge key={b.actorKey} variant="outline" className="text-[11px]">
                          {b.name} · {b.hits}
                        </Badge>
                      ))}
                    </div>
                  </div>
                )}

                {report.report_json.recommendations.length > 0 && (
                  <div className="space-y-2">
                    <div className="text-xs font-semibold text-foreground">План работ на следующую неделю</div>
                    {report.report_json.recommendations.map((rec, idx) => (
                      <div
                        key={idx}
                        className="p-3 rounded-lg border border-border bg-muted/20 space-y-1 text-xs"
                      >
                        <div className="flex items-center gap-2 flex-wrap">
                          <Badge variant="outline" className={priorityClass(rec.priority)}>
                            {rec.priority}
                          </Badge>
                          <span className="font-semibold text-foreground">{rec.title}</span>
                          {rec.url_path && (
                            <span className="font-mono text-[11px] text-muted-foreground">{rec.url_path}</span>
                          )}
                        </div>
                        <div className="text-muted-foreground">
                          <span className="text-foreground/80 font-medium">Факты:</span> {rec.evidence}
                        </div>
                        <div className="text-muted-foreground">
                          <span className="text-foreground/80 font-medium">Действие:</span> {rec.action}
                        </div>
                      </div>
                    ))}
                  </div>
                )}

                {report.report_json.caveats.length > 0 && (
                  <div className="p-3 rounded-lg border border-amber-500/30 bg-amber-500/5 space-y-1.5 text-xs">
                    <div className="flex items-center gap-1.5 font-semibold text-amber-400">
                      <AlertTriangle className="w-3.5 h-3.5" />
                      Ограничения отчёта
                    </div>
                    <ul className="list-disc pl-4 text-muted-foreground space-y-1">
                      {report.report_json.caveats.map((c, i) => (
                        <li key={i}>{c}</li>
                      ))}
                    </ul>
                  </div>
                )}
              </div>
            )}
          </Card>
        );
      })}
    </div>
  );
}
