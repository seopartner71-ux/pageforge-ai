import type { MarketRow, PriceRow, SearchRow } from './types';
import { urlKey } from './normalize';

const sum = (a: (number | null)[]) => a.reduce<number>((s, v) => s + (v ?? 0), 0);
export const ratio = (a: number, b: number) => (b > 0 ? a / b : null);

export function median(values: number[]): number | null {
  if (!values.length) return null;
  const s = [...values].sort((x, y) => x - y);
  const m = Math.floor(s.length / 2);
  return s.length % 2 ? s[m] : (s[m - 1] + s[m]) / 2;
}

/** Взвешенный CTR = Σклики / Σпоказы (не среднее CTR строк). */
export function weightedCtr(rows: { impressions: number | null; clicks: number | null }[]): number | null {
  const r = rows.filter((x) => x.impressions !== null && x.clicks !== null);
  return ratio(sum(r.map((x) => x.clicks)), sum(r.map((x) => x.impressions)));
}

/** Оценка позиции, взвешенная по показам. Это не «настоящая» средняя позиция Яндекса, а оценка. */
export function impressionWeightedPosition(rows: { impressions: number | null; position: number | null }[]): number | null {
  const r = rows.filter((x) => x.impressions && x.position !== null);
  const w = sum(r.map((x) => x.impressions));
  return w > 0 ? r.reduce((s, x) => s + (x.position as number) * (x.impressions as number), 0) / w : null;
}

export type QueryClass = 'sku' | 'commercial' | 'size' | 'generic';
export const QUERY_CLASS_LABELS: Record<QueryClass, string> = {
  sku: 'Артикул / код товара', commercial: 'Коммерческий (купить, цена…)', size: 'С размерами / параметрами', generic: 'Название, бренд, коллекция',
};
export function classifyQuery(q: string): QueryClass {
  const s = q.toLowerCase().trim();
  if (/^[a-z0-9\-_.]+$/i.test(s) && /\d/.test(s) && /[a-z]/i.test(s) && !s.includes(' ')) return 'sku';
  if (/(купить|цен[аы]|стоимост|заказ|доставк|недорог|дешев|в наличии|магазин|спб|москв)/.test(s)) return 'commercial';
  if (/\d+\s*[xх×*]\s*\d+/.test(s)) return 'size';
  return 'generic';
}

/** Группа URL — первые два сегмента пути (например /catalog/onix). Это подтверждённый признак, а не категория. */
export function urlGroup(u: string): string {
  try {
    const seg = new URL(u).pathname.split('/').filter(Boolean);
    return '/' + seg.slice(0, Math.min(2, Math.max(1, seg.length - 1))).join('/');
  } catch { return '—'; }
}

export interface EntityStat { key: string; label: string; url?: string; impressions: number; clicks: number; ctr: number | null; position: number | null; queries?: number; group?: string }

export function computeSearch(rows: SearchRow[]) {
  const hasImp = rows.some((r) => r.impressions !== null);
  const hasClicks = rows.some((r) => r.clicks !== null);
  const hasPos = rows.some((r) => r.position !== null);
  const hasDemand = rows.some((r) => r.demand !== null);
  const hasUrls = rows.some((r) => r.urls.length > 0);
  const impressions = sum(rows.map((r) => r.impressions));
  const clicks = sum(rows.map((r) => r.clicks));
  const zeroClick = rows.filter((r) => (r.impressions ?? 0) > 0 && (r.clicks ?? 0) === 0);
  const positions = rows.map((r) => r.position).filter((p): p is number => p !== null);

  const buckets = [
    { label: '1–3', min: 0, max: 3 }, { label: '4–10', min: 3, max: 10 }, { label: '11–20', min: 10, max: 20 },
    { label: '21–50', min: 20, max: 50 }, { label: '50+', min: 50, max: Infinity },
  ].map((b) => {
    const r = rows.filter((x) => x.position !== null && x.position > b.min && x.position <= b.max);
    return { label: b.label, queries: r.length, impressions: sum(r.map((x) => x.impressions)), clicks: sum(r.map((x) => x.clicks)) };
  });

  // Страницы: показы/клики приписываются странице только когда запрос показал ровно одну страницу.
  const pageMap = new Map<string, EntityStat & { multiQueries: number; posW: number; posImp: number }>();
  for (const r of rows) {
    for (const u of r.urls) {
      const k = urlKey(u);
      const e = pageMap.get(k) || { key: k, label: u, url: u, impressions: 0, clicks: 0, ctr: null, position: null, queries: 0, multiQueries: 0, posW: 0, posImp: 0, group: urlGroup(u) };
      e.queries = (e.queries || 0) + 1;
      if (r.urls.length === 1) {
        e.impressions += r.impressions ?? 0; e.clicks += r.clicks ?? 0;
        if (r.position !== null && r.impressions) { e.posW += r.position * r.impressions; e.posImp += r.impressions; }
      } else e.multiQueries++;
      pageMap.set(k, e);
    }
  }
  const pages = [...pageMap.values()].map((e) => ({
    key: e.key, label: e.label, url: e.url, group: e.group, queries: e.queries, multiQueries: e.multiQueries,
    impressions: e.impressions, clicks: e.clicks, ctr: ratio(e.clicks, e.impressions), position: e.posImp ? e.posW / e.posImp : null,
  })).sort((a, b) => b.impressions - a.impressions);

  const groupMap = new Map<string, { impressions: number; clicks: number; pages: number; queries: number }>();
  for (const p of pages) {
    const g = groupMap.get(p.group!) || { impressions: 0, clicks: 0, pages: 0, queries: 0 };
    g.impressions += p.impressions; g.clicks += p.clicks; g.pages++; g.queries += p.queries || 0;
    groupMap.set(p.group!, g);
  }
  const groups = [...groupMap.entries()].map(([key, g]) => ({ key, ...g, ctr: ratio(g.clicks, g.impressions) })).sort((a, b) => b.impressions - a.impressions);

  const classes = (Object.keys(QUERY_CLASS_LABELS) as QueryClass[]).map((c) => {
    const r = rows.filter((x) => classifyQuery(x.query) === c);
    return { key: c, label: QUERY_CLASS_LABELS[c], queries: r.length, impressions: sum(r.map((x) => x.impressions)), clicks: sum(r.map((x) => x.clicks)), ctr: weightedCtr(r) };
  });

  const sortedImp = rows.map((r) => r.impressions ?? 0).sort((a, b) => b - a);
  const top10pct = Math.max(1, Math.ceil(rows.length * 0.1));
  const pagesSortedImp = pages.map((p) => p.impressions);
  const singlePageImp = sum(pagesSortedImp);

  const queries = rows.map((r) => ({
    query: r.query, demand: r.demand, impressions: r.impressions, clicks: r.clicks,
    ctr: r.impressions ? ratio(r.clicks ?? 0, r.impressions) : null, position: r.position,
    pagesShown: r.pagesShown ?? (r.urls.length || null), urls: r.urls, cls: classifyQuery(r.query),
  })).sort((a, b) => (b.impressions ?? 0) - (a.impressions ?? 0));

  return {
    available: { impressions: hasImp, clicks: hasClicks, position: hasPos, demand: hasDemand, urls: hasUrls },
    totals: {
      queries: rows.length, impressions: hasImp ? impressions : null, clicks: hasClicks ? clicks : null,
      ctr: hasImp && hasClicks ? ratio(clicks, impressions) : null,
      positionWeighted: hasPos ? impressionWeightedPosition(rows) : null,
      positionMedian: median(positions),
      demand: hasDemand ? sum(rows.map((r) => r.demand)) : null,
      queriesWithClicks: rows.filter((r) => (r.clicks ?? 0) > 0).length,
      queriesWithoutClicks: zeroClick.length,
      zeroClickImpressions: sum(zeroClick.map((r) => r.impressions)),
      uniquePages: pages.length,
      pagesWithClicks: pages.filter((p) => p.clicks > 0).length,
      multiPageQueries: rows.filter((r) => r.urls.length > 1).length,
      top10pctQueryShare: impressions > 0 ? sum(sortedImp.slice(0, top10pct)) / impressions : null,
      top10PagesShare: singlePageImp > 0 ? sum(pagesSortedImp.slice(0, 10)) / singlePageImp : null,
    },
    positionBuckets: buckets,
    classes,
    groups: groups.slice(0, 100),
    pages: pages.slice(0, 800),
    queries: queries.slice(0, 2000),
  };
}
export type SearchMetrics = ReturnType<typeof computeSearch>;

export const BADGE_LABELS: Record<string, string> = { inMarket: 'В рынке', aboveMarket: 'Выше рынка', belowMarket: 'Ниже рынка' };

export function computePrice(rows: PriceRow[]) {
  const priced = rows.filter((r) => r.price !== null);
  const withRange = priced.filter((r) => r.from !== null && r.to !== null);
  const badges = new Map<string, number>();
  for (const r of rows) badges.set(r.badge || 'none', (badges.get(r.badge || 'none') || 0) + 1);
  const items = withRange.map((r) => {
    const over = r.price! > r.to! ? (r.price! - r.to!) / r.to! : 0;
    const under = r.price! < r.from! ? (r.from! - r.price!) / r.from! : 0;
    return { name: r.name, url: r.url, offerId: r.offerId, price: r.price!, from: r.from!, to: r.to!, badge: r.badge, overPct: over, underPct: under, group: r.url ? urlGroup(r.url) : '—' };
  });
  const above = items.filter((i) => i.overPct > 0).sort((a, b) => b.overPct - a.overPct);
  const below = items.filter((i) => i.underPct > 0).sort((a, b) => b.underPct - a.underPct);
  const groupMap = new Map<string, { total: number; above: number; below: number; inMarket: number }>();
  for (const i of items) {
    const g = groupMap.get(i.group) || { total: 0, above: 0, below: 0, inMarket: 0 };
    g.total++; if (i.overPct > 0) g.above++; else if (i.underPct > 0) g.below++; else g.inMarket++;
    groupMap.set(i.group, g);
  }
  return {
    totals: {
      offers: rows.length, priced: priced.length, withRange: withRange.length,
      above: above.length, below: below.length, inMarket: items.length - above.length - below.length,
      aboveShare: ratio(above.length, items.length), medianOverPct: median(above.map((a) => a.overPct)),
      withoutBadge: badges.get('none') || 0,
    },
    badges: [...badges.entries()].map(([k, v]) => ({ key: k, label: BADGE_LABELS[k] || (k === 'none' ? 'Без значка' : k), count: v })),
    groups: [...groupMap.entries()].map(([key, g]) => ({ key, ...g, aboveShare: g.above / g.total })).sort((a, b) => b.total - a.total).slice(0, 100),
    above: above.slice(0, 500),
    below: below.slice(0, 300),
  };
}
export type PriceMetrics = ReturnType<typeof computePrice>;

export function computeMarket(rows: MarketRow[]) {
  const cats = rows.map((r) => ({
    name: r.path.join(' / '), leaf: r.path[r.path.length - 1], level: r.level,
    impressions: r.impressions, clicks: r.clicks,
    ctr: r.impressions ? ratio(r.clicks ?? 0, r.impressions) : r.ctr, // взвешенный CTR из кликов и показов
    position: r.position, mImpressions: r.mImpressions, mClicks: r.mClicks, mCtr: r.mCtr, mPosition: r.mPosition,
    impressionsIndex: r.impressions !== null && r.mImpressions ? r.impressions / r.mImpressions : null,
    ctrIndex: r.ctr !== null && r.mCtr ? (r.impressions ? (r.clicks ?? 0) / r.impressions : r.ctr) / r.mCtr : null,
    positionGap: r.position !== null && r.mPosition !== null ? r.position - r.mPosition : null,
  }));
  const maxLevel = Math.max(0, ...cats.map((c) => c.level));
  return { categories: cats, maxLevel, leaves: cats.filter((c) => c.level === maxLevel), root: cats.find((c) => c.level === 1) || null };
}
export type MarketMetrics = ReturnType<typeof computeMarket>;

/** Пересечение «цены × видимость» по URL: только реальные совпадения адресов. */
export function computeCross(search: SearchMetrics | null, price: PriceMetrics | null) {
  if (!search || !price) return null;
  const pageByKey = new Map(search.pages.map((p) => [p.key, p]));
  const matched = price.above.map((a) => ({ a, p: a.url ? pageByKey.get(urlKey(a.url)) : undefined })).filter((x) => x.p);
  const allPriced = [...price.above, ...price.below];
  const matchedAny = allPriced.filter((a) => a.url && pageByKey.has(urlKey(a.url))).length;
  const slashMismatch = (() => {
    const s = search.pages.slice(0, 200).map((p) => p.url!.endsWith('/'));
    const pr = price.above.concat(price.below).slice(0, 200).filter((x) => x.url).map((x) => x.url!.endsWith('/'));
    if (!s.length || !pr.length) return false;
    const sShare = s.filter(Boolean).length / s.length, pShare = pr.filter(Boolean).length / pr.length;
    return Math.abs(sShare - pShare) > 0.8;
  })();
  return {
    matchedOverpriced: matched.map(({ a, p }) => ({ name: a.name, url: a.url!, overPct: a.overPct, impressions: p!.impressions, clicks: p!.clicks })),
    matchedAny, slashMismatch,
  };
}
export type CrossMetrics = ReturnType<typeof computeCross>;

export interface StudyMetrics {
  version: 1;
  search: SearchMetrics | null;
  price: PriceMetrics | null;
  market: MarketMetrics | null;
  cross: CrossMetrics;
}
