import { useCallback, useEffect, useRef, useState } from 'react';
import { Globe, Play, Square, RefreshCw, FileDown, Loader2, ExternalLink, Eye, AlertTriangle, Image as ImageIcon } from 'lucide-react';
import { supabase } from '@/integrations/supabase/client';
import { FunctionsHttpError } from '@supabase/supabase-js';
import { useLang } from '@/contexts/LangContext';
import { Button } from '@/components/ui/button';
import { Label } from '@/components/ui/label';
import { Textarea } from '@/components/ui/textarea';
import { Checkbox } from '@/components/ui/checkbox';
import { Badge } from '@/components/ui/badge';
import { Alert, AlertDescription } from '@/components/ui/alert';
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogFooter } from '@/components/ui/dialog';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { toast } from 'sonner';
import { PLATFORMS, MAX_MODEL_COST, summarizeChecks, type Platform } from '../../../supabase/functions/_shared/browser-visibility';
import { exportBrowserReport } from '@/lib/browserVisibility/exportReport';
import type { BrowserCheck, BrowserHistory } from '@/lib/browserVisibility/types';

async function invoke(body: Record<string, unknown>) {
  const { data, error } = await supabase.functions.invoke('radar-browser', { body });
  if (error) {
    let detail = error.message;
    if (error instanceof FunctionsHttpError) { try { const result = await error.context.json(); detail = result.error || detail; } catch { /* retain transport error */ } }
    throw new Error(detail);
  }
  return data;
}
export default function BrowserVisibilityTab({ project, keywords }: { project: { id: string; brand_name: string; domain: string }; keywords: { keyword: string }[] }) {
  const { lang } = useLang();
  const tx = (ru: string, en: string) => lang === 'en' ? en : ru;
  const [queries, setQueries] = useState('');
  const [platforms, setPlatforms] = useState<Platform[]>(['chatgpt','perplexity']);
  const [history, setHistory] = useState<BrowserHistory | null>(null);
  const [selectedId, setSelectedId] = useState('');
  const [busy, setBusy] = useState(false);
  const [loadError, setLoadError] = useState('');
  const [confirm, setConfirm] = useState(false);
  const [paused, setPaused] = useState(false);
  const [detail, setDetail] = useState<BrowserCheck | null>(null);
  const [image, setImage] = useState('');
  const [imageBusy, setImageBusy] = useState(false);
  const inFlight = useRef(false);
  const projectRef = useRef(project.id);
  const active = history?.batches.find(b => ['queued','running'].includes(b.status));
  const batch = history?.batches.find(b => b.id === selectedId) || history?.batches[0];
  const checks = history?.checks.filter(c => c.batch_id === batch?.id) || [];
  const summary = summarizeChecks(checks);
  const lines = queries.split('\n').map(s => s.trim()).filter(Boolean);
  const validQueries = lines.length > 0 && lines.length <= 20 && lines.every(s => s.length >= 2 && s.length <= 1000);
  const apply = useCallback((data: BrowserHistory, id: string) => {
    if (projectRef.current !== id) return;
    setHistory(data); setLoadError('');
    setSelectedId(prev => data.batches.some(b => b.id === prev) ? prev : data.batches[0]?.id || '');
  }, []);
  const load = useCallback(async () => {
    const id = project.id;
    try { apply(await invoke({ action: 'list', project_id: id }), id); }
    catch (e) { if (projectRef.current === id) setLoadError(e instanceof Error ? e.message : String(e)); }
  }, [project.id, apply]);
  useEffect(() => {
    projectRef.current = project.id; setHistory(null); setSelectedId(''); setQueries(''); setPaused(false); setDetail(null); setImage(''); setLoadError('');
    void load();
  }, [project.id, load]);
  const sync = useCallback(async () => {
    if (!active || inFlight.current || paused || document.visibilityState !== 'visible') return;
    const id = project.id;
    inFlight.current = true;
    try { apply(await invoke({ action: 'sync', batch_id: active.id }), id); }
    catch (e) { setPaused(true); setLoadError(e instanceof Error ? e.message : String(e)); }
    finally { inFlight.current = false; }
  }, [active?.id, paused, project.id, apply]);
  useEffect(() => {
    if (!active || paused || !history?.can_start) return;
    const timer = window.setInterval(() => { void sync(); }, 15000);
    void sync();
    return () => window.clearInterval(timer);
  }, [active?.id, paused, sync, history?.can_start]);
  const statuses: Record<string, string> = {
    queued: tx('В очереди', 'Queued'), starting: tx('Отправляется', 'Dispatching'), running: tx('Проверяется', 'Running'), captured: tx('Ответ получен', 'Captured'), unavailable: tx('Нет доступа к ответу', 'Unavailable'), failed: tx('Ошибка', 'Failed'), cancelled: tx('Остановлено', 'Cancelled'), uncertain: tx('Отправка не подтверждена', 'Dispatch uncertain'), completed: tx('Завершено', 'Completed'),
  };
  async function start() {
    setBusy(true); setConfirm(false); setPaused(false);
    try { const data = await invoke({ action: 'start', project_id: project.id, queries: lines, platforms, consent: true }); apply(data, project.id); setSelectedId(data.batches[0]?.id || ''); }
    catch (e) { toast.error(e instanceof Error ? e.message : String(e)); }
    finally { setBusy(false); }
  }
  async function cancel() {
    if (!active) return;
    setBusy(true); setPaused(true);
    try { apply(await invoke({ action: 'cancel', batch_id: active.id }), project.id); }
    catch (e) { toast.error(e instanceof Error ? e.message : String(e)); }
    finally { setBusy(false); }
  }
  async function showImage(c: BrowserCheck, path: string) {
    setImageBusy(true); setImage('');
    try { const data = await invoke({ action: 'file', check_id: c.id, path }); setImage(data.data_url); }
    catch (e) { toast.error(e instanceof Error ? e.message : String(e)); }
    finally { setImageBusy(false); }
  }
  return <div className="space-y-6 min-w-0">
    <div className="flex items-start justify-between gap-3 flex-wrap">
      <div><h2 className="text-xl font-semibold flex items-center gap-2"><Globe className="h-5 w-5 text-primary" />{tx('Проверка в реальных сервисах', 'Real web-service checks')}</h2><p className="text-sm text-muted-foreground mt-1">{project.brand_name} · {project.domain}</p></div>
      <Badge variant="outline">{tx('Пилот · администратор', 'Pilot · administrator')}</Badge>
    </div>
    {loadError && <Alert variant="destructive"><AlertTriangle className="h-4 w-4" /><AlertDescription className="break-words">{loadError}</AlertDescription></Alert>}
    <div className="border-y border-border py-5 space-y-4">
      <div className="flex items-center justify-between gap-3 flex-wrap"><Label htmlFor="browser-queries">{tx('Запросы для проверки', 'Queries to check')} <span className="text-muted-foreground">({lines.length}/20)</span></Label><Button size="sm" variant="ghost" disabled={!keywords.length || !!active} onClick={() => setQueries(keywords.slice(0,20).map(k => k.keyword).join('\n'))}>{tx('Из запросов проекта', 'Use project queries')}</Button></div>
      <Textarea id="browser-queries" value={queries} onChange={e => setQueries(e.target.value)} rows={5} disabled={!!active} placeholder={tx('Лучшие поставщики рукавов высокого давления в Туле\nГде заказать гидравлические шланги?', 'Best hydraulic hose suppliers\nWhere to order hydraulic hoses?')} />
      <div className="flex items-center gap-5 flex-wrap">{(Object.keys(PLATFORMS) as Platform[]).map(key => <label key={key} className="flex items-center gap-2 text-sm"><Checkbox checked={platforms.includes(key)} disabled={!!active} onCheckedChange={checked => setPlatforms(prev => checked ? [...prev,key] : prev.filter(k => k !== key))} />{PLATFORMS[key].label}</label>)}</div>
      <p className="text-sm text-muted-foreground">{tx('Свежая сессия без входа. Если сервис требует авторизацию, проверка будет отмечена недоступной — это не нулевая видимость.', 'Fresh signed-out session. Login requirements are marked unavailable, not zero visibility.')}</p>
      <div className="flex items-center gap-2 flex-wrap">
        <Button onClick={() => setConfirm(true)} disabled={busy || !!active || !validQueries || !platforms.length || !history?.connected || !history.can_start}><Play className="h-4 w-4 mr-2" />{tx('Запустить проверку', 'Start checks')}</Button>
        {active && <><Button variant="outline" onClick={cancel} disabled={busy}><Square className="h-4 w-4 mr-2" />{tx('Остановить очередь', 'Stop queue')}</Button>{paused && <Button variant="outline" onClick={() => { setLoadError(''); setPaused(false); }}><Play className="h-4 w-4 mr-2" />{tx('Продолжить', 'Resume')}</Button>}</>}
        <Button variant="ghost" size="icon" title={tx('Обновить историю', 'Refresh history')} aria-label={tx('Обновить историю', 'Refresh history')} onClick={load} disabled={busy}><RefreshCw className="h-4 w-4" /></Button>
        <span className="text-xs text-muted-foreground">{tx('Модель: до $0,25 за проверку; браузер и сетевой трафик оплачиваются отдельно.', 'Model: up to $0.25 per check; browser and network traffic billed separately.')}</span>
      </div>
      {active && <p className="text-xs text-muted-foreground">{tx('Очередь продолжается, пока эта вкладка открыта и видима. При закрытии текущая задача может завершиться в Browser Use, следующие ждут возвращения; лимит модели сохраняется.', 'The queue advances while this tab is open and visible. On closing, the current Browser Use task may finish; remaining checks wait until you return. The model budget remains enforced.')}</p>}
      {history && !history.connected && <p className="text-sm text-destructive">{tx('Browser Use ещё не подключён.', 'Browser Use is not connected yet.')}</p>}
    </div>
    {batch ? <section className="space-y-4 min-w-0">
      <div className="flex justify-between gap-3 items-center flex-wrap">
        <div className="min-w-0 w-full sm:w-80"><Select value={batch.id} onValueChange={setSelectedId}><SelectTrigger aria-label={tx('История браузерных проверок', 'Browser check history')}><SelectValue /></SelectTrigger><SelectContent>{history?.batches.map(b => <SelectItem key={b.id} value={b.id}>{new Date(b.created_at).toLocaleString(lang === 'en' ? 'en-GB' : 'ru-RU')} · {statuses[b.status]}</SelectItem>)}</SelectContent></Select></div>
        <Button variant="outline" disabled={busy || !checks.length} onClick={async () => { setBusy(true); try { await exportBrowserReport(project.brand_name, project.domain, checks, lang); } catch (e) { toast.error(String(e)); } finally { setBusy(false); } }}><FileDown className="h-4 w-4 mr-2" />{tx('Отчёт Word', 'Word report')}</Button>
      </div>
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-5 border-b border-border pb-5">{[
        [tx('Ответы получены', 'Responses captured'), `${summary.captured}/${summary.total}`],
        [tx('Упоминания бренда', 'Brand mentions'), summary.captured ? String(summary.mentions) : '—'],
        [tx('Ссылки на сайт', 'Website links'), summary.captured ? String(summary.linked) : '—'],
        [tx('Видимость в выборке', 'Sample visibility'), summary.visibility === null ? '—' : `${summary.visibility}%`],
      ].map(([label,value]) => <div key={label}><div className="text-xs text-muted-foreground">{label}</div><div className="text-2xl font-semibold mt-1">{value}</div></div>)}</div>
      <p className="text-xs text-muted-foreground">{tx('Доля рассчитана только по полным полученным ответам. Единичные ответы не отражают всю видимость бренда. Источники извлечены браузерным агентом; проверьте их перед отправкой клиенту.', 'Only complete captured answers count. Individual answers do not represent overall brand visibility. Sources are extracted by a browser agent; review them before client delivery.')}</p>
      {batch.error_message && <Alert variant="destructive"><AlertDescription className="break-words">{batch.error_message}</AlertDescription></Alert>}
      <div className="overflow-x-auto"><Table><TableHeader><TableRow><TableHead>{tx('Запрос / сервис', 'Query / service')}</TableHead><TableHead>{tx('Статус', 'Status')}</TableHead><TableHead>{tx('Бренд', 'Brand')}</TableHead><TableHead>{tx('Ссылка', 'Link')}</TableHead><TableHead /></TableRow></TableHeader><TableBody>{checks.map(c => <TableRow key={c.id}>
        <TableCell className="min-w-48 max-w-80"><div className="text-xs text-muted-foreground mb-1">{PLATFORMS[c.platform as Platform]?.label || c.platform}</div><div className="whitespace-normal break-words">{c.query_text}</div></TableCell>
        <TableCell><Badge variant={c.status === 'captured' ? 'default' : 'outline'} className="whitespace-normal">{statuses[c.status] || c.status}</Badge></TableCell>
        <TableCell>{c.brand_mentioned === null ? '—' : c.brand_mentioned ? tx('Да','Yes') : tx('Нет','No')}</TableCell>
        <TableCell>{c.domain_linked === null ? '—' : c.domain_linked ? tx('Есть','Yes') : tx('Нет','No')}</TableCell>
        <TableCell><Button variant="ghost" size="icon" aria-label={tx('Открыть доказательства', 'View evidence')} title={tx('Открыть доказательства', 'View evidence')} onClick={() => { setDetail(c); setImage(''); }}><Eye className="h-4 w-4" /></Button></TableCell>
      </TableRow>)}</TableBody></Table></div>
    </section> : <p className="text-sm text-muted-foreground py-6">{history ? tx('Браузерных проверок пока нет.', 'No browser checks yet.') : tx('Загрузка истории…', 'Loading history…')}</p>}
    <Dialog open={confirm} onOpenChange={setConfirm}><DialogContent><DialogHeader><DialogTitle>{tx('Подтвердить платный запуск', 'Confirm paid checks')}</DialogTitle></DialogHeader><div className="space-y-3 text-sm"><p>{tx(`Запросов: ${lines.length}; сервисов: ${platforms.length}; проверок: ${lines.length * platforms.length}.`, `Queries: ${lines.length}; services: ${platforms.length}; checks: ${lines.length * platforms.length}.`)}</p><p>{tx(`Лимит расходов на модель: $${(lines.length * platforms.length * MAX_MODEL_COST).toFixed(2)}. Время браузера и сетевой трафик оплачиваются дополнительно из баланса Browser Use. Кредиты нашего сервиса в пилоте не списываются.`, `Model budget: $${(lines.length * platforms.length * MAX_MODEL_COST).toFixed(2)}. Browser time and network traffic are billed separately to Browser Use. App credits are not deducted during the pilot.`)}</p><p className="text-muted-foreground">{tx('Начните с одного запроса и одного сервиса. Капча или требование входа могут сделать проверку недоступной, но попытка всё равно может быть платной.', 'Start with one query and one service. CAPTCHA or login may block the check, but the attempt may still incur charges.')}</p></div><DialogFooter><Button variant="outline" onClick={() => setConfirm(false)}>{tx('Отмена','Cancel')}</Button><Button onClick={start} disabled={busy}><Play className="h-4 w-4 mr-2" />{tx('Подтверждаю запуск','Confirm start')}</Button></DialogFooter></DialogContent></Dialog>
    <Dialog open={!!detail} onOpenChange={open => { if (!open) { setDetail(null); setImage(''); } }}><DialogContent className="max-w-3xl max-h-[85vh] overflow-y-auto"><DialogHeader><DialogTitle>{detail && PLATFORMS[detail.platform as Platform]?.label} · {tx('Доказательства', 'Evidence')}</DialogTitle></DialogHeader>{detail && <div className="space-y-4 text-sm min-w-0"><p className="font-medium break-words">{detail.query_text}</p><Badge variant="outline">{statuses[detail.status]}</Badge><p className="text-xs text-muted-foreground">{detail.checked_at ? new Date(detail.checked_at).toLocaleString(lang === 'en' ? 'en-GB' : 'ru-RU') : '—'}</p>{detail.error_message && <p className="text-destructive break-words">{detail.error_message}</p>}{detail.answer_url && <a href={detail.answer_url} target="_blank" rel="noopener noreferrer" className="text-primary break-all inline-flex items-center gap-1"><ExternalLink className="h-4 w-4 shrink-0" />{detail.answer_url}</a>}{detail.answer_text && <div className="whitespace-pre-wrap break-words border-l-2 border-primary pl-4">{detail.answer_text}</div>}<ul className="space-y-2">{(Array.isArray(detail.sources) ? detail.sources : []).map((s,i) => s && typeof s === 'object' && !Array.isArray(s) && typeof s.url === 'string' ? <li key={i}><a href={s.url} target="_blank" rel="noopener noreferrer" className="text-primary break-all">{typeof s.title === 'string' && s.title ? `${s.title} — ` : ''}{s.url}</a></li> : null)}</ul>{(Array.isArray(detail.evidence_files) ? detail.evidence_files : []).map((f,i) => f && typeof f === 'object' && !Array.isArray(f) && typeof f.path === 'string' ? <Button key={i} variant="outline" onClick={() => showImage(detail, String(f.path))} disabled={imageBusy}><ImageIcon className="h-4 w-4 mr-2" />{tx('Скриншот ответа', 'Answer screenshot')}</Button> : null)}{imageBusy && <Loader2 className="h-5 w-5 animate-spin" />}{image && <img src={image} alt={tx('Скриншот полученного ответа', 'Captured answer screenshot')} className="w-full h-auto border border-border" />}{!(Array.isArray(detail.evidence_files) && detail.evidence_files.length) && <p className="text-xs text-muted-foreground">{tx('Скриншот не получен; доступны только сохранённый текст и ссылки.', 'No screenshot captured; only saved text and links are available.')}</p>}</div>}</DialogContent></Dialog>
  </div>;
}
