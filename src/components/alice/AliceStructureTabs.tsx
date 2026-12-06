import { useMemo, useState } from 'react';
import { Card } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { ExternalLink } from 'lucide-react';
import {
  BarChart, Bar, XAxis, YAxis, CartesianGrid, ResponsiveContainer, Tooltip, Cell,
  PieChart, Pie, Legend,
} from 'recharts';
import type { ActionStatus, AlicePriority, AliceReportModel } from '@/lib/alice/aliceAnalysis';

const PIE_COLORS = ['hsl(var(--primary))', '#10B981', '#F59E0B', '#EF4444', '#8B5CF6', '#06B6D4', '#EC4899', '#6B7280'];
const STATUS_OPTIONS: ActionStatus[] = ['Не начато', 'В работе', 'Готово'];

export function AliceClustersTab({ report }: { report: AliceReportModel }) {
  const chartData = report.clusters.map((c) => ({
    name: c.cluster.length > 26 ? c.cluster.slice(0, 26) + '…' : c.cluster,
    count: c.count,
    isNoise: c.cluster.toLowerCase().includes('вне профиля'),
  }));

  return (
    <div className="space-y-4">
      <Card className="p-0 overflow-hidden">
        <div className="overflow-x-auto">
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead className="min-w-[200px]">Кластер</TableHead>
                <TableHead className="w-[86px] text-right">Запросов</TableHead>
                <TableHead className="w-[80px] text-right">Доля</TableHead>
                <TableHead className="w-[80px] text-right">Высокая</TableHead>
                <TableHead className="w-[80px] text-right">Средняя</TableHead>
                <TableHead className="w-[80px] text-right">Низкая</TableHead>
                <TableHead className="w-[96px] text-right">Вне проф.</TableHead>
                <TableHead className="min-w-[260px]">Что делать</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {report.clusters.map((c) => (
                <TableRow key={c.cluster}>
                  <TableCell className="font-medium text-sm">{c.cluster}</TableCell>
                  <TableCell className="text-right tabular-nums font-semibold">{c.count}</TableCell>
                  <TableCell className="text-right tabular-nums text-xs">{Math.round(c.share * 100)}%</TableCell>
                  <TableCell className="text-right tabular-nums text-xs">{c.high}</TableCell>
                  <TableCell className="text-right tabular-nums text-xs">{c.medium}</TableCell>
                  <TableCell className="text-right tabular-nums text-xs">{c.low}</TableCell>
                  <TableCell className="text-right tabular-nums text-xs">{c.outOfProfile}</TableCell>
                  <TableCell className="text-xs text-muted-foreground">{c.whatToDo}</TableCell>
                </TableRow>
              ))}
              <TableRow className="bg-muted/40 font-semibold">
                <TableCell>Итого</TableCell>
                <TableCell className="text-right tabular-nums">{report.summary.totalQueries}</TableCell>
                <TableCell className="text-right tabular-nums">100%</TableCell>
                <TableCell className="text-right tabular-nums">{report.clusters.reduce((s, c) => s + c.high, 0)}</TableCell>
                <TableCell className="text-right tabular-nums">{report.clusters.reduce((s, c) => s + c.medium, 0)}</TableCell>
                <TableCell className="text-right tabular-nums">{report.clusters.reduce((s, c) => s + c.low, 0)}</TableCell>
                <TableCell className="text-right tabular-nums">{report.clusters.reduce((s, c) => s + c.outOfProfile, 0)}</TableCell>
                <TableCell />
              </TableRow>
            </TableBody>
          </Table>
        </div>
      </Card>

      <Card className="p-4">
        <h3 className="text-sm font-semibold mb-3">Запросов по кластерам</h3>
        <div className="h-[320px]">
          <ResponsiveContainer width="100%" height="100%">
            <BarChart data={chartData} layout="vertical" margin={{ left: 10, right: 20 }}>
              <CartesianGrid strokeDasharray="3 3" stroke="hsl(var(--border))" />
              <XAxis type="number" tick={{ fontSize: 11, fill: 'hsl(var(--muted-foreground))' }} />
              <YAxis type="category" dataKey="name" tick={{ fontSize: 11, fill: 'hsl(var(--muted-foreground))' }} width={180} />
              <Tooltip cursor={false} contentStyle={{ background: 'hsl(var(--card))', border: '1px solid hsl(var(--border))' }} />
              <Bar dataKey="count" maxBarSize={32} radius={[0, 4, 4, 0]}>
                {chartData.map((d, i) => (
                  <Cell key={i} fill={d.isNoise ? '#6B7280' : 'hsl(var(--primary))'} />
                ))}
              </Bar>
            </BarChart>
          </ResponsiveContainer>
        </div>
      </Card>
    </div>
  );
}

export function AliceTopicsTab({ report }: { report: AliceReportModel }) {
  const [priorityFilter, setPriorityFilter] = useState<AlicePriority | 'ALL'>('ALL');
  const hasMkb = report.referenceFormatLabel === 'Код МКБ-10';

  const filtered = useMemo(
    () => report.topics.filter((t) => priorityFilter === 'ALL' || t.priority === priorityFilter),
    [report.topics, priorityFilter],
  );

  return (
    <div className="space-y-3">
      <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-muted-foreground">
        <span>
          {report.summary.totalQueries} запросов сводятся к <strong className="text-foreground">{report.summary.targetPages}</strong> страницам-целям. Словоформы закрываются одной страницей на тему.
        </span>
        <select
          aria-label="Фильтр тем по приоритету"
          value={priorityFilter}
          onChange={(e) => setPriorityFilter(e.target.value as AlicePriority | 'ALL')}
          className="h-8 rounded-md border border-input bg-background px-2.5 text-xs text-foreground"
        >
          <option value="ALL">Все приоритеты ({report.topics.length})</option>
          <option value="P1">P1</option>
          <option value="P2">P2</option>
          <option value="P3">P3</option>
          <option value="Исключить">Исключить</option>
        </select>
      </div>

      <Card className="p-0 overflow-hidden">
        <div className="overflow-x-auto">
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead className="min-w-[200px]">Тема / страница-цель</TableHead>
                <TableHead className="min-w-[160px]">Кластер</TableHead>
                <TableHead className="w-[90px] text-center">Приор.</TableHead>
                <TableHead className="w-[82px] text-right">Запросов</TableHead>
                <TableHead className="w-[100px] text-right">{hasMkb ? 'С кодом МКБ' : 'Справочных'}</TableHead>
                <TableHead className="min-w-[150px]">Тип материала</TableHead>
                <TableHead className="min-w-[230px]">Что обязательно включить</TableHead>
                <TableHead className="min-w-[180px]">Schema.org</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {filtered.map((t) => (
                <TableRow key={t.topic}>
                  <TableCell className="font-medium text-sm">{t.topic}</TableCell>
                  <TableCell className="text-xs text-muted-foreground">{t.cluster}</TableCell>
                  <TableCell className="text-center">
                    <Badge variant={t.priority === 'P1' ? 'default' : t.priority === 'Исключить' ? 'destructive' : 'secondary'} className="text-[11px]">
                      {t.priority}
                    </Badge>
                  </TableCell>
                  <TableCell className="text-right tabular-nums font-semibold">{t.count}</TableCell>
                  <TableCell className="text-right tabular-nums text-xs">{t.referenceCount}</TableCell>
                  <TableCell className="text-xs">{t.materialType}</TableCell>
                  <TableCell className="text-xs text-muted-foreground">{t.mustInclude}</TableCell>
                  <TableCell className="text-xs font-mono text-muted-foreground">{t.schemaOrg}</TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        </div>
      </Card>
    </div>
  );
}

export function AlicePlanTab({
  report,
  onChangeStatus,
}: {
  report: AliceReportModel;
  onChangeStatus: (idx: number, status: ActionStatus) => void;
}) {
  return (
    <div className="space-y-3">
      <Card className="p-0 overflow-hidden">
        <div className="overflow-x-auto">
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead className="min-w-[160px]">Этап</TableHead>
                <TableHead className="min-w-[240px]">Что делаем</TableHead>
                <TableHead className="min-w-[190px]">Результат</TableHead>
                <TableHead className="w-[110px]">Срок</TableHead>
                <TableHead className="w-[100px] text-center">Приоритет</TableHead>
                <TableHead className="min-w-[180px]">Как измерим</TableHead>
                <TableHead className="w-[125px]">Статус</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {report.actionPlan.map((st, idx) => (
                <TableRow key={st.stage}>
                  <TableCell className="font-medium text-sm">{st.stage}</TableCell>
                  <TableCell className="text-xs">{st.task}</TableCell>
                  <TableCell className="text-xs text-muted-foreground">{st.result}</TableCell>
                  <TableCell className="text-xs whitespace-nowrap">{st.timeline}</TableCell>
                  <TableCell className="text-center">
                    <Badge variant={st.priority === 'Критично' ? 'destructive' : st.priority === 'Высокий' ? 'default' : 'secondary'} className="text-[11px]">
                      {st.priority}
                    </Badge>
                  </TableCell>
                  <TableCell className="text-xs text-muted-foreground">{st.metric}</TableCell>
                  <TableCell>
                    <select
                      aria-label={`Статус этапа ${st.stage}`}
                      value={st.status}
                      onChange={(e) => onChangeStatus(idx, e.target.value as ActionStatus)}
                      className="h-7 rounded border border-input bg-background px-1.5 text-xs w-full"
                    >
                      {STATUS_OPTIONS.map((opt) => (
                        <option key={opt} value={opt}>{opt}</option>
                      ))}
                    </select>
                  </TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        </div>
      </Card>
      {!report.dataQuality.measurementReliable && (
        <p className="text-xs text-muted-foreground">
          Целевые значения видимости задаём после корректного базового замера: сейчас точки отсчёта нет.
        </p>
      )}
    </div>
  );
}

export function AliceGlossaryTab({ report }: { report: AliceReportModel }) {
  return (
    <Card className="p-0 overflow-hidden">
      <Table>
        <TableHeader>
          <TableRow>
            <TableHead className="w-[240px]">Термин</TableHead>
            <TableHead>Что это значит</TableHead>
          </TableRow>
        </TableHeader>
        <TableBody>
          {report.glossary.map((g) => (
            <TableRow key={g.term}>
              <TableCell className="font-medium text-sm">{g.term}</TableCell>
              <TableCell className="text-sm text-muted-foreground">{g.meaning}</TableCell>
            </TableRow>
          ))}
        </TableBody>
      </Table>
    </Card>
  );
}

export function AliceSourcesTab({ report }: { report: AliceReportModel }) {
  const { topDomains, sourceTypes } = report.parsed;
  if (!topDomains.length) {
    return (
      <Card className="p-8 text-center space-y-2">
        <h3 className="text-sm font-semibold">Список источников в выгрузке пуст</h3>
        <p className="text-xs text-muted-foreground max-w-lg mx-auto">
          В загруженном файле нет ссылок на домены-источники Алисы. Повторите сбор ответов с колонкой «Источники» или ссылками внутри «Ответа ИИ», чтобы увидеть конкурентов и распределение типов площадок.
        </p>
      </Card>
    );
  }

  return (
    <div className="grid lg:grid-cols-2 gap-4">
      <Card className="p-0 overflow-hidden">
        <div className="px-4 py-3 border-b bg-muted/30">
          <h3 className="text-sm font-semibold">Топ-цитируемые домены ({topDomains.length})</h3>
        </div>
        <Table>
          <TableHeader>
            <TableRow>
              <TableHead>Домен</TableHead>
              <TableHead className="w-[120px] text-right">Цитирований</TableHead>
              <TableHead className="w-[50px]" />
            </TableRow>
          </TableHeader>
          <TableBody>
            {topDomains.map((d) => (
              <TableRow key={d.domain}>
                <TableCell className="flex items-center gap-2 text-sm">
                  {d.isBrand && <Badge className="bg-emerald-500/15 text-emerald-500 border-0 text-[10px]">ВАШ</Badge>}
                  <span className={d.isBrand ? 'font-semibold' : ''}>{d.domain}</span>
                </TableCell>
                <TableCell className="text-right tabular-nums text-blue-400 font-medium">{d.count}</TableCell>
                <TableCell className="text-right">
                  <a href={`https://${d.domain}`} target="_blank" rel="noreferrer" className="text-primary hover:underline">
                    <ExternalLink className="w-3.5 h-3.5 inline" />
                  </a>
                </TableCell>
              </TableRow>
            ))}
          </TableBody>
        </Table>
      </Card>

      <Card className="p-4">
        <h3 className="text-sm font-semibold mb-3">Типы источников</h3>
        <div className="h-[320px]">
          <ResponsiveContainer width="100%" height="100%">
            <PieChart>
              <Pie data={sourceTypes} dataKey="count" nameKey="label" outerRadius={110} label>
                {sourceTypes.map((_, i) => <Cell key={i} fill={PIE_COLORS[i % PIE_COLORS.length]} />)}
              </Pie>
              <Tooltip contentStyle={{ background: 'hsl(var(--card))', border: '1px solid hsl(var(--border))' }} />
              <Legend />
            </PieChart>
          </ResponsiveContainer>
        </div>
      </Card>
    </div>
  );
}