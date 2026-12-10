import { useEffect, useMemo, useState } from 'react';
import { Link, useParams, useSearchParams } from 'react-router-dom';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { AppHeader } from '@/components/AppHeader';
import { Card } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Badge } from '@/components/ui/badge';
import { Textarea } from '@/components/ui/textarea';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { ArrowLeft, FileSpreadsheet, Download, Loader2, Sparkles, Trash2, AlertTriangle } from 'lucide-react';
import { Bar, BarChart, CartesianGrid, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts';
import { toast } from 'sonner';
import { getStudy, getStudyAiState, startAi, updateStudy, downloadSource, type Study } from '@/lib/productVisibility/store';
import { exportStudyXlsx } from '@/lib/productVisibility/exportXlsx';
import { buildTabInsights, type TabInsight } from '@/lib/productVisibility/insights';
import { periodWarnings } from '@/lib/productVisibility/build';
import { CONFIDENCE_LABELS, FIELD_LABELS, KIND_LABELS, PRIORITY_LABELS, TASK_STATUS_LABELS, type FieldKey, type PlanTask, type Priority, type TaskStatus } from '@/lib/productVisibility/types';
import { QUERY_CLASS_LABELS } from '@/lib/productVisibility/metrics';

const pct = (v: number | null | undefined, d = 2) => (v === null || v === undefined ? '—' : `${(v * 100).toFixed(d)}%`);
const n0 = (v: number | null | undefined) => (v === null || v === undefined ? '—' : Math.round(v).toLocaleString('ru-RU'));
const f1 = (v: number | null | undefined) => (v === null || v === undefined ? '—' : v.toFixed(1));
const PRIO_VARIANT: Record<Priority, 'destructive' | 'default' | 'secondary' | 'outline'> = { critical: 'destructive', high: 'default', medium: 'secondary', low: 'outline' };

function Insight({ ins, extra }: { ins?: TabInsight; extra?: TabInsight }) {
  if (!ins) return null;
  const items = [...ins.findings, ...(extra?.findings ?? [])];
  return (
    <div className="rounded border border-border bg-muted/30 p-3 text-sm space-y-1 mb-3">
      <p className="text-xs text-muted-foreground"><span className="font-medium text-foreground">Как читать: </span>{ins.read}</p>
      {items.length > 0 && <ul className="list-disc pl-5 space-y-0.5">{items.map((x) => <li key={x}>{x}</li>)}</ul>}
    </div>
  );
}

function Kpi({ label, value, hint }: { label: string; value: string; hint?: string }) {
  return <Card className="p-3"><div className="text-xs text-muted-foreground">{label}</div><div className="text-xl font-semibold mt-1">{value}</div>{hint && <div className="text-[11px] text-muted-foreground mt-1">{hint}</div>}</Card>;
}

function Table({ head, rows }: { head: string[]; rows: (string | number | JSX.Element)[][] }) {
  return (
    <div className="overflow-x-auto rounded-md border border-border">
      <table className="w-full text-sm">
        <thead className="bg-muted/50"><tr>{head.map((h) => <th key={h} className="text-left font-medium px-3 py-2 whitespace-nowrap">{h}</th>)}</tr></thead>
        <tbody>{rows.map((r, i) => <tr key={i} className="border-t border-border">{r.map((c, j) => <td key={j} className="px-3 py-1.5 align-top">{c}</td>)}</tr>)}</tbody>
      </table>
    </div>
  );
}

const UrlCell = ({ url }: { url?: string | null }) => url ? <a href={url} target="_blank" rel="noreferrer" className="text-primary hover:underline break-all">{url.replace(/^https?:\/\/[^/]+/, '')}</a> : <span>—</span>;

export default function ProductVisibilityStudyPage() {
  const { id = '' } = useParams();
  const [params, setParams] = useSearchParams();
  const tab = params.get('tab') ?? 'overview';
  const qc = useQueryClient();
  const { data: study, isLoading, error } = useQuery({ queryKey: ['pv-study', id], queryFn: () => getStudy(id), enabled: /^[0-9a-f-]{36}$/.test(id) });
  const [aiPolling, setAiPolling] = useState(false);

  useEffect(() => { if (study?.ai_status === 'running') setAiPolling(true); }, [study?.ai_status]);
  useEffect(() => {
    if (!aiPolling) return;
    const t = setInterval(async () => {
      if (document.hidden) return;
      const s = await getStudyAiState(id);
      if (s && s.ai_status !== 'running') {
        setAiPolling(false);
        qc.invalidateQueries({ queryKey: ['pv-study', id] });
        qc.invalidateQueries({ queryKey: ['pv-studies'] });
        if (s.ai_status === 'error') toast.error(`ИИ недоступен: ${s.ai_error}. Расчётная аналитика доступна полностью.`);
        else toast.success('Экспертные выводы готовы');
      }
    }, 4000);
    return () => clearInterval(t);
  }, [aiPolling, id, qc]);

  const save = useMutation({
    mutationFn: (patch: Parameters<typeof updateStudy>[1]) => updateStudy(id, patch),
    onSuccess: () => qc.invalidateQueries({ queryKey: ['pv-study', id] }),
    onError: (e: any) => toast.error(e.message),
  });

  if (isLoading) return <div className="min-h-screen bg-background"><AppHeader /><div className="p-10 text-center"><Loader2 className="w-6 h-6 animate-spin inline" /></div></div>;
  if (error || !study) return <div className="min-h-screen bg-background"><AppHeader /><div className="p-10 text-center space-y-3"><p>Исследование не найдено.</p><Link to="/product-visibility" className="text-primary">К списку</Link></div></div>;

  const m = study.metrics;
  const warnings = periodWarnings(study.sources);
  const ins = buildTabInsights(study);
  const setTab = (t: string) => setParams((p) => { p.set('tab', t); return p; }, { replace: true });

  async function runAi() {
    try { await startAi(study!.id); setAiPolling(true); toast.message('ИИ готовит экспертные выводы…'); }
    catch (e: any) { toast.error(e.message); }
  }

  return (
    <div className="min-h-screen bg-background">
      <AppHeader />
      <main className="max-w-6xl mx-auto px-4 py-6 space-y-4">
        <Link to="/product-visibility" className="text-sm text-muted-foreground hover:text-foreground inline-flex items-center gap-1"><ArrowLeft className="w-4 h-4" />Все исследования</Link>
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div>
            <h1 className="text-xl font-semibold">{study.title}</h1>
            <div className="text-xs text-muted-foreground mt-1">{study.domain} · {study.period_label}{study.regions ? ` · ${study.regions}` : ''} · создан {new Date(study.created_at).toLocaleDateString('ru-RU')}</div>
          </div>
          <div className="flex flex-wrap gap-2">
            <Button size="sm" variant="secondary" onClick={runAi} disabled={aiPolling}>
              {aiPolling ? <Loader2 className="w-4 h-4 mr-1 animate-spin" /> : <Sparkles className="w-4 h-4 mr-1 text-primary" />}
              {aiPolling ? 'ИИ анализирует…' : study.ai ? 'Обновить выводы ИИ' : 'Экспертные выводы ИИ'}
            </Button>
            <Button size="sm" onClick={() => exportStudyXlsx(study).catch((e) => toast.error(e.message))}><FileSpreadsheet className="w-4 h-4 mr-1" />Скачать отчёт Excel</Button>
          </div>
        </div>
        {warnings.map((w) => <div key={w} className="text-xs flex gap-2 rounded border border-border bg-muted/40 p-2"><AlertTriangle className="w-4 h-4 text-primary shrink-0" />{w}</div>)}

        <Tabs value={tab} onValueChange={setTab}>
          <TabsList className="flex-wrap h-auto">
            <TabsTrigger value="overview">Обзор</TabsTrigger>
            <TabsTrigger value="issues">Проблемы ({study.issues.length})</TabsTrigger>
            <TabsTrigger value="plan">План работ ({study.tasks.length})</TabsTrigger>
            <TabsTrigger value="ai">Экспертные выводы</TabsTrigger>
            {m?.search && <TabsTrigger value="queries">Запросы</TabsTrigger>}
            {m?.search && <TabsTrigger value="pages">Страницы</TabsTrigger>}
            {m?.price && <TabsTrigger value="prices">Цены</TabsTrigger>}
            {m?.market && <TabsTrigger value="market">Рынок</TabsTrigger>}
            <TabsTrigger value="quality">Данные</TabsTrigger>
          </TabsList>

          <TabsContent value="overview" className="space-y-4"><Insight ins={ins.summary} /><Overview study={study} /></TabsContent>
          <TabsContent value="issues" className="space-y-3"><Insight ins={ins.issues} /><Issues study={study} /></TabsContent>
          <TabsContent value="plan"><Insight ins={ins.plan} /><Plan tasks={study.tasks} onSave={(tasks) => save.mutate({ tasks })} /></TabsContent>
          <TabsContent value="ai"><AiTab study={study} running={aiPolling} onSave={(rs) => save.mutate({ report_settings: { ...study.report_settings, ...rs } })} /></TabsContent>
          {m?.search && <TabsContent value="queries"><Insight ins={ins.queries} extra={ins.classes} /><Queries study={study} /></TabsContent>}
          {m?.search && <TabsContent value="pages" className="space-y-4"><Insight ins={ins.pages} />
            <p className="text-xs text-muted-foreground">Показы и клики страницы учитываются только по запросам, где показана одна страница. «Группа URL» — раздел адреса, а не категория Яндекса.</p>
            <Table head={['Группа URL', 'Страниц', 'Показы', 'Клики', 'CTR']} rows={m.search.groups.slice(0, 30).map((g) => [g.key, g.pages, n0(g.impressions), n0(g.clicks), pct(g.ctr)])} />
            <Table head={['URL', 'Запросов', 'Показы', 'Клики', 'CTR', 'Позиция']} rows={m.search.pages.slice(0, 200).map((p) => [<UrlCell url={p.url} />, p.queries ?? 0, n0(p.impressions), n0(p.clicks), pct(p.ctr), f1(p.position)])} />
          </TabsContent>}
          {m?.price && <TabsContent value="prices" className="space-y-4"><Insight ins={ins.prices} />
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
              <Kpi label="Товаров" value={n0(m.price.totals.offers)} /><Kpi label="В рынке" value={n0(m.price.totals.inMarket)} />
              <Kpi label="Выше рынка" value={n0(m.price.totals.above)} hint={`${pct(m.price.totals.aboveShare, 1)}, медианное превышение ${pct(m.price.totals.medianOverPct, 1)}`} /><Kpi label="Ниже рынка" value={n0(m.price.totals.below)} />
            </div>
            <Table head={['Группа URL', 'Товаров', 'Выше рынка', 'Доля выше']} rows={m.price.groups.slice(0, 20).map((g) => [g.key, g.total, g.above, pct(g.aboveShare, 0)])} />
            <h3 className="font-medium text-sm">Наибольшее превышение ОК-цены</h3>
            <Table head={['Товар', 'URL', 'Цена', 'ОК-цена', 'Превышение']} rows={m.price.above.slice(0, 100).map((a) => [a.name, <UrlCell url={a.url} />, n0(a.price), `${n0(a.from)}–${n0(a.to)}`, pct(a.overPct, 1)])} />
          </TabsContent>}
          {m?.market && <TabsContent value="market" className="space-y-3"><Insight ins={ins.market} />
            <p className="text-xs text-muted-foreground">Сравнение магазина с медианой рынка по категориям Яндекса. Индекс показов = показы магазина / медиана рынка.</p>
            <Table head={['Категория', 'Показы', 'Медиана', 'Индекс', 'CTR', 'Медиана CTR', 'Позиция', 'Медиана поз.']} rows={m.market.categories.map((c) => [c.name, n0(c.impressions), n0(c.mImpressions), c.impressionsIndex?.toFixed(2) ?? '—', pct(c.ctr), pct(c.mCtr), f1(c.position), f1(c.mPosition)])} />
          </TabsContent>}
          <TabsContent value="quality" className="space-y-3"><Insight ins={ins.quality} />
            {study.sources.map((s) => (
              <Card key={s.kind} className="p-4 space-y-2 text-sm">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div><span className="font-medium">{KIND_LABELS[s.kind]}</span> <span className="text-xs text-muted-foreground break-all">· {s.fileName} · лист «{s.sheet}»{s.periodHint ? ` · период ${s.periodHint}` : ''}</span></div>
                  {s.storagePath ? <Button size="sm" variant="outline" onClick={() => downloadSource(s.storagePath!, s.fileName).catch((e) => toast.error(e.message))}><Download className="w-4 h-4 mr-1" />Исходный файл</Button> : <span className="text-xs text-muted-foreground">исходник не сохранён</span>}
                </div>
                <div className="text-xs grid grid-cols-2 sm:grid-cols-5 gap-2">
                  <span>Строк: {s.quality.totalRows}</span><span>Пустых: {s.quality.emptyRows}</span><span>Дублей: {s.quality.duplicateRows}</span>
                  <span>Некорр. URL: {s.quality.invalidUrls}</span><span>Некорр. чисел: {Object.values(s.quality.invalidNumbers).reduce((a, b) => a + (b || 0), 0)}</span>
                </div>
                <div className="flex flex-wrap gap-1">{(Object.keys(s.mapping) as FieldKey[]).map((f) => <Badge key={f} variant="secondary" className="text-[10px]">{FIELD_LABELS[f]} ← {s.columns[s.mapping[f]!]}</Badge>)}</div>
                {s.quality.notes.map((n) => <div key={n} className="text-xs text-muted-foreground">• {n}</div>)}
              </Card>
            ))}
          </TabsContent>
        </Tabs>
      </main>
    </div>
  );
}

function Overview({ study }: { study: Study }) {
  const m = study.metrics;
  const s = m?.search;
  return (
    <>
      {s && <>
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
          <Kpi label="Показы" value={n0(s.totals.impressions)} /><Kpi label="Клики" value={n0(s.totals.clicks)} />
          <Kpi label="CTR" value={pct(s.totals.ctr)} hint="Σ кликов / Σ показов" />
          <Kpi label="Позиция (оценка)" value={f1(s.totals.positionWeighted)} hint={`взвеш. по показам; медиана ${f1(s.totals.positionMedian)}`} />
          <Kpi label="Запросов" value={n0(s.totals.queries)} hint={`с кликами: ${n0(s.totals.queriesWithClicks)}`} />
          <Kpi label="Товарных страниц" value={n0(s.totals.uniquePages)} hint={`с кликами: ${n0(s.totals.pagesWithClicks)}`} />
          <Kpi label="Показы без кликов" value={pct(s.totals.impressions ? s.totals.zeroClickImpressions / s.totals.impressions : null, 1)} />
          <Kpi label="ТОП-10 страниц" value={pct(s.totals.top10PagesShare, 1)} hint="доля показов" />
        </div>
        <div className="grid md:grid-cols-2 gap-4">
          <Card className="p-4"><div className="text-sm font-medium mb-2">Показы по позициям</div>
            <ResponsiveContainer width="100%" height={220}><BarChart data={s.positionBuckets}><CartesianGrid strokeDasharray="3 3" stroke="hsl(var(--border))" /><XAxis dataKey="label" stroke="hsl(var(--muted-foreground))" fontSize={12} /><YAxis stroke="hsl(var(--muted-foreground))" fontSize={12} /><Tooltip cursor={false} contentStyle={{ background: 'hsl(var(--popover))', border: '1px solid hsl(var(--border))' }} /><Bar dataKey="impressions" name="Показы" fill="hsl(var(--primary))" maxBarSize={48} /></BarChart></ResponsiveContainer>
          </Card>
          <Card className="p-4"><div className="text-sm font-medium mb-2">Типы запросов</div>
            <Table head={['Тип', 'Запросов', 'Показы', 'Клики', 'CTR']} rows={s.classes.map((c) => [c.label, c.queries, n0(c.impressions), n0(c.clicks), pct(c.ctr)])} />
          </Card>
        </div>
      </>}
      {!s && <Card className="p-4 text-sm text-muted-foreground">Выгрузка «Видимость в Поиске» не загружена — показатели показов, кликов и запросов недоступны.</Card>}
      {m?.price && <Card className="p-4 text-sm">Цены: {n0(m.price.totals.inMarket)} в рынке, {n0(m.price.totals.above)} выше, {n0(m.price.totals.below)} ниже рынка из {n0(m.price.totals.offers)} товаров.</Card>}
      {m?.cross && <Card className="p-4 text-sm">Совпало товаров между видимостью и ценами по URL: {n0(m.cross.matchedAny)}; из них дороже рынка и с показами: {n0(m.cross.matchedOverpriced.length)}.</Card>}
    </>
  );
}

function Issues({ study }: { study: Study }) {
  if (!study.issues.length) return <Card className="p-6 text-sm text-muted-foreground">Существенных проблем по доступным данным не обнаружено.</Card>;
  return <>{study.issues.map((i) => (
    <Card key={i.id} className="p-4 space-y-2">
      <div className="flex flex-wrap items-center gap-2"><Badge variant={PRIO_VARIANT[i.priority]}>{PRIORITY_LABELS[i.priority]}</Badge><Badge variant="outline">{CONFIDENCE_LABELS[i.confidence]}</Badge><span className="text-xs text-muted-foreground">{i.workArea}</span></div>
      <div className="font-medium">{i.title}</div>
      <p className="text-sm">{i.description}</p>
      <div className="flex flex-wrap gap-2">{i.evidence.map((e) => <span key={e.label} className="text-xs rounded bg-muted px-2 py-1">{e.label}: <b>{e.value}</b></span>)}</div>
      <p className="text-xs text-muted-foreground"><b>Возможная причина:</b> {i.cause}</p>
      {i.examples.length > 0 && <details className="text-xs"><summary className="cursor-pointer text-primary">Примеры ({i.examples.length}) · затронуто {i.affected.toLocaleString('ru-RU')} {i.affectedUnit}</summary>
        <ul className="mt-1 space-y-0.5">{i.examples.map((e, k) => <li key={k}>{e.label}{e.value ? ` — ${e.value}` : ''} {e.url && <UrlCell url={e.url} />}</li>)}</ul></details>}
      <div className="text-sm"><b>Что сделать:</b><ul className="list-disc pl-5">{i.actions.map((a) => <li key={a}>{a}</li>)}</ul></div>
      <p className="text-xs"><b>Критерий проверки:</b> {i.checkCriterion}</p>
    </Card>
  ))}</>;
}

function Plan({ tasks, onSave }: { tasks: PlanTask[]; onSave: (t: PlanTask[]) => void }) {
  const [list, setList] = useState(tasks);
  useEffect(() => setList(tasks), [tasks]);
  const set = (i: number, p: Partial<PlanTask>) => setList((l) => l.map((t, j) => (j === i ? { ...t, ...p } : t)));
  const dirty = JSON.stringify(list) !== JSON.stringify(tasks);
  if (!list.length) return <Card className="p-6 text-sm text-muted-foreground">Задач нет: план строится только из обнаруженных проблем.</Card>;
  return (
    <div className="space-y-3">
      {dirty && <div className="flex justify-end gap-2"><Button size="sm" variant="outline" onClick={() => setList(tasks)}>Отменить</Button><Button size="sm" onClick={() => onSave(list)}>Сохранить план</Button></div>}
      {list.map((t, i) => (
        <Card key={t.id} className="p-4 space-y-2">
          <div className="flex flex-wrap gap-2 items-center">
            <span className="text-xs text-muted-foreground">#{i + 1}</span>
            <Select value={t.priority} onValueChange={(v) => set(i, { priority: v as Priority })}><SelectTrigger className="h-8 w-36"><SelectValue /></SelectTrigger><SelectContent>{(Object.keys(PRIORITY_LABELS) as Priority[]).map((p) => <SelectItem key={p} value={p}>{PRIORITY_LABELS[p]}</SelectItem>)}</SelectContent></Select>
            <Select value={t.status} onValueChange={(v) => set(i, { status: v as TaskStatus })}><SelectTrigger className="h-8 w-56"><SelectValue /></SelectTrigger><SelectContent>{(Object.keys(TASK_STATUS_LABELS) as TaskStatus[]).map((p) => <SelectItem key={p} value={p}>{TASK_STATUS_LABELS[p]}</SelectItem>)}</SelectContent></Select>
            <Input className="h-8 w-32" value={t.deadline} onChange={(e) => set(i, { deadline: e.target.value })} aria-label="Срок" />
            <Button size="icon" variant="ghost" className="ml-auto" aria-label="Удалить задачу" onClick={() => setList((l) => l.filter((_, j) => j !== i))}><Trash2 className="w-4 h-4" /></Button>
          </div>
          <Input value={t.title} onChange={(e) => set(i, { title: e.target.value })} aria-label="Название задачи" className="font-medium" />
          <p className="text-sm">{t.problem}</p>
          <p className="text-xs text-muted-foreground"><b>Обоснование:</b> {t.rationale}</p>
          <p className="text-xs text-muted-foreground"><b>Затрагивает:</b> {t.scope}</p>
          <Textarea rows={3} value={t.actions.join('\n')} onChange={(e) => set(i, { actions: e.target.value.split('\n') })} aria-label="Действия" />
          <p className="text-xs"><b>Ожидаемый результат:</b> {t.expected}</p>
          <p className="text-xs"><b>Критерий:</b> {t.criterion}</p>
        </Card>
      ))}
    </div>
  );
}

function Queries({ study }: { study: Study }) {
  const s = study.metrics!.search!;
  const [f, setF] = useState({ q: '', cls: 'all', minImp: '', onlyZero: false });
  const rows = useMemo(() => s.queries.filter((q) =>
    (!f.q || q.query.toLowerCase().includes(f.q.toLowerCase())) && (f.cls === 'all' || q.cls === f.cls) &&
    (!f.minImp || (q.impressions ?? 0) >= Number(f.minImp)) && (!f.onlyZero || ((q.impressions ?? 0) > 0 && !q.clicks))), [s.queries, f]);
  return (
    <div className="space-y-3">
      <div className="flex flex-wrap gap-2 items-center">
        <Input className="w-56 h-8" placeholder="Поиск запроса" value={f.q} onChange={(e) => setF({ ...f, q: e.target.value })} />
        <Select value={f.cls} onValueChange={(v) => setF({ ...f, cls: v })}><SelectTrigger className="h-8 w-56"><SelectValue /></SelectTrigger><SelectContent><SelectItem value="all">Все типы</SelectItem>{Object.entries(QUERY_CLASS_LABELS).map(([k, v]) => <SelectItem key={k} value={k}>{v}</SelectItem>)}</SelectContent></Select>
        <Input className="w-32 h-8" type="number" placeholder="Показов от" value={f.minImp} onChange={(e) => setF({ ...f, minImp: e.target.value })} />
        <label className="text-xs flex items-center gap-1"><input type="checkbox" checked={f.onlyZero} onChange={(e) => setF({ ...f, onlyZero: e.target.checked })} />только без кликов</label>
        <span className="text-xs text-muted-foreground">{rows.length} из {s.queries.length}</span>
      </div>
      <Table head={['Запрос', 'Спрос', 'Показы', 'Клики', 'CTR', 'Позиция', 'Страница']} rows={rows.slice(0, 300).map((q) => [q.query, n0(q.demand), n0(q.impressions), n0(q.clicks), pct(q.ctr, 1), f1(q.position), q.urls.length > 1 ? `${q.urls.length} стр.` : <UrlCell url={q.urls[0]} />])} />
    </div>
  );
}

function AiTab({ study, running, onSave }: { study: Study; running: boolean; onSave: (rs: Study['report_settings']) => void }) {
  const ai = study.ai;
  const [summary, setSummary] = useState(study.report_settings.editedSummary ?? ai?.executive_summary ?? '');
  const [client, setClient] = useState(study.report_settings.editedClientSummary ?? ai?.client_summary ?? '');
  useEffect(() => { setSummary(study.report_settings.editedSummary ?? ai?.executive_summary ?? ''); setClient(study.report_settings.editedClientSummary ?? ai?.client_summary ?? ''); }, [ai, study.report_settings]);
  const issueTitle = (id: string) => study.issues.find((i) => i.id === id)?.title ?? id;
  if (running) return <Card className="p-6 text-sm"><Loader2 className="w-4 h-4 animate-spin inline mr-2" />ИИ интерпретирует рассчитанные показатели…</Card>;
  if (!ai) return <Card className="p-6 text-sm text-muted-foreground space-y-1">
    {study.ai_status === 'error' && <p className="text-destructive">Последняя попытка не удалась: {study.ai_error}. Расчётная аналитика доступна полностью.</p>}
    <p>Нажмите «Экспертные выводы ИИ». ИИ получает только рассчитанные показатели и карточки проблем — он не считает цифры сам.</p></Card>;
  return (
    <div className="space-y-4">
      <Card className="p-4 space-y-2"><div className="font-medium text-sm">Экспертное резюме (можно редактировать)</div><Textarea rows={6} value={summary} onChange={(e) => setSummary(e.target.value)} /></Card>
      <Card className="p-4 space-y-2"><div className="font-medium text-sm">Резюме для клиента (можно редактировать)</div><Textarea rows={4} value={client} onChange={(e) => setClient(e.target.value)} /></Card>
      <div className="flex justify-end"><Button size="sm" onClick={() => onSave({ editedSummary: summary, editedClientSummary: client })}>Сохранить правки</Button></div>
      <Card className="p-4 space-y-2"><div className="font-medium text-sm">Ключевые выводы</div>{ai.key_findings.map((k, i) => <div key={i} className="text-sm">• {k.text} <span className="text-[11px] text-muted-foreground">({k.issue_ids.map(issueTitle).join('; ')})</span></div>)}</Card>
      <Card className="p-4 space-y-2"><div className="font-medium text-sm">Точки роста</div>{ai.growth_points.map((k, i) => <div key={i} className="text-sm">• {k.text}</div>)}</Card>
      <Card className="p-4 space-y-2"><div className="font-medium text-sm">Рекомендации по проблемам</div>{ai.recommendations.map((r, i) => <div key={i} className="text-sm"><b>{issueTitle(r.issue_id)}:</b> {r.text}</div>)}</Card>
      {ai.limitations.length > 0 && <Card className="p-4 space-y-1"><div className="font-medium text-sm">Ограничения</div>{ai.limitations.map((l, i) => <div key={i} className="text-xs text-muted-foreground">• {l}</div>)}</Card>}
      <p className="text-[11px] text-muted-foreground">Сформировано {new Date(ai.generated_at).toLocaleString('ru-RU')}. Ссылки на неизвестные проблемы и URL удалены автоматически.</p>
    </div>
  );
}
