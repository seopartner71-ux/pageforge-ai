import { evaluateKnowledgeQuality, isValidHttpUrl } from './quality';
import type { FullKnowledgeProfile, KnowledgeDocumentRow } from './types';

export interface KnowledgeReportTask {
  id: string;
  priority: 'P1' | 'P2' | 'P3';
  owner: string;
  title: string;
  evidence: string;
  action: string;
  acceptance: string;
  urls: string[];
}

const ACCEPTANCE: Record<string, string> = {
  official_names: 'Согласованы официальное название, бренд и официальный URL; написания совпадают в профиле и на сайте.',
  company_brand: 'Указаны только применимые роли организаций; описание бизнеса согласовано с клиентом и источниками.',
  sections_completeness: 'Регионы работы и применимые подтверждения экспертизы сверены с клиентом; неподтверждённые сведения не публикуются.',
  catalog: 'Добавлены реальные ключевые товары или услуги, описания и корректные ссылки на соответствующие страницы.',
  sources: 'Источники открываются и действительно подтверждают связанные утверждения; актуальность проверена вручную.',
  verified_facts: 'Каждое ключевое утверждение имеет источник и статус проверки; заявления компании не обозначены независимыми подтверждениями.',
  disambiguation: 'Зафиксированы отличительные признаки; одноимённые организации указаны только при наличии свидетельств.',
  freshness: 'Устаревшие утверждения актуализированы либо исключены; недоступные источники заменены или помечены.',
  faq: 'Ответы согласованы с фактами профиля и источниками; не добавлены вымышленные цены, гарантии и условия.',
  links: 'Все некорректные адреса исправлены; доступность и соответствие содержания проверены вручную.',
  docs_consistency: 'Все четыре файла повторно сформированы и зафиксированы после согласования профиля; контроль качества показывает согласованность.',
};

export function buildKnowledgeClientReport(full: FullKnowledgeProfile, docs: KnowledgeDocumentRow[] = [], now = new Date()) {
  const quality = evaluateKnowledgeQuality(full, docs, now);
  const pending = full.profile.pending_proposals.filter(p => p.status === 'pending');
  const conflicts = pending.filter(p => Boolean(p.conflict_note));
  const tasks: KnowledgeReportTask[] = quality.checks.filter(c => c.status !== 'ok').map(c => ({
    id: c.id,
    priority: c.status === 'error' ? 'P1' : 'P2',
    owner: c.id === 'docs_consistency' ? 'SEO-специалист' : c.id === 'links' ? 'Контент-менеджер и программист' : 'Контент-менеджер и клиент',
    title: c.title,
    evidence: c.detail,
    action: c.recommendation || 'Проверить и согласовать данные профиля.',
    acceptance: ACCEPTANCE[c.id] || 'Замечание проверено и устранено по источникам.',
    urls: c.id === 'links' ? [] : [full.profile.site_url].filter(isValidHttpUrl),
  }));
  if (pending.length) tasks.unshift({
    id: 'review_proposals', priority: conflicts.length ? 'P1' : 'P2', owner: 'SEO-специалист и клиент',
    title: 'Согласовать результаты ИИ-анализа',
    evidence: `Предложений на проверку: ${pending.length}; с отмеченными противоречиями: ${conflicts.length}.`,
    action: 'Сверить каждое предложение с указанной страницей и клиентом, затем принять или отклонить; противоречия разобрать отдельно.',
    acceptance: 'Все предложения рассмотрены; принятые сведения внесены в профиль, остальные отклонены; неподтверждённые предложения не выданы за факты.',
    urls: Array.from(new Set(pending.map(p => p.source_url).filter(isValidHttpUrl))),
  });
  tasks.push({
    id: 'publish_bundle', priority: 'P3', owner: 'Программист и SEO-специалист',
    title: 'Разместить согласованный информационный пакет на сайте',
    evidence: `Режим профиля: ${full.profile.publication_status}; факт размещения файлов этим отчётом не проверяется.`,
    action: 'После выполнения задач P1/P2 разместить HTML по согласованному URL страницы LLM Info, а llms.txt, llms-full.txt и ai-info.json — в корне сайта; сохранить существующие правила robots.txt.',
    acceptance: 'Согласованные URL возвращают HTTP 200 без авторизации; HTML имеет корректные canonical, title и JSON-LD; текстовые файлы и JSON доступны и совпадают с согласованной версией. Индексация соответствует выбранным настройкам. После размещения выполнена ручная проверка.',
    urls: [full.profile.technical.llm_info_url, full.profile.technical.canonical_url].filter(isValidHttpUrl),
  });
  tasks.sort((a, b) => a.priority.localeCompare(b.priority));
  const conclusions = [
    `Полнота профиля — ${quality.technicalCompletenessPct}%. Это оценка заполненности и статусов проверки, а не видимости в ИИ или SEO-позиций.`,
    `В реестре ${full.facts.length} утверждений; статус подтверждения имеют ${quality.verifiedFactsCount}. Источников — ${full.sources.length}; товаров и категорий — ${full.products.length}, услуг и категорий — ${full.services.length}, FAQ — ${full.faqs.length}.`,
    quality.errorCount ? `Перед публикацией нужно разобрать ${quality.errorCount} критических замечаний и ${quality.warningCount} предупреждений.` : `Критических замечаний по правилам заполненности нет; предупреждений — ${quality.warningCount}. Это не подтверждает достоверность каждой записи или доступность сайта.`,
    pending.length ? `ИИ-анализ оставил ${pending.length} предложений для согласования. Они вынесены отдельно и не считаются подтверждёнными сведениями о компании.` : 'Нерассмотренных ИИ-предложений нет; отчёт отражает сохранённый профиль.',
    'Ожидаемый результат внедрения — единообразные сведения о компании и доступные источники для машинного чтения. Рост позиций, цитирования и переходов не гарантируется и требует отдельного измерения до и после.',
  ];
  return { quality, pending, tasks, conclusions, generatedAt: now.toISOString() };
}

export type KnowledgeClientReport = ReturnType<typeof buildKnowledgeClientReport>;