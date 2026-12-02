import * as XLSX from 'xlsx';
import { BRIEF_FIELDS, BRIEF_VERSION } from './briefFields';
import type { ExtractedProposal, FullKnowledgeProfile } from './types';

export interface BriefPreview {
  companySite: string;
  proposals: ExtractedProposal[];
  skipped: number;
}

function text(value: unknown): string {
  return value == null ? '' : String(value).trim();
}

function url(value: unknown, location: string): string {
  const clean = text(value);
  if (!clean) return '';
  try {
    const parsed = new URL(clean);
    if (!['http:', 'https:'].includes(parsed.protocol) || parsed.username || parsed.password) throw new Error();
    return clean;
  } catch {
    throw new Error(`${location}: укажите полную ссылку https://… или оставьте ячейку пустой.`);
  }
}

function hostname(value: string): string {
  return new URL(value).hostname.toLowerCase().replace(/^www\./, '');
}

function key(p: Pick<ExtractedProposal, 'section' | 'field_path' | 'proposed_value'>): string {
  return `${p.section}|${p.field_path}|${p.proposed_value.trim().toLowerCase()}`;
}

function currentValue(full: FullKnowledgeProfile, section: string, path: string): unknown {
  const data = full.profile[section as keyof typeof full.profile];
  if (!data || typeof data !== 'object' || Array.isArray(data)) return '';
  const value = (data as unknown as Record<string, unknown>)[path];
  if (value && typeof value === 'object' && !Array.isArray(value)) return (value as { name?: string }).name ?? '';
  return value;
}

export function parseKnowledgeBrief(buffer: ArrayBuffer, full: FullKnowledgeProfile): BriefPreview {
  const book = XLSX.read(buffer, { type: 'array', cellFormula: true });
  if (book.Sheets._format?.A1?.v !== BRIEF_VERSION) {
    throw new Error('Формат не распознан. Используйте Excel-бриф, скачанный в этом разделе.');
  }
  for (const [name, sheet] of Object.entries(book.Sheets)) {
    const range = sheet['!ref'] ? XLSX.utils.decode_range(sheet['!ref']) : null;
    if (range && (range.e.r > 1000 || range.e.c > 20)) throw new Error(`${name}: слишком большой лист.`);
    for (const [address, cell] of Object.entries(sheet)) {
      if (address.startsWith('!')) continue;
      if (cell.f || cell.t === 'e') throw new Error(`${name}, ${address}: замените формулу или ошибку обычным текстом.`);
      if (text(cell.v).length > 10000) throw new Error(`${name}, ${address}: ответ слишком длинный (максимум 10 000 знаков).`);
    }
  }
  const companySite = url(book.Sheets['Инструкция']?.B4?.v, 'Инструкция, сайт компании');
  if (!companySite) throw new Error('Заполните сайт компании на листе «Инструкция» (B4).');
  if (hostname(companySite) !== hostname(full.profile.site_url)) {
    throw new Error('Сайт в брифе не совпадает с выбранным профилем. Откройте или создайте профиль нужного сайта.');
  }
  const proposals: ExtractedProposal[] = [];
  const seen = new Set(full.profile.pending_proposals.filter(p => p.status !== 'rejected').map(key));
  let skipped = 0;
  const add = (section: ExtractedProposal['section'], path: string, label: string, value: string, source: string) => {
    if (!value) return;
    const current = currentValue(full, section, path);
    const alreadySaved = Array.isArray(current)
      ? current.some(v => text(v).toLowerCase() === value.toLowerCase())
      : text(current).toLowerCase() === value.toLowerCase();
    const existingRecord = section === 'product' || section === 'service'
      ? full[section === 'product' ? 'products' : 'services'].some(p => p.name.trim().toLowerCase() === value.toLowerCase())
      : section === 'fact' && full.facts.some(f => f.statement.trim().toLowerCase() === value.toLowerCase());
    const p: ExtractedProposal = {
      id: `brief-${crypto.randomUUID()}`, section, field_path: path, field_label: label,
      proposed_value: value, current_value: Array.isArray(current) ? current.join('\n') : text(current),
      source_url: source, kind: 'company_claim', status: 'pending',
      conflict_note: !Array.isArray(current) && text(current) && !alreadySaved
        ? `В профиле уже указано: ${text(current)}` : null,
    };
    if (alreadySaved || existingRecord || seen.has(key(p))) { skipped++; return; }
    if (proposals.length >= 500) throw new Error('В брифе больше 500 ответов. Разделите его на несколько файлов.');
    seen.add(key(p)); proposals.push(p);
  };
  const readRows = (name: string, headers: string[]): unknown[][] => {
    const sheet = book.Sheets[name];
    if (!sheet) throw new Error(`Не найден лист «${name}». Скачайте исходный шаблон.`);
    const rows = XLSX.utils.sheet_to_json<unknown[]>(sheet, { header: 1, defval: '', blankrows: false });
    if (!headers.every((h, i) => text(rows[0]?.[i]) === h)) throw new Error(`Изменены заголовки листа «${name}».`);
    return rows.slice(1);
  };
  for (const row of readRows('Компания', ['Код', 'Раздел', 'Вопрос', 'Ответ клиента', 'Ссылка на источник', 'Подсказка'])) {
    const value = text(row[3]);
    if (!value) continue;
    const field = BRIEF_FIELDS.find(f => f.key === text(row[0]));
    if (!field) throw new Error(`Неизвестный код поля: ${text(row[0])}.`);
    const source = url(row[4], `Компания: ${field.question}`);
    const values = field.list ? value.split(/\r?\n/).map(v => v.trim()).filter(Boolean) : [value];
    for (const v of values) add(field.section, field.path, field.question, v, source);
  }
  for (const [name, section] of [['Товары', 'product'], ['Услуги', 'service']] as const) {
    for (const row of readRows(name, ['Название', 'Описание', 'Ссылка на страницу'])) {
      if (!row.some(v => text(v))) continue;
      if (!text(row[0])) throw new Error(`${name}: заполните название для каждой записи.`);
      add(section, 'name', text(row[1]), text(row[0]), url(row[2], name));
    }
  }
  for (const row of readRows('Факты', ['Утверждение', 'Категория', 'Ссылка на источник'])) {
    if (!row.some(v => text(v))) continue;
    if (!text(row[0])) throw new Error('Факты: заполните утверждение для каждой записи.');
    add('fact', 'statement', text(row[1]) || 'Из брифа клиента', text(row[0]), url(row[2], 'Факты'));
  }
  return { companySite, proposals, skipped };
}

export function mergeBriefProposals(existing: ExtractedProposal[], incoming: ExtractedProposal[]): ExtractedProposal[] {
  const seen = new Set(existing.filter(p => p.status !== 'rejected').map(key));
  return [...existing, ...incoming.filter(p => {
    if (seen.has(key(p))) return false;
    seen.add(key(p)); return true;
  })];
}