import { useEffect, useState } from 'react';
import { Card } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Sparkles, Loader2 } from 'lucide-react';
import { CompetitorRow } from '@/lib/competitors/parseCompetitorsCsv';
import { supabase } from '@/integrations/supabase/client';
import { toast } from 'sonner';
import ReactMarkdown from 'react-markdown';
import remarkGfm from 'remark-gfm';

interface Props { rows: CompetitorRow[]; myDomain?: string; initialMarkdown?: string | null; onMarkdown?: (md: string | null) => void }

export function AiInsights({ rows, myDomain, initialMarkdown, onMarkdown }: Props) {
  const [loading, setLoading] = useState(false);
  const [markdown, setMarkdown] = useState<string | null>(initialMarkdown ?? null);

  useEffect(() => {
    if (initialMarkdown !== undefined) setMarkdown(initialMarkdown);
  }, [initialMarkdown]);

  const fetchInsights = async () => {
    if (rows.length === 0) return;
    setLoading(true);
    setMarkdown(null);
    try {
      const { data, error } = await supabase.functions.invoke('competitors-insights', {
        body: { competitors: rows, myDomain: myDomain || '' },
      });
      if (error) throw error;
      if ((data as any)?.error) throw new Error((data as any).error);
      const md = (data as any)?.markdown;
      if (!md) throw new Error('Пустой ответ AI');
      setMarkdown(md);
      onMarkdown?.(md);
    } catch (e: any) {
      toast.error(`Ошибка AI-анализа: ${e?.message || e}`);
    } finally {
      setLoading(false);
    }
  };

  return (
    <Card className="p-5">
      <div className="flex items-center justify-between mb-3">
        <div>
          <h3 className="text-sm font-medium flex items-center gap-2">
            <Sparkles className="w-4 h-4 text-primary" />
            AI-анализ конкурентов
          </h3>
          <p className="text-xs text-muted-foreground mt-0.5">
            Экспертное резюме, сравнение с клиентом и план действий. Факты из выгрузки отдельно от гипотез и ограничений.
          </p>
        </div>
        <Button onClick={fetchInsights} disabled={loading || rows.length === 0} size="sm">
          {loading ? (
            <><Loader2 className="w-3.5 h-3.5 mr-2 animate-spin" />Анализирую...</>
          ) : (
            'Получить AI-анализ'
          )}
        </Button>
      </div>

      {markdown && (
        <div className="prose prose-sm dark:prose-invert max-w-none mt-4 text-sm overflow-x-auto
          leading-relaxed [&_h2]:text-lg [&_h2]:font-semibold [&_h2]:mt-7 [&_h2]:mb-3
          [&_h3]:text-base [&_h3]:font-semibold [&_h3]:mt-5 [&_h3]:mb-2
          [&_p]:my-3 [&_ul]:list-disc [&_ul]:pl-5 [&_ol]:list-decimal [&_ol]:pl-5 [&_li]:my-2 [&_hr]:my-5
          prose-table:w-full prose-table:border-collapse prose-table:my-3
          prose-th:border prose-th:border-border prose-th:bg-muted prose-th:px-3 prose-th:py-2 prose-th:text-left prose-th:font-semibold
          prose-td:border prose-td:border-border prose-td:px-3 prose-td:py-2
          prose-tr:even:bg-muted/30">
          <ReactMarkdown remarkPlugins={[remarkGfm]}>{markdown}</ReactMarkdown>
        </div>
      )}
      {markdown && <p className="mt-3 text-xs text-muted-foreground">Для обновления старого разбора нажмите «Получить AI-анализ». Новый текст сохранится в исследовании и попадёт в Excel.</p>}
      {!markdown && !loading && (
        <div className="text-xs text-muted-foreground italic mt-4">
          Нажмите «Получить AI-анализ», чтобы увидеть выводы по загруженным данным.
        </div>
      )}
    </Card>
  );
}
