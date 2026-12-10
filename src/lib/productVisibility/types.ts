// Товарная видимость: общие типы. Все числа считаются программно (см. metrics.ts),
// ИИ только интерпретирует готовые показатели.

export type ReportKind = 'search_visibility' | 'price_analysis' | 'market_benchmark' | 'unknown';

export const KIND_LABELS: Record<ReportKind, string> = {
  search_visibility: 'Видимость в Поиске',
  price_analysis: 'Анализ цен',
  market_benchmark: 'Показатели по рынку',
  unknown: 'Неизвестный формат',
};

export type FieldKey =
  | 'query' | 'demand' | 'pagesShown' | 'impressions' | 'clicks' | 'ctr' | 'position' | 'urls'
  | 'productName' | 'offerId' | 'sku' | 'price' | 'priceFrom' | 'priceTo' | 'priceBadge'
  | 'category' | 'sub1' | 'sub2' | 'sub3' | 'sub4'
  | 'medianImpressions' | 'medianClicks' | 'medianCtr' | 'medianPosition' | 'offers';

export const FIELD_LABELS: Record<FieldKey, string> = {
  query: 'Поисковый запрос', demand: 'Спрос', pagesShown: 'Показано страниц', impressions: 'Показы',
  clicks: 'Клики', ctr: 'CTR', position: 'Средняя позиция', urls: 'URL товарной страницы',
  productName: 'Название товара', offerId: 'Идентификатор товара (offer_id)', sku: 'Артикул',
  price: 'Цена', priceFrom: 'ОК-цена от', priceTo: 'ОК-цена до', priceBadge: 'Значок цены',
  category: 'Категория', sub1: 'Подкатегория 1', sub2: 'Подкатегория 2', sub3: 'Подкатегория 3', sub4: 'Подкатегория 4',
  medianImpressions: 'Медиана показов (рынок)', medianClicks: 'Медиана кликов (рынок)',
  medianCtr: 'Медиана CTR (рынок)', medianPosition: 'Медиана позиции (рынок)', offers: 'Количество предложений',
};

export const NUMERIC_FIELDS: FieldKey[] = [
  'demand', 'pagesShown', 'impressions', 'clicks', 'ctr', 'position', 'price', 'priceFrom', 'priceTo',
  'medianImpressions', 'medianClicks', 'medianCtr', 'medianPosition', 'offers',
];

export type ColumnMapping = Partial<Record<FieldKey, number>>; // field -> column index

export interface SheetPreview {
  name: string;
  headerRow: number; // 0-based
  headers: string[];
  rows: unknown[][]; // data rows (raw values)
}

export interface ParsedFile {
  fileName: string;
  size: number;
  format: 'xlsx' | 'xls' | 'csv';
  encoding?: string;
  sheets: { name: string; rowCount: number; hasData: boolean }[];
  dataSheet: SheetPreview | null;
  kind: ReportKind;
  mapping: ColumnMapping;
  warnings: string[];
}

export interface QualityReport {
  totalRows: number;
  emptyRows: number;
  duplicateRows: number;
  invalidNumbers: Partial<Record<FieldKey, number>>;
  missingValues: Partial<Record<FieldKey, number>>;
  invalidUrls: number;
  urlSamples: string[];
  notes: string[];
}

export interface SearchRow { query: string; demand: number | null; pagesShown: number | null; impressions: number | null; clicks: number | null; ctrFile: number | null; position: number | null; urls: string[] }
export interface PriceRow { name: string; url: string | null; offerId: string | null; price: number | null; from: number | null; to: number | null; badge: string | null }
export interface MarketRow { path: string[]; level: number; impressions: number | null; clicks: number | null; ctr: number | null; position: number | null; mImpressions: number | null; mClicks: number | null; mCtr: number | null; mPosition: number | null }

export type Confidence = 'confirmed' | 'anomaly' | 'hypothesis';
export type Priority = 'critical' | 'high' | 'medium' | 'low';
export const CONFIDENCE_LABELS: Record<Confidence, string> = { confirmed: 'Подтверждённая проблема', anomaly: 'Аналитическая аномалия', hypothesis: 'Гипотеза, требует проверки' };
export const PRIORITY_LABELS: Record<Priority, string> = { critical: 'Критический', high: 'Высокий', medium: 'Средний', low: 'Низкий' };

export interface Issue {
  id: string;
  source: ReportKind | 'cross';
  title: string;
  description: string;
  evidence: { label: string; value: string }[];
  affected: number;
  affectedUnit: string;
  examples: { label: string; url?: string; value?: string }[];
  cause: string;
  confidence: Confidence;
  priority: Priority;
  actions: string[];
  checkCriterion: string;
  workArea: string;
}

export type TaskStatus = 'new' | 'planned' | 'in_progress' | 'done' | 'recheck';
export const TASK_STATUS_LABELS: Record<TaskStatus, string> = { new: 'Новая', planned: 'Запланирована', in_progress: 'В работе', done: 'Выполнена', recheck: 'Требует повторной проверки' };

export interface PlanTask {
  id: string;
  issueId: string | null;
  title: string;
  problem: string;
  rationale: string;
  scope: string;
  actions: string[];
  priority: Priority;
  expected: string;
  criterion: string;
  deadline: string;
  status: TaskStatus;
}

export interface SourceMeta {
  kind: ReportKind;
  fileName: string;
  size: number;
  format: string;
  sheet: string;
  rows: number;
  columns: string[];
  mapping: ColumnMapping;
  storagePath: string | null;
  periodHint: string | null;
  quality: QualityReport;
}
