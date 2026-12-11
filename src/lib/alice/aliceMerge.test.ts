import { expect, test } from 'vitest';
import { parseAliceFiles } from './parseAliceXlsx';

const fake = (name: string, text: string) => {
  const b = new TextEncoder().encode('\uFEFF' + text);
  return { name, arrayBuffer: async () => b.buffer } as unknown as File;
};

test('Keys.so CSV is recognised and merged with Alice export by query without summing frequency', async () => {
  const keyso = fake('site.ru.ai-answers.msk.csv',
    'Запрос;Частотность;"""!Частотность""";"""[!Частотность]""";Ответ ИИ;Источники;Дата\n' +
    '"бирки на заказ";50;5;5;"Ответ с [```1```](https://site.ru/a)\nвторая строка";"https://site.ru/a\nhttps://other.ru/b";2026-12-02 10:00:00.000\n');
  const alice = fake('alice.csv', 'Запрос;Частотность;Ответ ИИ;Источники\nБирки на заказ;50;;https://third.ru/c\nминитираж;28;Текст без бренда;\n');
  const p = await parseAliceFiles([keyso, alice], 'Сайт', 'site.ru');
  expect(p.sourceFiles.map((f) => f.kind)).toEqual(['keyso', 'alice']);
  expect(p.rows).toHaveLength(2);
  expect(p.mergedDuplicates).toBe(1);
  const r = p.rows.find((x) => x.query === 'бирки на заказ')!;
  expect(r.frequency).toBe(50);
  expect(r.origins).toEqual(['Кейсо', 'Выгрузка Алисы']);
  expect(r.measuredAt).toBe('2026-12-02');
  expect(r.citedDomains.sort()).toEqual(['other.ru', 'site.ru', 'third.ru']);
  expect(r.brandCited).toBe(true);
  expect(p.totals.totalFrequency).toBe(78);
});

import { buildInitialAliceReport } from './aliceAnalysis';
import { competitorsByCluster, findDiscrepancies, ownPagesInAnswers } from './aliceSourceInsights';

test('discrepancies, competitors per cluster and own pages come from merged sources', async () => {
  const keyso = fake('x.ai-answers.csv', 'Запрос;Частотность;Ответ ИИ;Источники;Дата\n' +
    'бирки на заказ;50;"Делает site.ru";"https://site.ru/birki?utm=1\nhttps://rival.ru/a";2026-11-01\n' +
    'наклейки;10;"Ответ";"https://rival.ru/b";2026-12-01\n');
  const alice = fake('alice.csv', 'Запрос;Частотность;Ответ ИИ;Источники\nбирки на заказ;50;Обычный ответ без упоминания;https://rival.ru/c\n');
  const p = await parseAliceFiles([keyso, alice], 'Сайт', 'site.ru');
  const report = buildInitialAliceReport(p, { niche: '', region: '' });
  const d = findDiscrepancies(report.queries);
  expect(d).toHaveLength(1);
  expect(d[0].withBrand[0]).toContain('Кейсо');
  expect(d[0].withoutBrand[0]).toContain('Выгрузка Алисы');
  expect(ownPagesInAnswers(report.queries).map((x) => x.url)).toEqual(['https://site.ru/birki']);
  const comp = competitorsByCluster(report.queries, 'site.ru');
  expect(comp.every((c) => c.domain === 'rival.ru')).toBe(true);
  expect(comp.some((c) => c.domain === 'site.ru')).toBe(false);
  const dq = report.dataQuality.checks.find((c) => c.id === 'sources-dates')!;
  expect(dq.status).toBe('warn'); // 30 days spread
});
