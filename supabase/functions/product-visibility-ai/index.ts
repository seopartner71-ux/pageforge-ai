// Экспертная интерпретация «Товарной видимости». Получает только уже рассчитанные
// показатели и карточки проблем из сохранённого исследования (не исходный файл),
// результат пост-валидируется: ссылки на неизвестные проблемы и URL отбрасываются.
import type {} from "../_shared/ai-gateway/models.d.ts";
import { GatewayError, streamResponse } from "npm:@lovable.dev/ai-gateway@0.1.19";
import { createClient } from "npm:@supabase/supabase-js@2";
import { corsHeaders } from "npm:@supabase/supabase-js@2/cors";
import { z } from "npm:zod@3";

const MODEL_ID = "openai/gpt-6.1-sol" as const;
declare const EdgeRuntime: { waitUntil(p: Promise<unknown>): void };

function json(payload: unknown, status = 200) {
  return new Response(JSON.stringify(payload), { status, headers: { ...corsHeaders, "Content-Type": "application/json" } });
}

const SCHEMA = {
  type: "object", additionalProperties: false,
  required: ["executive_summary", "key_findings", "growth_points", "recommendations", "client_summary", "limitations"],
  properties: {
    executive_summary: { type: "string" },
    key_findings: { type: "array", items: { type: "object", additionalProperties: false, required: ["text", "issue_ids"], properties: { text: { type: "string" }, issue_ids: { type: "array", items: { type: "string" } } } } },
    growth_points: { type: "array", items: { type: "object", additionalProperties: false, required: ["text", "issue_ids"], properties: { text: { type: "string" }, issue_ids: { type: "array", items: { type: "string" } } } } },
    recommendations: { type: "array", items: { type: "object", additionalProperties: false, required: ["issue_id", "text"], properties: { issue_id: { type: "string" }, text: { type: "string" } } } },
    client_summary: { type: "string" },
    limitations: { type: "array", items: { type: "string" } },
  },
} as const;

const INSTRUCTIONS = `Ты — Senior SEO-консультант агентства «Системное SEO», специализация — товарная выдача Яндекса (Яндекс Товары).
Тебе передают ТОЛЬКО заранее рассчитанные программой показатели и карточки проблем с id. Пиши на русском.
ЖЁСТКИЕ ПРАВИЛА:
1. Не придумывай чисел. Любая цифра в тексте должна дословно присутствовать во входных данных.
2. Каждый вывод и рекомендацию привязывай к id проблем из входа (issue_ids / issue_id). Не используй несуществующие id.
3. Не используй URL, кроме переданных во входных данных.
4. Различай «подтверждённую проблему», «аномалию» и «гипотезу» — не выдавай гипотезу за факт. Учитывай пометки о малой выборке.
5. Никаких гарантий роста трафика/позиций, маркетинговых штампов и общих советов без привязки к данным. Не повторяй одну рекомендацию дважды.
6. Если выгрузки за разные периоды — не сравнивай их абсолютные значения.
В тексте НЕ пиши технические id проблем — только их смысл; id указывай лишь в полях issue_ids / issue_id.
Структура: executive_summary — 4–6 предложений для SEO-специалиста; key_findings — 3–6 главных выводов с взаимосвязями между показателями; growth_points — 2–5 точек роста; recommendations — по одной конкретной рекомендации на каждую важную проблему (что сделать в первую очередь и почему); client_summary — 3–5 предложений простым языком для владельца магазина; limitations — ограничения данных.`;

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: corsHeaders });
  if (req.method !== "POST") return json({ error: "Method not allowed" }, 405);
  const supabaseUrl = Deno.env.get("SUPABASE_URL")!;
  const userClient = createClient(supabaseUrl, Deno.env.get("SUPABASE_ANON_KEY")!, { global: { headers: { Authorization: req.headers.get("Authorization") ?? "" } } });
  const { data: { user } } = await userClient.auth.getUser();
  if (!user) return json({ error: "Требуется авторизация" }, 401);
  const admin = createClient(supabaseUrl, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!);
  const [{ data: prof }, { data: roles }] = await Promise.all([
    admin.from("profiles").select("is_approved").eq("user_id", user.id).maybeSingle(),
    admin.from("user_roles").select("role").eq("user_id", user.id),
  ]);
  if (!prof?.is_approved && !(roles ?? []).some((r) => r.role === "admin")) return json({ error: "Аккаунт ожидает одобрения администратором" }, 403);

  const parsed = z.object({ study_id: z.string().uuid() }).safeParse(await req.json().catch(() => ({})));
  if (!parsed.success) return json({ error: "Некорректный запрос", details: parsed.error.flatten().fieldErrors }, 400);
  const studyId = parsed.data.study_id;
  // Чтение через клиент пользователя: RLS гарантирует, что исследование принадлежит ему.
  const { data: study } = await userClient.from("product_visibility_studies").select("id, domain, title, period_label, regions, specialist_comment, metrics, issues, sources, ai_status").eq("id", studyId).maybeSingle();
  if (!study) return json({ error: "Исследование не найдено" }, 404);
  if (study.ai_status === "running") return json({ status: "running" }, 202);

  await admin.from("product_visibility_studies").update({ ai_status: "running", ai_error: null }).eq("id", study.id);

  const work = (async () => {
    try {
      const m = study.metrics ?? {};
      const issues = (study.issues ?? []) as any[];
      const allowedIds = new Set(issues.map((i) => i.id));
      const allowedUrls = new Set<string>();
      issues.forEach((i) => (i.examples ?? []).forEach((e: any) => e.url && allowedUrls.add(e.url)));
      const input = {
        domain: study.domain, period: study.period_label, regions: study.regions, specialist_comment: study.specialist_comment?.slice(0, 1500) || "",
        sources: (study.sources ?? []).map((s: any) => ({ kind: s.kind, rows: s.rows, period_hint: s.periodHint })),
        search_totals: m.search?.totals ?? null, search_query_classes: m.search?.classes ?? null, search_position_buckets: m.search?.positionBuckets ?? null,
        top_url_groups: (m.search?.groups ?? []).slice(0, 10),
        price_totals: m.price?.totals ?? null, price_groups: (m.price?.groups ?? []).slice(0, 10),
        market_categories: m.market?.categories ?? null,
        cross: m.cross ? { matched_urls: m.cross.matchedAny, overpriced_with_visibility: m.cross.matchedOverpriced?.length, url_slash_mismatch: m.cross.slashMismatch } : null,
        issues: issues.map((i) => ({ id: i.id, title: i.title, description: i.description, evidence: i.evidence, affected: `${i.affected} ${i.affectedUnit}`, confidence: i.confidence, priority: i.priority, cause: i.cause, examples: (i.examples ?? []).slice(0, 5) })),
      };
      const stream = await streamResponse({
        model: MODEL_ID, instructions: INSTRUCTIONS,
        input: [{ role: "user", content: JSON.stringify(input) }],
        text: { format: { type: "json_schema", name: "product_visibility_expert", schema: SCHEMA, strict: true } },
      });
      let text = "";
      for await (const ev of stream) {
        if (ev.type === "response.output_text.delta" && typeof ev.delta === "string") text += ev.delta;
        else if (ev.type === "response.output_text.done" && typeof ev.text === "string" && !text) text = ev.text;
      }
      const out = JSON.parse(text.trim());
      const idAlt = [...allowedIds].map((x) => String(x).replace(/[^a-z0-9_]/gi, "")).filter(Boolean).join("|");
      const idGroup = idAlt ? new RegExp(`\\s*\\((?:\\s*(?:${idAlt})\\s*[,;]?)+\\)`, "g") : null;
      const stripUrls = (s: string) => (idGroup ? s.replace(idGroup, "") : s).replace(/https?:\/\/[^\s)»"]+/g, (u) => (allowedUrls.has(u) ? u : "[ссылка удалена: нет в данных]"));
      const fix = (arr: any[]) => (arr ?? []).map((x) => ({ text: stripUrls(String(x.text)), issue_ids: (x.issue_ids ?? []).filter((id: string) => allowedIds.has(id)) }));
      const ai = {
        generated_at: new Date().toISOString(), model: MODEL_ID,
        executive_summary: stripUrls(out.executive_summary || ""),
        key_findings: fix(out.key_findings), growth_points: fix(out.growth_points),
        recommendations: (out.recommendations ?? []).filter((r: any) => allowedIds.has(r.issue_id)).map((r: any) => ({ issue_id: r.issue_id, text: stripUrls(String(r.text)) })),
        client_summary: stripUrls(out.client_summary || ""),
        limitations: (out.limitations ?? []).map((l: string) => stripUrls(String(l))),
      };
      await admin.from("product_visibility_studies").update({ ai, ai_status: "done", ai_error: null }).eq("id", study.id);
    } catch (e) {
      const msg = e instanceof GatewayError ? (e.status === 402 ? "Закончились кредиты ИИ" : e.status === 429 ? "Слишком много запросов к ИИ, попробуйте позже" : `Ошибка ИИ (${e.status})`) : "Не удалось получить экспертный разбор";
      console.error("product-visibility-ai", e);
      await admin.from("product_visibility_studies").update({ ai_status: "error", ai_error: msg }).eq("id", study.id);
    }
  })();
  EdgeRuntime.waitUntil(work);
  return json({ status: "running" }, 202);
});
