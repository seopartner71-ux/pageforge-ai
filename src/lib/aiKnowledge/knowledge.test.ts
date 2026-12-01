import { describe, expect, it } from 'vitest';
import { generateAllDocuments, buildCatalogTree } from './generators';
import { evaluateKnowledgeQuality, isValidHttpUrl } from './quality';
import { applyProposalToProfile } from './proposals';
import { buildKnowledgeClientReport } from './clientReport';
import {
  createEmptyBusiness,
  createEmptyCompanyBrand,
  createEmptyDisambiguation,
  createEmptyExpertise,
  createEmptyGeography,
  createEmptyIdentity,
  createEmptyTechnical,
  type FullKnowledgeProfile,
  type KnowledgeDocumentRow,
} from './types';

function makeSampleProfile(): FullKnowledgeProfile {
  const identity = createEmptyIdentity('https://acme-industrial.ru');
  identity.official_name = 'ООО «Акме Индастриал»';
  identity.brand_name = 'ACME Industrial';
  identity.alt_names = ['Акме Пром'];
  identity.ru_variants = ['Акме Индастриал'];
  identity.en_variants = ['ACME Industrial'];
  identity.industry = 'Промышленное оборудование';
  identity.geography = 'Россия';

  const company_brand = createEmptyCompanyBrand();
  company_brand.legal_entity = { name: 'ООО «Акме Индастриал»', details: 'ИНН 7701234567' };
  company_brand.manufacturer = { name: 'Завод «Акме-Маш»', details: 'г. Тула' };
  company_brand.brand_owner = { name: 'ООО «Акме Групп»', details: 'Правообладатель ТЗ' };
  company_brand.distributor = { name: 'ТД «ПромСнаб»', details: 'Официальный дилер' };

  const business = createEmptyBusiness();
  business.detailed_description = 'Производство и поставка промышленных насосов для ЖКХ и энергетики.';
  business.specialization = 'Центробежные насосы';

  const geography = createEmptyGeography();
  geography.country = 'Россия';
  geography.cities = ['Москва', 'Тула'];

  const expertise = createEmptyExpertise();
  expertise.certificates = ['ISO 9001:2015'];

  const disambiguation = createEmptyDisambiguation();
  disambiguation.homonym_orgs = [
    { name: 'ACME Corp (США)', difference: 'Не связана с российским производителем насосов' },
  ];
  disambiguation.distinguishing_features = ['Собственное производство в Туле', 'ИНН 7701234567'];

  const technical = createEmptyTechnical('https://acme-industrial.ru');
  technical.updated_date_label = '2026-12-01';

  return {
    profile: {
      id: 'p1',
      user_id: 'u1',
      project_id: null,
      name: 'ACME Industrial',
      domain: 'acme-industrial.ru',
      site_url: 'https://acme-industrial.ru',
      status: 'active',
      publication_status: 'export_only',
      current_version: 2,
      identity,
      company_brand,
      business,
      geography,
      expertise,
      disambiguation,
      technical,
      pending_proposals: [],
      last_analyzed_at: null,
      created_at: '2026-11-01T00:00:00Z',
      updated_at: '2026-12-01T00:00:00Z',
    },
    entities: [],
    products: [
      {
        id: 'cat-1',
        profile_id: 'p1',
        user_id: 'u1',
        parent_id: null,
        is_category: true,
        name: 'Насосное оборудование',
        description: 'Основной каталог',
        specs: [],
        tech_params: '',
        purpose: '',
        price_text: '',
        page_url: 'https://acme-industrial.ru/catalog/pumps',
        sort_order: 1,
        created_at: '2026-11-01T00:00:00Z',
        updated_at: '2026-11-01T00:00:00Z',
      },
      {
        id: 'prod-1',
        profile_id: 'p1',
        user_id: 'u1',
        parent_id: 'cat-1',
        is_category: false,
        name: 'Насос ЦН-200',
        description: 'Центробежный насос высокого давления',
        specs: [{ key: 'Мощность', value: '15 кВт' }],
        tech_params: 'Напор 45 м',
        purpose: 'Котельные и теплосети',
        price_text: 'от 145 000 ₽',
        page_url: 'https://acme-industrial.ru/catalog/pumps/cn-200',
        sort_order: 2,
        created_at: '2026-11-01T00:00:00Z',
        updated_at: '2026-11-01T00:00:00Z',
      },
    ],
    services: [],
    sources: [
      {
        id: 's1',
        profile_id: 'p1',
        user_id: 'u1',
        url: 'https://acme-industrial.ru/about',
        source_type: 'official_site',
        title: 'О компании',
        description: 'Официальная страница',
        discovered_at: '2026-11-10T00:00:00Z',
        freshness_status: 'actual',
        created_at: '2026-11-10T00:00:00Z',
        updated_at: '2026-11-10T00:00:00Z',
      },
      {
        id: 's2',
        profile_id: 'p1',
        user_id: 'u1',
        url: 'https://acme-industrial.ru/certificates',
        source_type: 'document',
        title: 'Сертификаты ISO',
        description: 'Реестр сертификатов',
        discovered_at: '2026-11-10T00:00:00Z',
        freshness_status: 'actual',
        created_at: '2026-11-10T00:00:00Z',
        updated_at: '2026-11-10T00:00:00Z',
      },
    ],
    facts: [
      {
        id: 'f1',
        profile_id: 'p1',
        user_id: 'u1',
        statement: 'Завод выпускает насосы серии ЦН с 2014 года',
        category: 'Производство',
        source_id: 's1',
        source_name: 'О компании',
        source_url: 'https://acme-industrial.ru/about',
        confirmed_at: '2026-11-15',
        verification_status: 'confirmed_official',
        comment: '',
        last_updated_at: '2026-11-15T00:00:00Z',
        created_at: '2026-11-15T00:00:00Z',
        updated_at: '2026-11-15T00:00:00Z',
      },
      {
        id: 'f2',
        profile_id: 'p1',
        user_id: 'u1',
        statement: 'Производство сертифицировано по ISO 9001:2015',
        category: 'Качество',
        source_id: 's2',
        source_name: 'Сертификаты ISO',
        source_url: 'https://acme-industrial.ru/certificates',
        confirmed_at: '2026-11-15',
        verification_status: 'confirmed_external',
        comment: '',
        last_updated_at: '2026-11-15T00:00:00Z',
        created_at: '2026-11-15T00:00:00Z',
        updated_at: '2026-11-15T00:00:00Z',
      },
      {
        id: 'f3',
        profile_id: 'p1',
        user_id: 'u1',
        statement: 'Доставка осуществляется по всей РФ',
        category: 'Логистика',
        source_id: 's1',
        source_name: 'О компании',
        source_url: 'https://acme-industrial.ru/about',
        confirmed_at: '2026-11-15',
        verification_status: 'confirmed_official',
        comment: '',
        last_updated_at: '2026-11-15T00:00:00Z',
        created_at: '2026-11-15T00:00:00Z',
        updated_at: '2026-11-15T00:00:00Z',
      },
    ],
    faqs: [
      {
        id: 'q1',
        profile_id: 'p1',
        user_id: 'u1',
        topic_key: 'about',
        question: 'Что представляет собой компания?',
        answer: 'ООО «Акме Индастриал» производит промышленные насосы под брендом ACME Industrial.',
        source_urls: ['https://acme-industrial.ru/about'],
        is_ai_generated: false,
        sort_order: 1,
        created_at: '2026-11-15T00:00:00Z',
        updated_at: '2026-11-15T00:00:00Z',
      },
      {
        id: 'q2',
        profile_id: 'p1',
        user_id: 'u1',
        topic_key: 'manufacturer',
        question: 'Кто производитель?',
        answer: 'Производитель — Завод «Акме-Маш» (г. Тула), дистрибьютор — ТД «ПромСнаб».',
        source_urls: ['https://acme-industrial.ru/about'],
        is_ai_generated: false,
        sort_order: 2,
        created_at: '2026-11-15T00:00:00Z',
        updated_at: '2026-11-15T00:00:00Z',
      },
      {
        id: 'q3',
        profile_id: 'p1',
        user_id: 'u1',
        topic_key: 'regions',
        question: 'В каких регионах работает?',
        answer: 'Россия: офисы в Москве и Туле, доставка по РФ.',
        source_urls: ['https://acme-industrial.ru/about'],
        is_ai_generated: false,
        sort_order: 3,
        created_at: '2026-11-15T00:00:00Z',
        updated_at: '2026-11-15T00:00:00Z',
      },
      {
        id: 'q4',
        profile_id: 'p1',
        user_id: 'u1',
        topic_key: 'quality',
        question: 'Какие есть подтверждения качества?',
        answer: 'Сертификат ISO 9001:2015.',
        source_urls: ['https://acme-industrial.ru/certificates'],
        is_ai_generated: false,
        sort_order: 4,
        created_at: '2026-11-15T00:00:00Z',
        updated_at: '2026-11-15T00:00:00Z',
      },
    ],
  };
}

describe('AI Knowledge Profile generators & quality rules', () => {
  it('keeps pending AI conclusions separate from saved facts in client reports', () => {
    const full = makeSampleProfile();
    full.profile.pending_proposals = [{ id: 'pending-1', section: 'fact', field_label: 'Гарантия', field_path: 'statement', proposed_value: 'Гарантия 20 лет', source_url: 'https://acme-industrial.ru/warranty', kind: 'needs_review', status: 'pending', conflict_note: 'Не совпадает с условиями компании' }];
    const report = buildKnowledgeClientReport(full, [], new Date('2026-12-01'));
    expect(report.quality.totalFactsCount).toBe(3);
    expect(report.quality.verifiedFactsCount).toBe(3);
    expect(report.pending).toHaveLength(1);
    expect(report.tasks.find(t => t.id === 'review_proposals')?.priority).toBe('P1');
    expect(full.facts.some(f => f.statement === 'Гарантия 20 лет')).toBe(false);
  });

  it('bases corrective tasks on quality evidence and does not claim publication was measured', () => {
    const full = makeSampleProfile();
    full.facts = [];
    full.profile.technical.llm_info_url = 'not-a-url';
    const report = buildKnowledgeClientReport(full, [], new Date('2026-12-01'));
    expect(report.tasks.find(t => t.id === 'verified_facts')?.priority).toBe('P1');
    expect(report.tasks.find(t => t.id === 'publish_bundle')?.urls).not.toContain('not-a-url');
    expect(report.quality.verifiedFactsCount).toBe(0);
    expect(report.tasks.find(t => t.id === 'publish_bundle')?.priority).toBe('P3');
  });

  it('keeps legal entity, manufacturer, brand owner and distributor strictly separate across all 4 outputs', () => {
    const full = makeSampleProfile();
    const bundle = generateAllDocuments(full);

    expect(bundle.llm_info_html).toContain('ООО «Акме Индастриал»');
    expect(bundle.llm_info_html).toContain('Завод «Акме-Маш»');
    expect(bundle.llm_info_html).toContain('ООО «Акме Групп»');
    expect(bundle.llm_info_html).toContain('ТД «ПромСнаб»');
    expect(bundle.llms_txt).toContain('Производитель: Завод «Акме-Маш»');
    expect(bundle.llms_full_txt).toContain('Владелец бренда: ООО «Акме Групп»');

    const parsed = JSON.parse(bundle.ai_info_json);
    expect(parsed.company_and_brand.legal_entity.name).toBe('ООО «Акме Индастриал»');
    expect(parsed.company_and_brand.manufacturer.name).toBe('Завод «Акме-Маш»');
    expect(parsed.company_and_brand.brand_owner.name).toBe('ООО «Акме Групп»');
    expect(parsed.company_and_brand.distributor.name).toBe('ТД «ПромСнаб»');
    expect(parsed.products).toHaveLength(1);
    expect(parsed.products[0].children).toHaveLength(1);
    expect(parsed.products[0].children[0].name).toBe('Насос ЦН-200');
  });

  it('builds nested catalog tree cleanly and guards self-referencing parent_id', () => {
    const full = makeSampleProfile();
    const tree = buildCatalogTree(full.products);
    expect(tree).toHaveLength(1);
    expect(tree[0]?.children[0]?.item.name).toBe('Насос ЦН-200');
  });

  it('detects synced vs drifted saved documents and never presents completeness as AI visibility', () => {
    const full = makeSampleProfile();
    const bundle = generateAllDocuments(full);
    const savedDocs: KnowledgeDocumentRow[] = (
      ['llm_info_html', 'llms_txt', 'llms_full_txt', 'ai_info_json'] as const
    ).map((docType) => ({
      id: `doc-${docType}`,
      profile_id: 'p1',
      user_id: 'u1',
      version_number: 2,
      doc_type: docType,
      content: bundle[docType],
      content_hash: bundle.hashes[docType],
      meta: {},
      generated_at: '2026-12-01T00:00:00Z',
      updated_at: '2026-12-01T00:00:00Z',
    }));

    const syncedReport = evaluateKnowledgeQuality(full, savedDocs, new Date('2026-12-01T12:00:00Z'));
    expect(syncedReport.docsSyncStatus).toBe('synced');
    expect(syncedReport.technicalCompletenessPct).toBe(100);
    expect(syncedReport.visibilityDisclaimer).toContain('НЕ является показателем реальной видимости');

    // Mutate profile after saving docs -> must flag drift
    full.profile.identity.brand_name = 'ACME Industrial Pro';
    const driftedReport = evaluateKnowledgeQuality(full, savedDocs, new Date('2026-12-01T12:00:00Z'));
    expect(driftedReport.docsSyncStatus).toBe('outdated');
    expect(driftedReport.checks.find((c) => c.id === 'docs_consistency')?.status).toBe('warning');
  });

  it('flags invalid URLs and outdated facts in quality checks', () => {
    const full = makeSampleProfile();
    full.facts[0]!.verification_status = 'outdated';
    full.sources.push({
      id: 'bad',
      profile_id: 'p1',
      user_id: 'u1',
      url: 'not-a-valid-url',
      source_type: 'other',
      title: 'Битая ссылка',
      description: '',
      discovered_at: '2026-12-01T00:00:00Z',
      freshness_status: 'actual',
      created_at: '2026-12-01T00:00:00Z',
      updated_at: '2026-12-01T00:00:00Z',
    });

    const report = evaluateKnowledgeQuality(full, [], new Date('2026-12-01T12:00:00Z'));
    expect(isValidHttpUrl('not-a-valid-url')).toBe(false);
    expect(report.invalidUrls).toContain('not-a-valid-url');
    expect(report.checks.find((c) => c.id === 'links')?.status).toBe('error');
    expect(report.checks.find((c) => c.id === 'freshness')?.status).toBe('warning');
  });

  it('applies user-approved proposals into the right section or creates fact/product records', () => {
    const full = makeSampleProfile();
    const roleOutcome = applyProposalToProfile(full.profile, {
      id: 'prop-1',
      section: 'company_brand',
      field_label: 'Производитель',
      field_path: 'manufacturer',
      proposed_value: 'АО «ТулаНасос»',
      source_url: 'https://acme-industrial.ru/factory',
      kind: 'fact',
      status: 'pending',
    });
    expect(roleOutcome.profilePatch.company_brand?.manufacturer.name).toBe('АО «ТулаНасос»');
    expect(roleOutcome.profilePatch.company_brand?.legal_entity.name).toBe('ООО «Акме Индастриал»');

    const claimOutcome = applyProposalToProfile(full.profile, {
      id: 'prop-2',
      section: 'fact',
      field_label: 'Преимущества',
      field_path: 'statement',
      proposed_value: 'Гарантия 5 лет на корпус',
      source_url: 'https://acme-industrial.ru/warranty',
      kind: 'company_claim',
      status: 'pending',
    });
    expect(claimOutcome.newFact?.verification_status).toBe('company_claim');
    expect(claimOutcome.newFact?.source_url).toBe('https://acme-industrial.ru/warranty');
  });
});