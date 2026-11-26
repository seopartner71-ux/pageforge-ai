import { useEffect, useRef, useState } from 'react';
import { AppHeader } from '@/components/AppHeader';
import { PageSpeedBlock, fetchPageSpeed } from '@/components/PageSpeedBlock';
import { Input } from '@/components/ui/input';
import { Button } from '@/components/ui/button';
import { Checkbox } from '@/components/ui/checkbox';
import { Progress } from '@/components/ui/progress';
import { Zap, FileDown, Loader2, Plus, Trash2, Square, Sparkles, ChevronDown } from 'lucide-react';
import { toast } from 'sonner';
import { downloadSiteSpeedDocx } from '@/lib/pagespeed/exportPageSpeedReport';
import { analyzeSiteSpeed, runPageChecks, validatePageUrls, type PageCheck, type ExpertReport } from '@/lib/pagespeed/batch';
import { requestSpeedExpert } from '@/lib/pagespeed/expertClient';
import { useLang } from '@/contexts/LangContext';

export default function PageSpeedPage() {
  const { lang } = useLang();
  const tx = (ru: string, en: string) => lang === 'ru' ? ru : en;
  const [inputs, setInputs] = useState(['', '', '']);
  const [pages, setPages] = useState<PageCheck[]>([]);
  const [busy, setBusy] = useState(false);
  const [aiBusy, setAiBusy] = useState(false);
  const [withAi, setWithAi] = useState(true);
  const [expert, setExpert] = useState<ExpertReport | null>(null);
  const [error, setError] = useState('');
  const [exporting, setExporting] = useState(false);
  const [expanded, setExpanded] = useState<string | null>(null);
  const controller = useRef<AbortController | null>(null);
  useEffect(() => () => controller.current?.abort(), []);
  const site = analyzeSiteSpeed(pages);
  const finished = pages.filter(p => ['complete', 'partial', 'error'].includes(p.status)).length;
  const locked = busy || aiBusy;

  const generateExpert = async (data: PageCheck[], signal: AbortSignal) => {
    setAiBusy(true);
    try { setExpert(await requestSpeedExpert(data, signal)); }
    catch (e) { if (!signal.aborted) setError(e instanceof Error ? e.message : 'Ошибка ИИ-разбора'); }
    finally { setAiBusy(false); }
  };
  const handleSubmit = async (event: React.FormEvent) => {
    event.preventDefault();
    if (locked) return;
    let urls: string[];
    try { urls = validatePageUrls(inputs); }
    catch (e) { toast.error(e instanceof Error ? e.message : 'Проверьте адреса'); return; }
    const abort = new AbortController();
    controller.current = abort;
    setPages(urls.map(url => ({ url, results: {}, errors: {}, status: 'queued' })));
    setExpert(null); setError(''); setExpanded(null); setBusy(true);
    try {
      const completed = await runPageChecks(urls, (url, strategy) => fetchPageSpeed(url, strategy, abort.signal),
        page => setPages(prev => prev.map(p => p.url === page.url ? page : p)), abort.signal);
      if (!abort.signal.aborted && withAi && completed.some(p => p.results.mobile || p.results.desktop)) await generateExpert(completed, abort.signal);
    } catch (e) { if (!abort.signal.aborted) setError(e instanceof Error ? e.message : 'Ошибка проверки'); }
    finally {
      if (abort.signal.aborted) setPages(prev => prev.map(p => p.status === 'running' || p.status === 'queued' ? { ...p, status: 'error', errors: { mobile: 'Проверка остановлена пользователем' } } : p));
      setBusy(false);
    }
  };
  const handleExport = async () => {
    setExporting(true);
    try { await downloadSiteSpeedDocx(pages, expert); toast.success(tx('Общий отчёт и ТЗ сохранены в Word', 'Combined report and developer brief saved to Word')); }
    catch (e) { toast.error(e instanceof Error ? e.message : 'Ошибка экспорта'); }
    finally { setExporting(false); }
  };
  const statusLabel = (p: PageCheck) => ({
    queued: tx('В очереди', 'Queued'), running: tx('Mobile + Desktop…', 'Mobile + Desktop…'),
    complete: tx('Обе версии готовы', 'Both versions ready'), partial: tx('Неполный замер — часть данных отсутствует', 'Partial measurement — some data is missing'), error: tx('Нет замеров', 'No measurements'),
  }[p.status]);

  return <div className="min-h-screen bg-background">
    <AppHeader />
    <main className="container py-6 space-y-6">
      <div className="flex items-start justify-between gap-4 flex-wrap">
        <div><h1 className="text-2xl font-semibold flex items-center gap-2"><Zap className="w-6 h-6 text-primary" />PageSpeed Insights</h1>
          <p className="text-sm text-muted-foreground mt-1">{tx('Аудит страниц сайта · Mobile + Desktop', 'Site page audit · Mobile + Desktop')}</p></div>
        {site.measuredCount > 0 && <Button onClick={handleExport} disabled={exporting || locked} variant="outline" className="gap-2 whitespace-normal h-auto py-2">
          {exporting ? <Loader2 className="w-4 h-4 animate-spin shrink-0" /> : <FileDown className="w-4 h-4 shrink-0" />}{tx('Общий отчёт и ТЗ (Word)', 'Combined report & brief (Word)')}</Button>}
      </div>
      <form onSubmit={handleSubmit} className="space-y-4 border-y border-border py-5">
        <h2 className="font-semibold">{tx('Страницы одного сайта', 'Pages from one site')} <span className="text-muted-foreground font-normal">{inputs.filter(v => v.trim()).length} / 5</span></h2>
        <div className="space-y-3 max-w-4xl">{inputs.map((input, i) => <div key={i} className="flex items-center gap-2">
          <span className="text-muted-foreground text-sm w-5 shrink-0">{i + 1}</span>
          <Input aria-label={tx(`Адрес страницы ${i + 1}`, `Page URL ${i + 1}`)} value={input} disabled={locked} onChange={e => setInputs(prev => prev.map((v, j) => j === i ? e.target.value : v))} placeholder={i === 0 ? 'https://example.ru/' : i === 1 ? 'https://example.ru/catalog/' : 'https://example.ru/page/'} className="min-w-0" />
          <Button type="button" variant="ghost" size="icon" title={tx('Удалить страницу', 'Remove page')} aria-label={tx(`Удалить страницу ${i + 1}`, `Remove page ${i + 1}`)} disabled={locked || inputs.length === 1} onClick={() => setInputs(prev => prev.filter((_, j) => j !== i))}><Trash2 className="w-4 h-4" /></Button>
        </div>)}</div>
        <div className="flex flex-wrap items-center gap-4">
          {inputs.length < 5 && <Button type="button" variant="outline" size="sm" disabled={locked} onClick={() => setInputs(prev => [...prev, ''])}><Plus className="w-4 h-4 mr-2" />{tx('Добавить страницу', 'Add page')}</Button>}
          <label className="flex items-center gap-2 text-sm"><Checkbox checked={withAi} disabled={locked} onCheckedChange={v => setWithAi(v === true)} />{tx('Экспертный ИИ-разбор и ТЗ', 'Expert AI analysis & developer brief')}</label>
        </div>
        <div className="flex flex-wrap items-center gap-3">
          <Button type="submit" disabled={locked || !inputs.some(v => v.trim())}>{locked ? <Loader2 className="w-4 h-4 mr-2 animate-spin" /> : <Zap className="w-4 h-4 mr-2" />}{tx('Проверить страницы', 'Check pages')}</Button>
          {locked && <Button type="button" variant="outline" onClick={() => controller.current?.abort()}><Square className="w-4 h-4 mr-2" />{tx('Остановить', 'Stop')}</Button>}
          {locked && <span role="status" className="text-sm text-muted-foreground">{aiBusy ? tx('ИИ составляет разбор и ТЗ…', 'AI is preparing analysis and brief…') : tx(`Проверено ${finished} из ${pages.length}`, `Checked ${finished} of ${pages.length}`)}</span>}
        </div>
        {busy && <Progress value={pages.length ? finished / pages.length * 100 : 0} className="max-w-4xl" />}
      </form>
      {pages.length > 0 && <section className="space-y-4">
        <h2 className="text-lg font-semibold">{tx('Сводка замеров', 'Measurements summary')}</h2>
        <div className="overflow-x-auto"><table className="w-full text-sm"><thead><tr className="border-b border-border text-muted-foreground text-left"><th className="p-3">URL</th><th className="p-3">Mobile</th><th className="p-3">Desktop</th><th className="p-3">{tx('Статус', 'Status')}</th></tr></thead><tbody>
          {pages.map(p => <tr key={p.url} className="border-b border-border"><td className="p-3 min-w-48 max-w-lg break-all">{p.url}</td><td className="p-3">{p.results.mobile?.score ?? '—'}</td><td className="p-3">{p.results.desktop?.score ?? '—'}</td><td className="p-3 min-w-44">{statusLabel(p)}{Object.entries(p.errors).map(([s, e]) => <p key={s} className="mt-1 text-xs text-destructive break-words">{s}: {e}</p>)}</td></tr>)}
        </tbody></table></div>
        {site.measuredCount > 0 && <p className="text-sm text-muted-foreground">{tx(`Страниц с данными: ${site.measuredCount}/${pages.length} · Уникальных задач: ${site.issues.length} · Повторяются: ${site.issues.filter(i => i.repeated).length}`, `Pages with data: ${site.measuredCount}/${pages.length} · Unique tasks: ${site.issues.length} · Repeated: ${site.issues.filter(i => i.repeated).length}`)}</p>}
      </section>}
      {error && <div role="alert" className="border border-destructive rounded-md p-4 text-sm text-destructive">{error}</div>}
      {site.measuredCount > 0 && <section className="space-y-4">
        <div className="flex items-center justify-between flex-wrap gap-3"><h2 className="text-lg font-semibold flex items-center gap-2"><Sparkles className="w-5 h-5 text-primary" />{tx('Экспертный разбор', 'Expert analysis')}</h2>
          {!expert && !locked && <Button variant="outline" onClick={async () => { const abort = new AbortController(); controller.current = abort; setError(''); await generateExpert(pages, abort.signal); }}>{tx('Составить ИИ-разбор', 'Generate AI analysis')}</Button>}</div>
        {expert ? <><p className="text-sm leading-relaxed whitespace-pre-line">{expert.summary}</p>{expert.limitations.length > 0 && <ul className="list-disc pl-5 space-y-1 text-sm text-muted-foreground">{expert.limitations.map((v, i) => <li key={i}>{v}</li>)}</ul>}</> : !aiBusy && <p className="text-sm text-muted-foreground">{tx('ИИ-заключение не получено. Ниже — задачи на основе доступных замеров Google.', 'No AI conclusion yet. Tasks below use available Google measurements.')}</p>}
      </section>}
      {site.issues.length > 0 && <section className="space-y-4"><h2 className="text-lg font-semibold">{tx('ТЗ программисту', 'Developer brief')}</h2>
        {site.issues.map(issue => { const ai = expert?.tasks.find(t => t.id === issue.id); return <details key={issue.id} className="border-b border-border pb-4"><summary className="cursor-pointer text-sm font-medium py-2 break-words">{issue.priority} · {issue.title} <span className="text-muted-foreground font-normal">· {issue.repeated ? tx(`повторяется на ${issue.pages.length} страницах`, `repeated on ${issue.pages.length} pages`) : tx('локальная проблема', 'local issue')}</span></summary>
          <div className="space-y-3 pt-2 text-sm"><p className="text-muted-foreground">{ai?.rationale ?? issue.why}</p><ul className="space-y-2">{issue.pages.map(p => <li key={p.url} className="break-all"><a href={p.url} target="_blank" rel="noreferrer" className="text-primary hover:underline">{p.url}</a> · {p.scope}{p.resources.map((r, i) => <p key={i} className="text-xs text-muted-foreground mt-1">{r.label}</p>)}</li>)}</ul>
          <ol className="list-decimal pl-5 space-y-1">{(ai?.steps ?? issue.steps).map((v, i) => <li key={i}>{v}</li>)}</ol><p><strong>{tx('Приёмка: ', 'Acceptance: ')}</strong>{ai?.acceptance ?? issue.acceptance}</p></div>
        </details>; })}</section>}
      {site.measuredCount > 0 && <section className="space-y-3"><h2 className="text-lg font-semibold">{tx('Подробные замеры страниц', 'Detailed page measurements')}</h2>{pages.filter(p => p.results.mobile || p.results.desktop).map(p => <div key={p.url}>
        <Button variant="ghost" className="w-full justify-start h-auto py-3 text-left whitespace-normal" onClick={() => setExpanded(expanded === p.url ? null : p.url)}><ChevronDown className="w-4 h-4 mr-2 shrink-0" /><span className="break-all">{p.url}</span></Button>
        {expanded === p.url && <PageSpeedBlock siteUrl={p.url} initialData={p} readOnly />}
      </div>)}</section>}
    </main>
  </div>;
}
