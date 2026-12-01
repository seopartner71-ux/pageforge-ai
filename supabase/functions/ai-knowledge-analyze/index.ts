import type {} from "../_shared/ai-gateway/models.d.ts";
import { GatewayError, streamResponse } from "npm:@lovable.dev/ai-gateway@0.1.19";
import { createClient } from "npm:@supabase/supabase-js@2";
import { corsHeaders } from "npm:@supabase/supabase-js@2/cors";

const MODEL_ID = "openai/gpt-6.1-sol" as const;
const USER_AGENT = "Mozilla/5.0 (compatible; SEOKnowledgeProfiler/1.0)";

function json(payload: unknown, status = 200) {
  return new Response(JSON.stringify(payload), {
    status,
    headers: { ...corsHeaders, "Content-Type": "application/json" },
  });
}

function isDisallowedHost(hostname: string): boolean {
  const h = hostname.toLowerCase();
  if (h === "localhost" || h.endsWith(".local") || h.endsWith(".internal")) return true;
  if (/^(127\.|10\.|192\.168\.|169\.254\.|0\.)/.test(h)) return true;
  if (/^172\.(1[6-9]|2\d|3[0-1])\./.test(h)) return true;
  if (h === "::1" || h.startsWith("fc") || h.startsWith("fd") || h.startsWith("fe80")) return true;
  return false;
}

function normalizeTargetUrl(raw: string): URL | null {
  const trimmed = raw.trim();
  if (!trimmed) return null;
  const withProto = /^https?:\/\//i.test(trimmed) ? trimmed : `https://${trimmed}`;
  try {
    const u = new URL(withProto);
    if ((u.protocol !== "http:" && u.protocol !== "https:") || isDisallowedHost(u.hostname)) {
      return null;
    }
    return u;
  } catch {
    return null;
  }
}

async function fetchPageWithLimit(url: string, timeoutMs = 8000): Promise<{ ok: boolean; status: number; text: string; finalUrl: string }> {
  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), timeoutMs);
  try {
    const res = await fetch(url, {
      method: "GET",
      redirect: "follow",
      signal: ctrl.signal,
      headers: { "User-Agent": USER_AGENT, Accept: "text/html,text/plain,application/json,application/xml;q=0.9,*/*;q=0.8" },
    });
    const raw = await res.text();
    return { ok: res.ok, status: res.status, text: raw.slice(0, 180_000), finalUrl: res.url || url };
  } catch {
    return { ok: false, status: 0, text: "", finalUrl: url };
  } finally {
    clearTimeout(timer);
  }
}

function extractHtmlInsights(html: string, baseUrl: string) {
  const titleMatch = html.match(/<title[^>]*>([\s\S]*?)<\/title>/i);
  const title = (titleMatch?.[1] ?? "").replace(/\s+/g, " ").trim().slice(0, 180);
  const descMatch = html.match(/<meta[^>]+name=["']description["'][^>]+content=["']([^"']+)["']/i)
    ?? html.match(/<meta[^>]+content=["']([^"']+)["'][^>]+name=["']description["']/i);
  const description = (descMatch?.[1] ?? "").replace(/\s+/g, " ").trim().slice(0, 320);

  const schemaTypes = new Set<string>();
  const ldMatches = html.matchAll(/<script[^>]+type=["']application\/ld\+json["'][^>]*>([\s\S]*?)<\/script>/gi);
  for (const m of ldMatches) {
    try {
      const parsed = JSON.parse(m[1] ?? "");
      const collect = (node: unknown) => {
        if (!node || typeof node !== "object") return;
        if (Array.isArray(node)) { node.forEach(collect); return; }
        const rec = node as Record<string, unknown>;
        if (typeof rec["@type"] === "string") schemaTypes.add(rec["@type"]);
        else if (Array.isArray(rec["@type"])) rec["@type"].forEach((t) => typeof t === "string" && schemaTypes.add(t));
        if (Array.isArray(rec["@graph"])) rec["@graph"].forEach(collect);
      };
      collect(parsed);
    } catch { /* ignore invalid json-ld */ }
  }

  const links: string[] = [];
  const base = new URL(baseUrl);
  const hrefMatches = html.matchAll(/<a\s+[^>]*href=["']([^"'#]+)["']/gi);
  for (const m of hrefMatches) {
    const href = (m[1] ?? "").trim();
    if (!href || href.startsWith("mailto:") || href.startsWith("tel:") || href.startsWith("javascript:")) continue;
    try {
      const resolved = new URL(href, base);
      if (resolved.hostname === base.hostname && (resolved.protocol === "http:" || resolved.protocol === "https:")) {
        resolved.hash = "";
        resolved.search = "";
        links.push(resolved.toString().replace(/\/+$/, "") || resolved.origin);
      }
    } catch { /* ignore malformed href */ }
  }

  const cleaned = html
    .replace(/<script[\s\S]*?<\/script>/gi, " ")
    .replace(/<style[\s\S]*?<\/style>/gi, " ")
    .replace(/<svg[\s\S]*?<\/svg>/gi, " ")
    .replace(/<noscript[\s\S]*?<\/noscript>/gi, " ")
    .replace(/<[^>]+>/g, " ")
    .replace(/&nbsp;/g, " ")
    .replace(/&amp;/g, "&")
    .replace(/&quot;/g, '"')
    .replace(/\s+/g, " ")
    .trim()
    .slice(0, 4500);

  return { title, description, schemaTypes: Array.from(schemaTypes), links: Array.from(new Set(links)), text: cleaned };
}

const RELEVANT_PATH_PATTERNS = [
  /about|o-kompan|company|kompan|o-nas/i,
  /contact|kontakt|rekvizit|requisit|legal/i,
  /catalog|katalog|product|tovar|shop|production|proizvod/i,
  /service|uslug/i,
  /deliver|dostavk|oplata|geo|region|filial/i,
  /cert|sertif|licens|litsenz|award|nagrad|doc|dokument/i,
  /team|komand|expert|sotrudnik|rukovo/i,
  /faq|vopros/i,
];

const EXTRACTION_SCHEMA = {
  type: "object",
  additionalProperties: false,
  required: ["proposals", "summary"],
  properties: {
    summary: { type: "string" },
    proposals: {
      type: "array",
      items: {
        type: "object",
        additionalProperties: false,
        required: ["section", "field_label", "field_path", "proposed_value", "source_url", "kind", "conflict_note"],
        properties: {
          section: {
            type: "string",
            enum: ["identity", "company_brand", "business", "geography", "expertise", "product", "service", "fact", "disambiguation"],
          },
          field_label: { type: "string" },
          field_path: { type: "string" },
          proposed_value: { type: "string" },
          source_url: { type: "string" },
          kind: { type: "string", enum: ["fact", "company_claim", "needs_review"] },
          conflict_note: { type: ["string", "null"] },
        },
      },
    },
  },
} as const;

const INSTRUCTIONS = `Ты — аналитик базы знаний AI Knowledge Profile. Извлекай СТРОГО проверяемые сведения из текстов страниц сайта.

КРИТИЧЕСКИЕ ПРАВИЛА:
1. НИКОГДА не придумывай отсутствующие данные: юрлицо, ИНН, людей, сертификаты, цены, адреса, историю. Если данных нет в тексте страниц — не предлагай их.
2. НЕ смешивай юридическое лицо (legal_entity), производителя (manufacturer), владельца бренда (brand_owner) и дистрибьютора/продавца (distributor). Заполняй конкретную роль только если она явно указана на странице.
3. source_url обязан БУКВАЛЬНО совпадать с одним из URL переданных страниц.
4. Разделяй kind:
   - "fact" — проверяемый конкретный факт со страницы (реквизиты, адрес, телефон, конкретная категория/модель, сертификат, регионы доставки, год основания с официальной страницы).
   - "company_claim" — оценочное или рекламное заявление компании («лидер рынка», «лучшее качество», «выгодные цены», субъективные преимущества).
   - "needs_review" — сведения, требующие ручной проверки или уточнения роли.
5. Если на разных страницах найдены противоречия (разные названия юрлица, разные адреса, разные годы работы) или расхождение с уже заполненным профилем, заполни conflict_note на русском.
6. Используй точные field_path:
   - identity: official_name, brand_name, entity_type, industry, geography, transliteration, alt_names, ru_variants, en_variants
   - company_brand: history, brand_info, positioning, legal_entity, manufacturer, brand_owner, distributor, activity_areas
   - business: detailed_description, specialization, target_audience, advantages, client_segments, unique_features, service_regions
   - geography: country, cities, presence_regions, branches, offices, delivery_terms, service_territory
   - expertise: certificates, licenses, awards, publications, research, events
   - product / service: name (в proposed_value краткое название категории или продукта/услуги, в field_label краткое пояснение)
   - fact: statement (в field_label категория факта)
   - disambiguation: similar_names, distinguishing_features, identification_guidelines
7. Верни до 30 наиболее полезных, не дублирующихся предложений на русском языке.`;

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
    const profileId = typeof body.profile_id === "string" ? body.profile_id : "";
    const extraUrlsRaw = Array.isArray(body.extra_urls) ? body.extra_urls : [];
    if (!profileId) return json({ error: "Не указан profile_id" }, 400);

    const { data: profile, error: pErr } = await admin
      .from("knowledge_profiles")
      .select("*")
      .eq("id", profileId)
      .eq("user_id", user.id)
      .maybeSingle();
    if (pErr || !profile) return json({ error: "Профиль не найден" }, 404);

    const targetUrl = normalizeTargetUrl(String(body.site_url || profile.site_url || profile.domain));
    if (!targetUrl) return json({ error: "Укажите корректный публичный URL сайта (https://...)" }, 400);

    const origin = targetUrl.origin;

    // 1. Check technical files & homepage in parallel
    const [homeRes, robotsRes, sitemapRes, llmsRes, llmsFullRes, aiInfoRes] = await Promise.all([
      fetchPageWithLimit(targetUrl.toString(), 9000),
      fetchPageWithLimit(`${origin}/robots.txt`, 5000),
      fetchPageWithLimit(`${origin}/sitemap.xml`, 5000),
      fetchPageWithLimit(`${origin}/llms.txt`, 5000),
      fetchPageWithLimit(`${origin}/llms-full.txt`, 5000),
      fetchPageWithLimit(`${origin}/ai-info.json`, 5000),
    ]);

    if (!homeRes.ok || !homeRes.text.trim()) {
      return json({ error: `Не удалось загрузить главную страницу сайта (${homeRes.status || "таймаут"})` }, 422);
    }

    const homeInsights = extractHtmlInsights(homeRes.text, homeRes.finalUrl);
    const allSchemaTypes = new Set<string>(homeInsights.schemaTypes);

    // Pick relevant internal links + user extra URLs (up to 9 additional pages)
    const candidateSet = new Set<string>();
    for (const rawExtra of extraUrlsRaw) {
      if (typeof rawExtra === "string") {
        const u = normalizeTargetUrl(rawExtra);
        if (u) candidateSet.add(u.toString().replace(/\/+$/, "") || u.origin);
      }
    }
    for (const pattern of RELEVANT_PATH_PATTERNS) {
      for (const link of homeInsights.links) {
        if (candidateSet.size >= 9) break;
        if (pattern.test(link)) candidateSet.add(link);
      }
    }
    const normalizedHome = homeRes.finalUrl.replace(/\/+$/, "") || origin;
    candidateSet.delete(normalizedHome);

    const crawledPages: Array<{ url: string; title: string; description: string; text: string }> = [
      { url: normalizedHome, title: homeInsights.title, description: homeInsights.description, text: homeInsights.text },
    ];

    const toFetch = Array.from(candidateSet).slice(0, 8);
    for (let i = 0; i < toFetch.length; i += 4) {
      const batch = toFetch.slice(i, i + 4);
      const results = await Promise.all(batch.map((u) => fetchPageWithLimit(u, 7000)));
      for (let j = 0; j < results.length; j++) {
        const r = results[j]!;
        if (!r.ok || !r.text.trim()) continue;
        const ins = extractHtmlInsights(r.text, r.finalUrl);
        ins.schemaTypes.forEach((t) => allSchemaTypes.add(t));
        const finalClean = r.finalUrl.replace(/\/+$/, "") || batch[j]!;
        if (!crawledPages.some((p) => p.url === finalClean)) {
          crawledPages.push({ url: finalClean, title: ins.title, description: ins.description, text: ins.text });
        }
      }
    }

    const validUrls = new Set(crawledPages.map((p) => p.url));

    const stream = await streamResponse(
      {
        model: MODEL_ID,
        instructions: INSTRUCTIONS,
        input: [
          {
            role: "user",
            content: `Текущий профиль (для выявления конфликтов):\n${JSON.stringify({
              identity: profile.identity,
              company_brand: profile.company_brand,
              business: profile.business,
              geography: profile.geography,
            })}\n\nЗагруженные страницы сайта (${crawledPages.length} шт.):\n${JSON.stringify(crawledPages)}`,
          },
        ],
        text: {
          format: {
            type: "json_schema",
            name: "ai_knowledge_extract",
            schema: EXTRACTION_SCHEMA as unknown as Record<string, unknown>,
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
      summary: string;
      proposals: Array<{
        section: string;
        field_label: string;
        field_path: string;
        proposed_value: string;
        source_url: string;
        kind: "fact" | "company_claim" | "needs_review";
        conflict_note: string | null;
      }>;
    };

    // Strict post-validation: keep only proposals backed by actually fetched URLs
    const validatedProposals = (parsed.proposals ?? [])
      .map((p, idx) => {
        const normSrc = p.source_url.trim().replace(/\/+$/, "");
        const matchedUrl = validUrls.has(normSrc) ? normSrc : validUrls.has(p.source_url.trim()) ? p.source_url.trim() : null;
        if (!matchedUrl || !p.proposed_value.trim()) return null;
        return {
          id: `prop-${Date.now()}-${idx}`,
          section: p.section,
          field_label: p.field_label.trim(),
          field_path: p.field_path.trim(),
          proposed_value: p.proposed_value.trim(),
          source_url: matchedUrl,
          kind: p.kind,
          conflict_note: p.conflict_note?.trim() || null,
          status: "pending" as const,
        };
      })
      .filter(Boolean);

    const prevTech = (profile.technical ?? {}) as Record<string, unknown>;
    const nextTech = {
      ...prevTech,
      llm_info_url: prevTech.llm_info_url || `${origin}/llm-info`,
      canonical_url: prevTech.canonical_url || `${origin}/llm-info`,
      robots_txt: { url: `${origin}/robots.txt`, status: robotsRes.ok ? "found" : "missing", note: robotsRes.ok ? `HTTP ${robotsRes.status}` : `HTTP ${robotsRes.status || "нет ответа"}` },
      sitemap_xml: { url: `${origin}/sitemap.xml`, status: sitemapRes.ok && /<urlset|<sitemapindex/i.test(sitemapRes.text) ? "found" : "missing", note: sitemapRes.ok ? `HTTP ${sitemapRes.status}` : `HTTP ${sitemapRes.status || "нет ответа"}` },
      llms_txt: { url: `${origin}/llms.txt`, status: llmsRes.ok ? "found" : "missing", note: llmsRes.ok ? `HTTP ${llmsRes.status}` : `HTTP ${llmsRes.status || "нет ответа"}` },
      llms_full_txt: { url: `${origin}/llms-full.txt`, status: llmsFullRes.ok ? "found" : "missing", note: llmsFullRes.ok ? `HTTP ${llmsFullRes.status}` : `HTTP ${llmsFullRes.status || "нет ответа"}` },
      ai_info_json: { url: `${origin}/ai-info.json`, status: aiInfoRes.ok ? "found" : "missing", note: aiInfoRes.ok ? `HTTP ${aiInfoRes.status}` : `HTTP ${aiInfoRes.status || "нет ответа"}` },
      schema_org_types: Array.from(allSchemaTypes),
    };

    const nowIso = new Date().toISOString();
    const { error: updErr } = await admin
      .from("knowledge_profiles")
      .update({
        pending_proposals: validatedProposals,
        technical: nextTech,
        last_analyzed_at: nowIso,
        updated_at: nowIso,
      })
      .eq("id", profileId)
      .eq("user_id", user.id);
    if (updErr) return json({ error: "Не удалось сохранить результаты анализа" }, 500);

    // Add newly discovered crawled pages to knowledge_sources without duplicating existing URLs
    const { data: existingSources } = await admin
      .from("knowledge_sources")
      .select("url")
      .eq("profile_id", profileId);
    const existingSet = new Set((existingSources ?? []).map((s) => String(s.url).replace(/\/+$/, "")));
    const newSources = crawledPages
      .filter((p) => !existingSet.has(p.url.replace(/\/+$/, "")))
      .map((p) => ({
        profile_id: profileId,
        user_id: user.id,
        url: p.url,
        source_type: /catalog|katalog|product|tovar/i.test(p.url) ? "catalog" : /doc|cert|sertif|licens/i.test(p.url) ? "document" : "official_site",
        title: p.title || p.url,
        description: p.description || "Обнаружено при анализе сайта",
        freshness_status: "actual",
      }));
    if (newSources.length) {
      await admin.from("knowledge_sources").insert(newSources);
    }

    return json({
      ok: true,
      pages_crawled: crawledPages.length,
      proposals_count: validatedProposals.length,
      summary: parsed.summary,
      proposals: validatedProposals,
      technical: nextTech,
    });
  } catch (err) {
    if (err instanceof GatewayError) {
      const status = err.httpStatus && err.httpStatus >= 400 && err.httpStatus < 600 ? err.httpStatus : 502;
      return json({
        error: err.code === "payment_required"
          ? "Недостаточно кредитов Lovable AI."
          : err.code === "rate_limit"
            ? "Превышен лимит запросов ИИ. Попробуйте позже."
            : `Ошибка ИИ-анализа (${err.code}): ${err.message}`,
      }, status);
    }
    console.error("ai-knowledge-analyze error:", err);
    return json({ error: err instanceof Error ? err.message : "Ошибка анализа сайта" }, 500);
  }
});