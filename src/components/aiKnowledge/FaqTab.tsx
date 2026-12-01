import { useState } from 'react';
import { Card } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Textarea } from '@/components/ui/textarea';
import { Badge } from '@/components/ui/badge';
import { Loader2, Plus, Sparkles, Trash2 } from 'lucide-react';
import { CANONICAL_FAQ_TOPICS, type KnowledgeFaqRow } from '@/lib/aiKnowledge/types';

interface Props {
  faqs: KnowledgeFaqRow[];
  generating: boolean;
  onGenerateAiFaq: () => Promise<void>;
  onAddFaq: (faq: { topic_key: string; question: string; answer: string; source_urls: string[] }) => Promise<void>;
  onUpdateFaq: (id: string, patch: { question: string; answer: string; source_urls: string[] }) => Promise<void>;
  onDeleteFaq: (id: string) => Promise<void>;
}

export function FaqTab({
  faqs,
  generating,
  onGenerateAiFaq,
  onAddFaq,
  onUpdateFaq,
  onDeleteFaq,
}: Props) {
  const [topicKey, setTopicKey] = useState('about');
  const [question, setQuestion] = useState(CANONICAL_FAQ_TOPICS[0]!.question);
  const [answer, setAnswer] = useState('');
  const [sourcesInput, setSourcesInput] = useState('');
  const [editingId, setEditingId] = useState<string | null>(null);
  const [editDraft, setEditDraft] = useState({ question: '', answer: '', sources: '' });

  const handleTopicChange = (key: string) => {
    setTopicKey(key);
    const preset = CANONICAL_FAQ_TOPICS.find((t) => t.key === key);
    if (preset) setQuestion(preset.question);
  };

  const handleAdd = async () => {
    if (!question.trim() || !answer.trim()) return;
    const urls = sourcesInput.split(/[\n,]+/).map((s) => s.trim()).filter(Boolean);
    await onAddFaq({ topic_key: topicKey, question: question.trim(), answer: answer.trim(), source_urls: urls });
    setAnswer('');
    setSourcesInput('');
  };

  const startEdit = (f: KnowledgeFaqRow) => {
    setEditingId(f.id);
    setEditDraft({ question: f.question, answer: f.answer, sources: f.source_urls.join(', ') });
  };

  const saveEdit = async (id: string) => {
    await onUpdateFaq(id, {
      question: editDraft.question.trim(),
      answer: editDraft.answer.trim(),
      source_urls: editDraft.sources.split(/[\n,]+/).map((s) => s.trim()).filter(Boolean),
    });
    setEditingId(null);
  };

  return (
    <div className="space-y-6">
      <Card className="p-5 flex flex-wrap items-center justify-between gap-3">
        <div className="space-y-1">
          <h3 className="text-sm font-semibold">3.10. LLM FAQ ({faqs.length})</h3>
          <p className="text-xs text-muted-foreground">
            ИИ формирует ответы строго по заполненным данным и подтверждённым URL профиля. Ручные записи сохраняются.
          </p>
        </div>
        <Button size="sm" onClick={onGenerateAiFaq} disabled={generating}>
          {generating ? <Loader2 className="w-3.5 h-3.5 mr-1.5 animate-spin" /> : <Sparkles className="w-3.5 h-3.5 mr-1.5" />}
          {generating ? 'Генерация FAQ...' : 'Сгенерировать FAQ по профилю (ИИ)'}
        </Button>
      </Card>

      <Card className="p-5 space-y-3">
        <h4 className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">Добавить вопрос вручную</h4>
        <div className="grid grid-cols-1 md:grid-cols-3 gap-2.5">
          <select
            className="h-10 rounded-md border border-input bg-background px-3 text-xs"
            value={topicKey}
            onChange={(e) => handleTopicChange(e.target.value)}
          >
            {CANONICAL_FAQ_TOPICS.map((t) => (
              <option key={t.key} value={t.key}>{t.question}</option>
            ))}
            <option value="custom">Свой вопрос</option>
          </select>
          <div className="md:col-span-2">
            <Input placeholder="Текст вопроса *" value={question} onChange={(e) => setQuestion(e.target.value)} />
          </div>
        </div>
        <Textarea rows={3} placeholder="Фактологический ответ на основе профиля *" value={answer} onChange={(e) => setAnswer(e.target.value)} />
        <div className="flex flex-col sm:flex-row gap-2">
          <Input placeholder="URL источников через запятую (https://...)" value={sourcesInput} onChange={(e) => setSourcesInput(e.target.value)} />
          <Button size="sm" onClick={handleAdd} disabled={!question.trim() || !answer.trim()}>
            <Plus className="w-3.5 h-3.5 mr-1.5" /> Добавить
          </Button>
        </div>
      </Card>

      <div className="space-y-2.5">
        {faqs.map((f) => (
          <Card key={f.id} className="p-4 space-y-2">
            {editingId === f.id ? (
              <div className="space-y-2">
                <Input value={editDraft.question} onChange={(e) => setEditDraft({ ...editDraft, question: e.target.value })} />
                <Textarea rows={3} value={editDraft.answer} onChange={(e) => setEditDraft({ ...editDraft, answer: e.target.value })} />
                <Input value={editDraft.sources} onChange={(e) => setEditDraft({ ...editDraft, sources: e.target.value })} placeholder="URL источников через запятую" />
                <div className="flex gap-2">
                  <Button size="sm" onClick={() => saveEdit(f.id)}>Сохранить</Button>
                  <Button size="sm" variant="ghost" onClick={() => setEditingId(null)}>Отмена</Button>
                </div>
              </div>
            ) : (
              <>
                <div className="flex items-start justify-between gap-2">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="text-sm font-semibold text-foreground">{f.question}</span>
                    <Badge variant="outline" className="text-[11px]">{f.is_ai_generated ? 'ИИ' : 'Вручную'}</Badge>
                  </div>
                  <div className="flex items-center gap-1 shrink-0">
                    <Button size="sm" variant="ghost" onClick={() => startEdit(f)}>Изменить</Button>
                    <Button size="icon" variant="ghost" className="h-7 w-7" onClick={() => onDeleteFaq(f.id)}>
                      <Trash2 className="w-3.5 h-3.5" />
                    </Button>
                  </div>
                </div>
                <p className="text-sm text-muted-foreground whitespace-pre-line">{f.answer}</p>
                {f.source_urls.length > 0 && (
                  <div className="text-xs text-primary flex flex-wrap gap-2">
                    {f.source_urls.map((u, idx) => (
                      <a key={idx} href={u} target="_blank" rel="noreferrer" className="hover:underline break-all">{u}</a>
                    ))}
                  </div>
                )}
              </>
            )}
          </Card>
        ))}
      </div>
    </div>
  );
}