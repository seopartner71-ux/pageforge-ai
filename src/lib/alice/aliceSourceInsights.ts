import type { AliceQueryItem } from './aliceAnalysis';
import { isBrandDomain } from './parseAliceXlsx';

/** Query answered by 2+ sources where the brand is present in one and absent in another. */
export interface AliceDiscrepancy {
  index: number; query: string; cluster: string; frequency: number;
  withBrand: string[]; withoutBrand: string[]; detail: string;
}

export function discrepancyLabel(q: AliceQueryItem): string {
  const po = (q.raw.perOrigin || []).filter((p) => p.hasAnswer);
  if (po.length < 2) return '';
  const yes = po.filter((p) => p.brandMentioned), no = po.filter((p) => !p.brandMentioned);
  if (!yes.length || !no.length) return 'Совпадает';
  return `Бренд есть: ${yes.map((p) => p.label).join(', ')}; нет: ${no.map((p) => p.label).join(', ')}`;
}

export function findDiscrepancies(queries: AliceQueryItem[]): AliceDiscrepancy[] {
  return queries.flatMap((q) => {
    const po = (q.raw.perOrigin || []).filter((p) => p.hasAnswer);
    const yes = po.filter((p) => p.brandMentioned), no = po.filter((p) => !p.brandMentioned);
    if (po.length < 2 || !yes.length || !no.length) return [];
    return [{
      index: q.index, query: q.query, cluster: q.cluster, frequency: q.frequency,
      withBrand: yes.map((p) => p.date ? `${p.label} (${p.date})` : p.label),
      withoutBrand: no.map((p) => p.date ? `${p.label} (${p.date})` : p.label),
      detail: discrepancyLabel(q),
    }];
  }).sort((a, b) => b.frequency - a.frequency);
}

/** Count of queries comparable between sources (answered in 2+ sources). */
export function comparableQueries(queries: AliceQueryItem[]): number {
  return queries.filter((q) => (q.raw.perOrigin || []).filter((p) => p.hasAnswer).length >= 2).length;
}

export interface AliceClusterCompetitor {
  cluster: string; domain: string; queries: number; clusterQueries: number; share: number; brandQueries: number;
}

/** Top non-brand cited domains per cluster: a domain counts once per query. */
export function competitorsByCluster(queries: AliceQueryItem[], brandDomain: string, topN = 5): AliceClusterCompetitor[] {
  const byCluster = new Map<string, AliceQueryItem[]>();
  for (const q of queries) {
    if (q.relevance === 'Вне профиля' || !q.raw.citedDomains.length) continue;
    byCluster.set(q.cluster, [...(byCluster.get(q.cluster) || []), q]);
  }
  const out: AliceClusterCompetitor[] = [];
  for (const [cluster, items] of byCluster) {
    const cnt = new Map<string, number>();
    for (const q of items) for (const d of new Set(q.raw.citedDomains)) {
      if (!isBrandDomain(d, brandDomain)) cnt.set(d, (cnt.get(d) || 0) + 1);
    }
    const brandQueries = items.filter((q) => q.raw.citedDomains.some((d) => isBrandDomain(d, brandDomain))).length;
    [...cnt.entries()].sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0])).slice(0, topN).forEach(([domain, n]) => {
      out.push({ cluster, domain, queries: n, clusterQueries: items.length, share: n / items.length, brandQueries });
    });
  }
  return out.sort((a, b) => b.clusterQueries - a.clusterQueries || a.cluster.localeCompare(b.cluster) || b.queries - a.queries);
}

export interface AliceOwnPage {
  url: string; queries: number; frequency: number; clusters: string[]; sampleQueries: string[];
}

/** Brand pages that Alice already cites, with the demand they cover. */
export function ownPagesInAnswers(queries: AliceQueryItem[]): AliceOwnPage[] {
  const map = new Map<string, AliceOwnPage>();
  for (const q of queries) for (const url of q.raw.ownUrls || []) {
    const p = map.get(url) || { url, queries: 0, frequency: 0, clusters: [], sampleQueries: [] };
    p.queries++; p.frequency += q.frequency;
    if (!p.clusters.includes(q.cluster)) p.clusters.push(q.cluster);
    if (p.sampleQueries.length < 5) p.sampleQueries.push(q.query);
    map.set(url, p);
  }
  return [...map.values()].sort((a, b) => b.frequency - a.frequency || b.queries - a.queries);
}

/** Topics with demand where Alice answers but cites no brand page. */
export function topicsWithoutOwnPage(queries: AliceQueryItem[]): { topic: string; cluster: string; queries: number; frequency: number }[] {
  const map = new Map<string, { topic: string; cluster: string; queries: number; frequency: number; covered: boolean }>();
  for (const q of queries) {
    if (q.relevance === 'Вне профиля' || !q.raw.hasAnswer) continue;
    const t = map.get(q.topic) || { topic: q.topic, cluster: q.cluster, queries: 0, frequency: 0, covered: false };
    t.queries++; t.frequency += q.frequency; t.covered ||= (q.raw.ownUrls || []).length > 0;
    map.set(q.topic, t);
  }
  return [...map.values()].filter((t) => !t.covered).map(({ covered: _c, ...t }) => t).sort((a, b) => b.frequency - a.frequency);
}
