import type {} from "../_shared/ai-gateway/models.d.ts";
import { GatewayError, streamResponse } from "npm:@lovable.dev/ai-gateway@0.1.19";
import { createClient } from "npm:@supabase/supabase-js@2";
import { corsHeaders } from "npm:@supabase/supabase-js@2/cors";

const MODEL_ID = "openai/gpt-6.1-sol" as const;

function json(payload: unknown, status = 200) {
  return new Response(JSON.stringify(payload), {
    status,
    headers: { ...corsHeaders, "Content-Type": "application/json" },
  });
}

const FAQ_SCHEMA = {
  type: "object",
  additionalProperties: false,
  required: ["faqs"],
  properties: {
    faqs: {
      type: "array",
      items: {
        type: "object",
        additionalProperties: false,
        required: ["topic_key", "question", "answer", "source_urls"],
        properties: {
          topic_key: {
            type: "string",
            enum: ["about", "offerings", "regions", "manufacturer", "differentiation", "contacts", "where_to_buy", "quality", "special_notes"],
          },
          question: { type: "string" },
          answer: { type: "string" },
          source_urls: { type: "array", items: { type: "string" } },
        },
      },
    },
  },
} as const;

const INSTRUCTIONS = `Ты — редактор справочной базы знаний AI Knowledge Profile для AI-ассистентов.
Сформируй до 9 вопросов и ответов (LLM FAQ) СТРОГО на основе переданных данных профиля.

КРИТИЧЕСКИЕ ПРАВИЛА:
1. НИКОГДА не выдумывай факты, цены, адреса, контакты, сертификаты, производителей или преимущества.
2. Если по какой-то из тем в профиле НЕТ данных (например, нет данных о производителе или сертификатах) — ПРОПУСТИ эту тему, не пиши догадки.
3. Строго различай юридическое лицо, производителя, владельца бренда и дистрибьютора.
4. source_urls в каждом ответе могут содержать ТОЛЬКО URL из списка allowed_urls. Если подходящего URL нет — верни пустой массив [].
5. Отвечай чётко, фактологически, на русском языке, в стиле энциклопедической справки для языковых моделей.`;

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: corsHeaders });
  if (req.method !== "POST") return json({ error: "Method not allowed" }, 405);

  try {
    const authHeader = req.headers.get("Authorization") ?? "";
    const supabaseUrl = Deno.env.get("SUPABASE_URL")!;
    const anonKey = Deno.env.get("SUPABASE_ANON_KEY")!;
    const serviceKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!;

    const userClient = createClient(supabaseUrl, anonKey, {
      global: { headers: { Authorization: authHeader } },
    });
    const { data: { user }, error: authErr } = await userClient.auth.getUser();
    if (authErr || !user) return json({ error: "Требуется авторизация" }, 401);

    const admin = createClient(supabaseUrl, serviceKey);
    const [{ data: prof }, { data: roles }] = await Promise.all([
      admin.from("profiles").select("is_approved").eq("id", user.id).maybeSingle(),
      admin.from("user_roles").select("role").eq("user_id", user.id),
    ]);
    const isAdmin = (roles ?? []).some((r) => r.role === "admin");
    if (!prof?.is_approved && !isAdmin) return json({ error: "Аккаунт не одобрен" }, 403);

    const body = await req.json().catch(() => ({}));
    const profileId = typeof body.profile_id === "string" ? body.profile_id : "";
    if (!profileId) return json({ error: "Не указан profile_id" }, 400);

    const [pRes, eRes, prodRes, svcRes, srcRes, factRes] = await Promise.all([
      admin.from("knowledge_profiles").select("*").eq("id", profileId).eq("user_id", user.id).maybeSingle(),
      admin.from("knowledge_entities").select("*").eq("profile_id", profileId),
      admin.from("knowledge_products").select("*").eq("profile_id", profileId),
      admin.from("knowledge_services").select("*").eq("profile_id", profileId),
      admin.from("knowledge_sources").select("*").eq("profile_id", profileId),
      admin.from("knowledge_facts").select("*").eq("profile_id", profileId),
    ]);
    if (pRes.error || !pRes.data) return json({ error: "Профиль не найден" }, 404);

    const allowedUrlSet = new Set<string>();
    const addUrl = (u?: unknown) => {
      if (typeof u === "string" && /^https?:\/\//i.test(u.trim())) {
        allowedUrlSet.add(u.trim().replace(/\/+$/, ""));
      }
    };
    addUrl(pRes.data.site_url);
    addUrl((pRes.data.identity as Record<string, unknown>)?.official_site);
    for (const s of srcRes.data ?? []) addUrl(s.url);
    for (const p of prodRes.data ?? []) addUrl(p.page_url);
    for (const s of svcRes.data ?? []) addUrl(s.page_url);
    for (const f of factRes.data ?? []) addUrl(f.source_url);

    const contextPayload = {
      profile: {
        name: pRes.data.name,
        domain: pRes.data.domain,
        identity: pRes.data.identity,
        company_brand: pRes.data.company_brand,
        business: pRes.data.business,
        geography: pRes.data.geography,
        expertise: pRes.data.expertise,
        disambiguation: pRes.data.disambiguation,
      },
      entities: eRes.data ?? [],
      products: prodRes.data ?? [],
      services: svcRes.data ?? [],
      facts: (factRes.data ?? []).filter((f) => f.verification_status !== "outdated" && f.verification_status !== "unverified"),
      allowed_urls: Array.from(allowedUrlSet),
    };

    const stream = await streamResponse(
      {
        model: MODEL_ID,
        instructions: INSTRUCTIONS,
        input: [{ role: "user", content: `Данные профиля:\n${JSON.stringify(contextPayload)}` }],
        text: {
          format: {
            type: "json_schema",
            name: "ai_knowledge_faq",
            schema: FAQ_SCHEMA as unknown as Record<string, unknown>,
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

    const parsed = JSON.parse(outputText.trim()) as {
      faqs: Array<{ topic_key: string; question: string; answer: string; source_urls: string[] }>;
    };

    const cleaned = (parsed.faqs ?? [])
      .filter((f) => f.question.trim() && f.answer.trim())
      .map((f, idx) => ({
        profile_id: profileId,
        user_id: user.id,
        topic_key: f.topic_key,
        question: f.question.trim(),
        answer: f.answer.trim(),
        source_urls: (f.source_urls ?? [])
          .map((u) => u.trim().replace(/\/+$/, ""))
          .filter((u) => allowedUrlSet.has(u)),
        is_ai_generated: true,
        sort_order: idx + 1,
      }));

    if (!cleaned.length) {
      return json({ error: "В профиле недостаточно заполненных данных для генерации FAQ без домыслов." }, 422);
    }

    // Replace only previous AI-generated FAQs, keep user's manual entries untouched
    await admin.from("knowledge_faqs").delete().eq("profile_id", profileId).eq("user_id", user.id).eq("is_ai_generated", true);
    const { data: inserted, error: insErr } = await admin.from("knowledge_faqs").insert(cleaned).select("*");
    if (insErr) return json({ error: "Не удалось сохранить сгенерированный FAQ" }, 500);

    return json({ ok: true, faqs: inserted ?? [] });
  } catch (err) {
    if (err instanceof GatewayError) {
      const status = err.httpStatus && err.httpStatus >= 400 && err.httpStatus < 600 ? err.httpStatus : 502;
      return json({ error: `Ошибка генерации FAQ (${err.code}): ${err.message}` }, status);
    }
    console.error("ai-knowledge-faq error:", err);
    return json({ error: err instanceof Error ? err.message : "Ошибка генерации FAQ" }, 500);
  }
});