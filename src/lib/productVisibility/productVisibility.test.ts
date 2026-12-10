import { describe, expect, it } from 'vitest';
import { toNumber, normalizeSearch, urlKey } from './normalize';
import { computeSearch, weightedCtr, impressionWeightedPosition } from './metrics';
import { priorityFor, buildIssues, buildTasks } from './diagnostics';
import { autoMap, detectKind } from './parse';

describe('товарная видимость: расчёты', () => {
  it('CTR = сумма кликов / сумма показов, а не среднее CTR строк', () => {
    expect(weightedCtr([{ impressions: 10, clicks: 1 }, { impressions: 90, clicks: 0 }])).toBeCloseTo(0.01);
  });
  it('позиция взвешивается по показам', () => {
    expect(impressionWeightedPosition([{ impressions: 9, position: 2 }, { impressions: 1, position: 50 }])).toBeCloseTo(6.8);
  });
  it('числа и проценты разбираются, мусор помечается некорректным', () => {
    expect(toNumber('0.93%')).toBeCloseTo(0.0093);
    expect(toNumber('1 234,5')).toBeCloseTo(1234.5);
    expect(toNumber('')).toBeNull();
    expect(Number.isNaN(toNumber('abc') as number)).toBe(true);
  });
  it('URL сопоставляются без учёта слеша в конце и www', () => {
    expect(urlKey('https://site.ru/catalog/a/1/')).toBe(urlKey('https://www.site.ru/catalog/a/1'));
  });
  it('нет столбца кликов — CTR не выдумывается', () => {
    const headers = ['Запрос', 'Показы'];
    const { rows } = normalizeSearch({ name: 's', headerRow: 0, headers, rows: [['a', 10], ['b', 5]] }, autoMap(headers));
    const m = computeSearch(rows);
    expect(m.totals.clicks).toBeNull();
    expect(m.totals.ctr).toBeNull();
  });
  it('дубликаты и пустые строки не попадают в расчёт', () => {
    const headers = ['Запрос', 'Всего показов', 'Всего кликов'];
    const { rows, quality } = normalizeSearch({ name: 's', headerRow: 0, headers, rows: [['a', 10, 1], ['', '', ''], ['A', 10, 1], ['b', 5, 0]] }, autoMap(headers));
    expect(rows.length).toBe(2);
    expect(quality.duplicateRows).toBe(1);
    expect(quality.emptyRows).toBe(1);
    expect(computeSearch(rows).totals.impressions).toBe(15);
  });
  it('медианы рынка не путаются с показателями магазина', () => {
    const map = autoMap(['Категория', 'Показы', 'Медиана показов', 'CTR', 'Медиана CTR']);
    expect(map.impressions).toBe(1);
    expect(map.medianImpressions).toBe(2);
    expect(detectKind(map)).toBe('market_benchmark');
  });
});

describe('товарная видимость: приоритеты и план', () => {
  it('гипотеза никогда не получает приоритет выше среднего', () => {
    expect(priorityFor(1, 'hypothesis', 3)).toBe('medium');
  });
  it('критический — только подтверждённая проблема большого масштаба', () => {
    expect(priorityFor(1, 'anomaly', 3)).toBe('high');
    expect(priorityFor(0.9, 'confirmed', 3)).toBe('critical');
    expect(priorityFor(0.05, 'confirmed', 3)).toBe('low');
  });
  it('низкий CTR на малой выборке — не подтверждённая и не критическая проблема', () => {
    const headers = ['Запрос', 'Всего показов', 'Всего кликов', 'Список страниц'];
    const data = Array.from({ length: 20 }, (_, i) => [`q${i}`, 10, i === 0 ? 2 : 0, `https://s.ru/catalog/x/${i}`]);
    const { rows } = normalizeSearch({ name: 's', headerRow: 0, headers, rows: data }, autoMap(headers));
    const issues = buildIssues({ version: 1, search: computeSearch(rows), price: null, market: null, cross: null });
    const zc = issues.find((i) => i.id === 'zero_click')!;
    expect(zc.confidence).not.toBe('confirmed');
    expect(zc.priority).not.toBe('critical');
  });
  it('без проблем — нет задач', () => {
    expect(buildTasks([])).toEqual([]);
  });
});
