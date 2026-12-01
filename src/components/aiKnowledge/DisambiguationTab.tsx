import { useState } from 'react';
import { Card } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Textarea } from '@/components/ui/textarea';
import { Plus, Save, Trash2 } from 'lucide-react';
import type { EntityDisambiguationData } from '@/lib/aiKnowledge/types';

interface Props {
  disambiguation: EntityDisambiguationData;
  saving: boolean;
  onSave: (data: EntityDisambiguationData) => Promise<void>;
}

const splitComma = (v: string) => v.split(',').map((s) => s.trim()).filter(Boolean);
const splitLines = (v: string) => v.split('\n').map((s) => s.trim()).filter(Boolean);

export function DisambiguationTab({ disambiguation, saving, onSave }: Props) {
  const [data, setData] = useState<EntityDisambiguationData>(disambiguation);
  const [homonym, setHomonym] = useState({ name: '', difference: '', url: '' });

  const addHomonym = () => {
    if (!homonym.name.trim()) return;
    setData({
      ...data,
      homonym_orgs: [
        ...data.homonym_orgs,
        { name: homonym.name.trim(), difference: homonym.difference.trim(), url: homonym.url.trim() || undefined },
      ],
    });
    setHomonym({ name: '', difference: '', url: '' });
  };

  return (
    <Card className="p-5 space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <h3 className="text-sm font-semibold">3.9. Entity Disambiguation (устранение путаницы)</h3>
          <p className="text-xs text-muted-foreground">
            Помогает AI-ассистентам не смешивать компанию с одноимёнными организациями и похожими брендами.
          </p>
        </div>
        <Button size="sm" onClick={() => onSave(data)} disabled={saving}>
          <Save className="w-3.5 h-3.5 mr-1.5" /> {saving ? 'Сохранение...' : 'Сохранить'}
        </Button>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
        <div>
          <label className="text-xs text-muted-foreground">Похожие названия (через запятую)</label>
          <Input value={data.similar_names.join(', ')} onChange={(e) => setData({ ...data, similar_names: splitComma(e.target.value) })} />
        </div>
        <div>
          <label className="text-xs text-muted-foreground">Альтернативные написания (через запятую)</label>
          <Input value={data.alt_spellings.join(', ')} onChange={(e) => setData({ ...data, alt_spellings: splitComma(e.target.value) })} />
        </div>
      </div>

      <div className="space-y-2">
        <div className="text-xs font-medium text-foreground">Одноимённые организации (с кем НЕ путать)</div>
        {data.homonym_orgs.map((h, idx) => (
          <div key={idx} className="p-3 rounded-lg border border-border bg-secondary/20 flex items-start justify-between gap-2 text-xs">
            <div>
              <div className="font-semibold text-foreground">{h.name}</div>
              <div className="text-muted-foreground">{h.difference}</div>
              {h.url && <div className="text-primary">{h.url}</div>}
            </div>
            <Button
              size="icon"
              variant="ghost"
              className="h-7 w-7"
              onClick={() => setData({ ...data, homonym_orgs: data.homonym_orgs.filter((_, i) => i !== idx) })}
            >
              <Trash2 className="w-3.5 h-3.5" />
            </Button>
          </div>
        ))}
        <div className="grid grid-cols-1 sm:grid-cols-4 gap-2">
          <Input placeholder="Название одноимённой компании" value={homonym.name} onChange={(e) => setHomonym({ ...homonym, name: e.target.value })} />
          <Input placeholder="Главное отличие" value={homonym.difference} onChange={(e) => setHomonym({ ...homonym, difference: e.target.value })} />
          <Input placeholder="URL (необязательно)" value={homonym.url} onChange={(e) => setHomonym({ ...homonym, url: e.target.value })} />
          <Button variant="outline" size="sm" onClick={addHomonym}><Plus className="w-3.5 h-3.5 mr-1" /> Добавить</Button>
        </div>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
        <div>
          <label className="text-xs text-muted-foreground">Отличительные признаки (по одному в строке)</label>
          <Textarea rows={3} value={data.distinguishing_features.join('\n')} onChange={(e) => setData({ ...data, distinguishing_features: splitLines(e.target.value) })} />
        </div>
        <div>
          <label className="text-xs text-muted-foreground">Рекомендации по правильной идентификации сущности</label>
          <Textarea rows={3} value={data.identification_guidelines} onChange={(e) => setData({ ...data, identification_guidelines: e.target.value })} />
        </div>
      </div>
    </Card>
  );
}