import { describe, it, expect } from 'vitest';
import * as XLSX from 'xlsx';
import { BRIEF_FIELDS, BRIEF_VERSION } from './briefFields';
import { parseKnowledgeBrief, mergeBriefProposals } from './briefImport';
import { applyProposalToProfile } from './proposals';
import { normalizeProfileRow, type FullKnowledgeProfile } from './types';

function profile(): FullKnowledgeProfile {
  return { profile: normalizeProfileRow({ id: 'profile', user_id: 'owner', site_url: 'https://example.ru' }),
    products: [], services: [], facts: [], sources: [], entities: [], faqs: [] };
}

function workbook(): XLSX.WorkBook {
  const book = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(book, XLSX.utils.aoa_to_sheet([[BRIEF_VERSION]]), '_format');
  XLSX.utils.book_append_sheet(book, XLSX.utils.aoa_to_sheet([[], [], [], ['Сайт', 'https://example.ru']]), 'Инструкция');
  XLSX.utils.book_append_sheet(book, XLSX.utils.aoa_to_sheet([
    ['Код', 'Раздел', 'Вопрос', 'Ответ клиента', 'Ссылка на источник', 'Подсказка'],
    ...BRIEF_FIELDS.map(f => [f.key, f.section, f.question, '', '', f.hint]),
  ]), 'Компания');
  for (const name of ['Товары', 'Услуги']) XLSX.utils.book_append_sheet(book, XLSX.utils.aoa_to_sheet([['Название', 'Описание', 'Ссылка на страницу']]), name);
  XLSX.utils.book_append_sheet(book, XLSX.utils.aoa_to_sheet([['Утверждение', 'Категория', 'Ссылка на источник']]), 'Факты');
  return book;
}

function answer(book: XLSX.WorkBook, field: string, value: string) {
  const row = BRIEF_FIELDS.findIndex(f => f.key === field) + 1;
  XLSX.utils.sheet_add_aoa(book.Sheets['Компания'], [[value]], { origin: { r: row, c: 3 } });
}

function parse(book: XLSX.WorkBook, full = profile()) {
  return parseKnowledgeBrief(XLSX.write(book, { type: 'array', bookType: 'xlsx' }), full);
}

describe('client Excel brief import', () => {
  it('maps answers to exact profile fields and keeps blanks empty', () => {
    const b = workbook(); answer(b, 'official_name', 'Компания РДР');
    const full = profile(); const result = parse(b, full);
    expect(result.proposals).toHaveLength(1);
    expect(applyProposalToProfile(full.profile, result.proposals[0]).profilePatch.identity?.official_name).toBe('Компания РДР');
    expect(full.profile.identity.official_name).toBe('');
  });
  it('splits list answers on newlines without losing commas', () => {
    const b = workbook(); answer(b, 'cities', 'Москва\nТула\nМосква');
    expect(parse(b).proposals.map(p => p.proposed_value)).toEqual(['Москва', 'Тула']);
  });
  it('keeps linked client facts as company claims, not independently verified facts', () => {
    const b = workbook(); XLSX.utils.sheet_add_aoa(b.Sheets['Факты'], [['Основана в 2015 году', 'История', 'https://example.ru/about']], { origin: 'A2' });
    const full = profile(); const p = parse(b).proposals[0];
    expect(p.kind).toBe('company_claim');
    expect(p.status).toBe('pending');
    expect(applyProposalToProfile(full.profile, p).newFact?.verification_status).toBe('company_claim');
    expect(p.source_url).toBe('https://example.ru/about');
  });
  it('does not overwrite existing values and flags conflicts', () => {
    const full = profile(); full.profile.identity.official_name = 'Старое имя';
    const b = workbook(); answer(b, 'official_name', 'Новое имя');
    expect(parse(b, full).proposals[0].conflict_note).toContain('Старое имя');
    expect(full.profile.identity.official_name).toBe('Старое имя');
  });
  it('rejects a brief for another domain', () => {
    const b = workbook(); b.Sheets['Инструкция'].B4 = { t: 's', v: 'https://another.ru' };
    expect(() => parse(b)).toThrow('не совпадает');
  });
  it('rejects formulas even with cached values', () => {
    const b = workbook(); b.Sheets['Компания'].D2 = { t: 's', v: 'Компания', f: 'A1' };
    expect(() => parse(b)).toThrow('формулу');
  });
  it('rejects executable links', () => {
    const b = workbook(); answer(b, 'official_name', 'Компания'); b.Sheets['Компания'].E2 = { t: 's', v: 'javascript:alert(1)' };
    expect(() => parse(b)).toThrow('полную ссылку');
  });
  it('deduplicates saved fields and repeated pending imports', () => {
    const b = workbook(); answer(b, 'official_name', 'Компания');
    const first = parse(b).proposals; const full = profile(); full.profile.pending_proposals = first;
    expect(parse(b, full).proposals).toHaveLength(0);
    expect(mergeBriefProposals(first, parse(b).proposals)).toHaveLength(1);
    full.profile.identity.official_name = 'Компания'; full.profile.pending_proposals = [];
    expect(parse(b, full).skipped).toBe(1);
  });
  it('preserves product descriptions and service page links', () => {
    const b = workbook(); XLSX.utils.sheet_add_aoa(b.Sheets['Товары'], [['Насос', 'Промышленный насос', 'https://example.ru/pump']], { origin: 'A2' });
    XLSX.utils.sheet_add_aoa(b.Sheets['Услуги'], [['Монтаж', 'Установка насоса', 'https://example.ru/install']], { origin: 'A2' });
    const result = parse(b); const full = profile();
    expect(applyProposalToProfile(full.profile, result.proposals[0]).newProduct).toEqual({ name: 'Насос', description: 'Промышленный насос', page_url: 'https://example.ru/pump' });
    expect(applyProposalToProfile(full.profile, result.proposals[1]).newService?.page_url).toBe('https://example.ru/install');
  });
});