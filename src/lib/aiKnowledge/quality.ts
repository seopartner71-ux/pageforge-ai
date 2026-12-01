import { generateAllDocuments } from './generators';
import type {
  DocumentType,
  FullKnowledgeProfile,
  KnowledgeDocumentRow,
} from './types';

export type QualitySeverity = 'ok' | 'warning' | 'error';

export interface QualityCheckItem {
  id: string;
  title: string;
  status: QualitySeverity;
  detail: string;
  recommendation?: string;
  targetTab:
    | 'overview'
    | 'company'
    | 'catalog'
    | 'facts'
    | 'disambiguation'
    | 'faq'
    | 'documents'
    | 'versions';
}

export interface QualityReport {
  technicalCompletenessPct: number;
  passedCount: number;
  warningCount: number;
  errorCount: number;
  checks: QualityCheckItem[];
  invalidUrls: string[];
  docsSyncStatus: 'synced' | 'outdated' | 'not_saved';
  verifiedFactsCount: number;
  totalFactsCount: number;
  visibilityDisclaimer: string;
}

export function isValidHttpUrl(raw: string): boolean {
  const v = raw.trim();
  if (!v) return false;
  try {
    const u = new URL(v);
    return (u.protocol === 'http:' || u.protocol === 'https:') && Boolean(u.hostname);
  } catch {
    return false;
  }
}

export function collectProfileUrls(full: FullKnowledgeProfile): string[] {
  const urls: string[] = [];
  const add = (u?: string | null) => {
    if (u && u.trim()) urls.push(u.trim());
  };
  add(full.profile.site_url);
  add(full.profile.identity.official_site);
  for (const s of full.profile.identity.social_links ?? []) add(s.url);
  add(full.profile.company_brand.legal_entity.url);
  add(full.profile.company_brand.manufacturer.url);
  add(full.profile.company_brand.brand_owner.url);
  add(full.profile.company_brand.distributor.url);
  for (const e of full.entities) add(e.official_url);
  for (const p of full.products) add(p.page_url);
  for (const s of full.services) add(s.page_url);
  for (const src of full.sources) add(src.url);
  for (const f of full.facts) add(f.source_url);
  for (const fq of full.faqs) {
    for (const u of fq.source_urls ?? []) add(u);
  }
  add(full.profile.technical.llm_info_url);
  add(full.profile.technical.canonical_url);
  return urls;
}

export function evaluateKnowledgeQuality(
  full: FullKnowledgeProfile,
  savedDocs: KnowledgeDocumentRow[] = [],
  nowDate: Date = new Date(),
): QualityReport {
  const { profile, products, services, sources, facts, faqs } = full;
  const id = profile.identity;
  const cb = profile.company_brand;
  const biz = profile.business;
  const geo = profile.geography;
  const dis = profile.disambiguation;

  const checks: QualityCheckItem[] = [];

  // 1. Official names & identity
  const hasOfficial = Boolean(id.official_name.trim());
  const hasBrand = Boolean(id.brand_name.trim());
  const hasSite = isValidHttpUrl(id.official_site || profile.site_url);
  checks.push({
    id: 'official_names',
    title: 'Официальные названия и идентификация',
    status: hasOfficial && hasBrand && hasSite ? 'ok' : hasOfficial || hasBrand ? 'warning' : 'error',
    detail:
      hasOfficial && hasBrand && hasSite
        ? `Указаны официальное название («${id.official_name}»), бренд («${id.brand_name}») и официальный сайт.`
        : 'Не все базовые поля идентификации заполнены (официальное название, бренд, официальный сайт).',
    recommendation:
      hasOfficial && hasBrand && hasSite
        ? undefined
        : 'Заполните официальное название, бренд, варианты написания RU/EN и URL сайта.',
    targetTab: 'company',
  });

  // 2. Company & Brand role separation
  const filledRoles = [
    cb.legal_entity.name.trim(),
    cb.manufacturer.name.trim(),
    cb.brand_owner.name.trim(),
    cb.distributor.name.trim(),
  ].filter(Boolean).length;
  const hasBizText = Boolean(biz.detailed_description.trim() || biz.specialization.trim());
  checks.push({
    id: 'company_brand',
    title: 'Компания, бренд и разделение ролей',
    status: filledRoles >= 1 && hasBizText ? 'ok' : hasBizText || filledRoles >= 1 ? 'warning' : 'error',
    detail:
      filledRoles >= 1
        ? `Заполнено ролей организаций: ${filledRoles} из 4 (юрлицо / производитель / владелец бренда / дистрибьютор).`
        : 'Не указаны юридическое лицо, производитель, владелец бренда или дистрибьютор.',
    recommendation:
      filledRoles >= 1 && hasBizText
        ? undefined
        : 'Разделите и заполните роли организаций и подробное описание бизнеса, чтобы ИИ не смешивал бренд с продавцом.',
    targetTab: 'company',
  });

  // 3. Main sections completeness (Geography + Expertise)
  const hasGeo = Boolean(geo.country.trim() || geo.cities.length || geo.presence_regions.length);
  const hasExpertise = Boolean(
    profile.expertise.leaders.length ||
      profile.expertise.experts.length ||
      profile.expertise.certificates.length ||
      profile.expertise.licenses.length ||
      profile.expertise.publications.length,
  );
  checks.push({
    id: 'sections_completeness',
    title: 'Заполненность географии и подтверждений экспертизы',
    status: hasGeo && hasExpertise ? 'ok' : hasGeo || hasExpertise ? 'warning' : 'error',
    detail: `География: ${hasGeo ? 'заполнена' : 'не заполнена'}; Экспертиза/сертификаты: ${hasExpertise ? 'есть записи' : 'пусто'}.`,
    recommendation:
      hasGeo && hasExpertise
        ? undefined
        : 'Укажите регионы работы, условия доставки и реальные подтверждения экспертизы (без вымышленных данных).',
    targetTab: 'company',
  });

  // 4. Products & Services catalog
  const catalogCount = products.length + services.length;
  const catalogWithUrls = [...products, ...services].filter((i) => isValidHttpUrl(i.page_url)).length;
  checks.push({
    id: 'catalog',
    title: 'Полнота каталога продуктов и услуг',
    status:
      catalogCount >= 2 && catalogWithUrls >= 1
        ? 'ok'
        : catalogCount >= 1
          ? 'warning'
          : 'error',
    detail:
      catalogCount > 0
        ? `Позиций и категорий: ${catalogCount} (товары: ${products.length}, услуги: ${services.length}); со ссылками на сайт: ${catalogWithUrls}.`
        : 'Каталог продуктов и услуг пуст.',
    recommendation:
      catalogCount >= 2 && catalogWithUrls >= 1
        ? undefined
        : 'Добавьте категории, ключевые продукты или услуги со ссылками на страницы сайта.',
    targetTab: 'catalog',
  });

  // 5. Sources registry
  const actualSources = sources.filter((s) => s.freshness_status === 'actual').length;
  checks.push({
    id: 'sources',
    title: 'Наличие источников',
    status: actualSources >= 2 ? 'ok' : sources.length >= 1 ? 'warning' : 'error',
    detail: `Всего источников: ${sources.length}, актуальных: ${actualSources}.`,
    recommendation:
      actualSources >= 2
        ? undefined
        : 'Добавьте официальный сайт, страницы каталога, документы или внешние подтверждающие источники.',
    targetTab: 'facts',
  });

  // 6. Verified facts
  const verifiedFactsCount = facts.filter(
    (f) => f.verification_status === 'confirmed_official' || f.verification_status === 'confirmed_external',
  ).length;
  const factsWithoutSource = facts.filter((f) => !f.source_url.trim()).length;
  checks.push({
    id: 'verified_facts',
    title: 'Подтверждённость ключевых утверждений',
    status:
      verifiedFactsCount >= 3 && factsWithoutSource === 0
        ? 'ok'
        : verifiedFactsCount >= 1
          ? 'warning'
          : 'error',
    detail: `Подтверждено фактов: ${verifiedFactsCount} из ${facts.length}.${factsWithoutSource > 0 ? ` Без URL источника: ${factsWithoutSource}.` : ''}`,
    recommendation:
      verifiedFactsCount >= 3 && factsWithoutSource === 0
        ? undefined
        : 'Подтвердите ключевые утверждения ссылками на официальные или внешние источники.',
    targetTab: 'facts',
  });

  // 7. Entity Disambiguation
  const hasDisamb = Boolean(
    dis.distinguishing_features.length ||
      dis.homonym_orgs.length ||
      dis.identification_guidelines.trim() ||
      dis.similar_names.length,
  );
  checks.push({
    id: 'disambiguation',
    title: 'Устранение неоднозначности (Entity Disambiguation)',
    status: hasDisamb ? 'ok' : 'warning',
    detail: hasDisamb
      ? 'Заполнены отличительные признаки или правила идентификации бренда.'
      : 'Раздел Entity Disambiguation пуст — языковые модели могут путать бренд с одноимёнными организациями.',
    recommendation: hasDisamb
      ? undefined
      : 'Укажите отличительные признаки компании, альтернативные написания и одноимённые организации, с которыми её не следует путать.',
    targetTab: 'disambiguation',
  });

  // 8. Data freshness
  const outdatedFacts = facts.filter((f) => f.verification_status === 'outdated').length;
  const outdatedSources = sources.filter(
    (s) => s.freshness_status === 'outdated' || s.freshness_status === 'unavailable',
  ).length;
  const updatedMs = Date.parse(profile.updated_at);
  const ageDays = Number.isFinite(updatedMs)
    ? Math.floor((nowDate.getTime() - updatedMs) / (1000 * 60 * 60 * 24))
    : 0;
  checks.push({
    id: 'freshness',
    title: 'Актуальность данных',
    status:
      outdatedFacts === 0 && outdatedSources === 0 && ageDays <= 180
        ? 'ok'
        : 'warning',
    detail:
      outdatedFacts === 0 && outdatedSources === 0 && ageDays <= 180
        ? `Устаревших фактов и источников нет; профиль обновлялся ${Math.max(0, ageDays)} дн. назад.`
        : `Устаревших фактов: ${outdatedFacts}, проблемных источников: ${outdatedSources}, давность обновления: ${Math.max(0, ageDays)} дн.`,
    recommendation:
      outdatedFacts === 0 && outdatedSources === 0 && ageDays <= 180
        ? undefined
        : 'Актуализируйте устаревшие факты и проверьте недоступные источники.',
    targetTab: 'facts',
  });

  // 9. FAQ presence & sourcing
  const faqWithSources = faqs.filter((f) => (f.source_urls ?? []).some((u) => isValidHttpUrl(u))).length;
  checks.push({
    id: 'faq',
    title: 'Наличие и обоснованность FAQ',
    status: faqs.length >= 4 && faqWithSources >= 1 ? 'ok' : faqs.length >= 1 ? 'warning' : 'error',
    detail: `Вопросов в FAQ: ${faqs.length}; с указанными URL источников: ${faqWithSources}.`,
    recommendation:
      faqs.length >= 4 && faqWithSources >= 1
        ? undefined
        : 'Сформируйте ответы на ключевые вопросы клиентов и ИИ со ссылками на источники.',
    targetTab: 'faq',
  });

  // 10. Link validity
  const allUrls = collectProfileUrls(full);
  const invalidUrls = Array.from(new Set(allUrls.filter((u) => !isValidHttpUrl(u))));
  checks.push({
    id: 'links',
    title: 'Корректность ссылок',
    status: invalidUrls.length === 0 ? 'ok' : 'error',
    detail:
      invalidUrls.length === 0
        ? `Проверено ${allUrls.length} ссылок: формат URL корректен.`
        : `Обнаружено некорректных ссылок: ${invalidUrls.length} (${invalidUrls.slice(0, 3).join(', ')}).`,
    recommendation:
      invalidUrls.length === 0
        ? undefined
        : 'Исправьте некорректные ссылки — укажите полные URL с https://.',
    targetTab: 'facts',
  });

  // 11. Consistency between HTML, TXT and JSON
  const liveBundle = generateAllDocuments(full);
  const docTypes: DocumentType[] = ['llm_info_html', 'llms_txt', 'llms_full_txt', 'ai_info_json'];
  const savedByType = new Map(savedDocs.map((d) => [d.doc_type, d]));
  let docsSyncStatus: 'synced' | 'outdated' | 'not_saved' = 'synced';
  if (savedDocs.length === 0) {
    docsSyncStatus = 'not_saved';
  } else {
    for (const dt of docTypes) {
      const saved = savedByType.get(dt);
      if (!saved || saved.content_hash !== liveBundle.hashes[dt]) {
        docsSyncStatus = 'outdated';
        break;
      }
    }
  }
  checks.push({
    id: 'docs_consistency',
    title: 'Согласованность HTML, TXT и JSON',
    status: docsSyncStatus === 'synced' ? 'ok' : 'warning',
    detail:
      docsSyncStatus === 'synced'
        ? 'Все 4 сохранённых формата (LLM Info HTML, llms.txt, llms-full.txt, ai-info.json) полностью синхронизированы с текущей версией профиля.'
        : docsSyncStatus === 'not_saved'
          ? 'Документы ещё не зафиксированы в базе (при генерации формируются согласованно из единых данных).'
          : 'Профиль изменялся после последней фиксации документов — пересохраните пакет, чтобы обновить все 4 формата.',
    recommendation:
      docsSyncStatus === 'synced'
        ? undefined
        : 'Откройте вкладку «Генерация документов» и нажмите «Сформировать и зафиксировать все 4 файла».',
    targetTab: 'documents',
  });

  const passedCount = checks.filter((c) => c.status === 'ok').length;
  const warningCount = checks.filter((c) => c.status === 'warning').length;
  const errorCount = checks.filter((c) => c.status === 'error').length;
  const scoreSum = checks.reduce(
    (acc, c) => acc + (c.status === 'ok' ? 1 : c.status === 'warning' ? 0.5 : 0),
    0,
  );
  const technicalCompletenessPct = Math.round((scoreSum / checks.length) * 100);

  return {
    technicalCompletenessPct,
    passedCount,
    warningCount,
    errorCount,
    checks,
    invalidUrls,
    docsSyncStatus,
    verifiedFactsCount,
    totalFactsCount: facts.length,
    visibilityDisclaimer:
      'Процент отражает только техническую полноту и верифицированность профиля. Он НЕ является показателем реальной видимости бренда в ответах AI-поиска (её проверяйте в разделах «Видимость в ИИ-ответах», «Видимость в ответах Алисы» и «AI-трафик»).',
  };
}