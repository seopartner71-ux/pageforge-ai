import { describe, expect, test } from 'vitest';
import ExcelJS from 'exceljs';
import type { AliceParsed } from './parseAliceXlsx';
import {
  applyAiEnrichment,
  buildInitialAliceReport,
  relevanceToPriority,
} from './aliceAnalysis';
import { buildAliceReportXlsxBuffer } from './exportAliceReportXlsx';

function makeEmptyMeasurementParsed(): AliceParsed {
  return {
    brand: 'Доктор ОСТ',
    domain: 'dr-ost.ru',
    sourceFileName: 'dr-ost-empty.xlsx',
    sourceFiles: [], mergedDuplicates: 0,
    columns: { hasFrequencyColumn: true, hasAnswerColumn: true, hasSourcesColumn: true },
    rows: [
      {
        query: 'лечение артроза коленного сустава',
        frequency: 0, exactFrequency: 0, phraseFrequency: 0,
        aiAnswer: '', sources: [], citations: [], citedDomains: [],
        brandMentioned: false, brandCited: false, hasAnswer: false, origins: ['Выгрузка Алисы'], measuredAt: '',
      },
      {
        query: 'синдром запястного канала лечение уфа',
        frequency: 0, exactFrequency: 0, phraseFrequency: 0,
        aiAnswer: '', sources: [], citations: [], citedDomains: [],
        brandMentioned: false, brandCited: false, hasAnswer: false, origins: ['Выгрузка Алисы'], measuredAt: '',
      },
      {
        query: 'синовит мкб 10',
        frequency: 0, exactFrequency: 0, phraseFrequency: 0,
        aiAnswer: '', sources: [], citations: [], citedDomains: [],
        brandMentioned: false, brandCited: false, hasAnswer: false, origins: ['Выгрузка Алисы'], measuredAt: '',
      },
      {
        query: 'свф',
        frequency: 0, exactFrequency: 0, phraseFrequency: 0,
        aiAnswer: '', sources: [], citations: [], citedDomains: [],
        brandMentioned: false, brandCited: false, hasAnswer: false, origins: ['Выгрузка Алисы'], measuredAt: '',
      },
    ],
    totals: {
      queries: 4,
      totalFrequency: 0,
      totalExact: 0,
      rowsWithFrequency: 0,
      answeredQueries: 0,
      rowsWithSources: 0,
      brandMentions: 0,
      brandCitations: 0,
      totalCitations: 0,
      visibilityPct: null,
      citationSharePct: null,
    },
    topDomains: [],
    sourceTypes: [],
  };
}

describe('Alice visibility analysis and Excel client report', () => {
  test('flags empty answers/sources/frequencies as unreliable rather than 0% visibility', () => {
    const report = buildInitialAliceReport(makeEmptyMeasurementParsed(), {
      niche: 'медицинский центр, лечение суставов и позвоночника',
      region: '',
    });

    expect(report.dataQuality.measurementReliable).toBe(false);
    expect(report.dataQuality.overallStatus).toBe('fail');
    expect(report.dataQuality.checks).toHaveLength(6);
    expect(report.parsed.totals.visibilityPct).toBeNull();
    expect(report.queries[0].brandStatus).toBe('—');
    expect(report.summary.otherRegionGeoCount).toBe(1);
    expect(report.summary.excludedCount).toBe(1);
    expect(report.actionPlan[0].stage).toContain('Перезамер');
  });

  test('maps relevance to deterministic priorities and recomputes summaries after AI enrichment', () => {
    expect(relevanceToPriority('Высокая')).toBe('P1');
    expect(relevanceToPriority('Средняя')).toBe('P2');
    expect(relevanceToPriority('Низкая')).toBe('P3');
    expect(relevanceToPriority('Вне профиля')).toBe('Исключить');

    const initial = buildInitialAliceReport(makeEmptyMeasurementParsed(), {
      niche: 'медцентр',
      region: 'Челябинск',
    });
    const enriched = applyAiEnrichment(initial, {
      queries: [
        { index: 1, cluster: 'Болезни суставов', topic: 'Артроз коленного сустава', query_format: 'Лечение / что делать', relevance: 'Высокая', comment: '' },
        { index: 2, cluster: 'Болезни суставов', topic: 'Синдром запястного канала', query_format: 'Лечение / что делать', relevance: 'Низкая', comment: 'Гео-хвост другого региона: Уфа' },
        { index: 3, cluster: 'Болезни суставов', topic: 'Артроз коленного сустава', query_format: 'Код МКБ-10', relevance: 'Высокая', comment: '' },
        { index: 4, cluster: 'Вне профиля / шум', topic: 'Вне профиля / шум', query_format: 'Короткий термин', relevance: 'Вне профиля', comment: 'Нерелевантный запрос' },
      ],
      cluster_advice: [{ cluster: 'Болезни суставов', what_to_do: 'Создать страницы заболеваний с врачом-автором.' }],
      topic_specs: [{ topic: 'Артроз коленного сустава', material_type: 'Страница заболевания', must_include: 'Симптомы, МКБ-10, врач-автор, FAQ', schema_org: 'MedicalCondition + FAQPage' }],
      conclusions: ['Замер необходимо повторить: выгрузка не содержит ответов Алисы.'],
      action_plan: [{ stage: '1. Перезамер', task: 'Собрать ответы Алисы', result: 'Полная таблица', timeline: 'Неделя 1', priority: 'Критично', metric: '100% ответов' }],
    });

    expect(enriched.summary.activeClusters).toBe(1);
    expect(enriched.summary.targetPages).toBe(2);
    expect(enriched.summary.p1Count).toBe(2);
    expect(enriched.summary.excludedCount).toBe(1);
    expect(enriched.referenceFormatLabel).toBe('Код МКБ-10');
    expect(enriched.summary.referenceCount).toBe(1);
  });

  test('generates 8-tab client Excel workbook with live formulas and Системное SEO branding', async () => {
    const report = buildInitialAliceReport(makeEmptyMeasurementParsed(), {
      niche: 'медицинский центр',
      region: 'Челябинск',
    });
    const buf = await buildAliceReportXlsxBuffer(report);
    const wb = new ExcelJS.Workbook();
    await wb.xlsx.load(buf);

    expect(wb.creator).toBe('Системное SEO');
    expect(wb.worksheets.map((w) => w.name)).toEqual([
      'О проекте',
      'Резюме',
      'Качество данных',
      'Запросы',
      'Кластеры',
      'Темы и страницы',
      'План работ',
      'Словарь',
    ]);

    const wsQueries = wb.getWorksheet('Запросы')!;
    const prioCell = wsQueries.getCell('G5').value as ExcelJS.CellFormulaValue;
    expect(prioCell.formula).toContain('IF(F5="Высокая","P1"');

    const wsSummary = wb.getWorksheet('Резюме')!;
    const countFormula = wsSummary.getCell('B13').value as ExcelJS.CellFormulaValue;
    expect(countFormula.formula).toBe('COUNTA(Запросы!$B$5:$B$8)');

    // Ensure zero internal service name leakage
    let fullText = '';
    wb.worksheets.forEach((ws) => {
      ws.eachRow((row) => {
        row.eachCell((cell) => {
          if (typeof cell.value === 'string') fullText += ' ' + cell.value;
        });
      });
    });
    expect(fullText).toContain('Системное SEO');
    expect(fullText).not.toMatch(/SEO-Аудит|PageForge/i);
  });
});