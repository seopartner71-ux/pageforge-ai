export type AiTask = { id: string; rationale: string; steps: string[]; acceptance: string };
export function validateExpertReport(raw: unknown, knownIds: string[]) {
  if (!raw || typeof raw !== 'object') throw new Error('ИИ вернул пустой отчёт');
  const value = raw as Record<string, unknown>;
  const text = (v: unknown) => typeof v === 'string' ? v.trim().slice(0, 6000) : '';
  const list = (v: unknown) => Array.isArray(v) ? v.map(text).filter(Boolean).slice(0, 12) : [];
  const summary = text(value.summary);
  if (!summary) throw new Error('ИИ не сформировал экспертный вывод');
  const seen = new Set<string>();
  const tasks: AiTask[] = [];
  for (const item of Array.isArray(value.tasks) ? value.tasks : []) {
    if (!item || typeof item !== 'object') continue;
    const task = item as Record<string, unknown>;
    const id = text(task.id);
    if (!knownIds.includes(id) || seen.has(id)) continue;
    const steps = list(task.steps);
    const rationale = text(task.rationale);
    const acceptance = text(task.acceptance);
    if (!steps.length || !rationale || !acceptance) continue;
    seen.add(id);
    tasks.push({ id, rationale, steps, acceptance });
  }
  return { summary, limitations: list(value.limitations), tasks };
}