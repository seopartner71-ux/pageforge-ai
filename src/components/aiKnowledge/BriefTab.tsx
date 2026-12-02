import { useRef, useState } from 'react';
import { Download, FileSpreadsheet, Loader2, Upload, X } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Checkbox } from '@/components/ui/checkbox';
import { Badge } from '@/components/ui/badge';
import { toast } from 'sonner';
import briefAsset from '@/assets/aiKnowledge/client-brief.xlsx.asset.json';
import { parseKnowledgeBrief, type BriefPreview } from '@/lib/aiKnowledge/briefImport';
import type { ExtractedProposal, FullKnowledgeProfile } from '@/lib/aiKnowledge/types';

export function BriefDownloadButton() {
  const [busy, setBusy] = useState(false);
  const download = async () => {
    setBusy(true);
    try {
      const response = await fetch(briefAsset.url);
      if (!response.ok) throw new Error('Не удалось скачать бриф. Повторите попытку.');
      const { saveAs } = await import('file-saver');
      saveAs(await response.blob(), 'Системное_SEO_Бриф_компании.xlsx');
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Не удалось скачать бриф');
    } finally { setBusy(false); }
  };
  return <Button variant="outline" onClick={download} disabled={busy}>
    {busy ? <Loader2 className="w-4 h-4 mr-2 animate-spin" /> : <Download className="w-4 h-4 mr-2" />}
    Скачать Excel-бриф
  </Button>;
}

interface Props {
  full: FullKnowledgeProfile;
  onImport: (proposals: ExtractedProposal[]) => Promise<void>;
}

export function BriefTab({ full, onImport }: Props) {
  const input = useRef<HTMLInputElement>(null);
  const [preview, setPreview] = useState<BriefPreview | null>(null);
  const [filename, setFilename] = useState('');
  const [selected, setSelected] = useState<Set<string>>(new Set());
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const readFile = async (file: File) => {
    setError(''); setPreview(null); setBusy(true);
    try {
      if (!file.name.toLowerCase().endsWith('.xlsx')) throw new Error('Выберите заполненный Excel-бриф в формате .xlsx.');
      if (file.size > 5 * 1024 * 1024) throw new Error('Файл больше 5 МБ. Удалите изображения и лишние листы.');
      const result = parseKnowledgeBrief(await file.arrayBuffer(), full);
      setPreview(result); setFilename(file.name);
      setSelected(new Set(result.proposals.map(p => p.id)));
    } catch (err) { setError(err instanceof Error ? err.message : 'Не удалось прочитать файл'); }
    finally { setBusy(false); }
  };
  const save = async () => {
    if (!preview) return;
    setBusy(true); setError('');
    try {
      await onImport(preview.proposals.filter(p => selected.has(p.id)));
      setPreview(null); setSelected(new Set());
    } catch (err) { setError(err instanceof Error ? err.message : 'Не удалось сохранить ответы'); }
    finally { setBusy(false); }
  };
  return <div className="space-y-5">
    <div className="flex flex-wrap items-start justify-between gap-4">
      <div className="space-y-1">
        <h2 className="text-lg font-semibold flex items-center gap-2"><FileSpreadsheet className="w-5 h-5 text-primary" /> Бриф для клиента</h2>
        <div className="text-sm text-muted-foreground break-all">{full.profile.site_url}</div>
      </div>
      <div className="flex flex-wrap gap-2">
        <BriefDownloadButton />
        <Button onClick={() => input.current?.click()} disabled={busy}>
          {busy ? <Loader2 className="w-4 h-4 mr-2 animate-spin" /> : <Upload className="w-4 h-4 mr-2" />}
          Загрузить заполненный бриф
        </Button>
        <input ref={input} type="file" accept=".xlsx" className="hidden" aria-label="Заполненный Excel-бриф" onChange={e => {
          const file = e.target.files?.[0]; if (file) void readFile(file); e.target.value = '';
        }} />
      </div>
    </div>
    {error && <div role="alert" className="border border-destructive rounded-md p-3 text-sm text-destructive break-words">{error}</div>}
    {preview && <div className="space-y-4 border-t border-border pt-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="min-w-0 space-y-1">
          <h3 className="font-medium break-all">{filename}</h3>
          <div className="text-xs text-muted-foreground">Новых ответов: {preview.proposals.length} · Уже есть в профиле: {preview.skipped}</div>
        </div>
        <Button variant="ghost" size="icon" aria-label="Закрыть предпросмотр" title="Закрыть предпросмотр" disabled={busy} onClick={() => setPreview(null)}><X className="w-4 h-4" /></Button>
      </div>
      <div className="flex flex-wrap items-center gap-3">
        <label className="flex items-center gap-2 text-sm">
          <Checkbox aria-label="Выбрать все ответы" checked={selected.size === preview.proposals.length && selected.size > 0} disabled={busy} onCheckedChange={checked => setSelected(new Set(checked ? preview.proposals.map(p => p.id) : []))} /> Все ответы
        </label>
        <Badge variant="outline">Заявления компании · Не проверены независимо</Badge>
      </div>
      <div className="divide-y divide-border max-h-[520px] overflow-auto">
        {preview.proposals.map(p => <label key={p.id} className="flex items-start gap-3 py-3 cursor-pointer">
          <Checkbox className="mt-1" aria-label={`Выбрать: ${p.proposed_value}`} checked={selected.has(p.id)} disabled={busy} onCheckedChange={checked => setSelected(prev => {
            const next = new Set(prev); if (checked) next.add(p.id); else next.delete(p.id); return next;
          })} />
          <span className="min-w-0 space-y-1 block text-sm">
            <span className="text-xs text-muted-foreground block">{p.field_label || (p.section === 'product' ? 'Товар' : 'Услуга')}</span>
            <span className="block break-words whitespace-pre-line">{p.proposed_value}</span>
            {p.conflict_note && <span className="block text-xs text-destructive break-words">{p.conflict_note}</span>}
            {p.source_url && <span className="block text-xs text-muted-foreground break-all">{p.source_url}</span>}
          </span>
        </label>)}
      </div>
      <Button onClick={save} disabled={busy || selected.size === 0}>
        {busy ? <Loader2 className="w-4 h-4 mr-2 animate-spin" /> : <Upload className="w-4 h-4 mr-2" />}
        Добавить на проверку ({selected.size})
      </Button>
    </div>}
  </div>;
}