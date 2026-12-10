import ExcelJS from 'exceljs';
import type { Study } from './store';
import { CONFIDENCE_LABELS, FIELD_LABELS, KIND_LABELS, PRIORITY_LABELS, TASK_STATUS_LABELS, type FieldKey } from './types';

const HEAD = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FF1F2937' } } as const;

function sheet(wb: ExcelJS.Workbook, name: string, cols: { header: string; key: string; width?: number; fmt?: string }[], rows: Record<string, unknown>[]) {
  const ws = wb.addWorksheet(name);
  ws.columns = cols.map((c) => ({ header: c.header, key: c.key, width: c.width ?? 16, style: c.fmt ? { numFmt: c.fmt } : undefined }));
  ws.getRow(1).eachCell((c) => { c.font = { bold: true, color: { argb: 'FFFFFFFF' } }; c.fill = HEAD as any; c.alignment = { wrapText: true, vertical: 'middle' }; });
  rows.forEach((r) => ws.addRow(r));
  ws.views = [{ state: 'frozen', ySplit: 1 }];
  if (rows.length) ws.autoFilter = { from: { row: 1, column: 1 }, to: { row: 1, column: cols.length } };
  return ws;
}

export async function exportStudyXlsx(s: Study) {
  const wb = new ExcelJS.Workbook();
  wb.creator = 'Системное SEO';
  const m = s.metrics;
  const sum = wb.addWorksheet('Сводка');
  sum.columns = [{ width: 42 }, { width: 50 }];
  const kv: [string, unknown][] = [
    ['Исследование', s.title], ['Домен', s.domain], ['Период', s.period_label], ['Регионы', s.regions || '—'],
    ['Дата формирования', new Date(s.created_at).toLocaleDateString('ru-RU')], ['Подготовлено', 'Системное SEO'], ['', ''],
  ];
  if (m?.search) {
    const t = m.search.totals;
    kv.push(['— Видимость в Поиске —', ''], ['Запросов', t.queries], ['Показы', t.impressions ?? 'нет данных'], ['Клики', t.clicks ?? 'нет данных'],
      ['CTR (Σклики/Σпоказы)', t.ctr ?? 'нет данных'], ['Позиция, взвешенная по показам (оценка)', t.positionWeighted ?? 'нет данных'],
      ['Медиана позиций запросов', t.positionMedian ?? 'нет данных'], ['Уникальных страниц', t.uniquePages], ['Страниц с кликами', t.pagesWithClicks],
      ['Запросов без кликов', t.queriesWithoutClicks], ['', '']);
  }
  if (m?.price) {
    const t = m.price.totals;
    kv.push(['— Анализ цен —', ''], ['Товаров', t.offers], ['В рынке', t.inMarket], ['Выше рынка', t.above], ['Ниже рынка', t.below], ['Доля выше рынка', t.aboveShare ?? '—'], ['', '']);
  }
  kv.forEach(([k, v]) => {
    const r = sum.addRow([k, v]);
    if (typeof v === 'number' && v < 1 && /CTR|Доля/.test(k)) r.getCell(2).numFmt = '0.00%';
    if (String(k).startsWith('—')) r.font = { bold: true };
  });

  sheet(wb, 'Проблемы', [
    { header: 'Приоритет', key: 'p', width: 12 }, { header: 'Достоверность', key: 'c', width: 22 }, { header: 'Проблема', key: 't', width: 40 },
    { header: 'Описание', key: 'd', width: 60 }, { header: 'Показатели', key: 'e', width: 45 }, { header: 'Затронуто', key: 'a', width: 18 },
    { header: 'Причина', key: 'cause', width: 45 }, { header: 'Действия', key: 'act', width: 60 }, { header: 'Критерий проверки', key: 'k', width: 40 },
  ], s.issues.map((i) => ({ p: PRIORITY_LABELS[i.priority], c: CONFIDENCE_LABELS[i.confidence], t: i.title, d: i.description, e: i.evidence.map((x) => `${x.label}: ${x.value}`).join('\n'), a: `${i.affected} ${i.affectedUnit}`, cause: i.cause, act: i.actions.join('\n'), k: i.checkCriterion })));

  sheet(wb, 'План работ', [
    { header: '№', key: 'n', width: 5 }, { header: 'Задача', key: 't', width: 40 }, { header: 'Приоритет', key: 'p', width: 12 }, { header: 'Статус', key: 's', width: 16 },
    { header: 'Проблема', key: 'pr', width: 50 }, { header: 'Обоснование', key: 'r', width: 45 }, { header: 'Затрагивает', key: 'sc', width: 40 },
    { header: 'Действия', key: 'a', width: 60 }, { header: 'Ожидаемый результат', key: 'e', width: 35 }, { header: 'Критерий', key: 'k', width: 35 }, { header: 'Срок', key: 'd', width: 12 },
  ], s.tasks.map((t, i) => ({ n: i + 1, t: t.title, p: PRIORITY_LABELS[t.priority], s: TASK_STATUS_LABELS[t.status], pr: t.problem, r: t.rationale, sc: t.scope, a: t.actions.join('\n'), e: t.expected, k: t.criterion, d: t.deadline })));

  if (m?.search) {
    sheet(wb, 'Запросы', [
      { header: 'Запрос', key: 'q', width: 45 }, { header: 'Спрос', key: 'd', width: 9 }, { header: 'Показы', key: 'i', width: 9 }, { header: 'Клики', key: 'c', width: 8 },
      { header: 'CTR', key: 'ctr', width: 9, fmt: '0.00%' }, { header: 'Позиция', key: 'pos', width: 9 }, { header: 'Страниц', key: 'ps', width: 9 }, { header: 'URL', key: 'u', width: 60 },
    ], m.search.queries.map((q) => ({ q: q.query, d: q.demand, i: q.impressions, c: q.clicks, ctr: q.ctr, pos: q.position, ps: q.pagesShown, u: q.urls.join('\n') })));
    sheet(wb, 'Страницы', [
      { header: 'URL', key: 'u', width: 60 }, { header: 'Группа URL', key: 'g', width: 24 }, { header: 'Запросов', key: 'q', width: 10 },
      { header: 'Показы*', key: 'i', width: 10 }, { header: 'Клики*', key: 'c', width: 9 }, { header: 'CTR*', key: 'ctr', width: 9, fmt: '0.00%' }, { header: 'Позиция*', key: 'pos', width: 10 },
    ], m.search.pages.map((p) => ({ u: p.url, g: p.group, q: p.queries, i: p.impressions, c: p.clicks, ctr: p.ctr, pos: p.position })));
    sheet(wb, 'Группы URL', [
      { header: 'Группа URL', key: 'g', width: 30 }, { header: 'Страниц', key: 'p', width: 10 }, { header: 'Показы*', key: 'i', width: 10 }, { header: 'Клики*', key: 'c', width: 10 }, { header: 'CTR*', key: 'ctr', width: 10, fmt: '0.00%' },
    ], m.search.groups.map((g) => ({ g: g.key, p: g.pages, i: g.impressions, c: g.clicks, ctr: g.ctr })));
  }
  if (m?.price) {
    sheet(wb, 'Цены выше рынка', [
      { header: 'Товар', key: 'n', width: 45 }, { header: 'URL', key: 'u', width: 50 }, { header: 'offer_id', key: 'o', width: 12 }, { header: 'Цена', key: 'p', width: 10 },
      { header: 'ОК от', key: 'f', width: 10 }, { header: 'ОК до', key: 't', width: 10 }, { header: 'Превышение', key: 'x', width: 12, fmt: '0.0%' },
    ], m.price.above.map((a) => ({ n: a.name, u: a.url, o: a.offerId, p: a.price, f: a.from, t: a.to, x: a.overPct })));
  }
  if (m?.market) {
    sheet(wb, 'Категории рынка', [
      { header: 'Категория', key: 'n', width: 60 }, { header: 'Показы', key: 'i', width: 10 }, { header: 'Медиана показов', key: 'mi', width: 12 },
      { header: 'Клики', key: 'c', width: 8 }, { header: 'CTR', key: 'ctr', width: 9, fmt: '0.00%' }, { header: 'Медиана CTR', key: 'mctr', width: 11, fmt: '0.00%' },
      { header: 'Позиция', key: 'p', width: 9 }, { header: 'Медиана позиции', key: 'mp', width: 12 },
    ], m.market.categories.map((c) => ({ n: c.name, i: c.impressions, mi: c.mImpressions, c: c.clicks, ctr: c.ctr, mctr: c.mCtr, p: c.position, mp: c.mPosition })));
  }
  sheet(wb, 'Качество данных', [
    { header: 'Выгрузка', key: 'k', width: 22 }, { header: 'Файл', key: 'f', width: 50 }, { header: 'Строк', key: 'r', width: 8 }, { header: 'Пустых', key: 'e', width: 8 },
    { header: 'Дублей', key: 'd', width: 8 }, { header: 'Некорр. URL', key: 'u', width: 10 }, { header: 'Некорр. чисел', key: 'n', width: 12 }, { header: 'Распознанные поля', key: 'm', width: 60 }, { header: 'Заметки', key: 'nt', width: 60 },
  ], s.sources.map((x) => ({
    k: KIND_LABELS[x.kind], f: x.fileName, r: x.quality.totalRows, e: x.quality.emptyRows, d: x.quality.duplicateRows, u: x.quality.invalidUrls,
    n: Object.values(x.quality.invalidNumbers).reduce((a, b) => a + (b || 0), 0),
    m: Object.keys(x.mapping).map((f) => FIELD_LABELS[f as FieldKey]).join(', '), nt: x.quality.notes.join('\n'),
  })));
  const note = wb.addWorksheet('Методология');
  note.columns = [{ width: 120 }];
  [
    'Все показатели рассчитаны программно по загруженным выгрузкам Яндекс Товаров; ИИ только интерпретирует готовые цифры.',
    'CTR = сумма кликов / сумма показов (взвешенный), а не среднее CTR строк.',
    'Позиция — оценка, взвешенная по показам; это не официальная средняя позиция Яндекса.',
    '* Показы и клики страниц учитываются только по запросам, где показана одна страница: показы запроса с несколькими страницами нельзя разделить.',
    'Группа URL — раздел адреса страницы (например /catalog/onix), а не категория Яндекса.',
    'Выводы о CTR при небольшом числе кликов (< 100) помечаются как аномалия или гипотеза.',
  ].forEach((t) => note.addRow([t]));
  const buf = await wb.xlsx.writeBuffer();
  const blob = new Blob([buf], { type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a'); a.href = url; a.download = `Товарная_видимость_${s.domain}_${s.period_label || ''}.xlsx`.replace(/\s+/g, '_'); a.click();
  setTimeout(() => URL.revokeObjectURL(url), 2000);
}
