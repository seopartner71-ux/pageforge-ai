import type {
  ExtractedProposal,
  FullKnowledgeProfile,
  FullKnowledgeSnapshot,
  KnowledgeProfileRow,
} from './types';

function addUnique(arr: string[], value: string): string[] {
  const clean = value.trim();
  if (!clean) return arr;
  const exists = arr.some((x) => x.trim().toLowerCase() === clean.toLowerCase());
  return exists ? arr : [...arr, clean];
}

export function createProfileSnapshot(full: FullKnowledgeProfile): FullKnowledgeSnapshot {
  const { profile, entities, products, services, sources, facts, faqs } = full;
  return {
    profile: {
      name: profile.name,
      domain: profile.domain,
      site_url: profile.site_url,
      status: profile.status,
      publication_status: profile.publication_status,
      identity: structuredClone(profile.identity),
      company_brand: structuredClone(profile.company_brand),
      business: structuredClone(profile.business),
      geography: structuredClone(profile.geography),
      expertise: structuredClone(profile.expertise),
      disambiguation: structuredClone(profile.disambiguation),
      technical: structuredClone(profile.technical),
    },
    entities: structuredClone(entities),
    products: structuredClone(products),
    services: structuredClone(services),
    sources: structuredClone(sources),
    facts: structuredClone(facts),
    faqs: structuredClone(faqs),
  };
}

export interface ProposalApplyOutcome {
  profilePatch: Partial<
    Pick<
      KnowledgeProfileRow,
      'identity' | 'company_brand' | 'business' | 'geography' | 'expertise' | 'disambiguation'
    >
  >;
  newFact?: {
    statement: string;
    category: string;
    source_url: string;
    verification_status: 'confirmed_official' | 'company_claim' | 'needs_review';
  };
  newProduct?: { name: string; page_url: string; description: string };
  newService?: { name: string; page_url: string; description: string };
}

export function applyProposalToProfile(
  profile: KnowledgeProfileRow,
  proposal: ExtractedProposal,
): ProposalApplyOutcome {
  const val = proposal.proposed_value.trim();
  const patch: ProposalApplyOutcome['profilePatch'] = {};

  if (proposal.section === 'fact') {
    return {
      profilePatch: patch,
      newFact: {
        statement: val,
        category: proposal.field_label || 'С сайта',
        source_url: proposal.source_url,
        verification_status:
          proposal.kind === 'fact'
            ? 'confirmed_official'
            : proposal.kind === 'company_claim'
              ? 'company_claim'
              : 'needs_review',
      },
    };
  }

  if (proposal.section === 'product') {
    return {
      profilePatch: patch,
      newProduct: {
        name: val,
        page_url: proposal.source_url,
        description: proposal.field_label || '',
      },
    };
  }

  if (proposal.section === 'service') {
    return {
      profilePatch: patch,
      newService: {
        name: val,
        page_url: proposal.source_url,
        description: proposal.field_label || '',
      },
    };
  }

  if (proposal.section === 'identity') {
    const next = structuredClone(profile.identity);
    switch (proposal.field_path) {
      case 'official_name':
        next.official_name = val;
        break;
      case 'brand_name':
        next.brand_name = val;
        break;
      case 'entity_type':
        next.entity_type = val;
        break;
      case 'industry':
        next.industry = val;
        break;
      case 'geography':
        next.geography = val;
        break;
      case 'transliteration':
        next.transliteration = val;
        break;
      case 'alt_names':
        next.alt_names = addUnique(next.alt_names, val);
        break;
      case 'ru_variants':
        next.ru_variants = addUnique(next.ru_variants, val);
        break;
      case 'en_variants':
        next.en_variants = addUnique(next.en_variants, val);
        break;
      default:
        next.alt_names = addUnique(next.alt_names, val);
    }
    patch.identity = next;
    return { profilePatch: patch };
  }

  if (proposal.section === 'company_brand') {
    const next = structuredClone(profile.company_brand);
    switch (proposal.field_path) {
      case 'history':
        next.history = val;
        break;
      case 'brand_info':
        next.brand_info = val;
        break;
      case 'positioning':
        next.positioning = val;
        break;
      case 'legal_entity':
        next.legal_entity = { ...next.legal_entity, name: val, url: proposal.source_url || next.legal_entity.url };
        break;
      case 'manufacturer':
        next.manufacturer = { ...next.manufacturer, name: val, url: proposal.source_url || next.manufacturer.url };
        break;
      case 'brand_owner':
        next.brand_owner = { ...next.brand_owner, name: val, url: proposal.source_url || next.brand_owner.url };
        break;
      case 'distributor':
        next.distributor = { ...next.distributor, name: val, url: proposal.source_url || next.distributor.url };
        break;
      case 'activity_areas':
        next.activity_areas = addUnique(next.activity_areas, val);
        break;
      default:
        next.brand_info = next.brand_info ? `${next.brand_info}\n${val}` : val;
    }
    patch.company_brand = next;
    return { profilePatch: patch };
  }

  if (proposal.section === 'business') {
    const next = structuredClone(profile.business);
    switch (proposal.field_path) {
      case 'detailed_description':
        next.detailed_description = val;
        break;
      case 'specialization':
        next.specialization = val;
        break;
      case 'target_audience':
        next.target_audience = val;
        break;
      case 'advantages':
        next.advantages = addUnique(next.advantages, val);
        break;
      case 'client_segments':
        next.client_segments = addUnique(next.client_segments, val);
        break;
      case 'unique_features':
        next.unique_features = addUnique(next.unique_features, val);
        break;
      case 'service_regions':
        next.service_regions = addUnique(next.service_regions, val);
        break;
      default:
        next.detailed_description = next.detailed_description ? `${next.detailed_description}\n${val}` : val;
    }
    patch.business = next;
    return { profilePatch: patch };
  }

  if (proposal.section === 'geography') {
    const next = structuredClone(profile.geography);
    switch (proposal.field_path) {
      case 'country':
        next.country = val;
        break;
      case 'cities':
        next.cities = addUnique(next.cities, val);
        break;
      case 'presence_regions':
        next.presence_regions = addUnique(next.presence_regions, val);
        break;
      case 'branches':
        next.branches = addUnique(next.branches, val);
        break;
      case 'offices':
        next.offices = addUnique(next.offices, val);
        break;
      case 'delivery_terms':
        next.delivery_terms = val;
        break;
      case 'service_territory':
        next.service_territory = val;
        break;
      default:
        next.presence_regions = addUnique(next.presence_regions, val);
    }
    patch.geography = next;
    return { profilePatch: patch };
  }

  if (proposal.section === 'expertise') {
    const next = structuredClone(profile.expertise);
    switch (proposal.field_path) {
      case 'certificates':
        next.certificates = addUnique(next.certificates, val);
        break;
      case 'licenses':
        next.licenses = addUnique(next.licenses, val);
        break;
      case 'awards':
        next.awards = addUnique(next.awards, val);
        break;
      case 'publications':
        next.publications = addUnique(next.publications, val);
        break;
      case 'research':
        next.research = addUnique(next.research, val);
        break;
      case 'events':
        next.events = addUnique(next.events, val);
        break;
      default:
        next.certificates = addUnique(next.certificates, val);
    }
    patch.expertise = next;
    return { profilePatch: patch };
  }

  if (proposal.section === 'disambiguation') {
    const next = structuredClone(profile.disambiguation);
    switch (proposal.field_path) {
      case 'similar_names':
        next.similar_names = addUnique(next.similar_names, val);
        break;
      case 'alt_spellings':
        next.alt_spellings = addUnique(next.alt_spellings, val);
        break;
      case 'distinguishing_features':
        next.distinguishing_features = addUnique(next.distinguishing_features, val);
        break;
      case 'identification_guidelines':
        next.identification_guidelines = val;
        break;
      default:
        next.distinguishing_features = addUnique(next.distinguishing_features, val);
    }
    patch.disambiguation = next;
  }

  return { profilePatch: patch };
}