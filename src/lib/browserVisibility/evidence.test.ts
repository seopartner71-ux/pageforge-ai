import { describe, it, expect } from 'vitest';
import { normalizeEvidence, normalizeQueries, summarizeChecks, hostMatches, platformUrl, buildBrowserTask } from '../../../supabase/functions/_shared/browser-visibility';
const valid = { status: 'captured', query_submitted: true, answer_complete: true, answer_text: 'Компания РДР предлагает рукава.', answer_url: 'https://chatgpt.com/c/observed', sources: [{ url: 'https://rdr71.ru/catalog', title: 'Каталог' }] };
describe('browser visibility evidence', () => {
  it('records answer-only brand and exact citation domain', () => {
    expect(normalizeEvidence(valid, 'chatgpt', 'Компания РДР', 'rdr71.ru')).toMatchObject({ status: 'captured', brand_mentioned: true, domain_linked: true });
  });
  it('does not count lookalike domains or bare domain text as a link', () => {
    const result = normalizeEvidence({ ...valid, answer_text: 'rdr71.ru', sources: [{ url: 'https://rdr71.ru.evil.example/a' }] }, 'chatgpt', 'РДР', 'rdr71.ru');
    expect(result.domain_linked).toBe(false);
    expect(hostMatches('https://rdr71.ru.evil.example', 'rdr71.ru')).toBe(false);
  });
  it('keeps missing and incomplete responses null', () => {
    for (const raw of [null, 'broken JSON', { ...valid, status: 'unavailable' }, { ...valid, answer_complete: false }, { ...valid, query_submitted: false }, { ...valid, answer_url: 'https://example.com' }]) {
      expect(normalizeEvidence(raw, 'chatgpt', 'Компания РДР', 'rdr71.ru')).toMatchObject({ status: 'unavailable', brand_mentioned: null, domain_linked: null, answer_text: null });
    }
  });
  it('cannot use provider claims to manufacture metrics', () => {
    expect(normalizeEvidence({ ...valid, answer_text: 'Другие компании.', brand_mentioned: true }, 'chatgpt', 'Компания РДР', 'rdr71.ru').brand_mentioned).toBe(false);
  });
  it('excludes unavailable and failed checks from the visibility denominator', () => {
    expect(summarizeChecks([{ status: 'captured', brand_mentioned: true, domain_linked: false }, { status: 'failed', brand_mentioned: null, domain_linked: null }, { status: 'unavailable', brand_mentioned: null, domain_linked: null }])).toEqual({ total: 3, captured: 1, mentions: 1, linked: 0, visibility: 100 });
    expect(summarizeChecks([]).visibility).toBeNull();
  });
  it('allows up to 20 real queries and rejects overflow or invalid input', () => {
    expect(normalizeQueries(Array.from({ length: 20 }, (_, i) => `Запрос ${i}`))).toHaveLength(20);
    expect(() => normalizeQueries(Array.from({ length: 21 }, (_, i) => `Запрос ${i}`))).toThrow();
    expect(() => normalizeQueries(['x'])).toThrow();
    expect(normalizeQueries([' Запрос ', 'Запрос'])).toEqual(['Запрос']);
  });
  it('rejects active URL schemes and cross-platform response URLs', () => {
    expect(platformUrl('javascript:alert(1)', 'chatgpt')).toBeNull();
    expect(platformUrl('https://chatgpt.com.evil.example', 'chatgpt')).toBeNull();
    expect(normalizeEvidence({ ...valid, sources: [{ url: 'javascript:alert(1)' }, { url: 'http://127.0.0.1' }] }, 'chatgpt', 'Компания РДР', 'rdr71.ru').sources).toEqual([]);
  });
  it('does not put the target brand into browser instructions', () => {
    expect(buildBrowserTask('chatgpt', 'Лучшие поставщики рукавов', 'ru')).not.toContain('Компания РДР');
  });
});
