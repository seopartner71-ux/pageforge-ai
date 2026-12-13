import ExcelJS from 'exceljs';
import { Chart, registerables } from 'chart.js';
import { CompetitorRow, COMPETITOR_COLUMNS } from './parseCompetitorsCsv';
import { COMPETITOR_METRIC_GUIDE, COMPETITOR_READING_NOTES } from './metricGlossary';

Chart.register(...registerables);

// Фирменные цвета
const ORANGE = 'FFE8834A';
const ZEBRA = 'FFF9F9F9';
const WHITE = 'FFFFFFFF';
const BORDER_GRAY = 'FFD0D0D0';
const SITE_BAR_COLORS = ['#378ADD', '#EF9F27', '#1D9E75', '#7F77DD', '#EC4899', '#06B6D4', '#F43F5E', '#10B981'];

const ARIAL_10 = { name: 'Arial', size: 10 } as const;
const ARIAL_10_BOLD_WHITE = { name: 'Arial', size: 10, bold: true, color: { argb: WHITE } } as const;

const thinBorder = {
  top: { style: 'thin' as const, color: { argb: BORDER_GRAY } },
  left: { style: 'thin' as const, color: { argb: BORDER_GRAY } },
  bottom: { style: 'thin' as const, color: { argb: BORDER_GRAY } },
  right: { style: 'thin' as const, color: { argb: BORDER_GRAY } },
};

const METRICS = COMPETITOR_COLUMNS.filter((c) => c.key !== 'domain');

function saveBlob(buffer: ArrayBuffer, filename: string) {
  const blob = new Blob([buffer], {
    type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
  });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  a.remove();
  URL.revokeObjectURL(url);
}

async function renderChartPng(config: any, width = 560, height = 320): Promise<string> {
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  canvas.style.position = 'fixed';
  canvas.style.left = '-99999px';
  document.body.appendChild(canvas);
  const ctx = canvas.getContext('2d')!;
  ctx.fillStyle = '#FFFFFF';
  ctx.fillRect(0, 0, width, height);
  const chart = new Chart(ctx, {
    ...config,
    options: {
      ...(config.options || {}),
      responsive: false,
      animation: false,
      devicePixelRatio: 2,
    },
  });
  await new Promise((r) => setTimeout(r, 50));
  const dataUrl = canvas.toDataURL('image/png');
  chart.destroy();
  canvas.remove();
  return dataUrl;
}

const dataUrlToBase64 = (d: string) => d.split(',')[1];

// Простая очистка markdown → plain text для вставки в Excel
function stripMarkdown(md: string): string {
  return md
    .replace(/^#{1,6}\s+/gm, '')          // заголовки
    .replace(/\*\*(.+?)\*\*/g, '$1')      // bold
    .replace(/\*(.+?)\*/g, '$1')          // italic
    .replace(/`(.+?)`/g, '$1')            // inline code
    .replace(/^\s*[-*+]\s+/gm, '• ')      // списки
    .replace(/\|.*\|/g, '')               // таблицы - пропускаем (в файле уже есть данные)
    .replace(/^[-:|\s]+$/gm, '')          // разделители таблиц
    .replace(/\n{3,}/g, '\n\n')
    .trim();
}

export async function exportCompetitorsXlsx(
  rows: CompetitorRow[],
  baseName = 'competitors',
  aiMarkdown?: string | null,
) {
  if (rows.length === 0) return;

  const domains = rows.map((r) => r.domain);

  const wb = new ExcelJS.Workbook();
  wb.creator = 'PageForge';
  wb.created = new Date();

  // ============================================================
  // ЛИСТ "Конкуренты"
  // Слева (A..): таблица метрик. Справа: 4 графика 2×2. Снизу: AI-текст.
  // ============================================================
  const ws = wb.addWorksheet('Конкуренты');
  ws.views = [{ showGridLines: false }];

  const totalDataCols = 1 + domains.length;

  // Шапка таблицы (строка 1)
  const headerRow = ws.getRow(1);
  headerRow.height = 32;
  headerRow.getCell(1).value = 'Показатель оценки';
  domains.forEach((d, i) => {
    headerRow.getCell(i + 2).value = d;
  });
  for (let c = 1; c <= totalDataCols; c++) {
    const cell = headerRow.getCell(c);
    cell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: ORANGE } };
    cell.font = ARIAL_10_BOLD_WHITE;
    cell.alignment = { horizontal: 'center', vertical: 'middle', wrapText: true };
    cell.border = thinBorder;
  }

  // Строки метрик
  METRICS.forEach((metric, idx) => {
    const rowIdx = idx + 2;
    const row = ws.getRow(rowIdx);
    row.getCell(1).value = metric.label;
    const explanation = COMPETITOR_METRIC_GUIDE.find((m) => m.key === metric.key);
    if (explanation) row.getCell(1).note = `${explanation.meaning}\n${explanation.interpretation}`;

    const values = rows.map((r) => Number(r[metric.key]) || 0);
    values.forEach((v, i) => {
      row.getCell(i + 2).value = v;
      row.getCell(i + 2).numFmt = '#,##0';
    });

    const max = Math.max(...values);
    const nonZero = values.filter((v) => v > 0);
    const min = nonZero.length ? Math.min(...nonZero) : null;
    const allEqual = min !== null && max === min;
    const higherBetter = metric.higherIsBetter !== false;
    const isZebra = idx % 2 === 1;

    for (let c = 1; c <= totalDataCols; c++) {
      const cell = row.getCell(c);
      cell.font = ARIAL_10;
      cell.border = thinBorder;
      cell.alignment = {
        vertical: 'middle',
        horizontal: c === 1 ? 'left' : 'right',
        wrapText: true,
      };
      cell.fill = {
        type: 'pattern',
        pattern: 'solid',
        fgColor: { argb: isZebra ? ZEBRA : WHITE },
      };
    }

    if (!allEqual) {
      values.forEach((v, i) => {
        const cell = row.getCell(i + 2);
        const isBest = higherBetter ? v === max && v > 0 : v === min && v > 0;
        const isWorst = higherBetter ? v === min && v > 0 : v === max && v > 0;
        if (isBest) {
          cell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FFD1FAE5' } };
          cell.font = { name: 'Arial', size: 10, bold: true, color: { argb: 'FF065F46' } };
        } else if (isWorst) {
          cell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FFFEE2E2' } };
          cell.font = { name: 'Arial', size: 10, bold: true, color: { argb: 'FF991B1B' } };
        }
      });
    }
  });

  // Ширина колонок таблицы
  ws.getColumn(1).width = 30;
  for (let c = 2; c <= totalDataCols; c++) ws.getColumn(c).width = 20;

  // ============================================================
  // ГРАФИКИ 2×2 - справа от таблицы
  // ExcelJS позиционирует картинки по col/row (0-индекс). Старт справа от таблицы + 1 пустая колонка.
  // Высота картинки 320px ≈ 16 строк по 20px. Ширина 560px ≈ 8 колонок по 70px.
  // ============================================================
  const labels = domains;
  const colors = labels.map((_, i) => SITE_BAR_COLORS[i % SITE_BAR_COLORS.length]);

  const chartStartCol = totalDataCols + 1; // отступ 1 колонка
  const chartColSpan = 9;                   // ширина графика в колонках
  const chartRowSpan = 17;                  // высота графика в строках

  // Зададим ширину колонок под графики, чтобы они не растягивались
  for (let c = chartStartCol + 1; c <= chartStartCol + chartColSpan * 2 + 2; c++) {
    ws.getColumn(c).width = 10;
  }

  const chartConfigs = [
    {
      title: 'Трафик по доменам',
      config: {
        type: 'bar',
        data: {
          labels,
          datasets: [{
            label: 'Трафик',
            data: rows.map((r) => Number(r.traffic) || 0),
            backgroundColor: colors,
          }],
        },
        options: {
          plugins: {
            title: { display: true, text: 'Трафик по доменам', font: { size: 14, weight: 'bold' } },
            legend: { display: false },
          },
          scales: { y: { beginAtZero: true } },
        },
      },
    },
    {
      title: 'Бюджет в контексте',
      config: {
        type: 'bar',
        data: {
          labels,
          datasets: [{
            label: 'Бюджет в контексте',
            data: rows.map((r) => Number(r.contextBudget) || 0),
            backgroundColor: colors,
          }],
        },
        options: {
          plugins: {
            title: { display: true, text: 'Бюджет в контексте', font: { size: 14, weight: 'bold' } },
            legend: { display: false },
          },
          scales: { y: { beginAtZero: true } },
        },
      },
    },
    {
      title: 'Видимость и позиции в ТОП-1',
      config: {
        type: 'bar',
        data: {
          labels,
          datasets: [
            { label: 'Видимость', data: rows.map((r) => Number(r.visibility) || 0), backgroundColor: '#378ADD' },
            { label: 'В топ 1', data: rows.map((r) => Number(r.top1) || 0), backgroundColor: '#EF9F27' },
          ],
        },
        options: {
          plugins: {
            title: { display: true, text: 'Видимость и позиции в ТОП-1', font: { size: 14, weight: 'bold' } },
            legend: { position: 'bottom' },
          },
          scales: { y: { beginAtZero: true } },
        },
      },
    },
    {
      title: 'Распределение по ТОП-позициям',
      config: {
        type: 'bar',
        data: {
          labels,
          datasets: [
            { label: 'ТОП-1', data: rows.map((r) => Number(r.top1) || 0), backgroundColor: '#1D9E75' },
            { label: 'ТОП-3', data: rows.map((r) => Number(r.top3) || 0), backgroundColor: '#378ADD' },
            { label: 'ТОП-10', data: rows.map((r) => Number(r.top10) || 0), backgroundColor: '#EF9F27' },
          ],
        },
        options: {
          plugins: {
            title: { display: true, text: 'Распределение по ТОП-позициям', font: { size: 14, weight: 'bold' } },
            legend: { position: 'bottom' },
          },
          scales: { y: { beginAtZero: true } },
        },
      },
    },
  ];

  for (let i = 0; i < chartConfigs.length; i++) {
    const png = await renderChartPng(chartConfigs[i].config);
    const imgId = wb.addImage({ base64: dataUrlToBase64(png), extension: 'png' });
    const gridX = i % 2; // 0=левый столбец графиков, 1=правый
    const gridY = Math.floor(i / 2);
    const col = chartStartCol + gridX * (chartColSpan + 1);
    const row = gridY * (chartRowSpan + 1);
    ws.addImage(imgId, {
      tl: { col, row },
      ext: { width: 560, height: 320 },
    });
  }

  // ============================================================
  // AI-АНАЛИЗ - снизу под таблицей данных, с переносом строк
  // ============================================================
  if (aiMarkdown && aiMarkdown.trim()) {
    const aiStartRow = METRICS.length + 4; // 1 шапка + N метрик + 2 пустые
    // Заголовок секции
    const titleRow = ws.getRow(aiStartRow);
    titleRow.getCell(1).value = 'AI-анализ конкурентов';
    titleRow.getCell(1).font = { name: 'Arial', size: 12, bold: true, color: { argb: 'FF1A1A1A' } };
    titleRow.height = 22;

    // Контент
    const plain = stripMarkdown(aiMarkdown);
    const contentRow = ws.getRow(aiStartRow + 1);
    const cell = contentRow.getCell(1);
    cell.value = plain;
    cell.font = ARIAL_10;
    cell.alignment = { vertical: 'top', horizontal: 'left', wrapText: true };
    // Объединяем по ширине таблицы данных
    ws.mergeCells(aiStartRow + 1, 1, aiStartRow + 1, totalDataCols);
    // Высоту считаем грубо: ~80 символов в строку при ширине таблицы
    const lines = plain.split('\n').reduce((acc, l) => acc + Math.max(1, Math.ceil(l.length / 80)), 0);
    contentRow.height = Math.min(600, Math.max(60, lines * 14));
  }

  // ============================================================
  // ЛИСТ "Сырые данные" - backup плоской таблицы
  // ============================================================
  const raw = wb.addWorksheet('Сырые данные');
  raw.views = [{ showGridLines: false }];
  const rawHeaders = COMPETITOR_COLUMNS.map((c) => c.label);
  const rawHeaderRow = raw.addRow(rawHeaders);
  rawHeaderRow.height = 22;
  rawHeaders.forEach((_, i) => {
    const c = rawHeaderRow.getCell(i + 1);
    c.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: ORANGE } };
    c.font = ARIAL_10_BOLD_WHITE;
    c.alignment = { horizontal: 'center', vertical: 'middle', wrapText: true };
    c.border = thinBorder;
  });

  rows.forEach((r, idx) => {
    const line = COMPETITOR_COLUMNS.map((col) =>
      col.numeric ? Number(r[col.key]) || 0 : (r[col.key] as string)
    );
    const rowEl = raw.addRow(line);
    const isZebra = idx % 2 === 1;
    for (let i = 1; i <= COMPETITOR_COLUMNS.length; i++) {
      const c = rowEl.getCell(i);
      c.font = ARIAL_10;
      c.border = thinBorder;
      c.alignment = {
        vertical: 'middle',
        horizontal: i === 1 ? 'left' : 'right',
      };
      if (COMPETITOR_COLUMNS[i - 1].numeric) c.numFmt = '#,##0';
      c.fill = {
        type: 'pattern',
        pattern: 'solid',
        fgColor: { argb: isZebra ? ZEBRA : WHITE },
      };
    }
  });

  raw.getColumn(1).width = 28;
  for (let i = 2; i <= COMPETITOR_COLUMNS.length; i++) raw.getColumn(i).width = 16;

  if (aiMarkdown?.trim()) {
    const expert = wb.addWorksheet('Экспертный разбор');
    expert.views = [{ showGridLines: false }];
    expert.getColumn(1).width = 120;
    expert.getCell('A1').value = 'Экспертный разбор конкурентов';
    expert.getCell('A1').font = { name: 'Arial', size: 16, bold: true };
    expert.getRow(1).height = 30;
    expert.getCell('A2').value = 'Выводы по загруженной выборке. Оценки сервиса не равны подтверждённым посещениям и расходам.';
    expert.getCell('A2').font = ARIAL_10;
    expert.getCell('A2').alignment = { wrapText: true, vertical: 'top' };
    expert.getRow(2).height = 30;
    // Preserve comparison tables as readable lines rather than dropping their evidence.
    aiMarkdown.split('\n').filter((line) => line.trim() && !/^\s*\|?\s*:?-{3,}/.test(line)).forEach((line) => {
      const heading = /^#{1,6}\s/.test(line);
      const text = line.replace(/^#{1,6}\s+/, '').replace(/\*\*(.+?)\*\*/g, '$1').replace(/`(.+?)`/g, '$1').replace(/^\s*[-*+]\s+/, '• ').replace(/^\||\|$/g, '').replace(/\s*\|\s*/g, ' — ').trim();
      const row = expert.addRow([text]);
      row.getCell(1).font = { name: 'Arial', size: heading ? 12 : 11, bold: heading };
      row.getCell(1).alignment = { wrapText: true, vertical: 'top' };
      row.height = Math.min(409, Math.max(heading ? 30 : 24, Math.ceil(text.length / 105) * 16 + 8));
      if (heading) row.getCell(1).fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: ZEBRA } };
    });
    expert.pageSetup = { paperSize: 9, orientation: 'portrait', fitToPage: true, fitToWidth: 1, fitToHeight: 0 };
  }

  // Client-facing glossary keeps the original comparison layout unchanged.
  const glossary = wb.addWorksheet('Расшифровка метрик');
  glossary.views = [{ showGridLines: false, state: 'frozen', ySplit: 8 }];
  glossary.columns = [{ width: 28 }, { width: 65 }, { width: 85 }];
  glossary.mergeCells('A1:C1');
  glossary.getCell('A1').value = 'Как читать анализ конкурентов';
  glossary.getCell('A1').font = { name: 'Arial', size: 14, bold: true };
  glossary.getRow(1).height = 28;
  COMPETITOR_READING_NOTES.forEach((note, i) => {
    const n = i + 3;
    glossary.mergeCells(n, 1, n, 3);
    glossary.getCell(n, 1).value = note;
    glossary.getCell(n, 1).font = ARIAL_10;
    glossary.getCell(n, 1).alignment = { vertical: 'top', wrapText: true };
    glossary.getRow(n).height = 36;
  });
  const guideHeader = glossary.getRow(8);
  ['Показатель', 'Что означает', 'Как трактовать клиенту'].forEach((value, i) => {
    const cell = guideHeader.getCell(i + 1);
    cell.value = value;
    cell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: ORANGE } };
    cell.font = ARIAL_10_BOLD_WHITE;
    cell.alignment = { wrapText: true, vertical: 'middle' };
    cell.border = thinBorder;
  });
  guideHeader.height = 26;
  COMPETITOR_METRIC_GUIDE.forEach((metric, i) => {
    const line = glossary.getRow(i + 9);
    line.values = [COMPETITOR_COLUMNS.find((c) => c.key === metric.key)?.label, metric.meaning, metric.interpretation];
    line.height = 66;
    line.eachCell((cell) => {
      cell.font = ARIAL_10;
      cell.alignment = { wrapText: true, vertical: 'top' };
      cell.border = thinBorder;
      cell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: i % 2 ? ZEBRA : WHITE } };
    });
  });
  glossary.pageSetup = { orientation: 'landscape', paperSize: 9, fitToPage: true, fitToWidth: 1, fitToHeight: 0, printTitlesRow: '8:8' };

  // Сохранение
  const buffer = await wb.xlsx.writeBuffer();
  const date = new Date().toISOString().slice(0, 10);
  saveBlob(buffer as ArrayBuffer, `${baseName}_${date}.xlsx`);
}
