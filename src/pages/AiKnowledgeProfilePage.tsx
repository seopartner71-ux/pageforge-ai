import { useCallback, useEffect, useMemo, useState } from 'react';
import { AppHeader } from '@/components/AppHeader';
import { Card } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Badge } from '@/components/ui/badge';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { Dialog, DialogContent, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { ArrowLeft, BookOpen, Globe, Loader2, Plus, Trash2 } from 'lucide-react';
import { toast } from 'sonner';
import { supabase } from '@/integrations/supabase/client';
import {
  acceptProposalInDb,
  createKnowledgeProfile,
  createVersionSnapshot,
  listKnowledgeProfiles,
  loadFullKnowledgeProfile,
  restoreVersionSnapshot,
  saveDocumentsBundle,
  type ProfileSummaryItem,
} from '@/lib/aiKnowledge/store';
import { evaluateKnowledgeQuality } from '@/lib/aiKnowledge/quality';
import type {
  DocumentType,
  EntityRole,
  ExtractedProposal,
  FactVerificationStatus,
  FullKnowledgeProfile,
  KnowledgeDocumentRow,
  KnowledgeVersionRow,
  SourceFreshnessStatus,
  SourceType,
} from '@/lib/aiKnowledge/types';
import { OverviewTab } from '@/components/aiKnowledge/OverviewTab';
import { CompanyBrandTab } from '@/components/aiKnowledge/CompanyBrandTab';
import { CatalogTab, type CatalogKind } from '@/components/aiKnowledge/CatalogTab';
import { FactsSourcesTab } from '@/components/aiKnowledge/FactsSourcesTab';
import { DisambiguationTab } from '@/components/aiKnowledge/DisambiguationTab';
import { FaqTab } from '@/components/aiKnowledge/FaqTab';
import { DocumentsTab } from '@/components/aiKnowledge/DocumentsTab';
import { QualityTab } from '@/components/aiKnowledge/QualityTab';
import { VersionsTab } from '@/components/aiKnowledge/VersionsTab';
import { ClientReportTab } from '@/components/aiKnowledge/ClientReportTab';
import { BriefDownloadButton, BriefTab } from '@/components/aiKnowledge/BriefTab';
import { mergeBriefProposals } from '@/lib/aiKnowledge/briefImport';

interface ProjectOption {
  id: string;
  name: string;
  domain: string | null;
}

export default function AiKnowledgeProfilePage() {
  const [user, setUser] = useState<{ id: string; email?: string } | null>(null);
  const [loading, setLoading] = useState(true);
  const [items, setItems] = useState<ProfileSummaryItem[]>([]);
  const [projects, setProjects] = useState<ProjectOption[]>([]);
  const [createOpen, setCreateOpen] = useState(false);
  const [newName, setNewName] = useState('');
  const [newUrl, setNewUrl] = useState('');
  const [newProjectId, setNewProjectId] = useState('');
  const [creating, setCreating] = useState(false);

  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [activeTab, setActiveTab] = useState('overview');
  const [full, setFull] = useState<FullKnowledgeProfile | null>(null);
  const [versions, setVersions] = useState<KnowledgeVersionRow[]>([]);
  const [documents, setDocuments] = useState<KnowledgeDocumentRow[]>([]);
  const [saving, setSaving] = useState(false);
  const [analyzing, setAnalyzing] = useState(false);
  const [generatingFaq, setGeneratingFaq] = useState(false);

  const loadList = useCallback(async () => {
    setLoading(true);
    try {
      const [list, projRes] = await Promise.all([
        listKnowledgeProfiles(),
        supabase.from('projects').select('id, name, domain').order('updated_at', { ascending: false }),
      ]);
      setItems(list);
      setProjects((projRes.data ?? []) as ProjectOption[]);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Не удалось загрузить профили');
    } finally {
      setLoading(false);
    }
  }, []);

  const loadSelected = useCallback(async (id: string) => {
    try {
      const loaded = await loadFullKnowledgeProfile(id);
      setFull(loaded.full);
      setVersions(loaded.versions);
      setDocuments(loaded.documents);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Не удалось открыть профиль');
    }
  }, []);

  useEffect(() => {
    supabase.auth.getUser().then(({ data }) => {
      if (data.user) setUser({ id: data.user.id, email: data.user.email });
    });
    loadList();
  }, [loadList]);

  useEffect(() => {
    if (selectedId) loadSelected(selectedId);
  }, [selectedId, loadSelected]);

  const quality = useMemo(
    () => (full ? evaluateKnowledgeQuality(full, documents) : null),
    [full, documents],
  );

  const handleCreate = async () => {
    if (!user || !newName.trim() || !newUrl.trim()) return;
    setCreating(true);
    try {
      const created = await createKnowledgeProfile({
        userId: user.id,
        name: newName,
        siteUrl: newUrl,
        projectId: newProjectId || null,
      });
      toast.success('Профиль создан');
      setCreateOpen(false);
      setNewName('');
      setNewUrl('');
      setNewProjectId('');
      await loadList();
      setSelectedId(created.id);
      setActiveTab('overview');
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Ошибка создания профиля');
    } finally {
      setCreating(false);
    }
  };

  const handleDeleteProfile = async (id: string, name: string) => {
    if (!window.confirm(`Удалить профиль «${name}» вместе с фактами, каталогом и версиями?`)) return;
    const { error } = await supabase.from('knowledge_profiles').delete().eq('id', id);
    if (error) {
      toast.error(error.message);
      return;
    }
    toast.success('Профиль удалён');
    if (selectedId === id) {
      setSelectedId(null);
      setFull(null);
    }
    loadList();
  };

  const refreshCurrent = async () => {
    if (!selectedId) return;
    await Promise.all([loadSelected(selectedId), loadList()]);
  };

  const handleAnalyzeSite = async (extraUrls: string[]) => {
    if (!full) return;
    setAnalyzing(true);
    try {
      const { data, error } = await supabase.functions.invoke('ai-knowledge-analyze', {
        body: { profile_id: full.profile.id, site_url: full.profile.site_url, extra_urls: extraUrls },
      });
      if (error || data?.error) {
        throw new Error(data?.error || error?.message || 'Ошибка анализа сайта');
      }
      toast.success(`Проверено страниц: ${data.pages_crawled}. Найдено предложений на проверку: ${data.proposals_count}`);
      await refreshCurrent();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Не удалось проанализировать сайт');
    } finally {
      setAnalyzing(false);
    }
  };

  const handleAcceptProposal = async (proposal: ExtractedProposal) => {
    if (!full || !user) return;
    try {
      await acceptProposalInDb(full.profile, proposal, user.id);
      toast.success(`Принято: ${proposal.field_label}`);
      await refreshCurrent();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Ошибка принятия предложения');
    }
  };

  const handleRejectProposal = async (proposalId: string) => {
    if (!full) return;
    const next = full.profile.pending_proposals.map((p) =>
      p.id === proposalId ? { ...p, status: 'rejected' as const } : p,
    );
    await supabase.from('knowledge_profiles').update({ pending_proposals: next } as never).eq('id', full.profile.id);
    await refreshCurrent();
  };

  const handleAcceptAllSafe = async () => {
    if (!full || !user) return;
    const safe = full.profile.pending_proposals.filter((p) => p.status === 'pending' && !p.conflict_note);
    for (const p of safe) {
      const latest = await loadFullKnowledgeProfile(full.profile.id);
      await acceptProposalInDb(latest.full.profile, p, user.id);
    }
    toast.success(`Принято предложений: ${safe.length}`);
    await refreshCurrent();
  };

  const updateProfileJson = async (patch: Record<string, unknown>, okMessage = 'Изменения сохранены') => {
    if (!full) return;
    setSaving(true);
    try {
      const { error } = await supabase
        .from('knowledge_profiles')
        .update({ ...patch, updated_at: new Date().toISOString() } as never)
        .eq('id', full.profile.id);
      if (error) throw error;
      toast.success(okMessage);
      await refreshCurrent();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Ошибка сохранения');
    } finally {
      setSaving(false);
    }
  };

  const handleSaveVersion = async (summary: string) => {
    if (!full || !user) return;
    setSaving(true);
    try {
      const v = await createVersionSnapshot(full, user.id, user.email ?? '', summary);
      toast.success(`Сохранена версия v${v}`);
      await refreshCurrent();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Ошибка сохранения версии');
    } finally {
      setSaving(false);
    }
  };

  const handleRestoreVersion = async (version: KnowledgeVersionRow) => {
    if (!full || !user) return;
    if (!window.confirm(`Восстановить данные из версии v${version.version_number}?`)) return;
    setSaving(true);
    try {
      await restoreVersionSnapshot(full.profile.id, user.id, user.email ?? '', full.profile.current_version, version);
      toast.success(`Данные восстановлены из v${version.version_number}`);
      await refreshCurrent();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Ошибка восстановления версии');
    } finally {
      setSaving(false);
    }
  };

  const handleGenerateFaq = async () => {
    if (!full) return;
    setGeneratingFaq(true);
    try {
      const { data, error } = await supabase.functions.invoke('ai-knowledge-faq', {
        body: { profile_id: full.profile.id },
      });
      if (error || data?.error) throw new Error(data?.error || error?.message || 'Ошибка генерации FAQ');
      toast.success(`Сгенерировано вопросов: ${(data.faqs ?? []).length}`);
      await refreshCurrent();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Не удалось сгенерировать FAQ');
    } finally {
      setGeneratingFaq(false);
    }
  };

  return (
    <div className="min-h-screen bg-background">
      <AppHeader />
      <main className="container max-w-[1400px] py-6 space-y-6">
        {!selectedId || !full || !quality ? (
          <>
            <div className="flex flex-wrap items-start justify-between gap-4">
              <div className="space-y-1">
                <h1 className="text-2xl font-semibold tracking-tight text-foreground flex items-center gap-2">
                  <BookOpen className="w-6 h-6 text-primary" /> AI Knowledge Profile
                </h1>
                <p className="text-sm text-muted-foreground">
                  Создание и управление базами знаний о компании для AI-поиска и языковых моделей
                </p>
              </div>
              <div className="flex flex-wrap gap-2">
              <BriefDownloadButton />
              <Button onClick={() => setCreateOpen(true)}>
                <Plus className="w-4 h-4 mr-1.5" /> Новый профиль
              </Button>
              </div>
            </div>

            {loading ? (
              <div className="py-12 flex justify-center">
                <Loader2 className="w-6 h-6 animate-spin text-primary" />
              </div>
            ) : items.length === 0 ? (
              <Card className="p-10 text-center space-y-3">
                <Globe className="w-10 h-10 text-primary mx-auto opacity-80" />
                <h2 className="text-base font-semibold">Профилей пока нет</h2>
                <p className="text-xs text-muted-foreground max-w-md mx-auto">
                  Создайте первый AI Knowledge Profile для сайта компании, запустите анализ страниц и сформируйте
                  единый пакет LLM Info HTML, llms.txt, llms-full.txt и ai-info.json.
                </p>
                <Button onClick={() => setCreateOpen(true)}>
                  <Plus className="w-4 h-4 mr-1.5" /> Создать первый профиль
                </Button>
              </Card>
            ) : (
              <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
                {items.map((item) => {
                  const p = item.profile;
                  const proj = projects.find((pr) => pr.id === p.project_id);
                  const filledScore = Math.min(
                    100,
                    Math.round(
                      ((p.identity.official_name ? 1 : 0) +
                        (p.business.detailed_description ? 1 : 0) +
                        (item.catalogCount > 0 ? 1 : 0) +
                        (item.verifiedFactsCount > 0 ? 1 : 0) +
                        (item.sourcesCount > 0 ? 1 : 0) +
                        (item.faqCount > 0 ? 1 : 0) +
                        (item.docsCount === 4 ? 1 : 0)) /
                        7 *
                        100,
                    ),
                  );
                  return (
                    <Card key={p.id} className="p-5 flex flex-col justify-between gap-4 hover:border-primary/40 transition-colors">
                      <div className="space-y-2.5">
                        <div className="flex items-start justify-between gap-2">
                          <div className="min-w-0">
                            <h3 className="text-base font-semibold text-foreground truncate">{p.name}</h3>
                            <div className="text-xs text-muted-foreground truncate">{p.domain || p.site_url}</div>
                            {proj && <div className="text-[11px] text-primary mt-0.5">Проект: {proj.name}</div>}
                          </div>
                          <Badge variant="outline">v{p.current_version}</Badge>
                        </div>

                        <div className="grid grid-cols-2 gap-2 text-xs pt-1">
                          <div className="p-2 rounded bg-secondary/40">
                            <div className="text-muted-foreground text-[11px]">Заполненность</div>
                            <div className="font-semibold">{filledScore}%</div>
                          </div>
                          <div className="p-2 rounded bg-secondary/40">
                            <div className="text-muted-foreground text-[11px]">Подтв. фактов</div>
                            <div className="font-semibold">{item.verifiedFactsCount} / {item.totalFactsCount}</div>
                          </div>
                        </div>

                        <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] text-muted-foreground">
                          <span>Обновлено: {new Date(p.updated_at).toLocaleDateString('ru-RU')}</span>
                          <Badge variant="outline" className="text-[10px]">
                            {item.docsCount === 4 ? 'Экспорт готов' : 'Черновик'}
                          </Badge>
                        </div>
                      </div>

                      <div className="flex items-center gap-2">
                        <Button className="flex-1" size="sm" onClick={() => { setSelectedId(p.id); setActiveTab('overview'); }}>
                          Открыть профиль
                        </Button>
                        <Button size="icon" variant="ghost" className="h-9 w-9" onClick={() => handleDeleteProfile(p.id, p.name)}>
                          <Trash2 className="w-4 h-4 text-muted-foreground" />
                        </Button>
                      </div>
                    </Card>
                  );
                })}
              </div>
            )}
          </>
        ) : (
          <>
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div className="flex items-center gap-3 min-w-0">
                <Button variant="outline" size="sm" onClick={() => { setSelectedId(null); setFull(null); }}>
                  <ArrowLeft className="w-4 h-4 mr-1" /> Все профили
                </Button>
                <div className="min-w-0">
                  <h1 className="text-xl font-semibold text-foreground truncate">{full.profile.name}</h1>
                  <div className="text-xs text-muted-foreground truncate">
                    {full.profile.site_url || full.profile.domain} · Версия v{full.profile.current_version}
                  </div>
                </div>
              </div>
              <Badge variant="outline">Полнота: {quality.technicalCompletenessPct}%</Badge>
            </div>

            <Tabs value={activeTab} onValueChange={setActiveTab} className="space-y-4">
              <TabsList className="flex flex-wrap h-auto gap-1 bg-secondary/40 p-1">
                <TabsTrigger value="overview">Обзор</TabsTrigger>
                <TabsTrigger value="brief">Бриф клиента</TabsTrigger>
                <TabsTrigger value="company">Компания и бренд</TabsTrigger>
                <TabsTrigger value="catalog">Продукты и услуги</TabsTrigger>
                <TabsTrigger value="facts">Факты и источники</TabsTrigger>
                <TabsTrigger value="disambiguation">Entity Disambiguation</TabsTrigger>
                <TabsTrigger value="faq">FAQ</TabsTrigger>
                <TabsTrigger value="documents">Генерация документов</TabsTrigger>
                <TabsTrigger value="client-report">Отчёт для клиента</TabsTrigger>
                <TabsTrigger value="quality">Проверка качества</TabsTrigger>
                <TabsTrigger value="versions">История изменений</TabsTrigger>
              </TabsList>

              <TabsContent value="overview">
                <OverviewTab
                  full={full}
                  quality={quality}
                  analyzing={analyzing}
                  onAnalyzeSite={handleAnalyzeSite}
                  onAcceptProposal={handleAcceptProposal}
                  onRejectProposal={handleRejectProposal}
                  onAcceptAllSafe={handleAcceptAllSafe}
                  onSaveVersion={() => handleSaveVersion('Сохранение снимка из обзора')}
                  onJumpTab={setActiveTab}
                />
              </TabsContent>

              <TabsContent value="brief">
                <BriefTab key={full.profile.id} full={full} onImport={async (proposals) => {
                  const latest = await loadFullKnowledgeProfile(full.profile.id);
                  const next = mergeBriefProposals(latest.full.profile.pending_proposals, proposals);
                  const { error } = await supabase.from('knowledge_profiles')
                    .update({ pending_proposals: next, updated_at: new Date().toISOString() } as never)
                    .eq('id', full.profile.id);
                  if (error) throw error;
                  toast.success('Ответы добавлены на проверку. Подтвердите их в «Обзоре», чтобы заполнить профиль.');
                  await refreshCurrent();
                  setActiveTab('overview');
                }} />
              </TabsContent>

              <TabsContent value="company">
                <CompanyBrandTab
                  key={full.profile.updated_at}
                  profile={full.profile}
                  entities={full.entities}
                  saving={saving}
                  onSaveSections={(patch) => updateProfileJson(patch)}
                  onAddEntity={async (ent: { role: EntityRole; official_name: string; brand_name: string; official_url: string; description: string }) => {
                    if (!user) return;
                    await supabase.from('knowledge_entities').insert({ ...ent, profile_id: full.profile.id, user_id: user.id });
                    toast.success('Сущность добавлена');
                    await refreshCurrent();
                  }}
                  onDeleteEntity={async (id) => {
                    await supabase.from('knowledge_entities').delete().eq('id', id);
                    await refreshCurrent();
                  }}
                />
              </TabsContent>

              <TabsContent value="catalog">
                <CatalogTab
                  products={full.products}
                  services={full.services}
                  onAddItem={async (kind: CatalogKind, item) => {
                    if (!user) return;
                    const table = kind === 'product' ? 'knowledge_products' : 'knowledge_services';
                    await supabase.from(table).insert({ ...item, profile_id: full.profile.id, user_id: user.id } as never);
                    toast.success('Добавлено в каталог');
                    await refreshCurrent();
                  }}
                  onDeleteItem={async (kind: CatalogKind, id: string) => {
                    const table = kind === 'product' ? 'knowledge_products' : 'knowledge_services';
                    await supabase.from(table).delete().eq('id', id);
                    await refreshCurrent();
                  }}
                />
              </TabsContent>

              <TabsContent value="facts">
                <FactsSourcesTab
                  facts={full.facts}
                  sources={full.sources}
                  onAddFact={async (fact) => {
                    if (!user) return;
                    await supabase.from('knowledge_facts').insert({ ...fact, profile_id: full.profile.id, user_id: user.id });
                    toast.success('Факт добавлен');
                    await refreshCurrent();
                  }}
                  onUpdateFactStatus={async (id: string, status: FactVerificationStatus) => {
                    await supabase.from('knowledge_facts').update({ verification_status: status, last_updated_at: new Date().toISOString() }).eq('id', id);
                    await refreshCurrent();
                  }}
                  onDeleteFact={async (id: string) => {
                    await supabase.from('knowledge_facts').delete().eq('id', id);
                    await refreshCurrent();
                  }}
                  onAddSource={async (src: { url: string; source_type: SourceType; title: string; description: string; freshness_status: SourceFreshnessStatus }) => {
                    if (!user) return;
                    await supabase.from('knowledge_sources').insert({ ...src, profile_id: full.profile.id, user_id: user.id });
                    toast.success('Источник добавлен');
                    await refreshCurrent();
                  }}
                  onUpdateSourceFreshness={async (id: string, freshness: SourceFreshnessStatus) => {
                    await supabase.from('knowledge_sources').update({ freshness_status: freshness }).eq('id', id);
                    await refreshCurrent();
                  }}
                  onDeleteSource={async (id: string) => {
                    await supabase.from('knowledge_sources').delete().eq('id', id);
                    await refreshCurrent();
                  }}
                />
              </TabsContent>

              <TabsContent value="disambiguation">
                <DisambiguationTab
                  key={full.profile.updated_at}
                  disambiguation={full.profile.disambiguation}
                  saving={saving}
                  onSave={(disambiguation) => updateProfileJson({ disambiguation })}
                />
              </TabsContent>

              <TabsContent value="faq">
                <FaqTab
                  faqs={full.faqs}
                  generating={generatingFaq}
                  onGenerateAiFaq={handleGenerateFaq}
                  onAddFaq={async (faq) => {
                    if (!user) return;
                    await supabase.from('knowledge_faqs').insert({ ...faq, profile_id: full.profile.id, user_id: user.id, is_ai_generated: false });
                    toast.success('Вопрос добавлен');
                    await refreshCurrent();
                  }}
                  onUpdateFaq={async (id, patch) => {
                    await supabase.from('knowledge_faqs').update({ ...patch, is_ai_generated: false, updated_at: new Date().toISOString() }).eq('id', id);
                    toast.success('FAQ обновлён');
                    await refreshCurrent();
                  }}
                  onDeleteFaq={async (id) => {
                    await supabase.from('knowledge_faqs').delete().eq('id', id);
                    await refreshCurrent();
                  }}
                />
              </TabsContent>

              <TabsContent value="documents">
                <DocumentsTab
                  key={full.profile.updated_at}
                  full={full}
                  savedDocs={documents}
                  saving={saving}
                  onSaveTechnical={(technical) => updateProfileJson({ technical }, 'Настройки страницы сохранены')}
                  onPersistDocuments={async (docs: Array<{ doc_type: DocumentType; content: string; content_hash: string }>) => {
                    if (!user) return;
                    setSaving(true);
                    try {
                      await saveDocumentsBundle(full.profile.id, user.id, full.profile.current_version, docs);
                      toast.success('Все 4 документа сформированы и зафиксированы');
                      await refreshCurrent();
                    } finally {
                      setSaving(false);
                    }
                  }}
                />
              </TabsContent>

              <TabsContent value="quality">
                <QualityTab quality={quality} onJumpTab={setActiveTab} />
              </TabsContent>

              <TabsContent value="client-report">
                <ClientReportTab full={full} savedDocs={documents} />
              </TabsContent>

              <TabsContent value="versions">
                <VersionsTab
                  currentVersion={full.profile.current_version}
                  versions={versions}
                  saving={saving}
                  onCreateVersion={handleSaveVersion}
                  onRestoreVersion={handleRestoreVersion}
                />
              </TabsContent>
            </Tabs>
          </>
        )}

        <Dialog open={createOpen} onOpenChange={setCreateOpen}>
          <DialogContent>
            <DialogHeader>
              <DialogTitle>Новый AI Knowledge Profile</DialogTitle>
            </DialogHeader>
            <div className="space-y-3 pt-2">
              <div>
                <label className="text-xs text-muted-foreground">Название компании или бренда *</label>
                <Input value={newName} onChange={(e) => setNewName(e.target.value)} placeholder="Например: Системное SEO" />
              </div>
              <div>
                <label className="text-xs text-muted-foreground">URL сайта *</label>
                <Input value={newUrl} onChange={(e) => setNewUrl(e.target.value)} placeholder="https://example.ru" />
              </div>
              <div>
                <label className="text-xs text-muted-foreground">Привязать к проекту (необязательно)</label>
                <select
                  className="w-full h-10 rounded-md border border-input bg-background px-3 text-xs"
                  value={newProjectId}
                  onChange={(e) => setNewProjectId(e.target.value)}
                >
                  <option value="">Без привязки к проекту</option>
                  {projects.map((pr) => (
                    <option key={pr.id} value={pr.id}>
                      {pr.name}{pr.domain ? ` (${pr.domain})` : ''}
                    </option>
                  ))}
                </select>
              </div>
              <div className="flex justify-end gap-2 pt-2">
                <Button variant="outline" onClick={() => setCreateOpen(false)}>Отмена</Button>
                <Button onClick={handleCreate} disabled={creating || !newName.trim() || !newUrl.trim()}>
                  {creating ? 'Создание...' : 'Создать профиль'}
                </Button>
              </div>
            </div>
          </DialogContent>
        </Dialog>
      </main>
    </div>
  );
}