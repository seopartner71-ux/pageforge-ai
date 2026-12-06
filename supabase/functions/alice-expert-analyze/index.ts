import type {} from "../_shared/ai-gateway/models.d.ts";
import { GatewayError, streamResponse } from "npm:@lovable.dev/ai-gateway@0.1.19";
import { createClient } from "npm:@supabase/supabase-js@2";
import { corsHeaders } from "npm:@supabase/supabase-js@2/cors";

const MODEL_ID = "openai/gpt-6.1-sol" as const;
const MAX_QUERIES = 500;
const CHUNK_SIZE = 110;

function json(payload: unknown, status = 200) {
  return new Response(JSON.stringify(payload), {
    status,
    headers: { ...corsHeaders, "Content-Type": "application/json" },
  });
}

interface InputQuery {
  index: number;
  query: string;
  frequency: number;
  brandStatus: string;
  domainCitations: number;
}

const CLASSIFY_SCHEMA = {
  type: "object",
  additionalProperties: false,
  required: ["niche_summary", "queries"],
  properties: {
    niche_summary: { type: "string" },
    queries: {
      type: "array",
      items: {
        type: "object",
        additionalProperties: false,
        required: ["index", "cluster", "topic", "query_format", "relevance", "comment"],
        properties: {
          index: { type: "integer" },
          cluster: { type: "string" },
          topic: { type: "string" },
          query_format: { type: "string" },
          relevance: { type: "string", enum: ["Высокая", "Средняя", "Низкая", "Вне профиля"] },
          comment: { type: "string" },
        },
      },
    },
  },
} as const;

const SYNTHESIS_SCHEMA = {
  type: "object",
  additionalProperties: false,
  required: ["cluster_advice", "topic_specs", "conclusions", "action_plan", "glossary_extra"],
  properties: {
    cluster_advice: {
      type: "array",
      items: {
        type: "object",
        additionalProperties: false,
        required: ["cluster", "what_to_do"],
        properties: {
          cluster: { type: "string" },
          what_to_do: { type: "string" },
        },
      },
    },
    topic_specs: {
      type: "array",
      items: {
        type: "object",
        additionalProperties: false,
        required: ["topic", "material_type", "must_include", "schema_org"],
        properties: {
          topic: { type: "string" },
          material_type: { type: "string" },
          must_include: { type: "string" },
          schema_org: { type: "string" },
        },
      },
    },
    conclusions: {
      type: "array",
      items: { type: "string" },
    },
    action_plan: {
      type: "array",
      items: {
        type: "object",
        additionalProperties: false,
        required: ["stage", "task", "result", "timeline", "priority", "metric"],
        properties: {
          stage: { type: "string" },
          task: { type: "string" },
          result: { type: "string" },
          timeline: { type: "string" },
          priority: { type: "string", enum: ["Критично", "Высокий", "Средний"] },
          metric: { type: "string" },
        },
      },
    },
    glossary_extra: {
      type: "array",
      items: {
        type: "object",
        additionalProperties: false,
        required: ["term", "meaning"],
        properties: {
          term: { type: "string" },
          meaning: { type: "string" },
        },
      },
    },
  },
} as const;

async function callStructured<T>(
  instructions: string,
  userContent: string,
  schemaName: string,
  schema: Record<string, unknown>,
  signal: AbortSignal,
): Promise<T> {
  const stream = await streamResponse(
    {
      model: MODEL_ID,
      instructions,
      input: [{ role: "user", content: userContent }],
      text: {
        format: {
          type: "json_schema",
          name: schemaName,
          schema,
          strict: true,
        },
      },
    },
    { signal },
  );

  let text = "";
  for await (const event of stream) {
    if (event.type === "response.output_text.delta" && typeof event.delta === "string") {
      text += event.delta;
    } else if (event.type === "response.output_text.done" && typeof event.text === "string" && !text) {
      text = event.text;
    }
  }
  return JSON.parse(text.trim()) as T;
}

const CLASSIFY_INSTRUCTIONS = `Ты — старший SEO/GEO-аналитик агентства «Системное SEO». Твоя задача — разобрать список поисковых запросов для клиентского отчёта по видимости в Яндекс Алисе.

ПРАВИЛА КЛАССИФИКАЦИИ:
1. Верни СТРОГО по одной записи на каждый входной index, ничего не пропускай и не добавляй.
2. Разбей запросы на 5–10 понятных клиенту кластеров на русском (для шума и нецелевых используй ровно название "Вне профиля / шум").
3. В поле topic объединяй словоформы, синонимы и коды (например, разные формулировки одной болезни, товара или услуги) в ОДНУ страницу-цель. Не создавай отдельную тему на каждую словоформу! Для шума ставь topic = "Вне профиля / шум".
4. Поле query_format — короткий формат спроса на русском (например: "Коммерческий / услуга", "Что это / определение", "Симптом / причины", "Где находится / анатомия", "Код МКБ-10", "Какой врач / кто это", "Лечение / что делать", "Сравнение / отзывы", "Короткий термин"). Используй единообразные 5–8 значений.
5. Поле relevance — строго одно из: "Высокая", "Средняя", "Низкая", "Вне профиля".
   - "Высокая": прямое коммерческое или профильное ядро бизнеса.
   - "Средняя": смежные/информационные темы, ведущие к услугам.
   - "Низкая": общие справочные запросы, слабая конверсия или чужой регион.
   - "Вне профиля": чужая тематика, бессмысленные обрывки, явный шум.
6. Поле comment — короткая пометка на русском, если есть особенность, иначе пустая строка "".
   - Если в запросе город, отличный от региона компании, начинай комментарий ровно со слов "Гео-хвост другого региона: ..."
   - Если опечатка/сокращение: "Опечатка / сокращение"
   - Если словоформа дублирует основной запрос: "Словоформа: объединить с основным запросом"
   - Если вне профиля: "Нерелевантный или нечитаемый запрос: исключить из семантики"
7. В niche_summary сформулируй 1 короткую фразу о профиле компании (на основе бренда, домена, описания и запросов).`;

const SYNTHESIS_INSTRUCTIONS = `Ты — старший SEO/GEO-аналитик агентства «Системное SEO». Пиши простым, ясным, предметным языком для клиента, без воды и без упоминания внутренних сервисов («SEO-Аудит», «PageForge»).

КРИТИЧЕСКИЕ ПРАВИЛА ЧЕСТНОСТИ И КАЧЕСТВА:
1. НИКОГДА не выдумывай цифры, частоты, упоминания или домены. Опирайся только на переданные факты.
2. Если в data_quality указано, что ответы Алисы пустые, источники пустые или частотность нулевая:
   - ПРЯМО скажи в выводе №1, что замер надо повторить, а «0% видимости» нельзя считать фактом — это сбой выгрузки.
   - Первым этапом плана работ поставь "1. Перезамер", вторым — "2. Чистка семантики" (если есть шум).
3. НЕ давай шаблонных нереалистичных советов:
   - Не советуй Wikipedia/Wikidata/Хабр/vc.ru обычной локальной компании, клинике или производству, если для её ниши рабочие площадки — Яндекс Бизнес, 2ГИС, Zoon, ПроДокторов, Яндекс Здоровье, профильные каталоги и отзывы.
   - Не советуй «создать страницу под каждый из топ-10 запросов», если частотности нулевые или запросы — словоформы.
4. Для каждой темы из списка topics заполни topic_specs:
   - material_type: тип страницы (например: "Страница услуги", "Страница заболевания", "Страница категории", "Статья в блоге", "Справочный блок", "Не создавать").
   - must_include: конкретные обязательные блоки для этой ниши (для медицины/YMYL — автор-врач, лицензия, дата проверки, код МКБ-10, FAQ; для B2B/услуг — цены/условия, характеристики, кейсы, сертификаты, FAQ).
   - schema_org: профильная разметка Schema.org (например, MedicalProcedure / MedicalCondition + FAQPage, Service / Product + FAQPage, Article + FAQPage; для "Не создавать" — "—").
5. Сформируй 5–6 конкретных выводов эксперта (conclusions, нумерованных "1. ...", "2. ...") и 6–8 этапов плана работ (action_plan).
6. В glossary_extra добавь 0–4 нишевых термина (если уместно), не повторяя базовые SEO/GEO термины.`;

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
    if (!prof?.is_approved && !isAdmin) {
      return json({ error: "Аккаунт ожидает одобрения администратором" }, 403);
    }

    const body = await req.json().catch(() => ({}));
    const brand = String(body.brand || "").trim();
    const domain = String(body.domain || "").trim();
    const niche = String(body.niche || "").trim();
    const region = String(body.region || "").trim();
    const dataQuality = body.data_quality ?? {};
    const topDomains = Array.isArray(body.top_domains) ? body.top_domains.slice(0, 20) : [];
    const sourceTypes = Array.isArray(body.source_types) ? body.source_types.slice(0, 12) : [];
    const rawQueries: InputQuery[] = Array.isArray(body.queries) ? body.queries.slice(0, MAX_QUERIES) : [];

    if (!brand || !domain || !rawQueries.length) {
      return json({ error: "Укажите бренд, домен и непустой список запросов" }, 400);
    }

    // Step 1: Classify queries in chunks while preserving shared cluster/topic naming
    const classifiedAll: Array<{
      index: number;
      cluster: string;
      topic: string;
      query_format: string;
      relevance: string;
      comment: string;
    }> = [];
    let nicheSummary = niche;
    const knownClusters = new Set<string>();
    const knownTopics = new Set<string>();

    for (let start = 0; start < rawQueries.length; start += CHUNK_SIZE) {
      const chunk = rawQueries.slice(start, start + CHUNK_SIZE);
      const existingHint = knownClusters.size > 0
        ? `\nУже выделенные кластеры (используй их повторно, если запрос подходит): ${Array.from(knownClusters).join(", ")}\nУже выделенные темы (переиспользуй для словоформ): ${Array.from(knownTopics).slice(0, 60).join("; ")}`
        : "";

      const userMsg = `Клиент: ${brand} (${domain})
Ниша / профиль: ${niche || "определи по домену и запросам"}
Регион компании: ${region || "не указан"}${existingHint}

Список запросов (${chunk.length} шт., часть ${Math.floor(start / CHUNK_SIZE) + 1} из ${Math.ceil(rawQueries.length / CHUNK_SIZE)}):
${JSON.stringify(chunk.map((q) => ({ index: q.index, query: q.query, freq: q.frequency })))}`;

      const res = await callStructured<{
        niche_summary: string;
        queries: typeof classifiedAll;
      }>(
        CLASSIFY_INSTRUCTIONS,
        userMsg,
        "alice_query_classification",
        CLASSIFY_SCHEMA as unknown as Record<string, unknown>,
        req.signal,
      );

      if (!nicheSummary && res.niche_summary) nicheSummary = res.niche_summary.trim();
      for (const item of res.queries ?? []) {
        classifiedAll.push(item);
        if (item.cluster) knownClusters.add(item.cluster.trim());
        if (item.topic && item.relevance !== "Вне профиля") knownTopics.add(item.topic.trim());
      }
    }

    // Build compact deterministic stats for synthesis
    const clusterStats = new Map<string, { total: number; high: number; medium: number; low: number; noise: number }>();
    const topicStats = new Map<string, { cluster: string; relevance: string; count: number; sample: string[] }>();
    for (const q of classifiedAll) {
      const cKey = q.relevance === "Вне профиля" ? "Вне профиля / шум" : (q.cluster || "Прочее");
      const cs = clusterStats.get(cKey) ?? { total: 0, high: 0, medium: 0, low: 0, noise: 0 };
      cs.total++;
      if (q.relevance === "Высокая") cs.high++;
      else if (q.relevance === "Средняя") cs.medium++;
      else if (q.relevance === "Низкая") cs.low++;
      else cs.noise++;
      clusterStats.set(cKey, cs);

      const tKey = q.relevance === "Вне профиля" ? "Вне профиля / шум" : (q.topic || cKey);
      const ts = topicStats.get(tKey) ?? { cluster: cKey, relevance: q.relevance, count: 0, sample: [] };
      ts.count++;
      if (ts.sample.length < 3) {
        const orig = rawQueries.find((rq) => rq.index === q.index);
        if (orig) ts.sample.push(orig.query);
      }
      topicStats.set(tKey, ts);
    }

    const clustersForPrompt = Array.from(clusterStats.entries()).map(([cluster, st]) => ({ cluster, ...st }));
    const topicsForPrompt = Array.from(topicStats.entries())
      .sort((a, b) => b[1].count - a[1].count)
      .slice(0, 80)
      .map(([topic, st]) => ({ topic, ...st }));

    const synthesisInput = `Клиент: ${brand} (${domain})
Профиль компании: ${nicheSummary || niche || "не указан"}
Регион: ${region || "не указан"}
Всего запросов: ${rawQueries.length}

Качество данных выгрузки:
${JSON.stringify(dataQuality)}

Топ-цитируемые домены в ответах Алисы:
${JSON.stringify(topDomains)}

Типы источников:
${JSON.stringify(sourceTypes)}

Сводка по кластерам:
${JSON.stringify(clustersForPrompt)}

Темы и страницы-цели (${topicsForPrompt.length} шт.):
${JSON.stringify(topicsForPrompt)}`;

    const synthesis = await callStructured<{
      cluster_advice: Array<{ cluster: string; what_to_do: string }>;
      topic_specs: Array<{ topic: string; material_type: string; must_include: string; schema_org: string }>;
      conclusions: string[];
      action_plan: Array<{
        stage: string;
        task: string;
        result: string;
        timeline: string;
        priority: "Критично" | "Высокий" | "Средний";
        metric: string;
      }>;
      glossary_extra: Array<{ term: string; meaning: string }>;
    }>(
      SYNTHESIS_INSTRUCTIONS,
      synthesisInput,
      "alice_expert_synthesis",
      SYNTHESIS_SCHEMA as unknown as Record<string, unknown>,
      req.signal,
    );

    return json({
      ok: true,
      niche_summary: nicheSummary,
      queries: classifiedAll,
      ...synthesis,
    });
  } catch (err) {
    if (err instanceof GatewayError) {
      const status = err.httpStatus && err.httpStatus >= 400 && err.httpStatus < 600 ? err.httpStatus : 502;
      return json({
        error: err.code === "payment_required"
          ? "Недостаточно кредитов Lovable AI."
          : err.code === "rate_limit"
            ? "Превышен лимит запросов ИИ. Попробуйте позже."
            : `Ошибка ИИ-разбора (${err.code}): ${err.message}`,
      }, status);
    }
    console.error("[alice-expert-analyze] error:", err);
    return json({ error: err instanceof Error ? err.message : "Ошибка ИИ-разбора" }, 500);
  }
});