import {
  Document,
  Packer,
  Paragraph,
  TextRun,
  AlignmentType,
  Table,
  TableRow,
  TableCell,
  WidthType,
  BorderStyle,
  ShadingType,
  PageBreak,
  Header,
  Footer,
  PageNumber,
  LevelFormat,
  VerticalAlign,
} from "docx";
import { saveAs } from "file-saver";
import { analyzeSiteSpeed, type ExpertReport, type PageCheck } from './batch';
import {
  analyzePageSpeed,
  formatBytesRu,
  formatMsRu,
  statusLabelRu,
} from "./analyzePageSpeed";
import {
  allBorders,
  C,
  calloutBox,
  dataCell,
  FONT,
  noBorder,
  PAGE_W,
  priorityColors,
  pText,
  scaleWidths,
  scoreColors,
  sectionHeading,
  statusColors,
  subHeading,
} from "./docxPrimitives";
import type {
  CruxData,
  CruxMetric,
  MergedIssue,
  PageSpeedResults,
  UnifiedPageSpeedAnalysis,
} from "./types";

export type { PageSpeedMetrics, PageSpeedResults } from "./types";

function formatDateRu(d: Date): string {
  return d.toLocaleString("ru-RU", {
    day: "2-digit",
    month: "2-digit",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
  });
}

function bullet(text: string): Paragraph {
  return new Paragraph({
    numbering: { reference: "ps-bullets", level: 0 },
    spacing: { after: 55, line: 250 },
    children: [new TextRun({ text, size: 19, color: C.text, font: FONT })],
  });
}

function formatCruxVal(m: CruxMetric | undefined, kind: "ms" | "cls"): string {
  if (!m) return "—";
  if (kind === "cls") return (m.percentile / 100).toFixed(2).replace(".", ",");
  return m.percentile >= 1000
    ? `${(m.percentile / 1000).toFixed(2).replace(".", ",")} с`
    : `${m.percentile} мс`;
}

function cruxCatRu(cat?: string): { label: string; color: string; bg: string } {
  if (cat === "FAST") return { label: "Хорошо", color: C.goodText, bg: C.goodBg };
  if (cat === "AVERAGE") return { label: "Нужны правки", color: C.warnText, bg: C.warnBg };
  if (cat === "SLOW") return { label: "Плохо", color: C.poorText, bg: C.poorBg };
  return { label: "Нет данных", color: C.muted, bg: C.zebraBg };
}

function formatSavingsLabel(ms: number, bytes: number): string {
  const parts: string[] = [];
  if (ms > 0) parts.push(`~${formatMsRu(ms)}`);
  if (bytes > 0) parts.push(formatBytesRu(bytes));
  return parts.length ? parts.join(" · ") : "Качественный эффект";
}

function buildCover(a: UnifiedPageSpeedAnalysis): (Paragraph | Table)[] {
  const dateStr = formatDateRu(a.checkedAt);
  const mSc = scoreColors(a.mobileScore);
  const dSc = scoreColors(a.desktopScore);
  const overallClr = statusColors(a.overallStatus);
  const halfW = scaleWidths([1, 1]);

  const banner = new Table({
    width: { size: PAGE_W, type: WidthType.DXA },
    columnWidths: [PAGE_W],
    rows: [
      new TableRow({
        children: [
          new TableCell({
            width: { size: PAGE_W, type: WidthType.DXA },
            shading: { fill: C.navy, type: ShadingType.CLEAR, color: "auto" },
            margins: { top: 360, bottom: 360, left: 320, right: 320 },
            borders: { top: noBorder, bottom: { style: BorderStyle.SINGLE, size: 18, color: C.accent }, left: noBorder, right: noBorder },
            children: [
              new Paragraph({
                spacing: { after: 120 },
                children: [new TextRun({ text: "SEO-АУДИТ  ·  ЭКСПЕРТНЫЙ ТЕХНИЧЕСКИЙ ОТЧЁТ", size: 18, bold: true, color: "93C5FD", font: FONT })],
              }),
              new Paragraph({
                spacing: { after: 100 },
                children: [new TextRun({ text: "Аудит скорости загрузки и Core Web Vitals", size: 44, bold: true, color: "FFFFFF", font: FONT })],
              }),
              new Paragraph({
                spacing: { after: 180 },
                children: [new TextRun({ text: "Объединённое исследование мобильной и десктопной версий (Mobile + Desktop)", size: 22, color: "CBD5E1", font: FONT })],
              }),
              new Paragraph({
                spacing: { after: 40 },
                children: [
                  new TextRun({ text: "Проверяемый URL: ", size: 19, color: "94A3B8", font: FONT }),
                  new TextRun({ text: a.url, size: 20, bold: true, color: "FFFFFF", font: FONT }),
                ],
              }),
              new Paragraph({
                spacing: { after: 0 },
                children: [
                  new TextRun({
                    text: `Дата проверки: ${dateStr}${a.lighthouseVersion ? `  ·  Google Lighthouse v${a.lighthouseVersion}` : "  ·  Google PageSpeed Insights"}`,
                    size: 18,
                    color: "94A3B8",
                    font: FONT,
                  }),
                ],
              }),
            ],
          }),
        ],
      }),
    ],
  });

  const scoreCell = (deviceLabel: string, roleHint: string, score: number | null, cwvPass: boolean | null, clr: { text: string; bg: string; label: string }, width: number) =>
    new TableCell({
      width: { size: width, type: WidthType.DXA },
      shading: { fill: clr.bg, type: ShadingType.CLEAR, color: "auto" },
      margins: { top: 180, bottom: 180, left: 200, right: 200 },
      borders: allBorders,
      children: [
        new Paragraph({
          spacing: { after: 40 },
          children: [new TextRun({ text: deviceLabel, bold: true, size: 20, color: C.navy, font: FONT })],
        }),
        new Paragraph({
          spacing: { after: 80 },
          children: [new TextRun({ text: roleHint, size: 17, color: C.muted, font: FONT })],
        }),
        new Paragraph({
          spacing: { after: 60 },
          children: [
            new TextRun({ text: score != null ? String(score) : "—", bold: true, size: 52, color: clr.text, font: FONT }),
            new TextRun({ text: score != null ? " / 100" : "", size: 22, color: C.muted, font: FONT }),
          ],
        }),
        new Paragraph({
          spacing: { after: 0 },
          children: [
            new TextRun({ text: `Оценка: ${clr.label}`, bold: true, size: 18, color: clr.text, font: FONT }),
            new TextRun({
              text: cwvPass == null ? "" : cwvPass ? "  ·  CWV пройдены" : "  ·  CWV не пройдены",
              size: 18,
              color: C.text,
              font: FONT,
            }),
          ],
        }),
      ],
    });

  const scoreBoard = new Table({
    width: { size: PAGE_W, type: WidthType.DXA },
    columnWidths: halfW,
    rows: [
      new TableRow({
        children: [
          scoreCell("МОБИЛЬНАЯ ВЕРСИЯ (MOBILE)", "Приоритет Mobile-First Indexing Google", a.mobileScore, a.cwvPassedMobile, mSc, halfW[0] ?? 5053),
          scoreCell("ДЕСКТОПНАЯ ВЕРСИЯ (DESKTOP)", "Стационарные ПК и широкополосная сеть", a.desktopScore, a.cwvPassedDesktop, dSc, halfW[1] ?? 5053),
        ],
      }),
    ],
  });

  const tocItems = [
    "1. Резюме для руководителя и SEO-оценка",
    "2. Сводная матрица метрик (Mobile vs Desktop) и полевые данные CrUX",
    "3. Приоритизированный план внедрения (Roadmap P1 → P2 → P3)",
    "4. Детальный технический разбор и ТЗ для разработки",
    "5. Целевые KPI и протокол проверки внедрения",
  ];

  return [
    banner,
    new Paragraph({ spacing: { after: 220 }, children: [] }),
    scoreBoard,
    new Paragraph({ spacing: { after: 200 }, children: [] }),
    calloutBox(
      `Итоговый вердикт: ${a.overallGrade}`,
      [a.executiveSummary[0] ?? "Аудит выполнен.", `Выявлено уникальных задач оптимизации: ${a.issues.length} (критических P1: ${a.p1Issues.length}, общих для Mobile и Desktop: ${a.bothDevicesIssuesCount}).`],
      overallClr.text,
      overallClr.bg,
    ),
    new Paragraph({ spacing: { after: 220 }, children: [] }),
    pText("Содержание отчёта", { bold: true, size: 22, color: C.navy, after: 80 }),
    ...tocItems.map((item) => pText(item, { size: 19, color: C.muted, after: 55 })),
    new Paragraph({ children: [new PageBreak()] }),
  ];
}

function buildExecutiveSection(a: UnifiedPageSpeedAnalysis): (Paragraph | Table)[] {
  const blocks: (Paragraph | Table)[] = [];
  for (const para of a.executiveSummary) blocks.push(pText(para, { size: 20, after: 100 }));

  if (a.mobileDesktopGapNote) {
    blocks.push(calloutBox("Анализ разрыва между Mobile и Desktop", [a.mobileDesktopGapNote], C.warnText, C.warnBg));
    blocks.push(new Paragraph({ spacing: { after: 140 }, children: [] }));
  }

  const kpiW = scaleWidths([1, 1, 1, 1]);
  const kpiCard = (label: string, val: string, sub: string, color: string, width: number) =>
    new TableCell({
      width: { size: width, type: WidthType.DXA },
      shading: { fill: C.zebraBg, type: ShadingType.CLEAR, color: "auto" },
      borders: allBorders,
      margins: { top: 100, bottom: 100, left: 110, right: 110 },
      verticalAlign: VerticalAlign.CENTER,
      children: [
        new Paragraph({ spacing: { after: 40 }, children: [new TextRun({ text: label, size: 16, color: C.muted, bold: true, font: FONT })] }),
        new Paragraph({ spacing: { after: 30 }, children: [new TextRun({ text: val, size: 28, color, bold: true, font: FONT })] }),
        new Paragraph({ spacing: { after: 0 }, children: [new TextRun({ text: sub, size: 16, color: C.muted, font: FONT })] }),
      ],
    });

  const bestMs = Math.max(a.totalSavingsMsMobile, a.totalSavingsMsDesktop);
  const savingsHeadline =
    bestMs > 0 ? `~${formatMsRu(bestMs)}` : a.totalSavingsBytesMax > 0 ? formatBytesRu(a.totalSavingsBytesMax) : "—";
  const savingsSub =
    bestMs > 0 && a.totalSavingsBytesMax > 0
      ? `трафик: ${formatBytesRu(a.totalSavingsBytesMax)}`
      : a.totalSavingsBytesMax > 0
        ? "экономия трафика"
        : bestMs > 0
          ? "ускорение рендера"
          : "качественный эффект";
  blocks.push(
    new Table({
      width: { size: PAGE_W, type: WidthType.DXA },
      columnWidths: kpiW,
      rows: [
        new TableRow({
          children: [
            kpiCard("MOBILE SCORE", a.mobileScore != null ? `${a.mobileScore}/100` : "—", scoreColors(a.mobileScore).label, scoreColors(a.mobileScore).text, kpiW[0] ?? 2526),
            kpiCard("DESKTOP SCORE", a.desktopScore != null ? `${a.desktopScore}/100` : "—", scoreColors(a.desktopScore).label, scoreColors(a.desktopScore).text, kpiW[1] ?? 2526),
            kpiCard("УНИКАЛЬНЫХ ЗАДАЧ", String(a.issues.length), `P1: ${a.p1Issues.length} · общих: ${a.bothDevicesIssuesCount}`, a.p1Issues.length > 0 ? C.poorText : C.primary, kpiW[2] ?? 2526),
            kpiCard("ПОТЕНЦИАЛ УСКОРЕНИЯ", savingsHeadline, savingsSub, C.accent, kpiW[3] ?? 2526),
          ],
        }),
      ],
    }),
  );
  return blocks;
}

function buildCruxBlock(m?: CruxData, d?: CruxData): (Paragraph | Table)[] {
  const blocks: (Paragraph | Table)[] = [subHeading("2.1. Полевые данные реальных пользователей (Chrome UX Report / CrUX)")];
  if (!m && !d) {
    blocks.push(
      calloutBox(
        "Полевые данные CrUX отсутствуют",
        [
          "Google Chrome UX Report не накопил достаточный объём реальных посещений за последние 28 дней для этого URL/домена.",
          "Оценка и план оптимизации построены на лабораторном замере Google Lighthouse (эмуляция Moto G4 / медленный 4G для Mobile и широкополосный канал для Desktop). После роста трафика проверяйте вкладку Core Web Vitals в Google Search Console.",
        ],
        C.muted,
        C.zebraBg,
      ),
    );
    return blocks;
  }

  const srcNote = (c?: CruxData) => (!c ? "нет данных" : c.source === "url" ? "по URL" : "по домену (Origin)");
  blocks.push(
    pText(
      `Источник реальных замеров Chrome за 28 дней (75-й перцентиль): Mobile — ${srcNote(m)}, Desktop — ${srcNote(d)}. Полевые данные напрямую учитываются Google в оценке Page Experience.`,
      { size: 19, color: C.muted, after: 100 },
    ),
  );

  const ws = scaleWidths([26, 14, 15, 15, 15, 15]);
  const rows: Array<[string, string, CruxMetric | undefined, CruxMetric | undefined, "ms" | "cls"]> = [
    ["LCP (главный контент)", "≤ 2,5 с", m?.lcp, d?.lcp, "ms"],
    ["INP (отклик на действия)", "≤ 200 мс", m?.inp, d?.inp, "ms"],
    ["CLS (сдвиги макета)", "≤ 0,10", m?.cls, d?.cls, "cls"],
    ["FCP (первая отрисовка)", "≤ 1,8 с", m?.fcp, d?.fcp, "ms"],
    ["TTFB (ответ сервера)", "≤ 800 мс", m?.ttfb, d?.ttfb, "ms"],
  ];

  blocks.push(
    new Table({
      width: { size: PAGE_W, type: WidthType.DXA },
      columnWidths: ws,
      rows: [
        new TableRow({
          tableHeader: true,
          children: [
            dataCell("Полевая метрика (p75)", { bold: true, bg: C.headerBg, color: C.navy, width: ws[0] }),
            dataCell("Норма", { bold: true, bg: C.headerBg, color: C.navy, width: ws[1], align: AlignmentType.CENTER }),
            dataCell("Mobile", { bold: true, bg: C.headerBg, color: C.navy, width: ws[2], align: AlignmentType.CENTER }),
            dataCell("Оценка (Mob)", { bold: true, bg: C.headerBg, color: C.navy, width: ws[3], align: AlignmentType.CENTER }),
            dataCell("Desktop", { bold: true, bg: C.headerBg, color: C.navy, width: ws[4], align: AlignmentType.CENTER }),
            dataCell("Оценка (Desk)", { bold: true, bg: C.headerBg, color: C.navy, width: ws[5], align: AlignmentType.CENTER }),
          ],
        }),
        ...rows.map(([name, norm, mv, dv, kind]) => {
          const mc = cruxCatRu(mv?.category);
          const dc = cruxCatRu(dv?.category);
          return new TableRow({
            children: [
              dataCell(name, { bold: true, width: ws[0] }),
              dataCell(norm, { width: ws[1], color: C.muted, align: AlignmentType.CENTER }),
              dataCell(formatCruxVal(mv, kind), { bold: true, width: ws[2], align: AlignmentType.CENTER }),
              dataCell(mc.label, { bold: true, width: ws[3], color: mc.color, bg: mc.bg, align: AlignmentType.CENTER }),
              dataCell(formatCruxVal(dv, kind), { bold: true, width: ws[4], align: AlignmentType.CENTER }),
              dataCell(dc.label, { bold: true, width: ws[5], color: dc.color, bg: dc.bg, align: AlignmentType.CENTER }),
            ],
          });
        }),
      ],
    }),
  );
  return blocks;
}

function buildMetricsSection(a: UnifiedPageSpeedAnalysis): (Paragraph | Table)[] {
  const blocks: (Paragraph | Table)[] = [
    sectionHeading("2", "Сводная матрица метрик: Mobile vs Desktop"),
    pText("Лабораторные показатели Google Lighthouse сведены в единую сравнительную таблицу с официальными порогами Core Web Vitals.", { size: 19, color: C.muted, after: 100 }),
  ];

  const ws = scaleWidths([30, 14, 14, 14, 14, 14]);
  blocks.push(
    new Table({
      width: { size: PAGE_W, type: WidthType.DXA },
      columnWidths: ws,
      rows: [
        new TableRow({
          tableHeader: true,
          children: [
            dataCell("Метрика", { bold: true, bg: C.headerBg, color: C.navy, width: ws[0] }),
            dataCell("Норма Google", { bold: true, bg: C.headerBg, color: C.navy, width: ws[1], align: AlignmentType.CENTER }),
            dataCell("Mobile", { bold: true, bg: C.headerBg, color: C.navy, width: ws[2], align: AlignmentType.CENTER }),
            dataCell("Статус (Mob)", { bold: true, bg: C.headerBg, color: C.navy, width: ws[3], align: AlignmentType.CENTER }),
            dataCell("Desktop", { bold: true, bg: C.headerBg, color: C.navy, width: ws[4], align: AlignmentType.CENTER }),
            dataCell("Статус (Desk)", { bold: true, bg: C.headerBg, color: C.navy, width: ws[5], align: AlignmentType.CENTER }),
          ],
        }),
        ...a.metricsMatrix.map((row, idx) => {
          const mc = statusColors(row.mobileStatus);
          const dc = statusColors(row.desktopStatus);
          const rowBg = idx % 2 === 1 ? C.zebraBg : undefined;
          return new TableRow({
            children: [
              dataCell(row.label, { bold: true, width: ws[0], bg: rowBg }),
              dataCell(row.threshold, { width: ws[1], color: C.muted, bg: rowBg, align: AlignmentType.CENTER }),
              dataCell(row.mobileDisplay, { bold: true, width: ws[2], bg: rowBg, align: AlignmentType.CENTER }),
              dataCell(statusLabelRu(row.mobileStatus), { bold: true, width: ws[3], color: mc.text, bg: mc.bg, align: AlignmentType.CENTER }),
              dataCell(row.desktopDisplay, { bold: true, width: ws[4], bg: rowBg, align: AlignmentType.CENTER }),
              dataCell(statusLabelRu(row.desktopStatus), { bold: true, width: ws[5], color: dc.text, bg: dc.bg, align: AlignmentType.CENTER }),
            ],
          });
        }),
      ],
    }),
  );

  if (a.lcpElementMobile || a.lcpElementDesktop) {
    const lines: string[] = [];
    if (a.lcpElementMobile) lines.push(`Mobile LCP-элемент: ${a.lcpElementMobile}`);
    if (a.lcpElementDesktop) lines.push(`Desktop LCP-элемент: ${a.lcpElementDesktop}`);
    blocks.push(new Paragraph({ spacing: { after: 100 }, children: [] }));
    blocks.push(calloutBox("Зафиксированный главный элемент первого экрана (LCP)", lines, C.primary, C.headerBg));
  }

  blocks.push(...buildCruxBlock(a.cruxMobile, a.cruxDesktop));
  return blocks;
}

function buildRoadmapSection(a: UnifiedPageSpeedAnalysis): (Paragraph | Table)[] {
  const blocks: (Paragraph | Table)[] = [
    sectionHeading("3", "Приоритизированный план внедрения (Roadmap P1 → P2 → P3)"),
  ];
  if (a.issues.length === 0) {
    blocks.push(calloutBox("Проблемных аудитов не обнаружено", ["Все проверки Google Lighthouse для Mobile и Desktop пройдены успешно."], C.goodText, C.goodBg));
    return blocks;
  }

  blocks.push(
    pText(
      "Задачи из мобильной и десктопной проверок объединены без дублирования и ранжированы по влиянию на Core Web Vitals, экономии времени загрузки и приоритету Mobile-First Indexing.",
      { size: 19, color: C.muted, after: 100 },
    ),
  );

  const ws = scaleWidths([5, 10, 31, 14, 12, 12, 10, 8]);
  blocks.push(
    new Table({
      width: { size: PAGE_W, type: WidthType.DXA },
      columnWidths: ws,
      rows: [
        new TableRow({
          tableHeader: true,
          children: [
            dataCell("№", { bold: true, bg: C.headerBg, color: C.navy, width: ws[0], size: 16, align: AlignmentType.CENTER }),
            dataCell("Приор.", { bold: true, bg: C.headerBg, color: C.navy, width: ws[1], size: 16, align: AlignmentType.CENTER }),
            dataCell("Задача оптимизации", { bold: true, bg: C.headerBg, color: C.navy, width: ws[2], size: 16 }),
            dataCell("Версия", { bold: true, bg: C.headerBg, color: C.navy, width: ws[3], size: 16, align: AlignmentType.CENTER }),
            dataCell("Метрики", { bold: true, bg: C.headerBg, color: C.navy, width: ws[4], size: 16, align: AlignmentType.CENTER }),
            dataCell("Потенциал", { bold: true, bg: C.headerBg, color: C.navy, width: ws[5], size: 16, align: AlignmentType.CENTER }),
            dataCell("Роль", { bold: true, bg: C.headerBg, color: C.navy, width: ws[6], size: 16, align: AlignmentType.CENTER }),
            dataCell("Сложн.", { bold: true, bg: C.headerBg, color: C.navy, width: ws[7], size: 16, align: AlignmentType.CENTER }),
          ],
        }),
        ...a.issues.map((it, idx) => {
          const pc = priorityColors(it.priority);
          const bg = idx % 2 === 1 ? C.zebraBg : undefined;
          return new TableRow({
            children: [
              dataCell(String(idx + 1), { width: ws[0], size: 16, bg, align: AlignmentType.CENTER }),
              dataCell(it.priority, { bold: true, width: ws[1], size: 16, color: pc.text, bg: pc.bg, align: AlignmentType.CENTER }),
              dataCell(it.title, { bold: true, width: ws[2], size: 16, bg }),
              dataCell(it.scopeLabel, { width: ws[3], size: 16, bg, align: AlignmentType.CENTER }),
              dataCell(it.cwv.join(", "), { width: ws[4], size: 16, color: C.primary, bg, align: AlignmentType.CENTER }),
              dataCell(formatSavingsLabel(it.maxSavingsMs, it.maxSavingsBytes), { width: ws[5], size: 16, bg, align: AlignmentType.CENTER }),
              dataCell(it.role, { width: ws[6], size: 16, color: C.muted, bg, align: AlignmentType.CENTER }),
              dataCell(it.effort, { width: ws[7], size: 16, color: C.muted, bg, align: AlignmentType.CENTER }),
            ],
          });
        }),
      ],
    }),
  );

  blocks.push(subHeading("Поэтапный порядок работ"));
  blocks.push(bullet(`Этап 1 (P1 — критические блокеры, задач: ${a.p1Issues.length}): устранение факторов, напрямую проваливающих мобильный LCP, TBT/INP, CLS или TTFB. Максимальный прирост скорости в первый спринт.`));
  blocks.push(bullet(`Этап 2 (P2 — высокая важность, задач: ${a.p2Issues.length}): оптимизация кода, изображений, кэширования и сторонних скриптов на обеих версиях.`));
  blocks.push(bullet(`Этап 3 (P3 — системная полировка, задач: ${a.p3Issues.length}): второстепенная диагностика, снижение веса DOM и долгосрочный запас производительности.`));
  return blocks;
}

function buildIssueCard(it: MergedIssue, num: number): (Paragraph | Table)[] {
  const pc = priorityColors(it.priority);
  const blocks: (Paragraph | Table)[] = [];

  blocks.push(
    new Paragraph({
      keepNext: true,
      spacing: { before: 220, after: 80 },
      children: [
        new TextRun({ text: `${num}. `, bold: true, size: 23, color: C.navy, font: FONT }),
        new TextRun({ text: `[${pc.label}] `, bold: true, size: 21, color: pc.text, font: FONT }),
        new TextRun({ text: it.title, bold: true, size: 23, color: C.navy, font: FONT }),
      ],
    }),
  );

  const mw = scaleWidths([22, 22, 22, 34]);
  blocks.push(
    new Table({
      width: { size: PAGE_W, type: WidthType.DXA },
      columnWidths: mw,
      rows: [
        new TableRow({
          children: [
            dataCell(`Охват: ${it.scopeLabel}`, { bold: true, width: mw[0], size: 17, bg: C.zebraBg, color: C.navy }),
            dataCell(`Mobile: ${it.mobileValue ?? (it.scope === "desktop" ? "норма" : "выявлено")}`, { width: mw[1], size: 17, bg: C.zebraBg }),
            dataCell(`Desktop: ${it.desktopValue ?? (it.scope === "mobile" ? "норма" : "выявлено")}`, { width: mw[2], size: 17, bg: C.zebraBg }),
            dataCell(`CWV: ${it.cwv.join(", ")} · ${it.role} (${it.effort})`, { width: mw[3], size: 17, bg: C.zebraBg, color: C.primary }),
          ],
        }),
      ],
    }),
  );

  blocks.push(
    new Paragraph({
      spacing: { before: 80, after: 60, line: 255 },
      children: [
        new TextRun({ text: "Почему это важно: ", bold: true, size: 19, color: C.navy, font: FONT }),
        new TextRun({ text: it.why, size: 19, color: C.text, font: FONT }),
      ],
    }),
  );

  blocks.push(pText("Что и как исправить:", { bold: true, size: 19, color: C.primary, after: 40 }));
  for (const step of it.steps) blocks.push(bullet(step));

  if (it.resources.length > 0) {
    blocks.push(pText("Проблемные ресурсы, выявленные проверкой:", { bold: true, size: 18, color: C.muted, before: 60, after: 50 }));
    const rw = scaleWidths([68, 16, 16]);
    blocks.push(
      new Table({
        width: { size: PAGE_W, type: WidthType.DXA },
        columnWidths: rw,
        rows: [
          new TableRow({
            tableHeader: true,
            children: [
              dataCell("URL / элемент / источник", { bold: true, bg: C.headerBg, color: C.navy, width: rw[0], size: 16 }),
              dataCell("Время", { bold: true, bg: C.headerBg, color: C.navy, width: rw[1], size: 16, align: AlignmentType.CENTER }),
              dataCell("Объём", { bold: true, bg: C.headerBg, color: C.navy, width: rw[2], size: 16, align: AlignmentType.CENTER }),
            ],
          }),
          ...it.resources.map((r) =>
            new TableRow({
              children: [
                dataCell(r.detail ? `${r.label} (${r.detail})` : r.label, { width: rw[0], size: 16 }),
                dataCell(r.savingsMs ? formatMsRu(r.savingsMs) : "—", { width: rw[1], size: 16, color: C.muted, align: AlignmentType.CENTER }),
                dataCell(r.savingsBytes ? formatBytesRu(r.savingsBytes) : "—", { width: rw[2], size: 16, color: C.muted, align: AlignmentType.CENTER }),
              ],
            }),
          ),
        ],
      }),
    );
  }

  blocks.push(
    new Paragraph({
      spacing: { before: 70, after: 110, line: 250 },
      children: [
        new TextRun({ text: "Критерий приёмки: ", bold: true, size: 18, color: C.goodText, font: FONT }),
        new TextRun({ text: it.acceptance, size: 18, color: C.text, italics: true, font: FONT }),
      ],
    }),
  );

  return blocks;
}

function buildDetailsSection(a: UnifiedPageSpeedAnalysis): (Paragraph | Table)[] {
  const blocks: (Paragraph | Table)[] = [
    new Paragraph({ children: [new PageBreak()] }),
    sectionHeading("4", "Детальный технический разбор и ТЗ для разработки"),
  ];
  if (a.issues.length === 0) {
    blocks.push(pText("Технических правок не требуется — страница соответствует требованиям скорости Google.", { color: C.goodText, bold: true }));
    return blocks;
  }
  a.issues.forEach((it, idx) => blocks.push(...buildIssueCard(it, idx + 1)));
  return blocks;
}

function buildKpiAndProtocolSection(a: UnifiedPageSpeedAnalysis): (Paragraph | Table)[] {
  const blocks: (Paragraph | Table)[] = [
    sectionHeading("5", "Целевые KPI и протокол проверки внедрения"),
    pText("После реализации задач этапов P1–P2 рекомендуется сверить фактический результат по таблице целевых ориентиров:", { size: 19, color: C.muted, after: 100 }),
  ];

  const ws = scaleWidths([36, 18, 18, 28]);
  blocks.push(
    new Table({
      width: { size: PAGE_W, type: WidthType.DXA },
      columnWidths: ws,
      rows: [
        new TableRow({
          tableHeader: true,
          children: [
            dataCell("Показатель", { bold: true, bg: C.headerBg, color: C.navy, width: ws[0] }),
            dataCell("Текущий Mobile", { bold: true, bg: C.headerBg, color: C.navy, width: ws[1], align: AlignmentType.CENTER }),
            dataCell("Текущий Desktop", { bold: true, bg: C.headerBg, color: C.navy, width: ws[2], align: AlignmentType.CENTER }),
            dataCell("Целевой ориентир", { bold: true, bg: C.headerBg, color: C.navy, width: ws[3], align: AlignmentType.CENTER }),
          ],
        }),
        ...a.metricsMatrix.slice(0, 7).map((r, i) =>
          new TableRow({
            children: [
              dataCell(r.label, { bold: true, width: ws[0], bg: i % 2 === 1 ? C.zebraBg : undefined }),
              dataCell(r.mobileDisplay, { width: ws[1], bg: i % 2 === 1 ? C.zebraBg : undefined, align: AlignmentType.CENTER }),
              dataCell(r.desktopDisplay, { width: ws[2], bg: i % 2 === 1 ? C.zebraBg : undefined, align: AlignmentType.CENTER }),
              dataCell(r.targetAfterFix, { bold: true, width: ws[3], color: C.goodText, bg: C.goodBg, align: AlignmentType.CENTER }),
            ],
          }),
        ),
      ],
    }),
  );

  blocks.push(subHeading("Порядок контроля результата"));
  blocks.push(bullet("Выполните 3 последовательных замера в Google PageSpeed Insights для Mobile и Desktop и ориентируйтесь на медианное значение (единичный замер может колебаться на ±5–7 баллов)."));
  blocks.push(bullet("Проверьте, что правки внедрены не только на главной, но и на шаблонах ключевых коммерческих/посадочных страниц и карточек."));
  blocks.push(bullet("Отслеживайте динамику реальных пользователей в Google Search Console → «Основные интернет-показатели» (окно обновления CrUX — 28 дней)."));
  blocks.push(bullet("Зафиксируйте бюджет производительности (Performance Budget) перед следующими релизами и подключением новых маркетинговых скриптов."));

  return blocks;
}

export function buildPageSpeedDocx(opts: {
  url: string;
  results: PageSpeedResults;
  checkedAt?: string | null;
}): { doc: Document; analysis: UnifiedPageSpeedAnalysis } {
  const analysis = analyzePageSpeed(opts);
  const children: (Paragraph | Table)[] = [
    ...buildCover(analysis),
    ...buildExecutiveSection(analysis),
    ...buildMetricsSection(analysis),
    ...buildRoadmapSection(analysis),
    ...buildDetailsSection(analysis),
    ...buildKpiAndProtocolSection(analysis),
  ];

  const doc = new Document({
    creator: "SEO-Аудит",
    title: `Экспертный аудит PageSpeed (Mobile + Desktop) — ${analysis.url}`,
    numbering: {
      config: [
        {
          reference: "ps-bullets",
          levels: [
            {
              level: 0,
              format: LevelFormat.BULLET,
              text: "•",
              alignment: AlignmentType.LEFT,
              style: { paragraph: { indent: { left: 460, hanging: 220 } } },
            },
          ],
        },
      ],
    },
    styles: {
      default: { document: { run: { font: FONT, size: 20, color: C.text } } },
    },
    sections: [
      {
        properties: {
          titlePage: true,
          page: {
            size: { width: 11906, height: 16838 },
            margin: { top: 900, right: 900, bottom: 900, left: 900 },
          },
        },
        headers: {
          default: new Header({
            children: [
              new Paragraph({
                alignment: AlignmentType.RIGHT,
                children: [
                  new TextRun({
                    text: `Аудит PageSpeed (Mobile + Desktop)  ·  ${analysis.url.slice(0, 70)}`,
                    size: 16,
                    color: C.muted,
                    font: FONT,
                  }),
                ],
              }),
            ],
          }),
        },
        footers: {
          default: new Footer({
            children: [
              new Paragraph({
                alignment: AlignmentType.CENTER,
                children: [
                  new TextRun({ text: "SEO-Аудит · Google PageSpeed Insights  |  Стр. ", size: 16, color: C.muted, font: FONT }),
                  new TextRun({ children: [PageNumber.CURRENT], size: 16, color: C.muted, font: FONT }),
                  new TextRun({ text: " из ", size: 16, color: C.muted, font: FONT }),
                  new TextRun({ children: [PageNumber.TOTAL_PAGES], size: 16, color: C.muted, font: FONT }),
                ],
              }),
            ],
          }),
        },
        children,
      },
    ],
  });

  return { doc, analysis };
}

export async function downloadPageSpeedReportDocx(opts: {
  url: string;
  results: PageSpeedResults;
  checkedAt?: string | null;
}): Promise<void> {
  const { doc, analysis } = buildPageSpeedDocx(opts);
  const blob = await Packer.toBlob(doc);
  const safeUrl = analysis.url.replace(/^https?:\/\//, "").replace(/[^\w.-]+/g, "_").replace(/^_+|_+$/g, "").slice(0, 55);
  saveAs(blob, `pagespeed_expert_${safeUrl}_${analysis.checkedAt.toISOString().slice(0, 10)}.docx`);
}

export function buildSiteSpeedDocx(pages: PageCheck[], expert?: ExpertReport | null): Document {
  const site = analyzeSiteSpeed(pages);
  if (!site.measuredCount) throw new Error('Нет замеров для отчёта');
  const children: (Paragraph | Table)[] = [
    sectionHeading('1', 'Комплексный аудит скорости сайта · Mobile + Desktop'),
    pText(`Сайт: ${new URL(pages[0]?.url ?? site.analyses[0]?.url ?? '').hostname}`, { bold: true }),
    pText(`Получены данные ${site.measuredCount} из ${site.requestedCount} выбранных страниц. Дата: ${formatDateRu(new Date())}.`),
    calloutBox('Границы исследования', [
      'Выводы относятся только к выбранным страницам. Повторяющиеся проблемы — кандидаты на общие правки; общий шаблон или серверную причину необходимо подтвердить разработчику.',
      'Performance — лабораторный балл, не SEO-рейтинг сайта. TBT не заменяет INP; прохождение Core Web Vitals оценивается по полевым LCP, INP и CLS. Данные Origin относятся к домену, не к конкретной странице.',
      'Экономия отдельных аудитов может пересекаться: её нельзя складывать или обещать рост позиций.',
    ]),
    pText(`Уникальных задач: ${site.issues.length}; повторяются на нескольких страницах: ${site.issues.filter(i => i.repeated).length}; P1: ${site.issues.filter(i => i.priority === 'P1').length}.`, { bold: true, before: 150 }),
  ];
  const ws = scaleWidths([44, 14, 14, 28]);
  children.push(new Table({ width: { size: PAGE_W, type: WidthType.DXA }, columnWidths: ws, rows: [
    new TableRow({ tableHeader: true, children: ['Страница', 'Mobile', 'Desktop', 'Полнота замера'].map((v, i) => dataCell(v, { bold: true, width: ws[i], bg: C.headerBg })) }),
    ...pages.map(p => new TableRow({ children: [p.url, p.results.mobile?.score == null ? 'Нет балла' : String(p.results.mobile.score), p.results.desktop?.score == null ? 'Нет балла' : String(p.results.desktop.score), p.status === 'complete' ? 'Обе версии' : p.status === 'partial' ? 'Неполный замер' : 'Нет замеров'].map((v, i) => dataCell(v, { width: ws[i] })) })),
  ] }));
  for (const p of pages) for (const [device, error] of Object.entries(p.errors)) children.push(pText(`${p.url} · ${device}: ${error}`, { color: C.warnText }));
  children.push(sectionHeading('2', 'Экспертный ИИ-разбор'));
  if (expert) {
    children.push(pText(expert.summary));
    expert.limitations.forEach(v => children.push(bullet(v)));
  } else children.push(pText('ИИ-разбор не получен. ТЗ ниже основано на измерениях Google и техническом справочнике; оно не является ИИ-заключением.', { color: C.warnText }));
  children.push(sectionHeading('3', 'Объединённое ТЗ программисту · P1 → P2 → P3'));
  if (!site.issues.length) children.push(pText('В доступных замерах проблемных аудитов не обнаружено. Это не подтверждает отсутствие проблем на непроверенных страницах.'));
  site.issues.forEach((issue, index) => {
    const ai = expert?.tasks.find(t => t.id === issue.id);
    children.push(subHeading(issue.repeated ? `Повторяющаяся проблема · ${issue.pages.length} страниц` : 'Локальная проблема'));
    children.push(pText(`Источник: Google Lighthouse · ${issue.id}${ai ? ' · дополнено ИИ' : ' · технический справочник'}`, { color: C.muted, size: 18 }));
    issue.pages.forEach(p => {
      children.push(pText(`${p.url} · ${p.scope}`, { bold: true, size: 18 }));
      p.resources.forEach(r => children.push(pText(`Ресурс: ${r.label}${r.detail ? ` · ${r.detail}` : ''}`, { size: 17, color: C.muted })));
    });
    children.push(...buildIssueCard({ ...issue, resources: [], why: ai?.rationale ?? issue.why, steps: ai?.steps ?? issue.steps, acceptance: ai?.acceptance ?? issue.acceptance }, index + 1));
  });
  children.push(new Paragraph({ children: [new PageBreak()] }), sectionHeading('4', 'Замеры по каждой странице'));
  site.analyses.forEach(a => { children.push(subHeading(a.url), ...buildMetricsSection(a)); });
  children.push(sectionHeading('5', 'Протокол приёмки'));
  ['Повторить Mobile и Desktop для всех выбранных URL после внедрения; сделать по три замера и сравнить медианы в одинаковых условиях.',
    'Проверить меню, формы, корзину и аналитику после изменения JavaScript/CSS; исключить функциональные регрессии.',
    'Целевые ориентиры: LCP ≤ 2,5 с, CLS ≤ 0,1, лабораторный TBT ≤ 200 мс. Полевой INP ≤ 200 мс оценивается отдельно по CrUX.',
    'Полевые показатели проверить после обновления 28-дневного окна CrUX; отсутствие данных не считать успешной приёмкой.',
  ].forEach(v => children.push(bullet(v)));
  return new Document({ creator: 'SEO-Аудит', title: 'Комплексный PageSpeed-аудит и ТЗ программисту',
    numbering: { config: [{ reference: 'ps-bullets', levels: [{ level: 0, format: LevelFormat.BULLET, text: '•', alignment: AlignmentType.LEFT, style: { paragraph: { indent: { left: 460, hanging: 220 } } } }] }] },
    styles: { default: { document: { run: { font: FONT, size: 20, color: C.text } } } },
    sections: [{ properties: { page: { size: { width: 11906, height: 16838 }, margin: { top: 900, right: 900, bottom: 900, left: 900 } } },
      footers: { default: new Footer({ children: [new Paragraph({ alignment: AlignmentType.CENTER, children: [new TextRun({ text: 'SEO-Аудит · PageSpeed · ', font: FONT, size: 16 }), new TextRun({ children: [PageNumber.CURRENT], size: 16 })] })] }) }, children }],
  });
}

export async function downloadSiteSpeedDocx(pages: PageCheck[], expert?: ExpertReport | null) {
  const blob = await Packer.toBlob(buildSiteSpeedDocx(pages, expert));
  const host = new URL(pages[0]?.url ?? '').hostname.replace(/[^\w.-]/g, '_');
  saveAs(blob, `pagespeed_${host}_${new Date().toISOString().slice(0, 10)}.docx`);
}