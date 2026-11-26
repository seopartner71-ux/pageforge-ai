import { describe, expect, it } from "vitest";
import { Packer } from "docx";
import { analyzePageSpeed, classifyThreshold } from "./analyzePageSpeed";
import { buildPageSpeedDocx } from "./exportPageSpeedReport";
import type { PageSpeedResults } from "./types";

const SAMPLE_RESULTS: PageSpeedResults = {
  mobile: {
    score: 42,
    finalUrl: "https://example.ru/",
    lighthouseVersion: "12.2.0",
    lcp: { display: "4,8 с", numeric: 4800 },
    tbt: { display: "680 мс", numeric: 680 },
    cls: { display: "0,04", numeric: 0.04 },
    fcp: { display: "2,4 с", numeric: 2400 },
    speedIndex: { display: "5,1 с", numeric: 5100 },
    ttfb: { display: "920 мс", numeric: 920 },
    lcpElement: '<img src="/hero.jpg" class="hero-img">',
    opportunities: [
      {
        id: "render-blocking-resources",
        title: "Устраните ресурсы, блокирующие отображение",
        description: "Ресурсы блокируют первую отрисовку.",
        displayValue: "Потенциальная экономия: 840 мс",
        score: 0.2,
        scoreDisplayMode: "numeric",
        savingsMs: 840,
        savingsBytes: 120000,
        severity: "critical",
        topItems: [{ label: "https://example.ru/css/all.css", savingsMs: 520, savingsBytes: 98000 }],
      },
      {
        id: "modern-image-formats",
        title: "Используйте современные форматы изображений",
        description: "WebP и AVIF сжимают лучше.",
        displayValue: "Экономия: 420 КБ",
        score: 0.4,
        scoreDisplayMode: "numeric",
        savingsMs: 360,
        savingsBytes: 430080,
        severity: "critical",
      },
    ],
    diagnostics: [],
    failed: [],
  },
  desktop: {
    score: 86,
    finalUrl: "https://example.ru/",
    lighthouseVersion: "12.2.0",
    lcp: { display: "1,7 с", numeric: 1700 },
    tbt: { display: "90 мс", numeric: 90 },
    cls: { display: "0,02", numeric: 0.02 },
    fcp: { display: "0,9 с", numeric: 900 },
    speedIndex: { display: "1,6 с", numeric: 1600 },
    ttfb: { display: "410 мс", numeric: 410 },
    opportunities: [
      {
        id: "render-blocking-resources",
        title: "Устраните ресурсы, блокирующие отображение",
        description: "Ресурсы блокируют первую отрисовку.",
        displayValue: "Потенциальная экономия: 210 мс",
        score: 0.65,
        scoreDisplayMode: "numeric",
        savingsMs: 210,
        savingsBytes: 120000,
        severity: "warning",
        topItems: [{ label: "https://example.ru/css/all.css", savingsMs: 210, savingsBytes: 98000 }],
      },
    ],
    diagnostics: [
      {
        id: "uses-long-cache-ttl",
        title: "Настройте кэширование",
        description: "Короткий TTL для статики.",
        displayValue: "Найдено ресурсов: 8",
        score: 0.7,
        scoreDisplayMode: "numeric",
        savingsBytes: 64000,
        severity: "info",
      },
    ],
    failed: [],
  },
};

describe("Unified PageSpeed Mobile + Desktop report analysis", () => {
  it("classifies Core Web Vitals thresholds accurately", () => {
    expect(classifyThreshold(2500, 2500, 4000)).toBe("good");
    expect(classifyThreshold(3200, 2500, 4000)).toBe("needs-improvement");
    expect(classifyThreshold(4800, 2500, 4000)).toBe("poor");
    expect(classifyThreshold(0.08, 0.1, 0.25)).toBe("good");
    expect(classifyThreshold(0.3, 0.1, 0.25)).toBe("poor");
  });

  it("merges and deduplicates Mobile + Desktop audits with correct scope and priority", () => {
    const analysis = analyzePageSpeed({ url: "https://example.ru", results: SAMPLE_RESULTS, checkedAt: "2026-11-26T10:00:00Z" });

    expect(analysis.hasMobile).toBe(true);
    expect(analysis.hasDesktop).toBe(true);
    expect(analysis.mobileScore).toBe(42);
    expect(analysis.desktopScore).toBe(86);
    expect(analysis.cwvPassedMobile).toBe(false);
    expect(analysis.cwvPassedDesktop).toBe(true);
    expect(analysis.mobileDesktopGapNote).toContain("44");

    // 3 unique issues instead of 4 duplicated rows
    expect(analysis.issues).toHaveLength(3);
    expect(analysis.bothDevicesIssuesCount).toBe(1);

    const rb = analysis.issues.find((i) => i.id === "render-blocking-resources");
    expect(rb?.scope).toBe("both");
    expect(rb?.priority).toBe("P1");
    expect(rb?.mobileSavingsMs).toBe(840);
    expect(rb?.desktopSavingsMs).toBe(210);
    expect(rb?.resources).toHaveLength(1);

    const img = analysis.issues.find((i) => i.id === "modern-image-formats");
    expect(img?.scope).toBe("mobile");
    expect(img?.priority).toBe("P1");

    const cache = analysis.issues.find((i) => i.id === "uses-long-cache-ttl");
    expect(cache?.scope).toBe("desktop");
    expect(cache?.priority).toBe("P3");
    expect(analysis.issues[0]?.priority).toBe("P1");
  });

  it("builds a valid non-empty unified Word (.docx) document", async () => {
    const { doc } = buildPageSpeedDocx({ url: "https://example.ru", results: SAMPLE_RESULTS, checkedAt: "2026-11-26T10:00:00Z" });
    const buf = await Packer.toBuffer(doc);
    expect(buf.byteLength).toBeGreaterThan(5000);
    // DOCX is a ZIP archive starting with PK\x03\x04
    expect(buf[0]).toBe(0x50);
    expect(buf[1]).toBe(0x4b);
  });

  it("handles single-device fallback gracefully", () => {
    const analysis = analyzePageSpeed({ url: "https://example.ru", results: { desktop: SAMPLE_RESULTS.desktop } });
    expect(analysis.hasMobile).toBe(false);
    expect(analysis.hasDesktop).toBe(true);
    expect(analysis.desktopScore).toBe(86);
    expect(analysis.mobileScore).toBeNull();
    expect(analysis.issues).toHaveLength(2);
  });

  it("never marks CWV as passed when LCP or TBT are missing or score is null", () => {
    const incomplete = analyzePageSpeed({
      url: "https://example.ru",
      results: {
        mobile: {
          score: null,
          cls: { display: "0", numeric: 0 },
          opportunities: [],
          diagnostics: [],
          failed: [],
        },
        desktop: SAMPLE_RESULTS.desktop,
      },
    });
    expect(incomplete.mobileScore).toBeNull();
    expect(incomplete.cwvPassedMobile).toBeNull();
    expect(incomplete.overallGrade).not.toBe("Критическое состояние");
  });

  it("never prints 'null/100' or fake critical verdict when both scores are null", () => {
    const bothNull = analyzePageSpeed({
      url: "https://example.ru",
      results: {
        mobile: { score: null, opportunities: [], diagnostics: [], failed: [] },
        desktop: { score: null, opportunities: [], diagnostics: [], failed: [] },
      },
    });
    expect(bothNull.overallGrade).toBe("Неполный лабораторный замер");
    expect(bothNull.executiveSummary.join(" ")).not.toContain("null");
  });
});