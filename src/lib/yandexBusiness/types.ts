import { supabase } from "@/integrations/supabase/client";

export type CheckTier = "critical" | "important" | "recommended";
export type CheckStatus = "ok" | "fail" | "warn";
export type ActionPriority = "P1" | "P2" | "P3";

export interface YandexBusinessAuditReport {
  header: {
    companyName: string;
    address: string | null;
    platform: string | null;
    auditDate: string | null;
    headlineSummary: string | null;
    lostRevenueAmount: string | null;
    lostRevenueNote: string | null;
    scopeNote: string | null;
  };
  kpis: {
    visibilityPct: string | null;
    visibilitySubtext: string | null;
    completenessPct: string | null;
    completenessSubtext: string | null;
    reputationRating: string | null;
    reputationSubtext: string | null;
  };
  reviews: {
    analyzedCount: number | null;
    summaryText: string | null;
    rating: number | null;
    positiveCount: number | null;
    neutralCount: number | null;
    negativeCount: number | null;
    avgResponseTime: string | null;
    responseTimeNote: string | null;
    responseTimeAlert: boolean | null;
    unansweredCount: number | null;
    unansweredNote: string | null;
    praisedQuote: string | null;
    attentionNote: string | null;
    swotStrengths: string | null;
    swotWeaknesses: string | null;
    swotOpportunities: string | null;
    swotThreats: string | null;
  };
  completeness: {
    percent: number | null;
    subtitle: string | null;
    items: Array<{
      tier: CheckTier;
      status: CheckStatus;
      title: string;
      value: string | null;
    }>;
  };
  localDemand: {
    radiusMeters: number | null;
    trafficSharePct: string | null;
    leaderShareNote: string | null;
    residentsCount: string | null;
    officeWorkersCount: string | null;
    averageCheck: string | null;
    unrealizedDemandYear: string | null;
    totalMarketNote: string | null;
    yandexBusinessRank: string | null;
    rubricQueries30d: string | null;
    directClicksCompany: number | null;
    directClicksLeader: number | null;
    categoryClicksCompany: number | null;
    categoryClicksLeader: number | null;
  };
  searchVisibility: {
    subtitle: string | null;
    top10Count: number | null;
    pos11to20Count: number | null;
    pos21PlusCount: number | null;
    shownNote: string | null;
    leaderGapCount: number | null;
    leaderGapTitle: string | null;
    leaderGapNote: string | null;
    queries: Array<{
      query: string;
      position: string;
    }>;
  };
  quickStart: Array<{
    title: string;
    description: string | null;
    priority: CheckTier;
    channel: string | null;
  }>;
  aiConclusion: {
    executiveVerdict: string;
    keyBottlenecks: string[];
    actionPlan: Array<{
      priority: ActionPriority;
      title: string;
      rationale: string;
      steps: string[];
      expectedImpact: string;
    }>;
    limitations: string[];
  };
}

export const MAX_SCREENSHOTS = 12;
const PAYLOAD_BUDGET_CHARS = 780_000;

function loadImage(file: File): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const url = URL.createObjectURL(file);
    const img = new Image();
    img.onload = () => {
      URL.revokeObjectURL(url);
      resolve(img);
    };
    img.onerror = () => {
      URL.revokeObjectURL(url);
      reject(new Error(`Не удалось прочитать изображение ${file.name}`));
    };
    img.src = url;
  });
}

async function encodeImage(file: File, maxWidth: number, quality: number): Promise<string> {
  const img = await loadImage(file);
  const scale = img.width > maxWidth ? maxWidth / img.width : 1;
  const width = Math.max(1, Math.round(img.width * scale));
  const height = Math.max(1, Math.round(img.height * scale));
  const canvas = document.createElement("canvas");
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext("2d");
  if (!ctx) throw new Error("Браузер не поддерживает сжатие изображений");
  ctx.fillStyle = "#FFFFFF";
  ctx.fillRect(0, 0, width, height);
  ctx.drawImage(img, 0, 0, width, height);
  return canvas.toDataURL("image/jpeg", quality);
}

export async function prepareScreenshotsForUpload(files: File[]): Promise<string[]> {
  if (files.length > MAX_SCREENSHOTS) {
    throw new Error(`Можно загрузить максимум ${MAX_SCREENSHOTS} скриншотов за раз`);
  }
  const presets: Array<[number, number]> = [
    [1240, 0.78],
    [1040, 0.68],
    [880, 0.58],
  ];
  for (const [maxW, q] of presets) {
    const encoded = await Promise.all(files.map((f) => encodeImage(f, maxW, q)));
    const totalChars = encoded.reduce((sum, s) => sum + s.length, 0);
    if (totalChars <= PAYLOAD_BUDGET_CHARS) return encoded;
  }
  throw new Error("Скриншоты слишком объёмные. Уменьшите количество изображений до 8–10.");
}

export type AuditStage = "reading" | "reasoning" | "formatting" | "analyzing";

export async function requestYandexBusinessAudit(opts: {
  images: string[];
  notes: string;
  signal?: AbortSignal;
  onStage?: (stage: AuditStage) => void;
}): Promise<YandexBusinessAuditReport> {
  const {
    data: { session },
  } = await supabase.auth.getSession();
  if (!session?.access_token) throw new Error("Войдите в аккаунт");

  const baseUrl = import.meta.env["VITE_SUPABASE_URL"];
  const publishableKey = import.meta.env["VITE_SUPABASE_PUBLISHABLE_KEY"];
  const response = await fetch(`${baseUrl}/functions/v1/yandex-business-audit`, {
    method: "POST",
    signal: opts.signal,
    headers: {
      Authorization: `Bearer ${session.access_token}`,
      apikey: publishableKey,
      "Content-Type": "application/json",
    },
    body: JSON.stringify({ images: opts.images, notes: opts.notes }),
  });

  if (!response.ok) {
    const err = await response.json().catch(() => ({ error: "" }));
    throw new Error(err.error || `Ошибка сервера (${response.status})`);
  }
  if (!response.body) throw new Error("Пустой ответ сервера");

  const reader = response.body.getReader();
  const decoder = new TextDecoder();
  let buffer = "";
  let report: YandexBusinessAuditReport | null = null;

  try {
    for (;;) {
      const { done, value } = await reader.read();
      if (done) break;
      buffer += decoder.decode(value, { stream: true });
      const lines = buffer.split("\n");
      buffer = lines.pop() ?? "";
      for (const line of lines) {
        if (!line.startsWith("data: ")) continue;
        const event = JSON.parse(line.slice(6));
        if (event.type === "progress" && event.stage) {
          opts.onStage?.(event.stage as AuditStage);
        } else if (event.type === "error") {
          throw new Error(event.error || "Не удалось сформировать отчёт");
        } else if (event.type === "report" && event.report) {
          report = event.report as YandexBusinessAuditReport;
        }
      }
    }
  } finally {
    reader.releaseLock();
  }

  if (!report) throw new Error("Не удалось получить готовый отчёт от ИИ");
  return report;
}