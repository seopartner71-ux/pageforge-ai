import { analyzePageSpeed } from './analyzePageSpeed';
import type { MergedIssue, PageSpeedResults, Strategy } from './types';

export type PageCheck = {
  url: string;
  results: PageSpeedResults;
  checkedAt?: string;
  status: 'queued' | 'running' | 'complete' | 'partial' | 'error';
  errors: Partial<Record<Strategy, string>>;
};
export type SiteIssue = MergedIssue & {
  pages: { url: string; scope: string; resources: MergedIssue['resources'] }[];
  repeated: boolean;
};
export type ExpertReport = {
  summary: string;
  limitations: string[];
  tasks: { id: string; rationale: string; steps: string[]; acceptance: string }[];
};

export function validatePageUrls(values: string[]): string[] {
  const inputs = values.map(v => v.trim()).filter(Boolean);
  if (!inputs.length || inputs.length > 5) throw new Error('Добавьте от 1 до 5 страниц одного сайта');
  const urls = inputs.map(input => {
    let url: URL;
    try { url = new URL(/^[a-z][a-z\d+.-]*:/i.test(input) ? input : `https://${input}`); }
    catch { throw new Error(`Некорректный адрес: ${input}`); }
    if (!['http:', 'https:'].includes(url.protocol) || url.username || url.password || !url.hostname.includes('.')) {
      throw new Error(`Некорректный адрес: ${input}`);
    }
    url.hash = '';
    return url;
  });
  const host = urls[0]?.hostname.replace(/^www\./, '');
  if (urls.some(u => u.hostname.replace(/^www\./, '') !== host)) throw new Error('Все страницы должны принадлежать одному сайту');
  const normalized = urls.map(u => u.href);
  if (new Set(normalized).size !== normalized.length) throw new Error('Удалите повторяющиеся адреса страниц');
  return normalized;
}

export async function runPageChecks(
  urls: string[],
  fetchMetrics: (url: string, strategy: Strategy) => Promise<PageSpeedResults[Strategy]>,
  update: (page: PageCheck) => void,
  signal?: AbortSignal,
): Promise<PageCheck[]> {
  const completed: PageCheck[] = [];
  for (const url of urls) {
    if (signal?.aborted) break;
    const page: PageCheck = { url, results: {}, status: 'running', errors: {} };
    update({ ...page });
    const strategies: Strategy[] = ['mobile', 'desktop'];
    const measurements = await Promise.allSettled(strategies.map(s => fetchMetrics(url, s)));
    if (signal?.aborted) break;
    measurements.forEach((result, i) => {
      const strategy = strategies[i];
      if (!strategy) return;
      if (result.status === 'fulfilled' && result.value) page.results[strategy] = result.value;
      else if (result.status === 'rejected') page.errors[strategy] = result.reason instanceof Error ? result.reason.message : 'Ошибка Google PageSpeed';
    });
    const count = Object.keys(page.results).length;
    page.status = count === 2 && page.results.mobile?.score != null && page.results.desktop?.score != null ? 'complete' : count > 0 ? 'partial' : 'error';
    page.checkedAt = new Date().toISOString();
    completed.push(page);
    update({ ...page });
  }
  return completed;
}

export function analyzeSiteSpeed(pages: PageCheck[]) {
  const measured = pages.filter(p => p.results.mobile || p.results.desktop);
  const analyses = measured.map(p => analyzePageSpeed(p));
  const map = new Map<string, SiteIssue>();
  for (const a of analyses) for (const issue of a.issues) {
    const existing = map.get(issue.id);
    const evidence = { url: a.url, scope: issue.scopeLabel, resources: issue.resources };
    if (!existing) map.set(issue.id, { ...issue, pages: [evidence], repeated: false });
    else {
      existing.pages.push(evidence);
      if (issue.rankScore > existing.rankScore) {
        const affected = existing.pages;
        Object.assign(existing, issue, { pages: affected });
      }
    }
  }
  const issues = [...map.values()].map(i => ({ ...i, repeated: i.pages.length > 1 }))
    .sort((a, b) => a.priority.localeCompare(b.priority) || b.pages.length - a.pages.length || b.rankScore - a.rankScore);
  return { analyses, issues, measuredCount: measured.length, requestedCount: pages.length };
}