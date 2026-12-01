import { describe, expect, it } from 'vitest';
import {
  buildBatchAggregates,
  classifyAiReferral,
  classifyBot,
  ipMatchesCidr,
  normalizeDomain,
  normalizeUrlPath,
  type BotRule,
} from '../../../supabase/functions/_shared/ai-traffic-classifier';
import { buildZipArchive } from './zipBuilder';
import { generateWpPluginPhp } from './wpPluginGenerator';

const SAMPLE_RULES: BotRule[] = [
  {
    code: 'gptbot',
    display_name: 'GPTBot',
    vendor: 'OpenAI',
    bot_category: 'training',
    ua_patterns: ['GPTBot'],
    verification_method: 'official_ip_ranges',
    official_ip_cidrs: ['20.171.207.0/24', '2603:1030:20e::/48'],
    rule_version: '2026-12-01',
  },
  {
    code: 'chatgpt_user',
    display_name: 'ChatGPT-User',
    vendor: 'OpenAI',
    bot_category: 'user_triggered_fetch',
    ua_patterns: ['ChatGPT-User'],
    verification_method: 'official_ip_ranges',
    official_ip_cidrs: ['23.98.142.176/28'],
    rule_version: '2026-12-01',
  },
  {
    code: 'perplexity_user',
    display_name: 'Perplexity-User',
    vendor: 'Perplexity',
    bot_category: 'user_triggered_fetch',
    ua_patterns: ['Perplexity-User'],
    verification_method: 'official_ip_ranges',
    official_ip_cidrs: [],
    rule_version: '1.0',
  },
  {
    code: 'claudebot',
    display_name: 'ClaudeBot',
    vendor: 'Anthropic',
    bot_category: 'training',
    ua_patterns: ['ClaudeBot'],
    verification_method: 'ua_only',
    official_ip_cidrs: [],
    rule_version: '1.0',
  },
];

describe('AI Traffic Monitor — CIDR & Bot classification rules', () => {
  it('matches IPv4 and IPv6 CIDRs accurately', () => {
    expect(ipMatchesCidr('20.171.207.44', '20.171.207.0/24')).toBe(true);
    expect(ipMatchesCidr('20.171.208.1', '20.171.207.0/24')).toBe(false);
    expect(ipMatchesCidr('2603:1030:20e::15', '2603:1030:20e::/48')).toBe(true);
    expect(ipMatchesCidr('2603:1030:20f::15', '2603:1030:20e::/48')).toBe(false);
  });

  it('assigns verified ONLY when client IP falls inside official CIDR', () => {
    const ok = classifyBot('Mozilla/5.0 (compatible; GPTBot/1.2)', '20.171.207.12', SAMPLE_RULES);
    expect(ok?.verification_status).toBe('verified');

    const spoof = classifyBot('Mozilla/5.0 (compatible; GPTBot/1.2)', '198.51.100.7', SAMPLE_RULES);
    expect(spoof?.verification_status).toBe('suspicious');

    const noIp = classifyBot('Mozilla/5.0 (compatible; GPTBot/1.2)', null, SAMPLE_RULES);
    expect(noIp?.verification_status).toBe('unverified');
  });

  it('never assigns verified for ua_only bots or unsynced CIDR lists', () => {
    const claude = classifyBot('ClaudeBot/1.0', '1.2.3.4', SAMPLE_RULES);
    expect(claude?.verification_status).toBe('probable');

    const pplxUnsynced = classifyBot('Perplexity-User/1.0', '1.2.3.4', SAMPLE_RULES);
    expect(pplxUnsynced?.verification_status).toBe('unverified');
  });

  it('classifies ChatGPT-User as ai_bot (user_triggered_fetch), never human ai_referral', () => {
    const res = classifyBot('Mozilla/5.0 AppleWebKit/537.36; ChatGPT-User/1.0', '23.98.142.180', SAMPLE_RULES);
    expect(res?.event_type).toBe('ai_bot');
    expect(res?.bot_category).toBe('user_triggered_fetch');
    expect(res?.verification_status).toBe('verified');
  });

  it('classifies human AI referrals by Referer (probable) and UTM-only (unverified)', () => {
    const ref = classifyAiReferral('https://chatgpt.com/c/123', null);
    expect(ref?.event_type).toBe('ai_referral');
    expect(ref?.referral_source).toBe('ChatGPT');
    expect(ref?.verification_status).toBe('probable');

    const utmOnly = classifyAiReferral(null, 'perplexity');
    expect(utmOnly?.referral_source).toBe('Perplexity');
    expect(utmOnly?.verification_status).toBe('unverified');

    const grokXai = classifyAiReferral('https://grok.x.ai/', null);
    expect(grokXai?.referral_source).toBe('Grok');
    expect(grokXai?.verification_status).toBe('probable');

    const regular = classifyAiReferral('https://google.com/', 'google');
    expect(regular).toBeNull();
  });

  it('excludes is_test events from daily and page aggregates', () => {
    const agg = buildBatchAggregates([
      {
        occurred_at: '2026-12-01T10:00:00Z',
        event_type: 'ai_bot',
        url_path: '/test',
        http_status: 200,
        bot_code: 'gptbot',
        bot_name: 'GPTBot',
        bot_vendor: 'OpenAI',
        bot_category: 'training',
        referral_source: null,
        verification_status: 'verified',
        is_test: true,
      },
      {
        occurred_at: '2026-12-01T11:00:00Z',
        event_type: 'ai_bot',
        url_path: '/services/',
        http_status: 403,
        bot_code: 'gptbot',
        bot_name: 'GPTBot',
        bot_vendor: 'OpenAI',
        bot_category: 'training',
        referral_source: null,
        verification_status: 'verified',
        is_test: false,
      },
    ]);

    expect(agg.realCount).toBe(1);
    expect(agg.daily).toHaveLength(1);
    expect(agg.daily[0]?.status_403).toBe(1);
    expect(agg.pages).toHaveLength(1);
    expect(agg.pages[0]?.url_path).toBe('/services/');
  });

  it('normalizes domains and URL paths cleanly', () => {
    expect(normalizeDomain('https://www.Example.RU/blog/post')).toBe('example.ru');
    expect(normalizeUrlPath('https://example.ru/catalog/item?utm_source=chatgpt#top')).toBe('/catalog/item');
  });

  it('generates a valid PKZIP archive for the WordPress plugin', () => {
    const php = generateWpPluginPhp({
      ingestUrl: 'https://example.supabase.co/functions/v1/ai-traffic-ingest',
      domain: 'example.ru',
      publicToken: 'aitm_pub_12345',
    });
    expect(php).toContain('Plugin Name: AI Traffic Monitor');
    expect(php).toContain('hash_hmac');
    expect(php).not.toContain('type:"application/json"');
    expect(php).toContain('type:"text/plain"');
    expect(php).toContain("register_rest_route('aitm/v1', '/hit'");

    const zip = buildZipArchive([
      { path: 'ai-traffic-monitor/ai-traffic-monitor.php', content: php },
    ]);
    // Standard PKZIP local file header signature PK\x03\x04
    expect(zip[0]).toBe(0x50);
    expect(zip[1]).toBe(0x4b);
    expect(zip[2]).toBe(0x03);
    expect(zip[3]).toBe(0x04);
  });
});