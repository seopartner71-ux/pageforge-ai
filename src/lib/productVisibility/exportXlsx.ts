// Клиентский экспертный Excel по «Товарной видимости» — в формате отчёта «Видимость в Алисе»:
// паспорт и оглавление, резюме (выгрузка → формулы → выводы эксперта), проверки качества данных,
// живые формулы, синие значения из выгрузки, чёрные — расчёт и экспертная оценка, бренд «Системное SEO».
import ExcelJS from 'exceljs';
import type { Study } from './store';
import { CONFIDENCE_LABELS, KIND_LABELS, PRIORITY_LABELS, TASK_STATUS_LABELS, type Issue } from './types';
import { QUERY_CLASS_LABELS } from './metrics';
import { renderHBarChartPng } from '../docx/charts';
import { buildTabInsights, type TabInsight } from './insights';

export const REPORT_BRAND = 'Системное SEO';
const NAVY = 'FF1F3A5F', TEAL = 'FF2E7D8C', SUBTITLE = 'FF555555', RAW_BLUE = 'FF0000FF', BLACK = 'FF000000', WHITE = 'FFFFFFFF';
const TOTAL_BG = 'FFEAF1F6', RED = 'FF9C0006', GREEN = 'FF047857', AMBER = 'FF92400E', BORDER = 'FFD6DCE5';
const border: Partial<ExcelJS.Borders> = { top: { style: 'thin', color: { argb: BORDER } }, left: { style: 'thin', color: { argb: BORDER } }, bottom: { style: 'thin', color: { argb: BORDER } }, right: { style: 'thin', color: { argb: BORDER } } };

function title(ws: ExcelJS.Worksheet, t: string, sub: string, last: string) {
  ws.getCell('A1').value = t; ws.getCell('A1').font = { name: 'Arial', size: 14, bold: true, color: { argb: NAVY } }; ws.getRow(1).height = 26;
  ws.mergeCells(`A2:${last}2`);
  const c = ws.getCell('A2'); c.value = sub; c.font = { name: 'Arial', size: 10, color: { argb: SUBTITLE } }; c.alignment = { wrapText: true, vertical: 'top' };
  ws.getRow(2).height = sub.length > 160 ? 44 : 30;
}
function analysis(ws: ExcelJS.Worksheet, ins: TabInsight | undefined, last: string) {
  if (!ins) return;
  ws.mergeCells(`A3:${last}3`);
  const c = ws.getCell('A3');
  const text = [`Как читать: ${ins.read}`, ...ins.findings.map((x) => `• ${x}`)].join('\n');
  c.value = text; c.font = { name: 'Arial', size: 10, color: { argb: BLACK } };
  c.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: TOTAL_BG } }; c.alignment = { wrapText: true, vertical: 'top' };
  ws.getRow(3).height = Math.min(400, 16 * (ins.findings.length + 1) + Math.ceil(text.length / 160) * 14 + 8);
}
function section(c: ExcelJS.Cell, t: string) { c.value = t; c.font = { name: 'Arial', size: 11, bold: true, color: { argb: TEAL } }; }
function header(row: ExcelJS.Row, vals: string[]) {
  row.values = vals; row.height = 30;
  for (let i = 1; i <= vals.length; i++) { const c = row.getCell(i); c.font = { name: 'Arial', size: 10, bold: true, color: { argb: WHITE } }; c.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: NAVY } }; c.alignment = { vertical: 'middle', wrapText: true }; c.border = border; }
}
function data(row: ExcelJS.Row, n: number, blue: number[] = []) {
  for (let i = 1; i <= n; i++) { const c = row.getCell(i); c.font = { name: 'Arial', size: 10, color: { argb: blue.includes(i) ? RAW_BLUE : BLACK } }; c.alignment = { vertical: 'top', wrapText: true }; c.border = border; }
}
function total(row: ExcelJS.Row, n: number) {
  for (let i = 1; i <= n; i++) { const c = row.getCell(i); c.font = { name: 'Arial', size: 10, bold: true }; c.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: TOTAL_BG } }; c.border = border; }
}
const f = (formula: string, result: unknown): ExcelJS.CellFormulaValue => ({ formula, result: (result ?? '') as any });
const nz = (v: number | null | undefined) => (v === null || v === undefined || Number.isNaN(v) ? null : v);
const pct = (v: number | null | undefined, d = 1) => (v === null || v === undefined ? 'нет данных' : `${(v * 100).toFixed(d).replace('.', ',')}%`);
const confColor = (i: Issue) => (i.confidence === 'confirmed' ? RED : i.confidence === 'anomaly' ? AMBER : SUBTITLE);

type Status = 'ok' | 'warn' | 'fail';
export interface QualityCheck { num: number; check: string; observed: string; conclusion: string; action: string; status: Status }

/** Проверки достоверности замера — только по фактам выгрузок, без допущений. */
export function buildQualityChecks(s: Study): QualityCheck[] {
  const m = s.metrics; const out: QualityCheck[] = [];
  const add = (check: string, observed: string, status: Status, conclusion: string, action: string) => out.push({ num: out.length + 1, check, observed, conclusion, action, status });
  const kinds = new Set(s.sources.map((x) => x.kind));
  const missing = (['search_visibility', 'price_analysis', 'market_benchmark'] as const).filter((k) => !kinds.has(k)).map((k) => KIND_LABELS[k]);
  add('Полнота набора выгрузок', `Загружено: ${s.sources.map((x) => KIND_LABELS[x.kind]).join(', ') || 'ничего'}`, !kinds.has('search_visibility') ? 'fail' : missing.length ? 'warn' : 'ok',
    !kinds.has('search_visibility') ? 'Нет основной выгрузки «Видимость в Поиске» — выводы о видимости невозможны' : missing.length ? `Нет: ${missing.join(', ')}. Связанные блоки не показываются` : 'Все три выгрузки на месте',
    missing.length ? `Выгрузить в Яндекс Товарах: ${missing.join(', ')} за тот же период и регионы` : '—');
  const empty = s.sources.reduce((a, x) => a + x.quality.emptyRows, 0), dup = s.sources.reduce((a, x) => a + x.quality.duplicateRows, 0);
  add('Пустые строки и дубли', `Пустых: ${empty}, дублей: ${dup}`, dup > 0 ? 'warn' : 'ok', dup > 0 ? 'Дубли исключены из расчёта, итог по ним не завышен' : 'Пустые строки отброшены, дублей нет', '—');
  const badNum = s.sources.reduce((a, x) => a + Object.values(x.quality.invalidNumbers).reduce((p, v) => p + (v || 0), 0), 0);
  const badUrl = s.sources.reduce((a, x) => a + x.quality.invalidUrls, 0);
  add('Корректность чисел и адресов', `Некорректных чисел: ${badNum}, некорректных URL: ${badUrl}`, badNum + badUrl > 0 ? 'warn' : 'ok',
    badNum + badUrl > 0 ? 'Некорректные значения не участвуют в расчётах и не заменяются нулями' : 'Все числа и адреса распознаны', badNum + badUrl > 0 ? 'Проверить исходную выгрузку, при необходимости выгрузить заново' : '—');
  if (m?.search) {
    const t = m.search.totals;
    add('Наличие показов, кликов и позиций', `Показы: ${m.search.available.impressions ? 'есть' : 'нет'}, клики: ${m.search.available.clicks ? 'есть' : 'нет'}, позиции: ${m.search.available.position ? 'есть' : 'нет'}`,
      m.search.available.impressions && m.search.available.clicks ? 'ok' : 'fail',
      m.search.available.impressions && m.search.available.clicks ? 'CTR считается как Σклики / Σпоказы' : 'CTR не рассчитывается — в выгрузке нет нужных столбцов («нет данных», а не 0%)', '—');
    const clicks = t.clicks ?? 0;
    add('Статистическая значимость', `Кликов за период: ${t.clicks ?? 'нет данных'}, показов: ${t.impressions ?? 'нет данных'}`, clicks < 100 ? 'warn' : 'ok',
      clicks < 100 ? 'Кликов меньше 100: выводы о CTR — аномалии и гипотезы, а не подтверждённые факты' : 'Объём кликов достаточен для выводов о CTR',
      clicks < 100 ? 'Повторить замер за более длинный период (30–90 дней)' : '—');
    add('Разделение показов между страницами', `Запросов, где показано несколько страниц: ${t.multiPageQueries} из ${t.queries}`, t.multiPageQueries > t.queries * 0.3 ? 'warn' : 'ok',
      'Показы и клики страниц считаются только по запросам с одной страницей — такие запросы нельзя честно поделить', '—');
  }
  if (m?.cross) add('Сопоставление цен и видимости по URL', `Совпало адресов: ${m.cross.matchedAny}`, m.cross.matchedAny === 0 ? 'warn' : 'ok',
    m.cross.slashMismatch ? 'Адреса в выгрузках различаются форматом — сопоставление сделано без учёта слеша и www' : m.cross.matchedAny === 0 ? 'Пересечений нет: связь «цена → клики» не оценивается' : 'Связь цены и кликов оценивается только по реальным совпадениям URL', '—');
  return out;
}

export function overallStatus(c: QualityCheck[]): Status { return c.some((x) => x.status === 'fail') ? 'fail' : c.some((x) => x.status === 'warn') ? 'warn' : 'ok'; }

export async function buildStudyXlsxBuffer(s: Study): Promise<ArrayBuffer> {
  const wb = new ExcelJS.Workbook(); wb.creator = REPORT_BRAND; wb.company = REPORT_BRAND; wb.created = new Date();
  const m = s.metrics, sr = m?.search ?? null, pr = m?.price ?? null, mk = m?.market ?? null;
  const date = new Date(s.created_at).toLocaleDateString('ru-RU');
  const ins = buildTabInsights(s);
  const checks = buildQualityChecks(s), st = overallStatus(checks);
  const qs = sr?.queries ?? [], qS = 5, qE = qS + Math.max(qs.length, 1) - 1;
  const tabs: [string, string][] = [
    ['Резюме', 'Главные цифры: что в выгрузке, что посчитали формулами, выводы эксперта'],
    ['Качество данных', 'Можно ли доверять замеру: проверки и вердикт'],
    ['Проблемы', 'Найденные проблемы и точки роста с достоверностью и приоритетом'],
    ...(sr ? [['Запросы', 'Все запросы с показами, кликами, CTR (формула) и позицией'], ['Типы запросов', 'Сводка по типам запросов и диапазонам позиций с графиком'], ['Страницы', 'Страницы и разделы сайта (группы URL)']] as [string, string][] : []),
    ...(pr ? [['Цены', 'Товары дороже рынка: превышение считается формулой']] as [string, string][] : []),
    ...(mk ? [['Рынок', 'Категории в сравнении с медианой рынка, индексы — формулами']] as [string, string][] : []),
    ['План работ', 'Что делаем, в каком порядке, как измерим результат'],
    ['Словарь', 'Термины простым языком'],
  ];

  // ===== О проекте
  const wa = wb.addWorksheet('О проекте', { properties: { tabColor: { argb: TEAL } } });
  wa.columns = [{ width: 28 }, { width: 30 }, { width: 30 }, { width: 30 }];
  title(wa, `Товарная видимость ${s.domain} в Яндекс Товарах`, `Экспертный разбор выгрузок от ${date} · Подготовлено: ${REPORT_BRAND}. На каждой вкладке есть пояснение, что здесь и как читать.`, 'D');
  section(wa.getCell('A3'), 'Паспорт');
  const caveat = st === 'fail' ? 'В выгрузках нет данных, без которых часть выводов невозможна. Подробности — на вкладке «Качество данных».'
    : st === 'warn' ? 'Есть ограничения по объёму или полноте данных — часть выводов помечена как гипотезы. См. «Качество данных».' : 'Данные полные, выводы опираются на подтверждённые цифры.';
  const passport: [string, string][] = [
    ['Клиент / сайт', s.domain], ['Подготовил', REPORT_BRAND], ['Период', s.period_label || '—'], ['Регионы', s.regions || 'не указаны'],
    ['Источники данных', s.sources.map((x) => `«${KIND_LABELS[x.kind]}» — ${x.fileName}`).join('\n') || '—'],
    ['Главная оговорка', caveat],
    ['Что мы сделали', 'Пересчитали все показатели из выгрузок (CTR = Σклики / Σпоказы, позиция взвешена по показам), нашли проблемы и точки роста, разделили их на подтверждённые, аномалии и гипотезы, составили план работ.'],
    ...(s.specialist_comment ? [['Комментарий специалиста', s.specialist_comment]] as [string, string][] : []),
  ];
  passport.forEach(([k, v], i) => {
    const r = 4 + i; wa.mergeCells(`B${r}:D${r}`);
    wa.getCell(`A${r}`).value = k; wa.getCell(`A${r}`).font = { name: 'Arial', size: 10, bold: true, color: { argb: NAVY } };
    const c = wa.getCell(`B${r}`); c.value = v; c.font = { name: 'Arial', size: 10 }; c.alignment = { wrapText: true, vertical: 'top' };
    wa.getRow(r).height = Math.max(22, (v.split('\n').length + Math.floor(v.length / 100)) * 15);
  });
  let r0 = 5 + passport.length; section(wa.getCell(`A${r0}`), 'Оглавление');
  header(wa.getRow(r0 + 1), ['Вкладка', 'Что внутри']);
  tabs.forEach(([n, d], i) => { const row = wa.getRow(r0 + 2 + i); row.getCell(1).value = { text: n, hyperlink: `#'${n}'!A1` }; row.getCell(2).value = d; data(row, 2); wa.mergeCells(`B${r0 + 2 + i}:D${r0 + 2 + i}`); row.getCell(1).font = { name: 'Arial', size: 10, color: { argb: TEAL }, underline: true }; });
  r0 += 3 + tabs.length; section(wa.getCell(`A${r0}`), 'Как читать цвета');
  [['Синий текст', 'Значение взято из выгрузки Яндекс Товаров без изменений', RAW_BLUE], ['Чёрный текст', 'Наш расчёт (формулы) или экспертная оценка', BLACK],
    ['Красный', 'Подтверждённая проблема / проверка не пройдена', RED], ['Коричневый', 'Аналитическая аномалия / есть ограничение', AMBER], ['Зелёный', 'Проверка пройдена', GREEN]]
    .forEach(([k, v, col], i) => { const row = wa.getRow(r0 + 1 + i); row.getCell(1).value = k; row.getCell(2).value = v; data(row, 2); row.getCell(1).font = { name: 'Arial', size: 10, bold: true, color: { argb: col } }; wa.mergeCells(`B${r0 + 1 + i}:D${r0 + 1 + i}`); });

  // ===== Резюме
  const ws = wb.addWorksheet('Резюме', { properties: { tabColor: { argb: NAVY } } });
  ws.columns = [{ width: 46 }, { width: 18 }, { width: 70 }];
  title(ws, 'Резюме', 'Три блока: 1) что показала выгрузка, 2) что мы посчитали формулами (можно проверить в ячейках), 3) выводы эксперта.', 'C');
  analysis(ws, ins.summary, 'C');
  let r = 4; section(ws.getCell(`A${r}`), '1. Что показала выгрузка'); header(ws.getRow(++r), ['Показатель', 'Значение', 'Комментарий']);
  const raw: [string, unknown, string, string?][] = [];
  if (sr) raw.push(['Запросов в выгрузке', sr.totals.queries, 'Строки «Видимость в Поиске» после очистки'], ['Суммарный спрос', sr.totals.demand ?? 'нет данных', 'Из столбца «Спрос»'], ['Уникальных страниц в выдаче', sr.totals.uniquePages, 'Из столбца «Список страниц»']);
  if (pr) raw.push(['Товаров в «Анализе цен»', pr.totals.offers, 'С ценой и ОК-диапазоном'], ['Товаров без значка цены', pr.totals.withoutBadge, 'Значок не присвоен Яндексом']);
  if (mk) raw.push(['Категорий в «Показателях по рынку»', mk.categories.length, `Уровней вложенности: ${mk.maxLevel}`]);
  raw.forEach(([k, v, c]) => { const row = ws.getRow(++r); row.values = [k, v as any, c]; data(row, 3, [2]); row.getCell(2).font = { name: 'Arial', size: 10, bold: true, color: { argb: RAW_BLUE } }; row.getCell(2).numFmt = '#,##0'; row.getCell(2).alignment = { horizontal: 'right' }; });

  r += 2; section(ws.getCell(`A${r}`), '2. Что мы посчитали сами'); header(ws.getRow(++r), ['Показатель', 'Значение', 'Комментарий']);
  const calc: [string, ExcelJS.CellFormulaValue | string, string, string][] = [];
  const Q = (c: string) => `Запросы!$${c}$${qS}:$${c}$${qE}`;
  if (sr) {
    const t = sr.totals; const base = r + 1;
    calc.push(
      ['Показы', f(`SUM(${Q('E')})`, t.impressions), '#,##0', 'Сумма по всем запросам'],
      ['Клики', f(`SUM(${Q('F')})`, t.clicks), '#,##0', 'Сумма по всем запросам'],
      ['CTR (Σклики / Σпоказы)', t.ctr === null ? 'нет данных' : f(`IF(B${base}>0,B${base + 1}/B${base},"нет данных")`, t.ctr), '0.00%', 'Взвешенный CTR, а не среднее по строкам'],
      ['Позиция, взвешенная по показам', t.positionWeighted === null ? 'нет данных' : f(`SUMPRODUCT(${Q('H')},${Q('E')})/SUMIFS(${Q('E')},${Q('H')},"<>")`, t.positionWeighted), '0.0', 'Оценка, а не официальная средняя позиция Яндекса'],
      ['Запросов с показами, но без кликов', f(`COUNTIFS(${Q('E')},">0",${Q('F')},0)`, t.queriesWithoutClicks), '#,##0', 'Кандидаты на доработку сниппета, цены и карточки'],
      ['Доля показов без кликов', f(`IF(B${base}>0,SUMIFS(${Q('E')},${Q('F')},0)/B${base},"нет данных")`, t.impressions ? t.zeroClickImpressions / t.impressions : null), '0.0%', 'Какая часть показов не принесла ни одного перехода'],
      ['Запросов в ТОП-10', f(`COUNTIFS(${Q('H')},"<=10")`, qs.filter((q) => q.position !== null && q.position <= 10).length), '#,##0', 'Средняя позиция ≤ 10'],
      ['Запросов, где показано несколько страниц', f(`COUNTIF(${Q('I')},">1")`, t.multiPageQueries), '#,##0', 'Возможная конкуренция страниц сайта между собой'],
    );
  }
  if (pr) {
    const n = pr.above.length;
    calc.push(['Товаров дороже ОК-диапазона', f(n ? `COUNTA(Цены!$B$5:$B$${4 + n})` : '0', pr.totals.above), '#,##0', pr.above.length < pr.totals.above ? `В таблице первые ${n} по превышению из ${pr.totals.above}` : 'Цена выше верхней границы ОК-цены'],
      ['Доля товаров дороже рынка', pct(pr.totals.aboveShare), '@', `От ${pr.totals.offers} товаров с ценой и диапазоном`],
      ['Медианное превышение цены', n ? f(`MEDIAN(Цены!$H$5:$H$${4 + n})`, pr.totals.medianOverPct) : 'нет данных', '0.0%', 'Насколько типичный «дорогой» товар выше ОК-цены']);
  }
  if (m?.cross) calc.push(['Дорогих товаров с показами в поиске', String(m.cross.matchedOverpriced.length), '@', 'Совпадение по URL между «Анализом цен» и «Видимостью»']);
  calc.forEach(([k, v, fmt, c]) => { const row = ws.getRow(++r); row.getCell(1).value = k; row.getCell(2).value = v as any; row.getCell(3).value = c; data(row, 3); row.getCell(2).numFmt = fmt; row.getCell(2).alignment = { horizontal: 'right' }; });

  r += 2; section(ws.getCell(`A${r}`), '3. Выводы эксперта');
  const concl: string[] = [];
  const summ = s.report_settings?.editedClientSummary || s.ai?.client_summary || s.report_settings?.editedSummary || s.ai?.executive_summary;
  if (summ) concl.push(summ);
  (s.ai?.key_findings ?? []).forEach((k) => concl.push(k.text));
  (s.ai?.growth_points ?? []).forEach((k) => concl.push(`Точка роста: ${k.text}`));
  if (!s.ai) s.issues.slice(0, 6).forEach((i) => concl.push(`${i.title} (${CONFIDENCE_LABELS[i.confidence].toLowerCase()}): ${i.description}`));
  if (st !== 'ok') concl.push(`Ограничение замера: ${checks.filter((c) => c.status !== 'ok').map((c) => c.conclusion).join('; ')}.`);
  concl.forEach((t, i) => { const rr = r + 1 + i; ws.mergeCells(`A${rr}:C${rr}`); const c = ws.getCell(`A${rr}`); c.value = `${i + 1}. ${t}`; c.font = { name: 'Arial', size: 10 }; c.alignment = { wrapText: true, vertical: 'top' }; ws.getRow(rr).height = Math.max(22, Math.ceil(t.length / 120) * 15 + 6); });

  // ===== Качество данных
  const wd = wb.addWorksheet('Качество данных', { properties: { tabColor: { argb: TEAL } } });
  wd.columns = [{ width: 5 }, { width: 30 }, { width: 44 }, { width: 50 }, { width: 44 }];
  title(wd, 'Качество данных: можно ли доверять замеру', 'Перед выводами проверяем выгрузки. Отсутствующие показатели обозначаются «нет данных» и никогда не заменяются нулём.', 'E');
  analysis(wd, ins.quality, 'E');
  header(wd.getRow(4), ['№', 'Проверка', 'Что видим в выгрузке', 'Вывод', 'Что сделать']);
  checks.forEach((c, i) => { const row = wd.getRow(5 + i); row.values = [c.num, c.check, c.observed, c.conclusion, c.action]; data(row, 5); row.getCell(2).font = { name: 'Arial', size: 10, bold: true }; row.getCell(4).font = { name: 'Arial', size: 10, bold: c.status === 'fail', color: { argb: c.status === 'fail' ? RED : c.status === 'warn' ? AMBER : GREEN } }; row.height = 34; });
  const vr = 6 + checks.length; wd.mergeCells(`A${vr}:E${vr}`);
  const vc = wd.getCell(`A${vr}`); vc.value = `Вердикт: ${caveat}`; vc.font = { name: 'Arial', size: 10, bold: true, color: { argb: st === 'fail' ? RED : st === 'warn' ? AMBER : GREEN } }; vc.alignment = { wrapText: true }; wd.getRow(vr).height = 30;
  header(wd.getRow(vr + 2), ['', 'Выгрузка', 'Файл', 'Строк / пустых / дублей', 'Заметки']);
  s.sources.forEach((x, i) => { const row = wd.getRow(vr + 3 + i); row.values = ['', KIND_LABELS[x.kind], x.fileName, `${x.quality.totalRows} / ${x.quality.emptyRows} / ${x.quality.duplicateRows}`, x.quality.notes.join('\n') || '—']; data(row, 5, [4]); });

  // ===== Проблемы
  const wi = wb.addWorksheet('Проблемы', { properties: { tabColor: { argb: NAVY } } });
  wi.columns = [{ width: 5 }, { width: 36 }, { width: 13 }, { width: 24 }, { width: 55 }, { width: 40 }, { width: 16 }, { width: 40 }, { width: 55 }, { width: 38 }];
  title(wi, 'Проблемы и точки роста', 'Каждая проблема помечена достоверностью: подтверждённая проблема, аналитическая аномалия или гипотеза. Гипотеза не получает приоритет выше «Среднего», критический — только у подтверждённой.', 'J');
  analysis(wi, ins.issues, 'J');
  header(wi.getRow(4), ['№', 'Проблема', 'Приоритет', 'Достоверность', 'Описание', 'Цифры', 'Затронуто', 'Вероятная причина', 'Что сделать', 'Как проверим']);
  s.issues.forEach((i, k) => { const row = wi.getRow(5 + k); row.values = [k + 1, i.title, PRIORITY_LABELS[i.priority], CONFIDENCE_LABELS[i.confidence], i.description, i.evidence.map((e) => `${e.label}: ${e.value}`).join('\n'), `${i.affected} ${i.affectedUnit}`, i.cause, i.actions.map((a) => `• ${a}`).join('\n'), i.checkCriterion]; data(row, 10); row.getCell(2).font = { name: 'Arial', size: 10, bold: true }; row.getCell(4).font = { name: 'Arial', size: 10, bold: true, color: { argb: confColor(i) } }; });
  if (s.issues.length) { wi.autoFilter = `A4:J${4 + s.issues.length}`; }
  wi.views = [{ state: 'frozen', ySplit: 4 }];

  // ===== Запросы
  if (sr) {
    const wq = wb.addWorksheet('Запросы', { properties: { tabColor: { argb: NAVY } } });
    wq.columns = [{ width: 6 }, { width: 44 }, { width: 24 }, { width: 10 }, { width: 10 }, { width: 9 }, { width: 9 }, { width: 10 }, { width: 10 }, { width: 12 }, { width: 28 }, { width: 60 }];
    title(wq, 'Запросы', 'Синие столбцы — из выгрузки «Видимость в Поиске». CTR, диапазон позиции и комментарий считаются формулами. Пустая ячейка = нет данных, а не ноль.', 'L');
    analysis(wq, ins.queries, 'L');
    header(wq.getRow(4), ['№', 'Запрос', 'Тип запроса', 'Спрос', 'Показы', 'Клики', 'CTR', 'Позиция', 'Страниц', 'Диапазон позиции', 'Комментарий', 'Страницы в выдаче']);
    qs.forEach((q, i) => {
      const rr = qS + i, row = wq.getRow(rr);
      row.values = [i + 1, q.query, QUERY_CLASS_LABELS[q.cls], nz(q.demand), nz(q.impressions), nz(q.clicks), null, nz(q.position), nz(q.pagesShown), null, null, q.urls.join('\n')] as any;
      row.getCell(7).value = f(`IF(N(E${rr})>0,N(F${rr})/E${rr},"")`, q.ctr ?? '');
      row.getCell(10).value = f(`IF(H${rr}="","",IF(H${rr}<=3,"1–3",IF(H${rr}<=10,"4–10",IF(H${rr}<=20,"11–20",IF(H${rr}<=50,"21–50","50+")))))`, '');
      row.getCell(11).value = f(`IF(AND(N(E${rr})>0,N(F${rr})=0),"Показы без кликов",IF(N(I${rr})>1,"Несколько страниц в выдаче",""))`, '');
      data(row, 12, [4, 5, 6, 8, 9, 12]); row.getCell(7).numFmt = '0.00%'; row.getCell(8).numFmt = '0.0';
    });
    wq.views = [{ state: 'frozen', xSplit: 2, ySplit: 4 }]; wq.autoFilter = `A4:L${qE}`;
    const tr = wq.getRow(qE + 1);
    tr.getCell(2).value = 'Итого'; tr.getCell(4).value = f(`SUM(D${qS}:D${qE})`, sr.totals.demand); tr.getCell(5).value = f(`SUM(E${qS}:E${qE})`, sr.totals.impressions); tr.getCell(6).value = f(`SUM(F${qS}:F${qE})`, sr.totals.clicks); tr.getCell(7).value = f(`IF(E${qE + 1}>0,F${qE + 1}/E${qE + 1},"")`, sr.totals.ctr);
    total(tr, 12); tr.getCell(7).numFmt = '0.00%';

    // ===== Типы запросов + график
    const wt = wb.addWorksheet('Типы запросов', { properties: { tabColor: { argb: TEAL } } });
    wt.columns = [{ width: 36 }, { width: 12 }, { width: 12 }, { width: 12 }, { width: 12 }, { width: 14 }];
    title(wt, 'Типы запросов и позиции', 'Значения считаются формулами по вкладке «Запросы» — при правке типа запроса там сводка пересчитается.', 'F');
    analysis(wt, ins.classes, 'F');
    header(wt.getRow(4), ['Тип запроса', 'Запросов', 'Показы', 'Клики', 'CTR', 'Доля показов']);
    const cls = sr.classes.filter((c) => c.queries > 0);
    cls.forEach((c, i) => { const rr = 5 + i, row = wt.getRow(rr); row.getCell(1).value = c.label;
      row.getCell(2).value = f(`COUNTIF(${Q('C')},A${rr})`, c.queries); row.getCell(3).value = f(`SUMIFS(${Q('E')},${Q('C')},A${rr})`, c.impressions); row.getCell(4).value = f(`SUMIFS(${Q('F')},${Q('C')},A${rr})`, c.clicks);
      row.getCell(5).value = f(`IF(C${rr}>0,D${rr}/C${rr},"")`, c.ctr ?? ''); row.getCell(6).value = f(`IF(SUM(${Q('E')})>0,C${rr}/SUM(${Q('E')}),"")`, '');
      data(row, 6); row.getCell(5).numFmt = '0.00%'; row.getCell(6).numFmt = '0.0%'; });
    let br = 7 + cls.length; section(wt.getCell(`A${br - 1}`), 'Распределение по позициям'); header(wt.getRow(br), ['Диапазон позиции', 'Запросов', 'Показы', 'Клики', 'CTR', '']);
    sr.positionBuckets.forEach((b, i) => { const rr = br + 1 + i, row = wt.getRow(rr); row.getCell(1).value = b.label;
      row.getCell(2).value = f(`COUNTIF(Запросы!$J$${qS}:$J$${qE},A${rr})`, b.queries); row.getCell(3).value = f(`SUMIFS(${Q('E')},Запросы!$J$${qS}:$J$${qE},A${rr})`, b.impressions); row.getCell(4).value = f(`SUMIFS(${Q('F')},Запросы!$J$${qS}:$J$${qE},A${rr})`, b.clicks);
      row.getCell(5).value = f(`IF(C${rr}>0,D${rr}/C${rr},"")`, ''); data(row, 5); row.getCell(5).numFmt = '0.00%'; });
    br += sr.positionBuckets.length + 2;
    if (typeof document !== 'undefined') {
      try {
        const png = await renderHBarChartPng(sr.positionBuckets.map((b) => ({ label: `Позиции ${b.label}`, value: b.impressions, color: '#2E7D8C' })), { title: 'Показы по диапазонам позиций', width: 780 });
        wt.addImage(wb.addImage({ buffer: png.buffer as ArrayBuffer, extension: 'png' }), { tl: { col: 0, row: br }, ext: { width: 640, height: 230 } });
      } catch { /* canvas недоступен */ }
    }

    // ===== Страницы
    const wp = wb.addWorksheet('Страницы', { properties: { tabColor: { argb: NAVY } } });
    wp.columns = [{ width: 30 }, { width: 10 }, { width: 10 }, { width: 10 }, { width: 10 }, { width: 10 }, { width: 3 }, { width: 62 }, { width: 22 }, { width: 10 }, { width: 10 }, { width: 9 }, { width: 9 }, { width: 9 }];
    title(wp, 'Страницы и разделы сайта', 'Показы и клики приписываются странице только по запросам, где Яндекс показал одну страницу. Группа URL — раздел адреса, а не категория Яндекса.', 'N');
    analysis(wp, ins.pages, 'N');
    header(wp.getRow(4), ['Группа URL', 'Страниц', 'Запросов', 'Показы*', 'Клики*', 'CTR*']);
    sr.groups.forEach((g, i) => { const rr = 5 + i, row = wp.getRow(rr); row.values = [g.key, g.pages, g.queries, g.impressions, g.clicks]; row.getCell(6).value = f(`IF(D${rr}>0,E${rr}/D${rr},"")`, g.ctr ?? ''); data(row, 6); row.getCell(6).numFmt = '0.00%'; });
    const pg = wp.getRow(4); ['Страница', 'Группа URL', 'Запросов', 'Показы*', 'Клики*', 'CTR*', 'Позиция*'].forEach((h, i) => { pg.getCell(8 + i).value = h; });
    for (let c = 8; c <= 14; c++) { const cell = pg.getCell(c); cell.font = { name: 'Arial', size: 10, bold: true, color: { argb: WHITE } }; cell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: NAVY } }; cell.alignment = { wrapText: true, vertical: 'middle' }; cell.border = border; }
    sr.pages.forEach((p, i) => { const rr = 5 + i, row = wp.getRow(rr); row.getCell(8).value = p.url; row.getCell(9).value = p.group; row.getCell(10).value = p.queries; row.getCell(11).value = p.impressions; row.getCell(12).value = p.clicks; row.getCell(13).value = f(`IF(K${rr}>0,L${rr}/K${rr},"")`, p.ctr ?? ''); row.getCell(14).value = nz(p.position);
      for (let c = 8; c <= 14; c++) { const cell = row.getCell(c); cell.font = { name: 'Arial', size: 10, color: { argb: c === 8 ? RAW_BLUE : BLACK } }; cell.border = border; } row.getCell(13).numFmt = '0.00%'; row.getCell(14).numFmt = '0.0'; });
    wp.views = [{ state: 'frozen', ySplit: 4 }];
  }

  // ===== Цены
  if (pr) {
    const wc = wb.addWorksheet('Цены', { properties: { tabColor: { argb: NAVY } } });
    wc.columns = [{ width: 6 }, { width: 44 }, { width: 50 }, { width: 13 }, { width: 11 }, { width: 11 }, { width: 11 }, { width: 12 }, { width: 12 }, { width: 10 }];
    title(wc, 'Цены: товары дороже рынка', 'Синие столбцы — из «Анализа цен». Превышение = цена / верхняя граница ОК-цены − 1 (формула). Показы и клики — из «Видимости», только при точном совпадении URL.', 'J');
    analysis(wc, ins.prices, 'J');
    header(wc.getRow(4), ['№', 'Товар', 'URL', 'offer_id', 'Цена', 'ОК-цена от', 'ОК-цена до', 'Превышение', 'Показы в поиске', 'Клики']);
    const cross = new Map((m?.cross?.matchedOverpriced ?? []).map((x) => [x.url, x]));
    pr.above.forEach((a, i) => { const rr = 5 + i, row = wc.getRow(rr), c = a.url ? cross.get(a.url) : undefined;
      row.values = [i + 1, a.name, a.url ?? '', a.offerId ?? '', a.price, a.from, a.to, null, c ? c.impressions : null, c ? c.clicks : null] as any;
      row.getCell(8).value = f(`IF(G${rr}>0,E${rr}/G${rr}-1,"")`, a.overPct); data(row, 10, [2, 3, 4, 5, 6, 7]); row.getCell(8).numFmt = '0.0%'; [5, 6, 7].forEach((k) => (row.getCell(k).numFmt = '#,##0')); });
    if (pr.above.length) wc.autoFilter = `A4:J${4 + pr.above.length}`;
    wc.views = [{ state: 'frozen', xSplit: 2, ySplit: 4 }];
  }

  // ===== Рынок
  if (mk) {
    const wm = wb.addWorksheet('Рынок', { properties: { tabColor: { argb: TEAL } } });
    wm.columns = [{ width: 60 }, { width: 8 }, { width: 10 }, { width: 12 }, { width: 12 }, { width: 9 }, { width: 10 }, { width: 11 }, { width: 10 }, { width: 11 }, { width: 12 }];
    title(wm, 'Категории в сравнении с рынком', 'Синие — из «Показателей по рынку». Индекс показов = показы магазина / медиана рынка (1 = как у типичного конкурента). Разрыв позиции > 0 — магазин ниже медианы.', 'K');
    analysis(wm, ins.market, 'K');
    header(wm.getRow(4), ['Категория', 'Уровень', 'Показы', 'Медиана показов', 'Индекс показов', 'Клики', 'CTR', 'Медиана CTR', 'Позиция', 'Медиана позиции', 'Разрыв позиции']);
    mk.categories.forEach((c, i) => { const rr = 5 + i, row = wm.getRow(rr);
      row.values = [c.name, c.level, nz(c.impressions), nz(c.mImpressions), null, nz(c.clicks), nz(c.ctr), nz(c.mCtr), nz(c.position), nz(c.mPosition), null] as any;
      row.getCell(5).value = f(`IF(AND(ISNUMBER(C${rr}),N(D${rr})>0),C${rr}/D${rr},"")`, c.impressionsIndex ?? ''); row.getCell(11).value = f(`IF(AND(ISNUMBER(I${rr}),ISNUMBER(J${rr})),I${rr}-J${rr},"")`, c.positionGap ?? '');
      data(row, 11, [1, 3, 4, 6, 7, 8, 9, 10]); row.getCell(5).numFmt = '0.00'; row.getCell(7).numFmt = '0.00%'; row.getCell(8).numFmt = '0.00%'; row.getCell(9).numFmt = '0.0'; row.getCell(10).numFmt = '0.0'; row.getCell(11).numFmt = '+0.0;-0.0;0'; });
    if (mk.categories.length) wm.autoFilter = `A4:K${4 + mk.categories.length}`;
    wm.views = [{ state: 'frozen', xSplit: 1, ySplit: 4 }];
  }

  // ===== План работ
  const wpl = wb.addWorksheet('План работ', { properties: { tabColor: { argb: NAVY } } });
  wpl.columns = [{ width: 5 }, { width: 40 }, { width: 13 }, { width: 20 }, { width: 44 }, { width: 55 }, { width: 36 }, { width: 36 }, { width: 12 }];
  title(wpl, 'План работ', 'Задачи созданы только из найденных проблем. Порядок — по приоритету. Колонку «Статус» можно менять: сводка ниже пересчитается.', 'I');
  analysis(wpl, ins.plan, 'I');
  header(wpl.getRow(4), ['№', 'Задача', 'Приоритет', 'Статус', 'Зачем (проблема)', 'Что сделать', 'Ожидаемый результат', 'Как измерим', 'Срок']);
  s.tasks.forEach((t, i) => { const row = wpl.getRow(5 + i); row.values = [i + 1, t.title, PRIORITY_LABELS[t.priority], TASK_STATUS_LABELS[t.status], t.problem, t.actions.map((a) => `• ${a}`).join('\n'), t.expected, t.criterion, t.deadline]; data(row, 9); row.getCell(2).font = { name: 'Arial', size: 10, bold: true }; });
  const pE = 4 + Math.max(s.tasks.length, 1);
  if (s.tasks.length) wpl.autoFilter = `A4:I${pE}`;
  let sr0 = pE + 2; section(wpl.getCell(`B${sr0}`), 'Сводка по статусам');
  Object.values(TASK_STATUS_LABELS).forEach((l, i) => { const row = wpl.getRow(sr0 + 1 + i); row.getCell(2).value = l; row.getCell(3).value = f(`COUNTIF($D$5:$D$${pE},B${sr0 + 1 + i})`, s.tasks.filter((t) => TASK_STATUS_LABELS[t.status] === l).length); data(row, 3); });
  sr0 += 7; section(wpl.getCell(`B${sr0}`), 'Сводка по приоритетам');
  Object.values(PRIORITY_LABELS).forEach((l, i) => { const row = wpl.getRow(sr0 + 1 + i); row.getCell(2).value = l; row.getCell(3).value = f(`COUNTIF($C$5:$C$${pE},B${sr0 + 1 + i})`, s.tasks.filter((t) => PRIORITY_LABELS[t.priority] === l).length); data(row, 3); });
  wpl.views = [{ state: 'frozen', ySplit: 4 }];

  // ===== Словарь
  const wg = wb.addWorksheet('Словарь', { properties: { tabColor: { argb: TEAL } } });
  wg.columns = [{ width: 30 }, { width: 100 }];
  title(wg, 'Словарь', 'Термины, которые встречаются в отчёте, простым языком.', 'B');
  header(wg.getRow(4), ['Термин', 'Что значит']);
  [['Показы', 'Сколько раз товары магазина появлялись в выдаче Яндекс Товаров'], ['Клики', 'Сколько раз пользователи перешли на сайт из выдачи'],
    ['CTR', 'Доля кликов от показов. Считаем как сумма кликов / сумма показов, а не среднее по строкам'], ['Позиция (оценка)', 'Средняя позиция запросов, взвешенная по показам. Это оценка, а не официальная средняя позиция Яндекса'],
    ['ОК-цена', 'Диапазон цены, который Яндекс считает рыночным для товара. Цена выше верхней границы — «дороже рынка»'], ['Медиана рынка', 'Значение типичного конкурента в категории: половина магазинов выше, половина ниже'],
    ['Индекс показов', 'Показы магазина / медиана показов рынка. Меньше 1 — магазин виден хуже типичного конкурента'], ['Группа URL', 'Раздел сайта по адресу страницы (например /catalog/divany)'],
    ['Подтверждённая проблема', 'Вывод следует из цифр напрямую и достаточен по объёму данных'], ['Аналитическая аномалия', 'Цифры отклоняются от нормы, но данных мало или причина неочевидна'],
    ['Гипотеза', 'Возможная причина, которую нужно проверить отдельным замером'], ['Нет данных', 'Показателя нет в выгрузке. Это не то же самое, что ноль']]
    .forEach(([k, v], i) => { const row = wg.getRow(5 + i); row.values = [k, v]; data(row, 2); row.getCell(1).font = { name: 'Arial', size: 10, bold: true }; });

  // Колонтитулы с брендом
  wb.worksheets.forEach((w) => { w.headerFooter.oddFooter = `&L${REPORT_BRAND}&R${s.domain} · стр. &P из &N`; w.pageSetup = { orientation: 'landscape', fitToPage: true, fitToWidth: 1, fitToHeight: 0 }; });
  return (await wb.xlsx.writeBuffer()) as ArrayBuffer;
}

export async function exportStudyXlsx(s: Study) {
  const buf = await buildStudyXlsxBuffer(s);
  const blob = new Blob([buf], { type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a'); a.href = url;
  a.download = `Товарная_видимость_${s.domain}_${s.period_label || ''}_${REPORT_BRAND}.xlsx`.replace(/\s+/g, '_'); a.click();
  setTimeout(() => URL.revokeObjectURL(url), 2000);
}
