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

const S_NULL = { type: ["string", "null"] } as const;
const N_NULL = { type: ["number", "null"] } as const;
const B_NULL = { type: ["boolean", "null"] } as const;

export const YANDEX_BUSINESS_JSON_SCHEMA = {
  type: "object",
  additionalProperties: false,
  required: [
    "header",
    "kpis",
    "reviews",
    "completeness",
    "localDemand",
    "searchVisibility",
    "quickStart",
    "aiConclusion",
  ],
  properties: {
    header: {
      type: "object",
      additionalProperties: false,
      required: [
        "companyName",
        "address",
        "platform",
        "auditDate",
        "headlineSummary",
        "lostRevenueAmount",
        "lostRevenueNote",
        "scopeNote",
      ],
      properties: {
        companyName: { type: "string" },
        address: S_NULL,
        platform: S_NULL,
        auditDate: S_NULL,
        headlineSummary: S_NULL,
        lostRevenueAmount: S_NULL,
        lostRevenueNote: S_NULL,
        scopeNote: S_NULL,
      },
    },
    kpis: {
      type: "object",
      additionalProperties: false,
      required: [
        "visibilityPct",
        "visibilitySubtext",
        "completenessPct",
        "completenessSubtext",
        "reputationRating",
        "reputationSubtext",
      ],
      properties: {
        visibilityPct: S_NULL,
        visibilitySubtext: S_NULL,
        completenessPct: S_NULL,
        completenessSubtext: S_NULL,
        reputationRating: S_NULL,
        reputationSubtext: S_NULL,
      },
    },
    reviews: {
      type: "object",
      additionalProperties: false,
      required: [
        "analyzedCount",
        "summaryText",
        "rating",
        "positiveCount",
        "neutralCount",
        "negativeCount",
        "avgResponseTime",
        "responseTimeNote",
        "responseTimeAlert",
        "unansweredCount",
        "unansweredNote",
        "praisedQuote",
        "attentionNote",
        "swotStrengths",
        "swotWeaknesses",
        "swotOpportunities",
        "swotThreats",
      ],
      properties: {
        analyzedCount: N_NULL,
        summaryText: S_NULL,
        rating: N_NULL,
        positiveCount: N_NULL,
        neutralCount: N_NULL,
        negativeCount: N_NULL,
        avgResponseTime: S_NULL,
        responseTimeNote: S_NULL,
        responseTimeAlert: B_NULL,
        unansweredCount: N_NULL,
        unansweredNote: S_NULL,
        praisedQuote: S_NULL,
        attentionNote: S_NULL,
        swotStrengths: S_NULL,
        swotWeaknesses: S_NULL,
        swotOpportunities: S_NULL,
        swotThreats: S_NULL,
      },
    },
    completeness: {
      type: "object",
      additionalProperties: false,
      required: ["percent", "subtitle", "items"],
      properties: {
        percent: N_NULL,
        subtitle: S_NULL,
        items: {
          type: "array",
          items: {
            type: "object",
            additionalProperties: false,
            required: ["tier", "status", "title", "value"],
            properties: {
              tier: { type: "string", enum: ["critical", "important", "recommended"] },
              status: { type: "string", enum: ["ok", "fail", "warn"] },
              title: { type: "string" },
              value: S_NULL,
            },
          },
        },
      },
    },
    localDemand: {
      type: "object",
      additionalProperties: false,
      required: [
        "radiusMeters",
        "trafficSharePct",
        "leaderShareNote",
        "residentsCount",
        "officeWorkersCount",
        "averageCheck",
        "unrealizedDemandYear",
        "totalMarketNote",
        "yandexBusinessRank",
        "rubricQueries30d",
        "directClicksCompany",
        "directClicksLeader",
        "categoryClicksCompany",
        "categoryClicksLeader",
      ],
      properties: {
        radiusMeters: N_NULL,
        trafficSharePct: S_NULL,
        leaderShareNote: S_NULL,
        residentsCount: S_NULL,
        officeWorkersCount: S_NULL,
        averageCheck: S_NULL,
        unrealizedDemandYear: S_NULL,
        totalMarketNote: S_NULL,
        yandexBusinessRank: S_NULL,
        rubricQueries30d: S_NULL,
        directClicksCompany: N_NULL,
        directClicksLeader: N_NULL,
        categoryClicksCompany: N_NULL,
        categoryClicksLeader: N_NULL,
      },
    },
    searchVisibility: {
      type: "object",
      additionalProperties: false,
      required: [
        "subtitle",
        "top10Count",
        "pos11to20Count",
        "pos21PlusCount",
        "shownNote",
        "leaderGapCount",
        "leaderGapTitle",
        "leaderGapNote",
        "queries",
      ],
      properties: {
        subtitle: S_NULL,
        top10Count: N_NULL,
        pos11to20Count: N_NULL,
        pos21PlusCount: N_NULL,
        shownNote: S_NULL,
        leaderGapCount: N_NULL,
        leaderGapTitle: S_NULL,
        leaderGapNote: S_NULL,
        queries: {
          type: "array",
          items: {
            type: "object",
            additionalProperties: false,
            required: ["query", "position"],
            properties: {
              query: { type: "string" },
              position: { type: "string" },
            },
          },
        },
      },
    },
    quickStart: {
      type: "array",
      items: {
        type: "object",
        additionalProperties: false,
        required: ["title", "description", "priority", "channel"],
        properties: {
          title: { type: "string" },
          description: S_NULL,
          priority: { type: "string", enum: ["critical", "important", "recommended"] },
          channel: S_NULL,
        },
      },
    },
    aiConclusion: {
      type: "object",
      additionalProperties: false,
      required: ["executiveVerdict", "keyBottlenecks", "actionPlan", "limitations"],
      properties: {
        executiveVerdict: { type: "string" },
        keyBottlenecks: { type: "array", items: { type: "string" } },
        actionPlan: {
          type: "array",
          items: {
            type: "object",
            additionalProperties: false,
            required: ["priority", "title", "rationale", "steps", "expectedImpact"],
            properties: {
              priority: { type: "string", enum: ["P1", "P2", "P3"] },
              title: { type: "string" },
              rationale: { type: "string" },
              steps: { type: "array", items: { type: "string" } },
              expectedImpact: { type: "string" },
            },
          },
        },
        limitations: { type: "array", items: { type: "string" } },
      },
    },
  },
} as const;

const str = (v: unknown): string | null =>
  typeof v === "string" && v.trim() ? v.trim() : null;
const num = (v: unknown): number | null =>
  typeof v === "number" && Number.isFinite(v) ? v : null;
const bool = (v: unknown): boolean | null => (typeof v === "boolean" ? v : null);
const strArr = (v: unknown, max = 12): string[] =>
  Array.isArray(v)
    ? v.map(str).filter((x): x is string => x !== null).slice(0, max)
    : [];
const obj = (v: unknown): Record<string, unknown> =>
  v && typeof v === "object" && !Array.isArray(v) ? (v as Record<string, unknown>) : {};

export function normalizeYandexBusinessReport(raw: unknown): YandexBusinessAuditReport {
  const root = obj(raw);
  const h = obj(root.header);
  const k = obj(root.kpis);
  const r = obj(root.reviews);
  const c = obj(root.completeness);
  const l = obj(root.localDemand);
  const s = obj(root.searchVisibility);
  const a = obj(root.aiConclusion);

  const tiers: CheckTier[] = ["critical", "important", "recommended"];
  const statuses: CheckStatus[] = ["ok", "fail", "warn"];
  const priorities: ActionPriority[] = ["P1", "P2", "P3"];

  const items = Array.isArray(c.items)
    ? c.items
        .map((it) => {
          const row = obj(it);
          const title = str(row.title);
          if (!title) return null;
          const tier = tiers.includes(row.tier as CheckTier) ? (row.tier as CheckTier) : "recommended";
          const status = statuses.includes(row.status as CheckStatus) ? (row.status as CheckStatus) : "warn";
          return { tier, status, title, value: str(row.value) };
        })
        .filter((x): x is NonNullable<typeof x> => x !== null)
        .slice(0, 40)
    : [];

  const queries = Array.isArray(s.queries)
    ? s.queries
        .map((q) => {
          const row = obj(q);
          const query = str(row.query);
          const position = str(row.position);
          return query && position ? { query, position } : null;
        })
        .filter((x): x is NonNullable<typeof x> => x !== null)
        .slice(0, 60)
    : [];

  const quickStart = Array.isArray(root.quickStart)
    ? root.quickStart
        .map((q) => {
          const row = obj(q);
          const title = str(row.title);
          if (!title) return null;
          const priority = tiers.includes(row.priority as CheckTier) ? (row.priority as CheckTier) : "important";
          return { title, description: str(row.description), priority, channel: str(row.channel) };
        })
        .filter((x): x is NonNullable<typeof x> => x !== null)
        .slice(0, 15)
    : [];

  const actionPlan = Array.isArray(a.actionPlan)
    ? a.actionPlan
        .map((item) => {
          const row = obj(item);
          const title = str(row.title);
          const rationale = str(row.rationale);
          if (!title || !rationale) return null;
          const priority = priorities.includes(row.priority as ActionPriority)
            ? (row.priority as ActionPriority)
            : "P2";
          return {
            priority,
            title,
            rationale,
            steps: strArr(row.steps, 8),
            expectedImpact: str(row.expectedImpact) ?? "Ориентир уточняется после внедрения",
          };
        })
        .filter((x): x is NonNullable<typeof x> => x !== null)
        .slice(0, 12)
    : [];

  return {
    header: {
      companyName: str(h.companyName) ?? "Карточка организации",
      address: str(h.address),
      platform: str(h.platform),
      auditDate: str(h.auditDate),
      headlineSummary: str(h.headlineSummary),
      lostRevenueAmount: str(h.lostRevenueAmount),
      lostRevenueNote: str(h.lostRevenueNote),
      scopeNote: str(h.scopeNote),
    },
    kpis: {
      visibilityPct: str(k.visibilityPct),
      visibilitySubtext: str(k.visibilitySubtext),
      completenessPct: str(k.completenessPct),
      completenessSubtext: str(k.completenessSubtext),
      reputationRating: str(k.reputationRating),
      reputationSubtext: str(k.reputationSubtext),
    },
    reviews: {
      analyzedCount: num(r.analyzedCount),
      summaryText: str(r.summaryText),
      rating: num(r.rating),
      positiveCount: num(r.positiveCount),
      neutralCount: num(r.neutralCount),
      negativeCount: num(r.negativeCount),
      avgResponseTime: str(r.avgResponseTime),
      responseTimeNote: str(r.responseTimeNote),
      responseTimeAlert: bool(r.responseTimeAlert),
      unansweredCount: num(r.unansweredCount),
      unansweredNote: str(r.unansweredNote),
      praisedQuote: str(r.praisedQuote),
      attentionNote: str(r.attentionNote),
      swotStrengths: str(r.swotStrengths),
      swotWeaknesses: str(r.swotWeaknesses),
      swotOpportunities: str(r.swotOpportunities),
      swotThreats: str(r.swotThreats),
    },
    completeness: {
      percent: num(c.percent),
      subtitle: str(c.subtitle),
      items,
    },
    localDemand: {
      radiusMeters: num(l.radiusMeters),
      trafficSharePct: str(l.trafficSharePct),
      leaderShareNote: str(l.leaderShareNote),
      residentsCount: str(l.residentsCount),
      officeWorkersCount: str(l.officeWorkersCount),
      averageCheck: str(l.averageCheck),
      unrealizedDemandYear: str(l.unrealizedDemandYear),
      totalMarketNote: str(l.totalMarketNote),
      yandexBusinessRank: str(l.yandexBusinessRank),
      rubricQueries30d: str(l.rubricQueries30d),
      directClicksCompany: num(l.directClicksCompany),
      directClicksLeader: num(l.directClicksLeader),
      categoryClicksCompany: num(l.categoryClicksCompany),
      categoryClicksLeader: num(l.categoryClicksLeader),
    },
    searchVisibility: {
      subtitle: str(s.subtitle),
      top10Count: num(s.top10Count),
      pos11to20Count: num(s.pos11to20Count),
      pos21PlusCount: num(s.pos21PlusCount),
      shownNote: str(s.shownNote),
      leaderGapCount: num(s.leaderGapCount),
      leaderGapTitle: str(s.leaderGapTitle),
      leaderGapNote: str(s.leaderGapNote),
      queries,
    },
    quickStart,
    aiConclusion: {
      executiveVerdict:
        str(a.executiveVerdict) ?? "Анализ сформирован на основе загруженных материалов.",
      keyBottlenecks: strArr(a.keyBottlenecks, 10),
      actionPlan,
      limitations: strArr(a.limitations, 8),
    },
  };
}