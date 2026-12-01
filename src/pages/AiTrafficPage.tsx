import { useCallback, useEffect, useMemo, useState } from 'react';
import { FunctionsHttpError } from '@supabase/supabase-js';
import { supabase } from '@/integrations/supabase/client';
import { BACKEND_ORIGIN } from '@/lib/backendProxy';
import { AppHeader } from '@/components/AppHeader';
import { Card } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Badge } from '@/components/ui/badge';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogTrigger } from '@/components/ui/dialog';
import { toast } from 'sonner';
import { Plus, RefreshCw, Activity, Globe } from 'lucide-react';
import type {
  AiTrafficEventRow,
  AiTrafficInsightRecord,
  AiTrafficSite,
  BotRuleRow,
  DailyStatRow,
  IngestBatchRow,
  PageStatRow,
  SiteCredentials,
} from '@/lib/aiTraffic/types';
import type {
  BotSummaryRow,
  PageSummaryRow,
  ReferralSummaryRow,
} from '@/lib/aiTraffic/exportReport';
import { AiTrafficDashboardTab } from '@/components/aiTraffic/AiTrafficDashboardTab';
import {
  AiTrafficBotsTab,
  AiTrafficPagesTab,
  AiTrafficReferralsTab,
} from '@/components/aiTraffic/AiTrafficBotsAndReferralsTabs';
import { AiTrafficEventsTab } from '@/components/aiTraffic/AiTrafficEventsTab';
import { AiTrafficSetupTab } from '@/components/aiTraffic/AiTrafficSetupTab';
import { AiTrafficReportsTab } from '@/components/aiTraffic/AiTrafficReportsTab';
import { AiTrafficWeeklyTab } from '@/components/aiTraffic/AiTrafficWeeklyTab';
import type { AiTrafficWeeklyReportRow } from '@/lib/aiTraffic/weeklyReport';

async function readFnError(error: unknown): Promise<string> {
  if (error instanceof FunctionsHttpError) {
    try {
      const txt = await error.context.text();
      const parsed = JSON.parse(txt);
      if (typeof parsed?.error === 'string') return parsed.error;
      return txt || error.message;
    } catch {
      return error.message;
    }
  }
  return error instanceof Error ? error.message : 'Ошибка запроса';
}

export default function AiTrafficPage() {
  const [sites, setSites] = useState<AiTrafficSite[]>([]);
  const [selectedSiteId, setSelectedSiteId] = useState<string>('');
  const [periodDays, setPeriodDays] = useState<number>(30);
  const [activeTab, setActiveTab] = useState<string>('dashboard');
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);

  const [rules, setRules] = useState<BotRuleRow[]>([]);
  const [dailyStats, setDailyStats] = useState<DailyStatRow[]>([]);
  const [pageStats, setPageStats] = useState<PageStatRow[]>([]);
  const [events, setEvents] = useState<AiTrafficEventRow[]>([]);
  const [batches, setBatches] = useState<IngestBatchRow[]>([]);
  const [insights, setInsights] = useState<AiTrafficInsightRecord[]>([]);
  const [credentials, setCredentials] = useState<SiteCredentials | null>(null);

  const [addOpen, setAddOpen] = useState(false);
  const [newName, setNewName] = useState('');
  const [newDomain, setNewDomain] = useState('');
  const [busyAction, setBusyAction] = useState<string | null>(null);
  const [syncingCidrs, setSyncingCidrs] = useState(false);
  const [generatingInsight, setGeneratingInsight] = useState(false);
  const [weeklyReports, setWeeklyReports] = useState<AiTrafficWeeklyReportRow[]>([]);
  const [generatingWeekly, setGeneratingWeekly] = useState(false);

  const ingestUrl = `${BACKEND_ORIGIN}/functions/v1/ai-traffic-ingest`;
  const selectedSite = useMemo(
    () => sites.find((s) => s.id === selectedSiteId) ?? null,
    [sites, selectedSiteId],
  );

  const loadBase = useCallback(async () => {
    const [{ data: siteRows }, { data: ruleRows }] = await Promise.all([
      supabase.from('ai_traffic_sites').select('*').order('created_at', { ascending: false }),
      supabase.from('ai_traffic_bot_rules').select('*').order('vendor', { ascending: true }),
    ]);
    const list = (siteRows ?? []) as unknown as AiTrafficSite[];
    setSites(list);
    setRules((ruleRows ?? []) as unknown as BotRuleRow[]);
    setSelectedSiteId((prev) => (prev && list.some((s) => s.id === prev) ? prev : list[0]?.id ?? ''));
    setLoading(false);
  }, []);

  const loadSiteData = useCallback(async (siteId: string, days: number) => {
    if (!siteId) return;
    setRefreshing(true);
    const sinceDate = new Date(Date.now() - days * 86_400_000).toISOString().slice(0, 10);
    const [{ data: freshSite }, { data: d }, { data: p }, { data: e }, { data: b }, { data: ins }, { data: wr }] = await Promise.all([
      supabase
        .from('ai_traffic_sites')
        .select('*')
        .eq('id', siteId)
        .maybeSingle(),
      supabase
        .from('ai_traffic_daily_stats')
        .select('*')
        .eq('site_id', siteId)
        .gte('stat_date', sinceDate)
        .order('stat_date', { ascending: true }),
      supabase
        .from('ai_traffic_page_stats')
        .select('*')
        .eq('site_id', siteId)
        .gte('stat_date', sinceDate),
      supabase
        .from('ai_traffic_events')
        .select('*')
        .eq('site_id', siteId)
        .order('occurred_at', { ascending: false })
        .limit(200),
      supabase
        .from('ai_traffic_ingest_batches')
        .select('*')
        .eq('site_id', siteId)
        .order('created_at', { ascending: false })
        .limit(20),
      supabase
        .from('ai_traffic_insights')
        .select('*')
        .eq('site_id', siteId)
        .order('created_at', { ascending: false })
        .limit(5),
      supabase
        .from('ai_traffic_weekly_reports')
        .select('*')
        .eq('site_id', siteId)
        .order('week_start', { ascending: false })
        .limit(12),
    ]);
    if (freshSite) {
      setSites((prev) =>
        prev.map((s) => (s.id === siteId ? (freshSite as unknown as AiTrafficSite) : s)),
      );
    }
    setDailyStats((d ?? []) as unknown as DailyStatRow[]);
    setPageStats((p ?? []) as unknown as PageStatRow[]);
    setEvents((e ?? []) as unknown as AiTrafficEventRow[]);
    setBatches((b ?? []) as unknown as IngestBatchRow[]);
    setInsights((ins ?? []) as unknown as AiTrafficInsightRecord[]);
    setWeeklyReports((wr ?? []) as unknown as AiTrafficWeeklyReportRow[]);
    setRefreshing(false);
  }, []);

  useEffect(() => {
    loadBase();
  }, [loadBase]);

  useEffect(() => {
    if (selectedSiteId) {
      loadSiteData(selectedSiteId, periodDays);
    }
  }, [selectedSiteId, periodDays, loadSiteData]);

  const { totals, bots, referrals, pages } = useMemo(() => {
    const t = {
      botHits: 0,
      referralHits: 0,
      verifiedHits: 0,
      probableHits: 0,
      unverifiedHits: 0,
      suspiciousHits: 0,
      err403: 0,
      err404: 0,
      err5xx: 0,
    };
    const botMap = new Map<string, BotSummaryRow>();
    const refMap = new Map<string, ReferralSummaryRow>();

    for (const r of dailyStats) {
      t.err403 += r.status_403;
      t.err404 += r.status_404;
      t.err5xx += r.status_5xx;
      if (r.verification_status === 'verified') t.verifiedHits += r.hits_total;
      else if (r.verification_status === 'probable') t.probableHits += r.hits_total;
      else if (r.verification_status === 'unverified') t.unverifiedHits += r.hits_total;
      else if (r.verification_status === 'suspicious') t.suspiciousHits += r.hits_total;

      if (r.event_type === 'ai_bot') {
        t.botHits += r.hits_total;
        const cur = botMap.get(r.actor_key) ?? {
          actorKey: r.actor_key,
          name: r.actor_name,
          vendor: r.actor_vendor ?? '—',
          category: r.bot_category ?? 'other',
          hits: 0,
          verified: 0,
          probable: 0,
          unverified: 0,
          suspicious: 0,
          err403: 0,
          err404: 0,
          err5xx: 0,
        };
        cur.hits += r.hits_total;
        if (r.verification_status === 'verified') cur.verified += r.hits_total;
        if (r.verification_status === 'probable') cur.probable += r.hits_total;
        if (r.verification_status === 'unverified') cur.unverified += r.hits_total;
        if (r.verification_status === 'suspicious') cur.suspicious += r.hits_total;
        cur.err403 += r.status_403;
        cur.err404 += r.status_404;
        cur.err5xx += r.status_5xx;
        botMap.set(r.actor_key, cur);
      } else {
        t.referralHits += r.hits_total;
        const cur = refMap.get(r.actor_key) ?? {
          actorKey: r.actor_key,
          name: r.actor_name,
          hits: 0,
          probable: 0,
          unverified: 0,
        };
        cur.hits += r.hits_total;
        if (r.verification_status === 'probable') cur.probable += r.hits_total;
        if (r.verification_status === 'unverified') cur.unverified += r.hits_total;
        refMap.set(r.actor_key, cur);
      }
    }

    const pMap = new Map<string, PageSummaryRow>();
    for (const p of pageStats) {
      const cur = pMap.get(p.url_path) ?? {
        urlPath: p.url_path,
        botHits: 0,
        verifiedBotHits: 0,
        suspiciousBotHits: 0,
        referralHits: 0,
        status2xx: 0,
        status3xx: 0,
        status403: 0,
        status404: 0,
        status5xx: 0,
        lastSeenAt: p.last_seen_at,
      };
      cur.botHits += p.bot_hits;
      cur.verifiedBotHits += p.verified_bot_hits;
      cur.suspiciousBotHits += p.suspicious_bot_hits;
      cur.referralHits += p.referral_hits;
      cur.status2xx += p.status_2xx;
      cur.status3xx += p.status_3xx;
      cur.status403 += p.status_403;
      cur.status404 += p.status_404;
      cur.status5xx += p.status_5xx;
      if (p.last_seen_at > cur.lastSeenAt) cur.lastSeenAt = p.last_seen_at;
      pMap.set(p.url_path, cur);
    }

    return {
      totals: t,
      bots: Array.from(botMap.values()).sort((a, b) => b.hits - a.hits),
      referrals: Array.from(refMap.values()).sort((a, b) => b.hits - a.hits),
      pages: Array.from(pMap.values()).sort((a, b) => b.botHits + b.referralHits - (a.botHits + a.referralHits)),
    };
  }, [dailyStats, pageStats]);

  const handleCreateSite = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newDomain.trim()) {
      toast.error('Укажите домен WordPress-сайта');
      return;
    }
    setBusyAction('create');
    const { data, error } = await supabase.functions.invoke('ai-traffic-sites', {
      body: { action: 'create', name: newName.trim(), domain: newDomain.trim() },
    });
    setBusyAction(null);
    if (error) {
      toast.error(await readFnError(error));
      return;
    }
    const created = data.site as AiTrafficSite;
    setSites((prev) => [created, ...prev]);
    setSelectedSiteId(created.id);
    setCredentials(data.credentials as SiteCredentials);
    setActiveTab('setup');
    setNewName('');
    setNewDomain('');
    setAddOpen(false);
    toast.success(`Сайт ${created.domain} подключён. Сохраните ключи и скачайте WordPress-плагин.`);
  };

  const handleRotateKeys = async () => {
    if (!selectedSite) return;
    setBusyAction('rotate');
    const { data, error } = await supabase.functions.invoke('ai-traffic-sites', {
      body: { action: 'rotate_keys', site_id: selectedSite.id },
    });
    setBusyAction(null);
    if (error) {
      toast.error(await readFnError(error));
      return;
    }
    setCredentials(data.credentials as SiteCredentials);
    setSites((prev) =>
      prev.map((s) => (s.id === selectedSite.id ? { ...s, key_prefix: data.key_prefix } : s)),
    );
    toast.success('Ключи перевыпущены. Обновите их в настройках WordPress-плагина.');
  };

  const handleTestPing = async () => {
    if (!selectedSite) return;
    setBusyAction('ping');
    const { data, error } = await supabase.functions.invoke('ai-traffic-sites', {
      body: { action: 'test_ping', site_id: selectedSite.id },
    });
    setBusyAction(null);
    if (error) {
      toast.error(await readFnError(error));
      return;
    }
    toast.success(data.note ?? 'Тестовые события записаны');
    await loadSiteData(selectedSite.id, periodDays);
    setActiveTab('events');
  };

  const handlePurgeTests = async () => {
    if (!selectedSite) return;
    setBusyAction('purge_tests');
    const { error } = await supabase.functions.invoke('ai-traffic-sites', {
      body: { action: 'purge_test_events', site_id: selectedSite.id },
    });
    setBusyAction(null);
    if (error) {
      toast.error(await readFnError(error));
      return;
    }
    toast.success('Тестовые события удалены');
    await loadSiteData(selectedSite.id, periodDays);
  };

  const handleCleanupExpired = async () => {
    if (!selectedSite) return;
    setBusyAction('cleanup');
    const { data, error } = await supabase.functions.invoke('ai-traffic-sites', {
      body: { action: 'cleanup_expired', site_id: selectedSite.id },
    });
    setBusyAction(null);
    if (error) {
      toast.error(await readFnError(error));
      return;
    }
    toast.success(`Удалено устаревших событий: ${data.deleted ?? 0}`);
    await loadSiteData(selectedSite.id, periodDays);
  };

  const handleUpdateSettings = async (patch: Record<string, unknown>) => {
    if (!selectedSite) return;
    setBusyAction('settings');
    const { data, error } = await supabase.functions.invoke('ai-traffic-sites', {
      body: { action: 'update_settings', site_id: selectedSite.id, ...patch },
    });
    setBusyAction(null);
    if (error) {
      toast.error(await readFnError(error));
      return;
    }
    setSites((prev) => prev.map((s) => (s.id === selectedSite.id ? (data.site as AiTrafficSite) : s)));
    toast.success('Настройки сайта обновлены');
  };

  const handleDeleteSite = async () => {
    if (!selectedSite) return;
    if (!window.confirm(`Удалить сайт ${selectedSite.domain} и всю его статистику?`)) return;
    setBusyAction('delete');
    const { error } = await supabase.functions.invoke('ai-traffic-sites', {
      body: { action: 'delete_site', site_id: selectedSite.id },
    });
    setBusyAction(null);
    if (error) {
      toast.error(await readFnError(error));
      return;
    }
    setCredentials(null);
    toast.success('Сайт удалён');
    await loadBase();
  };

  const handleSyncCidrs = async () => {
    setSyncingCidrs(true);
    const { data, error } = await supabase.functions.invoke('ai-traffic-sites', {
      body: { action: 'sync_ip_ranges' },
    });
    setSyncingCidrs(false);
    if (error) {
      toast.error(await readFnError(error));
      return;
    }
    const okCount = (data.results ?? []).filter((r: any) => r.status === 'updated').length;
    const totalCidrs = (data.results ?? []).reduce((s: number, r: any) => s + (r.cidr_count ?? 0), 0);
    toast.success(`Обновлено правил: ${okCount}, загружено CIDR: ${totalCidrs}`);
    await loadBase();
  };

  const handleGenerateInsight = async () => {
    if (!selectedSite) return;
    setGeneratingInsight(true);
    const { error } = await supabase.functions.invoke('ai-traffic-insights', {
      body: { site_id: selectedSite.id, days: periodDays },
    });
    setGeneratingInsight(false);
    if (error) {
      toast.error(await readFnError(error));
      return;
    }
    toast.success('Экспертный ИИ-разбор сформирован');
    await loadSiteData(selectedSite.id, periodDays);
  };

  const handleGenerateWeekly = async (week: 'current' | 'previous') => {
    if (!selectedSite) return;
    setGeneratingWeekly(true);
    const { error } = await supabase.functions.invoke('ai-traffic-weekly-report', {
      body: { site_id: selectedSite.id, week },
    });
    setGeneratingWeekly(false);
    if (error) {
      toast.error(await readFnError(error));
      return;
    }
    toast.success('Недельный отчёт сформирован');
    await loadSiteData(selectedSite.id, periodDays);
  };

  const handleDeleteWeekly = async (id: string) => {
    if (!selectedSite) return;
    if (!window.confirm('Удалить этот недельный отчёт?')) return;
    const { error } = await supabase.from('ai_traffic_weekly_reports').delete().eq('id', id);
    if (error) {
      toast.error('Не удалось удалить отчёт');
      return;
    }
    setWeeklyReports((prev) => prev.filter((r) => r.id !== id));
    toast.success('Отчёт удалён');
  };

  return (
    <div className="min-h-screen bg-background">
      <AppHeader />
      <main className="container max-w-[1400px] py-6 space-y-6">
        <div className="flex items-start justify-between gap-4 flex-wrap">
          <div className="space-y-1">
            <div className="flex items-center gap-2 flex-wrap">
              <h1 className="text-2xl font-semibold tracking-tight text-foreground">
                AI Traffic Monitor
              </h1>
              <Badge variant="outline" className="bg-primary/10 text-primary border-primary/30 text-[11px]">
                WordPress-пилот
              </Badge>
            </div>
            <p className="text-xs text-muted-foreground max-w-2xl">
              Учёт обращений AI-ботов и реальных переходов пользователей из нейросетей с проверкой официальных CIDR и строгими лимитами телеметрии.
            </p>
          </div>

          <div className="flex items-center gap-2 flex-wrap">
            {sites.length > 0 && (
              <>
                <select
                  aria-label="Выбор сайта"
                  value={selectedSiteId}
                  onChange={(e) => {
                    setSelectedSiteId(e.target.value);
                    setCredentials(null);
                  }}
                  className="h-9 rounded-md border border-input bg-card px-3 text-xs font-medium text-foreground max-w-[220px]"
                >
                  {sites.map((s) => (
                    <option key={s.id} value={s.id}>
                      {s.name} ({s.domain})
                    </option>
                  ))}
                </select>

                <select
                  aria-label="Период"
                  value={periodDays}
                  onChange={(e) => setPeriodDays(Number(e.target.value))}
                  className="h-9 rounded-md border border-input bg-card px-2.5 text-xs text-foreground"
                >
                  <option value={7}>7 дней</option>
                  <option value={14}>14 дней</option>
                  <option value={30}>30 дней</option>
                  <option value={90}>90 дней</option>
                </select>

                <Button
                  size="icon"
                  variant="outline"
                  className="h-9 w-9"
                  onClick={() => selectedSiteId && loadSiteData(selectedSiteId, periodDays)}
                  disabled={refreshing}
                  title="Обновить данные"
                >
                  <RefreshCw className={`w-4 h-4 ${refreshing ? 'animate-spin' : ''}`} />
                </Button>
              </>
            )}

            <Dialog open={addOpen} onOpenChange={setAddOpen}>
              <DialogTrigger asChild>
                <Button size="sm" className="h-9">
                  <Plus className="w-4 h-4 mr-1.5" />
                  Подключить WordPress
                </Button>
              </DialogTrigger>
              <DialogContent>
                <DialogHeader>
                  <DialogTitle>Подключить WordPress-сайт</DialogTitle>
                </DialogHeader>
                <form onSubmit={handleCreateSite} className="space-y-4 pt-2">
                  <div className="space-y-1.5">
                    <Label htmlFor="aitm-domain" className="text-xs">Домен сайта *</Label>
                    <Input
                      id="aitm-domain"
                      value={newDomain}
                      onChange={(e) => setNewDomain(e.target.value)}
                      placeholder="example.ru"
                      required
                    />
                  </div>
                  <div className="space-y-1.5">
                    <Label htmlFor="aitm-name" className="text-xs">Название проекта</Label>
                    <Input
                      id="aitm-name"
                      value={newName}
                      onChange={(e) => setNewName(e.target.value)}
                      placeholder="Например: Блог компании"
                    />
                  </div>
                  <div className="text-xs text-muted-foreground">
                    После создания вы получите API-ключ, Signing Secret и готовый ZIP-архив WordPress-плагина с лимитом 250 000 событий/мес. и хранением сырых логов 14 дней.
                  </div>
                  <Button type="submit" className="w-full" disabled={busyAction === 'create'}>
                    {busyAction === 'create' ? 'Создание…' : 'Создать сайт и выдать ключи'}
                  </Button>
                </form>
              </DialogContent>
            </Dialog>
          </div>
        </div>

        {loading ? (
          <Card className="p-10 text-center text-sm text-muted-foreground border-border bg-card">
            Загрузка модуля AI-трафика…
          </Card>
        ) : !selectedSite ? (
          <Card className="p-10 border-border bg-card text-center space-y-4">
            <div className="w-12 h-12 rounded-xl bg-primary/10 text-primary flex items-center justify-center mx-auto">
              <Activity className="w-6 h-6" />
            </div>
            <div className="space-y-1.5 max-w-lg mx-auto">
              <h2 className="text-lg font-semibold text-foreground">
                Подключите первый WordPress-сайт
              </h2>
              <p className="text-sm text-muted-foreground">
                Получите API-ключ, скачайте готовый плагин с локальной очередью и начните фиксировать реальные заходы GPTBot, OAI-SearchBot, PerplexityBot, ClaudeBot и переходы пользователей из ИИ.
              </p>
            </div>
            <Button onClick={() => setAddOpen(true)}>
              <Plus className="w-4 h-4 mr-1.5" />
              Подключить WordPress-сайт
            </Button>
          </Card>
        ) : (
          <>
            <div className="flex items-center justify-between gap-3 flex-wrap px-3.5 py-2.5 rounded-lg border border-border bg-card text-xs">
              <div className="flex items-center gap-2 flex-wrap">
                <Globe className="w-4 h-4 text-primary shrink-0" />
                <span className="font-semibold text-foreground">{selectedSite.domain}</span>
                <Badge
                  variant="outline"
                  className={
                    selectedSite.status === 'active'
                      ? 'bg-emerald-500/10 text-emerald-400 border-emerald-500/30'
                      : 'bg-amber-500/10 text-amber-400 border-amber-500/30'
                  }
                >
                  {selectedSite.status === 'active' ? 'Активен' : 'Пауза'}
                </Badge>
              </div>
              <div className="flex items-center gap-4 flex-wrap text-muted-foreground">
                <span>
                  Квота месяца:{' '}
                  <strong className="text-foreground font-mono">
                    {selectedSite.events_this_month.toLocaleString('ru-RU')} /{' '}
                    {selectedSite.monthly_event_limit.toLocaleString('ru-RU')}
                  </strong>
                </span>
                <span>
                  Последнее событие:{' '}
                  <strong className="text-foreground">
                    {selectedSite.last_event_at
                      ? new Date(selectedSite.last_event_at).toLocaleString('ru-RU')
                      : 'нет'}
                  </strong>
                </span>
              </div>
            </div>

            <Tabs value={activeTab} onValueChange={setActiveTab} className="space-y-4">
              <TabsList className="flex flex-wrap h-auto gap-1 bg-card border border-border p-1">
                <TabsTrigger value="dashboard" className="text-xs">Дашборд</TabsTrigger>
                <TabsTrigger value="bots" className="text-xs">AI-боты</TabsTrigger>
                <TabsTrigger value="referrals" className="text-xs">Переходы из ИИ</TabsTrigger>
                <TabsTrigger value="pages" className="text-xs">Страницы</TabsTrigger>
                <TabsTrigger value="events" className="text-xs">Журнал событий</TabsTrigger>
                <TabsTrigger value="setup" className="text-xs">Подключение WordPress</TabsTrigger>
                <TabsTrigger value="reports" className="text-xs">Отчёты и ИИ</TabsTrigger>
                <TabsTrigger value="weekly" className="text-xs">Недельный отчёт</TabsTrigger>
              </TabsList>

              <TabsContent value="dashboard">
                <AiTrafficDashboardTab
                  site={selectedSite}
                  dailyStats={dailyStats}
                  periodDays={periodDays}
                  onGoToSetup={() => setActiveTab('setup')}
                />
              </TabsContent>

              <TabsContent value="bots">
                <AiTrafficBotsTab
                  bots={bots}
                  rules={rules}
                  syncingCidrs={syncingCidrs}
                  onSyncCidrs={handleSyncCidrs}
                />
              </TabsContent>

              <TabsContent value="referrals">
                <AiTrafficReferralsTab referrals={referrals} />
              </TabsContent>

              <TabsContent value="pages">
                <AiTrafficPagesTab pages={pages} />
              </TabsContent>

              <TabsContent value="events">
                <AiTrafficEventsTab
                  site={selectedSite}
                  events={events}
                  purgingTests={busyAction === 'purge_tests'}
                  onPurgeTests={handlePurgeTests}
                />
              </TabsContent>

              <TabsContent value="setup">
                <AiTrafficSetupTab
                  site={selectedSite}
                  ingestUrl={ingestUrl}
                  credentials={credentials}
                  batches={batches}
                  busyAction={busyAction}
                  onRotateKeys={handleRotateKeys}
                  onTestPing={handleTestPing}
                  onCleanupExpired={handleCleanupExpired}
                  onUpdateSettings={handleUpdateSettings}
                  onDeleteSite={handleDeleteSite}
                />
              </TabsContent>

              <TabsContent value="reports">
                <AiTrafficReportsTab
                  site={selectedSite}
                  periodDays={periodDays}
                  totals={totals}
                  bots={bots}
                  referrals={referrals}
                  pages={pages}
                  events={events}
                  insights={insights}
                  generatingInsight={generatingInsight}
                  onGenerateInsight={handleGenerateInsight}
                />
              </TabsContent>

              <TabsContent value="weekly">
                <AiTrafficWeeklyTab
                  site={selectedSite}
                  reports={weeklyReports}
                  generating={generatingWeekly}
                  onGenerate={handleGenerateWeekly}
                  onDelete={handleDeleteWeekly}
                />
              </TabsContent>
            </Tabs>
          </>
        )}
      </main>
    </div>
  );
}