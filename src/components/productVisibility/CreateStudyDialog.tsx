import { useMemo, useRef, useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { Dialog, DialogContent, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Textarea } from '@/components/ui/textarea';
import { Badge } from '@/components/ui/badge';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Loader2, Upload, X, AlertTriangle, CheckCircle2 } from 'lucide-react';
import { toast } from 'sonner';
import { supabase } from '@/integrations/supabase/client';
import { parseFile, missingRequired, detectKind } from '@/lib/productVisibility/parse';
import { analyzeFiles, type PreparedFile } from '@/lib/productVisibility/build';
import { createStudy } from '@/lib/productVisibility/store';
import { FIELD_LABELS, KIND_LABELS, type FieldKey, type ReportKind } from '@/lib/productVisibility/types';

const MONTHS = ['январь', 'февраль', 'март', 'апрель', 'май', 'июнь', 'июль', 'август', 'сентябрь', 'октябрь', 'ноябрь', 'декабрь'];
const NONE = '__none';

interface Item extends PreparedFile { file: File }

export function CreateStudyDialog({ open, onOpenChange, onCreated }: { open: boolean; onOpenChange: (v: boolean) => void; onCreated: (id: string) => void }) {
  const { data: projects = [] } = useQuery({
    queryKey: ['pv-projects'],
    queryFn: async () => (await supabase.from('projects').select('id, name, domain').order('name')).data ?? [],
    enabled: open,
  });
  const now = new Date();
  const [projectId, setProjectId] = useState<string>(NONE);
  const [domain, setDomain] = useState('');
  const [month, setMonth] = useState(`${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}`);
  const [regions, setRegions] = useState('');
  const [comment, setComment] = useState('');
  const [titleEdited, setTitleEdited] = useState<string | null>(null);
  const [items, setItems] = useState<Item[]>([]);
  const [busy, setBusy] = useState(false);
  const [parsing, setParsing] = useState(false);
  const fileRef = useRef<HTMLInputElement>(null);

  const periodLabel = useMemo(() => {
    const [y, m] = month.split('-').map(Number);
    return y && m ? `${MONTHS[m - 1]} ${y}` : '';
  }, [month]);
  const autoTitle = `Анализ товарной видимости — ${domain || 'домен'} — ${periodLabel}`;
  const title = titleEdited ?? autoTitle;

  async function addFiles(list: FileList | null) {
    if (!list) return;
    setParsing(true);
    for (const f of Array.from(list)) {
      try {
        const p = await parseFile(f);
        setItems((prev) => [...prev.filter((x) => x.kind !== p.kind || p.kind === 'unknown'), { parsed: p, kind: p.kind, mapping: p.mapping, file: f }]);
        if (!domain) {
          const m = /_([a-z0-9-]+\.[a-z.]{2,})_/i.exec(f.name);
          if (m) setDomain(m[1].toLowerCase());
        }
      } catch (e: any) { toast.error(`${f.name}: ${e.message}`); }
    }
    setParsing(false);
    if (fileRef.current) fileRef.current.value = '';
  }

  function update(i: number, patch: Partial<Item>) {
    setItems((prev) => prev.map((x, j) => (j === i ? { ...x, ...patch } : x)));
  }

  const ready = items.length > 0 && items.every((it) => it.kind !== 'unknown' && missingRequired(it.kind, it.mapping).length === 0) && domain.trim();

  async function submit() {
    setBusy(true);
    try {
      const r = analyzeFiles(items);
      const { id, warnings } = await createStudy({
        project_id: projectId === NONE ? null : projectId, domain: domain.trim(), title, period_label: periodLabel,
        period_start: month ? `${month}-01` : null, regions: regions.trim(), specialist_comment: comment.trim(),
        sources: r.sources, metrics: r.metrics, issues: r.issues, tasks: r.tasks, files: items.map((x) => ({ kind: x.kind, file: x.file })),
      });
      warnings.forEach((w) => toast.warning(w));
      toast.success('Исследование создано');
      setItems([]); setComment(''); setTitleEdited(null);
      onCreated(id);
    } catch (e: any) {
      toast.error(`Не удалось сохранить: ${e.message || e}`);
    } finally { setBusy(false); }
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-3xl max-h-[90vh] overflow-y-auto">
        <DialogHeader><DialogTitle>Новый анализ товарной видимости</DialogTitle></DialogHeader>
        <div className="grid gap-3 sm:grid-cols-2">
          <div>
            <Label className="text-xs">SEO-проект</Label>
            <Select value={projectId} onValueChange={(v) => { setProjectId(v); const p = projects.find((x) => x.id === v); if (p?.domain) setDomain(p.domain.replace(/^https?:\/\//, '').replace(/\/.*$/, '')); }}>
              <SelectTrigger><SelectValue placeholder="Без проекта" /></SelectTrigger>
              <SelectContent>
                <SelectItem value={NONE}>Без проекта</SelectItem>
                {projects.map((p) => <SelectItem key={p.id} value={p.id}>{p.name}{p.domain ? ` · ${p.domain}` : ''}</SelectItem>)}
              </SelectContent>
            </Select>
          </div>
          <div><Label className="text-xs">Домен сайта</Label><Input value={domain} onChange={(e) => setDomain(e.target.value)} placeholder="example.ru" /></div>
          <div><Label className="text-xs">Анализируемый период</Label><Input type="month" value={month} onChange={(e) => setMonth(e.target.value)} /></div>
          <div><Label className="text-xs">Регионы выгрузки</Label><Input value={regions} onChange={(e) => setRegions(e.target.value)} placeholder="Центр, Северо-Запад" /></div>
          <div className="sm:col-span-2"><Label className="text-xs">Название отчёта</Label><Input value={title} onChange={(e) => setTitleEdited(e.target.value)} /></div>
          <div className="sm:col-span-2"><Label className="text-xs">Комментарий специалиста (необязательно)</Label><Textarea rows={2} value={comment} onChange={(e) => setComment(e.target.value)} placeholder="Контекст: что менялось на сайте, особенности ассортимента…" /></div>
        </div>

        <div className="space-y-2">
          <div className="flex items-center justify-between">
            <Label className="text-xs">Выгрузки Яндекс Товаров: «Видимость в Поиске», «Анализ цен», «Показатели по рынку» (XLSX, XLS, CSV)</Label>
            <input ref={fileRef} type="file" accept=".xlsx,.xls,.csv" multiple hidden onChange={(e) => addFiles(e.target.files)} />
            <Button size="sm" variant="outline" onClick={() => fileRef.current?.click()} disabled={parsing}>
              {parsing ? <Loader2 className="w-4 h-4 mr-1 animate-spin" /> : <Upload className="w-4 h-4 mr-1" />}Добавить файлы
            </Button>
          </div>
          {items.map((it, i) => {
            const p = it.parsed;
            const missing = missingRequired(it.kind, it.mapping);
            const mapped = Object.keys(it.mapping) as FieldKey[];
            return (
              <div key={p.fileName + i} className="rounded-md border border-border p-3 space-y-2 text-sm">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="font-medium break-all">{p.fileName}</div>
                  <Button size="icon" variant="ghost" aria-label="Убрать файл" onClick={() => setItems((prev) => prev.filter((_, j) => j !== i))}><X className="w-4 h-4" /></Button>
                </div>
                <div className="text-xs text-muted-foreground">
                  {(p.size / 1024).toFixed(0)} КБ · листов: {p.sheets.length} · с данными: {p.sheets.filter((s) => s.hasData).map((s) => s.name).join(', ') || '—'} · строк данных: {p.dataSheet ? p.sheets.find((s) => s.name === p.dataSheet!.name)?.rowCount : 0}
                  {p.encoding ? ` · кодировка ${p.encoding}` : ''}
                </div>
                <div className="flex flex-wrap items-center gap-2">
                  <span className="text-xs">Тип отчёта:</span>
                  <Select value={it.kind} onValueChange={(v) => update(i, { kind: v as ReportKind })}>
                    <SelectTrigger className="h-8 w-56"><SelectValue /></SelectTrigger>
                    <SelectContent>{(Object.keys(KIND_LABELS) as ReportKind[]).map((k) => <SelectItem key={k} value={k}>{KIND_LABELS[k]}</SelectItem>)}</SelectContent>
                  </Select>
                  {it.kind !== 'unknown' && !missing.length && <span className="text-xs text-primary inline-flex items-center gap-1"><CheckCircle2 className="w-3.5 h-3.5" />готово к анализу</span>}
                </div>
                <div className="text-xs"><span className="text-muted-foreground">Столбцы: </span>{p.dataSheet?.headers.filter(Boolean).join(' · ')}</div>
                <div className="flex flex-wrap gap-1">{mapped.map((f) => <Badge key={f} variant="secondary" className="text-[10px]">{FIELD_LABELS[f]}</Badge>)}</div>
                {p.warnings.map((w) => <div key={w} className="text-xs text-destructive flex gap-1"><AlertTriangle className="w-3.5 h-3.5 shrink-0" />{w}</div>)}
                {(missing.length > 0 || it.kind === 'unknown') && p.dataSheet && (
                  <div className="space-y-1 rounded bg-muted/40 p-2">
                    <div className="text-xs font-medium">Сопоставьте столбцы вручную{missing.length ? ` — не хватает: ${missing.map((g) => g.map((f) => FIELD_LABELS[f]).join(' или ')).join('; ')}` : ''}</div>
                    <div className="grid gap-1 sm:grid-cols-2">
                      {(['query', 'urls', 'productName', 'offerId', 'category', 'impressions', 'clicks', 'ctr', 'position', 'price', 'priceFrom', 'priceTo', 'priceBadge', 'medianImpressions', 'medianCtr'] as FieldKey[]).map((f) => (
                        <div key={f} className="flex items-center gap-2">
                          <span className="text-[11px] w-40 shrink-0">{FIELD_LABELS[f]}</span>
                          <Select value={it.mapping[f] !== undefined ? String(it.mapping[f]) : NONE} onValueChange={(v) => {
                            const mapping = { ...it.mapping }; if (v === NONE) delete mapping[f]; else mapping[f] = Number(v);
                            update(i, { mapping, kind: it.kind === 'unknown' ? detectKind(mapping) : it.kind });
                          }}>
                            <SelectTrigger className="h-7 text-xs"><SelectValue /></SelectTrigger>
                            <SelectContent>
                              <SelectItem value={NONE}>— нет —</SelectItem>
                              {p.dataSheet!.headers.map((h, idx) => h && <SelectItem key={idx} value={String(idx)}>{h}</SelectItem>)}
                            </SelectContent>
                          </Select>
                        </div>
                      ))}
                    </div>
                  </div>
                )}
              </div>
            );
          })}
        </div>
        <div className="flex justify-end gap-2 pt-2">
          <Button variant="outline" onClick={() => onOpenChange(false)}>Отмена</Button>
          <Button onClick={submit} disabled={!ready || busy}>{busy && <Loader2 className="w-4 h-4 mr-1 animate-spin" />}Рассчитать и сохранить</Button>
        </div>
      </DialogContent>
    </Dialog>
  );
}
