import { createClient } from 'npm:@supabase/supabase-js@2';
import { corsHeaders } from 'npm:@supabase/supabase-js@2/cors';
import { z } from 'npm:zod@3';
import { PLATFORMS, MAX_MODEL_COST, CHECK_TIMEOUT_MS, normalizeQueries, normalizeEvidence, buildBrowserTask, EVIDENCE_SCHEMA, type Platform } from '../_shared/browser-visibility.ts';

const Body = z.discriminatedUnion('action', [
  z.object({ action: z.literal('list'), project_id: z.string().uuid() }),
  z.object({ action: z.literal('start'), project_id: z.string().uuid(), queries: z.array(z.string().min(2).max(1000)).min(1).max(20), platforms: z.array(z.enum(['chatgpt','gemini','perplexity'])).min(1).max(3), consent: z.literal(true) }),
  z.object({ action: z.literal('sync'), batch_id: z.string().uuid() }),
  z.object({ action: z.literal('cancel'), batch_id: z.string().uuid() }),
  z.object({ action: z.literal('file'), check_id: z.string().uuid(), path: z.string().min(1).max(500) }),
]);
const json = (data: unknown, status = 200) => new Response(JSON.stringify(data), { status, headers: { ...corsHeaders, 'Content-Type': 'application/json' } });
const GATEWAY = 'https://connector-gateway.lovable.dev/udc_browser_use_3';
class ProviderError extends Error { constructor(public status: number, public details: string) { super(`Browser Use [${status}]: ${details.slice(0, 500)}`); } }
async function provider(path: string, method = 'GET', body?: unknown) {
  const key = Deno.env.get('UDC_BROWSER_USE_3_API_KEY');
  const gatewayKey = Deno.env.get('LOVABLE_API_KEY');
  if (!key || !gatewayKey) throw new ProviderError(503, 'Browser Use не подключён');
  const res = await fetch(`${GATEWAY}${path}`, { method, headers: { Authorization: `Bearer ${gatewayKey}`, 'X-Connection-Api-Key': key, 'Content-Type': 'application/json' }, ...(body ? { body: JSON.stringify(body) } : {}), signal: AbortSignal.timeout(25000) });
  if (!res.ok) throw new ProviderError(res.status, (await res.text()).slice(0, 2000));
  return await res.json();
}
async function stopSession(runId: string | null) {
  if (!runId) return;
  // V4 agent session IDs differ from browser IDs. Resolve the browser through the
  // provider's agentSessionId filter; never return or persist live-view credentials.
  const run = await provider(`/runs/${runId}`);
  const sessionId = z.string().uuid().parse(run.sessionId);
  const browsers = await provider(`/browsers?agentSessionId=${sessionId}&pageSize=100`);
  const browserIds = (browsers.items || []).filter((item: { status?: string }) => item.status !== 'stopped').map((item: { id?: string }) => z.string().uuid().parse(item.id));
  for (const browserId of browserIds) await provider(`/browsers/${browserId}`, 'PATCH', { action: 'stop' });
}
function message(error: unknown) { return error instanceof Error ? error.message : String(error); }

Deno.serve(async req => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: corsHeaders });
  if (req.method !== 'POST') return json({ error: 'Method not allowed' }, 405);
  try {
    const url = Deno.env.get('SUPABASE_URL');
    const anon = Deno.env.get('SUPABASE_ANON_KEY');
    const service = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY');
    if (!url || !anon || !service) return json({ error: 'Сервис временно недоступен' }, 503);
    const auth = req.headers.get('Authorization') || '';
    if (!auth.startsWith('Bearer ')) return json({ error: 'Войдите в аккаунт' }, 401);
    const client = createClient(url, anon, { global: { headers: { Authorization: auth } } });
    const { data: { user }, error: authError } = await client.auth.getUser();
    if (authError || !user) return json({ error: 'Войдите в аккаунт' }, 401);
    const admin = createClient(url, service);
    const { data: role, error: roleError } = await admin.from('user_roles').select('role').eq('user_id', user.id).eq('role', 'admin').maybeSingle();
    if (roleError) throw roleError;
    const isAdmin = !!role;
    const { data: profile } = await admin.from('profiles').select('is_approved').eq('user_id', user.id).maybeSingle();
    if (!profile?.is_approved && !isAdmin) return json({ error: 'Дождитесь одобрения аккаунта' }, 403);
    const parsed = Body.safeParse(await req.json().catch(() => null));
    if (!parsed.success) return json({ error: 'Некорректные параметры', details: parsed.error.flatten() }, 400);
    const b = parsed.data;
    const connected = !!Deno.env.get('UDC_BROWSER_USE_3_API_KEY') && !!Deno.env.get('LOVABLE_API_KEY');
    if (b.action === 'file') {
      const { data: check } = await admin.from('radar_browser_checks').select('provider_workspace_id,evidence_files').eq('id', b.check_id).eq('user_id', user.id).maybeSingle();
      if (!check?.provider_workspace_id) return json({ error: 'Доказательство не найдено' }, 404);
      const saved = Array.isArray(check.evidence_files) ? check.evidence_files : [];
      if (!saved.some((v: { path?: string }) => v?.path === b.path)) return json({ error: 'Файл не найден' }, 404);
      const result = await provider(`/workspaces/${check.provider_workspace_id}/files?includeUrls=true&limit=100`);
      const file = result.files?.find((v: { path?: string }) => v.path === b.path);
      if (!file?.url || file.size > 500000) return json({ error: 'Скриншот недоступен или превышает 500 КБ' }, 422);
      const fileUrl = new URL(file.url);
      // Never fetch client-supplied URLs or arbitrary agent-generated URLs. Only a provider-signed workspace URL.
      if (fileUrl.protocol !== 'https:' || fileUrl.username || fileUrl.password || fileUrl.port || !(/\.amazonaws\.com$|\.browser-use\.com$|\.browser-use\.tools$|\.r2\.cloudflarestorage\.com$/.test(fileUrl.hostname))) return json({ error: 'Недопустимый адрес файла' }, 422);
      const download = await fetch(file.url, { signal: AbortSignal.timeout(15000), redirect: 'error' });
      if (!download.ok) return json({ error: 'Не удалось получить скриншот' }, 502);
      const type = download.headers.get('Content-Type') || '';
      if (!/^image\/(png|jpeg|webp)/.test(type)) return json({ error: 'Файл не является изображением' }, 422);
      const reader = download.body?.getReader();
      if (!reader) return json({ error: 'Пустой файл' }, 422);
      const chunks: Uint8Array[] = []; let size = 0;
      while (true) { const { done, value } = await reader.read(); if (done) break; size += value.length; if (size > 500000) { await reader.cancel(); return json({ error: 'Скриншот превышает 500 КБ' }, 422); } chunks.push(value); }
      const bytes = new Uint8Array(size); let offset = 0;
      for (const chunk of chunks) { bytes.set(chunk, offset); offset += chunk.length; }
      let binary = ''; for (const byte of bytes) binary += String.fromCharCode(byte);
      return json({ data_url: `data:${type.split(';')[0]};base64,${btoa(binary)}` });
    }
    const projectId = 'project_id' in b ? b.project_id : null;
    let project: { id: string; user_id: string; brand_name: string; domain: string; language: string } | null = null;
    if (projectId) {
      const { data, error } = await admin.from('radar_projects').select('id,user_id,brand_name,domain,language').eq('id', projectId).eq('user_id', user.id).maybeSingle();
      if (error) throw error;
      if (!data) return json({ error: 'Проект не найден или принадлежит другому пользователю' }, 404);
      project = data;
    }
    async function history(id: string) {
      const { data: batches, error } = await admin.from('radar_browser_batches').select('*').eq('project_id', id).eq('user_id', user.id).order('created_at', { ascending: false }).limit(10);
      if (error) throw error;
      const ids = (batches || []).map(v => v.id);
      const { data: checks, error: checksError } = ids.length ? await admin.from('radar_browser_checks').select('*').in('batch_id', ids).eq('user_id', user.id).order('sequence') : { data: [], error: null };
      if (checksError) throw checksError;
      return { batches: batches || [], checks: checks || [], can_start: isAdmin, connected };
    }
    if (b.action === 'list' && project) return json(await history(project.id));
    if (b.action === 'start' && project) {
      if (!isAdmin) return json({ error: 'Пилот пока доступен только администратору' }, 403);
      if (!connected) return json({ error: 'Подключите Browser Use' }, 503);
      const queries = normalizeQueries(b.queries);
      const platforms = [...new Set(b.platforms)];
      const { data: batch, error } = await admin.from('radar_browser_batches').insert({ user_id: user.id, project_id: project.id, max_cost_per_check: MAX_MODEL_COST }).select().single();
      if (error) return json({ error: error.code === '23505' ? 'Уже есть незавершённая проверка. Завершите или остановите её.' : error.message }, 409);
      const { error: insertError } = await admin.from('radar_browser_checks').insert(queries.flatMap((query, i) => platforms.map((platform, j) => ({ batch_id: batch.id, user_id: user.id, platform, query_text: query, sequence: i * platforms.length + j }))));
      if (insertError) { await admin.from('radar_browser_batches').update({ status: 'failed', error_message: insertError.message, completed_at: new Date().toISOString() }).eq('id', batch.id); throw insertError; }
      return json(await history(project.id));
    }
    if (b.action !== 'sync' && b.action !== 'cancel') return json({ error: 'Недопустимое действие' }, 400);
    const { data: batch, error: batchError } = await admin.from('radar_browser_batches').select('*').eq('id', b.batch_id).eq('user_id', user.id).maybeSingle();
    if (batchError) throw batchError;
    if (!batch) return json({ error: 'Проверка не найдена' }, 404);
    const { data: p } = await admin.from('radar_projects').select('id,user_id,brand_name,domain,language').eq('id', batch.project_id).eq('user_id', user.id).maybeSingle();
    if (!p) return json({ error: 'Проект не найден' }, 404);
    project = p;
    if (b.action === 'cancel') {
      const { data: pending } = await admin.from('radar_browser_checks').select('*').eq('batch_id', batch.id).in('status', ['queued','starting','running','uncertain']);
      // Stop remotely first: never mark a paid task cancelled while it is still running.
      for (const c of pending || []) {
        if (c.provider_run_id) await provider(`/runs/${c.provider_run_id}/cancel`, 'POST');
        await stopSession(c.provider_run_id);
      }
      if (pending?.some(c => c.status === 'uncertain' && !c.provider_run_id)) return json({ error: 'Статус отправки неизвестен: сначала остановите возможную задачу в кабинете Browser Use; повторный платный запуск заблокирован.' }, 409);
      const { error } = await admin.from('radar_browser_batches').update({ status: 'cancelled', completed_at: new Date().toISOString() }).eq('id', batch.id);
      if (error) throw error;
      const { error: ce } = await admin.from('radar_browser_checks').update({ status: 'cancelled', checked_at: new Date().toISOString() }).eq('batch_id', batch.id).in('status', ['queued','starting','running']);
      if (ce) throw ce;
      return json(await history(project.id));
    }
    if (!isAdmin) return json({ error: 'Пилот пока доступен только администратору' }, 403);
    if (!['queued','running'].includes(batch.status)) return json(await history(project.id));
    const { data: active, error: activeError } = await admin.from('radar_browser_checks').select('*').eq('batch_id', batch.id).in('status', ['starting','running','uncertain']).maybeSingle();
    if (activeError) throw activeError;
    if (active?.status === 'uncertain') return json(await history(project.id));
    if (active?.status === 'starting') {
      if (Date.now() - new Date(active.started_at).getTime() > 60000) await admin.from('radar_browser_checks').update({ status: 'uncertain', error_message: 'Ответ на отправку не получен. Автоповтор запрещён во избежание двойной оплаты.' }).eq('id', active.id).eq('status', 'starting');
      return json(await history(project.id));
    }
    if (active?.provider_run_id) {
      const state = await provider(`/runs/${active.provider_run_id}/status`);
      if (!['completed','failed','cancelled'].includes(state.status)) {
        if (Date.now() - new Date(active.started_at).getTime() > CHECK_TIMEOUT_MS) {
          await provider(`/runs/${active.provider_run_id}/cancel`, 'POST');
          await stopSession(active.provider_run_id);
          const { error } = await admin.from('radar_browser_checks').update({ status: 'failed', checked_at: new Date().toISOString(), error_message: 'Превышено время ожидания (10 минут); задача остановлена.' }).eq('id', active.id).eq('status', 'running');
          if (error) throw error;
        }
        return json(await history(project.id));
      }
      const run = await provider(`/runs/${active.provider_run_id}`);
      const normalized = state.status === 'completed' ? normalizeEvidence(run.output ?? run.result, active.platform as Platform, project.brand_name, project.domain) : { status: state.status === 'cancelled' ? 'cancelled' : 'failed', error_message: typeof run.error === 'string' ? run.error.slice(0, 1000) : 'Browser Use не завершил проверку', answer_text: null, brand_mentioned: null, domain_linked: null };
      let files: { path: string; size: number }[] = [];
      if (active.provider_workspace_id) {
        try { const ws = await provider(`/workspaces/${active.provider_workspace_id}/files?limit=100`); files = (ws.files || []).filter((f: { path: string; size: number }) => /(^|\/)evidence\.(png|jpg|jpeg|webp)$/.test(f.path) && f.size <= 500000).map((f: { path: string; size: number }) => ({ path: f.path, size: f.size })); }
        catch (e) { console.warn('Evidence file list unavailable:', message(e)); }
      }
      await stopSession(active.provider_run_id);
      const cost = Number(run.totalCostUsd);
      const { error } = await admin.from('radar_browser_checks').update({ ...normalized, evidence_files: files, model_cost_usd: Number.isFinite(cost) && cost >= 0 ? cost : null, checked_at: run.updatedAt || new Date().toISOString() }).eq('id', active.id).eq('status', 'running');
      if (error) throw error;
      return json(await history(project.id));
    }
    const { data: next, error: nextError } = await admin.from('radar_browser_checks').select('*').eq('batch_id', batch.id).eq('status', 'queued').order('sequence').limit(1).maybeSingle();
    if (nextError) throw nextError;
    if (!next) {
      const { error } = await admin.from('radar_browser_batches').update({ status: 'completed', completed_at: new Date().toISOString() }).eq('id', batch.id).in('status', ['queued','running']);
      if (error) throw error;
      return json(await history(project.id));
    }
    const { data: claimed, error: claimError } = await admin.from('radar_browser_checks').update({ status: 'starting', started_at: new Date().toISOString() }).eq('id', next.id).eq('status', 'queued').select('id').maybeSingle();
    if (claimError?.code === '23505' || !claimed) return json(await history(project.id));
    if (claimError) throw claimError;
    // Recheck cancellation after acquiring the one-dispatch-per-batch slot.
    const { data: current } = await admin.from('radar_browser_batches').select('status').eq('id', batch.id).single();
    if (!current || current.status === 'cancelled') { await admin.from('radar_browser_checks').update({ status: 'cancelled' }).eq('id', next.id); return json(await history(project.id)); }
    try {
      const run = await provider('/runs', 'POST', { task: buildBrowserTask(next.platform as Platform, next.query_text, project.language), outputSchema: EVIDENCE_SCHEMA, maxCostUsd: MAX_MODEL_COST, keepAlive: 120, agentmail: false, browserSettings: { proxyCountryCode: null, record: false } });
      const ids = z.object({ id: z.string().uuid(), sessionId: z.string().uuid(), workspaceId: z.string().uuid() }).parse(run);
      const { error } = await admin.from('radar_browser_checks').update({ status: 'running', provider_run_id: ids.id, provider_session_id: ids.sessionId, provider_workspace_id: ids.workspaceId }).eq('id', next.id);
      if (error) { await provider(`/runs/${ids.id}/cancel`, 'POST'); await stopSession(ids.id); throw error; }
      const { data: still } = await admin.from('radar_browser_batches').select('status').eq('id', batch.id).single();
      if (still?.status === 'cancelled') { await provider(`/runs/${ids.id}/cancel`, 'POST'); await stopSession(ids.id); await admin.from('radar_browser_checks').update({ status: 'cancelled' }).eq('id', next.id); }
      else await admin.from('radar_browser_batches').update({ status: 'running' }).eq('id', batch.id).in('status', ['queued','running']);
    } catch (e) {
      const definitive = e instanceof ProviderError && e.status >= 400 && e.status < 500;
      const { error } = await admin.from('radar_browser_checks').update({ status: definitive ? 'failed' : 'uncertain', error_message: message(e).slice(0, 1500), checked_at: definitive ? new Date().toISOString() : null }).eq('id', next.id).eq('status', 'starting');
      if (error) throw error;
      // Stop the rest on provider rejection (especially quota exhaustion); don't spend on retries.
      if (definitive) {
        await admin.from('radar_browser_checks').update({ status: 'cancelled', error_message: 'Очередь остановлена после ошибки провайдера.' }).eq('batch_id', batch.id).eq('status', 'queued');
        await admin.from('radar_browser_batches').update({ status: 'failed', completed_at: new Date().toISOString(), error_message: message(e).slice(0, 1500) }).eq('id', batch.id);
      }
    }
    return json(await history(project.id));
  } catch (e) {
    console.error('radar-browser:', message(e));
    return json({ error: message(e), ...(e instanceof ProviderError ? { provider_status: e.status, details: e.details } : {}) }, e instanceof ProviderError ? 502 : 500);
  }
});
