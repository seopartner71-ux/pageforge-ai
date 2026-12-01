import { useState } from 'react';
import { Card } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Badge } from '@/components/ui/badge';
import { ExternalLink, Plus, Trash2 } from 'lucide-react';
import {
  FACT_STATUS_LABELS,
  SOURCE_FRESHNESS_LABELS,
  SOURCE_TYPE_LABELS,
  type FactVerificationStatus,
  type KnowledgeFactRow,
  type KnowledgeSourceRow,
  type SourceFreshnessStatus,
  type SourceType,
} from '@/lib/aiKnowledge/types';

interface Props {
  facts: KnowledgeFactRow[];
  sources: KnowledgeSourceRow[];
  onAddFact: (fact: {
    statement: string;
    category: string;
    source_id: string | null;
    source_name: string;
    source_url: string;
    confirmed_at: string | null;
    verification_status: FactVerificationStatus;
    comment: string;
  }) => Promise<void>;
  onUpdateFactStatus: (id: string, status: FactVerificationStatus) => Promise<void>;
  onDeleteFact: (id: string) => Promise<void>;
  onAddSource: (src: {
    url: string;
    source_type: SourceType;
    title: string;
    description: string;
    freshness_status: SourceFreshnessStatus;
  }) => Promise<void>;
  onUpdateSourceFreshness: (id: string, freshness: SourceFreshnessStatus) => Promise<void>;
  onDeleteSource: (id: string) => Promise<void>;
}

const FACT_STATUS_CLASSES: Record<FactVerificationStatus, string> = {
  confirmed_official: 'bg-emerald-500/15 text-emerald-400 border-emerald-500/30',
  confirmed_external: 'bg-emerald-500/15 text-emerald-400 border-emerald-500/30',
  company_claim: 'bg-amber-500/15 text-amber-400 border-amber-500/30',
  needs_review: 'bg-primary/15 text-primary border-primary/30',
  unverified: 'bg-muted text-muted-foreground border-border',
  outdated: 'bg-destructive/15 text-destructive border-destructive/30',
};

export function FactsSourcesTab({
  facts,
  sources,
  onAddFact,
  onUpdateFactStatus,
  onDeleteFact,
  onAddSource,
  onUpdateSourceFreshness,
  onDeleteSource,
}: Props) {
  const [statusFilter, setStatusFilter] = useState<'all' | FactVerificationStatus>('all');
  const [factForm, setFactForm] = useState({
    statement: '',
    category: 'Компания',
    source_id: '',
    source_name: '',
    source_url: '',
    confirmed_at: new Date().toISOString().slice(0, 10),
    verification_status: 'confirmed_official' as FactVerificationStatus,
    comment: '',
  });
  const [sourceForm, setSourceForm] = useState({
    url: '',
    source_type: 'official_site' as SourceType,
    title: '',
    description: '',
    freshness_status: 'actual' as SourceFreshnessStatus,
  });

  const visibleFacts =
    statusFilter === 'all' ? facts : facts.filter((f) => f.verification_status === statusFilter);

  const handleSelectSource = (srcId: string) => {
    const found = sources.find((s) => s.id === srcId);
    setFactForm({
      ...factForm,
      source_id: srcId,
      source_name: found ? found.title || found.url : factForm.source_name,
      source_url: found ? found.url : factForm.source_url,
    });
  };

  const handleCreateFact = async () => {
    if (!factForm.statement.trim()) return;
    await onAddFact({
      statement: factForm.statement.trim(),
      category: factForm.category.trim() || 'Общее',
      source_id: factForm.source_id || null,
      source_name: factForm.source_name.trim(),
      source_url: factForm.source_url.trim(),
      confirmed_at: factForm.confirmed_at || null,
      verification_status: factForm.verification_status,
      comment: factForm.comment.trim(),
    });
    setFactForm({ ...factForm, statement: '', comment: '' });
  };

  const handleCreateSource = async () => {
    if (!sourceForm.url.trim()) return;
    await onAddSource({
      ...sourceForm,
      url: sourceForm.url.trim(),
      title: sourceForm.title.trim(),
      description: sourceForm.description.trim(),
    });
    setSourceForm({ url: '', source_type: 'official_site', title: '', description: '', freshness_status: 'actual' });
  };

  return (
    <div className="space-y-6">
      <Card className="p-5 space-y-4">
        <h3 className="text-sm font-semibold">3.7. Реестр фактов (Verified Facts — {facts.length})</h3>
        <div className="grid grid-cols-1 md:grid-cols-3 gap-2.5">
          <div className="md:col-span-2">
            <Input
              placeholder="Формулировка проверяемого факта *"
              value={factForm.statement}
              onChange={(e) => setFactForm({ ...factForm, statement: e.target.value })}
            />
          </div>
          <Input
            placeholder="Категория (Производство, Качество...)"
            value={factForm.category}
            onChange={(e) => setFactForm({ ...factForm, category: e.target.value })}
          />
          <select
            className="h-10 rounded-md border border-input bg-background px-3 text-xs"
            value={factForm.verification_status}
            onChange={(e) => setFactForm({ ...factForm, verification_status: e.target.value as FactVerificationStatus })}
          >
            {(Object.keys(FACT_STATUS_LABELS) as FactVerificationStatus[]).map((st) => (
              <option key={st} value={st}>{FACT_STATUS_LABELS[st]}</option>
            ))}
          </select>
          <select
            className="h-10 rounded-md border border-input bg-background px-3 text-xs"
            value={factForm.source_id}
            onChange={(e) => handleSelectSource(e.target.value)}
          >
            <option value="">Выбрать из реестра источников...</option>
            {sources.map((s) => (
              <option key={s.id} value={s.id}>{s.title || s.url}</option>
            ))}
          </select>
          <Input
            placeholder="URL источника (https://...)"
            value={factForm.source_url}
            onChange={(e) => setFactForm({ ...factForm, source_url: e.target.value })}
          />
          <Input
            type="date"
            value={factForm.confirmed_at}
            onChange={(e) => setFactForm({ ...factForm, confirmed_at: e.target.value })}
          />
          <Input
            placeholder="Комментарий (необязательно)"
            value={factForm.comment}
            onChange={(e) => setFactForm({ ...factForm, comment: e.target.value })}
          />
          <Button size="sm" onClick={handleCreateFact} disabled={!factForm.statement.trim()}>
            <Plus className="w-3.5 h-3.5 mr-1.5" /> Добавить факт
          </Button>
        </div>

        <div className="flex flex-wrap gap-1.5 pt-2">
          <Button size="sm" variant={statusFilter === 'all' ? 'default' : 'outline'} onClick={() => setStatusFilter('all')}>
            Все ({facts.length})
          </Button>
          {(Object.keys(FACT_STATUS_LABELS) as FactVerificationStatus[]).map((st) => (
            <Button key={st} size="sm" variant={statusFilter === st ? 'default' : 'outline'} onClick={() => setStatusFilter(st)}>
              {FACT_STATUS_LABELS[st]} ({facts.filter((f) => f.verification_status === st).length})
            </Button>
          ))}
        </div>

        <div className="space-y-2">
          {visibleFacts.length === 0 ? (
            <div className="text-xs text-muted-foreground py-6 text-center border border-dashed border-border rounded-lg">
              Факты не найдены.
            </div>
          ) : (
            visibleFacts.map((f) => (
              <div key={f.id} className="p-3.5 rounded-lg border border-border bg-secondary/20 flex flex-col sm:flex-row justify-between gap-3">
                <div className="space-y-1 min-w-0 flex-1">
                  <div className="flex flex-wrap items-center gap-2">
                    <Badge variant="outline" className={FACT_STATUS_CLASSES[f.verification_status]}>
                      {FACT_STATUS_LABELS[f.verification_status]}
                    </Badge>
                    <span className="text-xs text-muted-foreground">{f.category}</span>
                    {f.confirmed_at && <span className="text-[11px] text-muted-foreground">Подтверждено: {f.confirmed_at}</span>}
                  </div>
                  <p className="text-sm text-foreground">{f.statement}</p>
                  {f.comment && <p className="text-xs text-muted-foreground">{f.comment}</p>}
                  {f.source_url && (
                    <a href={f.source_url} target="_blank" rel="noreferrer" className="inline-flex items-center gap-1 text-xs text-primary hover:underline break-all">
                      {f.source_name || f.source_url} <ExternalLink className="w-3 h-3" />
                    </a>
                  )}
                </div>
                <div className="flex items-center gap-2 shrink-0">
                  <select
                    className="h-8 rounded border border-input bg-background px-2 text-xs"
                    value={f.verification_status}
                    onChange={(e) => onUpdateFactStatus(f.id, e.target.value as FactVerificationStatus)}
                  >
                    {(Object.keys(FACT_STATUS_LABELS) as FactVerificationStatus[]).map((st) => (
                      <option key={st} value={st}>{FACT_STATUS_LABELS[st]}</option>
                    ))}
                  </select>
                  <Button size="icon" variant="ghost" className="h-8 w-8" onClick={() => onDeleteFact(f.id)}>
                    <Trash2 className="w-3.5 h-3.5" />
                  </Button>
                </div>
              </div>
            ))
          )}
        </div>
      </Card>

      <Card className="p-5 space-y-4">
        <h3 className="text-sm font-semibold">3.8. Реестр источников (Sources & References — {sources.length})</h3>
        <div className="grid grid-cols-1 md:grid-cols-5 gap-2">
          <Input placeholder="https://..." value={sourceForm.url} onChange={(e) => setSourceForm({ ...sourceForm, url: e.target.value })} />
          <select
            className="h-10 rounded-md border border-input bg-background px-2 text-xs"
            value={sourceForm.source_type}
            onChange={(e) => setSourceForm({ ...sourceForm, source_type: e.target.value as SourceType })}
          >
            {(Object.keys(SOURCE_TYPE_LABELS) as SourceType[]).map((t) => (
              <option key={t} value={t}>{SOURCE_TYPE_LABELS[t]}</option>
            ))}
          </select>
          <Input placeholder="Название источника" value={sourceForm.title} onChange={(e) => setSourceForm({ ...sourceForm, title: e.target.value })} />
          <Input placeholder="Описание" value={sourceForm.description} onChange={(e) => setSourceForm({ ...sourceForm, description: e.target.value })} />
          <Button size="sm" onClick={handleCreateSource} disabled={!sourceForm.url.trim()}>
            <Plus className="w-3.5 h-3.5 mr-1.5" /> Добавить источник
          </Button>
        </div>

        <div className="space-y-2">
          {sources.map((s) => (
            <div key={s.id} className="p-3 rounded-lg border border-border bg-secondary/20 flex flex-col sm:flex-row sm:items-center justify-between gap-2 text-xs">
              <div className="space-y-0.5 min-w-0 flex-1">
                <div className="flex flex-wrap items-center gap-2">
                  <Badge variant="outline">{SOURCE_TYPE_LABELS[s.source_type]}</Badge>
                  <span className="font-medium text-foreground">{s.title || s.url}</span>
                </div>
                <a href={s.url} target="_blank" rel="noreferrer" className="text-primary hover:underline break-all block">
                  {s.url}
                </a>
                {s.description && <p className="text-muted-foreground">{s.description}</p>}
              </div>
              <div className="flex items-center gap-2 shrink-0">
                <select
                  className="h-8 rounded border border-input bg-background px-2 text-xs"
                  value={s.freshness_status}
                  onChange={(e) => onUpdateSourceFreshness(s.id, e.target.value as SourceFreshnessStatus)}
                >
                  {(Object.keys(SOURCE_FRESHNESS_LABELS) as SourceFreshnessStatus[]).map((fr) => (
                    <option key={fr} value={fr}>{SOURCE_FRESHNESS_LABELS[fr]}</option>
                  ))}
                </select>
                <Button size="icon" variant="ghost" className="h-8 w-8" onClick={() => onDeleteSource(s.id)}>
                  <Trash2 className="w-3.5 h-3.5" />
                </Button>
              </div>
            </div>
          ))}
        </div>
      </Card>
    </div>
  );
}