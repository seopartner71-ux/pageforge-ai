import { describe, expect, it } from 'vitest';
import { Packer } from 'docx';
import { analyzeSiteSpeed, runPageChecks, validatePageUrls, type PageCheck } from './batch';
import { buildSiteSpeedDocx } from './exportPageSpeedReport';
import { validateExpertReport } from '../../../supabase/functions/pagespeed-expert/validate';
const metrics = { score: 42, opportunities: [{ id: 'render-blocking-resources', title: 'CSS', description: '', score: 0.2, scoreDisplayMode: 'numeric', severity: 'critical' as const, savingsMs: 900 }], diagnostics: [], failed: [] };
const pages: PageCheck[] = ['/', '/catalog/', '/product/'].map(path => ({ url: `https://example.ru${path}`, results: { mobile: metrics, desktop: { ...metrics, score: 80 } }, status: 'complete', errors: {} }));
describe('PageSpeed batch rules', () => {
  it('accepts five pages but rejects six', () => {
    expect(validatePageUrls(Array.from({ length: 5 }, (_, i) => `example.ru/${i}`))).toHaveLength(5);
    expect(() => validatePageUrls(Array.from({ length: 6 }, (_, i) => `example.ru/${i}`))).toThrow();
  });
  it('requires one site, rejects unrelated subdomains and preserves paths', () => {
    expect(validatePageUrls(['example.ru/a', 'https://www.example.ru/b'])).toEqual(['https://example.ru/a', 'https://www.example.ru/b']);
    expect(() => validatePageUrls(['example.ru', 'other.ru'])).toThrow();
    expect(() => validatePageUrls(['example.ru', 'shop.example.ru'])).toThrow();
  });
  it('rejects duplicate normalized addresses and non-HTTP protocols', () => {
    expect(() => validatePageUrls(['example.ru', 'https://example.ru/#test'])).toThrow();
    expect(() => validatePageUrls(['ftp://example.ru'])).toThrow();
  });
  it('runs at most two device requests concurrently and keeps partial failures', async () => {
    let active = 0, maximum = 0;
    const results = await runPageChecks(pages.map(p => p.url), async (url, strategy) => {
      active++; maximum = Math.max(maximum, active);
      await new Promise(resolve => setTimeout(resolve, 2)); active--;
      if (url.endsWith('/catalog/') && strategy === 'mobile') throw new Error('quota');
      return metrics;
    }, () => {});
    expect(maximum).toBe(2);
    expect(results).toHaveLength(3);
    expect(results[1]?.status).toBe('partial');
    expect(results[1]?.results.mobile).toBeUndefined();
    expect(results[1]?.errors.mobile).toBe('quota');
  });
  it('merges device and page duplicates while preserving three affected URLs', () => {
    const analysis = analyzeSiteSpeed(pages);
    expect(analysis.issues).toHaveLength(1);
    expect(analysis.issues[0]?.pages.map(p => p.url)).toEqual(pages.map(p => p.url));
    expect(analysis.issues[0]?.repeated).toBe(true);
  });
  it('labels a response without a performance score as partial, not a complete measurement', async () => {
    const results = await runPageChecks(['https://example.ru/'], async (_, strategy) => ({ ...metrics, score: strategy === 'mobile' ? null : 99 }), () => {});
    expect(results[0]?.status).toBe('partial');
    expect(results[0]?.results.mobile?.score).toBeNull();
    expect(results[0]?.results.desktop?.score).toBe(99);
  });
  it('does not count failed pages as measured or treat missing data as zero', () => {
    const analysis = analyzeSiteSpeed([...pages, { url: 'https://example.ru/error', results: {}, errors: {}, status: 'error' }]);
    expect(analysis.measuredCount).toBe(3);
    expect(analysis.requestedCount).toBe(4);
  });
  it('rejects invented AI task IDs and duplicate tasks', () => {
    const task = { id: 'render-blocking-resources', rationale: 'Measured', steps: ['Fix'], acceptance: 'Remeasure' };
    expect(validateExpertReport({ summary: 'Report', tasks: [task, task, { ...task, id: 'invented' }] }, [task.id]).tasks).toEqual([task]);
  });
  it('exports a complete multi-page Word document', async () => {
    const blob = await Packer.toBlob(buildSiteSpeedDocx(pages, { summary: 'Expert conclusion', limitations: ['Sample only'], tasks: [] }));
    expect(blob.size).toBeGreaterThan(5000);
  });
});