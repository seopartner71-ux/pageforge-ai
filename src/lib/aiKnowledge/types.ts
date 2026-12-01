export type EntityRole =
  | 'company'
  | 'brand'
  | 'legal_entity'
  | 'manufacturer'
  | 'brand_owner'
  | 'distributor'
  | 'other';

export type FactVerificationStatus =
  | 'confirmed_official'
  | 'confirmed_external'
  | 'company_claim'
  | 'needs_review'
  | 'unverified'
  | 'outdated';

export type SourceType =
  | 'official_site'
  | 'catalog'
  | 'document'
  | 'publication'
  | 'media'
  | 'partner'
  | 'gov_registry'
  | 'other';

export type SourceFreshnessStatus = 'actual' | 'needs_check' | 'outdated' | 'unavailable';
export type DocumentType = 'llm_info_html' | 'llms_txt' | 'llms_full_txt' | 'ai_info_json';
export type PublicationStatus = 'draft' | 'export_only' | 'ready';

export interface SocialLink {
  platform: string;
  url: string;
}

export interface EntityIdentityData {
  official_name: string;
  brand_name: string;
  alt_names: string[];
  ru_variants: string[];
  en_variants: string[];
  transliteration: string;
  entity_type: string;
  industry: string;
  geography: string;
  official_site: string;
  social_links: SocialLink[];
}

export interface OrganizationActor {
  name: string;
  details: string;
  url?: string;
}

export interface CompanyBrandData {
  history: string;
  brand_info: string;
  legal_entity: OrganizationActor;
  manufacturer: OrganizationActor;
  brand_owner: OrganizationActor;
  distributor: OrganizationActor;
  activity_areas: string[];
  positioning: string;
}

export interface BusinessDescriptionData {
  detailed_description: string;
  specialization: string;
  advantages: string[];
  target_audience: string;
  client_segments: string[];
  unique_features: string[];
  service_regions: string[];
}

export interface GeographyAvailabilityData {
  country: string;
  cities: string[];
  presence_regions: string[];
  branches: string[];
  offices: string[];
  delivery_terms: string;
  service_territory: string;
}

export interface ExpertPerson {
  name: string;
  role: string;
  experience: string;
  source_url: string;
}

export interface ExpertiseAuthorityData {
  experts: ExpertPerson[];
  leaders: ExpertPerson[];
  certificates: string[];
  licenses: string[];
  awards: string[];
  research: string[];
  publications: string[];
  events: string[];
}

export interface EntityDisambiguationData {
  similar_names: string[];
  alt_spellings: string[];
  homonym_orgs: Array<{ name: string; difference: string; url?: string }>;
  distinguishing_features: string[];
  identification_guidelines: string;
}

export interface TechnicalResourceStatus {
  url: string;
  status: 'unknown' | 'found' | 'missing' | 'error';
  note?: string;
}

export interface TechnicalInfoData {
  llm_info_url: string;
  llms_txt: TechnicalResourceStatus;
  llms_full_txt: TechnicalResourceStatus;
  ai_info_json: TechnicalResourceStatus;
  sitemap_xml: TechnicalResourceStatus;
  robots_txt: TechnicalResourceStatus;
  schema_org_types: string[];
  page_title: string;
  page_description: string;
  indexable: boolean;
  canonical_url: string;
  updated_date_label: string;
  language: string;
}

export interface ExtractedProposal {
  id: string;
  section:
    | 'identity'
    | 'company_brand'
    | 'business'
    | 'geography'
    | 'expertise'
    | 'product'
    | 'service'
    | 'fact'
    | 'disambiguation';
  field_label: string;
  field_path: string;
  proposed_value: string;
  current_value?: string;
  source_url: string;
  kind: 'fact' | 'company_claim' | 'needs_review';
  conflict_note?: string | null;
  status: 'pending' | 'accepted' | 'rejected';
}

export interface KnowledgeProfileRow {
  id: string;
  user_id: string;
  project_id: string | null;
  name: string;
  domain: string;
  site_url: string;
  status: string;
  publication_status: PublicationStatus;
  current_version: number;
  identity: EntityIdentityData;
  company_brand: CompanyBrandData;
  business: BusinessDescriptionData;
  geography: GeographyAvailabilityData;
  expertise: ExpertiseAuthorityData;
  disambiguation: EntityDisambiguationData;
  technical: TechnicalInfoData;
  pending_proposals: ExtractedProposal[];
  last_analyzed_at: string | null;
  created_at: string;
  updated_at: string;
}

export interface KnowledgeEntityRow {
  id: string;
  profile_id: string;
  user_id: string;
  role: EntityRole;
  official_name: string;
  brand_name: string;
  alt_names: string[];
  ru_variants: string[];
  en_variants: string[];
  transliteration: string;
  entity_type: string;
  industry: string;
  geography: string;
  official_url: string;
  social_links: SocialLink[];
  description: string;
  sort_order: number;
  created_at: string;
  updated_at: string;
}

export interface CatalogSpec {
  key: string;
  value: string;
}

export interface KnowledgeCatalogItemRow {
  id: string;
  profile_id: string;
  user_id: string;
  parent_id: string | null;
  is_category: boolean;
  name: string;
  description: string;
  specs: CatalogSpec[];
  tech_params: string;
  purpose: string;
  price_text: string;
  page_url: string;
  sort_order: number;
  created_at: string;
  updated_at: string;
}

export interface KnowledgeSourceRow {
  id: string;
  profile_id: string;
  user_id: string;
  url: string;
  source_type: SourceType;
  title: string;
  description: string;
  discovered_at: string;
  freshness_status: SourceFreshnessStatus;
  created_at: string;
  updated_at: string;
}

export interface KnowledgeFactRow {
  id: string;
  profile_id: string;
  user_id: string;
  statement: string;
  category: string;
  source_id: string | null;
  source_name: string;
  source_url: string;
  confirmed_at: string | null;
  verification_status: FactVerificationStatus;
  comment: string;
  last_updated_at: string;
  created_at: string;
  updated_at: string;
}

export interface KnowledgeFaqRow {
  id: string;
  profile_id: string;
  user_id: string;
  topic_key: string;
  question: string;
  answer: string;
  source_urls: string[];
  is_ai_generated: boolean;
  sort_order: number;
  created_at: string;
  updated_at: string;
}

export interface KnowledgeVersionRow {
  id: string;
  profile_id: string;
  user_id: string;
  version_number: number;
  change_summary: string;
  author_email: string;
  snapshot: FullKnowledgeSnapshot;
  created_at: string;
}

export interface KnowledgeDocumentRow {
  id: string;
  profile_id: string;
  user_id: string;
  version_number: number;
  doc_type: DocumentType;
  content: string;
  content_hash: string;
  meta: Record<string, unknown>;
  generated_at: string;
  updated_at: string;
}

export interface FullKnowledgeProfile {
  profile: KnowledgeProfileRow;
  entities: KnowledgeEntityRow[];
  products: KnowledgeCatalogItemRow[];
  services: KnowledgeCatalogItemRow[];
  sources: KnowledgeSourceRow[];
  facts: KnowledgeFactRow[];
  faqs: KnowledgeFaqRow[];
}

export interface FullKnowledgeSnapshot {
  profile: Pick<
    KnowledgeProfileRow,
    | 'name'
    | 'domain'
    | 'site_url'
    | 'status'
    | 'publication_status'
    | 'identity'
    | 'company_brand'
    | 'business'
    | 'geography'
    | 'expertise'
    | 'disambiguation'
    | 'technical'
  >;
  entities: KnowledgeEntityRow[];
  products: KnowledgeCatalogItemRow[];
  services: KnowledgeCatalogItemRow[];
  sources: KnowledgeSourceRow[];
  facts: KnowledgeFactRow[];
  faqs: KnowledgeFaqRow[];
}

export const FACT_STATUS_LABELS: Record<FactVerificationStatus, string> = {
  confirmed_official: 'Подтверждено официальным источником',
  confirmed_external: 'Подтверждено внешним источником',
  company_claim: 'Заявление компании',
  needs_review: 'Требует проверки',
  unverified: 'Не подтверждено',
  outdated: 'Устарело',
};

export const SOURCE_TYPE_LABELS: Record<SourceType, string> = {
  official_site: 'Официальный сайт',
  catalog: 'Страница каталога',
  document: 'Документ',
  publication: 'Публикация',
  media: 'СМИ',
  partner: 'Партнёрский ресурс',
  gov_registry: 'Государственный реестр',
  other: 'Другой авторитетный источник',
};

export const SOURCE_FRESHNESS_LABELS: Record<SourceFreshnessStatus, string> = {
  actual: 'Актуален',
  needs_check: 'Требует проверки',
  outdated: 'Устарел',
  unavailable: 'Недоступен',
};

export const ENTITY_ROLE_LABELS: Record<EntityRole, string> = {
  company: 'Компания',
  brand: 'Бренд',
  legal_entity: 'Юридическое лицо',
  manufacturer: 'Производитель',
  brand_owner: 'Владелец бренда',
  distributor: 'Дистрибьютор / продавец',
  other: 'Связанная сущность',
};

export const CANONICAL_FAQ_TOPICS: Array<{ key: string; question: string }> = [
  { key: 'about', question: 'Что представляет собой компания?' },
  { key: 'offerings', question: 'Какие товары и услуги предлагает?' },
  { key: 'regions', question: 'В каких регионах работает?' },
  { key: 'manufacturer', question: 'Кто производитель?' },
  { key: 'differentiation', question: 'Чем отличается от конкурентов?' },
  { key: 'contacts', question: 'Как связаться?' },
  { key: 'where_to_buy', question: 'Где купить?' },
  { key: 'quality', question: 'Какие есть подтверждения качества?' },
  { key: 'special_notes', question: 'Какие особенности деятельности важно учитывать?' },
];

export function createEmptyIdentity(siteUrl = ''): EntityIdentityData {
  return {
    official_name: '',
    brand_name: '',
    alt_names: [],
    ru_variants: [],
    en_variants: [],
    transliteration: '',
    entity_type: '',
    industry: '',
    geography: '',
    official_site: siteUrl,
    social_links: [],
  };
}

export function createEmptyCompanyBrand(): CompanyBrandData {
  return {
    history: '',
    brand_info: '',
    legal_entity: { name: '', details: '' },
    manufacturer: { name: '', details: '' },
    brand_owner: { name: '', details: '' },
    distributor: { name: '', details: '' },
    activity_areas: [],
    positioning: '',
  };
}

export function createEmptyBusiness(): BusinessDescriptionData {
  return {
    detailed_description: '',
    specialization: '',
    advantages: [],
    target_audience: '',
    client_segments: [],
    unique_features: [],
    service_regions: [],
  };
}

export function createEmptyGeography(): GeographyAvailabilityData {
  return {
    country: '',
    cities: [],
    presence_regions: [],
    branches: [],
    offices: [],
    delivery_terms: '',
    service_territory: '',
  };
}

export function createEmptyExpertise(): ExpertiseAuthorityData {
  return {
    experts: [],
    leaders: [],
    certificates: [],
    licenses: [],
    awards: [],
    research: [],
    publications: [],
    events: [],
  };
}

export function createEmptyDisambiguation(): EntityDisambiguationData {
  return {
    similar_names: [],
    alt_spellings: [],
    homonym_orgs: [],
    distinguishing_features: [],
    identification_guidelines: '',
  };
}

export function createEmptyTechnical(siteUrl = ''): TechnicalInfoData {
  const base = siteUrl.replace(/\/+$/, '');
  return {
    llm_info_url: base ? `${base}/llm-info` : '',
    llms_txt: { url: base ? `${base}/llms.txt` : '', status: 'unknown' },
    llms_full_txt: { url: base ? `${base}/llms-full.txt` : '', status: 'unknown' },
    ai_info_json: { url: base ? `${base}/ai-info.json` : '', status: 'unknown' },
    sitemap_xml: { url: base ? `${base}/sitemap.xml` : '', status: 'unknown' },
    robots_txt: { url: base ? `${base}/robots.txt` : '', status: 'unknown' },
    schema_org_types: [],
    page_title: '',
    page_description: '',
    indexable: true,
    canonical_url: base ? `${base}/llm-info` : '',
    updated_date_label: new Date().toISOString().slice(0, 10),
    language: 'ru',
  };
}

export function normalizeProfileRow(raw: Record<string, unknown>): KnowledgeProfileRow {
  const siteUrl = String(raw.site_url ?? '');
  const emptyId = createEmptyIdentity(siteUrl);
  const emptyCb = createEmptyCompanyBrand();
  const emptyBiz = createEmptyBusiness();
  const emptyGeo = createEmptyGeography();
  const emptyExp = createEmptyExpertise();
  const emptyDis = createEmptyDisambiguation();
  const emptyTech = createEmptyTechnical(siteUrl);

  const rawCb = (raw.company_brand ?? {}) as Partial<CompanyBrandData>;
  const rawTech = (raw.technical ?? {}) as Partial<TechnicalInfoData>;

  return {
    id: String(raw.id),
    user_id: String(raw.user_id),
    project_id: raw.project_id ? String(raw.project_id) : null,
    name: String(raw.name ?? ''),
    domain: String(raw.domain ?? ''),
    site_url: siteUrl,
    status: String(raw.status ?? 'draft'),
    publication_status: (raw.publication_status as PublicationStatus) || 'export_only',
    current_version: Number(raw.current_version ?? 1),
    identity: { ...emptyId, ...((raw.identity as Partial<EntityIdentityData>) ?? {}) },
    company_brand: {
      ...emptyCb,
      ...rawCb,
      legal_entity: { ...emptyCb.legal_entity, ...(rawCb.legal_entity ?? {}) },
      manufacturer: { ...emptyCb.manufacturer, ...(rawCb.manufacturer ?? {}) },
      brand_owner: { ...emptyCb.brand_owner, ...(rawCb.brand_owner ?? {}) },
      distributor: { ...emptyCb.distributor, ...(rawCb.distributor ?? {}) },
    },
    business: { ...emptyBiz, ...((raw.business as Partial<BusinessDescriptionData>) ?? {}) },
    geography: { ...emptyGeo, ...((raw.geography as Partial<GeographyAvailabilityData>) ?? {}) },
    expertise: { ...emptyExp, ...((raw.expertise as Partial<ExpertiseAuthorityData>) ?? {}) },
    disambiguation: {
      ...emptyDis,
      ...((raw.disambiguation as Partial<EntityDisambiguationData>) ?? {}),
    },
    technical: {
      ...emptyTech,
      ...rawTech,
      llms_txt: { ...emptyTech.llms_txt, ...(rawTech.llms_txt ?? {}) },
      llms_full_txt: { ...emptyTech.llms_full_txt, ...(rawTech.llms_full_txt ?? {}) },
      ai_info_json: { ...emptyTech.ai_info_json, ...(rawTech.ai_info_json ?? {}) },
      sitemap_xml: { ...emptyTech.sitemap_xml, ...(rawTech.sitemap_xml ?? {}) },
      robots_txt: { ...emptyTech.robots_txt, ...(rawTech.robots_txt ?? {}) },
    },
    pending_proposals: Array.isArray(raw.pending_proposals)
      ? (raw.pending_proposals as ExtractedProposal[])
      : [],
    last_analyzed_at: raw.last_analyzed_at ? String(raw.last_analyzed_at) : null,
    created_at: String(raw.created_at ?? ''),
    updated_at: String(raw.updated_at ?? ''),
  };
}