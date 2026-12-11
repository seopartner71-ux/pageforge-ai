import ExcelJS from 'exceljs';
import type { AliceReportModel } from './aliceAnalysis';
import { comparableQueries, competitorsByCluster, discrepancyLabel, findDiscrepancies, ownPagesInAnswers, topicsWithoutOwnPage } from './aliceSourceInsights';
import { REPORT_BRAND } from './aliceAnalysis';
import { renderHBarChartPng } from '../docx/charts';

const NAVY = 'FF1F3A5F';
const TEAL = 'FF2E7D8C';
const SUBTITLE = 'FF555555';
const RAW_BLUE = 'FF0000FF';
const BLACK = 'FF000000';
const WHITE = 'FFFFFFFF';
const TOTAL_BG = 'FFEAF1F6';
const DANGER_RED = 'FF9C0006';
const OK_GREEN = 'FF047857';
const WARN_AMBER = 'FF92400E';
const BORDER_GRAY = 'FFD6DCE5';

const thinBorder: Partial<ExcelJS.Borders> = {
  top: { style: 'thin', color: { argb: BORDER_GRAY } },
  left: { style: 'thin', color: { argb: BORDER_GRAY } },
  bottom: { style: 'thin', color: { argb: BORDER_GRAY } },
  right: { style: 'thin', color: { argb: BORDER_GRAY } },
};

function styleTitle(ws: ExcelJS.Worksheet, title: string, subtitle: string, mergeToCol: string) {
  ws.getCell('A1').value = title;
  ws.getCell('A1').font = { name: 'Arial', size: 14, bold: true, color: { argb: NAVY } };
  ws.getRow(1).height = 26;

  ws.mergeCells(`A2:${mergeToCol}2`);
  const sub = ws.getCell('A2');
  sub.value = subtitle;
  sub.font = { name: 'Arial', size: 10, color: { argb: SUBTITLE } };
  sub.alignment = { wrapText: true, vertical: 'top' };
  ws.getRow(2).height = 30;
}

function styleSectionHeading(cell: ExcelJS.Cell, text: string) {
  cell.value = text;
  cell.font = { name: 'Arial', size: 11, bold: true, color: { argb: TEAL } };
}

function styleHeaderRow(row: ExcelJS.Row, colCount: number) {
  row.height = 28;
  for (let c = 1; c <= colCount; c++) {
    const cell = row.getCell(c);
    cell.font = { name: 'Arial', size: 10, bold: true, color: { argb: WHITE } };
    cell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: NAVY } };
    cell.alignment = { vertical: 'middle', horizontal: c === 1 ? 'left' : 'left', wrapText: true };
    cell.border = thinBorder;
  }
}

function styleDataRow(row: ExcelJS.Row, colCount: number, blueCols: number[] = []) {
  for (let c = 1; c <= colCount; c++) {
    const cell = row.getCell(c);
    const isBlue = blueCols.includes(c);
    cell.font = { name: 'Arial', size: 10, color: { argb: isBlue ? RAW_BLUE : BLACK } };
    cell.alignment = { vertical: 'top', wrapText: true };
    cell.border = thinBorder;
  }
}

function styleTotalRow(row: ExcelJS.Row, colCount: number) {
  row.height = 22;
  for (let c = 1; c <= colCount; c++) {
    const cell = row.getCell(c);
    cell.font = { name: 'Arial', size: 10, bold: true, color: { argb: BLACK } };
    cell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: TOTAL_BG } };
    cell.border = thinBorder;
  }
}

/** Build workbook ArrayBuffer (also used directly in unit tests). */
function sourcesLine(report: AliceReportModel): string {
  const files = report.parsed.sourceFiles || [];
  if (!files.length) return `Выгрузка «${report.sourceFileName || 'XLSX'}» от ${report.reportDate}`;
  const parts = files.map((f) => `${f.label}: «${f.name}», ${f.rows} запр.${f.dateFrom ? `, замер ${f.dateFrom === f.dateTo ? f.dateFrom : `${f.dateFrom} – ${f.dateTo}`}` : ''}`);
  const merged = report.parsed.mergedDuplicates ? `; совпадающих запросов объединено: ${report.parsed.mergedDuplicates}` : '';
  return parts.join('; ') + merged;
}

export async function buildAliceReportXlsxBuffer(report: AliceReportModel): Promise<ArrayBuffer> {
  const wb = new ExcelJS.Workbook();
  wb.creator = REPORT_BRAND;
  wb.created = new Date();

  const qStart = 5;
  const qEnd = qStart + report.queries.length - 1;
  const cStart = 5;
  const cEnd = cStart + report.clusters.length - 1;
  const cTotalRow = cEnd + 1;
  const tStart = 5;
  const tEnd = tStart + report.topics.length - 1;
  const tTotalRow = tEnd + 1;
  const hasSources = report.parsed.topDomains.length > 0;
  const discrepancies = findDiscrepancies(report.queries);
  const comparable = comparableQueries(report.queries);
  const clusterCompetitors = competitorsByCluster(report.queries, report.domain);
  const ownPages = ownPagesInAnswers(report.queries);
  const uncoveredTopics = topicsWithoutOwnPage(report.queries);
  const hasMkb = report.referenceFormatLabel === 'Код МКБ-10';

  // =========================================================================
  // 1. О проекте
  // =========================================================================
  const wsAbout = wb.addWorksheet('О проекте', { properties: { tabColor: { argb: TEAL } } });
  wsAbout.columns = [
    { width: 26 }, { width: 24 }, { width: 24 }, { width: 24 }, { width: 24 }, { width: 24 },
  ];
  styleTitle(
    wsAbout,
    `Видимость «${report.brand}» в ответах Яндекс Алисы`,
    `Экспертный разбор выгрузки от ${report.reportDate} · Подготовлено: ${REPORT_BRAND}. Сайт: ${report.domain}. Файл написан простым языком: на каждой вкладке есть пояснение, что здесь и как читать.`,
    'F',
  );
  styleSectionHeading(wsAbout.getCell('A3'), 'Паспорт');

  const mainCaveat = !report.dataQuality.measurementReliable
    ? 'В выгрузке отсутствуют ответы Алисы, источники и/или частотности. Показатель «видимость 0%» поэтому нельзя считать фактом. Подробности на вкладке «Качество данных».'
    : report.dataQuality.overallStatus === 'warn'
      ? 'В выгрузке есть ограничения по полноте или чистоте семантики — см. подробности на вкладке «Качество данных».'
      : 'Данные выгрузки полные: присутствуют ответы Алисы, источники цитирования и частотности.';

  const passportRows: [string, string][] = [
    ['Клиент / сайт', `${report.brand} · ${report.domain}${report.niche ? ` (${report.niche})` : ''}${report.region ? ` · Регион: ${report.region}` : ''}`],
    ['Подготовил', REPORT_BRAND],
    ['Источник данных', sourcesLine(report)],
    ['Что проверялось', `${report.summary.totalQueries} запросов: бренд в ответах Алисы, частотность Wordstat, цитирование домена в источниках`],
    ['Главная оговорка', mainCaveat],
    ['Что мы сделали', 'Разобрали сами запросы: кластеры, формат запроса, релевантность бизнесу, приоритет, страницы-цели и план работ. Эта часть пригодится при любом результате замера.'],
  ];
  passportRows.forEach(([k, v], i) => {
    const r = 4 + i;
    wsAbout.mergeCells(`B${r}:F${r}`);
    wsAbout.getCell(`A${r}`).value = k;
    wsAbout.getCell(`A${r}`).font = { name: 'Arial', size: 10, bold: true, color: { argb: NAVY } };
    wsAbout.getCell(`B${r}`).value = v;
    wsAbout.getCell(`B${r}`).font = { name: 'Arial', size: 10, color: { argb: BLACK } };
    wsAbout.getCell(`B${r}`).alignment = { wrapText: true, vertical: 'top' };
    wsAbout.getRow(r).height = v.length > 110 ? 34 : 22;
  });

  styleSectionHeading(wsAbout.getCell('A11'), 'Вкладки файла');
  wsAbout.mergeCells('B12:F12');
  wsAbout.getCell('A12').value = 'Вкладка';
  wsAbout.getCell('B12').value = 'Что внутри';
  styleHeaderRow(wsAbout.getRow(12), 6);

  const tabRows: [string, string][] = [
    ['Резюме', 'Главные цифры и выводы эксперта на одной странице'],
    ['Качество данных', '6 проверок достоверности выгрузки и что исправить'],
    ['Запросы', `Все ${report.summary.totalQueries} запросов с кластером, форматом, релевантностью и приоритетом (фильтры включены)`],
    ['Кластеры', 'Сводка по группам запросов (формулы) и график'],
    ['Темы и страницы', `${report.summary.totalQueries} запросов сводятся к ${report.summary.targetPages} страницам-целям: что создавать и какая разметка нужна`],
    ['План работ', 'Этапы, результат каждого этапа, сроки и как измерить'],
    ['Словарь', 'Расшифровка терминов простым языком'],
    ...(discrepancies.length ? [['Расхождения', `${discrepancies.length} запросов, где бренд есть в ответе одного источника и нет в другом`] as [string, string]] : []),
    ...(clusterCompetitors.length ? [['Конкуренты в ответах', 'Какие сайты Алиса цитирует в каждом кластере и где они нас обходят'] as [string, string]] : []),
    ...(hasSources ? [['Наши страницы', `Страницы ${report.domain}, которые Алиса уже цитирует (${ownPages.length}), и темы без нашей страницы`] as [string, string]] : []),
    ...(hasSources ? [['Источники', `Топ цитируемых доменов (${report.parsed.topDomains.length}) и типы источников Алисы`] as [string, string]] : []),
  ];
  tabRows.forEach(([tab, desc], i) => {
    const r = 13 + i;
    wsAbout.mergeCells(`B${r}:F${r}`);
    wsAbout.getCell(`A${r}`).value = tab;
    wsAbout.getCell(`A${r}`).font = { name: 'Arial', size: 10, bold: true, color: { argb: BLACK } };
    wsAbout.getCell(`A${r}`).border = thinBorder;
    wsAbout.getCell(`B${r}`).value = desc;
    wsAbout.getCell(`B${r}`).font = { name: 'Arial', size: 10, color: { argb: BLACK } };
    wsAbout.getCell(`B${r}`).border = thinBorder;
    for (let c = 3; c <= 6; c++) wsAbout.getRow(r).getCell(c).border = thinBorder;
    wsAbout.getRow(r).height = 20;
  });

  const legendRow = 14 + tabRows.length;
  styleSectionHeading(wsAbout.getCell(`A${legendRow}`), 'Условные цвета');
  wsAbout.mergeCells(`B${legendRow + 1}:F${legendRow + 1}`);
  wsAbout.getCell(`A${legendRow + 1}`).value = 'Синий текст';
  wsAbout.getCell(`A${legendRow + 1}`).font = { name: 'Arial', size: 10, color: { argb: RAW_BLUE } };
  wsAbout.getCell(`B${legendRow + 1}`).value = 'Значение взято из выгрузки как есть (не рассчитано нами)';
  wsAbout.getCell(`B${legendRow + 1}`).font = { name: 'Arial', size: 10, color: { argb: BLACK } };

  wsAbout.mergeCells(`B${legendRow + 2}:F${legendRow + 2}`);
  wsAbout.getCell(`A${legendRow + 2}`).value = 'Чёрный текст';
  wsAbout.getCell(`A${legendRow + 2}`).font = { name: 'Arial', size: 10, bold: true, color: { argb: BLACK } };
  wsAbout.getCell(`B${legendRow + 2}`).value = 'Рассчитано формулой или наша экспертная оценка';
  wsAbout.getCell(`B${legendRow + 2}`).font = { name: 'Arial', size: 10, color: { argb: BLACK } };

  // =========================================================================
  // 2. Резюме
  // =========================================================================
  const wsSum = wb.addWorksheet('Резюме', { properties: { tabColor: { argb: NAVY } } });
  wsSum.columns = [{ width: 44 }, { width: 18 }, { width: 76 }];
  styleTitle(
    wsSum,
    'Резюме',
    !report.dataQuality.measurementReliable
      ? 'Цифры из выгрузки — синим, наши расчёты — чёрным. Важно: нулевая видимость в выгрузке — это, скорее всего, сбой замера, а не реальный результат.'
      : 'Цифры из выгрузки — синим, наши расчёты — чёрным. Ключевые итоги аудита и выводы эксперта на одной странице.',
    'C',
  );

  styleSectionHeading(wsSum.getCell('A4'), '1. Что сказала выгрузка (как есть)');
  wsSum.getRow(5).values = ['Показатель', 'Значение', 'Комментарий'];
  styleHeaderRow(wsSum.getRow(5), 3);

  const rawRows: [string, number | string, string][] = [
    ['Запросов проверено', report.parsed.totals.queries, 'Совпадает с количеством строк на вкладке «Запросы»'],
    [
      'Сумма частотности (Wordstat)',
      report.parsed.totals.totalFrequency,
      report.parsed.totals.totalFrequency === 0
        ? `Нулевая у всех ${report.parsed.totals.queries} запросов: данные не подтянулись`
        : `Заполнена у ${report.parsed.totals.rowsWithFrequency} из ${report.parsed.totals.queries} запросов`,
    ],
    [
      'Запросов с упоминанием бренда',
      report.parsed.totals.answeredQueries === 0 ? '—' : report.parsed.totals.brandMentions,
      report.parsed.totals.answeredQueries === 0
        ? 'Нет данных об ответах Алисы (не проверялось / пусто)'
        : `Видимость ${report.parsed.totals.visibilityPct}% от ${report.parsed.totals.answeredQueries} запросов с ответом`,
    ],
    [
      `Цитирований домена ${report.domain}`,
      report.parsed.totals.totalCitations === 0 ? 0 : report.parsed.totals.brandCitations,
      report.parsed.totals.totalCitations === 0
        ? 'Список источников в выгрузке пуст'
        : `Из ${report.parsed.totals.totalCitations} всех ссылок (${report.parsed.totals.citationSharePct ?? 0}%)`,
    ],
  ];
  rawRows.forEach(([label, val, comment], idx) => {
    const r = 6 + idx;
    const row = wsSum.getRow(r);
    row.values = [label, val, comment];
    styleDataRow(row, 3, [2]);
    row.getCell(2).font = { name: 'Arial', size: 10, bold: true, color: { argb: RAW_BLUE } };
    row.getCell(2).alignment = { horizontal: 'right', vertical: 'top' };
    if (typeof val === 'number') row.getCell(2).numFmt = '#,##0';
    row.height = 22;
  });

  styleSectionHeading(wsSum.getCell('A11'), '2. Что мы посчитали сами');
  wsSum.getRow(12).values = ['Показатель', 'Значение', 'Комментарий'];
  styleHeaderRow(wsSum.getRow(12), 3);

  const hasNoiseCluster = report.clusters.some((c) => c.cluster.toLowerCase().includes('вне профиля'));
  const clusterCountFormula = hasNoiseCluster
    ? `COUNTA(Кластеры!A${cStart}:A${cEnd})-1`
    : `COUNTA(Кластеры!A${cStart}:A${cEnd})`;
  const refFormula = hasMkb
    ? `COUNTIF(Запросы!$E$${qStart}:$E$${qEnd},"Код МКБ-10")`
    : `COUNTIF(Запросы!$E$${qStart}:$E$${qEnd},"*справк*")+COUNTIF(Запросы!$E$${qStart}:$E$${qEnd},"*определен*")+COUNTIF(Запросы!$E$${qStart}:$E$${qEnd},"*Где находится*")`;

  const calcRows: Array<[string, ExcelJS.CellFormulaValue, string, string]> = [
    ['Запросов в таблице', { formula: `COUNTA(Запросы!$B$${qStart}:$B$${qEnd})`, result: report.summary.totalQueries }, '0', `Проверка: должно быть ${report.summary.totalQueries}`],
    ['Кластеров', { formula: clusterCountFormula, result: report.summary.activeClusters }, '0', 'Без группы «Вне профиля / шум»'],
    ['Страниц-целей для всех запросов', { formula: `COUNTIF('Темы и страницы'!D${tStart}:D${tEnd},"<>Исключить")`, result: report.summary.targetPages }, '0', `Столько тем нужно закрыть, а не ${report.summary.totalQueries} страниц`],
    ['Приоритет P1: запросов', { formula: `COUNTIF(Запросы!$G$${qStart}:$G$${qEnd},"P1")`, result: report.summary.p1Count }, '0', 'Коммерческое и профильное ядро'],
    ['Приоритет P1: доля', { formula: 'B16/B13', result: report.summary.p1Share }, '0%', 'От всех запросов'],
    [hasMkb ? 'Запросов с кодом МКБ-10' : 'Справочных запросов', { formula: refFormula, result: report.summary.referenceCount }, '0', hasMkb ? 'Справочные: людям нужен шифр, не лечение' : 'Информационные / справочные запросы'],
    [hasMkb ? 'Доля запросов с кодом МКБ-10' : 'Доля справочных запросов', { formula: 'B18/B13', result: report.summary.referenceShare }, '0%', 'Закрываются блоком на профильной странице, не отдельной страницей на каждую форму'],
    ['Запросов вне профиля / шум', { formula: `COUNTIF(Запросы!$G$${qStart}:$G$${qEnd},"Исключить")`, result: report.summary.excludedCount }, '0', 'Убрать из семантики, чтобы не искажать замер'],
    ['Запросов с гео другого региона', { formula: `COUNTIF(Запросы!$K$${qStart}:$K$${qEnd},"Гео-хвост*")`, result: report.summary.otherRegionGeoCount }, '0', 'Проверить региональный охват компании'],
  ];
  calcRows.forEach(([label, formulaVal, fmt, comment], idx) => {
    const r = 13 + idx;
    const row = wsSum.getRow(r);
    row.getCell(1).value = label;
    row.getCell(2).value = formulaVal;
    row.getCell(3).value = comment;
    styleDataRow(row, 3);
    row.getCell(2).numFmt = fmt;
    row.getCell(2).alignment = { horizontal: 'right', vertical: 'top' };
    row.height = 22;
  });

  styleSectionHeading(wsSum.getCell('A23'), '3. Выводы эксперта');
  report.conclusions.forEach((text, i) => {
    const r = 24 + i;
    wsSum.mergeCells(`A${r}:C${r}`);
    const cell = wsSum.getCell(`A${r}`);
    cell.value = text;
    cell.font = { name: 'Arial', size: 10, color: { argb: BLACK } };
    cell.alignment = { wrapText: true, vertical: 'top' };
    wsSum.getRow(r).height = Math.max(24, Math.ceil(text.length / 115) * 16 + 8);
  });

  // =========================================================================
  // 3. Качество данных
  // =========================================================================
  const wsDq = wb.addWorksheet('Качество данных', { properties: { tabColor: { argb: TEAL } } });
  wsDq.columns = [{ width: 6 }, { width: 28 }, { width: 46 }, { width: 40 }, { width: 52 }];
  styleTitle(
    wsDq,
    'Качество данных: проверка достоверности выгрузки',
    'Перед тем как показывать клиенту процент видимости, проверяем, можно ли доверять замеру. Здесь проверки по каждому аспекту замера.',
    'E',
  );
  wsDq.getRow(4).values = ['№', 'Проверка', 'Что видим в выгрузке', 'Вывод', 'Что сделать'];
  styleHeaderRow(wsDq.getRow(4), 5);

  report.dataQuality.checks.forEach((chk, i) => {
    const r = 5 + i;
    const row = wsDq.getRow(r);
    row.values = [chk.num, chk.check, chk.observed, chk.conclusion, chk.action];
    styleDataRow(row, 5);
    row.getCell(1).alignment = { horizontal: 'center', vertical: 'top' };
    row.getCell(2).font = { name: 'Arial', size: 10, bold: true, color: { argb: BLACK } };
    row.getCell(4).font = {
      name: 'Arial',
      size: 10,
      bold: chk.status === 'fail',
      color: { argb: chk.status === 'fail' ? DANGER_RED : chk.status === 'warn' ? WARN_AMBER : OK_GREEN },
    };
    row.height = 34;
  });

  const verdictRow = 6 + report.dataQuality.checks.length;
  wsDq.mergeCells(`A${verdictRow}:E${verdictRow}`);
  const vCell = wsDq.getCell(`A${verdictRow}`);
  vCell.value = report.dataQuality.verdict;
  vCell.font = {
    name: 'Arial',
    size: 10,
    bold: true,
    color: { argb: report.dataQuality.overallStatus === 'fail' ? DANGER_RED : report.dataQuality.overallStatus === 'warn' ? WARN_AMBER : OK_GREEN },
  };
  vCell.alignment = { wrapText: true, vertical: 'middle' };
  wsDq.getRow(verdictRow).height = 30;

  // =========================================================================
  // 4. Запросы
  // =========================================================================
  const wsQ = wb.addWorksheet('Запросы', { properties: { tabColor: { argb: NAVY } } });
  wsQ.columns = [
    { width: 6 }, { width: 46 }, { width: 28 }, { width: 40 }, { width: 24 },
    { width: 16 }, { width: 13 }, { width: 17 }, { width: 17 }, { width: 17 }, { width: 18 }, { width: 44 }, { width: 30 }, { width: 46 },
  ];
  styleTitle(
    wsQ,
    'Запросы: разбор по кластерам и приоритетам',
    'Синие столбцы (частотность, бренд, цитирования) взяты из выгрузки. Остальное — наша классификация. Приоритет считается формулой по релевантности.',
    'N',
  );
  wsQ.getRow(4).values = [
    '№', 'Запрос', 'Кластер', 'Тема / страница-цель', 'Формат запроса',
    'Релевантность бизнесу', 'Приоритет',
    'Частотность Wordstat (из выгрузки)', 'Бренд в ответе Алисы (из выгрузки)', 'Цитирований домена (из выгрузки)', 'Источник данных (дата замера)',
    'Наша страница в ответе (из выгрузки)', 'Сравнение источников', 'Комментарий',
  ];
  styleHeaderRow(wsQ.getRow(4), 14);
  wsQ.views = [{ state: 'frozen', xSplit: 2, ySplit: 4 }];
  wsQ.autoFilter = `A4:N${qEnd}`;

  report.queries.forEach((q, idx) => {
    const r = qStart + idx;
    const row = wsQ.getRow(r);
    row.getCell(1).value = q.index;
    row.getCell(2).value = q.query;
    row.getCell(3).value = q.cluster;
    row.getCell(4).value = q.topic;
    row.getCell(5).value = q.queryFormat;
    row.getCell(6).value = q.relevance;
    row.getCell(7).value = {
      formula: `IF(F${r}="Высокая","P1",IF(F${r}="Средняя","P2",IF(F${r}="Низкая","P3","Исключить")))`,
      result: q.priority,
    };
    row.getCell(8).value = q.frequency;
    row.getCell(9).value = q.brandStatus;
    row.getCell(10).value = q.domainCitations;
    row.getCell(11).value = [(q.raw.origins || []).join(' + '), q.raw.measuredAt].filter(Boolean).join(', ') || '—';
    row.getCell(12).value = (q.raw.ownUrls || []).join('\n') || (q.raw.hasAnswer ? 'Нет — сайт не цитируется' : '—');
    row.getCell(13).value = discrepancyLabel(q) || '—';
    row.getCell(14).value = q.comment;
    styleDataRow(row, 14, [8, 9, 10, 11, 12]);
    if ((discrepancyLabel(q) || '').startsWith('Бренд есть')) row.getCell(13).font = { name: 'Arial', size: 10, bold: true, color: { argb: WARN_AMBER } };
    row.getCell(1).alignment = { horizontal: 'center', vertical: 'top' };
    row.getCell(7).alignment = { horizontal: 'center', vertical: 'top' };
    row.getCell(8).numFmt = '#,##0';
    row.getCell(8).alignment = { horizontal: 'right', vertical: 'top' };
    row.getCell(9).alignment = { horizontal: 'center', vertical: 'top' };
    row.getCell(10).numFmt = '#,##0';
    row.getCell(10).alignment = { horizontal: 'right', vertical: 'top' };
  });

  // =========================================================================
  // 5. Кластеры
  // =========================================================================
  const wsCl = wb.addWorksheet('Кластеры', { properties: { tabColor: { argb: TEAL } } });
  wsCl.columns = [
    { width: 32 }, { width: 12 }, { width: 12 }, { width: 12 },
    { width: 12 }, { width: 12 }, { width: 14 }, { width: 58 },
  ];
  styleTitle(
    wsCl,
    'Кластеры запросов',
    'Кластер — группа запросов об одном и том же. Все цифры считаются формулами по вкладке «Запросы» и обновятся, если вы измените кластер или релевантность.',
    'H',
  );
  wsCl.getRow(4).values = ['Кластер', 'Запросов', 'Доля, %', 'Высокая', 'Средняя', 'Низкая', 'Вне профиля', 'Что делать'];
  styleHeaderRow(wsCl.getRow(4), 8);

  report.clusters.forEach((c, idx) => {
    const r = cStart + idx;
    const row = wsCl.getRow(r);
    row.getCell(1).value = c.cluster;
    row.getCell(2).value = { formula: `COUNTIF(Запросы!$C$${qStart}:$C$${qEnd},A${r})`, result: c.count };
    row.getCell(3).value = { formula: `B${r}/$B$${cTotalRow}`, result: c.share };
    row.getCell(4).value = { formula: `COUNTIFS(Запросы!$C$${qStart}:$C$${qEnd},$A${r},Запросы!$F$${qStart}:$F$${qEnd},"Высокая")`, result: c.high };
    row.getCell(5).value = { formula: `COUNTIFS(Запросы!$C$${qStart}:$C$${qEnd},$A${r},Запросы!$F$${qStart}:$F$${qEnd},"Средняя")`, result: c.medium };
    row.getCell(6).value = { formula: `COUNTIFS(Запросы!$C$${qStart}:$C$${qEnd},$A${r},Запросы!$F$${qStart}:$F$${qEnd},"Низкая")`, result: c.low };
    row.getCell(7).value = { formula: `COUNTIFS(Запросы!$C$${qStart}:$C$${qEnd},$A${r},Запросы!$F$${qStart}:$F$${qEnd},"Вне профиля")`, result: c.outOfProfile };
    row.getCell(8).value = c.whatToDo;
    styleDataRow(row, 8);
    row.getCell(1).font = { name: 'Arial', size: 10, bold: true, color: { argb: BLACK } };
    row.getCell(3).numFmt = '0%';
    [2, 4, 5, 6, 7].forEach((col) => {
      row.getCell(col).numFmt = '#,##0';
      row.getCell(col).alignment = { horizontal: 'right', vertical: 'top' };
    });
    row.getCell(3).alignment = { horizontal: 'right', vertical: 'top' };
    row.height = 30;
  });

  const clTot = wsCl.getRow(cTotalRow);
  clTot.getCell(1).value = 'Итого';
  clTot.getCell(2).value = { formula: `SUM(B${cStart}:B${cEnd})`, result: report.summary.totalQueries };
  clTot.getCell(3).value = { formula: `SUM(C${cStart}:C${cEnd})`, result: 1 };
  clTot.getCell(4).value = { formula: `SUM(D${cStart}:D${cEnd})`, result: report.clusters.reduce((s, x) => s + x.high, 0) };
  clTot.getCell(5).value = { formula: `SUM(E${cStart}:E${cEnd})`, result: report.clusters.reduce((s, x) => s + x.medium, 0) };
  clTot.getCell(6).value = { formula: `SUM(F${cStart}:F${cEnd})`, result: report.clusters.reduce((s, x) => s + x.low, 0) };
  clTot.getCell(7).value = { formula: `SUM(G${cStart}:G${cEnd})`, result: report.clusters.reduce((s, x) => s + x.outOfProfile, 0) };
  clTot.getCell(8).value = '';
  styleTotalRow(clTot, 8);
  clTot.getCell(3).numFmt = '0%';
  [2, 4, 5, 6, 7].forEach((col) => { clTot.getCell(col).numFmt = '#,##0'; clTot.getCell(col).alignment = { horizontal: 'right', vertical: 'middle' }; });
  clTot.getCell(3).alignment = { horizontal: 'right', vertical: 'middle' };

  // Embed cluster horizontal bar chart in browser environment
  if (typeof document !== 'undefined' && report.clusters.length > 0) {
    try {
      const chartBytes = await renderHBarChartPng(
        report.clusters.map((c) => ({
          label: c.cluster,
          value: c.count,
          color: c.cluster.toLowerCase().includes('вне профиля') ? '#9CA3AF' : '#2E7D8C',
        })),
        { title: 'Запросов по кластерам', width: 780 },
      );
      const imgId = wb.addImage({ buffer: chartBytes.buffer as ArrayBuffer, extension: 'png' });
      const chartH = Math.min(420, 70 + report.clusters.length * 28);
      wsCl.addImage(imgId, {
        tl: { col: 0, row: cTotalRow + 1 },
        ext: { width: 680, height: chartH },
      });
    } catch {
      // Skip image embedding if canvas unavailable
    }
  }

  // =========================================================================
  // 6. Темы и страницы
  // =========================================================================
  const wsTop = wb.addWorksheet('Темы и страницы', { properties: { tabColor: { argb: TEAL } } });
  wsTop.columns = [
    { width: 38 }, { width: 28 }, { width: 15 }, { width: 13 },
    { width: 12 }, { width: 18 }, { width: 24 }, { width: 48 }, { width: 36 },
  ];
  styleTitle(
    wsTop,
    'Темы и страницы-цели',
    `Главная мысль: ${report.summary.totalQueries} запросов не требуют ${report.summary.totalQueries} страниц. Словоформы и близкие формулировки закрываются одной страницей на тему. Колонка «Запросов» считается формулой.`,
    'I',
  );
  wsTop.getRow(4).values = [
    'Тема / страница-цель', 'Кластер', 'Релевантность', 'Приоритет',
    'Запросов', hasMkb ? 'Из них с кодом МКБ' : 'Из них справочных',
    'Тип материала', 'Что обязательно включить', 'Разметка Schema.org',
  ];
  styleHeaderRow(wsTop.getRow(4), 9);
  wsTop.views = [{ state: 'frozen', xSplit: 1, ySplit: 4 }];
  wsTop.autoFilter = `A4:I${tEnd}`;

  report.topics.forEach((t, idx) => {
    const r = tStart + idx;
    const row = wsTop.getRow(r);
    const refColFormula = hasMkb
      ? `COUNTIFS(Запросы!$D$${qStart}:$D$${qEnd},A${r},Запросы!$E$${qStart}:$E$${qEnd},"Код МКБ-10")`
      : `COUNTIFS(Запросы!$D$${qStart}:$D$${qEnd},A${r},Запросы!$E$${qStart}:$E$${qEnd},"*справк*")+COUNTIFS(Запросы!$D$${qStart}:$D$${qEnd},A${r},Запросы!$E$${qStart}:$E$${qEnd},"*определен*")+COUNTIFS(Запросы!$D$${qStart}:$D$${qEnd},A${r},Запросы!$E$${qStart}:$E$${qEnd},"*Где находится*")`;

    row.getCell(1).value = t.topic;
    row.getCell(2).value = t.cluster;
    row.getCell(3).value = t.relevance;
    row.getCell(4).value = {
      formula: `IF(C${r}="Высокая","P1",IF(C${r}="Средняя","P2",IF(C${r}="Низкая","P3","Исключить")))`,
      result: t.priority,
    };
    row.getCell(5).value = { formula: `COUNTIF(Запросы!$D$${qStart}:$D$${qEnd},A${r})`, result: t.count };
    row.getCell(6).value = { formula: refColFormula, result: t.referenceCount };
    row.getCell(7).value = t.materialType;
    row.getCell(8).value = t.mustInclude;
    row.getCell(9).value = t.schemaOrg;
    styleDataRow(row, 9);
    row.getCell(4).alignment = { horizontal: 'center', vertical: 'top' };
    row.getCell(5).numFmt = '#,##0';
    row.getCell(5).alignment = { horizontal: 'right', vertical: 'top' };
    row.getCell(6).numFmt = '#,##0';
    row.getCell(6).alignment = { horizontal: 'right', vertical: 'top' };
    row.height = 32;
  });

  const topTot = wsTop.getRow(tTotalRow);
  topTot.getCell(1).value = 'Итого';
  topTot.getCell(5).value = { formula: `SUM(E${tStart}:E${tEnd})`, result: report.summary.totalQueries };
  topTot.getCell(6).value = { formula: `SUM(F${tStart}:F${tEnd})`, result: report.summary.referenceCount };
  styleTotalRow(topTot, 9);
  topTot.getCell(5).numFmt = '#,##0';
  topTot.getCell(6).numFmt = '#,##0';

  const noteRow = tTotalRow + 2;
  wsTop.mergeCells(`A${noteRow}:I${noteRow}`);
  wsTop.getCell(`A${noteRow}`).value = `Примечание: страницы, которые на сайте ${report.domain} уже есть, нужно не создавать заново, а усиливать после сопоставления с текущей структурой сайта.`;
  wsTop.getCell(`A${noteRow}`).font = { name: 'Arial', size: 10, italic: true, color: { argb: SUBTITLE } };

  // =========================================================================
  // 7. План работ
  // =========================================================================
  const wsPlan = wb.addWorksheet('План работ', { properties: { tabColor: { argb: TEAL } } });
  wsPlan.columns = [
    { width: 24 }, { width: 48 }, { width: 34 }, { width: 16 }, { width: 14 }, { width: 36 }, { width: 14 },
  ];
  styleTitle(
    wsPlan,
    'План работ',
    'Порядок важен: сначала честный замер и чистка семантики, затем техническая база для ИИ-поиска, потом приоритетный контент и внешние упоминания.',
    'G',
  );
  wsPlan.getRow(4).values = ['Этап', 'Что делаем', 'Результат', 'Срок', 'Приоритет', 'Как измерим', 'Статус'];
  styleHeaderRow(wsPlan.getRow(4), 7);

  report.actionPlan.forEach((st, i) => {
    const r = 5 + i;
    const row = wsPlan.getRow(r);
    row.values = [st.stage, st.task, st.result, st.timeline, st.priority, st.metric, st.status];
    styleDataRow(row, 7);
    row.getCell(1).font = { name: 'Arial', size: 10, bold: true, color: { argb: BLACK } };
    row.getCell(5).alignment = { horizontal: 'center', vertical: 'top' };
    row.getCell(7).alignment = { horizontal: 'center', vertical: 'top' };
    row.height = 38;
  });

  if (!report.dataQuality.measurementReliable) {
    const pNote = 6 + report.actionPlan.length;
    wsPlan.mergeCells(`A${pNote}:G${pNote}`);
    wsPlan.getCell(`A${pNote}`).value = 'Целевые значения видимости задаём после корректного базового замера: сейчас точки отсчёта нет.';
    wsPlan.getCell(`A${pNote}`).font = { name: 'Arial', size: 10, italic: true, color: { argb: SUBTITLE } };
  }

  // =========================================================================
  // 8. Словарь
  // =========================================================================
  const wsGl = wb.addWorksheet('Словарь', { properties: { tabColor: { argb: TEAL } } });
  wsGl.columns = [{ width: 28 }, { width: 82 }];
  styleTitle(wsGl, 'Словарь терминов', 'Короткие пояснения без жаргона.', 'B');
  wsGl.getRow(4).values = ['Термин', 'Что это значит'];
  styleHeaderRow(wsGl.getRow(4), 2);

  report.glossary.forEach((g, i) => {
    const r = 5 + i;
    const row = wsGl.getRow(r);
    row.values = [g.term, g.meaning];
    styleDataRow(row, 2);
    row.getCell(1).font = { name: 'Arial', size: 10, bold: true, color: { argb: NAVY } };
    row.height = 24;
  });

  // =========================================================================
  // 9a. Расхождения между источниками (only when 2+ sources answered the same query)
  // =========================================================================
  if (discrepancies.length) {
    const ws = wb.addWorksheet('Расхождения', { properties: { tabColor: { argb: NAVY } } });
    ws.columns = [{ width: 6 }, { width: 44 }, { width: 28 }, { width: 14 }, { width: 34 }, { width: 34 }];
    styleTitle(ws, 'Расхождения между источниками замера',
      `Один и тот же запрос проверен в нескольких источниках (сравнимых запросов: ${comparable}). В ${discrepancies.length} из них бренд есть в одном ответе и отсутствует в другом — видимость по ним нестабильна, их нужно усиливать в первую очередь.`, 'F');
    ws.getRow(4).values = ['№', 'Запрос', 'Кластер', 'Частотность', 'Бренд упомянут (источник, дата)', 'Бренда нет (источник, дата)'];
    styleHeaderRow(ws.getRow(4), 6);
    ws.views = [{ state: 'frozen', ySplit: 4 }];
    ws.autoFilter = `A4:F${4 + discrepancies.length}`;
    discrepancies.forEach((d, i) => {
      const row = ws.getRow(5 + i);
      row.values = [d.index, d.query, d.cluster, d.frequency, d.withBrand.join(', '), d.withoutBrand.join(', ')];
      styleDataRow(row, 6, [4, 5, 6]);
      row.getCell(4).numFmt = '#,##0';
    });
  }

  // =========================================================================
  // 9b. Конкуренты в ответах по кластерам
  // =========================================================================
  if (clusterCompetitors.length) {
    const ws = wb.addWorksheet('Конкуренты в ответах', { properties: { tabColor: { argb: TEAL } } });
    ws.columns = [{ width: 32 }, { width: 34 }, { width: 18 }, { width: 18 }, { width: 14 }, { width: 22 }, { width: 30 }];
    styleTitle(ws, 'Кто занимает ответы Алисы по кластерам',
      'Для каждого кластера — до 5 сайтов, которые Алиса цитирует чаще всего (домен считается один раз на запрос). Если конкурент цитируется в большем числе запросов, чем наш сайт, он нас обходит.', 'G');
    const total = 4 + clusterCompetitors.length;
    ws.getRow(4).values = ['Кластер', 'Домен-источник', 'Запросов с цитатой (из выгрузки)', 'Запросов в кластере с источниками', 'Доля запросов', `Запросов с цитатой ${report.domain}`, 'Вывод'];
    styleHeaderRow(ws.getRow(4), 7);
    ws.views = [{ state: 'frozen', ySplit: 4 }];
    ws.autoFilter = `A4:G${total}`;
    clusterCompetitors.forEach((c, i) => {
      const r = 5 + i;
      const row = ws.getRow(r);
      row.getCell(1).value = c.cluster;
      row.getCell(2).value = c.domain;
      row.getCell(3).value = c.queries;
      row.getCell(4).value = c.clusterQueries;
      row.getCell(5).value = { formula: `IF(D${r}=0,0,C${r}/D${r})`, result: c.share };
      row.getCell(6).value = c.brandQueries;
      row.getCell(7).value = { formula: `IF(C${r}>F${r},"Обходит нас",IF(C${r}=F${r},"На равных","Мы впереди"))`, result: c.queries > c.brandQueries ? 'Обходит нас' : c.queries === c.brandQueries ? 'На равных' : 'Мы впереди' };
      styleDataRow(row, 7, [2, 3, 4, 6]);
      row.getCell(5).numFmt = '0%';
      if (c.queries > c.brandQueries) row.getCell(7).font = { name: 'Arial', size: 10, bold: true, color: { argb: DANGER_RED } };
    });
  }

  // =========================================================================
  // 9c. Наши страницы в ответах
  // =========================================================================
  if (hasSources) {
    const ws = wb.addWorksheet('Наши страницы', { properties: { tabColor: { argb: TEAL } } });
    ws.columns = [{ width: 56 }, { width: 14 }, { width: 18 }, { width: 34 }, { width: 56 }];
    styleTitle(ws, `Какие страницы ${report.domain} Алиса уже цитирует`,
      ownPages.length
        ? `Алиса ссылается на ${ownPages.length} страниц сайта. Эти страницы уже работают на видимость: их нужно поддерживать в актуальном состоянии и усиливать. Ниже — темы, где Алиса отвечает, но нашей страницы в источниках нет.`
        : 'В ответах Алисы нет ни одной ссылки на страницы сайта. Ниже — темы, под которые нужна страница, способная попасть в источники.', 'E');
    ws.getRow(4).values = ['Страница сайта (из выгрузки)', 'Запросов', 'Суммарная частотность', 'Кластеры', 'Примеры запросов'];
    styleHeaderRow(ws.getRow(4), 5);
    ws.views = [{ state: 'frozen', ySplit: 4 }];
    let r = 5;
    if (!ownPages.length) { ws.getRow(r).getCell(1).value = 'Нет цитируемых страниц'; r++; }
    for (const p of ownPages) {
      const row = ws.getRow(r++);
      row.values = [{ text: p.url, hyperlink: p.url } as any, p.queries, p.frequency, p.clusters.join(', '), p.sampleQueries.join('; ')];
      styleDataRow(row, 5, [1]);
      row.getCell(3).numFmt = '#,##0';
    }
    r++;
    styleSectionHeading(ws.getCell(`A${r}`), 'Темы, где Алиса отвечает, но наш сайт не цитирует');
    r++;
    ws.getRow(r).values = ['Тема / страница-цель', 'Запросов', 'Суммарная частотность', 'Кластер', 'Что сделать'];
    styleHeaderRow(ws.getRow(r), 5);
    r++;
    if (!uncoveredTopics.length) { ws.getRow(r).getCell(1).value = 'Таких тем нет'; }
    for (const t of uncoveredTopics) {
      const row = ws.getRow(r++);
      row.values = [t.topic, t.queries, t.frequency, t.cluster, 'Создать или доработать страницу под тему, чтобы Алиса могла на неё сослаться'];
      styleDataRow(row, 5, [3]);
      row.getCell(3).numFmt = '#,##0';
    }
  }

  // =========================================================================
  // 9. Источники (only when the upload actually has cited domains)
  // =========================================================================
  if (hasSources) {
    const wsSrc = wb.addWorksheet('Источники', { properties: { tabColor: { argb: NAVY } } });
    wsSrc.columns = [{ width: 38 }, { width: 16 }, { width: 22 }];
    styleTitle(
      wsSrc,
      'Цитируемые источники в ответах Алисы',
      'Домены, на которые Алиса ссылается чаще всего по загруженным запросам (синим — данные из выгрузки).',
      'C',
    );
    wsSrc.getRow(4).values = ['Домен-источник', 'Цитирований', 'Принадлежность'];
    styleHeaderRow(wsSrc.getRow(4), 3);
    report.parsed.topDomains.forEach((d, i) => {
      const r = 5 + i;
      const row = wsSrc.getRow(r);
      row.values = [d.domain, d.count, d.isBrand ? 'Ваш сайт' : 'Конкурент / площадка'];
      styleDataRow(row, 3, [2]);
      if (d.isBrand) row.getCell(1).font = { name: 'Arial', size: 10, bold: true, color: { argb: OK_GREEN } };
      row.getCell(2).numFmt = '#,##0';
      row.getCell(2).alignment = { horizontal: 'right', vertical: 'top' };
    });
  }

  return await wb.xlsx.writeBuffer();
}

export function downloadBlobSafe(blob: Blob, filename: string) {
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 30_000);
}

export async function exportAliceReportXlsx(report: AliceReportModel, filename?: string) {
  const buffer = await buildAliceReportXlsxBuffer(report);
  const blob = new Blob([buffer], {
    type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
  });
  const safeDomain = report.domain.replace(/[^a-zA-Z0-9.-]+/g, '_');
  const name = filename || `Видимость_в_Алисе_${safeDomain}_${new Date().toISOString().slice(0, 10)}.xlsx`;
  downloadBlobSafe(blob, name);
}