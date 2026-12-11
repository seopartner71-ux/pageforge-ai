import * as XLSX from 'xlsx';

export interface AliceRow {
  query: string;
  frequency: number;
  exactFrequency: number;
  phraseFrequency: number;
  aiAnswer: string;
  sources: string[];
  citations: { idx: string; url: string }[];
  citedDomains: string[];
  brandMentioned: boolean;
  brandCited: boolean;
  hasAnswer: boolean;
  /** Which uploaded files contained this query (e.g. «Кейсо», «Выгрузка Алисы») */
  origins: string[];
  /** Measurement date from the export, if present (Keys.so «Дата») */
  measuredAt: string;
  /** Per-source result for the same query: lets us show unstable visibility between Alice export and Keys.so */
  perOrigin?: { label: string; hasAnswer: boolean; brandMentioned: boolean; date: string }[];
  /** URLs of the brand's own site cited in the answer or its sources */
  ownUrls?: string[];
}

export type AliceSourceKind = 'keyso' | 'alice';

export interface AliceSourceFile {
  name: string;
  kind: AliceSourceKind;
  label: string;
  rows: number;
  answered: number;
  dateFrom: string;
  dateTo: string;
}

export interface AliceParsed {
  brand: string;
  domain: string;
  sourceFileName: string;
  sourceFiles: AliceSourceFile[];
  /** Queries present in more than one file (merged into one row) */
  mergedDuplicates: number;
  rows: AliceRow[];
  columns: {
    hasFrequencyColumn: boolean;
    hasAnswerColumn: boolean;
    hasSourcesColumn: boolean;
  };
  totals: {
    queries: number;
    totalFrequency: number;
    totalExact: number;
    rowsWithFrequency: number;
    answeredQueries: number;
    rowsWithSources: number;
    brandMentions: number;
    brandCitations: number;
    totalCitations: number;
    visibilityPct: number | null;
    citationSharePct: number | null;
  };
  topDomains: { domain: string; count: number; isBrand: boolean }[];
  sourceTypes: { type: string; label: string; count: number }[];
}

const COL_ALIASES: Record<keyof Omit<AliceRow, 'citations' | 'citedDomains' | 'brandMentioned' | 'brandCited' | 'hasAnswer' | 'origins' | 'perOrigin' | 'ownUrls'>, string[]> = {
  query: ['запрос', 'query', 'keyword'],
  frequency: ['частотность', 'базовая частотность', 'frequency', 'wordstat'],
  exactFrequency: ['"!частотность"', '!частотность', 'точная частотность', 'exact'],
  phraseFrequency: ['"[!частотность]"', '[!частотность]', 'очень точная частотность', 'phrase'],
  aiAnswer: ['ответ ии', 'ответ', 'answer', 'ai answer'],
  sources: ['источники', 'sources'],
  measuredAt: ['дата', 'date'],
};

function findKey(row: Record<string, any>, aliases: string[]): string | undefined {
  const keys = Object.keys(row);
  for (const a of aliases) {
    const k = keys.find((k) => k.toLowerCase().trim().replace(/\s+/g, ' ') === a);
    if (k) return k;
  }
  for (const a of aliases) {
    const k = keys.find((k) => k.toLowerCase().includes(a));
    if (k) return k;
  }
  return undefined;
}

function extractCitations(markdown: string): { idx: string; url: string }[] {
  if (!markdown) return [];
  // [```N```](url) or [N](url)
  const re = /\[`{0,3}([^\]`]+?)`{0,3}\]\((https?:\/\/[^\s)]+)\)/g;
  const out: { idx: string; url: string }[] = [];
  let m;
  while ((m = re.exec(markdown))) out.push({ idx: m[1].trim(), url: m[2] });
  return out;
}

/** RFC 3492 punycode label decoder: "xn--l1adceb" -> readable Cyrillic. */
function decodePunyLabel(label: string): string {
  if (!label.startsWith('xn--')) return label;
  try {
    const input = label.slice(4);
    const base = 36, tMin = 1, tMax = 26, skew = 38, damp = 700;
    const out: number[] = [];
    let i = 0, n = 128, bias = 72;
    const d = input.lastIndexOf('-');
    for (let j = 0; j < Math.max(d, 0); j++) out.push(input.charCodeAt(j));
    const adapt = (delta: number, num: number, first: boolean) => {
      delta = first ? Math.floor(delta / damp) : delta >> 1;
      delta += Math.floor(delta / num);
      let k = 0;
      while (delta > ((base - tMin) * tMax) >> 1) { delta = Math.floor(delta / (base - tMin)); k += base; }
      return k + Math.floor(((base - tMin + 1) * delta) / (delta + skew));
    };
    for (let idx = d > 0 ? d + 1 : 0; idx < input.length;) {
      const oldi = i;
      for (let w = 1, k = base; ; k += base) {
        const c = input.charCodeAt(idx++);
        const digit = c - 48 < 10 ? c - 22 : c - 65 < 26 ? c - 65 : c - 97 < 26 ? c - 97 : base;
        if (digit >= base) return label;
        i += digit * w;
        const t = k <= bias ? tMin : k >= bias + tMax ? tMax : k - bias;
        if (digit < t) break;
        w *= base - t;
      }
      bias = adapt(i - oldi, out.length + 1, oldi === 0);
      n += Math.floor(i / (out.length + 1));
      i %= out.length + 1;
      out.splice(i++, 0, n);
    }
    return String.fromCodePoint(...out);
  } catch { return label; }
}

export function toReadableDomain(host: string): string {
  return host.split('.').map(decodePunyLabel).join('.');
}

function urlDomain(url: string): string {
  try { return toReadableDomain(new URL(url).hostname.replace(/^www\./, '').toLowerCase()); }
  catch { return ''; }
}

const SOURCE_TYPES: { type: string; label: string; test: RegExp }[] = [
  { type: 'marketplace', label: 'Маркетплейс', test: /ozon|wildberries|amazon|ebay|aliexpress|yandex\.market|sbermegamarket|lamoda|detmir/i },
  { type: 'ugc',         label: 'UGC / Отзывы', test: /reddit|pikabu|quora|otzovik|irecommend|otzyvy|forum/i },
  { type: 'media',       label: 'Медиа / СМИ', test: /vc\.ru|habr|rb\.ru|kp\.ru|forbes|tass|ria\.ru|lenta|kommersant|cosmo|\belle\b/i },
  { type: 'aggregator',  label: 'Агрегатор',  test: /sravni|price|compare|2gis|zoon|yell|orgpage/i },
  { type: 'content',     label: 'Контент / Блог', test: /blog|wiki|medium|substack|dzen|livejournal/i },
  { type: 'store',       label: 'Магазин',    test: /shop|store|magazin/i },
];

/** Robust number parse: "1 234", "1\u00a0234", "1,234" -> 1234 */
export function toNum(v: unknown): number {
  if (typeof v === 'number') return isFinite(v) ? v : 0;
  const s = String(v ?? '').replace(/[\s\u00a0\u202f]/g, '').replace(/,(?=\d{3}(\D|$))/g, '').replace(',', '.');
  const n = parseFloat(s);
  return isFinite(n) ? n : 0;
}

/** Exact domain or its subdomain (not substring: "notren-cosm.ru" != "ren-cosm.ru") */
export function isBrandDomain(d: string, brandDomain: string): boolean {
  if (!brandDomain) return false;
  return d === brandDomain || d.endsWith('.' + brandDomain);
}

/** Brand mention tolerant to Russian word endings: "Ренессанс Косметика/Косметикой" */
export function mentionsBrand(text: string, brand: string, brandDomain: string): boolean {
  const t = text.toLowerCase().replace(/ё/g, 'е');
  if (brandDomain && t.includes(brandDomain)) return true;
  const sld = brandDomain.split('.')[0];
  if (sld && sld.length >= 4 && new RegExp(`(^|[^a-z0-9-])${sld.replace(/[-]/g, '\\-')}([^a-z0-9-]|$)`).test(t)) return true;
  const words = brand.toLowerCase().replace(/ё/g, 'е').split(/[^a-zа-я0-9]+/i).filter(Boolean);
  if (!words.length) return false;
  const stems = words.map((w) => (w.length >= 6 ? w.slice(0, -2) : w.length >= 4 ? w.slice(0, -1) : w));
  const re = new RegExp(stems.map((st) => st.replace(/[.*+?^${}()|[\]\\]/g, '\\$&') + '[a-zа-я]{0,4}').join('[\\s\\-«»"\']+'), 'i');
  return re.test(t);
}

function categorize(domain: string): { type: string; label: string } {
  const parts = domain.split('.').join(' ');
  for (const t of SOURCE_TYPES) if (t.test.test(parts) || t.test.test(domain)) return { type: t.type, label: t.label };
  return { type: 'other', label: 'Сайты компаний / прочее' };
}

interface RawAliceRow {
  query: string; frequency: number; exactFrequency: number; phraseFrequency: number;
  answers: string[]; sources: string[]; origins: string[]; measuredAt: string;
  perOrigin: { label: string; answer: string; sources: string[]; date: string }[];
}

/** Read XLSX/XLS or CSV (Keys.so exports CSV with «;», UTF-8 BOM, multi-line quoted answers). */
async function readRecords(file: File): Promise<Record<string, any>[]> {
  const buf = await file.arrayBuffer();
  let wb: XLSX.WorkBook;
  if (/\.(csv|txt)$/i.test(file.name)) {
    let text = new TextDecoder('utf-8').decode(buf);
    if (text.includes('\uFFFD')) text = new TextDecoder('windows-1251').decode(buf);
    text = text.replace(/^\uFEFF/, '');
    const firstLine = text.slice(0, text.indexOf('\n') > 0 ? text.indexOf('\n') : text.length);
    const FS = (firstLine.match(/;/g) || []).length >= (firstLine.match(/,/g) || []).length ? ';' : ',';
    wb = XLSX.read(text, { type: 'string', FS, raw: true } as any);
  } else {
    wb = XLSX.read(buf, { type: 'array' });
  }
  const sheetName = wb.SheetNames.find((n) => /алис|alis/i.test(n)) || wb.SheetNames[0];
  const ws = wb.Sheets[sheetName];
  const matrix = XLSX.utils.sheet_to_json<any[]>(ws, { header: 1, defval: '' });
  const headerIdx = Math.max(0, matrix.findIndex((r) => r.some((c: any) => /^(запрос|query|keyword)$/i.test(String(c).trim()))));
  return XLSX.utils.sheet_to_json<Record<string, any>>(ws, { defval: '', range: headerIdx, raw: false });
}

function detectKind(file: File, first: Record<string, any>): AliceSourceKind {
  if (/keys\.?so|кейсо|ai-answers/i.test(file.name) || findKey(first, COL_ALIASES.measuredAt)) return 'keyso';
  return 'alice';
}

function normQuery(q: string) { return q.toLowerCase().replace(/ё/g, 'е').replace(/\s+/g, ' ').trim(); }

function isRealAnswer(a: string) { return a.length > 0 && a !== '-' && a !== '—'; }

/** Parse one or several exports (Alice XLSX + Keys.so CSV) and merge them by query. */
export async function parseAliceFiles(files: File[], brand: string, brandDomain: string): Promise<AliceParsed> {
  const cleanDomain = toReadableDomain(brandDomain.trim().replace(/^https?:\/\//, '').replace(/^www\./, '').replace(/\/.*$/, '').toLowerCase());
  const cleanBrand = (brand || '').toLowerCase();
  const merged = new Map<string, RawAliceRow>();
  const sourceFiles: AliceSourceFile[] = [];
  let hasFrequencyColumn = false, hasAnswerColumn = false, hasSourcesColumn = false;
  let mergedDuplicates = 0;

  for (const file of files) {
    const raw = await readRecords(file);
    const first = raw[0] ?? {};
    const kind = detectKind(file, first);
    const label = kind === 'keyso' ? 'Кейсо' : 'Выгрузка Алисы';
    hasFrequencyColumn ||= Boolean(findKey(first, COL_ALIASES.frequency));
    hasAnswerColumn ||= Boolean(findKey(first, COL_ALIASES.aiAnswer));
    hasSourcesColumn ||= Boolean(findKey(first, COL_ALIASES.sources));
    const keys = {
      q: findKey(first, COL_ALIASES.query), f: findKey(first, COL_ALIASES.frequency),
      e: findKey(first, COL_ALIASES.exactFrequency), p: findKey(first, COL_ALIASES.phraseFrequency),
      a: findKey(first, COL_ALIASES.aiAnswer), s: findKey(first, COL_ALIASES.sources), d: findKey(first, COL_ALIASES.measuredAt),
    };
    let count = 0, answered = 0; const dates: string[] = [];
    for (const r of raw) {
      const query = String(keys.q ? r[keys.q] : '').trim();
      if (!query) continue;
      count++;
      const answer = String(keys.a ? r[keys.a] : '').trim();
      if (isRealAnswer(answer)) answered++;
      const date = String(keys.d ? r[keys.d] : '').trim().slice(0, 10);
      if (date) dates.push(date);
      const sources = String(keys.s ? r[keys.s] : '').split(/[\n,;\s]+/).map((x) => x.trim()).filter((x) => /^https?:\/\/[^/]+\.[^/]/.test(x));
      const k = normQuery(query);
      const prev = merged.get(k);
      const po = { label, answer: isRealAnswer(answer) ? answer : '', sources, date };
      const freq = toNum(keys.f ? r[keys.f] : 0), ex = toNum(keys.e ? r[keys.e] : 0), ph = toNum(keys.p ? r[keys.p] : 0);
      if (!prev) {
        merged.set(k, { query, frequency: freq, exactFrequency: ex, phraseFrequency: ph,
          answers: isRealAnswer(answer) ? [answer] : [], sources, origins: [label], measuredAt: date, perOrigin: [po] });
      } else {
        if (!prev.origins.includes(label)) { prev.origins.push(label); mergedDuplicates++; }
        prev.perOrigin.push(po);
        // Frequencies are the same Wordstat metric in both sources: keep the known (max) value, never sum.
        prev.frequency = Math.max(prev.frequency, freq);
        prev.exactFrequency = Math.max(prev.exactFrequency, ex);
        prev.phraseFrequency = Math.max(prev.phraseFrequency, ph);
        if (isRealAnswer(answer) && !prev.answers.includes(answer)) prev.answers.push(answer);
        prev.sources = [...new Set([...prev.sources, ...sources])];
        if (date && (!prev.measuredAt || date > prev.measuredAt)) prev.measuredAt = date;
      }
    }
    dates.sort();
    sourceFiles.push({ name: file.name, kind, label, rows: count, answered, dateFrom: dates[0] || '', dateTo: dates[dates.length - 1] || '' });
  }

  const rows: AliceRow[] = [...merged.values()].map((m) => {
    const aiAnswer = m.answers.join('\n\n———\n\n');
    const citations = extractCitations(aiAnswer);
    const citedDomains = [...new Set([...citations.map((c) => urlDomain(c.url)), ...m.sources.map(urlDomain)])].filter(Boolean);
    const hasAnswer = m.answers.length > 0;
    const plainAnswer = aiAnswer.replace(/\]\((https?:[^)]+)\)/g, ']');
    const brandCited = citedDomains.some((d) => isBrandDomain(d, cleanDomain));
    const brandMentioned = hasAnswer || brandCited ? (brandCited || mentionsBrand(plainAnswer, cleanBrand, cleanDomain)) : false;
    const allUrls = [...citations.map((c) => c.url), ...m.sources];
    const ownUrls = [...new Set(allUrls.filter((u) => isBrandDomain(urlDomain(u), cleanDomain)).map((u) => u.replace(/[?#].*$/, '')))];
    // Collapse per-file results to one entry per source label (any mention in that source counts)
    const byLabel = new Map<string, { label: string; hasAnswer: boolean; brandMentioned: boolean; date: string }>();
    for (const o of m.perOrigin) {
      const oCited = [...extractCitations(o.answer).map((c) => c.url), ...o.sources].some((u) => isBrandDomain(urlDomain(u), cleanDomain));
      const oHas = o.answer.length > 0;
      const oMent = oHas || oCited ? (oCited || mentionsBrand(o.answer.replace(/\]\((https?:[^)]+)\)/g, ']'), cleanBrand, cleanDomain)) : false;
      const p = byLabel.get(o.label) || { label: o.label, hasAnswer: false, brandMentioned: false, date: o.date };
      p.hasAnswer ||= oHas; p.brandMentioned ||= oMent; if (o.date > p.date) p.date = o.date;
      byLabel.set(o.label, p);
    }
    return {
      perOrigin: [...byLabel.values()], ownUrls,
      query: m.query, frequency: m.frequency, exactFrequency: m.exactFrequency, phraseFrequency: m.phraseFrequency,
      aiAnswer, sources: m.sources, citations, citedDomains, brandMentioned, brandCited, hasAnswer,
      origins: m.origins, measuredAt: m.measuredAt,
    };
  });

  if (!rows.length) throw new Error('В файле не найдена колонка «Запрос» или таблица пуста.');
  return aggregate(rows, brand, cleanDomain, files.map((f) => f.name).join(' + '), sourceFiles, mergedDuplicates,
    { hasFrequencyColumn, hasAnswerColumn, hasSourcesColumn });
}

export async function parseAliceXlsx(file: File, brand: string, brandDomain: string): Promise<AliceParsed> {
  return parseAliceFiles([file], brand, brandDomain);
}

function aggregate(
  rows: AliceRow[], brand: string, cleanDomain: string, sourceFileName: string,
  sourceFiles: AliceSourceFile[], mergedDuplicates: number, columns: AliceParsed['columns'],
): AliceParsed {
  // Aggregations
  const totalFrequency = rows.reduce((s, r) => s + r.frequency, 0);
  const totalExact = rows.reduce((s, r) => s + r.exactFrequency, 0);
  const rowsWithFrequency = rows.filter((r) => r.frequency > 0).length;
  const answeredQueries = rows.filter((r) => r.hasAnswer).length;
  const rowsWithSources = rows.filter((r) => r.citedDomains.length > 0).length;
  const brandMentions = rows.filter((r) => r.brandMentioned).length;
  const brandCitations = rows.reduce((s, r) => s + r.citedDomains.filter((d) => isBrandDomain(d, cleanDomain)).length, 0);
  const totalCitations = rows.reduce((s, r) => s + r.citedDomains.length, 0);

  // Domain counts
  const domainCount = new Map<string, number>();
  for (const r of rows) {
    for (const d of r.citedDomains) domainCount.set(d, (domainCount.get(d) || 0) + 1);
  }
  const topDomains = [...domainCount.entries()]
    .map(([domain, count]) => ({ domain, count, isBrand: isBrandDomain(domain, cleanDomain) }))
    .sort((a, b) => b.count - a.count)
    .slice(0, 25);

  // Source types
  const typeCount = new Map<string, { type: string; label: string; count: number }>();
  for (const r of rows) {
    for (const d of r.citedDomains) {
      const c = isBrandDomain(d, cleanDomain) ? { type: 'own', label: 'Ваш сайт' } : categorize(d);
      const prev = typeCount.get(c.type) || { type: c.type, label: c.label, count: 0 };
      prev.count++;
      typeCount.set(c.type, prev);
    }
  }
  const sourceTypes = [...typeCount.values()].sort((a, b) => b.count - a.count);

  return {
    brand, domain: cleanDomain, sourceFileName, sourceFiles, mergedDuplicates, rows,
    columns,
    totals: {
      queries: rows.length,
      totalFrequency,
      totalExact,
      rowsWithFrequency,
      answeredQueries,
      rowsWithSources,
      brandMentions,
      brandCitations,
      totalCitations,
      visibilityPct: answeredQueries > 0 ? Math.round((brandMentions / answeredQueries) * 100) : null,
      citationSharePct: totalCitations > 0 ? Math.round((brandCitations / totalCitations) * 100) : null,
    },
    topDomains,
    sourceTypes,
  };
}