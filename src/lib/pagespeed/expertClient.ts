import { supabase } from '@/integrations/supabase/client';
import { analyzeSiteSpeed, type PageCheck, type ExpertReport } from './batch';

export async function requestSpeedExpert(pages: PageCheck[], signal: AbortSignal): Promise<ExpertReport> {
  const site = analyzeSiteSpeed(pages);
  const { data: { session } } = await supabase.auth.getSession();
  if (!session) throw new Error('Войдите в аккаунт');
  const response = await fetch(`${import.meta.env.VITE_SUPABASE_URL}/functions/v1/pagespeed-expert`, {
    method: 'POST', signal,
    headers: { Authorization: `Bearer ${session.access_token}`, apikey: import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY, 'Content-Type': 'application/json' },
    body: JSON.stringify({
      requestedCount: pages.length,
      pages: pages.map(p => ({ url: p.url, status: p.status, errors: p.errors, checkedAt: p.checkedAt,
        mobile: p.results.mobile && { score: p.results.mobile.score, lcp: p.results.mobile.lcp, tbt: p.results.mobile.tbt, cls: p.results.mobile.cls, crux: p.results.mobile.crux },
        desktop: p.results.desktop && { score: p.results.desktop.score, lcp: p.results.desktop.lcp, tbt: p.results.desktop.tbt, cls: p.results.desktop.cls, crux: p.results.desktop.crux },
      })),
      issues: site.issues.map(i => ({ id: i.id, title: i.title, priority: i.priority, why: i.why, steps: i.steps, acceptance: i.acceptance, pages: i.pages })),
    }),
  });
  if (!response.ok) {
    const data = await response.json().catch(() => ({}));
    throw new Error(data.error ?? `ИИ-разбор недоступен (${response.status})`);
  }
  if (!response.body) throw new Error('Пустой ответ ИИ');
  const reader = response.body.getReader();
  const decoder = new TextDecoder();
  let buffer = '';
  let report: ExpertReport | undefined;
  try {
    for (;;) {
      const { done, value } = await reader.read();
      if (done) break;
      buffer += decoder.decode(value, { stream: true });
      const events = buffer.split('\n\n');
      buffer = events.pop() ?? '';
      for (const event of events) {
        const line = event.split('\n').find(l => l.startsWith('data: '));
        if (!line) continue;
        const data = JSON.parse(line.slice(6));
        if (data.type === 'error') throw new Error(data.error);
        if (data.type === 'report') report = data.report;
      }
    }
  } finally { await reader.cancel().catch(() => {}); reader.releaseLock(); }
  if (!report) throw new Error('ИИ не вернул законченный отчёт');
  return report;
}