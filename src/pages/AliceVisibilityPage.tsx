import { useState, useRef } from 'react';
import { AppHeader } from '@/components/AppHeader';
import { PageDescription } from '@/components/PageDescription';
import { Card } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Badge } from '@/components/ui/badge';
import { Tabs, TabsList, TabsTrigger, TabsContent } from '@/components/ui/tabs';
import { Dialog, DialogContent, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { Upload, FileDown, FileSpreadsheet, Mic, Loader2, Sparkles, AlertTriangle } from 'lucide-react';
import { toast } from 'sonner';
import ReactMarkdown from 'react-markdown';
import { parseAliceFiles } from '@/lib/alice/parseAliceXlsx';
import {
  applyAiEnrichment,
  buildInitialAliceReport,
  recomputeAliceReport,
  type ActionStatus,
  type AiAliceEnrichmentPayload,
  type AliceQueryItem,
  type AliceRelevance,
  type AliceReportModel,
} from '@/lib/alice/aliceAnalysis';
import { exportAliceReportXlsx } from '@/lib/alice/exportAliceReportXlsx';
import { exportAliceReportDocx } from '@/lib/alice/exportAliceReportDocx';
import { AliceFormatGuide } from '@/components/alice/AliceFormatGuide';
import { AliceAboutTab, AliceQualityTab, AliceSummaryTab } from '@/components/alice/AliceOverviewTabs';
import { AliceQueriesTab } from '@/components/alice/AliceQueriesTab';
import { AliceClustersTab, AliceGlossaryTab, AlicePlanTab, AliceSourcesTab, AliceTopicsTab } from '@/components/alice/AliceStructureTabs';
import { supabase } from '@/integrations/supabase/client';

export default function AliceVisibilityPage() {
  const [brand, setBrand] = useState('');
  const [domain, setDomain] = useState('');
  const [niche, setNiche] = useState('');
  const [region, setRegion] = useState('');
  const [report, setReport] = useState<AliceReportModel | null>(null);
  const [activeTab, setActiveTab] = useState('summary');
  const [loading, setLoading] = useState(false);
  const [aiLoading, setAiLoading] = useState(false);
  const [exportingXlsx, setExportingXlsx] = useState(false);
  const [exportingDocx, setExportingDocx] = useState(false);
  const [viewRow, setViewRow] = useState<AliceQueryItem | null>(null);
  const fileRef = useRef<HTMLInputElement>(null);

  async function handleFile(files: File[]) {
    if (!files.length) return;
    if (!domain.trim() || !brand.trim()) { toast.error('Укажите название и домен бренда'); return; }
    setLoading(true);
    try {
      const parsed = await parseAliceFiles(files, brand.trim(), domain.trim());
      const initial = buildInitialAliceReport(parsed, { niche, region });
      setReport(initial);
      setActiveTab(initial.dataQuality.measurementReliable ? 'summary' : 'quality');
      toast.success(`Загружено: ${parsed.totals.queries} запросов из ${files.length} файл(ов)${parsed.mergedDuplicates ? `, объединено совпадений: ${parsed.mergedDuplicates}` : ''}`);
    } catch (e: any) {
      toast.error(e.message || 'Не удалось распарсить файл');
    } finally {
      setLoading(false);
      if (fileRef.current) fileRef.current.value = '';
    }
  }

  function handleChangeRelevance(index: number, relevance: AliceRelevance) {
    setReport((prev) => {
      if (!prev) return prev;
      const updatedQueries = prev.queries.map((q) => {
        if (q.index !== index) return q;
        return {
          ...q,
          relevance,
          cluster: relevance === 'Вне профиля' ? 'Вне профиля / шум' : q.cluster,
          topic: relevance === 'Вне профиля' ? 'Вне профиля / шум' : q.topic,
        };
      });
      return recomputeAliceReport({ ...prev, queries: updatedQueries });
    });
  }

  function handleChangeActionStatus(idx: number, status: ActionStatus) {
    setReport((prev) => {
      if (!prev) return prev;
      const actionPlan = prev.actionPlan.map((st, i) => (i === idx ? { ...st, status } : st));
      return { ...prev, actionPlan };
    });
  }

  async function handleAiEnrich() {
    if (!report) return;
    setAiLoading(true);
    try {
      const { data: sess } = await supabase.auth.getSession();
      const token = sess.session?.access_token;
      if (!token) { toast.error('Требуется вход'); return; }

      const url = `${import.meta.env.VITE_SUPABASE_URL}/functions/v1/alice-expert-analyze`;
      const res = await fetch(url, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
        body: JSON.stringify({
          brand: report.brand,
          domain: report.domain,
          niche: niche.trim() || report.niche,
          region: region.trim() || report.region,
          data_quality: {
            measurementReliable: report.dataQuality.measurementReliable,
            overallStatus: report.dataQuality.overallStatus,
            totals: report.parsed.totals,
            checks: report.dataQuality.checks.map((c) => ({ check: c.check, observed: c.observed, status: c.status })),
          },
          top_domains: report.parsed.topDomains.slice(0, 15),
          source_types: report.parsed.sourceTypes,
          queries: report.queries.map((q) => ({
            index: q.index,
            query: q.query,
            frequency: q.frequency,
            brandStatus: q.brandStatus,
            domainCitations: q.domainCitations,
          })),
        }),
      });
      const payload = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(payload.error || `HTTP ${res.status}`);

      const enriched = applyAiEnrichment(
        { ...report, niche: niche.trim() || report.niche, region: region.trim() || report.region },
        payload as AiAliceEnrichmentPayload,
      );
      setReport(enriched);
      if (!niche.trim() && enriched.niche) setNiche(enriched.niche);
      toast.success(`Экспертный разбор готов: ${enriched.summary.activeClusters} кластеров, ${enriched.summary.targetPages} страниц-целей`);
    } catch (e: any) {
      toast.error(e.message || 'Не удалось выполнить ИИ-разбор');
    } finally {
      setAiLoading(false);
    }
  }

  async function handleExportXlsx() {
    if (!report) return;
    setExportingXlsx(true);
    try {
      await exportAliceReportXlsx(report);
      toast.success('Клиентский отчёт Excel сформирован');
    } catch (e: any) {
      toast.error(e.message || 'Ошибка экспорта Excel');
    } finally {
      setExportingXlsx(false);
    }
  }

  async function handleExportDocx() {
    if (!report) return;
    setExportingDocx(true);
    try {
      await exportAliceReportDocx(report);
      toast.success('Отчёт Word сформирован');
    } catch (e: any) {
      toast.error(e.message || 'Ошибка экспорта Word');
    } finally {
      setExportingDocx(false);
    }
  }

  return (
    <div className="min-h-screen bg-background">
      <AppHeader />
      <main className="container py-6 space-y-5">
        <div>
          <h1 className="text-2xl font-semibold flex items-center gap-2">
            <Mic className="w-6 h-6 text-primary" />
            Видимость в ответах Алисы
          </h1>
          <p className="text-sm text-muted-foreground mt-1">
            Экспертный разбор выгрузки по ответам Яндекс Алисы с проверкой качества данных, кластеризацией и клиентским отчётом Excel/Word.
          </p>
        </div>

        <PageDescription
          items={[
            { label: 'Что это', text: 'Экспертный разбор выгрузки по ответам Алисы: проверка достоверности замера, кластеры, страницы-цели P1–P3 и дорожная карта.' },
            { label: 'Что загружать', text: 'XLSX с колонками: Запрос, Частотность, "!Частотность", "[!Частотность]", Ответ ИИ, Источники.' },
            { label: 'Что получаете', text: '8-вкладочный отчёт Excel с формулами и фильтрами (бренд «Системное SEO») + обновлённый отчёт Word.' },
          ]}
        />

        <Card className="p-4 space-y-3">
          <AliceFormatGuide />
          <div className="grid sm:grid-cols-2 lg:grid-cols-5 gap-3">
            <div>
              <Label className="text-xs">Название бренда</Label>
              <Input value={brand} onChange={(e) => setBrand(e.target.value)} placeholder="Доктор ОСТ" />
            </div>
            <div>
              <Label className="text-xs">Домен бренда</Label>
              <Input value={domain} onChange={(e) => setDomain(e.target.value)} placeholder="dr-ost.ru" />
            </div>
            <div>
              <Label className="text-xs">Ниша / профиль компании</Label>
              <Input value={niche} onChange={(e) => setNiche(e.target.value)} placeholder="медцентр, суставы и позвоночник" />
            </div>
            <div>
              <Label className="text-xs">Регион замера</Label>
              <Input value={region} onChange={(e) => setRegion(e.target.value)} placeholder="Челябинск" />
            </div>
            <div className="flex items-end">
              <input
                type="file" accept=".xlsx,.xls,.csv" multiple hidden ref={fileRef}
                onChange={(e) => handleFile(Array.from(e.target.files || []))}
              />
              <Button className="w-full" onClick={() => fileRef.current?.click()} disabled={loading}>
                {loading ? <Loader2 className="w-4 h-4 mr-1 animate-spin" /> : <Upload className="w-4 h-4 mr-1" />}
                Загрузить файлы
              </Button>
              <p className="sr-only">Выгрузка Алисы (XLSX) и/или Кейсо (CSV), можно сразу несколько</p>
            </div>
          </div>
          {report && (
            <div className="flex flex-wrap items-center justify-between gap-2 pt-1 border-t border-border/60">
              <Button size="sm" variant="secondary" onClick={handleAiEnrich} disabled={aiLoading}>
                {aiLoading ? <Loader2 className="w-4 h-4 mr-1.5 animate-spin" /> : <Sparkles className="w-4 h-4 mr-1.5 text-primary" />}
                {aiLoading ? 'ИИ разбирает запросы и темы…' : report.aiEnriched ? 'Повторить ИИ-разбор' : 'Выполнить экспертный ИИ-разбор'}
              </Button>
              <div className="flex flex-wrap items-center gap-2">
                <Button size="sm" onClick={handleExportXlsx} disabled={exportingXlsx}>
                  {exportingXlsx ? <Loader2 className="w-4 h-4 mr-1.5 animate-spin" /> : <FileSpreadsheet className="w-4 h-4 mr-1.5" />}
                  Скачать отчёт Excel
                </Button>
                <Button size="sm" variant="outline" onClick={handleExportDocx} disabled={exportingDocx}>
                  {exportingDocx ? <Loader2 className="w-4 h-4 mr-1.5 animate-spin" /> : <FileDown className="w-4 h-4 mr-1.5" />}
                Скачать отчёт Word
                </Button>
              </div>
            </div>
          )}
        </Card>

        {!report ? (
          <Card className="p-12 text-center space-y-3">
            <Mic className="w-12 h-12 text-primary/40 mx-auto" />
            <h2 className="text-lg font-semibold">Загрузите выгрузку Алисы и/или файл Кейсо</h2>
            <p className="text-sm text-muted-foreground">Можно выбрать сразу несколько файлов (XLSX и CSV): запросы объединятся в одну таблицу.</p>
            <p className="text-sm text-muted-foreground">
              Excel-файл с выгрузкой запросов и ответов Алисы. Поддерживается формат отчёта Яндекса.
            </p>
          </Card>
        ) : (
          <>
            {!report.dataQuality.measurementReliable && (
              <div className="rounded-md border border-amber-500/40 bg-amber-500/10 px-4 py-3 text-sm flex items-start gap-2.5">
                <AlertTriangle className="w-4 h-4 text-amber-400 shrink-0 mt-0.5" />
                <div>
                  <span className="font-semibold text-amber-300">Данные выгрузки неполные: </span>
                  <span className="text-muted-foreground">{report.dataQuality.verdict}</span>
                </div>
              </div>
            )}

            <div className="grid grid-cols-2 md:grid-cols-6 gap-3">
              <Kpi label="Запросов" value={report.summary.totalQueries} accent="primary" />
              <Kpi
                label="Видимость"
                value={report.parsed.totals.visibilityPct === null ? 'Нет данных' : `${report.parsed.totals.visibilityPct}%`}
                accent={report.parsed.totals.visibilityPct === null ? 'warn' : report.parsed.totals.visibilityPct >= 50 ? 'good' : report.parsed.totals.visibilityPct >= 30 ? 'warn' : 'bad'}
              />
              <Kpi
                label="Доля цитат"
                value={report.parsed.totals.citationSharePct === null ? 'Нет данных' : `${report.parsed.totals.citationSharePct}%`}
                accent={report.parsed.totals.citationSharePct === null ? 'warn' : report.parsed.totals.citationSharePct >= 20 ? 'good' : 'warn'}
              />
              <Kpi label="Кластеров" value={report.summary.activeClusters} accent="muted" />
              <Kpi label="Страниц-целей" value={report.summary.targetPages} accent="primary" />
              <Kpi label="Приоритет P1" value={`${report.summary.p1Count} (${Math.round(report.summary.p1Share * 100)}%)`} accent="good" />
            </div>

            <Tabs value={activeTab} onValueChange={setActiveTab} className="space-y-4">
              <TabsList className="flex flex-wrap h-auto gap-1 justify-start">
                <TabsTrigger value="about">О проекте</TabsTrigger>
                <TabsTrigger value="summary">Резюме</TabsTrigger>
                <TabsTrigger value="quality">
                  Качество данных
                  {report.dataQuality.overallStatus !== 'ok' && (
                    <Badge variant={report.dataQuality.overallStatus === 'fail' ? 'destructive' : 'secondary'} className="ml-1.5 text-[10px] px-1.5 py-0">
                      !
                    </Badge>
                  )}
                </TabsTrigger>
                <TabsTrigger value="queries">Запросы ({report.queries.length})</TabsTrigger>
                <TabsTrigger value="clusters">Кластеры ({report.clusters.length})</TabsTrigger>
                <TabsTrigger value="topics">Темы и страницы ({report.summary.targetPages})</TabsTrigger>
                <TabsTrigger value="plan">План работ</TabsTrigger>
                <TabsTrigger value="glossary">Словарь</TabsTrigger>
                <TabsTrigger value="sources">Источники ({report.parsed.topDomains.length})</TabsTrigger>
              </TabsList>

              <TabsContent value="about">
                <AliceAboutTab report={report} onNavigateTab={setActiveTab} />
              </TabsContent>
              <TabsContent value="summary">
                <AliceSummaryTab report={report} />
              </TabsContent>
              <TabsContent value="quality">
                <AliceQualityTab report={report} />
              </TabsContent>
              <TabsContent value="queries">
                <AliceQueriesTab report={report} onChangeRelevance={handleChangeRelevance} onInspectRow={setViewRow} />
              </TabsContent>
              <TabsContent value="clusters">
                <AliceClustersTab report={report} />
              </TabsContent>
              <TabsContent value="topics">
                <AliceTopicsTab report={report} />
              </TabsContent>
              <TabsContent value="plan">
                <AlicePlanTab report={report} onChangeStatus={handleChangeActionStatus} />
              </TabsContent>
              <TabsContent value="glossary">
                <AliceGlossaryTab report={report} />
              </TabsContent>
              <TabsContent value="sources">
                <AliceSourcesTab report={report} />
              </TabsContent>
            </Tabs>
          </>
        )}

        <Dialog open={!!viewRow} onOpenChange={(o) => !o && setViewRow(null)}>
          <DialogContent className="max-w-3xl max-h-[85vh] overflow-y-auto">
            <DialogHeader>
              <DialogTitle className="pr-8">{viewRow?.query}</DialogTitle>
            </DialogHeader>
            {viewRow && (
              <div className="space-y-3 text-sm">
                <div className="flex flex-wrap gap-2">
                  <Badge variant="outline">Частотность: {viewRow.frequency.toLocaleString('ru-RU')}</Badge>
                  <Badge variant={viewRow.brandStatus === 'Да' ? 'default' : 'secondary'}>
                    {viewRow.brandStatus === 'Да' ? 'Бренд упомянут' : viewRow.brandStatus === 'Нет' ? 'Бренд не упомянут' : 'Нет ответа Алисы в выгрузке'}
                  </Badge>
                  <Badge variant="outline">{viewRow.cluster} · {viewRow.priority}</Badge>
                  {viewRow.raw.brandCited && <Badge className="bg-emerald-500/15 text-emerald-500 border-0">Цитирован домен</Badge>}
                </div>
                <div>
                  <h4 className="text-xs font-semibold uppercase tracking-wider text-muted-foreground mb-2">Ответ Алисы</h4>
                  <div className="prose prose-sm dark:prose-invert max-w-none bg-muted/40 rounded p-3">
                    <ReactMarkdown>{viewRow.raw.aiAnswer || 'Текст ответа Алисы отсутствует в загруженной выгрузке.'}</ReactMarkdown>
                  </div>
                </div>
                {viewRow.raw.citedDomains.length > 0 && (
                  <div>
                    <h4 className="text-xs font-semibold uppercase tracking-wider text-muted-foreground mb-2">
                      Цитируемые домены ({viewRow.raw.citedDomains.length})
                    </h4>
                    <div className="flex flex-wrap gap-1.5">
                      {viewRow.raw.citedDomains.map((d) => (
                        <Badge key={d} variant={d === report?.domain || d.endsWith('.' + report?.domain) ? 'default' : 'secondary'}>
                          {d}
                        </Badge>
                      ))}
                    </div>
                  </div>
                )}
              </div>
            )}
          </DialogContent>
        </Dialog>
      </main>
    </div>
  );
}

function Kpi({ label, value, accent }: { label: string; value: string | number; accent: 'primary' | 'good' | 'warn' | 'bad' | 'muted' }) {
  const color =
    accent === 'good' ? 'text-emerald-500' :
    accent === 'warn' ? 'text-amber-500' :
    accent === 'bad' ? 'text-red-500' :
    accent === 'primary' ? 'text-primary' : 'text-foreground';
  return (
    <Card className="p-4">
      <div className="text-[11px] uppercase tracking-wider text-muted-foreground font-medium">{label}</div>
      <div className={`text-2xl font-bold mt-1 tabular-nums ${color}`}>{value}</div>
    </Card>
  );
}