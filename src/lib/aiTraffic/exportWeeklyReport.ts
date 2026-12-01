import {
  AlignmentType,
  Document,
  Footer,
  Header,
  Packer,
  PageNumber,
  Paragraph,
  Table,
  TableRow,
  TabStopType,
  TextRun,
  WidthType,
} from 'docx';
import { saveAs } from 'file-saver';
import {
  C,
  calloutBox,
  dataCell,
  FONT,
  PAGE_W,
  pText,
  scaleWidths,
  sectionHeading,
  subHeading,
} from '@/lib/pagespeed/docxPrimitives';
import { BOT_CATEGORY_LABELS } from './types';
import {
  formatIsoDate,
  formatWeekRange,
  formatWoW,
  type AiTrafficWeeklyReportRow,
  type WeekBotRow,
  type WeekPageRow,
  type WeekReferralRow,
} from './weeklyReport';

function headerRow(labels: string[], widths: number[]): TableRow {
  return new TableRow({
    tableHeader: true,
    children: labels.map((lbl, idx) =>
      dataCell(lbl, { width: widths[idx], bold: true, bg: C.headerBg, color: C.primary, size: 17 }),
    ),
  });
}

function zebra(i: number): string | undefined {
  return i % 2 === 1 ? C.zebraBg : undefined;
}

function botsTable(bots: WeekBotRow[]): Table {
  const w = scaleWidths([2.6, 1.8, 1.1, 1.1, 1.1, 1.2, 1.4]);
  return new Table({
    width: { size: PAGE_W, type: WidthType.DXA },
    columnWidths: w,
    rows: [
      headerRow(['Бот', 'Категория', 'Всего', 'Verified', 'Probable', 'Susp.', '403/404/5xx'], w),
      ...bots.map(
        (b, i) =>
          new TableRow({
            children: [
              dataCell(`${b.name} (${b.vendor})`, { width: w[0], bold: true, bg: zebra(i) }),
              dataCell(BOT_CATEGORY_LABELS[b.category] ?? b.category, { width: w[1], bg: zebra(i) }),
              dataCell(String(b.hits), { width: w[2], align: AlignmentType.RIGHT, bg: zebra(i) }),
              dataCell(String(b.verified), {
                width: w[3],
                align: AlignmentType.RIGHT,
                color: b.verified > 0 ? C.goodText : C.muted,
                bg: zebra(i),
              }),
              dataCell(String(b.probable), { width: w[4], align: AlignmentType.RIGHT, bg: zebra(i) }),
              dataCell(String(b.suspicious), {
                width: w[5],
                align: AlignmentType.RIGHT,
                color: b.suspicious > 0 ? C.poorText : C.muted,
                bg: zebra(i),
              }),
              dataCell(`${b.err403}/${b.err404}/${b.err5xx}`, {
                width: w[6],
                align: AlignmentType.RIGHT,
                bg: zebra(i),
              }),
            ],
          }),
      ),
    ],
  });
}

function referralsTable(referrals: WeekReferralRow[]): Table {
  const w = scaleWidths([4, 2, 2, 2]);
  return new Table({
    width: { size: PAGE_W, type: WidthType.DXA },
    columnWidths: w,
    rows: [
      headerRow(['AI-платформа', 'Всего переходов', 'По Referer (Probable)', 'Только UTM (Unverified)'], w),
      ...referrals.map(
        (r, i) =>
          new TableRow({
            children: [
              dataCell(r.name, { width: w[0], bold: true, bg: zebra(i) }),
              dataCell(String(r.hits), { width: w[1], align: AlignmentType.RIGHT, bg: zebra(i) }),
              dataCell(String(r.probable), { width: w[2], align: AlignmentType.RIGHT, bg: zebra(i) }),
              dataCell(String(r.unverified), { width: w[3], align: AlignmentType.RIGHT, bg: zebra(i) }),
            ],
          }),
      ),
    ],
  });
}

function pagesTable(pages: WeekPageRow[], caption: string): (Paragraph | Table)[] {
  if (pages.length === 0) {
    return [pText(`${caption}: данных нет.`, { color: C.muted })];
  }
  const w = scaleWidths([4.6, 1.3, 1.3, 1.3, 1.5]);
  return [
    subHeading(caption),
    new Table({
      width: { size: PAGE_W, type: WidthType.DXA },
      columnWidths: w,
      rows: [
        headerRow(['URL-путь', 'AI-боты', 'Verified', 'Переходы', '403 / 404 / 5xx'], w),
        ...pages.map(
          (p, i) =>
            new TableRow({
              children: [
                dataCell(p.urlPath, { width: w[0], size: 17, bg: zebra(i) }),
                dataCell(String(p.botHits), { width: w[1], align: AlignmentType.RIGHT, bg: zebra(i) }),
                dataCell(String(p.verifiedBotHits), { width: w[2], align: AlignmentType.RIGHT, bg: zebra(i) }),
                dataCell(String(p.referralHits), { width: w[3], align: AlignmentType.RIGHT, bg: zebra(i) }),
                dataCell(`${p.err403} / ${p.err404} / ${p.err5xx}`, {
                  width: w[4],
                  align: AlignmentType.RIGHT,
                  color: p.err403 + p.err5xx > 0 ? C.poorText : C.text,
                  bg: zebra(i),
                }),
              ],
            }),
        ),
      ],
    }),
  ];
}

export async function exportAiTrafficWeeklyDocx(report: AiTrafficWeeklyReportRow) {
  const snap = report.metrics_snapshot;
  const narrative = report.report_json;
  const dateStr = new Date().toLocaleDateString('ru-RU');
  const weekLabel = formatWeekRange(snap.week.week_start, snap.week.week_end);

  const kpiW = scaleWidths([3.4, 1.5, 1.7, 2.4]);
  const kpiRows: Array<{ label: string; cur: string; prev: string; delta: string; color?: string }> = [
    {
      label: 'Обращения AI-ботов',
      cur: String(snap.totals.botHits),
      prev: String(snap.previous_week_totals.botHits),
      delta: formatWoW(snap.week_over_week.bot_hits),
    },
    {
      label: 'Реальные AI-переходы людей',
      cur: String(snap.totals.referralHits),
      prev: String(snap.previous_week_totals.referralHits),
      delta: formatWoW(snap.week_over_week.referral_hits),
    },
    {
      label: 'Подтверждённые (Verified IP)',
      cur: String(snap.totals.verified),
      prev: String(snap.previous_week_totals.verified),
      delta: formatWoW(snap.week_over_week.verified_hits),
      color: C.goodText,
    },
    {
      label: 'Подозрительные (IP ≠ CIDR)',
      cur: String(snap.totals.suspicious),
      prev: String(snap.previous_week_totals.suspicious),
      delta: formatWoW(snap.week_over_week.suspicious_hits),
      color: snap.totals.suspicious > 0 ? C.poorText : C.text,
    },
    {
      label: 'HTTP 403 / 404 / 5xx',
      cur: `${snap.totals.err403} / ${snap.totals.err404} / ${snap.totals.err5xx}`,
      prev: `${snap.previous_week_totals.err403} / ${snap.previous_week_totals.err404} / ${snap.previous_week_totals.err5xx}`,
      delta:
        snap.totals.err403 + snap.totals.err404 + snap.totals.err5xx ===
        snap.previous_week_totals.err403 + snap.previous_week_totals.err404 + snap.previous_week_totals.err5xx
          ? 'без изменений'
          : 'изменились',
    },
    {
      label: 'Дни с данными',
      cur: `${snap.week.days_with_data} из ${snap.week.days_elapsed}`,
      prev: `${snap.previous_week_totals.activeDays} из 7`,
      delta: `${Math.round((snap.week.days_with_data / Math.max(1, snap.week.days_elapsed)) * 100)}% покрытия`,
    },
  ];

  const kpiTable = new Table({
    width: { size: PAGE_W, type: WidthType.DXA },
    columnWidths: kpiW,
    rows: [
      headerRow(['Показатель', 'Неделя', 'Прошлая неделя', 'Изменение'], kpiW),
      ...kpiRows.map(
        (row, i) =>
          new TableRow({
            children: [
              dataCell(row.label, { width: kpiW[0], bold: true, bg: zebra(i) }),
              dataCell(row.cur, { width: kpiW[1], align: AlignmentType.RIGHT, color: row.color, bg: zebra(i) }),
              dataCell(row.prev, { width: kpiW[2], align: AlignmentType.RIGHT, color: C.muted, bg: zebra(i) }),
              dataCell(row.delta, { width: kpiW[3], bg: zebra(i) }),
            ],
          }),
      ),
    ],
  });

  const children: Array<Paragraph | Table> = [
    new Paragraph({
      spacing: { after: 80 },
      children: [
        new TextRun({ text: 'СИСТЕМНОЕ SEO · НЕДЕЛЬНЫЙ ОТЧЁТ', bold: true, size: 18, color: C.accent, font: FONT }),
      ],
    }),
    new Paragraph({
      spacing: { after: 120 },
      children: [
        new TextRun({ text: `${snap.site.domain}`, bold: true, size: 36, color: C.navy, font: FONT }),
      ],
    }),
    pText(
      `Неделя: ${weekLabel} · Дней с данными: ${snap.week.days_with_data} из ${snap.week.days_elapsed} · CMS: ${snap.site.cms_type} · Дата отчёта: ${dateStr}`,
      { color: C.muted, size: 19, after: 180 },
    ),
    calloutBox(
      'Методика и границы наблюдения',
      [
        'Все цифры рассчитаны детерминированно из реальных событий, переданных WordPress-плагином и JS-трекером переходов; демо-данные в отчёт не попадают.',
        'AI-боты (включая ChatGPT-User и Perplexity-User) строго отделены от человеческих AI-переходов: это разные показатели, а не «посетители».',
        'Verified присваивается только при попадании IP в официальный CIDR владельца бота. Отсутствие посещений бота не доказывает его блокировку.',
        `Неделя покрыта ${snap.week.days_with_data} из ${snap.week.days_elapsed} дн.; сравнение с предыдущей неделей (${formatWeekRange(snap.week.previous_week_start, snap.week.previous_week_end)}) ограничено при неполном покрытии.`,
      ],
      C.accent,
      C.headerBg,
    ),
    sectionHeading('1', 'Сводка недели'),
    kpiTable,
  ];

  children.push(sectionHeading('2', 'Активность AI-ботов'));
  if (snap.bots.length === 0) {
    children.push(pText('За неделю обращения AI-ботов не зафиксированы.', { color: C.muted }));
  } else {
    children.push(botsTable(snap.bots));
  }

  children.push(sectionHeading('3', 'Переходы людей из AI-систем'));
  if (snap.referrals.length === 0) {
    children.push(pText('За неделю переходы по AI-реферерам и UTM не зафиксированы.', { color: C.muted }));
  } else {
    children.push(referralsTable(snap.referrals));
  }

  children.push(sectionHeading('4', 'Страницы под вниманием AI'));
  children.push(...pagesTable(snap.top_pages, 'Топ страниц недели'));
  children.push(...pagesTable(snap.error_pages, 'Страницы с ошибками HTTP'));

  children.push(sectionHeading('5', 'Качество данных и доставка'));
  children.push(
    calloutBox(
      'Приём пакетов с сайта за неделю',
      [
        `Пакетов принято: ${snap.delivery.batches}. Событий получено: ${snap.delivery.received}, принято: ${snap.delivery.accepted}, дубликатов: ${snap.delivery.duplicates}, отклонено: ${snap.delivery.rejected}.`,
        snap.delivery.lastBatchAt
          ? `Последний пакет: ${snap.delivery.lastBatchAt.replace('T', ' ').slice(0, 16)} UTC.`
          : 'Пакетов за неделю не зафиксировано — проверьте синхронизацию плагина.',
        `Дней с данными: ${snap.week.days_with_data} из ${snap.week.days_elapsed}.`,
      ],
      snap.delivery.rejected > 0 || snap.delivery.duplicates > snap.delivery.accepted ? C.warnText : C.accent,
      snap.delivery.rejected > 0 || snap.delivery.duplicates > snap.delivery.accepted ? C.warnBg : C.headerBg,
    ),
  );

  children.push(sectionHeading('6', 'Экспертный вывод'));
  children.push(subHeading('Общий вывод'));
  children.push(pText(narrative.executive_summary));
  children.push(subHeading('Сравнение с предыдущей неделей'));
  children.push(pText(narrative.week_over_week));
  children.push(subHeading('Доступность сайта для AI-ботов'));
  children.push(pText(narrative.bot_access_assessment));
  children.push(subHeading('Переходы пользователей из ИИ'));
  children.push(pText(narrative.referral_performance));
  children.push(subHeading('Качество данных'));
  children.push(pText(narrative.data_quality_assessment));

  if (narrative.recommendations.length > 0) {
    children.push(sectionHeading('7', 'План работ на следующую неделю'));
    const rw = scaleWidths([1.1, 2.4, 3.0, 3.0, 1.6]);
    children.push(
      new Table({
        width: { size: PAGE_W, type: WidthType.DXA },
        columnWidths: rw,
        rows: [
          headerRow(['Приоритет', 'Задача', 'Факты из данных', 'Что сделать', 'Страница'], rw),
          ...narrative.recommendations.map(
            (rec, i) =>
              new TableRow({
                children: [
                  dataCell(rec.priority, {
                    width: rw[0],
                    bold: true,
                    color: rec.priority === 'P1' ? C.poorText : rec.priority === 'P2' ? C.warnText : C.accent,
                    bg: zebra(i),
                  }),
                  dataCell(rec.title, { width: rw[1], bold: true, bg: zebra(i) }),
                  dataCell(rec.evidence, { width: rw[2], bg: zebra(i) }),
                  dataCell(rec.action, { width: rw[3], bg: zebra(i) }),
                  dataCell(rec.url_path ?? '—', { width: rw[4], size: 17, bg: zebra(i) }),
                ],
              }),
          ),
        ],
      }),
    );
  }

  if (narrative.caveats.length > 0) {
    children.push(calloutBox('Ограничения этого отчёта', narrative.caveats, C.warnText, C.warnBg));
  }

  const doc = new Document({
    sections: [
      {
        properties: { page: { margin: { top: 900, bottom: 900, left: 900, right: 900 } } },
        headers: {
          default: new Header({
            children: [
              new Paragraph({
                alignment: AlignmentType.RIGHT,
                children: [
                  new TextRun({
                    text: `Системное SEO · ${snap.site.domain} · ${weekLabel}`,
                    size: 16,
                    color: C.muted,
                    font: FONT,
                  }),
                ],
              }),
            ],
          }),
        },
        footers: {
          default: new Footer({
            children: [
              new Paragraph({
                tabStops: [{ type: TabStopType.RIGHT, position: PAGE_W }],
                children: [
                  new TextRun({ text: 'Системное SEO', size: 16, color: C.muted, font: FONT }),
                  new TextRun({ text: '\t', size: 16, color: C.muted, font: FONT }),
                  new TextRun({ text: 'Стр. ', size: 16, color: C.muted, font: FONT }),
                  new TextRun({ children: [PageNumber.CURRENT], size: 16, color: C.muted, font: FONT }),
                ],
              }),
            ],
          }),
        },
        children,
      },
    ],
  });

  const blob = await Packer.toBlob(doc);
  saveAs(blob, `sistemnoe-seo-weekly-${snap.site.domain}-${snap.week.week_start}.docx`);
}

export function exportAiTrafficWeeklyCsv(report: AiTrafficWeeklyReportRow) {
  const snap = report.metrics_snapshot;
  const rows: string[][] = [
    ['Неделя', `${snap.week.week_start} — ${snap.week.week_end}`],
    ['Дней с данными', `${snap.week.days_with_data} из ${snap.week.days_elapsed}`],
    ['Обращения AI-ботов', String(snap.totals.botHits)],
    ['Реальные AI-переходы', String(snap.totals.referralHits)],
    ['Verified', String(snap.totals.verified)],
    ['Probable', String(snap.totals.probable)],
    ['Unverified', String(snap.totals.unverified)],
    ['Suspicious', String(snap.totals.suspicious)],
    ['HTTP 403', String(snap.totals.err403)],
    ['HTTP 404', String(snap.totals.err404)],
    ['HTTP 5xx', String(snap.totals.err5xx)],
    ['Пакетов принято', String(snap.delivery.batches)],
    ['Дубликатов', String(snap.delivery.duplicates)],
    ['Отклонено', String(snap.delivery.rejected)],
    [],
    ['Бот', 'Категория', 'Всего', 'Verified', 'Probable', 'Suspicious', '403/404/5xx'],
    ...snap.bots.map((b) => [
      `${b.name} (${b.vendor})`,
      BOT_CATEGORY_LABELS[b.category] ?? b.category,
      String(b.hits),
      String(b.verified),
      String(b.probable),
      String(b.suspicious),
      `${b.err403}/${b.err404}/${b.err5xx}`,
    ]),
    [],
    ['URL-путь', 'AI-боты', 'Verified', 'Переходы', '403/404/5xx'],
    ...snap.top_pages.map((p) => [
      p.urlPath,
      String(p.botHits),
      String(p.verifiedBotHits),
      String(p.referralHits),
      `${p.err403}/${p.err404}/${p.err5xx}`,
    ]),
  ];
  const csv =
    '\uFEFF' +
    rows.map((r) => r.map((c) => (/[",;\n\r]/.test(c) ? `"${c.replace(/"/g, '""')}"` : c)).join(';')).join('\r\n');
  saveAs(new Blob([csv], { type: 'text/csv;charset=utf-8;' }), `sistemnoe-seo-weekly-${snap.site.domain}-${snap.week.week_start}.csv`);
}

export { formatIsoDate, formatWeekRange };
