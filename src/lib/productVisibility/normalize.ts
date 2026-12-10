import type { ColumnMapping, FieldKey, MarketRow, PriceRow, QualityReport, SearchRow, SheetPreview } from './types';

/** Число из ячейки: "1 234,5", "0.93%", 12. Проценты → доля. null — пусто, NaN — некорректно. */
export function toNumber(v: unknown, opts: { percent?: boolean } = {}): number | null {
  if (v === null || v === undefined) return null;
  if (typeof v === 'number') return Number.isFinite(v) ? v : NaN;
  const s = String(v).trim();
  if (!s || s === '-' || s === '—') return null;
  const isPct = s.endsWith('%');
  const cleaned = s.replace(/%$/, '').replace(/[\s\u00A0]/g, '').replace(',', '.');
  if (!/^-?\d+(\.\d+)?$/.test(cleaned)) return NaN;
  const n = Number(cleaned);
  return isPct || opts.percent ? n / 100 : n;
}

export function normalizeUrl(u: string): string | null {
  const s = u.trim().replace(/^['"]+|['"]+$/g, '');
  if (!s) return null;
  try {
    const url = new URL(s);
    if (!/^https?:$/.test(url.protocol)) return null;
    return url.href;
  } catch { return null; }
}

/** Ключ для сопоставления URL между файлами: без протокола, www, слеша в конце и параметров. */
export function urlKey(u: string): string {
  try {
    const x = new URL(u);
    return (x.hostname.replace(/^www\./, '') + x.pathname.replace(/\/+$/, '')).toLowerCase();
  } catch { return u.toLowerCase(); }
}

function cell(row: unknown[], map: ColumnMapping, f: FieldKey): unknown {
  const i = map[f];
  return i === undefined ? undefined : row[i];
}

function emptyQuality(): QualityReport {
  return { totalRows: 0, emptyRows: 0, duplicateRows: 0, invalidNumbers: {}, missingValues: {}, invalidUrls: 0, urlSamples: [], notes: [] };
}

function num(row: unknown[], map: ColumnMapping, f: FieldKey, q: QualityReport, opts?: { percent?: boolean }): number | null {
  if (map[f] === undefined) return null;
  const n = toNumber(cell(row, map, f), opts);
  if (n === null) { q.missingValues[f] = (q.missingValues[f] || 0) + 1; return null; }
  if (Number.isNaN(n) || n < 0) { q.invalidNumbers[f] = (q.invalidNumbers[f] || 0) + 1; return null; }
  return n;
}

const isEmpty = (r: unknown[]) => !r || r.every((v) => String(v ?? '').trim() === '');

/** CTR в файле может быть долей (0.14) или процентами (14). Определяем по столбцу целиком. */
function ctrIsPercentScale(rows: unknown[][], idx: number | undefined): boolean {
  if (idx === undefined) return false;
  let max = 0;
  for (const r of rows) {
    const v = r[idx];
    if (typeof v === 'string' && v.trim().endsWith('%')) return false; // toNumber сам делит
    const n = toNumber(v);
    if (n !== null && !Number.isNaN(n)) max = Math.max(max, n);
  }
  return max > 1;
}

export function normalizeSearch(sheet: SheetPreview, map: ColumnMapping) {
  const q = emptyQuality();
  const rows: SearchRow[] = [];
  const seen = new Map<string, number>();
  const pct = ctrIsPercentScale(sheet.rows, map.ctr);
  for (const r of sheet.rows) {
    if (isEmpty(r)) { q.emptyRows++; continue; }
    q.totalRows++;
    const urls: string[] = [];
    const rawUrls = String(cell(r, map, 'urls') ?? '');
    for (const part of rawUrls.split(/[\r\n,;]+/)) {
      if (!part.trim()) continue;
      const u = normalizeUrl(part);
      if (u) urls.push(u); else { q.invalidUrls++; if (q.urlSamples.length < 5) q.urlSamples.push(part.trim().slice(0, 120)); }
    }
    if (map.urls !== undefined && !rawUrls.trim()) q.missingValues.urls = (q.missingValues.urls || 0) + 1;
    const query = String(cell(r, map, 'query') ?? '').trim();
    if (map.query !== undefined && !query) q.missingValues.query = (q.missingValues.query || 0) + 1;
    const key = (query || urls.join('|')).toLowerCase();
    if (!key) continue;
    const row: SearchRow = {
      query, urls,
      demand: num(r, map, 'demand', q), pagesShown: num(r, map, 'pagesShown', q),
      impressions: num(r, map, 'impressions', q), clicks: num(r, map, 'clicks', q),
      ctrFile: num(r, map, 'ctr', q, { percent: pct }), position: num(r, map, 'position', q),
    };
    if (row.clicks !== null && row.impressions !== null && row.clicks > row.impressions) {
      q.notes.push(`Клики больше показов: «${query.slice(0, 60)}»`);
    }
    if (seen.has(key)) { q.duplicateRows++; continue; } // дубликат: первая строка остаётся
    seen.set(key, rows.length);
    rows.push(row);
  }
  if (q.duplicateRows) q.notes.push(`Повторяющиеся запросы (${q.duplicateRows}) исключены из расчёта, учтена первая строка.`);
  return { rows, quality: q };
}

export function normalizePrice(sheet: SheetPreview, map: ColumnMapping) {
  const q = emptyQuality();
  const rows: PriceRow[] = [];
  const seen = new Set<string>();
  for (const r of sheet.rows) {
    if (isEmpty(r)) { q.emptyRows++; continue; }
    q.totalRows++;
    const rawUrl = String(cell(r, map, 'urls') ?? '').trim();
    const url = rawUrl ? normalizeUrl(rawUrl) : null;
    if (rawUrl && !url) { q.invalidUrls++; if (q.urlSamples.length < 5) q.urlSamples.push(rawUrl.slice(0, 120)); }
    if (map.urls !== undefined && !rawUrl) q.missingValues.urls = (q.missingValues.urls || 0) + 1;
    const offerId = String(cell(r, map, 'offerId') ?? '').trim() || null;
    const name = String(cell(r, map, 'productName') ?? '').trim();
    const key = (offerId || url || name).toLowerCase();
    const badge = String(cell(r, map, 'priceBadge') ?? '').trim() || null;
    if (map.priceBadge !== undefined && !badge) q.missingValues.priceBadge = (q.missingValues.priceBadge || 0) + 1;
    const row: PriceRow = { name, url, offerId, badge, price: num(r, map, 'price', q), from: num(r, map, 'priceFrom', q), to: num(r, map, 'priceTo', q) };
    if (!key) continue;
    if (seen.has(key)) { q.duplicateRows++; continue; }
    seen.add(key);
    rows.push(row);
  }
  if (q.duplicateRows) q.notes.push(`Повторяющиеся товары (${q.duplicateRows}) исключены, учтена первая строка.`);
  return { rows, quality: q };
}

export function normalizeMarket(sheet: SheetPreview, map: ColumnMapping) {
  const q = emptyQuality();
  const rows: MarketRow[] = [];
  const seen = new Set<string>();
  for (const r of sheet.rows) {
    if (isEmpty(r)) { q.emptyRows++; continue; }
    q.totalRows++;
    const path = (['category', 'sub1', 'sub2', 'sub3', 'sub4'] as FieldKey[])
      .map((f) => String(cell(r, map, f) ?? '').trim()).filter(Boolean);
    if (!path.length) { q.missingValues.category = (q.missingValues.category || 0) + 1; continue; }
    const key = path.join(' / ').toLowerCase();
    if (seen.has(key)) { q.duplicateRows++; continue; }
    seen.add(key);
    rows.push({
      path, level: path.length,
      impressions: num(r, map, 'impressions', q), clicks: num(r, map, 'clicks', q),
      ctr: num(r, map, 'ctr', q, { percent: ctrIsPercentScale(sheet.rows, map.ctr) }), position: num(r, map, 'position', q),
      mImpressions: num(r, map, 'medianImpressions', q), mClicks: num(r, map, 'medianClicks', q),
      mCtr: num(r, map, 'medianCtr', q, { percent: ctrIsPercentScale(sheet.rows, map.medianCtr) }), mPosition: num(r, map, 'medianPosition', q),
    });
  }
  return { rows, quality: q };
}
