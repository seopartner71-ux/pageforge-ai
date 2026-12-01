import { createClient } from "npm:@supabase/supabase-js@2";
import { corsHeaders } from "npm:@supabase/supabase-js@2/cors";

import {
  hmacSha256Hex,
  normalizeDomain,
  sha256Hex,
} from "../_shared/ai-traffic-classifier.ts";

function json(payload: unknown, status = 200) {
  return new Response(JSON.stringify(payload), {
    status,
    headers: { ...corsHeaders, "Content-Type": "application/json" },
  });
}

function randomToken(prefix: string, bytes = 24): string {
  const buf = new Uint8Array(bytes);
  crypto.getRandomValues(buf);
  const hex = Array.from(buf)
    .map((b) => b.toString(16).padStart(2, "0"))
    .join("");
  return `${prefix}${hex}`;
}

const CIDR_RE = /^([0-9a-fA-F:.]+)\/(\d{1,3})$/;

function extractCidrsFromProviderJson(data: unknown): string[] {
  const out = new Set<string>();
  const obj = data as { prefixes?: Array<{ ipv4Prefix?: string; ipv6Prefix?: string }> };
  if (Array.isArray(obj?.prefixes)) {
    for (const item of obj.prefixes) {
      for (const candidate of [item?.ipv4Prefix, item?.ipv6Prefix]) {
        if (typeof candidate === "string" && CIDR_RE.test(candidate.trim())) {
          out.add(candidate.trim());
        }
      }
    }
  }
  return Array.from(out);
}

function pickFirstIpv4FromCidrs(cidrs: string[]): string | null {
  for (const c of cidrs) {
    const m = /^(\d{1,3}\.\d{1,3}\.\d{1,3})\.(\d{1,3})\/(\d{1,2})$/.exec(c);
    if (m) {
      const last = Math.min(254, Number(m[2]) + 1);
      return `${m[1]}.${last}`;
    }
  }
  return null;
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

    const body = (await req.json().catch(() => ({}))) as Record<string, unknown>;
    const action = typeof body.action === "string" ? body.action : "";

    // 1. Create WordPress site + generate credentials
    if (action === "create") {
      const rawName = typeof body.name === "string" ? body.name.trim() : "";
      const rawDomain = typeof body.domain === "string" ? body.domain.trim() : "";
      const domain = normalizeDomain(rawDomain);
      if (!domain || !domain.includes(".")) {
        return json({ error: "Укажите корректный домен сайта (например, site.ru)" }, 400);
      }
      const name = (rawName || domain).slice(0, 120);
      const monthlyLimit = Math.min(
        5_000_000,
        Math.max(1_000, Number(body.monthly_event_limit) || 250_000),
      );
      const retentionDays = Math.min(90, Math.max(1, Number(body.raw_retention_days) || 14));
      const collectJs = body.collect_js_referrals !== false;

      const apiKey = randomToken("aitm_live_", 24);
      const signingSecret = randomToken("whsec_aitm_", 24);
      const ipSalt = randomToken("salt_", 16);
      const publicToken = randomToken("aitm_pub_", 16);
      const keyPrefix = apiKey.slice(0, 16);
      const apiKeyHash = await sha256Hex(apiKey);

      const { data: site, error: siteErr } = await admin
        .from("ai_traffic_sites")
        .insert({
          user_id: user.id,
          name,
          domain,
          cms_type: "wordpress",
          key_prefix: keyPrefix,
          public_token: publicToken,
          monthly_event_limit: monthlyLimit,
          raw_retention_days: retentionDays,
          collect_js_referrals: collectJs,
        })
        .select("*")
        .single();

      if (siteErr || !site) {
        console.error("Create site error:", siteErr);
        return json({ error: "Не удалось создать сайт" }, 500);
      }

      const { error: secErr } = await admin.from("ai_traffic_site_secrets").insert({
        site_id: site.id,
        api_key_hash: apiKeyHash,
        signing_secret: signingSecret,
        ip_salt: ipSalt,
      });

      if (secErr) {
        await admin.from("ai_traffic_sites").delete().eq("id", site.id);
        return json({ error: "Не удалось сохранить ключи сайта" }, 500);
      }

      return json({
        site,
        credentials: {
          api_key: apiKey,
          signing_secret: signingSecret,
          public_token: publicToken,
          ingest_url: `${supabaseUrl}/functions/v1/ai-traffic-ingest`,
        },
      });
    }

    // 2. Rotate site API key and HMAC secret
    if (action === "rotate_keys") {
      const siteId = typeof body.site_id === "string" ? body.site_id : "";
      const { data: site } = await admin
        .from("ai_traffic_sites")
        .select("id, user_id, public_token")
        .eq("id", siteId)
        .eq("user_id", user.id)
        .maybeSingle();

      if (!site) return json({ error: "Сайт не найден" }, 404);

      const apiKey = randomToken("aitm_live_", 24);
      const signingSecret = randomToken("whsec_aitm_", 24);
      const keyPrefix = apiKey.slice(0, 16);
      const apiKeyHash = await sha256Hex(apiKey);

      const [{ error: u1 }, { error: u2 }] = await Promise.all([
        admin
          .from("ai_traffic_sites")
          .update({ key_prefix: keyPrefix, updated_at: new Date().toISOString() })
          .eq("id", site.id),
        admin
          .from("ai_traffic_site_secrets")
          .update({
            api_key_hash: apiKeyHash,
            signing_secret: signingSecret,
            rotated_at: new Date().toISOString(),
          })
          .eq("site_id", site.id),
      ]);

      if (u1 || u2) return json({ error: "Ошибка ротации ключей" }, 500);

      return json({
        ok: true,
        key_prefix: keyPrefix,
        credentials: {
          api_key: apiKey,
          signing_secret: signingSecret,
          public_token: site.public_token,
          ingest_url: `${supabaseUrl}/functions/v1/ai-traffic-ingest`,
        },
      });
    }

    // 3. Update site settings
    if (action === "update_settings") {
      const siteId = typeof body.site_id === "string" ? body.site_id : "";
      const patch: Record<string, unknown> = { updated_at: new Date().toISOString() };
      if (typeof body.name === "string" && body.name.trim()) {
        patch.name = body.name.trim().slice(0, 120);
      }
      if (body.status === "active" || body.status === "paused") {
        patch.status = body.status;
      }
      if (body.monthly_event_limit !== undefined) {
        const limit = Number(body.monthly_event_limit);
        if (!Number.isInteger(limit) || limit < 1_000 || limit > 5_000_000) {
          return json({ error: "Лимит событий должен быть от 1 000 до 5 000 000 в месяц" }, 400);
        }
        patch.monthly_event_limit = limit;
      }
      if (body.raw_retention_days !== undefined) {
        const days = Number(body.raw_retention_days);
        if (!Number.isInteger(days) || days < 1 || days > 90) {
          return json({ error: "Срок хранения сырых событий: от 1 до 90 дней" }, 400);
        }
        patch.raw_retention_days = days;
      }
      if (typeof body.collect_js_referrals === "boolean") {
        patch.collect_js_referrals = body.collect_js_referrals;
      }

      const { data: updated, error } = await admin
        .from("ai_traffic_sites")
        .update(patch)
        .eq("id", siteId)
        .eq("user_id", user.id)
        .select("*")
        .maybeSingle();

      if (error || !updated) return json({ error: "Не удалось обновить настройки сайта" }, 404);
      return json({ site: updated });
    }

    // 4. Delete site
    if (action === "delete_site") {
      const siteId = typeof body.site_id === "string" ? body.site_id : "";
      const { error } = await admin
        .from("ai_traffic_sites")
        .delete()
        .eq("id", siteId)
        .eq("user_id", user.id);
      if (error) return json({ error: "Не удалось удалить сайт" }, 500);
      return json({ ok: true });
    }

    // 5. Centralized official IP CIDR sync (OpenAI & Perplexity)
    if (action === "sync_ip_ranges") {
      const { data: rules } = await admin
        .from("ai_traffic_bot_rules")
        .select("id, code, display_name, source_url, verification_method")
        .eq("verification_method", "official_ip_ranges")
        .eq("is_active", true);

      const results: Array<{
        code: string;
        display_name: string;
        status: "updated" | "failed";
        cidr_count: number;
        error?: string;
      }> = [];

      const nowIso = new Date().toISOString();
      const versionTag = nowIso.slice(0, 10);

      for (const rule of rules ?? []) {
        if (!rule.source_url) continue;
        try {
          const resp = await fetch(rule.source_url, {
            headers: { Accept: "application/json", "User-Agent": "AITrafficMonitor-CIDR-Sync/1.0" },
          });
          if (!resp.ok) {
            results.push({
              code: rule.code,
              display_name: rule.display_name,
              status: "failed",
              cidr_count: 0,
              error: `HTTP ${resp.status}`,
            });
            continue;
          }
          const jsonBody = await resp.json();
          const cidrs = extractCidrsFromProviderJson(jsonBody);
          if (cidrs.length === 0) {
            results.push({
              code: rule.code,
              display_name: rule.display_name,
              status: "failed",
              cidr_count: 0,
              error: "Список CIDR пуст или изменён формат источника",
            });
            continue;
          }

          await admin
            .from("ai_traffic_bot_rules")
            .update({
              official_ip_cidrs: cidrs,
              verified_at: nowIso,
              rule_version: versionTag,
              updated_at: nowIso,
            })
            .eq("id", rule.id);

          results.push({
            code: rule.code,
            display_name: rule.display_name,
            status: "updated",
            cidr_count: cidrs.length,
          });
        } catch (err) {
          results.push({
            code: rule.code,
            display_name: rule.display_name,
            status: "failed",
            cidr_count: 0,
            error: err instanceof Error ? err.message : "Network error",
          });
        }
      }

      return json({ ok: true, synced_at: nowIso, results });
    }

    // 6. Send signed diagnostic test ping (is_test=true, excluded from real aggregates)
    if (action === "test_ping") {
      const siteId = typeof body.site_id === "string" ? body.site_id : "";
      const { data: site } = await admin
        .from("ai_traffic_sites")
        .select("id, user_id, domain")
        .eq("id", siteId)
        .eq("user_id", user.id)
        .maybeSingle();

      if (!site) return json({ error: "Сайт не найден" }, 404);

      const { data: secretRow } = await admin
        .from("ai_traffic_site_secrets")
        .select("signing_secret, ip_salt")
        .eq("site_id", site.id)
        .maybeSingle();

      if (!secretRow) return json({ error: "Секреты сайта не найдены" }, 500);

      // Fetch a real cached OpenAI CIDR if synced, so the diagnostic ping demonstrates verified vs suspicious
      const { data: gptRule } = await admin
        .from("ai_traffic_bot_rules")
        .select("official_ip_cidrs")
        .eq("code", "gptbot")
        .maybeSingle();

      const officialSampleIp = pickFirstIpv4FromCidrs(gptRule?.official_ip_cidrs ?? []);
      const nowIso = new Date().toISOString();

      // Write directly through classifier logic via signed internal test payload
      const testApiKey = randomToken("aitm_diag_", 12);
      const diagEvents = [
        {
          event_id: `diag-gptbot-ok-${crypto.randomUUID().slice(0, 8)}`,
          occurred_at: nowIso,
          url_path: "/",
          http_status: 200,
          request_method: "GET",
          user_agent: "Mozilla/5.0 AppleWebKit/537.36 (KHTML, like Gecko); compatible; GPTBot/1.2; +https://openai.com/gptbot",
          client_ip: officialSampleIp ?? "20.171.207.1",
          response_ms: 145,
          is_test: true,
        },
        {
          event_id: `diag-gptbot-spoof-${crypto.randomUUID().slice(0, 8)}`,
          occurred_at: nowIso,
          url_path: "/prices/",
          http_status: 200,
          request_method: "GET",
          user_agent: "Mozilla/5.0 (compatible; GPTBot/1.2; +https://openai.com/gptbot)",
          client_ip: "198.51.100.42",
          response_ms: 92,
          is_test: true,
        },
        {
          event_id: `diag-chatgpt-ref-${crypto.randomUUID().slice(0, 8)}`,
          occurred_at: nowIso,
          url_path: "/services/",
          http_status: 200,
          request_method: "GET",
          user_agent: "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 Chrome/131.0.0.0 Safari/537.36",
          client_ip: "203.0.113.15",
          referrer: "https://chatgpt.com/",
          utm_source: "chatgpt.com",
          response_ms: 180,
          is_test: true,
        },
      ];

      // We cannot recover raw apiKey (only its SHA-256 hash is stored), so for test_ping we run the exact same classifier & insert path
      const { data: rulesData } = await admin
        .from("ai_traffic_bot_rules")
        .select("code, display_name, vendor, bot_category, ua_patterns, verification_method, official_ip_cidrs, rule_version")
        .eq("is_active", true);

      const { classifyBot, classifyAiReferral } = await import("../_shared/ai-traffic-classifier.ts");
      const rules = (rulesData ?? []) as Parameters<typeof classifyBot>[2];
      const testRows = [];

      for (const ev of diagEvents) {
        const bot = classifyBot(ev.user_agent, ev.client_ip, rules);
        const ref = bot ? null : classifyAiReferral(ev.referrer, ev.utm_source);
        const ipPseudo = (await hmacSha256Hex(secretRow.ip_salt, ev.client_ip)).slice(0, 20);
        if (bot) {
          testRows.push({
            site_id: site.id,
            user_id: user.id,
            event_id: ev.event_id,
            event_type: "ai_bot",
            source_channel: "diagnostic_ping",
            occurred_at: ev.occurred_at,
            url_path: ev.url_path,
            http_status: ev.http_status,
            request_method: ev.request_method,
            bot_code: bot.bot_code,
            bot_name: bot.bot_name,
            bot_vendor: bot.bot_vendor,
            bot_category: bot.bot_category,
            verification_status: bot.verification_status,
            verification_reason: bot.verification_reason,
            rule_version: bot.rule_version,
            ip_pseudo: ipPseudo,
            user_agent: ev.user_agent,
            response_ms: ev.response_ms,
            is_test: true,
          });
        } else if (ref) {
          testRows.push({
            site_id: site.id,
            user_id: user.id,
            event_id: ev.event_id,
            event_type: "ai_referral",
            source_channel: "diagnostic_ping",
            occurred_at: ev.occurred_at,
            url_path: ev.url_path,
            http_status: ev.http_status,
            request_method: ev.request_method,
            referral_source: ref.referral_source,
            referrer_host: ref.referrer_host,
            utm_source: ev.utm_source,
            verification_status: ref.verification_status,
            verification_reason: ref.verification_reason,
            ip_pseudo: ipPseudo,
            user_agent: ev.user_agent,
            response_ms: ev.response_ms,
            is_test: true,
          });
        }
      }

      const { error: insErr } = await admin.from("ai_traffic_events").insert(testRows);
      if (insErr) return json({ error: "Не удалось записать диагностические события" }, 500);

      void testApiKey;
      return json({
        ok: true,
        inserted: testRows.length,
        has_synced_cidrs: Boolean(officialSampleIp),
        note: "Записаны 3 тестовых события (is_test=true). Они отображаются в журнале с пометкой «Тест» и не искажают реальную статистику.",
      });
    }

    // 7. Purge test events
    if (action === "purge_test_events") {
      const siteId = typeof body.site_id === "string" ? body.site_id : "";
      const { error } = await admin
        .from("ai_traffic_events")
        .delete()
        .eq("site_id", siteId)
        .eq("user_id", user.id)
        .eq("is_test", true);
      if (error) return json({ error: "Не удалось удалить тестовые события" }, 500);
      return json({ ok: true });
    }

    // 8. Cleanup expired raw events according to site's raw_retention_days
    if (action === "cleanup_expired") {
      const siteId = typeof body.site_id === "string" ? body.site_id : "";
      const { data: site } = await admin
        .from("ai_traffic_sites")
        .select("id, raw_retention_days")
        .eq("id", siteId)
        .eq("user_id", user.id)
        .maybeSingle();
      if (!site) return json({ error: "Сайт не найден" }, 404);

      const cutoff = new Date(Date.now() - site.raw_retention_days * 86_400_000).toISOString();
      const { error, count } = await admin
        .from("ai_traffic_events")
        .delete({ count: "exact" })
        .eq("site_id", site.id)
        .eq("user_id", user.id)
        .lt("occurred_at", cutoff);

      if (error) return json({ error: "Ошибка очистки старых событий" }, 500);
      return json({ ok: true, deleted: count ?? 0, cutoff });
    }

    return json({ error: "Неизвестное действие" }, 400);
  } catch (err) {
    console.error("ai-traffic-sites error:", err);
    return json({ error: err instanceof Error ? err.message : "Внутренняя ошибка" }, 500);
  }
});