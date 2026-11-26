import {
  AlignmentType,
  BorderStyle,
  Document,
  Footer,
  Header,
  LevelFormat,
  Packer,
  PageNumber,
  Paragraph,
  ShadingType,
  TabStopType,
  Table,
  TableCell,
  TableRow,
  TextRun,
  WidthType,
} from "docx";
import { saveAs } from "file-saver";
import {
  C,
  FONT,
  PAGE_W,
  allBorders,
  calloutBox,
  dataCell,
  pText,
  priorityColors,
  scaleWidths,
  sectionHeading,
  subHeading,
} from "@/lib/pagespeed/docxPrimitives";
import type { CheckStatus, CheckTier, YandexBusinessAuditReport } from "./types";

const TIER_META: Record<CheckTier, { label: string; color: string; bg: string }> = {
  critical: { label: "Критично · Закрыть в первую очередь", color: C.poorText, bg: C.poorBg },
  important: { label: "Важно · Усиливает доверие и позиции", color: C.warnText, bg: C.warnBg },
  recommended: { label: "Рекомендовано · Точки роста", color: C.accent, bg: C.headerBg },
};

const STATUS_META: Record<CheckStatus, { symbol: string; color: string; bg: string }> = {
  ok: { symbol: "✓ Выполнено", color: C.goodText, bg: C.goodBg },
  fail: { symbol: "✕ Не выполнено", color: C.poorText, bg: C.poorBg },
  warn: { symbol: "! Частично", color: C.warnText, bg: C.warnBg },
};

function bullet(text: string): Paragraph {
  return new Paragraph({
    numbering: { reference: "yb-bullets", level: 0 },
    spacing: { after: 70, line: 255 },
    children: [new TextRun({ text, size: 19, color: C.text, font: FONT })],
  });
}

function kpiTable(cells: Array<{ label: string; value: string; sub?: string | null; bg?: string; color?: string }>): Table {
  const widths = scaleWidths(cells.map(() => 1));
  return new Table({
    width: { size: PAGE_W, type: WidthType.DXA },
    columnWidths: widths,
    rows: [
      new TableRow({
        children: cells.map((c, idx) =>
          new TableCell({
            width: { size: widths[idx] ?? 3000, type: WidthType.DXA },
            borders: allBorders,
            shading: { fill: c.bg ?? C.zebraBg, type: ShadingType.CLEAR, color: "auto" },
            margins: { top: 110, bottom: 110, left: 130, right: 130 },
            children: [
              new Paragraph({
                spacing: { after: 50 },
                children: [new TextRun({ text: c.label, size: 17, color: C.muted, font: FONT })],
              }),
              new Paragraph({
                spacing: { after: c.sub ? 40 : 0 },
                children: [new TextRun({ text: c.value, bold: true, size: 30, color: c.color ?? C.navy, font: FONT })],
              }),
              ...(c.sub
                ? [new Paragraph({ spacing: { after: 0 }, children: [new TextRun({ text: c.sub, size: 16, color: C.muted, font: FONT })] })]
                : []),
            ],
          }),
        ),
      }),
    ],
  });
}

export function buildYandexBusinessDocx(report: YandexBusinessAuditReport): Document {
  const blocks: (Paragraph | Table)[] = [];
  let sec = 0;
  const nextSec = (title: string) => sectionHeading(String(++sec), title);

  // Cover header
  blocks.push(
    new Paragraph({
      spacing: { after: 60 },
      children: [new TextRun({ text: "АУДИТ КАРТОЧКИ ЯНДЕКС БИЗНЕСА", bold: true, size: 18, color: C.accent, font: FONT })],
    }),
    new Paragraph({
      spacing: { after: 60 },
      children: [new TextRun({ text: report.header.companyName, bold: true, size: 40, color: C.navy, font: FONT })],
    }),
  );
  const metaParts = [report.header.address, report.header.platform ?? "Яндекс Карты", report.header.auditDate].filter(Boolean);
  if (metaParts.length) blocks.push(pText(metaParts.join("  ·  "), { color: C.muted, size: 19, after: 140 }));
  if (report.header.headlineSummary) blocks.push(pText(report.header.headlineSummary, { bold: true, size: 22, color: C.navy, after: 120 }));
  if (report.header.lostRevenueAmount) {
    blocks.push(
      calloutBox(
        `Потенциал роста: ${report.header.lostRevenueAmount}`,
        [report.header.lostRevenueNote ?? "Спрос в вашем радиусе уходит к конкурентам, которых находят выше в выдаче."],
        C.warnText,
        C.warnBg,
      ),
    );
    blocks.push(pText("", { after: 60 }));
  }
  if (report.header.scopeNote) blocks.push(pText(report.header.scopeNote, { color: C.muted, size: 18, after: 120 }));

  const kpiCells = [
    report.kpis.visibilityPct
      ? { label: "Видимость в поиске", value: report.kpis.visibilityPct, sub: report.kpis.visibilitySubtext, bg: C.warnBg, color: C.warnText }
      : null,
    report.kpis.completenessPct
      ? { label: "Заполненность карточки", value: report.kpis.completenessPct, sub: report.kpis.completenessSubtext, bg: C.headerBg, color: C.primary }
      : null,
    report.kpis.reputationRating
      ? { label: "Оценка репутации", value: report.kpis.reputationRating, sub: report.kpis.reputationSubtext, bg: C.goodBg, color: C.goodText }
      : null,
  ].filter((x): x is NonNullable<typeof x> => x !== null);
  if (kpiCells.length) blocks.push(kpiTable(kpiCells));

  // Section: Reviews & Reputation
  const rev = report.reviews;
  const hasReviews = Boolean(
    rev.rating != null || rev.analyzedCount != null || rev.summaryText || rev.avgResponseTime || rev.swotStrengths || rev.praisedQuote,
  );
  if (hasReviews) {
    blocks.push(nextSec("Рейтинг и репутация по отзывам"));
    if (rev.summaryText) blocks.push(pText(rev.summaryText, { after: 100 }));
    const revRow: Array<{ label: string; value: string; sub?: string | null; bg?: string; color?: string }> = [];
    if (rev.rating != null) {
      const dist = [
        rev.positiveCount != null ? `Положит.: ${rev.positiveCount}` : null,
        rev.neutralCount != null ? `Нейтр.: ${rev.neutralCount}` : null,
        rev.negativeCount != null ? `Негатив.: ${rev.negativeCount}` : null,
      ].filter(Boolean).join(" · ");
      revRow.push({ label: `Оценка (${rev.analyzedCount ?? "—"} отзывов)`, value: `${rev.rating.toFixed(1)} ★`, sub: dist || null, bg: C.goodBg, color: C.goodText });
    }
    if (rev.avgResponseTime) {
      revRow.push({
        label: "Среднее время ответа",
        value: rev.avgResponseTime,
        sub: rev.responseTimeNote,
        bg: rev.responseTimeAlert ? C.poorBg : C.zebraBg,
        color: rev.responseTimeAlert ? C.poorText : C.navy,
      });
    }
    if (rev.unansweredCount != null) {
      revRow.push({
        label: "Без ответа",
        value: `${rev.unansweredCount}`,
        sub: rev.unansweredNote,
        bg: rev.unansweredCount === 0 ? C.goodBg : C.warnBg,
        color: rev.unansweredCount === 0 ? C.goodText : C.warnText,
      });
    }
    if (revRow.length) blocks.push(kpiTable(revRow));
    if (rev.praisedQuote || rev.attentionNote) {
      blocks.push(pText("", { after: 40 }));
      const w = scaleWidths([1, 1]);
      blocks.push(
        new Table({
          width: { size: PAGE_W, type: WidthType.DXA },
          columnWidths: w,
          rows: [
            new TableRow({
              children: [
                dataCell(`За что хвалят: ${rev.praisedQuote ?? "—"}`, { width: w[0], bg: C.goodBg, color: C.goodText }),
                dataCell(`На что обращают внимание: ${rev.attentionNote ?? "—"}`, { width: w[1], bg: C.poorBg, color: C.poorText }),
              ],
            }),
          ],
        }),
      );
    }
    if (rev.swotStrengths || rev.swotWeaknesses || rev.swotOpportunities || rev.swotThreats) {
      blocks.push(subHeading("SWOT-анализ по отзывам"));
      const w = scaleWidths([1, 1]);
      blocks.push(
        new Table({
          width: { size: PAGE_W, type: WidthType.DXA },
          columnWidths: w,
          rows: [
            new TableRow({
              children: [
                dataCell(`Сильные стороны: ${rev.swotStrengths ?? "—"}`, { width: w[0], bg: C.goodBg }),
                dataCell(`Слабые стороны: ${rev.swotWeaknesses ?? "—"}`, { width: w[1], bg: C.poorBg }),
              ],
            }),
            new TableRow({
              children: [
                dataCell(`Возможности: ${rev.swotOpportunities ?? "—"}`, { width: w[0], bg: C.warnBg }),
                dataCell(`Что учитывать: ${rev.swotThreats ?? "—"}`, { width: w[1], bg: C.zebraBg }),
              ],
            }),
          ],
        }),
      );
    }
  }

  // Section: Completeness
  if (report.completeness.items.length > 0 || report.completeness.percent != null) {
    blocks.push(nextSec(`Заполненность карточки${report.completeness.percent != null ? ` (${report.completeness.percent}%)` : ""}`));
    if (report.completeness.subtitle) blocks.push(pText(report.completeness.subtitle, { color: C.muted, after: 100 }));
    const tiers: CheckTier[] = ["critical", "important", "recommended"];
    const w = scaleWidths([4.2, 1.8, 1.8]);
    for (const tier of tiers) {
      const list = report.completeness.items.filter((i) => i.tier === tier);
      if (!list.length) continue;
      blocks.push(subHeading(TIER_META[tier].label));
      blocks.push(
        new Table({
          width: { size: PAGE_W, type: WidthType.DXA },
          columnWidths: w,
          rows: [
            new TableRow({
              tableHeader: true,
              children: [
                dataCell("Пункт проверки", { width: w[0], bold: true, bg: C.headerBg }),
                dataCell("Показатель", { width: w[1], bold: true, bg: C.headerBg }),
                dataCell("Статус", { width: w[2], bold: true, bg: C.headerBg }),
              ],
            }),
            ...list.map((it) => {
              const st = STATUS_META[it.status];
              return new TableRow({
                children: [
                  dataCell(it.title, { width: w[0] }),
                  dataCell(it.value ?? "—", { width: w[1], color: C.muted }),
                  dataCell(st.symbol, { width: w[2], bold: true, color: st.color, bg: st.bg }),
                ],
              });
            }),
          ],
        }),
      );
    }
  }

  // Section: Local Demand & Competition
  const ld = report.localDemand;
  const hasDemand = Boolean(
    ld.trafficSharePct || ld.residentsCount || ld.unrealizedDemandYear || ld.yandexBusinessRank || ld.directClicksCompany != null,
  );
  if (hasDemand) {
    blocks.push(nextSec("Локальный спрос и конкурентная позиция"));
    if (ld.trafficSharePct) {
      blocks.push(
        pText(
          `Доля трафика${ld.radiusMeters ? ` в радиусе ${ld.radiusMeters} м` : ""}: ${ld.trafficSharePct}${ld.leaderShareNote ? `. ${ld.leaderShareNote}` : ""}`,
          { bold: true, after: 90 },
        ),
      );
    }
    const demo = [
      ld.residentsCount ? { label: "Живёт в радиусе", value: ld.residentsCount } : null,
      ld.officeWorkersCount ? { label: "Офисных служащих", value: ld.officeWorkersCount } : null,
      ld.averageCheck ? { label: "Средний чек", value: ld.averageCheck } : null,
    ].filter((x): x is NonNullable<typeof x> => x !== null);
    if (demo.length) blocks.push(kpiTable(demo));
    if (ld.unrealizedDemandYear) {
      blocks.push(pText("", { after: 50 }));
      blocks.push(
        calloutBox(
          `Нереализованный спрос за год: ${ld.unrealizedDemandYear}`,
          [ld.totalMarketNote ?? "Оценка потенциала спроса в зоне охвата карточки."],
          C.warnText,
          C.warnBg,
        ),
      );
    }
    const compRows: TableRow[] = [];
    const w = scaleWidths([3.5, 2, 2]);
    if (ld.yandexBusinessRank) {
      compRows.push(new TableRow({ children: [dataCell("Место в Яндекс Бизнесе", { width: w[0], bold: true }), dataCell(ld.yandexBusinessRank, { width: w[1] }), dataCell("Позиция среди конкурентов", { width: w[2], color: C.muted })] }));
    }
    if (ld.rubricQueries30d) {
      compRows.push(new TableRow({ children: [dataCell("Запросы по рубрикам (30 дн.)", { width: w[0], bold: true }), dataCell(ld.rubricQueries30d, { width: w[1] }), dataCell("—", { width: w[2], color: C.muted })] }));
    }
    if (ld.directClicksCompany != null || ld.directClicksLeader != null) {
      compRows.push(new TableRow({ children: [dataCell("Прямые переходы за 30 дней", { width: w[0], bold: true }), dataCell(ld.directClicksCompany?.toLocaleString("ru-RU") ?? "—", { width: w[1] }), dataCell(`Лидер: ${ld.directClicksLeader?.toLocaleString("ru-RU") ?? "—"}`, { width: w[2], color: C.accent })] }));
    }
    if (ld.categoryClicksCompany != null || ld.categoryClicksLeader != null) {
      compRows.push(new TableRow({ children: [dataCell("Переходы по сферам за 30 дней", { width: w[0], bold: true }), dataCell(ld.categoryClicksCompany?.toLocaleString("ru-RU") ?? "—", { width: w[1] }), dataCell(`Лидер: ${ld.categoryClicksLeader?.toLocaleString("ru-RU") ?? "—"}`, { width: w[2], color: C.accent })] }));
    }
    if (compRows.length) {
      blocks.push(subHeading("Сравнение с лидером радиуса"));
      blocks.push(
        new Table({
          width: { size: PAGE_W, type: WidthType.DXA },
          columnWidths: w,
          rows: [
            new TableRow({
              tableHeader: true,
              children: [
                dataCell("Метрика", { width: w[0], bold: true, bg: C.headerBg }),
                dataCell("Ваша карточка", { width: w[1], bold: true, bg: C.headerBg }),
                dataCell("Ориентир / Лидер", { width: w[2], bold: true, bg: C.headerBg }),
              ],
            }),
            ...compRows,
          ],
        }),
      );
    }
  }

  // Section: Search Visibility
  const sv = report.searchVisibility;
  if (sv.top10Count != null || sv.queries.length > 0) {
    blocks.push(nextSec("Видимость в поиске Яндекса"));
    if (sv.subtitle) blocks.push(pText(sv.subtitle, { color: C.muted, after: 80 }));
    const tiles = [
      sv.top10Count != null ? { label: "в ТОП-10", value: String(sv.top10Count), sub: "вас находят сразу", bg: C.goodBg, color: C.goodText } : null,
      sv.pos11to20Count != null ? { label: "позиции 11–20", value: String(sv.pos11to20Count), sub: "почти не видят", bg: C.warnBg, color: C.warnText } : null,
      sv.pos21PlusCount != null ? { label: "позиции 21+", value: String(sv.pos21PlusCount), sub: "резерв роста", bg: C.poorBg, color: C.poorText } : null,
    ].filter((x): x is NonNullable<typeof x> => x !== null);
    if (tiles.length) blocks.push(kpiTable(tiles));
    if (sv.queries.length) {
      blocks.push(pText("", { after: 50 }));
      const w = scaleWidths([4.8, 1.8]);
      blocks.push(
        new Table({
          width: { size: PAGE_W, type: WidthType.DXA },
          columnWidths: w,
          rows: [
            new TableRow({
              tableHeader: true,
              children: [
                dataCell("Частотный запрос", { width: w[0], bold: true, bg: C.headerBg }),
                dataCell("Ваша позиция", { width: w[1], bold: true, bg: C.headerBg, align: AlignmentType.CENTER }),
              ],
            }),
            ...sv.queries.map((q) => {
              const isOut = /нет|—/i.test(q.position);
              return new TableRow({
                children: [
                  dataCell(q.query, { width: w[0] }),
                  dataCell(q.position, { width: w[1], bold: true, align: AlignmentType.CENTER, bg: isOut ? C.warnBg : C.goodBg, color: isOut ? C.warnText : C.goodText }),
                ],
              });
            }),
          ],
        }),
      );
      if (sv.shownNote) blocks.push(pText(sv.shownNote, { color: C.muted, size: 17, before: 50, after: 80 }));
    }
    if (sv.leaderGapTitle || sv.leaderGapNote) {
      blocks.push(calloutBox(sv.leaderGapTitle ?? `Разрыв с лидером: ${sv.leaderGapCount ?? ""}`, [sv.leaderGapNote ?? ""], C.navy, C.zebraBg));
    }
  }

  // Section: Quick start
  if (report.quickStart.length > 0) {
    blocks.push(nextSec("С чего начать в первую очередь"));
    const w = scaleWidths([0.5, 4.2, 1.4, 1.6]);
    blocks.push(
      new Table({
        width: { size: PAGE_W, type: WidthType.DXA },
        columnWidths: w,
        rows: [
          new TableRow({
            tableHeader: true,
            children: [
              dataCell("№", { width: w[0], bold: true, bg: C.headerBg, align: AlignmentType.CENTER }),
              dataCell("Задача", { width: w[1], bold: true, bg: C.headerBg }),
              dataCell("Приоритет", { width: w[2], bold: true, bg: C.headerBg }),
              dataCell("Инструмент", { width: w[3], bold: true, bg: C.headerBg }),
            ],
          }),
          ...report.quickStart.map((item, idx) => {
            const tm = TIER_META[item.priority];
            const text = item.description ? `${item.title} — ${item.description}` : item.title;
            return new TableRow({
              children: [
                dataCell(String(idx + 1), { width: w[0], bold: true, align: AlignmentType.CENTER }),
                dataCell(text, { width: w[1] }),
                dataCell(tm.label.split(" · ")[0] ?? item.priority, { width: w[2], bold: true, color: tm.color, bg: tm.bg }),
                dataCell(item.channel ?? "Яндекс Бизнес", { width: w[3], color: C.muted }),
              ],
            });
          }),
        ],
      }),
    );
  }

  // Section: AI Expert Conclusion & Action Plan
  blocks.push(nextSec("Экспертный вывод и рекомендации ИИ"));
  blocks.push(calloutBox("Ключевой вывод по карточке", [report.aiConclusion.executiveVerdict], C.primary, C.headerBg));
  if (report.aiConclusion.keyBottlenecks.length) {
    blocks.push(subHeading("Главные точки потерь трафика и заявок"));
    report.aiConclusion.keyBottlenecks.forEach((b) => blocks.push(bullet(b)));
  }
  if (report.aiConclusion.actionPlan.length) {
    blocks.push(subHeading("Пошаговый план работ по приоритетам"));
    for (const item of report.aiConclusion.actionPlan) {
      const pc = priorityColors(item.priority);
      blocks.push(
        new Paragraph({
          spacing: { before: 140, after: 60 },
          children: [
            new TextRun({ text: `[${pc.label}]  `, bold: true, size: 20, color: pc.text, font: FONT }),
            new TextRun({ text: item.title, bold: true, size: 21, color: C.navy, font: FONT }),
          ],
        }),
      );
      blocks.push(pText(`Обоснование: ${item.rationale}`, { size: 19, after: 60 }));
      item.steps.forEach((st) => blocks.push(bullet(st)));
      blocks.push(pText(`Ориентир результата: ${item.expectedImpact}`, { italics: true, color: C.muted, size: 18, after: 80 }));
    }
  }
  if (report.aiConclusion.limitations.length) {
    blocks.push(subHeading("Ограничения анализа и что проверить в кабинете"));
    report.aiConclusion.limitations.forEach((l) => blocks.push(bullet(l)));
  }

  return new Document({
    creator: "SEO-Аудит",
    title: `Аудит карточки Яндекс Бизнеса — ${report.header.companyName}`,
    numbering: {
      config: [
        {
          reference: "yb-bullets",
          levels: [
            {
              level: 0,
              format: LevelFormat.BULLET,
              text: "•",
              alignment: AlignmentType.LEFT,
              style: { paragraph: { indent: { left: 540, hanging: 260 } } },
            },
          ],
        },
      ],
    },
    sections: [
      {
        properties: {
          page: {
            size: { width: 11906, height: 16838 },
            margin: { top: 960, right: 900, bottom: 960, left: 900 },
          },
        },
        headers: {
          default: new Header({
            children: [
              new Paragraph({
                border: { bottom: { style: BorderStyle.SINGLE, size: 4, color: C.borderLight, space: 4 } },
                tabStops: [{ type: TabStopType.RIGHT, position: PAGE_W }],
                children: [
                  new TextRun({ text: `Аудит карточки Яндекс Бизнеса · ${report.header.companyName}`, size: 16, color: C.muted, font: FONT }),
                  new TextRun({ text: `\t${report.header.auditDate ?? new Date().toLocaleDateString("ru-RU")}`, size: 16, color: C.muted, font: FONT }),
                ],
              }),
            ],
          }),
        },
        footers: {
          default: new Footer({
            children: [
              new Paragraph({
                alignment: AlignmentType.RIGHT,
                children: [
                  new TextRun({ text: "Клиентский отчёт · Стр. ", size: 16, color: C.muted, font: FONT }),
                  new TextRun({ children: [PageNumber.CURRENT], size: 16, color: C.muted, font: FONT }),
                ],
              }),
            ],
          }),
        },
        children: blocks,
      },
    ],
  });
}

export async function downloadYandexBusinessDocx(report: YandexBusinessAuditReport): Promise<void> {
  const doc = buildYandexBusinessDocx(report);
  const blob = await Packer.toBlob(doc);
  const safeName = report.header.companyName
    .replace(/[^a-zA-Zа-яА-ЯёЁ0-9_-]+/g, "_")
    .replace(/^_+|_+$/g, "")
    .slice(0, 48) || "yandex_business";
  saveAs(blob, `audit_yb_${safeName}_${new Date().toISOString().slice(0, 10)}.docx`);
}