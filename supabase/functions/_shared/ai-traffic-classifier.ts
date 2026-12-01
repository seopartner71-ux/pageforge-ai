export type BotCategory =
  | "training"
  | "search_indexing"
  | "user_triggered_fetch"
  | "assistant"
  | "other";

export type VerificationStatus =
  | "verified"
  | "probable"
  | "unverified"
  | "suspicious";

export interface BotRule {
  code: string;
  display_name: string;
  vendor: string;
  bot_category: BotCategory;
  ua_patterns: string[];
  verification_method: "official_ip_ranges" | "ua_only";
  official_ip_cidrs: string[];
  rule_version: string;
}

export interface ClassifiedBot {
  event_type: "ai_bot";
  bot_code: string;
  bot_name: string;
  bot_vendor: string;
  bot_category: BotCategory;
  verification_status: VerificationStatus;
  verification_reason: string;
  rule_version: string;
}

export interface ClassifiedReferral {
  event_type: "ai_referral";
  referral_source: string;
  referral_key: string;
  referrer_host: string | null;
  verification_status: VerificationStatus;
  verification_reason: string;
}

const IPV4_RE = /^(\d{1,3})\.(\d{1,3})\.(\d{1,3})\.(\d{1,3})$/;

export function parseIpv4(ip: string): bigint | null {
  const m = IPV4_RE.exec(ip.trim());
  if (!m) return null;
  let acc = 0n;
  for (let i = 1; i <= 4; i++) {
    const part = Number(m[i]);
    if (!Number.isInteger(part) || part < 0 || part > 255) return null;
    acc = (acc << 8n) | BigInt(part);
  }
  return acc;
}

export function parseIpv6(ip: string): bigint | null {
  const raw = ip.trim().toLowerCase();
  if (!raw || !raw.includes(":")) return null;
  const zoneIdx = raw.indexOf("%");
  const clean = zoneIdx >= 0 ? raw.slice(0, zoneIdx) : raw;
  const halves = clean.split("::");
  if (halves.length > 2) return null;

  const parseSide = (side: string): number[] | null => {
    if (!side) return [];
    const parts = side.split(":");
    const groups: number[] = [];
    for (let i = 0; i < parts.length; i++) {
      const p = parts[i] ?? "";
      if (p.includes(".")) {
        if (i !== parts.length - 1) return null;
        const v4 = parseIpv4(p);
        if (v4 === null) return null;
        groups.push(Number((v4 >> 16n) & 0xffffn), Number(v4 & 0xffffn));
      } else {
        if (!/^[0-9a-f]{1,4}$/.test(p)) return null;
        groups.push(parseInt(p, 16));
      }
    }
    return groups;
  };

  const left = parseSide(halves[0] ?? "");
  const right = halves.length === 2 ? parseSide(halves[1] ?? "") : [];
  if (!left || !right) return null;

  let full: number[];
  if (halves.length === 2) {
    const missing = 8 - (left.length + right.length);
    if (missing < 1) return null;
    full = [...left, ...new Array<number>(missing).fill(0), ...right];
  } else {
    if (left.length !== 8) return null;
    full = left;
  }

  let acc = 0n;
  for (const g of full) {
    acc = (acc << 16n) | BigInt(g);
  }
  return acc;
}

export function ipMatchesCidr(ip: string, cidr: string): boolean {
  const trimmed = cidr.trim();
  const slash = trimmed.indexOf("/");
  const network = slash >= 0 ? trimmed.slice(0, slash) : trimmed;
  const prefixRaw = slash >= 0 ? trimmed.slice(slash + 1) : null;

  const v4Ip = parseIpv4(ip);
  const v4Net = parseIpv4(network);
  if (v4Ip !== null && v4Net !== null) {
    const prefix = prefixRaw === null ? 32 : Number(prefixRaw);
    if (!Number.isInteger(prefix) || prefix < 0 || prefix > 32) return false;
    if (prefix === 0) return true;
    const shift = BigInt(32 - prefix);
    return (v4Ip >> shift) === (v4Net >> shift);
  }

  const v6Ip = parseIpv6(ip);
  const v6Net = parseIpv6(network);
  if (v6Ip !== null && v6Net !== null) {
    const prefix = prefixRaw === null ? 128 : Number(prefixRaw);
    if (!Number.isInteger(prefix) || prefix < 0 || prefix > 128) return false;
    if (prefix === 0) return true;
    const shift = BigInt(128 - prefix);
    return (v6Ip >> shift) === (v6Net >> shift);
  }

  return false;
}

export function ipMatchesAnyCidr(ip: string, cidrs: string[]): boolean {
  if (!ip || cidrs.length === 0) return false;
  for (const cidr of cidrs) {
    if (ipMatchesCidr(ip, cidr)) return true;
  }
  return false;
}

export function isValidIp(ip: string | null | undefined): boolean {
  if (!ip) return false;
  return parseIpv4(ip) !== null || parseIpv6(ip) !== null;
}

export function classifyBot(
  userAgent: string | null | undefined,
  clientIp: string | null | undefined,
  rules: BotRule[],
): ClassifiedBot | null {
  const ua = (userAgent ?? "").trim();
  if (!ua) return null;
  const uaLower = ua.toLowerCase();

  for (const rule of rules) {
    const matched = rule.ua_patterns.some((pat) => {
      const p = pat.trim().toLowerCase();
      return p.length > 0 && uaLower.includes(p);
    });
    if (!matched) continue;

    if (rule.verification_method === "official_ip_ranges") {
      if (!rule.official_ip_cidrs || rule.official_ip_cidrs.length === 0) {
        return {
          event_type: "ai_bot",
          bot_code: rule.code,
          bot_name: rule.display_name,
          bot_vendor: rule.vendor,
          bot_category: rule.bot_category,
          verification_status: "unverified",
          verification_reason: "Официальные IP-диапазоны бота не синхронизированы в справочнике",
          rule_version: rule.rule_version,
        };
      }
      if (!isValidIp(clientIp)) {
        return {
          event_type: "ai_bot",
          bot_code: rule.code,
          bot_name: rule.display_name,
          bot_vendor: rule.vendor,
          bot_category: rule.bot_category,
          verification_status: "unverified",
          verification_reason: "IP-адрес не передан для сверки с официальными CIDR",
          rule_version: rule.rule_version,
        };
      }
      if (ipMatchesAnyCidr(clientIp!, rule.official_ip_cidrs)) {
        return {
          event_type: "ai_bot",
          bot_code: rule.code,
          bot_name: rule.display_name,
          bot_vendor: rule.vendor,
          bot_category: rule.bot_category,
          verification_status: "verified",
          verification_reason: "IP-адрес подтверждён по официальным диапазонам владельца бота",
          rule_version: rule.rule_version,
        };
      }
      return {
        event_type: "ai_bot",
        bot_code: rule.code,
        bot_name: rule.display_name,
        bot_vendor: rule.vendor,
        bot_category: rule.bot_category,
        verification_status: "suspicious",
        verification_reason: "User-Agent совпадает, но IP не входит в официальные диапазоны владельца",
        rule_version: rule.rule_version,
      };
    }

    return {
      event_type: "ai_bot",
      bot_code: rule.code,
      bot_name: rule.display_name,
      bot_vendor: rule.vendor,
      bot_category: rule.bot_category,
      verification_status: "probable",
      verification_reason: "Распознан по User-Agent; официальный список CIDR не публикуется",
      rule_version: rule.rule_version,
    };
  }

  return null;
}

const AI_REFERRER_HOSTS: Array<{
  match: (host: string, path: string) => boolean;
  key: string;
  label: string;
}> = [
  {
    match: (h) => h === "chatgpt.com" || h.endsWith(".chatgpt.com") || h === "chat.openai.com",
    key: "chatgpt",
    label: "ChatGPT",
  },
  {
    match: (h) => h === "perplexity.ai" || h.endsWith(".perplexity.ai"),
    key: "perplexity",
    label: "Perplexity",
  },
  {
    match: (h) => h === "claude.ai" || h.endsWith(".claude.ai"),
    key: "claude",
    label: "Claude",
  },
  {
    match: (h) => h === "gemini.google.com" || h === "bard.google.com",
    key: "gemini",
    label: "Google Gemini",
  },
  {
    match: (h) => h === "copilot.microsoft.com" || h === "edgeservices.bing.com",
    key: "copilot",
    label: "Microsoft Copilot",
  },
  {
    match: (h) => h === "deepseek.com" || h.endsWith(".deepseek.com"),
    key: "deepseek",
    label: "DeepSeek",
  },
  {
    match: (h) => h === "grok.com" || h.endsWith(".grok.com") || h === "x.ai" || h.endsWith(".x.ai"),
    key: "grok",
    label: "Grok",
  },
  {
    match: (h) => h === "you.com" || h.endsWith(".you.com"),
    key: "you",
    label: "You.com",
  },
  {
    match: (h, p) =>
      h === "alice.yandex.ru" ||
      ((h === "ya.ru" || h === "yandex.ru") &&
        (p.startsWith("/neuro") || p.startsWith("/alice") || p.includes("neuro"))),
    key: "yandex_ai",
    label: "Яндекс Нейро / Алиса",
  },
];

const AI_UTM_MAP: Array<{ needle: string; key: string; label: string }> = [
  { needle: "chatgpt", key: "chatgpt", label: "ChatGPT" },
  { needle: "openai", key: "chatgpt", label: "ChatGPT" },
  { needle: "perplexity", key: "perplexity", label: "Perplexity" },
  { needle: "claude", key: "claude", label: "Claude" },
  { needle: "gemini", key: "gemini", label: "Google Gemini" },
  { needle: "copilot", key: "copilot", label: "Microsoft Copilot" },
  { needle: "deepseek", key: "deepseek", label: "DeepSeek" },
  { needle: "grok", key: "grok", label: "Grok" },
  { needle: "alice", key: "yandex_ai", label: "Яндекс Нейро / Алиса" },
  { needle: "neuro", key: "yandex_ai", label: "Яндекс Нейро / Алиса" },
];

export function classifyAiReferral(
  referrer: string | null | undefined,
  utmSource: string | null | undefined,
): ClassifiedReferral | null {
  const ref = (referrer ?? "").trim();
  if (ref) {
    try {
      const parsed = new URL(ref.startsWith("http") ? ref : `https://${ref}`);
      const host = parsed.hostname.toLowerCase();
      const path = parsed.pathname.toLowerCase();
      for (const entry of AI_REFERRER_HOSTS) {
        if (entry.match(host, path)) {
          return {
            event_type: "ai_referral",
            referral_source: entry.label,
            referral_key: entry.key,
            referrer_host: host,
            verification_status: "probable",
            verification_reason: `Подтверждён Referer с домена ${host}`,
          };
        }
      }
    } catch {
      // ignore invalid referrer URL
    }
  }

  const utm = (utmSource ?? "").trim().toLowerCase();
  if (utm) {
    for (const item of AI_UTM_MAP) {
      if (utm.includes(item.needle)) {
        return {
          event_type: "ai_referral",
          referral_source: item.label,
          referral_key: item.key,
          referrer_host: null,
          verification_status: "unverified",
          verification_reason: `Определён по utm_source=${utm} без Referer`,
        };
      }
    }
  }

  return null;
}

export function normalizeUrlPath(raw: string | null | undefined): string {
  const s = (raw ?? "/").trim();
  if (!s) return "/";
  let path = s;
  if (/^https?:\/\//i.test(path)) {
    try {
      path = new URL(path).pathname || "/";
    } catch {
      path = "/";
    }
  }
  const qIdx = path.indexOf("?");
  if (qIdx >= 0) path = path.slice(0, qIdx);
  const hIdx = path.indexOf("#");
  if (hIdx >= 0) path = path.slice(0, hIdx);
  if (!path.startsWith("/")) path = `/${path}`;
  return path.slice(0, 500);
}

export function normalizeDomain(input: string): string {
  const cleaned = input.trim().toLowerCase();
  if (!cleaned) return "";
  try {
    const withProto = /^https?:\/\//.test(cleaned) ? cleaned : `https://${cleaned}`;
    const u = new URL(withProto);
    return u.hostname.replace(/^www\./, "");
  } catch {
    return cleaned.replace(/^https?:\/\//, "").replace(/^www\./, "").split("/")[0] ?? "";
  }
}

export async function sha256Hex(value: string): Promise<string> {
  const data = new TextEncoder().encode(value);
  const digest = await crypto.subtle.digest("SHA-256", data);
  return Array.from(new Uint8Array(digest))
    .map((b) => b.toString(16).padStart(2, "0"))
    .join("");
}

export async function hmacSha256Hex(secret: string, message: string): Promise<string> {
  const enc = new TextEncoder();
  const key = await crypto.subtle.importKey(
    "raw",
    enc.encode(secret),
    { name: "HMAC", hash: "SHA-256" },
    false,
    ["sign"],
  );
  const sig = await crypto.subtle.sign("HMAC", key, enc.encode(message));
  return Array.from(new Uint8Array(sig))
    .map((b) => b.toString(16).padStart(2, "0"))
    .join("");
}

export function constantTimeEqual(a: string, b: string): boolean {
  if (a.length !== b.length) return false;
  let diff = 0;
  for (let i = 0; i < a.length; i++) {
    diff |= a.charCodeAt(i) ^ b.charCodeAt(i);
  }
  return diff === 0;
}

export interface AggregateEventInput {
  occurred_at: string;
  event_type: "ai_bot" | "ai_referral";
  url_path: string;
  http_status: number | null;
  bot_code: string | null;
  bot_name: string | null;
  bot_vendor: string | null;
  bot_category: string | null;
  referral_source: string | null;
  verification_status: VerificationStatus;
  is_test: boolean;
}

export function buildBatchAggregates(events: AggregateEventInput[]) {
  const dailyMap = new Map<
    string,
    {
      stat_date: string;
      event_type: "ai_bot" | "ai_referral";
      actor_key: string;
      actor_name: string;
      actor_vendor: string | null;
      bot_category: string | null;
      verification_status: VerificationStatus;
      hits_total: number;
      status_2xx: number;
      status_3xx: number;
      status_403: number;
      status_404: number;
      status_5xx: number;
    }
  >();

  const pageMap = new Map<
    string,
    {
      stat_date: string;
      url_path: string;
      bot_hits: number;
      verified_bot_hits: number;
      suspicious_bot_hits: number;
      referral_hits: number;
      status_2xx: number;
      status_3xx: number;
      status_403: number;
      status_404: number;
      status_5xx: number;
      last_seen_at: string;
    }
  >();

  let realCount = 0;

  for (const ev of events) {
    if (ev.is_test) continue;
    realCount++;

    const statDate = ev.occurred_at.slice(0, 10);
    const actorKey =
      ev.event_type === "ai_bot"
        ? (ev.bot_code ?? "unknown_bot")
        : (ev.referral_source ?? "unknown_referral").toLowerCase().replace(/[^a-z0-9_]+/g, "_");
    const actorName =
      ev.event_type === "ai_bot"
        ? (ev.bot_name ?? "Неизвестный AI-бот")
        : (ev.referral_source ?? "Неизвестный AI-источник");

    const code = ev.http_status ?? 0;
    const is2xx = code >= 200 && code < 300 ? 1 : 0;
    const is3xx = code >= 300 && code < 400 ? 1 : 0;
    const is403 = code === 403 ? 1 : 0;
    const is404 = code === 404 ? 1 : 0;
    const is5xx = code >= 500 && code < 600 ? 1 : 0;

    const dKey = `${statDate}|${ev.event_type}|${actorKey}|${ev.verification_status}`;
    const existingDaily = dailyMap.get(dKey);
    if (existingDaily) {
      existingDaily.hits_total += 1;
      existingDaily.status_2xx += is2xx;
      existingDaily.status_3xx += is3xx;
      existingDaily.status_403 += is403;
      existingDaily.status_404 += is404;
      existingDaily.status_5xx += is5xx;
    } else {
      dailyMap.set(dKey, {
        stat_date: statDate,
        event_type: ev.event_type,
        actor_key: actorKey,
        actor_name: actorName,
        actor_vendor: ev.bot_vendor,
        bot_category: ev.bot_category,
        verification_status: ev.verification_status,
        hits_total: 1,
        status_2xx: is2xx,
        status_3xx: is3xx,
        status_403: is403,
        status_404: is404,
        status_5xx: is5xx,
      });
    }

    const pKey = `${statDate}|${ev.url_path}`;
    const existingPage = pageMap.get(pKey);
    const isBot = ev.event_type === "ai_bot";
    if (existingPage) {
      existingPage.bot_hits += isBot ? 1 : 0;
      existingPage.verified_bot_hits += isBot && ev.verification_status === "verified" ? 1 : 0;
      existingPage.suspicious_bot_hits += isBot && ev.verification_status === "suspicious" ? 1 : 0;
      existingPage.referral_hits += isBot ? 0 : 1;
      existingPage.status_2xx += is2xx;
      existingPage.status_3xx += is3xx;
      existingPage.status_403 += is403;
      existingPage.status_404 += is404;
      existingPage.status_5xx += is5xx;
      if (ev.occurred_at > existingPage.last_seen_at) {
        existingPage.last_seen_at = ev.occurred_at;
      }
    } else {
      pageMap.set(pKey, {
        stat_date: statDate,
        url_path: ev.url_path,
        bot_hits: isBot ? 1 : 0,
        verified_bot_hits: isBot && ev.verification_status === "verified" ? 1 : 0,
        suspicious_bot_hits: isBot && ev.verification_status === "suspicious" ? 1 : 0,
        referral_hits: isBot ? 0 : 1,
        status_2xx: is2xx,
        status_3xx: is3xx,
        status_403: is403,
        status_404: is404,
        status_5xx: is5xx,
        last_seen_at: ev.occurred_at,
      });
    }
  }

  return {
    realCount,
    daily: Array.from(dailyMap.values()),
    pages: Array.from(pageMap.values()),
  };
}