import { useEffect, useMemo, useState } from 'react';
import { Download, Loader2, RefreshCw } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { buildKnowledgeClientReport } from '@/lib/aiKnowledge/clientReport';
import { createKnowledgeClientDocx } from '@/lib/aiKnowledge/exportClientDocx';
import type { FullKnowledgeProfile, KnowledgeDocumentRow } from '@/lib/aiKnowledge/types';

export function ClientReportTab({ full, savedDocs }: { full: FullKnowledgeProfile; savedDocs: KnowledgeDocumentRow[] }) {
  const report = useMemo(() => buildKnowledgeClientReport(full, savedDocs), [full, savedDocs]);
  const [blob, setBlob] = useState<Blob | null>(null);
  const [error, setError] = useState('');
  const [retry, setRetry] = useState(0);
  useEffect(() => {
    let active = true;
    setBlob(null); setError('');
    createKnowledgeClientDocx(full, report).then(file => { if (active) setBlob(file); })
      .catch(err => { if (active) setError(err instanceof Error ? err.message : 'Не удалось подготовить Word-отчёт'); });
    return () => { active = false; };
  }, [full, report, retry]);
  const download = () => {
    if (!blob) return;
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `Клиентский-отчёт-${full.profile.domain.replace(/[^a-zA-Z0-9.-]/g, '-')}.docx`;
    document.body.appendChild(a); a.click(); a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 30_000);
  };
  return <section className="space-y-6">
    <div className="flex flex-wrap items-center justify-between gap-3 border-b border-border pb-4">
      <h2 className="text-lg font-semibold text-foreground">Клиентский отчёт · {full.profile.name}</h2>
      <Button onClick={download} disabled={!blob}>
        {blob ? <Download className="mr-2 h-4 w-4" /> : <Loader2 className="mr-2 h-4 w-4 animate-spin" />}
        {blob ? 'Скачать клиентский Word-отчёт' : error ? 'Отчёт не готов' : 'Подготовка Word…'}
      </Button>
    </div>
    {error && <div role="alert" className="text-destructive flex flex-wrap items-center gap-3"><span>{error}</span><Button variant="outline" onClick={() => setRetry(v => v + 1)}><RefreshCw className="h-4 w-4 mr-2" />Повторить</Button></div>}
    <div className="space-y-3"><h3 className="font-semibold">Выводы</h3>{report.conclusions.map(v => <p key={v} className="text-sm text-muted-foreground leading-relaxed">{v}</p>)}</div>
    <div className="space-y-4"><h3 className="font-semibold">ТЗ и порядок внедрения</h3>
      {report.tasks.map(task => <article key={task.id} className="border-t border-border pt-4 space-y-2">
        <div className="flex flex-wrap items-center gap-2"><Badge variant="outline">{task.priority}</Badge><h4 className="text-sm font-semibold">{task.title}</h4></div>
        <p className="text-xs text-muted-foreground">{task.owner}</p>
        <p className="text-sm break-words">{task.evidence}</p><p className="text-sm break-words">{task.action}</p>
        <p className="text-sm text-muted-foreground break-words"><strong>Приёмка: </strong>{task.acceptance}</p>
      </article>)}
    </div>
  </section>;
}