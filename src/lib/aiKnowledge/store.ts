import { supabase } from '@/integrations/supabase/client';
import { applyProposalToProfile, createProfileSnapshot } from './proposals';
import {
  createEmptyBusiness,
  createEmptyCompanyBrand,
  createEmptyDisambiguation,
  createEmptyExpertise,
  createEmptyGeography,
  createEmptyIdentity,
  createEmptyTechnical,
  normalizeProfileRow,
  type DocumentType,
  type EntityRole,
  type ExtractedProposal,
  type FactVerificationStatus,
  type FullKnowledgeProfile,
  type KnowledgeCatalogItemRow,
  type KnowledgeDocumentRow,
  type KnowledgeEntityRow,
  type KnowledgeFactRow,
  type KnowledgeFaqRow,
  type KnowledgeProfileRow,
  type KnowledgeSourceRow,
  type KnowledgeVersionRow,
  type SourceFreshnessStatus,
  type SourceType,
} from './types';

export interface ProfileSummaryItem {
  profile: KnowledgeProfileRow;
  verifiedFactsCount: number;
  totalFactsCount: number;
  sourcesCount: number;
  catalogCount: number;
  faqCount: number;
  docsCount: number;
}

export function extractDomain(rawUrl: string): { siteUrl: string; domain: string } {
  const trimmed = rawUrl.trim();
  if (!trimmed) return { siteUrl: '', domain: '' };
  const withProto = /^https?:\/\//i.test(trimmed) ? trimmed : `https://${trimmed}`;
  try {
    const u = new URL(withProto);
    return { siteUrl: u.origin, domain: u.hostname.replace(/^www\./i, '') };
  } catch {
    return { siteUrl: trimmed, domain: trimmed.replace(/^https?:\/\//i, '').split('/')[0] ?? '' };
  }
}

export async function listKnowledgeProfiles(): Promise<ProfileSummaryItem[]> {
  const { data: rows, error } = await supabase
    .from('knowledge_profiles')
    .select('*')
    .order('updated_at', { ascending: false });
  if (error) throw error;
  const profiles = (rows ?? []).map((r) => normalizeProfileRow(r as unknown as Record<string, unknown>));
  if (!profiles.length) return [];

  const ids = profiles.map((p) => p.id);
  const [factsRes, sourcesRes, prodRes, svcRes, faqRes, docRes] = await Promise.all([
    supabase.from('knowledge_facts').select('profile_id, verification_status').in('profile_id', ids),
    supabase.from('knowledge_sources').select('profile_id').in('profile_id', ids),
    supabase.from('knowledge_products').select('profile_id').in('profile_id', ids),
    supabase.from('knowledge_services').select('profile_id').in('profile_id', ids),
    supabase.from('knowledge_faqs').select('profile_id').in('profile_id', ids),
    supabase.from('knowledge_documents').select('profile_id').in('profile_id', ids),
  ]);

  return profiles.map((profile) => {
    const pf = (factsRes.data ?? []).filter((x) => x.profile_id === profile.id);
    const verifiedFactsCount = pf.filter(
      (f) => f.verification_status === 'confirmed_official' || f.verification_status === 'confirmed_external',
    ).length;
    return {
      profile,
      verifiedFactsCount,
      totalFactsCount: pf.length,
      sourcesCount: (sourcesRes.data ?? []).filter((x) => x.profile_id === profile.id).length,
      catalogCount:
        (prodRes.data ?? []).filter((x) => x.profile_id === profile.id).length +
        (svcRes.data ?? []).filter((x) => x.profile_id === profile.id).length,
      faqCount: (faqRes.data ?? []).filter((x) => x.profile_id === profile.id).length,
      docsCount: (docRes.data ?? []).filter((x) => x.profile_id === profile.id).length,
    };
  });
}

export async function loadFullKnowledgeProfile(profileId: string): Promise<{
  full: FullKnowledgeProfile;
  versions: KnowledgeVersionRow[];
  documents: KnowledgeDocumentRow[];
}> {
  const [pRes, eRes, prodRes, svcRes, srcRes, factRes, faqRes, verRes, docRes] = await Promise.all([
    supabase.from('knowledge_profiles').select('*').eq('id', profileId).single(),
    supabase.from('knowledge_entities').select('*').eq('profile_id', profileId).order('sort_order'),
    supabase.from('knowledge_products').select('*').eq('profile_id', profileId).order('sort_order'),
    supabase.from('knowledge_services').select('*').eq('profile_id', profileId).order('sort_order'),
    supabase.from('knowledge_sources').select('*').eq('profile_id', profileId).order('created_at', { ascending: false }),
    supabase.from('knowledge_facts').select('*').eq('profile_id', profileId).order('created_at', { ascending: false }),
    supabase.from('knowledge_faqs').select('*').eq('profile_id', profileId).order('sort_order'),
    supabase.from('knowledge_versions').select('*').eq('profile_id', profileId).order('version_number', { ascending: false }),
    supabase.from('knowledge_documents').select('*').eq('profile_id', profileId),
  ]);
  if (pRes.error) throw pRes.error;

  const profile = normalizeProfileRow(pRes.data as unknown as Record<string, unknown>);
  return {
    full: {
      profile,
      entities: (eRes.data ?? []) as unknown as KnowledgeEntityRow[],
      products: (prodRes.data ?? []) as unknown as KnowledgeCatalogItemRow[],
      services: (svcRes.data ?? []) as unknown as KnowledgeCatalogItemRow[],
      sources: (srcRes.data ?? []) as unknown as KnowledgeSourceRow[],
      facts: (factRes.data ?? []) as unknown as KnowledgeFactRow[],
      faqs: (faqRes.data ?? []) as unknown as KnowledgeFaqRow[],
    },
    versions: (verRes.data ?? []) as unknown as KnowledgeVersionRow[],
    documents: (docRes.data ?? []) as unknown as KnowledgeDocumentRow[],
  };
}

export async function createKnowledgeProfile(input: {
  userId: string;
  name: string;
  siteUrl: string;
  projectId: string | null;
}): Promise<KnowledgeProfileRow> {
  const { siteUrl, domain } = extractDomain(input.siteUrl);
  const identity = createEmptyIdentity(siteUrl);
  identity.brand_name = input.name.trim();
  const { data, error } = await supabase
    .from('knowledge_profiles')
    .insert({
      user_id: input.userId,
      project_id: input.projectId,
      name: input.name.trim(),
      domain,
      site_url: siteUrl,
      status: 'draft',
      publication_status: 'export_only',
      current_version: 1,
      identity: identity as unknown as Record<string, unknown>,
      company_brand: createEmptyCompanyBrand() as unknown as Record<string, unknown>,
      business: createEmptyBusiness() as unknown as Record<string, unknown>,
      geography: createEmptyGeography() as unknown as Record<string, unknown>,
      expertise: createEmptyExpertise() as unknown as Record<string, unknown>,
      disambiguation: createEmptyDisambiguation() as unknown as Record<string, unknown>,
      technical: createEmptyTechnical(siteUrl) as unknown as Record<string, unknown>,
      pending_proposals: [],
    } as never)
    .select('*')
    .single();
  if (error) throw error;
  return normalizeProfileRow(data as unknown as Record<string, unknown>);
}

export async function acceptProposalInDb(
  profile: KnowledgeProfileRow,
  proposal: ExtractedProposal,
  userId: string,
): Promise<void> {
  const outcome = applyProposalToProfile(profile, proposal);
  const nextProposals = profile.pending_proposals.map((p) =>
    p.id === proposal.id ? { ...p, status: 'accepted' as const } : p,
  );

  const { error: pErr } = await supabase
    .from('knowledge_profiles')
    .update({
      ...outcome.profilePatch,
      pending_proposals: nextProposals,
      updated_at: new Date().toISOString(),
    } as never)
    .eq('id', profile.id);
  if (pErr) throw pErr;

  if (outcome.newFact) {
    await supabase.from('knowledge_facts').insert({
      profile_id: profile.id,
      user_id: userId,
      statement: outcome.newFact.statement,
      category: outcome.newFact.category,
      source_url: outcome.newFact.source_url,
      source_name: outcome.newFact.source_url,
      verification_status: outcome.newFact.verification_status,
      confirmed_at: outcome.newFact.verification_status === 'confirmed_official' ? new Date().toISOString().slice(0, 10) : null,
    });
  }
  if (outcome.newProduct) {
    await supabase.from('knowledge_products').insert({
      profile_id: profile.id,
      user_id: userId,
      is_category: false,
      name: outcome.newProduct.name,
      description: outcome.newProduct.description,
      page_url: outcome.newProduct.page_url,
    });
  }
  if (outcome.newService) {
    await supabase.from('knowledge_services').insert({
      profile_id: profile.id,
      user_id: userId,
      is_category: false,
      name: outcome.newService.name,
      description: outcome.newService.description,
      page_url: outcome.newService.page_url,
    });
  }
}

export async function createVersionSnapshot(
  full: FullKnowledgeProfile,
  userId: string,
  authorEmail: string,
  changeSummary: string,
): Promise<number> {
  const nextVersion = full.profile.current_version + 1;
  const snapshot = createProfileSnapshot(full);
  const { error: vErr } = await supabase.from('knowledge_versions').insert({
    profile_id: full.profile.id,
    user_id: userId,
    version_number: nextVersion,
    change_summary: changeSummary,
    author_email: authorEmail,
    snapshot: snapshot as unknown as Record<string, unknown>,
  } as never);
  if (vErr) throw vErr;

  const { error: pErr } = await supabase
    .from('knowledge_profiles')
    .update({ current_version: nextVersion, updated_at: new Date().toISOString() })
    .eq('id', full.profile.id);
  if (pErr) throw pErr;
  return nextVersion;
}

export async function restoreVersionSnapshot(
  profileId: string,
  userId: string,
  authorEmail: string,
  currentVersion: number,
  version: KnowledgeVersionRow,
): Promise<void> {
  const snap = version.snapshot;
  const nextVersion = currentVersion + 1;

  const { error: pErr } = await supabase
    .from('knowledge_profiles')
    .update({
      name: snap.profile.name,
      domain: snap.profile.domain,
      site_url: snap.profile.site_url,
      status: snap.profile.status,
      publication_status: snap.profile.publication_status,
      identity: snap.profile.identity as unknown as Record<string, unknown>,
      company_brand: snap.profile.company_brand as unknown as Record<string, unknown>,
      business: snap.profile.business as unknown as Record<string, unknown>,
      geography: snap.profile.geography as unknown as Record<string, unknown>,
      expertise: snap.profile.expertise as unknown as Record<string, unknown>,
      disambiguation: snap.profile.disambiguation as unknown as Record<string, unknown>,
      technical: snap.profile.technical as unknown as Record<string, unknown>,
      current_version: nextVersion,
      updated_at: new Date().toISOString(),
    } as never)
    .eq('id', profileId);
  if (pErr) throw pErr;

  await Promise.all([
    supabase.from('knowledge_entities').delete().eq('profile_id', profileId),
    supabase.from('knowledge_products').delete().eq('profile_id', profileId),
    supabase.from('knowledge_services').delete().eq('profile_id', profileId),
    supabase.from('knowledge_facts').delete().eq('profile_id', profileId),
    supabase.from('knowledge_sources').delete().eq('profile_id', profileId),
    supabase.from('knowledge_faqs').delete().eq('profile_id', profileId),
  ]);

  if (snap.entities?.length) {
    await supabase.from('knowledge_entities').insert(snap.entities.map((e) => ({ ...e, profile_id: profileId, user_id: userId })) as never);
  }
  if (snap.sources?.length) {
    await supabase.from('knowledge_sources').insert(snap.sources.map((s) => ({ ...s, profile_id: profileId, user_id: userId })) as never);
  }
  // Insert categories before children for products and services
  const insertCatalog = async (table: 'knowledge_products' | 'knowledge_services', rows: KnowledgeCatalogItemRow[]) => {
    if (!rows?.length) return;
    const roots = rows.filter((r) => !r.parent_id);
    const children = rows.filter((r) => Boolean(r.parent_id));
    if (roots.length) await supabase.from(table).insert(roots.map((r) => ({ ...r, profile_id: profileId, user_id: userId })) as never);
    if (children.length) await supabase.from(table).insert(children.map((r) => ({ ...r, profile_id: profileId, user_id: userId })) as never);
  };
  await insertCatalog('knowledge_products', snap.products ?? []);
  await insertCatalog('knowledge_services', snap.services ?? []);
  if (snap.facts?.length) {
    await supabase.from('knowledge_facts').insert(snap.facts.map((f) => ({ ...f, profile_id: profileId, user_id: userId })) as never);
  }
  if (snap.faqs?.length) {
    await supabase.from('knowledge_faqs').insert(snap.faqs.map((f) => ({ ...f, profile_id: profileId, user_id: userId })) as never);
  }

  await supabase.from('knowledge_versions').insert({
    profile_id: profileId,
    user_id: userId,
    version_number: nextVersion,
    change_summary: `Восстановление из версии v${version.version_number}`,
    author_email: authorEmail,
    snapshot: snap as unknown as Record<string, unknown>,
  } as never);
}

export async function saveDocumentsBundle(
  profileId: string,
  userId: string,
  versionNumber: number,
  docs: Array<{ doc_type: DocumentType; content: string; content_hash: string }>,
): Promise<void> {
  const nowIso = new Date().toISOString();
  const rows = docs.map((d) => ({
    profile_id: profileId,
    user_id: userId,
    version_number: versionNumber,
    doc_type: d.doc_type,
    content: d.content,
    content_hash: d.content_hash,
    generated_at: nowIso,
    updated_at: nowIso,
  }));
  const { error } = await supabase.from('knowledge_documents').upsert(rows, { onConflict: 'profile_id,doc_type' });
  if (error) throw error;
}

export type { EntityRole, FactVerificationStatus, SourceFreshnessStatus, SourceType };