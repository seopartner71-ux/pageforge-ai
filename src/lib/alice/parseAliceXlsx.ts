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
}

export interface AliceParsed {
  brand: string;
  domain: string;
  sourceFileName: string;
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

const COL_ALIASES: Record<keyof Omit<AliceRow, 'citations' | 'citedDomains' | 'brandMentioned' | 'brandCited' | 'hasAnswer'>, string[]> = {
  query: ['запрос', 'query', 'keyword'],
  frequency: ['частотность', 'базовая частотность', 'frequency', 'wordstat'],
  exactFrequency: ['"!частотность"', '!частотность', 'точная частотность', 'exact'],
  phraseFrequency: ['"[!частотность]"', '[!частотность]', 'очень точная частотность', 'phrase'],
  aiAnswer: ['ответ ии', 'ответ', 'answer', 'ai answer'],
  sources: ['источники', 'sources'],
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

function urlDomain(url: string): string {
  try { return new URL(url).hostname.replace(/^www\./, '').toLowerCase(); }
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

export async function parseAliceXlsx(file: File, brand: string, brandDomain: string): Promise<AliceParsed> {
  const buf = await file.arrayBuffer();
  const wb = XLSX.read(buf, { type: 'array' });
  // Prefer first sheet named "Алиса" / "Alisa" / first
  const sheetName = wb.SheetNames.find((n) => /алис|alis/i.test(n)) || wb.SheetNames[0];
  const ws = wb.Sheets[sheetName];
  // Skip title rows above the real header (Yandex exports often have them)
  const matrix = XLSX.utils.sheet_to_json<any[]>(ws, { header: 1, defval: '' });
  const headerIdx = Math.max(0, matrix.findIndex((r) => r.some((c: any) => /^(запрос|query|keyword)$/i.test(String(c).trim()))));
  const raw = XLSX.utils.sheet_to_json<Record<string, any>>(ws, { defval: '', range: headerIdx });

  const firstRow = raw[0] ?? {};
  const hasFrequencyColumn = Boolean(findKey(firstRow, COL_ALIASES.frequency));
  const hasAnswerColumn = Boolean(findKey(firstRow, COL_ALIASES.aiAnswer));
  const hasSourcesColumn = Boolean(findKey(firstRow, COL_ALIASES.sources));

  const cleanDomain = brandDomain.trim().replace(/^https?:\/\//, '').replace(/^www\./, '').replace(/\/.*$/, '').toLowerCase();
  const cleanBrand = (brand || '').toLowerCase();

  const rows: AliceRow[] = raw
    .map((r) => {
      const qKey = findKey(r, COL_ALIASES.query);
      const freqKey = findKey(r, COL_ALIASES.frequency);
      const exactKey = findKey(r, COL_ALIASES.exactFrequency);
      const phraseKey = findKey(r, COL_ALIASES.phraseFrequency);
      const aiKey = findKey(r, COL_ALIASES.aiAnswer);
      const srcKey = findKey(r, COL_ALIASES.sources);

      const query = String(qKey ? r[qKey] : '').trim();
      if (!query) return null;

      const frequency = toNum(freqKey ? r[freqKey] : 0);
      const exactFrequency = toNum(exactKey ? r[exactKey] : 0);
      const phraseFrequency = toNum(phraseKey ? r[phraseKey] : 0);
      const aiAnswer = String(aiKey ? r[aiKey] : '').trim();
      const srcText = String(srcKey ? r[srcKey] : '');
      const sources = srcText
        .split(/[\n,;\s]+/)
        .map((s) => s.trim())
        .filter((s) => /^https?:\/\//.test(s));

      const citations = extractCitations(aiAnswer);
      const citedDomains = [...new Set([...citations.map((c) => urlDomain(c.url)), ...sources.map(urlDomain)])].filter(Boolean);
      const hasAnswer = aiAnswer.length > 0 && aiAnswer !== '-' && aiAnswer !== '—';

      // strip markdown links so URL text of competitors doesn't count as a mention
      const plainAnswer = aiAnswer.replace(/\]\((https?:[^)]+)\)/g, ']');
      const brandCited = citedDomains.some((d) => isBrandDomain(d, cleanDomain));
      const brandMentioned = hasAnswer || brandCited
        ? (brandCited || mentionsBrand(plainAnswer, cleanBrand, cleanDomain))
        : false;

      return {
        query, frequency, exactFrequency, phraseFrequency,
        aiAnswer, sources, citations, citedDomains,
        brandMentioned, brandCited, hasAnswer,
      } as AliceRow;
    })
    .filter((r): r is AliceRow => r !== null);

  if (!rows.length) {
    throw new Error('В файле не найдена колонка «Запрос» или таблица пуста.');
  }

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
    brand, domain: cleanDomain, sourceFileName: file.name, rows,
    columns: { hasFrequencyColumn, hasAnswerColumn, hasSourcesColumn },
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