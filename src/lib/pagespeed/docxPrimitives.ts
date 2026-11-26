import {
  AlignmentType,
  BorderStyle,
  HeadingLevel,
  Paragraph,
  ShadingType,
  Table,
  TableCell,
  TableRow,
  TextRun,
  VerticalAlign,
  WidthType,
} from "docx";
import type { MetricStatus, PriorityLevel } from "./types";

export const FONT = "Calibri";
// A4 Portrait: 11906 DXA wide, 900 DXA left/right margins => 10106 DXA usable width
export const PAGE_W = 10106;

export const C = {
  navy: "0F172A",
  primary: "1E3A8A",
  accent: "2563EB",
  text: "1E293B",
  muted: "64748B",
  border: "CBD5E1",
  borderLight: "E2E8F0",
  headerBg: "EFF6FF",
  zebraBg: "F8FAFC",
  goodText: "047857",
  goodBg: "ECFDF5",
  warnText: "B45309",
  warnBg: "FFFBEB",
  poorText: "B91C1C",
  poorBg: "FEF2F2",
  p1Bg: "FEE2E2",
  p2Bg: "FEF3C7",
  p3Bg: "DBEAFE",
};

export const thinBorder = { style: BorderStyle.SINGLE, size: 4, color: C.border };
export const allBorders = { top: thinBorder, bottom: thinBorder, left: thinBorder, right: thinBorder };
export const noBorder = { style: BorderStyle.NONE, size: 0, color: "FFFFFF" };

export function statusColors(s: MetricStatus): { text: string; bg: string } {
  if (s === "good") return { text: C.goodText, bg: C.goodBg };
  if (s === "needs-improvement") return { text: C.warnText, bg: C.warnBg };
  if (s === "poor") return { text: C.poorText, bg: C.poorBg };
  return { text: C.muted, bg: C.zebraBg };
}

export function priorityColors(p: PriorityLevel): { text: string; bg: string; label: string } {
  if (p === "P1") return { text: C.poorText, bg: C.p1Bg, label: "P1 · Критичный" };
  if (p === "P2") return { text: C.warnText, bg: C.p2Bg, label: "P2 · Высокий" };
  return { text: C.accent, bg: C.p3Bg, label: "P3 · Средний" };
}

export function scoreColors(score: number | null): { text: string; bg: string; label: string } {
  if (score == null) return { text: C.muted, bg: C.zebraBg, label: "Нет данных" };
  if (score >= 90) return { text: C.goodText, bg: C.goodBg, label: "Хорошо" };
  if (score >= 50) return { text: C.warnText, bg: C.warnBg, label: "Требует улучшений" };
  return { text: C.poorText, bg: C.poorBg, label: "Плохо" };
}

export function scaleWidths(ratios: number[], total = PAGE_W): number[] {
  const sum = ratios.reduce((a, b) => a + b, 0);
  const ws = ratios.map((r) => Math.floor((r / sum) * total));
  const diff = total - ws.reduce((a, b) => a + b, 0);
  if (ws.length > 0) ws[ws.length - 1] = (ws[ws.length - 1] ?? 0) + diff;
  return ws;
}

export function pText(
  text: string,
  opts: { bold?: boolean; italics?: boolean; size?: number; color?: string; after?: number; before?: number; align?: (typeof AlignmentType)[keyof typeof AlignmentType] } = {},
): Paragraph {
  return new Paragraph({
    alignment: opts.align,
    spacing: { before: opts.before ?? 0, after: opts.after ?? 90, line: 265 },
    children: [
      new TextRun({
        text,
        bold: opts.bold,
        italics: opts.italics,
        size: opts.size ?? 20,
        color: opts.color ?? C.text,
        font: FONT,
      }),
    ],
  });
}

export function sectionHeading(num: string, title: string): Paragraph {
  return new Paragraph({
    heading: HeadingLevel.HEADING_1,
    keepNext: true,
    spacing: { before: 280, after: 140 },
    border: { bottom: { style: BorderStyle.SINGLE, size: 8, color: C.accent, space: 4 } },
    children: [
      new TextRun({ text: `${num}. `, bold: true, size: 28, color: C.accent, font: FONT }),
      new TextRun({ text: title, bold: true, size: 28, color: C.navy, font: FONT }),
    ],
  });
}

export function subHeading(title: string): Paragraph {
  return new Paragraph({
    heading: HeadingLevel.HEADING_2,
    keepNext: true,
    spacing: { before: 200, after: 90 },
    children: [new TextRun({ text: title, bold: true, size: 23, color: C.primary, font: FONT })],
  });
}

export function calloutBox(title: string, lines: string[], accentColor = C.accent, bgColor = C.headerBg): Table {
  return new Table({
    width: { size: PAGE_W, type: WidthType.DXA },
    columnWidths: [PAGE_W],
    rows: [
      new TableRow({
        children: [
          new TableCell({
            width: { size: PAGE_W, type: WidthType.DXA },
            shading: { fill: bgColor, type: ShadingType.CLEAR, color: "auto" },
            margins: { top: 120, bottom: 120, left: 180, right: 160 },
            borders: {
              top: { style: BorderStyle.SINGLE, size: 4, color: C.borderLight },
              right: { style: BorderStyle.SINGLE, size: 4, color: C.borderLight },
              bottom: { style: BorderStyle.SINGLE, size: 4, color: C.borderLight },
              left: { style: BorderStyle.SINGLE, size: 24, color: accentColor },
            },
            children: [
              new Paragraph({
                spacing: { after: 60 },
                children: [new TextRun({ text: title, bold: true, size: 21, color: accentColor, font: FONT })],
              }),
              ...lines.map((line, i) =>
                new Paragraph({
                  spacing: { after: i === lines.length - 1 ? 0 : 60, line: 260 },
                  children: [new TextRun({ text: line, size: 19, color: C.text, font: FONT })],
                }),
              ),
            ],
          }),
        ],
      }),
    ],
  });
}

export function dataCell(
  text: string,
  opts: {
    width?: number;
    bold?: boolean;
    bg?: string;
    color?: string;
    size?: number;
    align?: (typeof AlignmentType)[keyof typeof AlignmentType];
  } = {},
): TableCell {
  return new TableCell({
    borders: allBorders,
    verticalAlign: VerticalAlign.CENTER,
    width: opts.width ? { size: opts.width, type: WidthType.DXA } : undefined,
    shading: opts.bg ? { fill: opts.bg, type: ShadingType.CLEAR, color: "auto" } : undefined,
    margins: { top: 70, bottom: 70, left: 100, right: 100 },
    children: [
      new Paragraph({
        alignment: opts.align,
        spacing: { after: 0, line: 240 },
        children: [
          new TextRun({
            text: text || "—",
            bold: opts.bold,
            color: opts.color ?? C.text,
            font: FONT,
            size: opts.size ?? 18,
          }),
        ],
      }),
    ],
  });
}