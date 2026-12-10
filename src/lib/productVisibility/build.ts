import type { ColumnMapping, Issue, ParsedFile, PlanTask, QualityReport, ReportKind, SourceMeta } from './types';
import { normalizeMarket, normalizePrice, normalizeSearch } from './normalize';
import { computeCross, computeMarket, computePrice, computeSearch, type StudyMetrics } from './metrics';
import { buildIssues, buildTasks } from './diagnostics';

export interface PreparedFile { parsed: ParsedFile; kind: ReportKind; mapping: ColumnMapping }

export function analyzeFiles(files: PreparedFile[]): { sources: SourceMeta[]; metrics: StudyMetrics; issues: Issue[]; tasks: PlanTask[] } {
  const metrics: StudyMetrics = { version: 1, search: null, price: null, market: null, cross: null };
  const sources: SourceMeta[] = [];
  for (const f of files) {
    const sh = f.parsed.dataSheet;
    if (!sh || f.kind === 'unknown') continue;
    let quality: QualityReport;
    if (f.kind === 'search_visibility') { const r = normalizeSearch(sh, f.mapping); quality = r.quality; metrics.search = computeSearch(r.rows); }
    else if (f.kind === 'price_analysis') { const r = normalizePrice(sh, f.mapping); quality = r.quality; metrics.price = computePrice(r.rows); }
    else { const r = normalizeMarket(sh, f.mapping); quality = r.quality; metrics.market = computeMarket(r.rows); }
    sources.push({ kind: f.kind, fileName: f.parsed.fileName, size: f.parsed.size, format: f.parsed.format, sheet: sh.name, rows: quality.totalRows, columns: sh.headers, mapping: f.mapping, storagePath: null, periodHint: periodFromName(f.parsed.fileName), quality });
  }
  metrics.cross = computeCross(metrics.search, metrics.price);
  const issues = buildIssues(metrics);
  return { sources, metrics, issues, tasks: buildTasks(issues) };
}

/** Период из имени файла Яндекса (last7Days, last30Days…) — только подсказка для предупреждений. */
export function periodFromName(name: string): string | null {
  const m = /last(\d+)Days/i.exec(name);
  return m ? `${m[1]} дн.` : null;
}

export function periodWarnings(sources: SourceMeta[]): string[] {
  const hints = sources.filter((s) => s.periodHint);
  const uniq = [...new Set(hints.map((s) => s.periodHint))];
  return uniq.length > 1
    ? [`Выгрузки охватывают разные периоды (${hints.map((s) => `${s.fileName.split('_').slice(0, 3).join(' ')}: ${s.periodHint}`).join('; ')}). Абсолютные показы и клики между файлами напрямую не сравниваются.`]
    : [];
}
