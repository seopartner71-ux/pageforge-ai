import {
  Document, Packer, Paragraph, TextRun, HeadingLevel, AlignmentType,
  Table, TableRow, TableCell, WidthType, BorderStyle, ShadingType,
  Header, Footer, PageNumber, ImageRun,
} from 'docx';
import type { AliceReportModel } from './aliceAnalysis';
import { REPORT_BRAND } from './aliceAnalysis';
import { downloadBlobSafe } from './exportAliceReportXlsx';
import { renderHBarChartPng } from '../docx/charts';

const ACCENT = '1F3A5F';
const TEAL = '2E7D8C';
const TEXT = '1F2937';
const MUTED = '6B7280';
const RAW_BLUE = '0000FF';
const PASS = '047857';
const FAIL = 'B91C1C';
const WARN = '92400E';
const BORDER = 'D1D5DB';
const HEAD_BG = 'EEF2F7';

const cellBorder = { top: { style: BorderStyle.SINGLE, size: 4, color: BORDER }, bottom: { style: BorderStyle.SINGLE, size: 4, color: BORDER }, left: { style: BorderStyle.SINGLE, size: 4, color: BORDER }, right: { style: BorderStyle.SINGLE, size: 4, color: BORDER } };

const P = (text: string, opts: any = {}) =>
  new Paragraph({ children: [new TextRun({ text, ...opts })], spacing: { after: 100 } });

const H1 = (text: string) =>
  new Paragraph({ children: [new TextRun({ text, bold: true, size: 36, color: ACCENT })], heading: HeadingLevel.HEADING_1, spacing: { before: 240, after: 200 } });

const cell = (text: string, opts: { bold?: boolean; bg?: string; color?: string; align?: any } = {}) =>
  new TableCell({
    width: { size: 0, type: WidthType.AUTO },
    borders: cellBorder,
    shading: opts.bg ? { type: ShadingType.CLEAR, color: 'auto', fill: opts.bg } : undefined,
    margins: { top: 80, bottom: 80, left: 120, right: 120 },
    children: [new Paragraph({
      alignment: opts.align,
      children: [new TextRun({ text, bold: opts.bold, color: opts.color, size: 19 })],
    })],
  });

function summaryTable(r: AliceReportModel) {
  const t = r.parsed.totals;
  const rows: [string, string, boolean][] = [
    ['Запросов проверено (выгрузка)', String(t.queries), true],
    ['Сумма частотности Wordstat (выгрузка)', t.totalFrequency.toLocaleString('ru-RU'), true],
    ['Упоминаний бренда (выгрузка)', t.answeredQueries === 0 ? '— (нет текстов ответов)' : `${t.brandMentions} из ${t.answeredQueries} (${t.visibilityPct}%)`, true],
    [`Цитирований домена ${r.domain} (выгрузка)`, t.totalCitations === 0 ? '0 (источники пусты)' : `${t.brandCitations} из ${t.totalCitations} (${t.citationSharePct ?? 0}%)`, true],
    ['Кластеров (без шума)', String(r.summary.activeClusters), false],
    ['Страниц-целей для всех запросов', String(r.summary.targetPages), false],
    ['Приоритет P1 (коммерческое / профильное ядро)', `${r.summary.p1Count} (${Math.round(r.summary.p1Share * 100)}%)`, false],
    ['Запросов вне профиля / шум', String(r.summary.excludedCount), false],
    ['Запросов с гео другого региона', String(r.summary.otherRegionGeoCount), false],
  ];
  return new Table({
    width: { size: 9360, type: WidthType.DXA },
    columnWidths: [5400, 3960],
    rows: rows.map(([k, v, isRaw]) =>
      new TableRow({ children: [
        cell(k, { bg: HEAD_BG, bold: true }),
        cell(v, { bold: true, color: isRaw ? RAW_BLUE : TEXT }),
      ] }),
    ),
  });
}

function dataQualityTable(r: AliceReportModel) {
  const header = new TableRow({ children: [
    cell('Проверка', { bold: true, bg: ACCENT, color: 'FFFFFF' }),
    cell('Что видим в выгрузке', { bold: true, bg: ACCENT, color: 'FFFFFF' }),
    cell('Вывод', { bold: true, bg: ACCENT, color: 'FFFFFF' }),
    cell('Что сделать', { bold: true, bg: ACCENT, color: 'FFFFFF' }),
  ] });
  const body = r.dataQuality.checks.map((c) => new TableRow({ children: [
    cell(`${c.num}. ${c.check}`, { bold: true }),
    cell(c.observed),
    cell(c.conclusion, { bold: c.status === 'fail', color: c.status === 'fail' ? FAIL : c.status === 'warn' ? WARN : PASS }),
    cell(c.action),
  ] }));
  return new Table({
    width: { size: 9360, type: WidthType.DXA },
    columnWidths: [1900, 2460, 2300, 2700],
    rows: [header, ...body],
  });
}

function clustersTable(r: AliceReportModel) {
  const header = new TableRow({ children: [
    cell('Кластер', { bold: true, bg: ACCENT, color: 'FFFFFF' }),
    cell('Запросов', { bold: true, bg: ACCENT, color: 'FFFFFF', align: AlignmentType.CENTER }),
    cell('Доля', { bold: true, bg: ACCENT, color: 'FFFFFF', align: AlignmentType.CENTER }),
    cell('P1 (Выс.)', { bold: true, bg: ACCENT, color: 'FFFFFF', align: AlignmentType.CENTER }),
    cell('Что делать', { bold: true, bg: ACCENT, color: 'FFFFFF' }),
  ] });
  const body = r.clusters.map((c) => new TableRow({ children: [
    cell(c.cluster, { bold: true }),
    cell(String(c.count), { align: AlignmentType.CENTER }),
    cell(`${Math.round(c.share * 100)}%`, { align: AlignmentType.CENTER }),
    cell(String(c.high), { align: AlignmentType.CENTER }),
    cell(c.whatToDo),
  ] }));
  return new Table({
    width: { size: 9360, type: WidthType.DXA },
    columnWidths: [2200, 960, 900, 900, 4400],
    rows: [header, ...body],
  });
}

function topicsTable(r: AliceReportModel) {
  const header = new TableRow({ children: [
    cell('Тема / страница-цель', { bold: true, bg: ACCENT, color: 'FFFFFF' }),
    cell('Приор.', { bold: true, bg: ACCENT, color: 'FFFFFF', align: AlignmentType.CENTER }),
    cell('Запр.', { bold: true, bg: ACCENT, color: 'FFFFFF', align: AlignmentType.CENTER }),
    cell('Тип материала', { bold: true, bg: ACCENT, color: 'FFFFFF' }),
    cell('Schema.org', { bold: true, bg: ACCENT, color: 'FFFFFF' }),
  ] });
  const active = r.topics.filter((t) => t.priority !== 'Исключить').slice(0, 35);
  const body = active.map((t) => new TableRow({ children: [
    cell(t.topic, { bold: true }),
    cell(t.priority, { align: AlignmentType.CENTER, bold: t.priority === 'P1', color: t.priority === 'P1' ? TEAL : TEXT }),
    cell(String(t.count), { align: AlignmentType.CENTER }),
    cell(t.materialType),
    cell(t.schemaOrg),
  ] }));
  return new Table({
    width: { size: 9360, type: WidthType.DXA },
    columnWidths: [2800, 860, 800, 2200, 2700],
    rows: [header, ...body],
  });
}

function domainsTable(r: AliceReportModel) {
  const header = new TableRow({ children: [
    cell('Домен-источник', { bold: true, bg: ACCENT, color: 'FFFFFF' }),
    cell('Цитирований', { bold: true, bg: ACCENT, color: 'FFFFFF', align: AlignmentType.CENTER }),
    cell('Принадлежность', { bold: true, bg: ACCENT, color: 'FFFFFF' }),
  ] });
  const body = r.parsed.topDomains.slice(0, 15).map((dr) => new TableRow({ children: [
    cell(dr.domain, { color: dr.isBrand ? PASS : TEXT, bold: dr.isBrand }),
    cell(String(dr.count), { align: AlignmentType.CENTER, color: RAW_BLUE }),
    cell(dr.isBrand ? 'Ваш сайт' : 'Конкурент / площадка', { color: dr.isBrand ? PASS : MUTED }),
  ] }));
  return new Table({
    width: { size: 9360, type: WidthType.DXA },
    columnWidths: [5000, 1800, 2560],
    rows: [header, ...body],
  });
}

function planTable(r: AliceReportModel) {
  const header = new TableRow({ children: [
    cell('Этап', { bold: true, bg: ACCENT, color: 'FFFFFF' }),
    cell('Что делаем', { bold: true, bg: ACCENT, color: 'FFFFFF' }),
    cell('Срок', { bold: true, bg: ACCENT, color: 'FFFFFF', align: AlignmentType.CENTER }),
    cell('Приоритет', { bold: true, bg: ACCENT, color: 'FFFFFF', align: AlignmentType.CENTER }),
    cell('Как измерим', { bold: true, bg: ACCENT, color: 'FFFFFF' }),
  ] });
  const body = r.actionPlan.map((st) => new TableRow({ children: [
    cell(st.stage, { bold: true }),
    cell(st.task),
    cell(st.timeline, { align: AlignmentType.CENTER }),
    cell(st.priority, { align: AlignmentType.CENTER, bold: st.priority === 'Критично', color: st.priority === 'Критично' ? FAIL : TEXT }),
    cell(st.metric),
  ] }));
  return new Table({
    width: { size: 9360, type: WidthType.DXA },
    columnWidths: [1700, 3160, 1100, 1100, 2300],
    rows: [header, ...body],
  });
}

export async function exportAliceReportDocx(r: AliceReportModel, filename?: string) {
  const dateStr = r.reportDate;
  const clustersChart = r.clusters.length
    ? await renderHBarChartPng(
        r.clusters.map((c) => ({
          label: c.cluster,
          value: c.count,
          color: c.cluster.toLowerCase().includes('вне профиля') ? '#9CA3AF' : '#2E7D8C',
        })),
        { title: 'Распределение запросов по кластерам', width: 900 },
      )
    : null;

  const topDomainsChart = r.parsed.topDomains.length
    ? await renderHBarChartPng(
        r.parsed.topDomains.slice(0, 12).map((dr) => ({
          label: dr.domain, value: dr.count,
          color: dr.isBrand ? '#047857' : '#1F3A5F',
        })),
        { title: 'Топ-цитируемые домены в ответах Алисы', width: 900 },
      )
    : null;

  const chartImg = (data: Uint8Array, w: number, h: number) =>
    new Paragraph({
      alignment: AlignmentType.CENTER, spacing: { before: 120, after: 120 },
      children: [new ImageRun({ type: 'png', data, transformation: { width: w, height: h }, altText: { title: 'chart', description: 'chart', name: 'chart' } })],
    });

  const doc = new Document({
    creator: REPORT_BRAND,
    styles: {
      default: { document: { run: { font: 'Arial', size: 22, color: TEXT } } },
    },
    sections: [{
      properties: { page: { size: { width: 12240, height: 15840 }, margin: { top: 1080, right: 1080, bottom: 1080, left: 1080 } } },
      headers: {
        default: new Header({ children: [new Paragraph({ alignment: AlignmentType.RIGHT,
          children: [new TextRun({ text: `${REPORT_BRAND} · Видимость в ответах Алисы · ${dateStr}`, size: 18, color: MUTED })] })] }),
      },
      footers: {
        default: new Footer({ children: [new Paragraph({ alignment: AlignmentType.CENTER,
          children: [new TextRun({ text: `${REPORT_BRAND} · Страница `, size: 18, color: MUTED }), new TextRun({ children: [PageNumber.CURRENT], size: 18, color: MUTED })] })] }),
      },
      children: [
        new Paragraph({ alignment: AlignmentType.CENTER, spacing: { after: 60 },
          children: [new TextRun({ text: 'ВИДИМОСТЬ В ОТВЕТАХ ЯНДЕКС АЛИСЫ', bold: true, size: 44, color: ACCENT })] }),
        new Paragraph({ alignment: AlignmentType.CENTER, spacing: { after: 300 },
          children: [new TextRun({ text: `${r.domain}${r.niche ? ` · ${r.niche}` : ''}${r.region ? ` · ${r.region}` : ''} · ${dateStr} · ${REPORT_BRAND}`, color: MUTED, size: 20 })] }),

        H1('1. Резюме и главные цифры'),
        P('Синим выделены значения из выгрузки как есть, чёрным — расчётные показатели и экспертная оценка.', { color: MUTED, italics: true }),
        summaryTable(r),

        H1('2. Проверка качества данных выгрузки'),
        P(r.dataQuality.verdict, { bold: true, color: r.dataQuality.overallStatus === 'fail' ? FAIL : r.dataQuality.overallStatus === 'warn' ? WARN : PASS }),
        dataQualityTable(r),

        H1('3. Выводы эксперта'),
        ...r.conclusions.map((c) => P(c, { size: 21 })),

        H1('4. Кластеры запросов'),
        ...(clustersChart ? [chartImg(clustersChart, 580, Math.min(380, 60 + r.clusters.length * 24))] : []),
        clustersTable(r),

        H1('5. Темы и страницы-цели'),
        P(`${r.summary.totalQueries} запросов сводятся к ${r.summary.targetPages} страницам-целям. Ниже приведены приоритетные темы (полный список с формулами — в Excel-отчёте).`, { color: MUTED, italics: true }),
        topicsTable(r),

        H1('6. Источники в ответах Алисы'),
        ...(r.parsed.topDomains.length > 0
          ? [
              ...(topDomainsChart ? [chartImg(topDomainsChart, 580, Math.min(380, 60 + r.parsed.topDomains.slice(0, 12).length * 22))] : []),
              domainsTable(r),
            ]
          : [P('В загруженной выгрузке список источников пуст — конкуренты в ответах Алисы не определены. Для анализа источников повторите сбор ответов Алисы с выгрузкой ссылок.', { color: FAIL })]),

        H1('7. План работ'),
        planTable(r),

        new Paragraph({ spacing: { before: 420 }, alignment: AlignmentType.CENTER,
          children: [new TextRun({ text: `${REPORT_BRAND} · Конец отчёта`, color: MUTED, size: 18 })] }),
      ],
    }],
  });

  const blob = await Packer.toBlob(doc);
  const safeDomain = r.domain.replace(/[^a-zA-Z0-9.-]+/g, '_');
  downloadBlobSafe(blob, filename || `Видимость_в_Алисе_${safeDomain}_${new Date().toISOString().slice(0, 10)}.docx`);
}