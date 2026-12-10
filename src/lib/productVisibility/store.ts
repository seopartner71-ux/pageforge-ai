import { supabase } from '@/integrations/supabase/client';
import type { Issue, PlanTask, SourceMeta } from './types';
import type { StudyMetrics } from './metrics';

/** Прокси Beget режет запросы больше ~1 МБ, поэтому исходник крупнее этого не сохраняется в хранилище. */
export const MAX_STORED_SOURCE_BYTES = 900 * 1024;
export const BUCKET = 'product-visibility';

export interface AiResult {
  generated_at: string; model: string; executive_summary: string;
  key_findings: { text: string; issue_ids: string[] }[]; growth_points: { text: string; issue_ids: string[] }[];
  recommendations: { issue_id: string; text: string }[]; client_summary: string; limitations: string[];
}

export interface Study {
  id: string; user_id: string; project_id: string | null; domain: string; title: string; period_label: string;
  period_start: string | null; regions: string; specialist_comment: string; status: string;
  sources: SourceMeta[]; metrics: StudyMetrics | null; issues: Issue[]; tasks: PlanTask[];
  ai: AiResult | null; ai_status: 'none' | 'running' | 'done' | 'error'; ai_error: string | null;
  report_settings: { sections?: Record<string, boolean>; editedSummary?: string; editedClientSummary?: string };
  created_at: string; updated_at: string;
}

const LIST_COLS = 'id, project_id, domain, title, period_label, period_start, regions, status, ai_status, created_at, sources';

export async function listStudies() {
  const { data, error } = await supabase.from('product_visibility_studies').select(LIST_COLS).order('created_at', { ascending: false }).limit(200);
  if (error) throw error;
  return data as unknown as Pick<Study, 'id' | 'project_id' | 'domain' | 'title' | 'period_label' | 'period_start' | 'regions' | 'status' | 'ai_status' | 'created_at' | 'sources'>[];
}

export async function getStudy(id: string) {
  const { data, error } = await supabase.from('product_visibility_studies').select('*').eq('id', id).maybeSingle();
  if (error) throw error;
  return data as unknown as Study | null;
}

export async function getStudyAiState(id: string) {
  const { data } = await supabase.from('product_visibility_studies').select('ai, ai_status, ai_error').eq('id', id).maybeSingle();
  return data as unknown as Pick<Study, 'ai' | 'ai_status' | 'ai_error'> | null;
}

export async function createStudy(input: {
  project_id: string | null; domain: string; title: string; period_label: string; period_start: string | null; regions: string; specialist_comment: string;
  sources: SourceMeta[]; metrics: StudyMetrics; issues: Issue[]; tasks: PlanTask[]; files: { kind: string; file: File }[];
}) {
  const { data: u } = await supabase.auth.getUser();
  if (!u.user) throw new Error('Требуется вход');
  const id = crypto.randomUUID();
  const warnings: string[] = [];
  const sources = [...input.sources];
  for (const f of input.files) {
    const src = sources.find((s) => s.fileName === f.file.name && s.kind === f.kind);
    if (!src) continue;
    if (f.file.size > MAX_STORED_SOURCE_BYTES) { warnings.push(`Файл «${f.file.name}» больше 900 КБ — расчёт выполнен, но исходник не сохранён в системе.`); continue; }
    const ext = f.file.name.split('.').pop()?.toLowerCase() || 'xlsx';
    const path = `${u.user.id}/${id}/${f.kind}.${ext}`;
    const { error } = await supabase.storage.from(BUCKET).upload(path, f.file, { upsert: true, contentType: f.file.type || 'application/octet-stream' });
    if (error) warnings.push(`Исходник «${f.file.name}» не сохранён: ${error.message}`);
    else src.storagePath = path;
  }
  const { files: _f, ...row } = input;
  const { error } = await supabase.from('product_visibility_studies').insert({ ...row, id, sources: sources as any, metrics: row.metrics as any, issues: row.issues as any, tasks: row.tasks as any, status: 'ready' });
  if (error) throw error;
  return { id, warnings };
}

export async function updateStudy(id: string, patch: Partial<Pick<Study, 'tasks' | 'report_settings' | 'title' | 'specialist_comment'>>) {
  const { error } = await supabase.from('product_visibility_studies').update(patch as any).eq('id', id);
  if (error) throw error;
}

export async function deleteStudy(s: Pick<Study, 'id' | 'sources'>) {
  const paths = (s.sources || []).map((x) => x.storagePath).filter(Boolean) as string[];
  if (paths.length) await supabase.storage.from(BUCKET).remove(paths);
  const { error } = await supabase.from('product_visibility_studies').delete().eq('id', s.id);
  if (error) throw error;
}

export async function downloadSource(path: string, fileName: string) {
  const { data, error } = await supabase.storage.from(BUCKET).download(path);
  if (error || !data) throw error || new Error('Файл не найден');
  const url = URL.createObjectURL(data);
  const a = document.createElement('a'); a.href = url; a.download = fileName; a.click();
  setTimeout(() => URL.revokeObjectURL(url), 2000);
}

export async function startAi(studyId: string) {
  const { data: sess } = await supabase.auth.getSession();
  const token = sess.session?.access_token;
  if (!token) throw new Error('Требуется вход');
  const res = await fetch(`${import.meta.env.VITE_SUPABASE_URL}/functions/v1/product-visibility-ai`, {
    method: 'POST', headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` }, body: JSON.stringify({ study_id: studyId }),
  });
  const p = await res.json().catch(() => ({}));
  if (!res.ok && res.status !== 202) throw new Error(p.error || `HTTP ${res.status}`);
}
