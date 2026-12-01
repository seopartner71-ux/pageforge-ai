import { createClient } from "npm:@supabase/supabase-js@2";
import { corsHeaders } from "npm:@supabase/supabase-js@2/cors";

import {
  buildBatchAggregates,
  classifyAiReferral,
  classifyBot,
  constantTimeEqual,
  hmacSha256Hex,
  isValidIp,
  normalizeDomain,
  normalizeUrlPath,
  sha256Hex,
  type AggregateEventInput,
  type BotRule,
} from "../_shared/ai-traffic-classifier.ts";

const MAX_BODY_BYTES = 524_288; // 512 KB per batch
const MAX_EVENTS_PER_BATCH = 200;
const SIGNATURE_WINDOW_SECONDS = 600; // +-10 minutes replay window

function buildCorsHeaders(req: Request): Record<string, string> {
  const origin = req.headers.get("Origin")?.trim() ?? "";
  if (origin && /^https?:\/\/[^/\s]+$/i.test(origin)) {
    return {
      ...corsHeaders,
      "Access-Control-Allow-Origin": origin,
      "Access-Control-Allow-Credentials": "true",
      "Vary": "Origin",
    };
  }
  return { ...corsHeaders };
}

function json(payload: unknown, status = 200, headers: Record<string, string> = corsHeaders) {
  return new Response(JSON.stringify(payload), {
    status,
    headers: { ...headers, "Content-Type": "application/json" },
  });
}

interface IncomingEvent {
  event_id?: unknown;
  occurred_at?: unknown;
  url_path?: unknown;
  http_status?: unknown;
  request_method?: unknown;
  user_agent?: unknown;
  client_ip?: unknown;
  referrer?: unknown;
  utm_source?: unknown;
  utm_medium?: unknown;
  utm_campaign?: unknown;
  response_ms?: unknown;
  session_id?: unknown;
  is_test?: unknown;
}

function safeTimestamp(val: unknown): string {
  if (typeof val === "string" || typeof val === "number") {
    const d = new Date(val);
    if (!Number.isNaN(d.getTime())) {
      const now = Date.now();
      // Clamp future timestamps > 15m and too old > 60d
      if (d.getTime() <= now + 15 * 60_000 && d.getTime() >= now - 60 * 86_400_000) {
        return d.toISOString();
      }
    }
  }
  return new Date().toISOString();
}

function safeString(val: unknown, maxLen: number): string | null {
  if (typeof val !== "string") return null;
  const trimmed = val.trim();
  return trimmed ? trimmed.slice(0, maxLen) : null;
}

function safeHttpStatus(val: unknown): number | null {
  const n = Number(val);
  if (!Number.isInteger(n) || n < 100 || n > 599) return null;
  return n;
}

function safeInt(val: unknown, min: number, max: number): number | null {
  const n = Number(val);
  if (!Number.isFinite(n)) return null;
  const rounded = Math.round(n);
  if (rounded < min || rounded > max) return null;
  return rounded;
}

Deno.serve(async (req) => {
  const reqCors = buildCorsHeaders(req);
  if (req.method === "OPTIONS") {
    return new Response("ok", { headers: reqCors });
  }
  if (req.method !== "POST") {
    return json({ error: "Method not allowed" }, 405, reqCors);
  }

  const supabaseUrl = Deno.env.get("SUPABASE_URL") ?? "";
  const serviceKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY") ?? "";
  if (!supabaseUrl || !serviceKey) {
    return json({ error: "Server configuration missing" }, 500, reqCors);
  }

  const rawBody = await req.text();
  if (rawBody.length === 0 || rawBody.length > MAX_BODY_BYTES) {
    return json({ error: "Payload empty or exceeds 512 KB limit" }, 413, reqCors);
  }

  let parsed: Record<string, unknown>;
  try {
    parsed = JSON.parse(rawBody);
  } catch {
    return json({ error: "Invalid JSON payload" }, 400, reqCors);
  }

  const admin = createClient(supabaseUrl, serviceKey);

  // Branch 1: Public JS Beacon (only human AI referrals, verified by public_token + Origin/Referer domain)
  const mode = typeof parsed.mode === "string" ? parsed.mode : "wp_batch";
  if (mode === "js_beacon") {
    const publicToken = safeString(parsed.public_token, 128);
    if (!publicToken) return json({ error: "Missing public_token" }, 401, reqCors);

    const { data: site, error: siteErr } = await admin
      .from("ai_traffic_sites")
      .select("id, user_id, domain, status, collect_js_referrals, monthly_event_limit, events_this_month, month_reset_at")
      .eq("public_token", publicToken)
      .maybeSingle();

    if (siteErr || !site) return json({ error: "Unknown site token" }, 401, reqCors);
    if (site.status !== "active" || !site.collect_js_referrals) {
      return json({ accepted: 0, skipped: "disabled" }, 200, reqCors);
    }

    const originHeader = req.headers.get("Origin") ?? req.headers.get("Referer") ?? "";
    const originDomain = normalizeDomain(originHeader);
    const siteDomain = normalizeDomain(site.domain);
    if (originDomain && siteDomain && originDomain !== siteDomain && !originDomain.endsWith(`.${siteDomain}`)) {
      return json({ error: "Origin domain mismatch" }, 403, reqCors);
    }

    const monthStart = new Date();
    monthStart.setUTCDate(1);
    monthStart.setUTCHours(0, 0, 0, 0);
    const effectiveUsed = new Date(site.month_reset_at) < monthStart ? 0 : site.events_this_month;
    if (effectiveUsed >= site.monthly_event_limit) {
      return json({ error: "Monthly event limit reached" }, 429, reqCors);
    }

    const referrer = safeString(parsed.referrer, 1000);
    const utmSource = safeString(parsed.utm_source, 120);
    const referral = classifyAiReferral(referrer, utmSource);
    if (!referral) {
      return json({ accepted: 0, skipped: "not_ai_referral" }, 200, reqCors);
    }

    const eventId = safeString(parsed.event_id, 120) ?? crypto.randomUUID();
    const occurredAt = safeTimestamp(parsed.occurred_at);
    const urlPath = normalizeUrlPath(safeString(parsed.url_path, 500));

    const row = {
      site_id: site.id,
      user_id: site.user_id,
      event_id: eventId,
      event_type: "ai_referral" as const,
      source_channel: "js_beacon" as const,
      occurred_at: occurredAt,
      url_path: urlPath,
      http_status: 200,
      request_method: "GET",
      referral_source: referral.referral_source,
      referrer_host: referral.referrer_host,
      utm_source: utmSource,
      utm_medium: safeString(parsed.utm_medium, 120),
      utm_campaign: safeString(parsed.utm_campaign, 160),
      verification_status: referral.verification_status,
      verification_reason: referral.verification_reason,
      user_agent: safeString(req.headers.get("User-Agent"), 512),
      session_id: safeString(parsed.session_id, 80),
      is_test: false,
    };

    const { data: inserted, error: insErr } = await admin
      .from("ai_traffic_events")
      .upsert([row], { onConflict: "site_id,event_id", ignoreDuplicates: true })
      .select("id");

    if (insErr) {
      console.error("js_beacon insert error:", insErr);
      return json({ error: "Failed to store event" }, 500, reqCors);
    }

    const accepted = inserted?.length ?? 0;
    if (accepted > 0) {
      const agg = buildBatchAggregates([
        {
          occurred_at: occurredAt,
          event_type: "ai_referral",
          url_path: urlPath,
          http_status: 200,
          bot_code: null,
          bot_name: null,
          bot_vendor: null,
          bot_category: null,
          referral_source: referral.referral_source,
          verification_status: referral.verification_status,
          is_test: false,
        },
      ]);
      await admin.rpc("ai_traffic_apply_batch_aggregates", {
        p_site_id: site.id,
        p_user_id: site.user_id,
        p_accepted_real: agg.realCount,
        p_plugin_version: null,
        p_daily: agg.daily,
        p_pages: agg.pages,
      });
    }

    return json({ ok: true, accepted, duplicate: accepted === 0 ? 1 : 0 }, 200, reqCors);
  }

  // Branch 2: Signed WordPress PHP batch ingest
  const apiKey = (req.headers.get("X-AITM-Key") ?? "").trim();
  const timestampRaw = (req.headers.get("X-AITM-Timestamp") ?? "").trim();
  const signature = (req.headers.get("X-AITM-Signature") ?? "").trim().toLowerCase();

  if (!apiKey || !timestampRaw || !signature) {
    return json({ error: "Missing authentication headers (X-AITM-Key, X-AITM-Timestamp, X-AITM-Signature)" }, 401, reqCors);
  }

  const tsNum = Number(timestampRaw);
  const nowSec = Math.floor(Date.now() / 1000);
  if (!Number.isFinite(tsNum) || Math.abs(nowSec - tsNum) > SIGNATURE_WINDOW_SECONDS) {
    return json({ error: "Request timestamp outside allowed ±10 min window" }, 401, reqCors);
  }

  const keyHash = await sha256Hex(apiKey);
  const { data: secretRow, error: secErr } = await admin
    .from("ai_traffic_site_secrets")
    .select("site_id, signing_secret, ip_salt")
    .eq("api_key_hash", keyHash)
    .maybeSingle();

  if (secErr || !secretRow) {
    return json({ error: "Invalid API key" }, 401, reqCors);
  }

  const expectedSig = await hmacSha256Hex(secretRow.signing_secret, `${timestampRaw}.${rawBody}`);
  if (!constantTimeEqual(expectedSig, signature)) {
    return json({ error: "Invalid HMAC signature" }, 401, reqCors);
  }

  const { data: site, error: siteErr } = await admin
    .from("ai_traffic_sites")
    .select("id, user_id, status, monthly_event_limit, events_this_month, month_reset_at")
    .eq("id", secretRow.site_id)
    .maybeSingle();

  if (siteErr || !site) {
    return json({ error: "Site not found" }, 404, reqCors);
  }
  if (site.status !== "active") {
    return json({ error: "Site collection is paused" }, 403, reqCors);
  }

  const batchId = safeString(parsed.batch_id, 120) ?? crypto.randomUUID();
  const pluginVersion = safeString(parsed.plugin_version, 40);
  const rawEvents = Array.isArray(parsed.events) ? (parsed.events as IncomingEvent[]) : [];

  // Allow empty heartbeat ping
  if (rawEvents.length === 0) {
    await admin
      .from("ai_traffic_sites")
      .update({
        last_heartbeat_at: new Date().toISOString(),
        ...(pluginVersion ? { plugin_version: pluginVersion } : {}),
        updated_at: new Date().toISOString(),
      })
      .eq("id", site.id);
    return json({ ok: true, heartbeat: true, accepted: 0 }, 200);
  }

  if (rawEvents.length > MAX_EVENTS_PER_BATCH) {
    return json({ error: `Batch exceeds maximum ${MAX_EVENTS_PER_BATCH} events` }, 400, reqCors);
  }

  // Monthly limit guard
  const monthStart = new Date();
  monthStart.setUTCDate(1);
  monthStart.setUTCHours(0, 0, 0, 0);
  const effectiveUsed = new Date(site.month_reset_at) < monthStart ? 0 : site.events_this_month;
  const remainingQuota = Math.max(0, site.monthly_event_limit - effectiveUsed);

  // Load active bot rules
  const { data: rulesData } = await admin
    .from("ai_traffic_bot_rules")
    .select("code, display_name, vendor, bot_category, ua_patterns, verification_method, official_ip_cidrs, rule_version")
    .eq("is_active", true);

  const rules: BotRule[] = (rulesData ?? []) as BotRule[];

  const rowsToInsert: Array<Record<string, unknown>> = [];
  const aggCandidates = new Map<string, AggregateEventInput>();
  let rejectedCount = 0;
  let realQuotaCount = 0;

  for (const item of rawEvents) {
    if (!item || typeof item !== "object") {
      rejectedCount++;
      continue;
    }

    const ua = safeString(item.user_agent, 512);
    const rawIp = safeString(item.client_ip, 64);
    const referrer = safeString(item.referrer, 1000);
    const utmSource = safeString(item.utm_source, 120);
    const isTest = item.is_test === true;

    // Classify strictly deterministically: AI bot first (ChatGPT-User / Perplexity-User are NEVER human referrals)
    const botMatch = classifyBot(ua, rawIp, rules);
    const referralMatch = botMatch ? null : classifyAiReferral(referrer, utmSource);

    if (!botMatch && !referralMatch) {
      rejectedCount++;
      continue;
    }

    if (!isTest) {
      if (realQuotaCount >= remainingQuota) {
        rejectedCount++;
        continue;
      }
      realQuotaCount++;
    }

    const eventId = safeString(item.event_id, 120) ?? crypto.randomUUID();
    const occurredAt = safeTimestamp(item.occurred_at);
    const urlPath = normalizeUrlPath(safeString(item.url_path, 500));
    const httpStatus = safeHttpStatus(item.http_status);
    const method = (safeString(item.request_method, 10) ?? "GET").toUpperCase();
    const ipPseudo = isValidIp(rawIp)
      ? (await hmacSha256Hex(secretRow.ip_salt, rawIp!)).slice(0, 20)
      : null;

    if (botMatch) {
      rowsToInsert.push({
        site_id: site.id,
        user_id: site.user_id,
        event_id: eventId,
        event_type: "ai_bot",
        source_channel: isTest ? "diagnostic_ping" : "wordpress_php",
        occurred_at: occurredAt,
        url_path: urlPath,
        http_status: httpStatus,
        request_method: method,
        bot_code: botMatch.bot_code,
        bot_name: botMatch.bot_name,
        bot_vendor: botMatch.bot_vendor,
        bot_category: botMatch.bot_category,
        verification_status: botMatch.verification_status,
        verification_reason: botMatch.verification_reason,
        rule_version: botMatch.rule_version,
        ip_pseudo: ipPseudo,
        user_agent: ua,
        response_ms: safeInt(item.response_ms, 0, 120_000),
        session_id: safeString(item.session_id, 80),
        is_test: isTest,
      });
      aggCandidates.set(eventId, {
        occurred_at: occurredAt,
        event_type: "ai_bot",
        url_path: urlPath,
        http_status: httpStatus,
        bot_code: botMatch.bot_code,
        bot_name: botMatch.bot_name,
        bot_vendor: botMatch.bot_vendor,
        bot_category: botMatch.bot_category,
        referral_source: null,
        verification_status: botMatch.verification_status,
        is_test: isTest,
      });
    } else if (referralMatch) {
      rowsToInsert.push({
        site_id: site.id,
        user_id: site.user_id,
        event_id: eventId,
        event_type: "ai_referral",
        source_channel: isTest ? "diagnostic_ping" : "wordpress_php",
        occurred_at: occurredAt,
        url_path: urlPath,
        http_status: httpStatus,
        request_method: method,
        referral_source: referralMatch.referral_source,
        referrer_host: referralMatch.referrer_host,
        utm_source: utmSource,
        utm_medium: safeString(item.utm_medium, 120),
        utm_campaign: safeString(item.utm_campaign, 160),
        verification_status: referralMatch.verification_status,
        verification_reason: referralMatch.verification_reason,
        ip_pseudo: ipPseudo,
        user_agent: ua,
        response_ms: safeInt(item.response_ms, 0, 120_000),
        session_id: safeString(item.session_id, 80),
        is_test: isTest,
      });
      aggCandidates.set(eventId, {
        occurred_at: occurredAt,
        event_type: "ai_referral",
        url_path: urlPath,
        http_status: httpStatus,
        bot_code: null,
        bot_name: null,
        bot_vendor: null,
        bot_category: null,
        referral_source: referralMatch.referral_source,
        verification_status: referralMatch.verification_status,
        is_test: isTest,
      });
    }
  }

  let insertedEventIds: string[] = [];
  if (rowsToInsert.length > 0) {
    const { data: inserted, error: insErr } = await admin
      .from("ai_traffic_events")
      .upsert(rowsToInsert, { onConflict: "site_id,event_id", ignoreDuplicates: true })
      .select("event_id");

    if (insErr) {
      console.error("Batch insert error:", insErr);
      return json({ error: "Failed to persist events" }, 500, reqCors);
    }
    insertedEventIds = (inserted ?? []).map((r) => String(r.event_id));
  }

  const acceptedCount = insertedEventIds.length;
  const duplicateCount = Math.max(0, rowsToInsert.length - acceptedCount);

  // Only aggregate newly inserted non-test events
  const newlyAcceptedForAgg: AggregateEventInput[] = [];
  for (const eid of insertedEventIds) {
    const c = aggCandidates.get(eid);
    if (c) newlyAcceptedForAgg.push(c);
  }
  const agg = buildBatchAggregates(newlyAcceptedForAgg);

  await admin.rpc("ai_traffic_apply_batch_aggregates", {
    p_site_id: site.id,
    p_user_id: site.user_id,
    p_accepted_real: agg.realCount,
    p_plugin_version: pluginVersion,
    p_daily: agg.daily,
    p_pages: agg.pages,
  });

  await admin
    .from("ai_traffic_ingest_batches")
    .upsert(
      [
        {
          site_id: site.id,
          user_id: site.user_id,
          batch_id: batchId,
          source_channel: "wordpress_php",
          received_count: rawEvents.length,
          accepted_count: acceptedCount,
          duplicate_count: duplicateCount,
          rejected_count: rejectedCount,
          plugin_version: pluginVersion,
        },
      ],
      { onConflict: "site_id,batch_id", ignoreDuplicates: true },
    );

  return json({
    ok: true,
    batch_id: batchId,
    received: rawEvents.length,
    accepted: acceptedCount,
    duplicates: duplicateCount,
    rejected: rejectedCount,
    quota_remaining: Math.max(0, remainingQuota - agg.realCount),
  }, 200, reqCors);
});