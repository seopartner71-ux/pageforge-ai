import { corsHeaders } from 'npm:@supabase/supabase-js@2/cors';
import { classifySerperError } from './providerError.ts';

const BLOCKED_DOMAINS = [
  "facebook.com", "fb.com", "vk.com", "vkontakte.ru",
  "instagram.com", "twitter.com", "x.com", "pinterest.com",
  "youtube.com", "youtu.be", "tiktok.com", "linkedin.com",
  "reddit.com", "t.me", "telegram.me", "ok.ru",
  "wikipedia.org", "wikimedia.org",
];

function isBlocked(url: string): boolean {
  try {
    const host = new URL(url).hostname.replace(/^www\./, "");
    return BLOCKED_DOMAINS.some((d) => host === d || host.endsWith("." + d));
  } catch {
    return true;
  }
}

function extractDomain(url: string): string {
  try {
    return new URL(url).hostname.replace(/^www\./, "");
  } catch {
    return "";
  }
}

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") {
    return new Response("ok", { headers: corsHeaders });
  }

  try {
    const { url, query, region } = await req.json();
    const serperKey = Deno.env.get("SERPER_API_KEY");
    if (!serperKey) {
      return new Response(JSON.stringify({ error: "SERPER_API_KEY not configured" }), {
        status: 500, headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }

    // Determine search query: use provided query, or extract from URL
    let searchQuery = query?.trim();
    if (!searchQuery && url) {
      try {
        const jinaRes = await fetch(`https://r.jina.ai/${url}`, {
          headers: { Accept: "text/plain" },
        });
        const text = await jinaRes.text();
        const titleMatch = text.match(/^Title:\s*(.+)/m);
        searchQuery = titleMatch?.[1]?.trim() || extractDomain(url);
      } catch {
        searchQuery = extractDomain(url);
      }
    }

    if (!searchQuery) {
      return new Response(JSON.stringify({ error: "No URL or query provided" }), {
        status: 400, headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }

    const sourceDomain = url ? extractDomain(url) : "";

    // Build Serper request with optional location
    const serperBody: any = { q: searchQuery, num: 20, gl: "ru", hl: "ru" };
    if (region?.trim()) {
      serperBody.location = `${region.trim()}, Russia`;
    }

    // Call Serper.dev
    const serperRes = await fetch("https://google.serper.dev/search", {
      method: "POST",
      headers: {
        "X-API-KEY": serperKey,
        "Content-Type": "application/json",
      },
      body: JSON.stringify(serperBody),
    });

    if (!serperRes.ok) {
      const errText = await serperRes.text();
      const failure = classifySerperError(serperRes.status, errText);
      return new Response(JSON.stringify(failure.payload), {
        status: failure.status, headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }

    const serperData = await serperRes.json();
    const organic = serperData.organic || [];

    // Filter: remove blocked domains, ads, and the source domain itself
    const competitors: { url: string; title: string; domain: string }[] = [];
    const seenDomains = new Set<string>();
    if (sourceDomain) seenDomains.add(sourceDomain);

    for (const item of organic) {
      if (competitors.length >= 10) break;
      const itemUrl = item.link || item.url;
      if (!itemUrl) continue;
      if (isBlocked(itemUrl)) continue;

      const domain = extractDomain(itemUrl);
      if (!domain || seenDomains.has(domain)) continue;
      seenDomains.add(domain);

      competitors.push({
        url: itemUrl,
        title: item.title || domain,
        domain,
      });
    }

    return new Response(JSON.stringify({ query: searchQuery, competitors }), {
      headers: { ...corsHeaders, "Content-Type": "application/json" },
    });
  } catch (err) {
    return new Response(JSON.stringify({ error: err instanceof Error ? err.message : 'Competitor search failed' }), {
      status: 500, headers: { ...corsHeaders, "Content-Type": "application/json" },
    });
  }
});
