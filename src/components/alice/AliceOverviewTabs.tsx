import { Card } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { AlertTriangle, CheckCircle2, XCircle } from 'lucide-react';
import type { AliceReportModel, DataQualityStatus } from '@/lib/alice/aliceAnalysis';

function StatusIcon({ status }: { status: DataQualityStatus }) {
  if (status === 'ok') return <CheckCircle2 className="w-4 h-4 text-emerald-500 shrink-0" />;
  if (status === 'warn') return <AlertTriangle className="w-4 h-4 text-amber-500 shrink-0" />;
  return <XCircle className="w-4 h-4 text-red-500 shrink-0" />;
}

export function AliceAboutTab({ report, onNavigateTab }: { report: AliceReportModel; onNavigateTab: (tab: string) => void }) {
  const hasSources = report.parsed.topDomains.length > 0;
  const caveat = !report.dataQuality.measurementReliable
    ? 'В выгрузке отсутствуют ответы Алисы, источники и/или частотности. Показатель «видимость 0%» поэтому нельзя считать фактом — подробности на вкладке «Качество данных».'
    : report.dataQuality.overallStatus === 'warn'
      ? 'В выгрузке есть частичные ограничения (частотность, шум или регион) — см. вкладку «Качество данных».'
      : 'Выгрузка полная: ответы Алисы, источники и частотности присутствуют.';

  const navRows = [
    ['summary', 'Резюме', 'Главные цифры и выводы эксперта на одной странице'],
    ['quality', 'Качество данных', '6 проверок достоверности выгрузки и что исправить'],
    ['queries', 'Запросы', `Все ${report.summary.totalQueries} запросов с кластером, форматом, релевантностью и приоритетом`],
    ['clusters', 'Кластеры', 'Сводка по группам запросов и диаграмма'],
    ['topics', 'Темы и страницы', `${report.summary.totalQueries} запросов сводятся к ${report.summary.targetPages} страницам-целям`],
    ['plan', 'План работ', 'Этапы, результат каждого этапа, сроки и метрики'],
    ['glossary', 'Словарь', 'Расшифровка терминов без жаргона'],
    ['sources', 'Источники', hasSources ? `Топ цитируемых доменов (${report.parsed.topDomains.length}) и типы источников` : 'Источники из выгрузки (сейчас пусто)'],
  ];

  return (
    <div className="space-y-4">
      <Card className="p-5 space-y-4">
        <div>
          <h2 className="text-lg font-semibold">Видимость «{report.brand}» в ответах Яндекс Алисы</h2>
          <p className="text-xs text-muted-foreground mt-1">
            Подготовлено: {report.reportBrand} · {report.reportDate} · Сайт: {report.domain}
          </p>
        </div>

        <div className="grid gap-2 text-sm border rounded-md p-3 bg-muted/20">
          <PassportRow label="Клиент / сайт" value={`${report.brand} · ${report.domain}${report.niche ? ` (${report.niche})` : ''}${report.region ? ` · Регион: ${report.region}` : ''}`} />
          <PassportRow label="Подготовил" value={report.reportBrand} />
          <PassportRow label="Источник данных" value={(report.parsed.sourceFiles || []).length ? report.parsed.sourceFiles.map((f) => `${f.label}: «${f.name}», ${f.rows} запр.${f.dateFrom ? `, замер ${f.dateFrom === f.dateTo ? f.dateFrom : `${f.dateFrom} – ${f.dateTo}`}` : ''}`).join('; ') + (report.parsed.mergedDuplicates ? `; объединено совпадений: ${report.parsed.mergedDuplicates}` : '') : `Выгрузка «${report.sourceFileName}» от ${report.reportDate}`} />
          <PassportRow label="Что проверялось" value={`${report.summary.totalQueries} запросов: бренд в ответах Алисы, частотность Wordstat, цитирование домена`} />
          <PassportRow label="Главная оговорка" value={caveat} highlight={!report.dataQuality.measurementReliable} />
          <PassportRow label="Что сделано" value="Разобраны сами запросы: кластеры, формат спроса, релевантность бизнесу, приоритет P1–P3, страницы-цели и план работ." />
        </div>
      </Card>

      <Card className="p-0 overflow-hidden">
        <div className="px-4 py-3 border-b bg-muted/30">
          <h3 className="text-sm font-semibold">Вкладки отчёта</h3>
        </div>
        <Table>
          <TableHeader>
            <TableRow>
              <TableHead className="w-[200px]">Вкладка</TableHead>
              <TableHead>Что внутри</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {navRows.map(([key, title, desc]) => (
              <TableRow key={key} className="cursor-pointer hover:bg-muted/40" onClick={() => onNavigateTab(key)}>
                <TableCell className="font-medium text-primary">{title}</TableCell>
                <TableCell className="text-sm text-muted-foreground">{desc}</TableCell>
              </TableRow>
            ))}
          </TableBody>
        </Table>
      </Card>

      <Card className="p-4 flex flex-wrap gap-6 text-xs">
        <div className="flex items-center gap-2">
          <span className="font-semibold text-blue-400">Синий текст</span>
          <span className="text-muted-foreground">— значение взято из выгрузки как есть</span>
        </div>
        <div className="flex items-center gap-2">
          <span className="font-semibold text-foreground">Обычный текст</span>
          <span className="text-muted-foreground">— рассчитано по формуле или экспертная оценка</span>
        </div>
      </Card>
    </div>
  );
}

function PassportRow({ label, value, highlight }: { label: string; value: string; highlight?: boolean }) {
  return (
    <div className="grid sm:grid-cols-[190px_1fr] gap-1 py-1 border-b last:border-b-0 border-border/50">
      <span className="text-xs font-medium text-muted-foreground">{label}</span>
      <span className={highlight ? 'text-amber-400 font-medium' : 'text-foreground'}>{value}</span>
    </div>
  );
}

export function AliceSummaryTab({ report }: { report: AliceReportModel }) {
  const t = report.parsed.totals;
  const s = report.summary;
  const hasMkb = report.referenceFormatLabel === 'Код МКБ-10';

  const rawRows = [
    ['Запросов проверено', t.queries.toLocaleString('ru-RU'), 'Совпадает с числом строк на вкладке «Запросы»'],
    ['Сумма частотности (Wordstat)', t.totalFrequency.toLocaleString('ru-RU'), t.totalFrequency === 0 ? `Нулевая у всех ${t.queries} запросов: данные не подтянулись` : `Заполнена у ${t.rowsWithFrequency} из ${t.queries} запросов`],
    ['Запросов с упоминанием бренда', t.answeredQueries === 0 ? '—' : String(t.brandMentions), t.answeredQueries === 0 ? 'Нет данных об ответах Алисы' : `Видимость ${t.visibilityPct}% по ${t.answeredQueries} запросам с ответом`],
    [`Цитирований домена ${report.domain}`, String(t.brandCitations), t.totalCitations === 0 ? 'Список источников в выгрузке пуст' : `Из ${t.totalCitations} всех ссылок (${t.citationSharePct ?? 0}%)`],
  ];

  const calcRows = [
    ['Запросов в таблице', String(s.totalQueries), `Проверка: должно быть ${s.totalQueries}`],
    ['Кластеров (без шума)', String(s.activeClusters), 'Без группы «Вне профиля / шум»'],
    ['Страниц-целей для всех запросов', String(s.targetPages), `Столько тем нужно закрыть, а не ${s.totalQueries} страниц`],
    ['Приоритет P1: запросов', String(s.p1Count), 'Коммерческое и профильное ядро'],
    ['Приоритет P1: доля', `${Math.round(s.p1Share * 100)}%`, 'От всех запросов'],
    [hasMkb ? 'Запросов с кодом МКБ-10' : 'Справочных запросов', String(s.referenceCount), hasMkb ? 'Справочные: людям нужен шифр, не лечение' : 'Информационные / справочные запросы'],
    [hasMkb ? 'Доля запросов с кодом МКБ-10' : 'Доля справочных запросов', `${Math.round(s.referenceShare * 100)}%`, 'Закрывается блоком на профильной странице'],
    ['Запросов вне профиля / шум', String(s.excludedCount), 'Убрать из семантики, чтобы не искажать замер'],
    ['Запросов с гео другого региона', String(s.otherRegionGeoCount), 'Проверить региональный охват компании'],
  ];

  return (
    <div className="space-y-4">
      <Card className="p-0 overflow-hidden">
        <div className="px-4 py-3 border-b bg-muted/30">
          <h3 className="text-sm font-semibold">1. Что сказала выгрузка (как есть)</h3>
        </div>
        <Table>
          <TableHeader>
            <TableRow>
              <TableHead>Показатель</TableHead>
              <TableHead className="w-[140px] text-right">Значение</TableHead>
              <TableHead>Комментарий</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {rawRows.map(([k, v, c]) => (
              <TableRow key={k}>
                <TableCell className="font-medium">{k}</TableCell>
                <TableCell className="text-right font-semibold tabular-nums text-blue-400">{v}</TableCell>
                <TableCell className="text-sm text-muted-foreground">{c}</TableCell>
              </TableRow>
            ))}
          </TableBody>
        </Table>
      </Card>

      <Card className="p-0 overflow-hidden">
        <div className="px-4 py-3 border-b bg-muted/30 flex items-center justify-between gap-2">
          <h3 className="text-sm font-semibold">2. Что мы посчитали сами</h3>
          <Badge variant={report.aiEnriched ? 'default' : 'secondary'} className="text-[11px]">
            {report.aiEnriched ? 'После ИИ-разбора' : 'Базовая классификация'}
          </Badge>
        </div>
        <Table>
          <TableHeader>
            <TableRow>
              <TableHead>Показатель</TableHead>
              <TableHead className="w-[140px] text-right">Значение</TableHead>
              <TableHead>Комментарий</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {calcRows.map(([k, v, c]) => (
              <TableRow key={k}>
                <TableCell className="font-medium">{k}</TableCell>
                <TableCell className="text-right font-semibold tabular-nums">{v}</TableCell>
                <TableCell className="text-sm text-muted-foreground">{c}</TableCell>
              </TableRow>
            ))}
          </TableBody>
        </Table>
      </Card>

      <Card className="p-4 space-y-2.5">
        <h3 className="text-sm font-semibold">3. Выводы эксперта</h3>
        <div className="space-y-2 text-sm leading-relaxed">
          {report.conclusions.map((c, idx) => (
            <p key={idx} className="p-2.5 rounded bg-muted/30 border border-border/60">{c}</p>
          ))}
        </div>
      </Card>
    </div>
  );
}

export function AliceQualityTab({ report }: { report: AliceReportModel }) {
  const { checks, verdict, overallStatus } = report.dataQuality;
  const boxCls = overallStatus === 'fail'
    ? 'border-red-500/40 bg-red-500/10 text-red-300'
    : overallStatus === 'warn'
      ? 'border-amber-500/40 bg-amber-500/10 text-amber-300'
      : 'border-emerald-500/40 bg-emerald-500/10 text-emerald-300';

  return (
    <div className="space-y-4">
      <div className={`rounded-md border p-3.5 text-sm font-medium ${boxCls}`}>{verdict}</div>
      <Card className="p-0 overflow-hidden">
        <div className="overflow-x-auto">
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead className="w-[50px]">№</TableHead>
                <TableHead className="w-[210px]">Проверка</TableHead>
                <TableHead>Что видим в выгрузке</TableHead>
                <TableHead>Вывод</TableHead>
                <TableHead>Что сделать</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {checks.map((c) => (
                <TableRow key={c.id}>
                  <TableCell className="tabular-nums text-muted-foreground">{c.num}</TableCell>
                  <TableCell className="font-medium">
                    <div className="flex items-center gap-2">
                      <StatusIcon status={c.status} />
                      <span>{c.check}</span>
                    </div>
                  </TableCell>
                  <TableCell className="text-sm">{c.observed}</TableCell>
                  <TableCell className="text-sm font-medium">{c.conclusion}</TableCell>
                  <TableCell className="text-sm text-muted-foreground">{c.action}</TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        </div>
      </Card>
    </div>
  );
}