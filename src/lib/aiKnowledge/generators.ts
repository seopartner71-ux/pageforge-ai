import {
  ENTITY_ROLE_LABELS,
  FACT_STATUS_LABELS,
  SOURCE_TYPE_LABELS,
  type DocumentType,
  type FullKnowledgeProfile,
  type KnowledgeCatalogItemRow,
} from './types';

export interface GeneratedBundle {
  llm_info_html: string;
  llms_txt: string;
  llms_full_txt: string;
  ai_info_json: string;
  hashes: Record<DocumentType, string>;
  bundle_hash: string;
  generated_at: string;
}

export function stableHash(input: string): string {
  let h1 = 0xdeadbeef ^ input.length;
  let h2 = 0x41c6ce57 ^ input.length;
  for (let i = 0; i < input.length; i++) {
    const ch = input.charCodeAt(i);
    h1 = Math.imul(h1 ^ ch, 2654435761);
    h2 = Math.imul(h2 ^ ch, 1597334677);
  }
  h1 = Math.imul(h1 ^ (h1 >>> 16), 2246822507) ^ Math.imul(h2 ^ (h2 >>> 13), 3266489909);
  h2 = Math.imul(h2 ^ (h2 >>> 16), 2246822507) ^ Math.imul(h1 ^ (h1 >>> 13), 3266489909);
  return (h2 >>> 0).toString(16).padStart(8, '0') + (h1 >>> 0).toString(16).padStart(8, '0');
}

function escHtml(v: string): string {
  return v
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

function cleanList(items: string[] | undefined | null): string[] {
  return (items ?? []).map((s) => s.trim()).filter(Boolean);
}

export interface CatalogNode {
  item: KnowledgeCatalogItemRow;
  children: CatalogNode[];
}

export function buildCatalogTree(items: KnowledgeCatalogItemRow[]): CatalogNode[] {
  const sorted = [...items].sort(
    (a, b) => a.sort_order - b.sort_order || a.name.localeCompare(b.name, 'ru'),
  );
  const map = new Map<string, CatalogNode>();
  for (const item of sorted) {
    map.set(item.id, { item, children: [] });
  }
  const roots: CatalogNode[] = [];
  for (const item of sorted) {
    const node = map.get(item.id)!;
    if (item.parent_id && map.has(item.parent_id) && item.parent_id !== item.id) {
      map.get(item.parent_id)!.children.push(node);
    } else {
      roots.push(node);
    }
  }
  return roots;
}

function displayTitle(full: FullKnowledgeProfile): string {
  const id = full.profile.identity;
  return id.brand_name.trim() || id.official_name.trim() || full.profile.name.trim() || full.profile.domain;
}

function formatCatalogTreeText(nodes: CatalogNode[], depth = 0): string[] {
  const out: string[] = [];
  const indent = '  '.repeat(depth);
  for (const { item, children } of nodes) {
    const tag = item.is_category ? '[Категория]' : '[Позиция]';
    const price = item.price_text.trim() ? ` — Цена: ${item.price_text.trim()}` : '';
    const url = item.page_url.trim() ? ` (${item.page_url.trim()})` : '';
    out.push(`${indent}- ${tag} ${item.name}${price}${url}`);
    if (item.description.trim()) out.push(`${indent}  Описание: ${item.description.trim()}`);
    if (item.purpose.trim()) out.push(`${indent}  Назначение: ${item.purpose.trim()}`);
    if (item.tech_params.trim()) out.push(`${indent}  Технические параметры: ${item.tech_params.trim()}`);
    for (const sp of item.specs ?? []) {
      if (sp.key.trim() && sp.value.trim()) {
        out.push(`${indent}  • ${sp.key.trim()}: ${sp.value.trim()}`);
      }
    }
    if (children.length) out.push(...formatCatalogTreeText(children, depth + 1));
  }
  return out;
}

function formatCatalogTreeHtml(nodes: CatalogNode[]): string {
  if (!nodes.length) return '';
  const items = nodes
    .map(({ item, children }) => {
      const badge = item.is_category ? '<span class="tag">Категория</span> ' : '';
      const titleHtml = item.page_url.trim()
        ? `<a href="${escHtml(item.page_url.trim())}">${escHtml(item.name)}</a>`
        : escHtml(item.name);
      const details: string[] = [];
      if (item.description.trim()) details.push(`<p>${escHtml(item.description.trim())}</p>`);
      if (item.purpose.trim()) details.push(`<p><strong>Назначение:</strong> ${escHtml(item.purpose.trim())}</p>`);
      if (item.tech_params.trim()) {
        details.push(`<p><strong>Технические параметры:</strong> ${escHtml(item.tech_params.trim())}</p>`);
      }
      if (item.price_text.trim()) {
        details.push(`<p><strong>Цена:</strong> ${escHtml(item.price_text.trim())}</p>`);
      }
      const specs = (item.specs ?? []).filter((s) => s.key.trim() && s.value.trim());
      if (specs.length) {
        details.push(
          `<ul>${specs.map((s) => `<li><strong>${escHtml(s.key)}:</strong> ${escHtml(s.value)}</li>`).join('')}</ul>`,
        );
      }
      return `<li>${badge}<strong>${titleHtml}</strong>${details.join('')}${formatCatalogTreeHtml(children)}</li>`;
    })
    .join('');
  return `<ul>${items}</ul>`;
}

export function generateLlmsTxt(full: FullKnowledgeProfile): string {
  const { profile, products, services, sources, faqs } = full;
  const title = displayTitle(full);
  const id = profile.identity;
  const cb = profile.company_brand;
  const biz = profile.business;
  const tech = profile.technical;

  const lines: string[] = [];
  lines.push(`# ${title}`);
  lines.push('');

  const summaryParts = [
    biz.specialization.trim() || biz.detailed_description.trim().slice(0, 220),
    id.industry.trim() ? `Отрасль: ${id.industry.trim()}.` : '',
    id.geography.trim() ? `География: ${id.geography.trim()}.` : '',
  ].filter(Boolean);
  if (summaryParts.length) {
    lines.push(`> ${summaryParts.join(' ')}`);
    lines.push('');
  }

  lines.push('## Основные сведения');
  if (id.official_name.trim()) lines.push(`- Официальное название: ${id.official_name.trim()}`);
  if (id.brand_name.trim()) lines.push(`- Бренд: ${id.brand_name.trim()}`);
  if (id.official_site.trim()) lines.push(`- Официальный сайт: ${id.official_site.trim()}`);
  if (cb.legal_entity.name.trim()) lines.push(`- Юридическое лицо: ${cb.legal_entity.name.trim()}`);
  if (cb.manufacturer.name.trim()) lines.push(`- Производитель: ${cb.manufacturer.name.trim()}`);
  if (cb.brand_owner.name.trim()) lines.push(`- Владелец бренда: ${cb.brand_owner.name.trim()}`);
  if (cb.distributor.name.trim()) lines.push(`- Дистрибьютор / продавец: ${cb.distributor.name.trim()}`);
  lines.push('');

  const keyLinks: Array<{ label: string; url: string; note?: string }> = [];
  if (tech.llm_info_url.trim()) keyLinks.push({ label: 'LLM Info', url: tech.llm_info_url.trim(), note: 'Публичная база знаний о компании' });
  if (tech.llms_full_txt.url.trim()) keyLinks.push({ label: 'llms-full.txt', url: tech.llms_full_txt.url.trim(), note: 'Полная текстовая версия базы знаний' });
  if (tech.ai_info_json.url.trim()) keyLinks.push({ label: 'ai-info.json', url: tech.ai_info_json.url.trim(), note: 'Структурированный JSON-профиль' });
  if (tech.sitemap_xml.url.trim()) keyLinks.push({ label: 'sitemap.xml', url: tech.sitemap_xml.url.trim(), note: 'Карта сайта' });

  if (keyLinks.length) {
    lines.push('## Технические ресурсы базы знаний');
    for (const l of keyLinks) {
      lines.push(`- [${l.label}](${l.url})${l.note ? `: ${l.note}` : ''}`);
    }
    lines.push('');
  }

  const prodLinks = products.filter((p) => p.page_url.trim()).slice(0, 20);
  if (prodLinks.length) {
    lines.push('## Продукты и категории');
    for (const p of prodLinks) {
      const desc = p.description.trim() ? `: ${p.description.trim().slice(0, 120)}` : '';
      lines.push(`- [${p.name}](${p.page_url.trim()})${desc}`);
    }
    lines.push('');
  }

  const svcLinks = services.filter((s) => s.page_url.trim()).slice(0, 20);
  if (svcLinks.length) {
    lines.push('## Услуги');
    for (const s of svcLinks) {
      const desc = s.description.trim() ? `: ${s.description.trim().slice(0, 120)}` : '';
      lines.push(`- [${s.name}](${s.page_url.trim()})${desc}`);
    }
    lines.push('');
  }

  if (sources.length) {
    lines.push('## Официальные и подтверждающие источники');
    for (const src of sources.slice(0, 25)) {
      const label = src.title.trim() || SOURCE_TYPE_LABELS[src.source_type] || src.url;
      const note = src.description.trim() ? `: ${src.description.trim().slice(0, 120)}` : '';
      lines.push(`- [${label}](${src.url})${note}`);
    }
    lines.push('');
  }

  if (faqs.length) {
    lines.push('## Ключевые вопросы (FAQ)');
    for (const f of faqs.slice(0, 10)) {
      lines.push(`- ${f.question}`);
    }
    lines.push('');
  }

  lines.push(`Версия профиля: v${profile.current_version} | Обновлено: ${tech.updated_date_label || profile.updated_at.slice(0, 10)}`);
  return lines.join('\n').trim() + '\n';
}

export function generateLlmsFullTxt(full: FullKnowledgeProfile): string {
  const { profile, entities, products, services, sources, facts, faqs } = full;
  const title = displayTitle(full);
  const id = profile.identity;
  const cb = profile.company_brand;
  const biz = profile.business;
  const geo = profile.geography;
  const exp = profile.expertise;
  const dis = profile.disambiguation;
  const tech = profile.technical;

  const lines: string[] = [];
  lines.push(`# ${title} — AI Knowledge Profile (llms-full.txt)`);
  lines.push(`Версия профиля: v${profile.current_version}`);
  lines.push(`Дата обновления: ${tech.updated_date_label || profile.updated_at.slice(0, 10)}`);
  lines.push(`Язык: ${tech.language || 'ru'}`);
  lines.push('');

  lines.push('## 1. Идентификация сущности (Entity Identity)');
  if (id.official_name) lines.push(`- Официальное название: ${id.official_name}`);
  if (id.brand_name) lines.push(`- Название бренда: ${id.brand_name}`);
  if (cleanList(id.alt_names).length) lines.push(`- Альтернативные названия: ${cleanList(id.alt_names).join(', ')}`);
  if (cleanList(id.ru_variants).length) lines.push(`- Варианты написания (RU): ${cleanList(id.ru_variants).join(', ')}`);
  if (cleanList(id.en_variants).length) lines.push(`- Варианты написания (EN): ${cleanList(id.en_variants).join(', ')}`);
  if (id.transliteration) lines.push(`- Транслитерация: ${id.transliteration}`);
  if (id.entity_type) lines.push(`- Тип организации / сущности: ${id.entity_type}`);
  if (id.industry) lines.push(`- Отрасль: ${id.industry}`);
  if (id.geography) lines.push(`- География деятельности: ${id.geography}`);
  if (id.official_site) lines.push(`- Официальный сайт: ${id.official_site}`);
  for (const s of id.social_links ?? []) {
    if (s.url.trim()) lines.push(`- Социальная сеть (${s.platform || 'ссылка'}): ${s.url.trim()}`);
  }
  lines.push('');

  lines.push('## 2. Компания, бренд и роли организаций');
  if (cb.history) lines.push(`История компании: ${cb.history}`);
  if (cb.brand_info) lines.push(`Информация о бренде: ${cb.brand_info}`);
  if (cb.positioning) lines.push(`Позиционирование: ${cb.positioning}`);
  if (cleanList(cb.activity_areas).length) lines.push(`Направления деятельности: ${cleanList(cb.activity_areas).join('; ')}`);
  const actors: Array<[string, { name: string; details: string; url?: string }]> = [
    ['Юридическое лицо', cb.legal_entity],
    ['Производитель', cb.manufacturer],
    ['Владелец бренда', cb.brand_owner],
    ['Дистрибьютор / продавец', cb.distributor],
  ];
  for (const [label, actor] of actors) {
    if (actor.name.trim() || actor.details.trim()) {
      lines.push(`- ${label}: ${actor.name.trim() || 'не указано'}${actor.details.trim() ? ` — ${actor.details.trim()}` : ''}${actor.url?.trim() ? ` (${actor.url.trim()})` : ''}`);
    }
  }
  if (entities.length) {
    lines.push('Связанные сущности и бренды:');
    for (const ent of entities) {
      lines.push(`- [${ENTITY_ROLE_LABELS[ent.role]}] ${ent.official_name}${ent.brand_name ? ` (бренд: ${ent.brand_name})` : ''}${ent.official_url ? ` — ${ent.official_url}` : ''}`);
      if (ent.description.trim()) lines.push(`  ${ent.description.trim()}`);
    }
  }
  lines.push('');

  lines.push('## 3. Описание бизнеса');
  if (biz.detailed_description) lines.push(biz.detailed_description);
  if (biz.specialization) lines.push(`Специализация: ${biz.specialization}`);
  if (cleanList(biz.advantages).length) lines.push(`Преимущества: ${cleanList(biz.advantages).join('; ')}`);
  if (biz.target_audience) lines.push(`Целевая аудитория: ${biz.target_audience}`);
  if (cleanList(biz.client_segments).length) lines.push(`Клиентские сегменты: ${cleanList(biz.client_segments).join(', ')}`);
  if (cleanList(biz.unique_features).length) lines.push(`Уникальные особенности: ${cleanList(biz.unique_features).join('; ')}`);
  if (cleanList(biz.service_regions).length) lines.push(`Регионы обслуживания: ${cleanList(biz.service_regions).join(', ')}`);
  lines.push('');

  lines.push('## 4. Продукты и услуги');
  if (products.length) {
    lines.push('### Продукты');
    lines.push(...formatCatalogTreeText(buildCatalogTree(products)));
  }
  if (services.length) {
    lines.push('### Услуги');
    lines.push(...formatCatalogTreeText(buildCatalogTree(services)));
  }
  if (!products.length && !services.length) lines.push('Каталог продуктов и услуг не заполнен.');
  lines.push('');

  lines.push('## 5. География и доступность');
  if (geo.country) lines.push(`- Страна: ${geo.country}`);
  if (cleanList(geo.cities).length) lines.push(`- Города: ${cleanList(geo.cities).join(', ')}`);
  if (cleanList(geo.presence_regions).length) lines.push(`- Регионы присутствия: ${cleanList(geo.presence_regions).join(', ')}`);
  if (cleanList(geo.branches).length) lines.push(`- Филиалы: ${cleanList(geo.branches).join('; ')}`);
  if (cleanList(geo.offices).length) lines.push(`- Представительства: ${cleanList(geo.offices).join('; ')}`);
  if (geo.delivery_terms) lines.push(`- Условия доставки: ${geo.delivery_terms}`);
  if (geo.service_territory) lines.push(`- Территория оказания услуг: ${geo.service_territory}`);
  lines.push('');

  lines.push('## 6. Экспертиза и подтверждения');
  for (const p of exp.leaders ?? []) {
    if (p.name.trim()) lines.push(`- Руководитель / представитель: ${p.name} (${p.role})${p.experience ? ` — ${p.experience}` : ''}${p.source_url ? ` [${p.source_url}]` : ''}`);
  }
  for (const p of exp.experts ?? []) {
    if (p.name.trim()) lines.push(`- Эксперт: ${p.name} (${p.role})${p.experience ? ` — ${p.experience}` : ''}${p.source_url ? ` [${p.source_url}]` : ''}`);
  }
  if (cleanList(exp.certificates).length) lines.push(`- Сертификаты: ${cleanList(exp.certificates).join('; ')}`);
  if (cleanList(exp.licenses).length) lines.push(`- Лицензии: ${cleanList(exp.licenses).join('; ')}`);
  if (cleanList(exp.awards).length) lines.push(`- Награды: ${cleanList(exp.awards).join('; ')}`);
  if (cleanList(exp.research).length) lines.push(`- Исследования: ${cleanList(exp.research).join('; ')}`);
  if (cleanList(exp.publications).length) lines.push(`- Публикации: ${cleanList(exp.publications).join('; ')}`);
  if (cleanList(exp.events).length) lines.push(`- Профессиональные мероприятия: ${cleanList(exp.events).join('; ')}`);
  lines.push('');

  lines.push('## 7. Реестр фактов (Verified Facts)');
  if (facts.length) {
    for (const f of facts) {
      const status = FACT_STATUS_LABELS[f.verification_status];
      const datePart = f.confirmed_at ? `, подтверждено ${f.confirmed_at}` : '';
      const srcPart = f.source_url ? ` | Источник: ${f.source_name || f.source_url} (${f.source_url})` : '';
      lines.push(`- [${status}${datePart}] (${f.category}) ${f.statement}${srcPart}`);
    }
  } else {
    lines.push('Подтверждённые факты не добавлены.');
  }
  lines.push('');

  lines.push('## 8. Устранение неоднозначности (Entity Disambiguation)');
  if (cleanList(dis.similar_names).length) lines.push(`- Похожие названия: ${cleanList(dis.similar_names).join(', ')}`);
  if (cleanList(dis.alt_spellings).length) lines.push(`- Альтернативные написания: ${cleanList(dis.alt_spellings).join(', ')}`);
  for (const h of dis.homonym_orgs ?? []) {
    if (h.name.trim()) lines.push(`- Одноимённая организация (НЕ путать): ${h.name} — ${h.difference}${h.url ? ` (${h.url})` : ''}`);
  }
  if (cleanList(dis.distinguishing_features).length) lines.push(`- Отличительные признаки: ${cleanList(dis.distinguishing_features).join('; ')}`);
  if (dis.identification_guidelines) lines.push(`- Рекомендации по идентификации: ${dis.identification_guidelines}`);
  lines.push('');

  lines.push('## 9. Вопросы и ответы (LLM FAQ)');
  for (const f of faqs) {
    lines.push(`### ${f.question}`);
    lines.push(f.answer);
    if (cleanList(f.source_urls).length) {
      lines.push(`Источники: ${cleanList(f.source_urls).join(', ')}`);
    }
    lines.push('');
  }

  lines.push('## 10. Источники и ссылки');
  for (const s of sources) {
    lines.push(`- [${SOURCE_TYPE_LABELS[s.source_type]}] ${s.title || s.url} — ${s.url}${s.description ? ` (${s.description})` : ''}`);
  }
  lines.push('');

  lines.push('## 11. Техническая информация');
  if (tech.llm_info_url) lines.push(`- LLM Info: ${tech.llm_info_url}`);
  if (tech.llms_txt.url) lines.push(`- llms.txt: ${tech.llms_txt.url}`);
  if (tech.llms_full_txt.url) lines.push(`- llms-full.txt: ${tech.llms_full_txt.url}`);
  if (tech.ai_info_json.url) lines.push(`- ai-info.json: ${tech.ai_info_json.url}`);
  if (tech.sitemap_xml.url) lines.push(`- sitemap.xml: ${tech.sitemap_xml.url}`);
  if (tech.robots_txt.url) lines.push(`- robots.txt: ${tech.robots_txt.url}`);
  if (cleanList(tech.schema_org_types).length) lines.push(`- Schema.org: ${cleanList(tech.schema_org_types).join(', ')}`);

  return lines.join('\n').trim() + '\n';
}

export function generateAiInfoJson(full: FullKnowledgeProfile): string {
  const { profile, entities, products, services, sources, facts, faqs } = full;
  const mapNode = (node: CatalogNode): Record<string, unknown> => ({
    id: node.item.id,
    is_category: node.item.is_category,
    name: node.item.name,
    description: node.item.description || null,
    specs: node.item.specs,
    tech_params: node.item.tech_params || null,
    purpose: node.item.purpose || null,
    price: node.item.price_text || null,
    url: node.item.page_url || null,
    children: node.children.map(mapNode),
  });

  const payload = {
    schema_version: '1.0',
    profile_id: profile.id,
    profile_version: profile.current_version,
    updated_at: profile.technical.updated_date_label || profile.updated_at.slice(0, 10),
    language: profile.technical.language || 'ru',
    canonical_url: profile.technical.canonical_url || profile.technical.llm_info_url || null,
    entity_identity: profile.identity,
    company_and_brand: profile.company_brand,
    related_entities: entities.map((e) => ({
      role: e.role,
      official_name: e.official_name,
      brand_name: e.brand_name || null,
      alt_names: e.alt_names,
      ru_variants: e.ru_variants,
      en_variants: e.en_variants,
      transliteration: e.transliteration || null,
      entity_type: e.entity_type || null,
      industry: e.industry || null,
      geography: e.geography || null,
      official_url: e.official_url || null,
      social_links: e.social_links,
      description: e.description || null,
    })),
    business_description: profile.business,
    products: buildCatalogTree(products).map(mapNode),
    services: buildCatalogTree(services).map(mapNode),
    geography_and_availability: profile.geography,
    expertise_and_authority: profile.expertise,
    verified_facts: facts.map((f) => ({
      statement: f.statement,
      category: f.category,
      verification_status: f.verification_status,
      verification_label: FACT_STATUS_LABELS[f.verification_status],
      source_name: f.source_name || null,
      source_url: f.source_url || null,
      confirmed_at: f.confirmed_at || null,
      last_updated_at: f.last_updated_at,
      comment: f.comment || null,
    })),
    entity_disambiguation: profile.disambiguation,
    faq: faqs.map((f) => ({
      topic_key: f.topic_key,
      question: f.question,
      answer: f.answer,
      source_urls: f.source_urls,
    })),
    sources: sources.map((s) => ({
      url: s.url,
      type: s.source_type,
      title: s.title || null,
      description: s.description || null,
      freshness_status: s.freshness_status,
      discovered_at: s.discovered_at,
    })),
    technical: {
      llm_info_url: profile.technical.llm_info_url || null,
      llms_txt: profile.technical.llms_txt.url || null,
      llms_full_txt: profile.technical.llms_full_txt.url || null,
      ai_info_json: profile.technical.ai_info_json.url || null,
      sitemap_xml: profile.technical.sitemap_xml.url || null,
      robots_txt: profile.technical.robots_txt.url || null,
      schema_org_types: profile.technical.schema_org_types,
    },
  };

  return JSON.stringify(payload, null, 2) + '\n';
}

export function generateLlmInfoHtml(full: FullKnowledgeProfile): string {
  const { profile, entities, products, services, sources, facts, faqs } = full;
  const id = profile.identity;
  const cb = profile.company_brand;
  const biz = profile.business;
  const geo = profile.geography;
  const exp = profile.expertise;
  const dis = profile.disambiguation;
  const tech = profile.technical;
  const title = displayTitle(full);
  const pageTitle = tech.page_title.trim() || `${title} — AI Knowledge Profile (LLM Info)`;
  const pageDesc =
    tech.page_description.trim() ||
    biz.specialization.trim() ||
    `Официальная структурированная база знаний о компании ${title} для поисковых систем и AI-ассистентов.`;
  const lang = tech.language.trim() || 'ru';
  const updated = tech.updated_date_label || profile.updated_at.slice(0, 10);
  const robotsContent = tech.indexable ? 'index, follow' : 'noindex, nofollow';

  const orgJsonLd: Record<string, unknown> = {
    '@context': 'https://schema.org',
    '@type': id.entity_type.trim() || 'Organization',
    name: id.official_name.trim() || title,
    alternateName: [...cleanList(id.alt_names), ...cleanList(id.ru_variants), ...cleanList(id.en_variants)],
    url: id.official_site.trim() || undefined,
    description: biz.detailed_description.trim() || pageDesc,
    sameAs: (id.social_links ?? []).map((s) => s.url.trim()).filter(Boolean),
  };
  const jsonLdScripts = [
    `<script type="application/ld+json">\n${JSON.stringify(orgJsonLd, null, 2).replace(/<\//g, '<\\/')}\n</script>`,
  ];
  if (faqs.length) {
    const faqLd = {
      '@context': 'https://schema.org',
      '@type': 'FAQPage',
      mainEntity: faqs.map((f) => ({
        '@type': 'Question',
        name: f.question,
        acceptedAnswer: { '@type': 'Answer', text: f.answer },
      })),
    };
    jsonLdScripts.push(
      `<script type="application/ld+json">\n${JSON.stringify(faqLd, null, 2).replace(/<\//g, '<\\/')}\n</script>`,
    );
  }

  const kvRow = (k: string, v: string) =>
    v.trim() ? `<tr><th>${escHtml(k)}</th><td>${escHtml(v.trim())}</td></tr>` : '';
  const listSection = (label: string, arr: string[]) => {
    const clean = cleanList(arr);
    return clean.length
      ? `<p><strong>${escHtml(label)}:</strong> ${clean.map(escHtml).join(', ')}</p>`
      : '';
  };

  const actorRows = [
    ['Юридическое лицо', cb.legal_entity],
    ['Производитель', cb.manufacturer],
    ['Владелец бренда', cb.brand_owner],
    ['Дистрибьютор / продавец', cb.distributor],
  ]
    .filter(([, a]) => (a as { name: string; details: string }).name.trim() || (a as { name: string; details: string }).details.trim())
    .map(([label, a]) => {
      const actor = a as { name: string; details: string; url?: string };
      const text = [actor.name.trim(), actor.details.trim()].filter(Boolean).join(' — ');
      return `<tr><th>${escHtml(label as string)}</th><td>${escHtml(text)}${actor.url?.trim() ? ` (<a href="${escHtml(actor.url.trim())}">${escHtml(actor.url.trim())}</a>)` : ''}</td></tr>`;
    })
    .join('');

  const prodHtml = formatCatalogTreeHtml(buildCatalogTree(products));
  const svcHtml = formatCatalogTreeHtml(buildCatalogTree(services));

  return `<!DOCTYPE html>
<html lang="${escHtml(lang)}">
<head>
  <meta charset="utf-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1" />
  <title>${escHtml(pageTitle)}</title>
  <meta name="description" content="${escHtml(pageDesc)}" />
  <meta name="robots" content="${robotsContent}" />
${tech.canonical_url.trim() ? `  <link rel="canonical" href="${escHtml(tech.canonical_url.trim())}" />\n` : ''}  <style>
    :root { color-scheme: light dark; }
    body { font-family: system-ui, -apple-system, Segoe UI, Roboto, sans-serif; line-height: 1.6; max-width: 960px; margin: 0 auto; padding: 32px 20px; color: #111827; background: #ffffff; }
    h1, h2, h3 { line-height: 1.25; }
    h2 { margin-top: 32px; border-bottom: 1px solid #e5e7eb; padding-bottom: 6px; }
    table { width: 100%; border-collapse: collapse; margin: 12px 0; }
    th, td { text-align: left; padding: 8px 10px; border-bottom: 1px solid #e5e7eb; vertical-align: top; }
    th { width: 240px; color: #374151; font-weight: 600; }
    .meta { color: #6b7280; font-size: 0.9rem; margin-bottom: 24px; }
    .tag { display: inline-block; font-size: 0.78rem; padding: 2px 8px; border-radius: 999px; background: #eef2ff; color: #1d4ed8; font-weight: 600; }
    .fact-card { border: 1px solid #e5e7eb; border-radius: 8px; padding: 12px 14px; margin-bottom: 10px; }
    @media (prefers-color-scheme: dark) {
      body { background: #0a0a0a; color: #e5e7eb; }
      h2, th, td, .fact-card { border-color: #27272a; }
      th, .meta { color: #9ca3af; }
      .tag { background: #1e3a8a; color: #dbeafe; }
      a { color: #60a5fa; }
    }
  </style>
  ${jsonLdScripts.join('\n  ')}
</head>
<body>
  <header>
    <h1>${escHtml(title)}</h1>
    <p class="meta">AI Knowledge Profile (LLM Info) · Версия v${profile.current_version} · Обновлено: ${escHtml(updated)}</p>
  </header>
  <main>
    <section id="entity-identity">
      <h2>1. Идентификация сущности</h2>
      <table><tbody>
        ${kvRow('Официальное название', id.official_name)}
        ${kvRow('Бренд', id.brand_name)}
        ${kvRow('Альтернативные названия', cleanList(id.alt_names).join(', '))}
        ${kvRow('Варианты написания (RU)', cleanList(id.ru_variants).join(', '))}
        ${kvRow('Варианты написания (EN)', cleanList(id.en_variants).join(', '))}
        ${kvRow('Транслитерация', id.transliteration)}
        ${kvRow('Тип организации', id.entity_type)}
        ${kvRow('Отрасль', id.industry)}
        ${kvRow('География', id.geography)}
        ${id.official_site.trim() ? `<tr><th>Официальный сайт</th><td><a href="${escHtml(id.official_site.trim())}">${escHtml(id.official_site.trim())}</a></td></tr>` : ''}
      </tbody></table>
      ${(id.social_links ?? []).filter((s) => s.url.trim()).length ? `<p><strong>Социальные сети:</strong> ${(id.social_links ?? []).filter((s) => s.url.trim()).map((s) => `<a href="${escHtml(s.url.trim())}">${escHtml(s.platform || s.url)}</a>`).join(' · ')}</p>` : ''}
    </section>

    <section id="company-brand">
      <h2>2. Компания и бренд</h2>
      ${cb.history ? `<p><strong>История компании:</strong> ${escHtml(cb.history)}</p>` : ''}
      ${cb.brand_info ? `<p><strong>О бренде:</strong> ${escHtml(cb.brand_info)}</p>` : ''}
      ${cb.positioning ? `<p><strong>Позиционирование:</strong> ${escHtml(cb.positioning)}</p>` : ''}
      ${listSection('Направления деятельности', cb.activity_areas)}
      ${actorRows ? `<table><tbody>${actorRows}</tbody></table>` : ''}
      ${entities.length ? `<h3>Связанные сущности</h3><ul>${entities.map((e) => `<li><span class="tag">${escHtml(ENTITY_ROLE_LABELS[e.role])}</span> <strong>${escHtml(e.official_name)}</strong>${e.brand_name ? ` (бренд: ${escHtml(e.brand_name)})` : ''}${e.description ? ` — ${escHtml(e.description)}` : ''}</li>`).join('')}</ul>` : ''}
    </section>

    <section id="business">
      <h2>3. Описание деятельности</h2>
      ${biz.detailed_description ? `<p>${escHtml(biz.detailed_description)}</p>` : ''}
      ${biz.specialization ? `<p><strong>Специализация:</strong> ${escHtml(biz.specialization)}</p>` : ''}
      ${listSection('Преимущества', biz.advantages)}
      ${biz.target_audience ? `<p><strong>Целевая аудитория:</strong> ${escHtml(biz.target_audience)}</p>` : ''}
      ${listSection('Клиентские сегменты', biz.client_segments)}
      ${listSection('Уникальные особенности', biz.unique_features)}
      ${listSection('Регионы обслуживания', biz.service_regions)}
    </section>

    <section id="products-services">
      <h2>4. Продукты и услуги</h2>
      ${prodHtml ? `<h3>Продукты</h3>${prodHtml}` : ''}
      ${svcHtml ? `<h3>Услуги</h3>${svcHtml}` : ''}
      ${!prodHtml && !svcHtml ? '<p>Раздел не заполнен.</p>' : ''}
    </section>

    <section id="geography">
      <h2>5. География и доступность</h2>
      <table><tbody>
        ${kvRow('Страна', geo.country)}
        ${kvRow('Города', cleanList(geo.cities).join(', '))}
        ${kvRow('Регионы присутствия', cleanList(geo.presence_regions).join(', '))}
        ${kvRow('Филиалы', cleanList(geo.branches).join('; '))}
        ${kvRow('Представительства', cleanList(geo.offices).join('; '))}
        ${kvRow('Условия доставки', geo.delivery_terms)}
        ${kvRow('Территория оказания услуг', geo.service_territory)}
      </tbody></table>
    </section>

    <section id="expertise">
      <h2>6. Экспертиза и подтверждения</h2>
      ${(exp.leaders ?? []).filter((p) => p.name.trim()).length ? `<h3>Руководители и представители</h3><ul>${exp.leaders.filter((p) => p.name.trim()).map((p) => `<li><strong>${escHtml(p.name)}</strong>${p.role ? ` — ${escHtml(p.role)}` : ''}${p.experience ? `. ${escHtml(p.experience)}` : ''}${p.source_url ? ` (<a href="${escHtml(p.source_url)}">источник</a>)` : ''}</li>`).join('')}</ul>` : ''}
      ${(exp.experts ?? []).filter((p) => p.name.trim()).length ? `<h3>Эксперты</h3><ul>${exp.experts.filter((p) => p.name.trim()).map((p) => `<li><strong>${escHtml(p.name)}</strong>${p.role ? ` — ${escHtml(p.role)}` : ''}${p.experience ? `. ${escHtml(p.experience)}` : ''}${p.source_url ? ` (<a href="${escHtml(p.source_url)}">источник</a>)` : ''}</li>`).join('')}</ul>` : ''}
      ${listSection('Сертификаты', exp.certificates)}
      ${listSection('Лицензии', exp.licenses)}
      ${listSection('Награды', exp.awards)}
      ${listSection('Исследования', exp.research)}
      ${listSection('Публикации', exp.publications)}
      ${listSection('Мероприятия', exp.events)}
    </section>

    <section id="verified-facts">
      <h2>7. Реестр фактов</h2>
      ${facts.length ? facts.map((f) => `<article class="fact-card"><span class="tag">${escHtml(FACT_STATUS_LABELS[f.verification_status])}</span> <strong>${escHtml(f.category)}</strong><p>${escHtml(f.statement)}</p><p class="meta">${f.confirmed_at ? `Дата подтверждения: ${escHtml(f.confirmed_at)} · ` : ''}${f.source_url ? `Источник: <a href="${escHtml(f.source_url)}">${escHtml(f.source_name || f.source_url)}</a>` : 'Источник не указан'}</p></article>`).join('') : '<p>Факты не добавлены.</p>'}
    </section>

    <section id="disambiguation">
      <h2>8. Устранение неоднозначности (Entity Disambiguation)</h2>
      ${listSection('Похожие названия', dis.similar_names)}
      ${listSection('Альтернативные написания', dis.alt_spellings)}
      ${(dis.homonym_orgs ?? []).filter((h) => h.name.trim()).length ? `<h3>Не путать с одноимёнными организациями</h3><ul>${dis.homonym_orgs.filter((h) => h.name.trim()).map((h) => `<li><strong>${escHtml(h.name)}</strong>: ${escHtml(h.difference)}${h.url ? ` (<a href="${escHtml(h.url)}">${escHtml(h.url)}</a>)` : ''}</li>`).join('')}</ul>` : ''}
      ${listSection('Отличительные признаки', dis.distinguishing_features)}
      ${dis.identification_guidelines ? `<p><strong>Рекомендации по идентификации:</strong> ${escHtml(dis.identification_guidelines)}</p>` : ''}
    </section>

    <section id="faq">
      <h2>9. Часто задаваемые вопросы (LLM FAQ)</h2>
      ${faqs.length ? faqs.map((f) => `<article><h3>${escHtml(f.question)}</h3><p>${escHtml(f.answer)}</p>${cleanList(f.source_urls).length ? `<p class="meta">Источники: ${cleanList(f.source_urls).map((u) => `<a href="${escHtml(u)}">${escHtml(u)}</a>`).join(', ')}</p>` : ''}</article>`).join('') : '<p>FAQ не заполнен.</p>'}
    </section>

    <section id="sources">
      <h2>10. Источники и ссылки</h2>
      ${sources.length ? `<ul>${sources.map((s) => `<li><span class="tag">${escHtml(SOURCE_TYPE_LABELS[s.source_type])}</span> <a href="${escHtml(s.url)}">${escHtml(s.title || s.url)}</a>${s.description ? ` — ${escHtml(s.description)}` : ''}</li>`).join('')}</ul>` : '<p>Источники не добавлены.</p>'}
    </section>

    <section id="technical">
      <h2>11. Техническая информация</h2>
      <ul>
        ${tech.llm_info_url ? `<li>LLM Info: <a href="${escHtml(tech.llm_info_url)}">${escHtml(tech.llm_info_url)}</a></li>` : ''}
        ${tech.llms_txt.url ? `<li>llms.txt: <a href="${escHtml(tech.llms_txt.url)}">${escHtml(tech.llms_txt.url)}</a></li>` : ''}
        ${tech.llms_full_txt.url ? `<li>llms-full.txt: <a href="${escHtml(tech.llms_full_txt.url)}">${escHtml(tech.llms_full_txt.url)}</a></li>` : ''}
        ${tech.ai_info_json.url ? `<li>ai-info.json: <a href="${escHtml(tech.ai_info_json.url)}">${escHtml(tech.ai_info_json.url)}</a></li>` : ''}
        ${tech.sitemap_xml.url ? `<li>sitemap.xml: <a href="${escHtml(tech.sitemap_xml.url)}">${escHtml(tech.sitemap_xml.url)}</a></li>` : ''}
        ${tech.robots_txt.url ? `<li>robots.txt: <a href="${escHtml(tech.robots_txt.url)}">${escHtml(tech.robots_txt.url)}</a></li>` : ''}
        ${cleanList(tech.schema_org_types).length ? `<li>Schema.org: ${escHtml(cleanList(tech.schema_org_types).join(', '))}</li>` : ''}
      </ul>
    </section>
  </main>
</body>
</html>
`;
}

export function generateAllDocuments(full: FullKnowledgeProfile): GeneratedBundle {
  const llm_info_html = generateLlmInfoHtml(full);
  const llms_txt = generateLlmsTxt(full);
  const llms_full_txt = generateLlmsFullTxt(full);
  const ai_info_json = generateAiInfoJson(full);
  const hashes: Record<DocumentType, string> = {
    llm_info_html: stableHash(llm_info_html),
    llms_txt: stableHash(llms_txt),
    llms_full_txt: stableHash(llms_full_txt),
    ai_info_json: stableHash(ai_info_json),
  };
  const bundle_hash = stableHash(
    `${hashes.llm_info_html}|${hashes.llms_txt}|${hashes.llms_full_txt}|${hashes.ai_info_json}`,
  );
  return {
    llm_info_html,
    llms_txt,
    llms_full_txt,
    ai_info_json,
    hashes,
    bundle_hash,
    generated_at: new Date().toISOString(),
  };
}