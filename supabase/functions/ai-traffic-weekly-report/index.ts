import type {} from "../_shared/ai-gateway/models.d.ts";
import { GatewayError, streamResponse } from "npm:@lovable.dev/ai-gateway@0.1.19";
import { createClient } from "npm:@supabase/supabase-js@2";
import { corsHeaders } from "npm:@supabase/supabase-js@2/cors";

import {
  aggregateWeekBots,
  aggregateWeekPages,
  aggregateWeekReferrals,
  aggregateWeekTotals,
  filterDailyInWeek,
  filterPagesInWeek,
  isoWeekStart,
  previousWeekStart,
  resolveWeekRange,
  sanitizeWeeklyNarrativeBrand,
  summarizeDelivery,
  validateWeeklyNarrative,
  wowDelta,
  type WeeklyDailyRow,
  type WeeklyNarrative,
  type WeeklyPageRow,
} from "../_shared/ai-traffic-weekly.ts";

const MODEL_ID = "openai/gpt-6.1-sol" as const;

const NARRATIVE_JSON_SCHEMA = {
  type: "object",
  additionalProperties: false,
  required: [
    "executive_summary",
    "week_over_week",
    "bot_access_assessment",
    "referral_performance",
    "data_quality_assessment",
    "recommendations",
    "caveats",
  ],
  properties: {
    executive_summary: { type: "string" },
    week_over_week: { type: "string" },
    bot_access_assessment: { type: "string" },
    referral_performance: { type: "string" },
    data_quality_assessment: { type: "string" },
    recommendations: {
      type: "array",
      items: {
        type: "object",
        additionalProperties: false,
        required: ["priority", "title", "evidence", "action", "url_path"],
        properties: {
          priority: { type: "string", enum: ["P1", "P2", "P3"] },
          title: { type: "string" },
          evidence: { type: "string" },
          action: { type: "string" },
          url_path: { type: ["string", "null"] },
        },
      },
    },
    caveats: { type: "array", items: { type: "string" } },
  },
} as const;

const INSTRUCTIONS = `Ты — ведущий технический SEO/GEO-аналитик, который готовит НЕДЕЛЬНЫЙ отчёт для клиента-владельца сайта.

КРИТИЧЕСКИЕ ПРАВИЛА:
1. Опирайся ТОЛЬКО на числа, ботов, источники, статусы верификации и URL из переданного JSON. Никогда не выдумывай события, запросы, страницы или цифры.
2. url_path в рекомендации обязан совпадать с одним из url_path из раздела top_pages или error_pages. Если страница не подтверждена данными — верни url_path: null.
3. В тексте не упоминай URL, которых нет в переданном JSON.
4. Отсутствие посещений бота НЕ означает его блокировку: прямо указывай, что причин может быть несколько (нет спроса, кэш CDN/Nginx, robots.txt).
5. Строго разделяй AI-ботов (включая user_triggered_fetch вроде ChatGPT-User и Perplexity-User) и реальные человеческие переходы (ai_referral). Ни то, ни другое не выдавай за «посетителей» или «рост трафика».
6. Оцени качество данных: покрытие недели днями с данными, дубликаты и отказы в разделе delivery, долю verified и suspicious. Если неделя неполная (days_elapsed < 7), прямо скажи, что сравнение с предыдущей неделей ограничено.
7. recommendations — конкретные действия на следующую неделю: не более 6, приоритеты P1/P2/P3, evidence только из фактов JSON.
8. Пиши на русском языке, деловым тоном, без воды и без обещаний роста позиций.
9. Отчёт для клиента подписывается «Системное SEO». Не упоминай названия инструментов, сервисов и плагинов (в том числе AI Traffic Monitor): клиенту виден только бренд «Системное SEO».`;

function json(payload: unknown, status = 200) {
  return new Response(JSON.stringify(payload), {
    status,
    headers: { ...corsHeaders, "Content-Type": "application/json" },
  });
}

function parseWeekStart(body: { week?: unknown; week_start?: unknown }, today: string) {
  if (typeof body.week_start === "string" && /^\d{4}-\d{2}-\d{2}$/.test(body.week_start)) {
    const ws = body.week_start;
    if (isoWeekStart(ws) !== ws) {
      return { error: "Дата начала недели должна быть понедельником" } as const;
    }
    return { weekStart: ws } as const;
  }
  const currentMonday = isoWeekStart(today);
  if (body.week === "current") return { weekStart: currentMonday } as const;
  if (body.week === "previous") return { weekStart: previousWeekStart(currentMonday) } as const;
  // Default: the last complete week, but never before the first day of data.
  return { weekStart: previousWeekStart(currentMonday) } as const;
}

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") {
    return new Response("ok", { headers: corsHeaders });
  }
  if (req.method !== "POST") {
    return json({ error: "Метод не поддерживается" }, 405);
  }

  try {
    const authorization = req.headers.get("Authorization");
    if (!authorization) return json({ error: "Войдите в аккаунт" }, 401);

    const supabaseUrl = Deno.env.get("SUPABASE_URL") ?? "";
    const anonKey = Deno.env.get("SUPABASE_ANON_KEY") ?? "";
    const serviceKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY") ?? "";

    const userClient = createClient(supabaseUrl, anonKey, {
      global: { headers: { Authorization: authorization } },
    });
    const {
      data: { user },
    } = await userClient.auth.getUser();
    if (!user) return json({ error: "Войдите в аккаунт" }, 401);

    const admin = createClient(supabaseUrl, serviceKey);
    const [{ data: profile }, { data: roles }] = await Promise.all([
      admin.from("profiles").select("is_approved").eq("user_id", user.id).maybeSingle(),
      admin.from("user_roles").select("role").eq("user_id", user.id).eq("role", "admin"),
    ]);
    if (!profile?.is_approved && !roles?.length) {
      return json({ error: "Дождитесь одобрения аккаунта администратором" }, 403);
    }

    const body = (await req.json().catch(() => ({}))) as { site_id?: string; week?: unknown; week_start?: unknown };
    const siteId = typeof body.site_id === "string" ? body.site_id : "";
    if (!siteId) return json({ error: "Не указан сайт" }, 400);

    const today = new Date().toISOString().slice(0, 10);
    const resolved = parseWeekStart(body, today);
    if ("error" in resolved) return json({ error: resolved.error }, 400);

    let range;
    let prevRange;
    try {
      range = resolveWeekRange(resolved.weekStart, today);
      prevRange = resolveWeekRange(previousWeekStart(resolved.weekStart), today);
    } catch {
      return json({ error: "Недельный отчёт можно сформировать только за уже начавшуюся неделю" }, 400);
    }

    const { data: site } = await admin
      .from("ai_traffic_sites")
      .select("id, name, domain, cms_type, plugin_version, last_event_at")
      .eq("id", siteId)
      .eq("user_id", user.id)
      .maybeSingle();
    if (!site) return json({ error: "Сайт не найден" }, 404);

    const [{ data: dailyRows }, { data: pageRows }, { data: batchRows }] = await Promise.all([
      admin
        .from("ai_traffic_daily_stats")
        .select("*")
        .eq("site_id", site.id)
        .gte("stat_date", prevRange.weekStart),
      admin
        .from("ai_traffic_page_stats")
        .select("*")
        .eq("site_id", site.id)
        .gte("stat_date", prevRange.weekStart),
      admin
        .from("ai_traffic_ingest_batches")
        .select("received_count, accepted_count, duplicate_count, rejected_count, created_at")
        .eq("site_id", site.id)
        .gte("created_at", `${range.weekStart}T00:00:00Z`)
        .lte("created_at", `${range.weekEnd}T23:59:59Z`),
    ]);

    const allDaily = (dailyRows ?? []) as WeeklyDailyRow[];
    const allPages = (pageRows ?? []) as WeeklyPageRow[];
    const weekDaily = filterDailyInWeek(allDaily, range);
    const weekPages = filterPagesInWeek(allPages, range);
    const prevDaily = filterDailyInWeek(allDaily, prevRange);
    const prevPages = filterPagesInWeek(allPages, prevRange);

    const totals = aggregateWeekTotals(weekDaily);
    const prevTotals = aggregateWeekTotals(prevDaily);

    if (totals.botHits === 0 && totals.referralHits === 0) {
      return json(
        {
          error: `За неделю ${range.weekStart} — ${range.weekEnd} реальных событий нет. Дождитесь обращений AI-ботов или переходов с WordPress-сайта.`,
        },
        422,
      );
    }

    const bots = aggregateWeekBots(weekDaily);
    const referrals = aggregateWeekReferrals(weekDaily);
    const pages = aggregateWeekPages(weekPages);
    const prevBots = aggregateWeekBots(prevDaily);
    const prevReferrals = aggregateWeekReferrals(prevDaily);
    const delivery = summarizeDelivery(batchRows ?? []);

    const topPages = pages.slice(0, 15);
    const errorPages = pages
      .filter((p) => p.err403 + p.err404 + p.err5xx > 0)
      .sort((a, b) => b.err403 + b.err404 + b.err5xx - (a.err403 + a.err404 + a.err5xx))
      .slice(0, 15);

    const metricsSnapshot = {
      site: { domain: site.domain, cms_type: site.cms_type, plugin_version: site.plugin_version },
      week: {
        week_start: range.weekStart,
        week_end: range.weekEnd,
        days_elapsed: range.daysElapsed,
        days_with_data: totals.activeDays,
        previous_week_start: prevRange.weekStart,
        previous_week_end: prevRange.weekEnd,
      },
      totals,
      previous_week_totals: prevTotals,
      week_over_week: {
        bot_hits: wowDelta(totals.botHits, prevTotals.botHits),
        referral_hits: wowDelta(totals.referralHits, prevTotals.referralHits),
        verified_hits: wowDelta(totals.verified, prevTotals.verified),
        suspicious_hits: wowDelta(totals.suspicious, prevTotals.suspicious),
      },
      bots,
      previous_week_bots: prevBots,
      referrals,
      previous_week_referrals: prevReferrals,
      top_pages: topPages,
      error_pages: errorPages,
      delivery,
    };

    const stream = await streamResponse(
      {
        model: MODEL_ID,
        instructions: INSTRUCTIONS,
        input: [
          {
            role: "user",
            content: `Сформируй недельный клиентский отчёт за ${range.weekStart} — ${range.weekEnd} (${range.daysElapsed} дн. с данными: ${totals.activeDays}) на основе реальных измерений:\n${JSON.stringify(metricsSnapshot)}`,
          },
        ],
        text: {
          format: {
            type: "json_schema",
            name: "ai_traffic_weekly_report",
            schema: NARRATIVE_JSON_SCHEMA as unknown as Record<string, unknown>,
            strict: true,
          },
        },
      },
      { signal: req.signal },
    );

    let outputText = "";
    for await (const event of stream) {
      if (event.type === "response.output_text.delta" && typeof event.delta === "string") {
        outputText += event.delta;
      } else if (event.type === "response.output_text.done" && typeof event.text === "string" && !outputText) {
        outputText = event.text;
      }
    }

    const parsed = JSON.parse(outputText.trim()) as WeeklyNarrative;
    const knownPaths = new Set<string>([...pages.map((p) => p.urlPath)]);
    const narrative = sanitizeWeeklyNarrativeBrand(validateWeeklyNarrative(parsed, knownPaths));

    const { data: saved, error: saveError } = await admin
      .from("ai_traffic_weekly_reports")
      .upsert(
        {
          site_id: site.id,
          user_id: user.id,
          week_start: range.weekStart,
          week_end: range.weekEnd,
          metrics_snapshot: metricsSnapshot,
          report_json: narrative,
          model_id: MODEL_ID,
          updated_at: new Date().toISOString(),
        },
        { onConflict: "site_id,week_start" },
      )
      .select("*")
      .single();

    if (saveError) {
      console.error("weekly report save failed:", saveError);
      return json({ error: "Не удалось сохранить недельный отчёт" }, 500);
    }

    return json({ ok: true, report: saved });
  } catch (err) {
    if (err instanceof GatewayError) {
      console.error("AI Gateway error:", err.code, err.httpStatus, err.message, err.ids);
      const status = err.httpStatus && err.httpStatus >= 400 && err.httpStatus < 600 ? err.httpStatus : 502;
      return json(
        {
          error:
            err.code === "payment_required"
              ? "Недостаточно кредитов Lovable AI. Пополните баланс в настройках проекта."
              : err.code === "rate_limit"
                ? "Превышен лимит запросов к ИИ. Попробуйте чуть позже."
                : `Ошибка ИИ-разбора (${err.code}): ${err.message}`,
        },
        status,
      );
    }
    console.error("ai-traffic-weekly-report error:", err);
    return json({ error: err instanceof Error ? err.message : "Ошибка формирования недельного отчёта" }, 500);
  }
});
