import { useMemo, useState } from 'react';
import { Card } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Badge } from '@/components/ui/badge';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { Eye } from 'lucide-react';
import type { AlicePriority, AliceQueryItem, AliceRelevance, AliceReportModel } from '@/lib/alice/aliceAnalysis';

const RELEVANCE_OPTIONS: AliceRelevance[] = ['Высокая', 'Средняя', 'Низкая', 'Вне профиля'];
const PRIORITY_OPTIONS: Array<AlicePriority | 'ALL'> = ['ALL', 'P1', 'P2', 'P3', 'Исключить'];

function priorityBadgeVariant(p: AlicePriority): 'default' | 'secondary' | 'destructive' | 'outline' {
  if (p === 'P1') return 'default';
  if (p === 'P2') return 'secondary';
  if (p === 'Исключить') return 'destructive';
  return 'outline';
}

export function AliceQueriesTab({
  report,
  onChangeRelevance,
  onInspectRow,
}: {
  report: AliceReportModel;
  onChangeRelevance: (index: number, relevance: AliceRelevance) => void;
  onInspectRow: (item: AliceQueryItem) => void;
}) {
  const [search, setSearch] = useState('');
  const [clusterFilter, setClusterFilter] = useState('ALL');
  const [priorityFilter, setPriorityFilter] = useState<AlicePriority | 'ALL'>('ALL');

  const clusterOptions = useMemo(
    () => ['ALL', ...report.clusters.map((c) => c.cluster)],
    [report.clusters],
  );

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return report.queries.filter((item) => {
      if (clusterFilter !== 'ALL' && item.cluster !== clusterFilter) return false;
      if (priorityFilter !== 'ALL' && item.priority !== priorityFilter) return false;
      if (q && !item.query.toLowerCase().includes(q) && !item.topic.toLowerCase().includes(q) && !item.comment.toLowerCase().includes(q)) {
        return false;
      }
      return true;
    });
  }, [report.queries, search, clusterFilter, priorityFilter]);

  return (
    <div className="space-y-3">
      <Card className="p-3 flex flex-wrap items-center gap-2">
        <Input
          value={search}
          onChange={(e) => setSearch(e.target.value)}
          placeholder="Поиск по запросу, теме, комментарию…"
          className="max-w-xs h-9"
        />
        <select
          aria-label="Фильтр по кластеру"
          value={clusterFilter}
          onChange={(e) => setClusterFilter(e.target.value)}
          className="h-9 rounded-md border border-input bg-background px-2.5 text-sm max-w-[240px]"
        >
          {clusterOptions.map((c) => (
            <option key={c} value={c}>{c === 'ALL' ? 'Все кластеры' : c}</option>
          ))}
        </select>
        <select
          aria-label="Фильтр по приоритету"
          value={priorityFilter}
          onChange={(e) => setPriorityFilter(e.target.value as AlicePriority | 'ALL')}
          className="h-9 rounded-md border border-input bg-background px-2.5 text-sm"
        >
          {PRIORITY_OPTIONS.map((p) => (
            <option key={p} value={p}>{p === 'ALL' ? 'Все приоритеты' : p}</option>
          ))}
        </select>
        <span className="text-xs text-muted-foreground ml-auto">
          Показано: {filtered.length} из {report.queries.length}
        </span>
      </Card>

      <Card className="p-0 overflow-hidden">
        <div className="overflow-x-auto">
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead className="w-[46px]">№</TableHead>
                <TableHead className="min-w-[220px]">Запрос</TableHead>
                <TableHead className="min-w-[160px]">Кластер</TableHead>
                <TableHead className="min-w-[180px]">Тема / страница-цель</TableHead>
                <TableHead className="min-w-[140px]">Формат</TableHead>
                <TableHead className="w-[145px]">Релевантность</TableHead>
                <TableHead className="w-[96px] text-center">Приор.</TableHead>
                <TableHead className="w-[90px] text-right text-blue-400">Частотн.</TableHead>
                <TableHead className="w-[74px] text-center text-blue-400">Бренд</TableHead>
                <TableHead className="w-[70px] text-right text-blue-400">Цитат</TableHead>
                <TableHead className="w-[110px] text-blue-400">Источник</TableHead>
                <TableHead className="min-w-[180px]">Комментарий</TableHead>
                <TableHead className="w-[44px]" />
              </TableRow>
            </TableHeader>
            <TableBody>
              {filtered.map((item) => (
                <TableRow key={item.index}>
                  <TableCell className="tabular-nums text-xs text-muted-foreground">{item.index}</TableCell>
                  <TableCell className="font-medium text-sm">{item.query}</TableCell>
                  <TableCell className="text-xs">{item.cluster}</TableCell>
                  <TableCell className="text-xs text-muted-foreground">{item.topic}</TableCell>
                  <TableCell className="text-xs">{item.queryFormat}</TableCell>
                  <TableCell>
                    <select
                      aria-label={`Релевантность запроса ${item.query}`}
                      value={item.relevance}
                      onChange={(e) => onChangeRelevance(item.index, e.target.value as AliceRelevance)}
                      className="h-7 rounded border border-input bg-background px-1.5 text-xs w-full"
                    >
                      {RELEVANCE_OPTIONS.map((opt) => (
                        <option key={opt} value={opt}>{opt}</option>
                      ))}
                    </select>
                  </TableCell>
                  <TableCell className="text-center">
                    <Badge variant={priorityBadgeVariant(item.priority)} className="text-[11px]">
                      {item.priority}
                    </Badge>
                  </TableCell>
                  <TableCell className="text-right tabular-nums text-xs text-blue-400">
                    {item.frequency.toLocaleString('ru-RU')}
                  </TableCell>
                  <TableCell className="text-center text-xs text-blue-400 font-medium">
                    {item.brandStatus}
                  </TableCell>
                  <TableCell className="text-right tabular-nums text-xs text-blue-400">
                    {item.domainCitations}
                  </TableCell>
                  <TableCell className="text-xs text-blue-400">
                    {(item.raw.origins || []).join(' + ') || '—'}
                    {item.raw.measuredAt && <div className="text-[10px] text-muted-foreground">{item.raw.measuredAt}</div>}
                  </TableCell>
                  <TableCell className="text-xs text-muted-foreground">{item.comment || '—'}</TableCell>
                  <TableCell>
                    <button
                      type="button"
                      title="Посмотреть ответ Алисы"
                      onClick={() => onInspectRow(item)}
                      className="p-1 rounded hover:bg-muted text-muted-foreground hover:text-foreground"
                    >
                      <Eye className="w-4 h-4" />
                    </button>
                  </TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        </div>
      </Card>
    </div>
  );
}