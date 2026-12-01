import type {} from "../_shared/ai-gateway/models.d.ts";
import { GatewayError, streamResponse } from "npm:@lovable.dev/ai-gateway@0.1.19";
import { createClient } from "npm:@supabase/supabase-js@2";
import { corsHeaders } from "npm:@supabase/supabase-js@2/cors";

const MODEL_ID = "openai/gpt-6.1-sol" as const;

const INSIGHT_JSON_SCHEMA = {
  type: "object",
  additionalProperties: false,
  required: [
    "executive_summary",
    "bot_access_assessment",
    "verification_hygiene",
    "referral_performance",
    "critical_issues",
    "plugin_visibility_caveats",
  ],
  properties: {
    executive_summary: { type: "string" },
    bot_access_assessment: { type: "string" },
    verification_hygiene: { type: "string" },
    referral_performance: { type: "string" },
    critical_issues: {
      type: "array",
      items: {
        type: "object",
        additionalProperties: false,
        required: ["priority", "title", "evidence", "action"],
        properties: {
          priority: { type: "string", enum: ["P1", "P2", "P3"] },
          title: { type: "string" },
          evidence: { type: "string" },
          action: { type: "string" },
        },
      },
    },
    plugin_visibility_caveats: {
      type: "array",
      items: { type: "string" },
    },
  },
} as const;

const INSTRUCTIONS = `Ты — ведущий технический SEO/GEO-аналитик. Тебе передаётся строго детерминированная сводка реальных событий AI Traffic Monitor (WordPress-пилот) за выбранный период.

КРИТИЧЕСКИЕ ПРАВИЛА:
1. Опирайся ТОЛЬКО на числа, ботов, источники, статусы верификации и URL из переданного JSON. Никогда не выдумывай отсутствующие события, запросы или страницы.
2. Отсутствие посещений какого-либо AI-бота НЕ означает его блокировку — прямо отмечай, что это может быть связано с отсутствием спроса, кэшем CDN/Nginx или robots.txt.
3. Строго разделяй AI-ботов (включая user_triggered_fetch вроде ChatGPT-User и Perplexity-User) и реальные человеческие переходы (ai_referral).
4. Отдельно оценивай качество верификации: verified (подтверждены официальными CIDR), probable (только User-Agent или Referer), unverified (CIDR не синхронизированы или только UTM), suspicious (возможный спуфинг User-Agent).
5. В plugin_visibility_caveats всегда напоминай о реальных границах WordPress-плагина: PHP не видит статические файлы, ранние блокировки Nginx/WAF/Cloudflare и ответы, отданные из full-page CDN/кэша без запуска PHP.
6. Пиши на русском языке, лаконично, предметно, без воды и без гарантий роста позиций или трафика.`;

function json(payload: unknown, status = 200) {
  return new Response(JSON.stringify(payload), {
    status,
    headers: { ...corsHeaders, "Content-Type": "application/json" },
  });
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

    const body = (await req.json().catch(() => ({}))) as { site_id?: string; days?: number };
    const siteId = typeof body.site_id === "string" ? body.site_id : "";
    const days = [7, 14, 30, 90].includes(Number(body.days)) ? Number(body.days) : 30;

    const { data: site } = await admin
      .from("ai_traffic_sites")
      .select("id, name, domain, cms_type, plugin_version, last_event_at")
      .eq("id", siteId)
      .eq("user_id", user.id)
      .maybeSingle();

    if (!site) return json({ error: "Сайт не найден" }, 404);

    const sinceDate = new Date(Date.now() - days * 86_400_000).toISOString().slice(0, 10);
    const [{ data: dailyRows }, { data: pageRows }] = await Promise.all([
      admin
        .from("ai_traffic_daily_stats")
        .select("*")
        .eq("site_id", site.id)
        .gte("stat_date", sinceDate),
      admin
        .from("ai_traffic_page_stats")
        .select("*")
        .eq("site_id", site.id)
        .gte("stat_date", sinceDate),
    ]);

    const daily = dailyRows ?? [];
    const pages = pageRows ?? [];

    let totalBotHits = 0;
    let totalReferralHits = 0;
    const verificationTotals: Record<string, number> = {
      verified: 0,
      probable: 0,
      unverified: 0,
      suspicious: 0,
    };
    const httpTotals = { s2xx: 0, s3xx: 0, s403: 0, s404: 0, s5xx: 0 };
    const botAgg = new Map<
      string,
      {
        name: string;
        vendor: string | null;
        category: string | null;
        hits: number;
        verified: number;
        suspicious: number;
        err403: number;
        err404: number;
        err5xx: number;
      }
    >();
    const refAgg = new Map<string, { name: string; hits: number; probable: number; unverified: number }>();

    for (const r of daily) {
      verificationTotals[r.verification_status] =
        (verificationTotals[r.verification_status] ?? 0) + r.hits_total;
      httpTotals.s2xx += r.status_2xx;
      httpTotals.s3xx += r.status_3xx;
      httpTotals.s403 += r.status_403;
      httpTotals.s404 += r.status_404;
      httpTotals.s5xx += r.status_5xx;

      if (r.event_type === "ai_bot") {
        totalBotHits += r.hits_total;
        const cur = botAgg.get(r.actor_key) ?? {
          name: r.actor_name,
          vendor: r.actor_vendor,
          category: r.bot_category,
          hits: 0,
          verified: 0,
          suspicious: 0,
          err403: 0,
          err404: 0,
          err5xx: 0,
        };
        cur.hits += r.hits_total;
        if (r.verification_status === "verified") cur.verified += r.hits_total;
        if (r.verification_status === "suspicious") cur.suspicious += r.hits_total;
        cur.err403 += r.status_403;
        cur.err404 += r.status_404;
        cur.err5xx += r.status_5xx;
        botAgg.set(r.actor_key, cur);
      } else {
        totalReferralHits += r.hits_total;
        const cur = refAgg.get(r.actor_key) ?? {
          name: r.actor_name,
          hits: 0,
          probable: 0,
          unverified: 0,
        };
        cur.hits += r.hits_total;
        if (r.verification_status === "probable") cur.probable += r.hits_total;
        if (r.verification_status === "unverified") cur.unverified += r.hits_total;
        refAgg.set(r.actor_key, cur);
      }
    }

    if (totalBotHits === 0 && totalReferralHits === 0) {
      return json(
        {
          error:
            "За выбранный период нет реальных событий. Подключите WordPress-плагин и дождитесь первых обращений AI-ботов или переходов.",
        },
        422,
      );
    }

    const pageSummaryMap = new Map<
      string,
      { url_path: string; bot_hits: number; referral_hits: number; err403: number; err404: number; err5xx: number }
    >();
    for (const p of pages) {
      const cur = pageSummaryMap.get(p.url_path) ?? {
        url_path: p.url_path,
        bot_hits: 0,
        referral_hits: 0,
        err403: 0,
        err404: 0,
        err5xx: 0,
      };
      cur.bot_hits += p.bot_hits;
      cur.referral_hits += p.referral_hits;
      cur.err403 += p.status_403;
      cur.err404 += p.status_404;
      cur.err5xx += p.status_5xx;
      pageSummaryMap.set(p.url_path, cur);
    }

    const allPages = Array.from(pageSummaryMap.values());
    const topPages = [...allPages]
      .sort((a, b) => b.bot_hits + b.referral_hits - (a.bot_hits + a.referral_hits))
      .slice(0, 15);
    const errorPages = allPages
      .filter((p) => p.err403 + p.err404 + p.err5xx > 0)
      .sort((a, b) => b.err403 + b.err404 + b.err5xx - (a.err403 + a.err404 + a.err5xx))
      .slice(0, 15);

    const metricsSnapshot = {
      site: { domain: site.domain, cms_type: site.cms_type, plugin_version: site.plugin_version },
      period_days: days,
      total_bot_hits: totalBotHits,
      total_referral_hits: totalReferralHits,
      verification_totals: verificationTotals,
      http_totals: httpTotals,
      bots: Array.from(botAgg.values()).sort((a, b) => b.hits - a.hits),
      referrals: Array.from(refAgg.values()).sort((a, b) => b.hits - a.hits),
      top_pages: topPages,
      error_pages: errorPages,
    };

    const stream = await streamResponse(
      {
        model: MODEL_ID,
        instructions: INSTRUCTIONS,
        input: [
          {
            role: "user",
            content: `Проанализируй реальную статистику AI Traffic Monitor за ${days} дней и верни структурированный экспертный вывод в JSON:\n${JSON.stringify(metricsSnapshot)}`,
          },
        ],
        text: {
          format: {
            type: "json_schema",
            name: "ai_traffic_insight",
            schema: INSIGHT_JSON_SCHEMA as unknown as Record<string, unknown>,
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

    const parsed = JSON.parse(outputText.trim());

    const { data: saved } = await admin
      .from("ai_traffic_insights")
      .insert({
        site_id: site.id,
        user_id: user.id,
        period_days: days,
        metrics_snapshot: metricsSnapshot,
        insight_json: parsed,
        model_id: MODEL_ID,
      })
      .select("*")
      .single();

    return json({ ok: true, insight: parsed, record: saved });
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
    console.error("ai-traffic-insights error:", err);
    return json({ error: err instanceof Error ? err.message : "Ошибка формирования ИИ-вывода" }, 500);
  }
});