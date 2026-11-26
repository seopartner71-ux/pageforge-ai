import {
  AlertTriangle,
  CheckCircle2,
  MapPin,
  Sparkles,
  Star,
  TrendingUp,
  XCircle,
} from "lucide-react";
import { Card } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import type { CheckStatus, CheckTier, YandexBusinessAuditReport } from "@/lib/yandexBusiness/types";

const TIER_CONFIG: Record<CheckTier, { label: string; hint: string; badge: string }> = {
  critical: { label: "Критично", hint: "Закрыть в первую очередь", badge: "bg-destructive/15 text-destructive border-destructive/30" },
  important: { label: "Важно", hint: "Усиливает доверие и позиции", badge: "bg-amber-500/15 text-amber-500 border-amber-500/30" },
  recommended: { label: "Рекомендовано", hint: "Точки роста на потом", badge: "bg-muted text-muted-foreground border-border" },
};

const PRIORITY_BADGE = {
  P1: "bg-destructive/15 text-destructive border-destructive/30",
  P2: "bg-amber-500/15 text-amber-500 border-amber-500/30",
  P3: "bg-primary/15 text-primary border-primary/30",
};

function StatusIcon({ status }: { status: CheckStatus }) {
  if (status === "ok") return <CheckCircle2 className="w-4 h-4 text-emerald-500 shrink-0" />;
  if (status === "fail") return <XCircle className="w-4 h-4 text-destructive shrink-0" />;
  return <AlertTriangle className="w-4 h-4 text-amber-500 shrink-0" />;
}

function CompareBar({
  label,
  value,
  max,
  accent = false,
}: {
  label: string;
  value: number | null;
  max: number;
  accent?: boolean;
}) {
  if (value == null) return null;
  const pct = max > 0 ? Math.max(2, Math.min(100, Math.round((value / max) * 100))) : 0;
  return (
    <div className="space-y-1.5">
      <div className="flex items-center justify-between gap-2 text-sm">
        <span className="text-muted-foreground break-words">{label}</span>
        <span className="font-semibold text-foreground shrink-0">{value.toLocaleString("ru-RU")}</span>
      </div>
      <div className="h-2 rounded-full bg-muted overflow-hidden">
        <div className={`h-full rounded-full ${accent ? "bg-primary" : "bg-amber-500"}`} style={{ width: `${pct}%` }} />
      </div>
    </div>
  );
}

export function YandexBusinessReportView({ report }: { report: YandexBusinessAuditReport }) {
  const { header, kpis, reviews, completeness, localDemand, searchVisibility, quickStart, aiConclusion } = report;
  const metaLine = [header.address, header.platform ?? "Яндекс Карты", header.auditDate].filter(Boolean).join(" · ");

  const hasReviews = Boolean(
    reviews.rating != null || reviews.analyzedCount != null || reviews.summaryText || reviews.avgResponseTime || reviews.swotStrengths || reviews.praisedQuote,
  );
  const revTotal = Math.max(
    1,
    (reviews.positiveCount ?? 0) + (reviews.neutralCount ?? 0) + (reviews.negativeCount ?? 0),
  );

  const hasDemand = Boolean(
    localDemand.trafficSharePct || localDemand.residentsCount || localDemand.unrealizedDemandYear || localDemand.yandexBusinessRank || localDemand.directClicksCompany != null,
  );
  const maxDirect = Math.max(localDemand.directClicksCompany ?? 0, localDemand.directClicksLeader ?? 0, 1);
  const maxCategory = Math.max(localDemand.categoryClicksCompany ?? 0, localDemand.categoryClicksLeader ?? 0, 1);

  const hasVisibility = Boolean(searchVisibility.top10Count != null || searchVisibility.queries.length > 0);

  return (
    <div className="space-y-6">
      {/* 1. Executive Header + KPIs */}
      <Card className="p-6 space-y-5">
        <div className="space-y-1">
          <h2 className="text-2xl sm:text-3xl font-bold tracking-tight text-foreground">{header.companyName}</h2>
          {metaLine && (
            <p className="text-sm text-muted-foreground flex items-center gap-1.5 flex-wrap">
              <MapPin className="w-4 h-4 shrink-0 text-primary" />
              <span>{metaLine}</span>
            </p>
          )}
        </div>

        {header.headlineSummary && (
          <p className="text-base sm:text-lg font-medium leading-relaxed text-foreground">{header.headlineSummary}</p>
        )}

        {header.lostRevenueAmount && (
          <div className="rounded-lg border border-amber-500/30 bg-amber-500/10 p-4 space-y-1">
            <div className="text-xl sm:text-2xl font-bold text-amber-500">{header.lostRevenueAmount}</div>
            {header.lostRevenueNote && <p className="text-sm text-muted-foreground">{header.lostRevenueNote}</p>}
          </div>
        )}

        {header.scopeNote && <p className="text-sm text-muted-foreground">{header.scopeNote}</p>}

        {(kpis.visibilityPct || kpis.completenessPct || kpis.reputationRating) && (
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            {kpis.visibilityPct && (
              <div className="rounded-lg border border-border border-t-2 border-t-amber-500 bg-muted/30 p-4 space-y-1">
                <div className="text-xs text-muted-foreground">Видимость в поиске</div>
                <div className="text-2xl font-bold text-foreground">{kpis.visibilityPct}</div>
                {kpis.visibilitySubtext && <p className="text-xs text-muted-foreground">{kpis.visibilitySubtext}</p>}
              </div>
            )}
            {kpis.completenessPct && (
              <div className="rounded-lg border border-border border-t-2 border-t-primary bg-muted/30 p-4 space-y-1">
                <div className="text-xs text-muted-foreground">Заполненность карточки</div>
                <div className="text-2xl font-bold text-foreground">{kpis.completenessPct}</div>
                {kpis.completenessSubtext && <p className="text-xs text-muted-foreground">{kpis.completenessSubtext}</p>}
              </div>
            )}
            {kpis.reputationRating && (
              <div className="rounded-lg border border-border border-t-2 border-t-emerald-500 bg-muted/30 p-4 space-y-1">
                <div className="text-xs text-muted-foreground">Оценка репутации</div>
                <div className="text-2xl font-bold text-foreground flex items-center gap-1.5">
                  <span>{kpis.reputationRating}</span>
                </div>
                {kpis.reputationSubtext && <p className="text-xs text-muted-foreground">{kpis.reputationSubtext}</p>}
              </div>
            )}
          </div>
        )}
      </Card>

      {/* 2. Reviews & SWOT */}
      {hasReviews && (
        <Card className="p-6 space-y-5">
          <div>
            <h3 className="text-xl font-semibold text-foreground">Рейтинг и что о вас говорят</h3>
            {reviews.analyzedCount != null && (
              <p className="text-sm text-muted-foreground mt-0.5">Проанализировано отзывов: {reviews.analyzedCount}</p>
            )}
          </div>

          {reviews.summaryText && (
            <div className="rounded-lg bg-muted/40 border border-border p-4 text-sm leading-relaxed text-foreground">
              {reviews.summaryText}
            </div>
          )}

          {(reviews.rating != null || reviews.positiveCount != null) && (
            <div className="grid grid-cols-1 md:grid-cols-[140px_1fr] gap-4 items-center">
              {reviews.rating != null && (
                <div className="flex items-center gap-2 text-3xl font-bold text-foreground">
                  <span>{reviews.rating.toFixed(1)}</span>
                  <Star className="w-7 h-7 fill-amber-400 text-amber-400" />
                </div>
              )}
              <div className="space-y-2 text-sm">
                {[
                  { label: "Положительные", count: reviews.positiveCount, color: "bg-emerald-500" },
                  { label: "Нейтральные", count: reviews.neutralCount, color: "bg-amber-400" },
                  { label: "Отрицательные", count: reviews.negativeCount, color: "bg-destructive" },
                ].map((row) =>
                  row.count != null ? (
                    <div key={row.label} className="grid grid-cols-[120px_1fr_36px] items-center gap-3">
                      <span className="text-muted-foreground">{row.label}</span>
                      <div className="h-2 rounded-full bg-muted overflow-hidden">
                        <div className={`h-full rounded-full ${row.color}`} style={{ width: `${Math.round((row.count / revTotal) * 100)}%` }} />
                      </div>
                      <span className="text-right font-semibold">{row.count}</span>
                    </div>
                  ) : null,
                )}
              </div>
            </div>
          )}

          {(reviews.avgResponseTime || reviews.unansweredCount != null) && (
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              {reviews.avgResponseTime && (
                <div className="rounded-lg border border-border bg-muted/30 p-4 space-y-1">
                  <div className="text-xl font-bold text-foreground">{reviews.avgResponseTime}</div>
                  <div className="text-xs text-muted-foreground">среднее время ответа на отзыв</div>
                  {reviews.responseTimeNote && (
                    <p className={`text-xs font-medium ${reviews.responseTimeAlert ? "text-destructive" : "text-emerald-500"}`}>
                      {reviews.responseTimeNote}
                    </p>
                  )}
                </div>
              )}
              {reviews.unansweredCount != null && (
                <div className="rounded-lg border border-border bg-muted/30 p-4 space-y-1">
                  <div className="text-xl font-bold text-foreground">{reviews.unansweredCount} отзывов</div>
                  <div className="text-xs text-muted-foreground">пока без ответа</div>
                  {reviews.unansweredNote && (
                    <p className={`text-xs font-medium ${reviews.unansweredCount === 0 ? "text-emerald-500" : "text-amber-500"}`}>
                      {reviews.unansweredNote}
                    </p>
                  )}
                </div>
              )}
            </div>
          )}

          {(reviews.praisedQuote || reviews.attentionNote) && (
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div className="rounded-lg border border-emerald-500/25 bg-emerald-500/10 p-4 space-y-1.5">
                <div className="text-xs font-semibold text-emerald-500">За что хвалят</div>
                <p className="text-sm text-foreground leading-relaxed">{reviews.praisedQuote ?? "—"}</p>
              </div>
              <div className="rounded-lg border border-destructive/25 bg-destructive/10 p-4 space-y-1.5">
                <div className="text-xs font-semibold text-destructive">На что обращают внимание</div>
                <p className="text-sm text-foreground leading-relaxed">{reviews.attentionNote ?? "—"}</p>
              </div>
            </div>
          )}

          {(reviews.swotStrengths || reviews.swotWeaknesses || reviews.swotOpportunities || reviews.swotThreats) && (
            <div className="space-y-3">
              <h4 className="text-base font-semibold text-foreground">SWOT по отзывам</h4>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-sm">
                {reviews.swotStrengths && (
                  <div className="rounded-lg border border-emerald-500/25 bg-emerald-500/10 p-4 space-y-1">
                    <div className="font-semibold text-emerald-500">Сильные стороны</div>
                    <p className="text-foreground leading-relaxed">{reviews.swotStrengths}</p>
                  </div>
                )}
                {reviews.swotWeaknesses && (
                  <div className="rounded-lg border border-destructive/25 bg-destructive/10 p-4 space-y-1">
                    <div className="font-semibold text-destructive">Слабые стороны</div>
                    <p className="text-foreground leading-relaxed">{reviews.swotWeaknesses}</p>
                  </div>
                )}
                {reviews.swotOpportunities && (
                  <div className="rounded-lg border border-amber-500/25 bg-amber-500/10 p-4 space-y-1">
                    <div className="font-semibold text-amber-500">Возможности</div>
                    <p className="text-foreground leading-relaxed">{reviews.swotOpportunities}</p>
                  </div>
                )}
                {reviews.swotThreats && (
                  <div className="rounded-lg border border-border bg-muted/40 p-4 space-y-1">
                    <div className="font-semibold text-foreground">Что учитывать</div>
                    <p className="text-muted-foreground leading-relaxed">{reviews.swotThreats}</p>
                  </div>
                )}
              </div>
            </div>
          )}
        </Card>
      )}

      {/* 3. Profile Completeness */}
      {(completeness.items.length > 0 || completeness.percent != null) && (
        <Card className="p-6 space-y-5">
          <div>
            <h3 className="text-xl font-semibold text-foreground">
              Карточка заполнена{completeness.percent != null ? ` на ${completeness.percent}%` : ""}
            </h3>
            {completeness.subtitle && <p className="text-sm text-muted-foreground mt-0.5">{completeness.subtitle}</p>}
          </div>
          {(["critical", "important", "recommended"] as CheckTier[]).map((tier) => {
            const list = completeness.items.filter((i) => i.tier === tier);
            if (!list.length) return null;
            const cfg = TIER_CONFIG[tier];
            return (
              <div key={tier} className="space-y-2">
                <div className="flex items-center gap-2 flex-wrap">
                  <Badge variant="outline" className={cfg.badge}>{cfg.label}</Badge>
                  <span className="text-xs text-muted-foreground">{cfg.hint}</span>
                </div>
                <div className="space-y-2">
                  {list.map((it, idx) => (
                    <div
                      key={`${tier}-${idx}`}
                      className={`flex items-center justify-between gap-3 rounded-lg border px-3.5 py-2.5 text-sm ${
                        it.status === "fail" ? "border-destructive/30 bg-destructive/10" : "border-border bg-muted/30"
                      }`}
                    >
                      <div className="flex items-center gap-2.5 min-w-0">
                        <StatusIcon status={it.status} />
                        <span className="text-foreground break-words">{it.title}</span>
                      </div>
                      {it.value && <span className="text-xs font-medium text-muted-foreground shrink-0">{it.value}</span>}
                    </div>
                  ))}
                </div>
              </div>
            );
          })}
        </Card>
      )}

      {/* 4. Local Demand & Competition */}
      {hasDemand && (
        <Card className="p-6 space-y-5">
          {localDemand.trafficSharePct && (
            <div className="flex items-start gap-4 flex-wrap">
              <span className="text-3xl font-bold text-amber-500">{localDemand.trafficSharePct}</span>
              <div>
                <h3 className="text-lg font-semibold text-foreground">
                  Доля трафика{localDemand.radiusMeters ? ` в радиусе ${localDemand.radiusMeters} метров` : ""}
                </h3>
                {localDemand.leaderShareNote && <p className="text-sm text-muted-foreground">{localDemand.leaderShareNote}</p>}
              </div>
            </div>
          )}

          {(localDemand.residentsCount || localDemand.officeWorkersCount || localDemand.averageCheck) && (
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              {localDemand.residentsCount && (
                <div className="rounded-lg border border-border bg-muted/30 p-3.5">
                  <div className="text-xl font-bold text-foreground">{localDemand.residentsCount}</div>
                  <div className="text-xs text-muted-foreground">Живёт в радиусе</div>
                </div>
              )}
              {localDemand.officeWorkersCount && (
                <div className="rounded-lg border border-border bg-muted/30 p-3.5">
                  <div className="text-xl font-bold text-foreground">{localDemand.officeWorkersCount}</div>
                  <div className="text-xs text-muted-foreground">Офисных служащих</div>
                </div>
              )}
              {localDemand.averageCheck && (
                <div className="rounded-lg border border-border bg-muted/30 p-3.5">
                  <div className="text-xl font-bold text-foreground">{localDemand.averageCheck}</div>
                  <div className="text-xs text-muted-foreground">Средний чек</div>
                </div>
              )}
            </div>
          )}

          {localDemand.unrealizedDemandYear && (
            <div className="rounded-lg border border-border bg-muted/40 p-5 text-center space-y-1">
              <div className="text-xs text-muted-foreground">Нереализованный спрос за год</div>
              <div className="text-2xl sm:text-3xl font-bold text-amber-500">{localDemand.unrealizedDemandYear}</div>
              {localDemand.totalMarketNote && <p className="text-xs text-muted-foreground">{localDemand.totalMarketNote}</p>}
            </div>
          )}

          {(localDemand.yandexBusinessRank || localDemand.rubricQueries30d) && (
            <div className="space-y-3">
              <h4 className="text-base font-semibold text-foreground">Конкурентная позиция</h4>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-sm">
                {localDemand.yandexBusinessRank && (
                  <div className="flex items-center justify-between rounded-lg border border-emerald-500/25 bg-emerald-500/10 px-4 py-3">
                    <span className="text-foreground">Место в Яндекс Бизнесе</span>
                    <span className="font-bold text-emerald-500">{localDemand.yandexBusinessRank}</span>
                  </div>
                )}
                {localDemand.rubricQueries30d && (
                  <div className="flex items-center justify-between rounded-lg border border-border bg-muted/30 px-4 py-3">
                    <span className="text-foreground">Запросы по рубрикам (30 дн.)</span>
                    <span className="font-bold text-foreground">{localDemand.rubricQueries30d}</span>
                  </div>
                )}
              </div>
            </div>
          )}

          {(localDemand.directClicksCompany != null || localDemand.categoryClicksCompany != null) && (
            <div className="space-y-3">
              <h4 className="text-sm font-semibold text-foreground">Переходы за 30 дней</h4>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <CompareBar label={`Прямые на «${header.companyName}»`} value={localDemand.directClicksCompany} max={maxDirect} />
                <CompareBar label="Прямые у лидера" value={localDemand.directClicksLeader} max={maxDirect} accent />
                <CompareBar label={`По сферам на «${header.companyName}»`} value={localDemand.categoryClicksCompany} max={maxCategory} />
                <CompareBar label="По сферам у лидера" value={localDemand.categoryClicksLeader} max={maxCategory} accent />
              </div>
            </div>
          )}
        </Card>
      )}

      {/* 5. Search Visibility */}
      {hasVisibility && (
        <Card className="p-6 space-y-5">
          <div>
            <h3 className="text-xl font-semibold text-foreground">Видимость в поиске Яндекса</h3>
            {searchVisibility.subtitle && <p className="text-sm text-muted-foreground mt-0.5">{searchVisibility.subtitle}</p>}
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 text-center">
            {searchVisibility.top10Count != null && (
              <div className="rounded-lg border border-emerald-500/25 bg-emerald-500/10 p-4">
                <div className="text-2xl font-bold text-emerald-500">{searchVisibility.top10Count}</div>
                <div className="text-xs font-medium text-foreground">в ТОП-10</div>
                <div className="text-xs text-muted-foreground">вас находят сразу</div>
              </div>
            )}
            {searchVisibility.pos11to20Count != null && (
              <div className="rounded-lg border border-amber-500/25 bg-amber-500/10 p-4">
                <div className="text-2xl font-bold text-amber-500">{searchVisibility.pos11to20Count}</div>
                <div className="text-xs font-medium text-foreground">позиции 11–20</div>
                <div className="text-xs text-muted-foreground">почти не видят</div>
              </div>
            )}
            {searchVisibility.pos21PlusCount != null && (
              <div className="rounded-lg border border-destructive/25 bg-destructive/10 p-4">
                <div className="text-2xl font-bold text-destructive">{searchVisibility.pos21PlusCount}</div>
                <div className="text-xs font-medium text-foreground">позиции 21+</div>
                <div className="text-xs text-muted-foreground">резерв роста</div>
              </div>
            )}
          </div>

          {searchVisibility.queries.length > 0 && (
            <div className="overflow-x-auto rounded-lg border border-border">
              <table className="w-full text-sm">
                <thead>
                  <tr className="border-b border-border bg-muted/40 text-left text-xs text-muted-foreground">
                    <th className="px-4 py-2.5">Частотный запрос</th>
                    <th className="px-4 py-2.5 text-right">Ваша позиция</th>
                  </tr>
                </thead>
                <tbody>
                  {searchVisibility.queries.map((q, idx) => (
                    <tr key={idx} className="border-b border-border/60 last:border-0">
                      <td className="px-4 py-2.5 text-foreground">{q.query}</td>
                      <td className="px-4 py-2.5 text-right">
                        <Badge variant="outline" className={/нет|—/i.test(q.position) ? "bg-amber-500/10 text-amber-500 border-amber-500/30" : "bg-emerald-500/10 text-emerald-500 border-emerald-500/30"}>
                          {q.position}
                        </Badge>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
          {searchVisibility.shownNote && <p className="text-xs text-muted-foreground">{searchVisibility.shownNote}</p>}

          {(searchVisibility.leaderGapTitle || searchVisibility.leaderGapNote) && (
            <div className="rounded-lg border border-primary/30 bg-primary/10 p-4 flex items-center gap-4">
              {searchVisibility.leaderGapCount != null && (
                <span className="text-2xl font-bold text-primary shrink-0">{searchVisibility.leaderGapCount}</span>
              )}
              <div className="space-y-0.5">
                {searchVisibility.leaderGapTitle && <div className="font-semibold text-foreground text-sm">{searchVisibility.leaderGapTitle}</div>}
                {searchVisibility.leaderGapNote && <p className="text-xs text-muted-foreground">{searchVisibility.leaderGapNote}</p>}
              </div>
            </div>
          )}
        </Card>
      )}

      {/* 6. Quick Start */}
      {quickStart.length > 0 && (
        <Card className="p-6 space-y-4">
          <div>
            <h3 className="text-xl font-semibold text-foreground">С чего начать</h3>
            <p className="text-sm text-muted-foreground">Приоритетные задачи в порядке серьёзности</p>
          </div>
          <div className="space-y-2.5">
            {quickStart.map((item, idx) => {
              const cfg = TIER_CONFIG[item.priority];
              return (
                <div key={idx} className="flex items-start justify-between gap-3 flex-wrap rounded-lg border border-border bg-muted/30 p-3.5">
                  <div className="flex items-start gap-3 min-w-0 flex-1">
                    <span className="w-6 h-6 rounded-full bg-primary text-primary-foreground text-xs font-bold flex items-center justify-center shrink-0 mt-0.5">
                      {idx + 1}
                    </span>
                    <div className="min-w-0">
                      <div className="text-sm font-medium text-foreground">{item.title}</div>
                      {item.description && <p className="text-xs text-muted-foreground mt-0.5">{item.description}</p>}
                    </div>
                  </div>
                  <div className="flex items-center gap-2 shrink-0">
                    <Badge variant="outline" className={cfg.badge}>{cfg.label}</Badge>
                    {item.channel && <Badge variant="secondary">{item.channel}</Badge>}
                  </div>
                </div>
              );
            })}
          </div>
        </Card>
      )}

      {/* 7. AI Expert Conclusion & Action Plan */}
      <Card className="p-6 space-y-5 border-primary/40">
        <div className="flex items-center gap-2">
          <Sparkles className="w-5 h-5 text-primary shrink-0" />
          <h3 className="text-xl font-semibold text-foreground">Экспертный вывод и рекомендации ИИ</h3>
        </div>

        <div className="rounded-lg border border-primary/25 bg-primary/10 p-4 text-sm leading-relaxed text-foreground whitespace-pre-line">
          {aiConclusion.executiveVerdict}
        </div>

        {aiConclusion.keyBottlenecks.length > 0 && (
          <div className="space-y-2">
            <h4 className="text-sm font-semibold text-foreground flex items-center gap-1.5">
              <TrendingUp className="w-4 h-4 text-amber-500" />
              Главные точки потерь
            </h4>
            <ul className="list-disc pl-5 space-y-1.5 text-sm text-muted-foreground">
              {aiConclusion.keyBottlenecks.map((b, i) => <li key={i}>{b}</li>)}
            </ul>
          </div>
        )}

        {aiConclusion.actionPlan.length > 0 && (
          <div className="space-y-3">
            <h4 className="text-sm font-semibold text-foreground">План действий по приоритетам</h4>
            <div className="space-y-3">
              {aiConclusion.actionPlan.map((task, idx) => (
                <div key={idx} className="rounded-lg border border-border bg-muted/25 p-4 space-y-2 text-sm">
                  <div className="flex items-center gap-2 flex-wrap">
                    <Badge variant="outline" className={PRIORITY_BADGE[task.priority]}>{task.priority}</Badge>
                    <span className="font-semibold text-foreground">{task.title}</span>
                  </div>
                  <p className="text-muted-foreground">{task.rationale}</p>
                  {task.steps.length > 0 && (
                    <ol className="list-decimal pl-5 space-y-1 text-foreground">
                      {task.steps.map((s, si) => <li key={si}>{s}</li>)}
                    </ol>
                  )}
                  <p className="text-xs text-muted-foreground">
                    <strong className="text-foreground">Ориентир: </strong>
                    {task.expectedImpact}
                  </p>
                </div>
              ))}
            </div>
          </div>
        )}

        {aiConclusion.limitations.length > 0 && (
          <div className="space-y-1.5 border-t border-border pt-4">
            <h4 className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">
              Ограничения анализа и что проверить в кабинете
            </h4>
            <ul className="list-disc pl-5 space-y-1 text-xs text-muted-foreground">
              {aiConclusion.limitations.map((l, i) => <li key={i}>{l}</li>)}
            </ul>
          </div>
        )}
      </Card>
    </div>
  );
}