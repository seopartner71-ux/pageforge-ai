import { useState } from 'react';
import { Card } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Badge } from '@/components/ui/badge';
import { History, RotateCcw, Save } from 'lucide-react';
import type { KnowledgeVersionRow } from '@/lib/aiKnowledge/types';

interface Props {
  currentVersion: number;
  versions: KnowledgeVersionRow[];
  saving: boolean;
  onCreateVersion: (summary: string) => Promise<void>;
  onRestoreVersion: (version: KnowledgeVersionRow) => Promise<void>;
}

export function VersionsTab({
  currentVersion,
  versions,
  saving,
  onCreateVersion,
  onRestoreVersion,
}: Props) {
  const [summary, setSummary] = useState('');

  const handleCreate = async () => {
    await onCreateVersion(summary.trim() || 'Ручное сохранение снимка профиля');
    setSummary('');
  };

  return (
    <div className="space-y-6">
      <Card className="p-5 space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h3 className="text-sm font-semibold flex items-center gap-2">
              <History className="w-4 h-4 text-primary" /> Версионирование профиля (текущая v{currentVersion})
            </h3>
            <p className="text-xs text-muted-foreground">
              Снимок сохраняет все разделы, сущности, каталог, факты, источники и FAQ с возможностью полного отката.
            </p>
          </div>
        </div>
        <div className="flex flex-col sm:flex-row gap-2">
          <Input
            placeholder="Описание изменений (например: добавлены сертификаты и обновлён каталог)"
            value={summary}
            onChange={(e) => setSummary(e.target.value)}
          />
          <Button size="sm" onClick={handleCreate} disabled={saving}>
            <Save className="w-3.5 h-3.5 mr-1.5" /> Создать версию v{currentVersion + 1}
          </Button>
        </div>
      </Card>

      <div className="space-y-2.5">
        {versions.length === 0 ? (
          <Card className="p-6 text-center text-xs text-muted-foreground">
            Сохранённых снимков версий пока нет. Создайте первую версию выше.
          </Card>
        ) : (
          versions.map((v) => {
            const snap = v.snapshot;
            const counts = snap
              ? `Продуктов: ${snap.products?.length ?? 0} · Услуг: ${snap.services?.length ?? 0} · Фактов: ${snap.facts?.length ?? 0} · Источников: ${snap.sources?.length ?? 0} · FAQ: ${snap.faqs?.length ?? 0}`
              : '';
            return (
              <Card key={v.id} className="p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                <div className="space-y-1">
                  <div className="flex flex-wrap items-center gap-2">
                    <Badge variant={v.version_number === currentVersion ? 'default' : 'outline'}>
                      v{v.version_number}
                    </Badge>
                    <span className="text-sm font-medium text-foreground">{v.change_summary || 'Снимок профиля'}</span>
                  </div>
                  <div className="text-xs text-muted-foreground">
                    {new Date(v.created_at).toLocaleString('ru-RU')}
                    {v.author_email ? ` · Автор: ${v.author_email}` : ''}
                  </div>
                  {counts && <div className="text-[11px] text-muted-foreground">{counts}</div>}
                </div>
                <Button size="sm" variant="outline" disabled={saving} onClick={() => onRestoreVersion(v)}>
                  <RotateCcw className="w-3.5 h-3.5 mr-1.5" /> Восстановить
                </Button>
              </Card>
            );
          })
        )}
      </div>
    </div>
  );
}