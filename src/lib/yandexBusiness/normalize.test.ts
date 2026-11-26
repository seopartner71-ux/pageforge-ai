import { describe, expect, it } from "vitest";
import { Packer } from "docx";
import { normalizeYandexBusinessReport } from "../../../supabase/functions/yandex-business-audit/schema";
import { buildYandexBusinessDocx } from "./exportDocx";

describe("Yandex Business card audit normalization & DOCX export", () => {
  it("keeps absent metrics null instead of fabricating zeros", () => {
    const normalized = normalizeYandexBusinessReport({
      header: { companyName: "СпецТехПром, офис" },
      reviews: { analyzedCount: 60, rating: 5.0 },
      completeness: {
        percent: 75,
        items: [{ tier: "unknown", status: "bad", title: "Нет рекламы", value: "" }],
      },
      aiConclusion: {
        executiveVerdict: "Видимость 20% ограничивает трафик при сильном рейтинге 5.0.",
        keyBottlenecks: ["Среднее время ответа 101 час"],
        actionPlan: [
          {
            priority: "P1",
            title: "Сократить время ответа на отзывы",
            rationale: "101 час превышает порог активности",
            steps: ["Настроить уведомления"],
            expectedImpact: "Ответ в пределах 24 часов",
          },
        ],
        limitations: ["Показаны 10 из 25 запросов"],
      },
    });

    expect(normalized.header.companyName).toBe("СпецТехПром, офис");
    expect(normalized.header.lostRevenueAmount).toBeNull();
    expect(normalized.reviews.negativeCount).toBeNull();
    expect(normalized.localDemand.directClicksCompany).toBeNull();
    expect(normalized.completeness.items[0]).toEqual({
      tier: "recommended",
      status: "warn",
      title: "Нет рекламы",
      value: null,
    });
    expect(normalized.aiConclusion.actionPlan).toHaveLength(1);
  });

  it("builds a valid DOCX package from full and partial reports", async () => {
    const full = normalizeYandexBusinessReport({
      header: {
        companyName: "СпецТехПром, офис",
        address: "ул. Новикова-Прибоя, 6А, Нижний Новгород",
        platform: "Яндекс Карты",
        auditDate: "26 ноября 2026 г.",
        headlineSummary: "Вас находят по 20% запросов (4 из 25).",
        lostRevenueAmount: "1 624 071 ₽ в год",
        lostRevenueNote: "Спрос уходит конкурентам",
        scopeNote: "Разобрали 25 запросов и 60 отзывов",
      },
      kpis: {
        visibilityPct: "20%",
        visibilitySubtext: "4 из 25 запросов в ТОП-10",
        completenessPct: "75%",
        completenessSubtext: "Чем полнее карточка — тем выше показы",
        reputationRating: "5.0 ★",
        reputationSubtext: "0 негативных отзывов",
      },
      reviews: {
        analyzedCount: 60,
        rating: 5.0,
        positiveCount: 60,
        neutralCount: 0,
        negativeCount: 0,
        avgResponseTime: "101 час",
        responseTimeNote: "больше трёх суток",
        responseTimeAlert: true,
        unansweredCount: 0,
        unansweredNote: "все отзывы отвечены",
        praisedQuote: "Грамотный персонал",
        attentionNote: "Отрицательных отзывов пока нет",
        swotStrengths: "Качество техники",
        swotWeaknesses: "Задержки с доп. оборудованием",
        swotOpportunities: "Расширение ассортимента",
        swotThreats: "Конкуренция поставщиков",
      },
      completeness: {
        percent: 75,
        items: [
          { tier: "critical", status: "fail", title: "Реклама Яндекса не подключена", value: null },
          { tier: "important", status: "ok", title: "Категории бизнеса указаны", value: "3 из 3" },
          { tier: "recommended", status: "warn", title: "Соцсети и контакты указаны не все", value: "2 из 9" },
        ],
      },
      localDemand: {
        radiusMeters: 1000,
        trafficSharePct: "1%",
        leaderShareNote: "У лидера радиуса — 34%",
        residentsCount: "14 821 чел.",
        officeWorkersCount: "7 253 чел.",
        averageCheck: "7 880,27 ₽",
        unrealizedDemandYear: "1 624 071 ₽",
        totalMarketNote: "Весь рынок — 65 282 826 ₽",
        yandexBusinessRank: "22 из 91",
        rubricQueries30d: "0",
        directClicksCompany: 124,
        directClicksLeader: 4660,
        categoryClicksCompany: 46,
        categoryClicksLeader: 1887,
      },
      searchVisibility: {
        subtitle: "По 25 целевым запросам",
        top10Count: 4,
        pos11to20Count: 1,
        pos21PlusCount: 20,
        shownNote: "Показаны 10 из 25 запросов",
        leaderGapCount: 16,
        leaderGapTitle: "Разрыв с лидером — 16 запросов в ТОП-10",
        leaderGapNote: "У лидера 20, у вас 4",
        queries: [{ query: "автовышка нижний новгород", position: "13" }],
      },
      quickStart: [
        { title: "Реклама Яндекса не подключена", priority: "critical", channel: "Яндекс Бизнес" },
      ],
      aiConclusion: {
        executiveVerdict: "Сильная репутация не конвертируется в переходы из-за низкой видимости.",
        keyBottlenecks: ["22 место из 91 в рубрике"],
        actionPlan: [
          {
            priority: "P1",
            title: "Заполнить соцсети и контакты",
            rationale: "Заполнено 2 из 9 каналов",
            steps: ["Добавить Telegram и сайт"],
            expectedImpact: "Повышение полноты карточки",
          },
        ],
        limitations: ["В выгрузке показана часть запросов"],
      },
    });

    const buf = await Packer.toBuffer(buildYandexBusinessDocx(full));
    expect(buf.byteLength).toBeGreaterThan(2000);
    expect(buf[0]).toBe(0x50); // 'P'
    expect(buf[1]).toBe(0x4b); // 'K'

    const minimal = normalizeYandexBusinessReport({ header: { companyName: "Тест" } });
    const minBuf = await Packer.toBuffer(buildYandexBusinessDocx(minimal));
    expect(minBuf.byteLength).toBeGreaterThan(1500);
  });
});