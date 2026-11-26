export type Strategy = "mobile" | "desktop";

export type Severity = "critical" | "warning" | "info";

export type MetricStatus = "good" | "needs-improvement" | "poor" | "unknown";

export type PriorityLevel = "P1" | "P2" | "P3";

export type DeviceScope = "both" | "mobile" | "desktop";

export type MetricValue = {
  display: string;
  numeric?: number;
  score?: number | null;
};

export type AuditResourceItem = {
  label: string;
  detail?: string;
  savingsMs?: number;
  savingsBytes?: number;
};

export type AuditItem = {
  id: string;
  title: string;
  description: string;
  displayValue?: string;
  score: number | null;
  scoreDisplayMode: string;
  savingsMs?: number;
  savingsBytes?: number;
  metricSavings?: Partial<Record<"LCP" | "FCP" | "TBT" | "CLS", number>>;
  topItems?: AuditResourceItem[];
  severity: Severity;
};

export type CruxMetric = {
  percentile: number;
  category: "FAST" | "AVERAGE" | "SLOW" | string;
};

export type CruxData = {
  source: "url" | "origin";
  overallCategory?: string;
  lcp?: CruxMetric;
  inp?: CruxMetric;
  cls?: CruxMetric;
  fcp?: CruxMetric;
  ttfb?: CruxMetric;
};

export type PageSpeedMetrics = {
  score: number | null;
  finalUrl?: string;
  lighthouseVersion?: string;
  passedAuditsCount?: number;
  lcp?: MetricValue;
  tbt?: MetricValue;
  cls?: MetricValue;
  fcp?: MetricValue;
  speedIndex?: MetricValue;
  ttfb?: MetricValue;
  tti?: MetricValue;
  totalByteWeight?: MetricValue;
  domSize?: MetricValue;
  lcpElement?: string;
  crux?: CruxData;
  opportunities: AuditItem[];
  diagnostics: AuditItem[];
  failed: AuditItem[];
};

export type PageSpeedResults = Partial<Record<Strategy, PageSpeedMetrics>>;

export type AuditPlaybookEntry = {
  title: string;
  category: "Рендер и CSS" | "JavaScript и интерактивность" | "Изображения и медиа" | "Сервер и кэширование" | "Стабильность вёрстки" | "Шрифты и сторонние ресурсы";
  cwv: string[];
  role: "Фронтенд" | "Бэкенд / DevOps" | "Контент / Дизайн" | "Фронтенд / Бэкенд";
  effort: "Низкая" | "Средняя" | "Высокая";
  why: string;
  steps: string[];
  acceptance: string;
};

export type MergedMetricRow = {
  key: string;
  label: string;
  shortName: string;
  threshold: string;
  impact: string;
  mobileDisplay: string;
  mobileStatus: MetricStatus;
  desktopDisplay: string;
  desktopStatus: MetricStatus;
  targetAfterFix: string;
};

export type MergedIssue = {
  id: string;
  priority: PriorityLevel;
  severity: Severity;
  scope: DeviceScope;
  scopeLabel: string;
  title: string;
  category: string;
  cwv: string[];
  role: string;
  effort: string;
  mobileValue?: string;
  desktopValue?: string;
  mobileSavingsMs: number;
  desktopSavingsMs: number;
  maxSavingsMs: number;
  maxSavingsBytes: number;
  why: string;
  steps: string[];
  acceptance: string;
  resources: AuditResourceItem[];
  rankScore: number;
};

export type UnifiedPageSpeedAnalysis = {
  url: string;
  checkedAt: Date;
  hasMobile: boolean;
  hasDesktop: boolean;
  mobileScore: number | null;
  desktopScore: number | null;
  overallGrade: "Отлично" | "Хорошо" | "Требует доработки" | "Критическое состояние" | "Неполный лабораторный замер";
  overallStatus: MetricStatus;
  executiveSummary: string[];
  mobileDesktopGapNote: string | null;
  cwvPassedMobile: boolean | null;
  cwvPassedDesktop: boolean | null;
  metricsMatrix: MergedMetricRow[];
  issues: MergedIssue[];
  p1Issues: MergedIssue[];
  p2Issues: MergedIssue[];
  p3Issues: MergedIssue[];
  bothDevicesIssuesCount: number;
  totalSavingsMsMobile: number;
  totalSavingsMsDesktop: number;
  totalSavingsBytesMax: number;
  lcpElementMobile?: string;
  lcpElementDesktop?: string;
  lighthouseVersion?: string;
  cruxMobile?: CruxData;
  cruxDesktop?: CruxData;
};