import { AUDIT_PLAYBOOK } from "./playbook";
import type {
  AuditItem,
  AuditResourceItem,
  DeviceScope,
  MergedIssue,
  MergedMetricRow,
  MetricStatus,
  PageSpeedMetrics,
  PageSpeedResults,
  PriorityLevel,
  Severity,
  UnifiedPageSpeedAnalysis,
} from "./types";

export function cleanMarkdown(md: string): string {
  if (!md) return "";
  return md
    .replace(/\[([^\]]+)\]\((https?:\/\/[^)]+)\)\.?/g, "$1")
    .replace(/`([^`]+)`/g, "$1")
    .replace(/\s+/g, " ")
    .trim();
}

export function formatBytesRu(bytes?: number): string {
  if (!bytes || bytes <= 0) return "";
  if (bytes >= 1024 * 1024) return `${(bytes / (1024 * 1024)).toFixed(2).replace(".", ",")} МБ`;
  if (bytes >= 1024) return `${Math.round(bytes / 1024)} КБ`;
  return `${Math.round(bytes)} Б`;
}

export function formatMsRu(ms?: number): string {
  if (!ms || ms <= 0) return "";
  if (ms >= 1000) return `${(ms / 1000).toFixed(2).replace(".", ",")} с`;
  return `${Math.round(ms)} мс`;
}

export function classifyThreshold(
  numeric: number | undefined,
  goodMax: number,
  warnMax: number,
  higherIsBetter = false,
): MetricStatus {
  if (numeric == null || Number.isNaN(numeric)) return "unknown";
  if (higherIsBetter) {
    if (numeric >= goodMax) return "good";
    if (numeric >= warnMax) return "needs-improvement";
    return "poor";
  }
  if (numeric <= goodMax) return "good";
  if (numeric <= warnMax) return "needs-improvement";
  return "poor";
}

export function statusLabelRu(status: MetricStatus): string {
  switch (status) {
    case "good":
      return "Норма";
    case "needs-improvement":
      return "Нужны правки";
    case "poor":
      return "Критично";
    default:
      return "Нет данных";
  }
}

function itemSavingsMs(it?: AuditItem): number {
  if (!it) return 0;
  const direct = it.savingsMs ?? 0;
  const metricMax = Math.max(
    it.metricSavings?.LCP ?? 0,
    it.metricSavings?.TBT ?? 0,
    it.metricSavings?.FCP ?? 0,
  );
  return Math.max(direct, metricMax);
}

function pickWorstSeverity(a?: Severity, b?: Severity): Severity {
  const order: Record<Severity, number> = { critical: 3, warning: 2, info: 1 };
  const sa = a ? order[a] : 0;
  const sb = b ? order[b] : 0;
  const best = Math.max(sa, sb);
  if (best >= 3) return "critical";
  if (best === 2) return "warning";
  return "info";
}

function scopeLabelRu(scope: DeviceScope): string {
  if (scope === "both") return "Mobile + Desktop";
  if (scope === "mobile") return "Только Mobile";
  return "Только Desktop";
}

function mergeResources(m?: AuditResourceItem[], d?: AuditResourceItem[]): AuditResourceItem[] {
  const map = new Map<string, AuditResourceItem>();
  for (const list of [m ?? [], d ?? []]) {
    for (const r of list) {
      const key = r.label.trim();
      if (!key) continue;
      const prev = map.get(key);
      if (!prev) {
        map.set(key, { ...r });
      } else {
        prev.savingsMs = Math.max(prev.savingsMs ?? 0, r.savingsMs ?? 0) || undefined;
        prev.savingsBytes = Math.max(prev.savingsBytes ?? 0, r.savingsBytes ?? 0) || undefined;
      }
    }
  }
  return [...map.values()]
    .sort((a, b) => (b.savingsMs ?? 0) - (a.savingsMs ?? 0) || (b.savingsBytes ?? 0) - (a.savingsBytes ?? 0))
    .slice(0, 6);
}

function detectCwvFromItem(it?: AuditItem): string[] {
  const tags: string[] = [];
  if (!it?.metricSavings) return tags;
  if ((it.metricSavings.LCP ?? 0) > 0) tags.push("LCP");
  if ((it.metricSavings.TBT ?? 0) > 0) tags.push("TBT / INP");
  if ((it.metricSavings.CLS ?? 0) > 0) tags.push("CLS");
  if ((it.metricSavings.FCP ?? 0) > 0) tags.push("FCP");
  return tags;
}

function collectAllAudits(data?: PageSpeedMetrics): Map<string, AuditItem> {
  const map = new Map<string, AuditItem>();
  if (!data) return map;
  for (const it of [...(data.opportunities ?? []), ...(data.diagnostics ?? []), ...(data.failed ?? [])]) {
    if (!map.has(it.id)) map.set(it.id, it);
  }
  return map;
}

const CORE_BLOCKER_IDS = new Set([
  "render-blocking-resources",
  "render-blocking-insight",
  "server-response-time",
  "document-latency-insight",
  "largest-contentful-paint-element",
  "lcp-discovery-insight",
  "lcp-lazy-loaded",
  "prioritize-lcp-image",
  "layout-shifts",
  "cls-culprits-insight",
]);

function determinePriority(
  id: string,
  severity: Severity,
  scope: DeviceScope,
  mobileSavingsMs: number,
  maxSavingsMs: number,
  maxSavingsBytes: number,
  cwv: string[],
): PriorityLevel {
  const affectsCore = cwv.some((c) => c === "LCP" || c === "TBT / INP" || c === "CLS" || c === "TTFB");
  if (
    mobileSavingsMs >= 700 ||
    (severity === "critical" && scope !== "desktop" && CORE_BLOCKER_IDS.has(id)) ||
    (severity === "critical" && scope !== "desktop" && affectsCore && (mobileSavingsMs >= 300 || maxSavingsBytes >= 250 * 1024))
  ) {
    return "P1";
  }
  if (
    severity === "critical" ||
    (severity === "warning" && (scope === "both" || scope === "mobile")) ||
    maxSavingsMs >= 200 ||
    maxSavingsBytes >= 100 * 1024
  ) {
    return "P2";
  }
  return "P3";
}

function evaluateCwvPass(data?: PageSpeedMetrics): boolean | null {
  if (!data) return null;
  const lcp = classifyThreshold(data.lcp?.numeric, 2500, 4000);
  const tbt = classifyThreshold(data.tbt?.numeric, 200, 600);
  const cls = classifyThreshold(data.cls?.numeric, 0.1, 0.25);
  const statuses = [lcp, tbt, cls];
  if (statuses.some((s) => s === "poor" || s === "needs-improvement")) return false;
  if (statuses.some((s) => s === "unknown")) return null;
  return true;
}

function formatCleanTtfb(v?: { display: string; numeric?: number; score?: number | null }): { display: string; status: MetricStatus } {
  if (!v || v.numeric == null || (v.numeric === 0 && v.score == null)) {
    return { display: "—", status: "unknown" };
  }
  return {
    display: v.numeric > 0 ? formatMsRu(v.numeric) : v.display,
    status: classifyThreshold(v.numeric, 800, 1800),
  };
}

function formatCleanBytes(v?: { display: string; numeric?: number }): { display: string; status: MetricStatus } {
  if (!v || v.numeric == null || v.numeric <= 0) return { display: "—", status: "unknown" };
  return {
    display: formatBytesRu(v.numeric),
    status: classifyThreshold(v.numeric, 1_600_000, 3_000_000),
  };
}

export function analyzePageSpeed(opts: {
  url: string;
  results: PageSpeedResults;
  checkedAt?: string | null;
}): UnifiedPageSpeedAnalysis {
  const { url, results, checkedAt } = opts;
  const m = results.mobile;
  const d = results.desktop;
  const hasMobile = Boolean(m);
  const hasDesktop = Boolean(d);
  const mobileScore = m?.score ?? null;
  const desktopScore = d?.score ?? null;

  // Mobile-First Indexing: mobile carries 65% weight when both exist
  const compositeScore: number | null =
    mobileScore != null && desktopScore != null
      ? Math.round(mobileScore * 0.65 + desktopScore * 0.35)
      : (mobileScore ?? desktopScore ?? null);

  let overallGrade: UnifiedPageSpeedAnalysis["overallGrade"] = "Требует доработки";
  let overallStatus: MetricStatus = "needs-improvement";
  if (compositeScore == null) {
    const cruxFast = m?.crux?.overallCategory === "FAST" || d?.crux?.overallCategory === "FAST";
    overallGrade = cruxFast ? "Хорошо" : "Неполный лабораторный замер";
    overallStatus = cruxFast ? "good" : "unknown";
  } else if (compositeScore >= 90 && (mobileScore == null || mobileScore >= 85)) {
    overallGrade = "Отлично";
    overallStatus = "good";
  } else if (compositeScore >= 75 && (mobileScore == null || mobileScore >= 65)) {
    overallGrade = "Хорошо";
    overallStatus = "good";
  } else if (compositeScore < 50 || (mobileScore != null && mobileScore < 45)) {
    overallGrade = "Критическое состояние";
    overallStatus = "poor";
  }

  const metricsMatrix: MergedMetricRow[] = [
    {
      key: "score",
      label: "Performance Score (Lighthouse)",
      shortName: "Score",
      threshold: "90–100",
      impact: "Интегральная оценка производительности",
      mobileDisplay: mobileScore != null ? `${mobileScore} / 100` : "Не рассчитан",
      mobileStatus: mobileScore != null ? classifyThreshold(mobileScore, 90, 50, true) : "unknown",
      desktopDisplay: desktopScore != null ? `${desktopScore} / 100` : "Не рассчитан",
      desktopStatus: desktopScore != null ? classifyThreshold(desktopScore, 90, 50, true) : "unknown",
      targetAfterFix: "Mobile ≥ 75–90, Desktop ≥ 90",
    },
    {
      key: "lcp",
      label: "LCP — отрисовка главного элемента",
      shortName: "LCP",
      threshold: "≤ 2,5 с",
      impact: "Core Web Vitals · прямое влияние на SEO и конверсию",
      mobileDisplay: m?.lcp?.display ?? "—",
      mobileStatus: classifyThreshold(m?.lcp?.numeric, 2500, 4000),
      desktopDisplay: d?.lcp?.display ?? "—",
      desktopStatus: classifyThreshold(d?.lcp?.numeric, 2500, 4000),
      targetAfterFix: "≤ 2,5 с на обеих версиях",
    },
    {
      key: "tbt",
      label: "TBT — блокировка главного потока (аналог INP)",
      shortName: "TBT",
      threshold: "≤ 200 мс",
      impact: "Лабораторный коррелят INP · отзывчивость интерфейса",
      mobileDisplay: m?.tbt?.display ?? "—",
      mobileStatus: classifyThreshold(m?.tbt?.numeric, 200, 600),
      desktopDisplay: d?.tbt?.display ?? "—",
      desktopStatus: classifyThreshold(d?.tbt?.numeric, 200, 600),
      targetAfterFix: "≤ 200 мс (INP ≤ 200 мс)",
    },
    {
      key: "cls",
      label: "CLS — визуальная стабильность макета",
      shortName: "CLS",
      threshold: "≤ 0,10",
      impact: "Core Web Vitals · отсутствие скачков при загрузке",
      mobileDisplay: m?.cls?.display ?? "—",
      mobileStatus: classifyThreshold(m?.cls?.numeric, 0.1, 0.25),
      desktopDisplay: d?.cls?.display ?? "—",
      desktopStatus: classifyThreshold(d?.cls?.numeric, 0.1, 0.25),
      targetAfterFix: "≤ 0,10 (цель < 0,05)",
    },
    {
      key: "fcp",
      label: "FCP — первая отрисовка контента",
      shortName: "FCP",
      threshold: "≤ 1,8 с",
      impact: "Воспринимаемая скорость старта страницы",
      mobileDisplay: m?.fcp?.display ?? "—",
      mobileStatus: classifyThreshold(m?.fcp?.numeric, 1800, 3000),
      desktopDisplay: d?.fcp?.display ?? "—",
      desktopStatus: classifyThreshold(d?.fcp?.numeric, 1800, 3000),
      targetAfterFix: "≤ 1,8 с",
    },
    {
      key: "si",
      label: "Speed Index — скорость заполнения экрана",
      shortName: "SI",
      threshold: "≤ 3,4 с",
      impact: "Динамика визуальной загрузки первого экрана",
      mobileDisplay: m?.speedIndex?.display ?? "—",
      mobileStatus: classifyThreshold(m?.speedIndex?.numeric, 3400, 5800),
      desktopDisplay: d?.speedIndex?.display ?? "—",
      desktopStatus: classifyThreshold(d?.speedIndex?.numeric, 3400, 5800),
      targetAfterFix: "≤ 3,4 с",
    },
  ];

  if (m?.ttfb || d?.ttfb) {
    const mt = formatCleanTtfb(m?.ttfb);
    const dt = formatCleanTtfb(d?.ttfb);
    metricsMatrix.push({
      key: "ttfb",
      label: "TTFB — время ответа сервера",
      shortName: "TTFB",
      threshold: "≤ 800 мс",
      impact: "Фундамент скорости · сдвигает все остальные метрики",
      mobileDisplay: mt.display,
      mobileStatus: mt.status,
      desktopDisplay: dt.display,
      desktopStatus: dt.status,
      targetAfterFix: "≤ 600–800 мс",
    });
  }
  if (m?.totalByteWeight || d?.totalByteWeight) {
    const mb = formatCleanBytes(m?.totalByteWeight);
    const db = formatCleanBytes(d?.totalByteWeight);
    metricsMatrix.push({
      key: "bytes",
      label: "Общий вес переданных ресурсов",
      shortName: "Вес",
      threshold: "≤ 1,6 МБ",
      impact: "Нагрузка на мобильный трафик и время LCP",
      mobileDisplay: mb.display,
      mobileStatus: mb.status,
      desktopDisplay: db.display,
      desktopStatus: db.status,
      targetAfterFix: "≤ 1,5 МБ",
    });
  }
  if (m?.domSize || d?.domSize) {
    metricsMatrix.push({
      key: "dom",
      label: "Размер DOM-дерева",
      shortName: "DOM",
      threshold: "≤ 800–1 500 узлов",
      impact: "Потребление памяти и скорость пересчёта стилей",
      mobileDisplay: m?.domSize?.display ?? "—",
      mobileStatus: classifyThreshold(m?.domSize?.numeric, 800, 1500),
      desktopDisplay: d?.domSize?.display ?? "—",
      desktopStatus: classifyThreshold(d?.domSize?.numeric, 800, 1500),
      targetAfterFix: "≤ 1 500 узлов",
    });
  }

  // Merge & deduplicate audits across Mobile + Desktop
  const mobileMap = collectAllAudits(m);
  const desktopMap = collectAllAudits(d);
  const allIds = new Set<string>([...mobileMap.keys(), ...desktopMap.keys()]);

  const issues: MergedIssue[] = [];
  for (const id of allIds) {
    const mi = mobileMap.get(id);
    const di = desktopMap.get(id);
    const primary = mi ?? di;
    if (!primary) continue;

    const scope: DeviceScope = mi && di ? "both" : mi ? "mobile" : "desktop";
    const severity = pickWorstSeverity(mi?.severity, di?.severity);
    const mobileSavingsMs = itemSavingsMs(mi);
    const desktopSavingsMs = itemSavingsMs(di);
    const maxSavingsMs = Math.max(mobileSavingsMs, desktopSavingsMs);
    const maxSavingsBytes = Math.max(mi?.savingsBytes ?? 0, di?.savingsBytes ?? 0);

    const pb = AUDIT_PLAYBOOK[id];
    const detectedCwv = [...new Set([...(pb?.cwv ?? []), ...detectCwvFromItem(mi), ...detectCwvFromItem(di)])];
    const cwv = detectedCwv.length ? detectedCwv : ["Скорость загрузки"];
    const priority = determinePriority(id, severity, scope, mobileSavingsMs, maxSavingsMs, maxSavingsBytes, cwv);

    const sevWeight = severity === "critical" ? 300 : severity === "warning" ? 150 : 40;
    const scopeWeight = scope === "both" ? 180 : scope === "mobile" ? 120 : 40;
    const priorityWeight = priority === "P1" ? 1000 : priority === "P2" ? 500 : 100;
    const rankScore =
      priorityWeight + sevWeight + scopeWeight + mobileSavingsMs * 1.3 + desktopSavingsMs * 0.5 + Math.min(maxSavingsBytes / 4096, 300);

    const cleanedDesc = cleanMarkdown(primary.description);
    issues.push({
      id,
      priority,
      severity,
      scope,
      scopeLabel: scopeLabelRu(scope),
      title: pb?.title ?? primary.title,
      category: pb?.category ?? "Диагностика Lighthouse",
      cwv,
      role: pb?.role ?? "Фронтенд",
      effort: pb?.effort ?? "Средняя",
      mobileValue: mi?.displayValue || (mobileSavingsMs > 0 ? `экономия ~${formatMsRu(mobileSavingsMs)}` : undefined),
      desktopValue: di?.displayValue || (desktopSavingsMs > 0 ? `экономия ~${formatMsRu(desktopSavingsMs)}` : undefined),
      mobileSavingsMs,
      desktopSavingsMs,
      maxSavingsMs,
      maxSavingsBytes,
      why: pb?.why ?? (cleanedDesc || "Данный фактор замедляет загрузку или интерактивность страницы по оценке Google Lighthouse."),
      steps: pb?.steps ?? [
        "Проверьте перечисленные ниже проблемные ресурсы и устраните узкое место согласно рекомендациям Lighthouse.",
        "После внедрения выполните повторный замер для Mobile и Desktop и зафиксируйте улучшение метрик.",
      ],
      acceptance: pb?.acceptance ?? `Аудит «${primary.title}» в Google PageSpeed Insights переходит в зелёную зону на обеих версиях.`,
      resources: mergeResources(mi?.topItems, di?.topItems),
      rankScore,
    });
  }

  issues.sort((a, b) => b.rankScore - a.rankScore);

  const p1Issues = issues.filter((i) => i.priority === "P1");
  const p2Issues = issues.filter((i) => i.priority === "P2");
  const p3Issues = issues.filter((i) => i.priority === "P3");
  const bothDevicesIssuesCount = issues.filter((i) => i.scope === "both").length;
  const totalSavingsMsMobile = issues.reduce((acc, i) => acc + i.mobileSavingsMs, 0);
  const totalSavingsMsDesktop = issues.reduce((acc, i) => acc + i.desktopSavingsMs, 0);
  const totalSavingsBytesMax = issues.reduce((acc, i) => acc + i.maxSavingsBytes, 0);

  // Executive summary tailored to actual Mobile + Desktop numbers
  const executiveSummary: string[] = [];
  if (mobileScore != null && desktopScore != null) {
    executiveSummary.push(
      `По результатам объединённой проверки Google Lighthouse страница получила ${mobileScore}/100 на мобильных устройствах и ${desktopScore}/100 на десктопе (итоговый статус: ${overallGrade.toLowerCase()}).`,
    );
  } else if (hasMobile && mobileScore == null && desktopScore != null) {
    executiveSummary.push(
      `Десктопная версия получила ${desktopScore}/100, а для мобильной версии Google Lighthouse не смог рассчитать итоговый лабораторный балл (не получены LCP/TBT при эмуляции — рекомендуется повторный замер).`,
    );
  } else if (hasDesktop && desktopScore == null && mobileScore != null) {
    executiveSummary.push(
      `Мобильная версия получила ${mobileScore}/100, а для десктопной версии итоговый лабораторный балл Lighthouse не был рассчитан (неполный замер).`,
    );
  } else if (mobileScore == null && desktopScore == null) {
    executiveSummary.push(
      "Google Lighthouse не смог рассчитать итоговый лабораторный Performance Score в этом запуске (часть метрик LCP/TBT не была получена при эмуляции). Ниже приведены все выявленные аудиты, доступные метрики и полевые данные реальных пользователей CrUX.",
    );
  } else if (hasMobile && mobileScore != null) {
    executiveSummary.push(
      `Выполнен замер мобильной версии: ${mobileScore}/100 (данные для десктопа не были получены при проверке).`,
    );
  } else if (hasDesktop) {
    executiveSummary.push(
      `Выполнен замер десктопной версии: ${desktopScore}/100 (данные для мобильной версии не были получены при проверке; рекомендуется перепроверить Mobile из-за Mobile-First индексации Google).`,
    );
  }

  const cwvMobile = evaluateCwvPass(m);
  const failedCoreMobile = metricsMatrix
    .filter((r) => ["lcp", "tbt", "cls"].includes(r.key) && (r.mobileStatus === "poor" || r.mobileStatus === "needs-improvement"))
    .map((r) => `${r.shortName} (${r.mobileDisplay})`);
  if (failedCoreMobile.length > 0) {
    executiveSummary.push(
      `Ключевые отклонения от порогов Core Web Vitals на мобильной версии: ${failedCoreMobile.join(", ")}. Так как Google ранжирует сайты по принципу Mobile-First Indexing, улучшение мобильных метрик имеет первостепенный приоритет.`,
    );
  } else if (cwvMobile === true) {
    executiveSummary.push(
      "Лабораторные метрики Core Web Vitals на мобильной версии (LCP, TBT, CLS) находятся в зелёной зоне Google — критических угроз ранжированию по скорости нет.",
    );
  } else if (hasMobile && cwvMobile === null) {
    const cruxMobFast = m?.crux?.overallCategory === "FAST";
    executiveSummary.push(
      cruxMobFast
        ? "Часть лабораторных метрик Core Web Vitals на Mobile не была получена в этом замере, однако полевые данные реальных пользователей Chrome (CrUX) для мобильной версии находятся в зелёной зоне (FAST)."
        : "Часть лабораторных метрик Core Web Vitals на мобильной версии (LCP/TBT) не была получена в этом замере — рекомендуется выполнить повторную проверку для полной верификации.",
    );
  }

  if (issues.length > 0) {
    const topCategories = [...new Set(issues.slice(0, 4).map((i) => i.category))];
    executiveSummary.push(
      `После объединения отчётов Mobile и Desktop выявлено ${issues.length} уникальных точек оптимизации (из них ${bothDevicesIssuesCount} затрагивают обе версии, ${p1Issues.length} критических задач P1). Главные зоны роста: ${topCategories.join(", ").toLowerCase()}.`,
    );
  } else {
    executiveSummary.push("Значимых технических узких мест по данным Lighthouse не обнаружено — достаточно периодического мониторинга после релизов.");
  }

  let mobileDesktopGapNote: string | null = null;
  if (mobileScore != null && desktopScore != null) {
    const gap = desktopScore - mobileScore;
    if (gap >= 25) {
      mobileDesktopGapNote = `Существенный разрыв между Desktop (${desktopScore}) и Mobile (${mobileScore}) — разница ${gap} баллов. Это классический признак тяжёлого JavaScript, больших неоптимизированных изображений или сторонних виджетов, которые незаметны на мощном ПК, но критично тормозят смартфоны в сети 4G.`;
    } else if (gap <= -15) {
      mobileDesktopGapNote = `Мобильная версия (${mobileScore}) работает быстрее десктопной (${desktopScore}) на ${Math.abs(gap)} баллов — вероятно, на десктопе загружаются более тяжёлые медиафайлы, фоновые видео или дополнительные виджеты.`;
    } else if (mobileScore < 50 && desktopScore < 50) {
      mobileDesktopGapNote = `Обе версии находятся в красной зоне (Mobile ${mobileScore} / Desktop ${desktopScore}) — проблема носит системный характер (ответ сервера TTFB, блокирующие ресурсы или общий вес страницы) и её устранение одновременно ускорит оба канала.`;
    }
  }

  return {
    url: m?.finalUrl || d?.finalUrl || url,
    checkedAt: checkedAt ? new Date(checkedAt) : new Date(),
    hasMobile,
    hasDesktop,
    mobileScore,
    desktopScore,
    overallGrade,
    overallStatus,
    executiveSummary,
    mobileDesktopGapNote,
    cwvPassedMobile: evaluateCwvPass(m),
    cwvPassedDesktop: evaluateCwvPass(d),
    metricsMatrix,
    issues,
    p1Issues,
    p2Issues,
    p3Issues,
    bothDevicesIssuesCount,
    totalSavingsMsMobile,
    totalSavingsMsDesktop,
    totalSavingsBytesMax,
    lcpElementMobile: m?.lcpElement,
    lcpElementDesktop: d?.lcpElement,
    lighthouseVersion: m?.lighthouseVersion || d?.lighthouseVersion,
    cruxMobile: m?.crux,
    cruxDesktop: d?.crux,
  };
}