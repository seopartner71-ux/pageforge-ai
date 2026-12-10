import * as XLSX from 'xlsx';
import type { ColumnMapping, FieldKey, ParsedFile, ReportKind, SheetPreview } from './types';

export const MAX_FILE_BYTES = 10 * 1024 * 1024;

// Синонимы заголовков. Сначала точное совпадение, потом вхождение.
const ALIASES: Record<FieldKey, string[]> = {
  query: ['запрос', 'поисковый запрос', 'query', 'search query', 'ключевое слово'],
  demand: ['спрос', 'demand', 'частотность'],
  pagesShown: ['показано страниц', 'страниц показано', 'pages shown'],
  impressions: ['всего показов', 'показы', 'показов', 'impressions', 'shows'],
  clicks: ['всего кликов', 'клики', 'кликов', 'clicks'],
  ctr: ['средний ctr по запросу', 'ctr', 'кликабельность'],
  position: ['средняя позиция урлов в выдачах', 'ср. позиция', 'средняя позиция', 'позиция', 'position', 'avg position'],
  urls: ['список страниц', 'ссылка', 'url', 'адрес страницы', 'страница', 'link'],
  productName: ['название', 'название товара', 'товар', 'наименование', 'product', 'name'],
  offerId: ['offer_id', 'offer id', 'id товара', 'идентификатор'],
  sku: ['артикул', 'sku', 'vendorcode'],
  price: ['цена', 'price'],
  priceFrom: ['диапазон ок-цены от', 'ок-цена от', 'цена от'],
  priceTo: ['диапазон ок-цены до', 'ок-цена до', 'цена до'],
  priceBadge: ['значок', 'badge', 'статус цены'],
  category: ['категория', 'category'],
  sub1: ['подкатегория 1'], sub2: ['подкатегория 2'], sub3: ['подкатегория 3'], sub4: ['подкатегория 4'],
  medianImpressions: ['медиана показов'],
  medianClicks: ['медиана кликов'],
  medianCtr: ['медиана ctr'],
  medianPosition: ['медиана ср. позиции', 'медиана позиции'],
  offers: ['количество предложений', 'предложений', 'offers'],
};

const norm = (s: unknown) => String(s ?? '').toLowerCase().replace(/\s+/g, ' ').trim();

export function autoMap(headers: string[]): ColumnMapping {
  const h = headers.map(norm);
  const used = new Set<number>();
  const map: ColumnMapping = {};
  // точные совпадения — сначала, чтобы «медиана показов» не забрала «показы»
  for (const pass of ['exact', 'contains'] as const) {
    for (const key of Object.keys(ALIASES) as FieldKey[]) {
      if (map[key] !== undefined) continue;
      for (const a of ALIASES[key]) {
        const idx = h.findIndex((x, i) => !used.has(i) && (pass === 'exact' ? x === a : x.includes(a) && !x.startsWith('медиана') === !a.startsWith('медиана')));
        if (idx >= 0) { map[key] = idx; used.add(idx); break; }
      }
    }
  }
  return map;
}

export function detectKind(map: ColumnMapping): ReportKind {
  if (map.priceFrom !== undefined || map.priceTo !== undefined || map.priceBadge !== undefined) return 'price_analysis';
  if (map.medianImpressions !== undefined || map.medianCtr !== undefined) return 'market_benchmark';
  if (map.impressions !== undefined && (map.query !== undefined || map.urls !== undefined || map.productName !== undefined)) return 'search_visibility';
  if (map.price !== undefined && (map.urls !== undefined || map.productName !== undefined)) return 'price_analysis';
  return 'unknown';
}

/** Какие поля обязательны для расчёта каждого типа отчёта. */
export const REQUIRED: Record<Exclude<ReportKind, 'unknown'>, FieldKey[][]> = {
  search_visibility: [['query', 'urls'], ['impressions']],
  price_analysis: [['productName', 'urls', 'offerId'], ['price']],
  market_benchmark: [['category'], ['impressions']],
};

export function missingRequired(kind: ReportKind, map: ColumnMapping): FieldKey[][] {
  if (kind === 'unknown') return [];
  return REQUIRED[kind].filter((group) => !group.some((f) => map[f] !== undefined));
}

function decodeCsv(buf: ArrayBuffer): { text: string; encoding: string } {
  try {
    return { text: new TextDecoder('utf-8', { fatal: true }).decode(buf).replace(/^\uFEFF/, ''), encoding: 'UTF-8' };
  } catch {
    return { text: new TextDecoder('windows-1251').decode(buf), encoding: 'Windows-1251' };
  }
}

/** Ячейки вида =HYPERLINK("url","текст") → url (сами формулы не вычисляются и не исполняются). */
function unwrapHyperlinks(ws: XLSX.WorkSheet) {
  for (const addr of Object.keys(ws)) {
    if (addr[0] === '!') continue;
    const c = ws[addr] as XLSX.CellObject;
    const raw = typeof c.f === 'string' ? c.f : typeof c.v === 'string' ? c.v : '';
    const m = /^=?HYPERLINK\(\s*"([^"]+)"/i.exec(raw);
    if (m) { c.v = m[1]; c.t = 's'; delete c.f; }
    else if (c.l?.Target && (c.v === undefined || c.v === '')) { c.v = c.l.Target; c.t = 's'; }
  }
}

function findHeaderRow(aoa: unknown[][]): number {
  let best = 0, bestScore = -1;
  for (let i = 0; i < Math.min(15, aoa.length); i++) {
    const row = aoa[i] || [];
    const strs = row.filter((v) => typeof v === 'string' && v.trim()).length;
    const mapped = Object.keys(autoMap(row.map((v) => String(v ?? '')))).length;
    const score = mapped * 10 + strs;
    if (strs >= 1 && score > bestScore) { best = i; bestScore = score; }
  }
  return best;
}

export async function parseFile(file: File): Promise<ParsedFile> {
  const warnings: string[] = [];
  const ext = (file.name.split('.').pop() || '').toLowerCase();
  const format = ext === 'csv' ? 'csv' : ext === 'xls' ? 'xls' : 'xlsx';
  if (!['xlsx', 'xls', 'csv'].includes(ext)) throw new Error('Поддерживаются только файлы XLSX, XLS и CSV');
  if (file.size > MAX_FILE_BYTES) throw new Error('Файл больше 10 МБ');
  if (file.size === 0) throw new Error('Файл пустой');

  const buf = await file.arrayBuffer();
  let wb: XLSX.WorkBook;
  let encoding: string | undefined;
  try {
    if (format === 'csv') {
      const d = decodeCsv(buf);
      encoding = d.encoding;
      if (d.encoding !== 'UTF-8') warnings.push('CSV прочитан в кодировке Windows-1251. Проверьте, что кириллица отображается правильно.');
      if (d.text.includes('\uFFFD')) warnings.push('В CSV найдены нераспознанные символы — возможна ошибка кодировки.');
      wb = XLSX.read(d.text, { type: 'string', cellFormula: false });
    } else {
      // cellFormula: true только чтобы извлечь URL из HYPERLINK; макросы (bookVBA) не читаются.
      wb = XLSX.read(buf, { type: 'array', cellFormula: true, bookVBA: false, cellHTML: false });
    }
  } catch {
    throw new Error('Не удалось прочитать файл. Проверьте, что это корректная таблица Excel или CSV.');
  }

  let dataSheet: SheetPreview | null = null;
  let bestRows = -1;
  const sheets = wb.SheetNames.map((name) => {
    const ws = wb.Sheets[name];
    unwrapHyperlinks(ws);
    const aoa = XLSX.utils.sheet_to_json<unknown[]>(ws, { header: 1, defval: '', raw: true, blankrows: true });
    const nonEmpty = aoa.filter((r) => r.some((v) => String(v ?? '').trim() !== '')).length;
    const hasData = nonEmpty >= 2;
    if (hasData) {
      const headerRow = findHeaderRow(aoa);
      const headers = (aoa[headerRow] || []).map((v) => String(v ?? '').trim());
      const rows = aoa.slice(headerRow + 1);
      const score = Object.keys(autoMap(headers)).length * 100000 + rows.length;
      if (score > bestRows) { bestRows = score; dataSheet = { name, headerRow, headers, rows }; }
    }
    return { name, rowCount: Math.max(0, nonEmpty - 1), hasData };
  });

  if (!dataSheet) warnings.push('В файле не найдено листов с таблицей данных.');
  const mapping = dataSheet ? autoMap(dataSheet.headers) : {};
  const kind = detectKind(mapping);
  if (kind === 'unknown' && dataSheet) warnings.push('Тип выгрузки не распознан автоматически. Выберите тип и сопоставьте столбцы вручную.');
  return { fileName: file.name, size: file.size, format, encoding, sheets, dataSheet, kind, mapping, warnings };
}
