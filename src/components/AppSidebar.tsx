import { NavLink, useLocation, useNavigate } from 'react-router-dom';
import { useEffect, useState } from 'react';
import { supabase } from '@/integrations/supabase/client';
import {
  Sidebar,
  SidebarContent,
  SidebarGroup,
  SidebarGroupContent,
  SidebarGroupLabel,
  SidebarMenu,
  SidebarMenuButton,
  SidebarMenuItem,
  SidebarHeader,
  SidebarFooter,
  useSidebar,
} from '@/components/ui/sidebar';
import { Collapsible, CollapsibleContent, CollapsibleTrigger } from '@/components/ui/collapsible';
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu';
import { Avatar, AvatarFallback } from '@/components/ui/avatar';
import {
  LayoutGrid, Search, Sparkles, Link2, Users, BarChart3, Target,
  Code2, History as HistoryIcon, Zap, Smartphone, Network, FileText,
  PenSquare, User, Settings, Bot, ShieldAlert, Gauge, LifeBuoy, Radar, Mic, FolderKanban,
  ChevronDown, BarChart2,
  Megaphone, LayoutDashboard, Briefcase, Rocket, MessageSquare, FileBarChart, Wand2, ShieldCheck,
  UserCircle2, UsersRound, CreditCard, LogOut, ChevronsUpDown,
  PieChart, Activity, ShoppingBag,
} from 'lucide-react';
import { useAdminRole } from '@/hooks/useAdminRole';
import { useStaffRole } from '@/hooks/useStaffRole';
import { ANALYTICS_SECTIONS } from '@/lib/analyticsNav';
import { SEO_SECTIONS } from '@/lib/seoNav';
import { useLang } from '@/contexts/LangContext';

type Item = { label: string; path: string; icon: any };
type Group = { label: string; items: Item[] };

// Префетч чанков: при наведении на пункт меню начинаем грузить код страницы,
// чтобы при клике переход был мгновенным.
const PREFETCH: Record<string, () => Promise<unknown>> = {
  '/tools': () => import('@/pages/ToolsHubPage'),
  '/dashboard': () => import('@/pages/DashboardPage'),
  '/geo-audit': () => import('@/pages/GeoAuditPage'),
  '/eeat-audit': () => import('@/pages/EeatAuditPage'),
  '/schema-audit': () => import('@/pages/SchemaAuditPage'),
  '/link-audit': () => import('@/pages/LinkAuditPage'),
  '/link-profile': () => import('@/pages/LinkProfilePage'),
  '/internal-link-audit': () => import('@/pages/InternalLinkAuditPage'),
  '/pagespeed': () => import('@/pages/PageSpeedPage'),
  '/responsive': () => import('@/pages/ResponsivePage'),
  '/technical-audit': () => import('@/pages/TechnicalAuditPage'),
  '/yandex-webmaster': () => import('@/pages/YandexWebmasterPage'),
  '/yandex-business-audit': () => import('@/pages/YandexBusinessAuditPage'),
  '/serp-history': () => import('@/pages/SerpHistoryPage'),
  '/competitors': () => import('@/pages/CompetitorsPage'),
  '/top-analysis': () => import('@/pages/TopAnalysisPage'),
  '/semantic-core': () => import('@/pages/SemanticCorePage'),
  '/blog-topics': () => import('@/pages/BlogTopicsPage'),
  '/intent': () => import('@/pages/IntentPage'),
  '/history': () => import('@/pages/HistoryPage'),
  '/account': () => import('@/pages/AccountPage'),
  '/admin': () => import('@/pages/AdminPage'),
  '/staff-hub': () => import('@/pages/StaffHubPage'),
  '/ai-visibility': () => import('@/pages/AiVisibilityPage'),
  '/alice-visibility': () => import('@/pages/AliceVisibilityPage'),
  '/ai-traffic': () => import('@/pages/AiTrafficPage'),
  '/product-visibility': () => import('@/pages/ProductVisibilityPage'),
  '/ai-knowledge-profile': () => import('@/pages/AiKnowledgeProfilePage'),
  '/projects': () => import('@/pages/ProjectsPage'),
  '/seo': () => import('@/pages/SeoDashboardPage'),
};
const prefetched = new Set<string>();
function prefetch(path: string) {
  if (prefetched.has(path)) return;
  const fn = PREFETCH[path];
  if (!fn) return;
  prefetched.add(path);
  fn().catch(() => prefetched.delete(path));
}

const MAIN_ITEMS: Item[] = [
  { label: 'Все инструменты', path: '/tools', icon: LayoutGrid },
  { label: 'Проекты', path: '/projects', icon: FolderKanban },
  { label: 'AI-трафик', path: '/ai-traffic', icon: Activity },
  { label: 'Товарная видимость', path: '/product-visibility', icon: ShoppingBag },
];

const SEO_ALL_ITEMS: Item[] = SEO_SECTIONS.flatMap((s) => s.items);

const ADS_ITEMS: Item[] = [
  { label: 'Обзор', path: '/ads', icon: LayoutDashboard },
  { label: 'Кабинеты', path: '/ads/accounts', icon: Briefcase },
  { label: 'Кампании', path: '/ads/campaigns', icon: Rocket },
  { label: 'Поисковые запросы', path: '/ads/queries', icon: Search },
  { label: 'Объявления', path: '/ads/creatives', icon: MessageSquare },
  { label: 'AI-рекомендации', path: '/ads/ai-recommendations', icon: Sparkles },
  { label: 'Отчёты', path: '/ads/reports', icon: FileBarChart },
  { label: 'Автоматизация', path: '/ads/automation', icon: Wand2 },
  { label: 'Аудит кабинета (AI)', path: '/ads/audit', icon: ShieldCheck },
];

const EN_LABELS: Record<string, string> = {
  "Все инструменты": "All tools",
  "Проекты": "Projects",
  "AI-трафик": "AI Traffic",
  "Товарная видимость": "Product visibility",
  "История": "History",
  "Админ-панель": "Admin panel",
  "Аудит сайта": "Site audit",
  "On-page страницы": "On-page analysis",
  "Технический аудит": "Technical audit",
  "Коммерческие факторы": "Commercial factors",
  "Микроразметка": "Structured data",
  "Адаптивность": "Responsive design",
  "Яндекс Вебмастер": "Yandex Webmaster",
  "Аудит карточки ЯБ": "Yandex Business Card Audit",
  "Контент": "Content",
  "Семантическое ядро": "Keyword research",
  "Темы для блога": "Blog topics",
  "Интент запросов": "Search intent",
  "Видимость в ИИ-ответах": "AI search visibility",
  "Видимость в ответах Алисы": "Alice search visibility",
  "AI Knowledge Profile": "AI Knowledge Profile",
  "Ссылки": "Links",
  "Ссылочный аудит": "Backlink audit",
  "Аудит перелинковки": "Internal link audit",
  "Ссылочный профиль": "Backlink profile",
  "Конкуренты": "Competitors",
  "Анализ конкурентов": "Competitor analysis",
  "Анализ ТОП выдачи": "Top SERP analysis",
  "История SERP": "SERP history",
  "Обзор": "Overview",
  "Кабинеты": "Accounts",
  "Кампании": "Campaigns",
  "Поисковые запросы": "Search queries",
  "Объявления": "Ads",
  "AI-рекомендации": "AI recommendations",
  "Отчёты": "Reports",
  "Автоматизация": "Automation",
  "Аудит кабинета (AI)": "Account audit (AI)",
  "Анализ ниши": "Niche analysis",
  "Картина ниши, структуры и точек роста": "Niche structure and growth opportunities",
  "Поиск перспективных рыночных возможностей": "Market opportunities",
  "Оценка сложности входа в нишу": "Niche entry difficulty",
  "Соответствие ниши модели монетизации": "Monetization fit",
  "Анализ спроса": "Demand analysis",
  "Карта реального и ценного поискового спроса": "Search demand map",
  "Поиск трендов, сигналов и будущих сдвигов": "Trends and emerging signals",
  "Анализ сезонности, циклов и всплесков спроса": "Seasonality and demand cycles",
  "Географические и локальные возможности": "Geographic and local opportunities",
  "Спрос с высокой коммерческой ценностью": "High-value commercial demand",
  "Анализ аудитории": "Audience analysis",
  "Реальные проблемы и боли аудитории": "Audience problems and pain points",
  "Сегментация аудитории по ценности и поведению": "Audience segments",
  "Карта задач, стоящих за поиском (JTBD)": "Search jobs to be done (JTBD)",
  "Запросы по этапам пути покупателя": "Buyer journey queries",
  "Карта пути покупателя (базовая v2.1)": "Buyer journey map (basic v2.1)",
  "Карта языка, терминов и формулировок ниши": "Niche language and terminology",
  "Живой язык и сигналы сообщества": "Community language and signals",
  "Контент и темы": "Content and topics",
  "Поиск свободных и недозакрытых тем": "Untapped topics",
  "Подбор форматов под спрос и интенты": "Content formats for demand and intent",
  "Анализ конкуренции": "Competition analysis",
  "Проверка реальной конкурентности SERP": "SERP competition",
  "Анализ платформ, площадок и внешней среды": "Platforms and ecosystem",
  "Потенциал получения естественных ссылок": "Natural link potential",
  "Доверие, сущности и риски": "Trust, entities and risks",
  "Требования к доверию и экспертности (E-E-A-T)": "Trust and expertise (E-E-A-T)",
  "Карта сущностей и смысловых связей ниши": "Entities and semantic relationships",
  "Регуляторные, репутационные и контентные риски": "Regulatory, reputation and content risks",
  "Возможности в ИИ-поиске": "AI search opportunities",
  "SEO Мониторинг": "SEO monitoring",
  "SEO прогнозы": "SEO forecasts",
  "SEO-прогноз": "SEO forecast"
};

export function AppSidebar() {
  const { lang, tr } = useLang();
  const label = (value: string) => lang === 'en' ? EN_LABELS[value] ?? value : value;
  const { state } = useSidebar();
  const collapsed = state === 'collapsed';
  const { pathname } = useLocation();
  const navigate = useNavigate();
  const { isAdmin } = useAdminRole();
  const { isStaff } = useStaffRole();

  const isActive = (path: string) => pathname === path;
  const seoPaths = SEO_ALL_ITEMS.map((i) => i.path).concat('/seo');
  const isSeoActive = seoPaths.includes(pathname) || pathname.startsWith('/seo');
  const [seoOpen, setSeoOpen] = useState(isSeoActive);
  const [seoSubOpen, setSeoSubOpen] = useState<Record<string, boolean>>(() => {
    const init: Record<string, boolean> = {};
    for (const s of SEO_SECTIONS) {
      init[s.label] = s.items.some((it) => pathname === it.path);
    }
    return init;
  });
  const adsPaths = ADS_ITEMS.map((i) => i.path);
  const isAdsActive = adsPaths.some((p) => pathname === p || pathname.startsWith(p + '/'));
  const [adsOpen, setAdsOpen] = useState(isAdsActive || pathname.startsWith('/ads'));
  const isAnalyticsActive = pathname.startsWith('/analytics');
  const [analyticsOpen, setAnalyticsOpen] = useState(isAnalyticsActive);
  const [analyticsSubOpen, setAnalyticsSubOpen] = useState<Record<string, boolean>>(() => {
    const init: Record<string, boolean> = {};
    for (const s of ANALYTICS_SECTIONS) {
      init[s.label] = s.items.some((it) => pathname.startsWith(it.path));
    }
    return init;
  });

  const bottomItems: Item[] = [
    { label: 'История', path: '/history', icon: HistoryIcon },
    ...(isStaff
      ? [{ label: 'Help me', path: '/staff-hub', icon: LifeBuoy } as Item]
      : []),
    ...(isAdmin
      ? [{ label: 'Админ-панель', path: '/admin', icon: Settings } as Item]
      : []),
  ];

  const [user, setUser] = useState<{ name: string; email: string } | null>(null);
  useEffect(() => {
    let active = true;
    supabase.auth.getUser().then(({ data }) => {
      if (!active || !data.user) return;
      const meta: any = data.user.user_metadata || {};
      const name =
        meta.full_name || meta.name ||
        (data.user.email ? data.user.email.split('@')[0] : 'Пользователь');
      setUser({ name, email: data.user.email ?? '' });
    });
    return () => { active = false; };
  }, []);
  const initials = (user?.name ?? 'U')
    .split(/\s+/).slice(0, 2).map((s) => s[0]?.toUpperCase()).join('') || 'U';

  const handleLogout = async () => {
    await supabase.auth.signOut();
    navigate('/auth');
  };

  return (
    <Sidebar collapsible="icon">
      <SidebarHeader className="border-b border-border/60">
        <div
          className="flex items-center gap-2 px-2 py-1.5 cursor-pointer"
          onClick={() => navigate('/tools')}
        >
          <div className="w-7 h-7 rounded-md bg-primary flex items-center justify-center shrink-0">
            <Bot className="w-4 h-4 text-primary-foreground" />
          </div>
          {!collapsed && (
            <div className="flex flex-col leading-tight">
              <span className="font-semibold text-sm text-foreground">{tr.appName}</span>
              <span className="text-[10px] text-muted-foreground">Workbench</span>
            </div>
          )}
        </div>
      </SidebarHeader>

      <SidebarContent>
        <SidebarGroup>
          <SidebarGroupContent>
            <SidebarMenu>
              {MAIN_ITEMS.map((item) => {
                const Icon = item.icon;
                return (
                  <SidebarMenuItem key={item.path}>
                    <SidebarMenuButton asChild isActive={isActive(item.path)} tooltip={label(item.label)}>
                      <NavLink
                        to={item.path}
                        className="flex items-center gap-2"
                        onMouseEnter={() => prefetch(item.path)}
                        onFocus={() => prefetch(item.path)}
                        onTouchStart={() => prefetch(item.path)}
                      >
                        <Icon className="h-4 w-4 shrink-0" />
                        <span>{label(item.label)}</span>
                      </NavLink>
                    </SidebarMenuButton>
                  </SidebarMenuItem>
                );
              })}
            </SidebarMenu>
          </SidebarGroupContent>
        </SidebarGroup>

        <SidebarGroup>
          {!collapsed && <SidebarGroupLabel>SEO</SidebarGroupLabel>}
          <SidebarGroupContent>
            <Collapsible open={collapsed ? true : seoOpen} onOpenChange={setSeoOpen}>
              <SidebarMenu>
                <SidebarMenuItem>
                  <div className="flex items-center gap-1">
                    <SidebarMenuButton
                      asChild
                      isActive={isActive('/seo')}
                      tooltip="SEO Dashboard"
                      className="flex-1"
                    >
                      <NavLink
                        to="/seo"
                        className="flex items-center gap-2"
                        onMouseEnter={() => prefetch('/seo')}
                        onFocus={() => prefetch('/seo')}
                      >
                        <BarChart2 className="h-4 w-4 shrink-0" />
                        <span>SEO</span>
                      </NavLink>
                    </SidebarMenuButton>
                    {!collapsed && (
                      <CollapsibleTrigger
                        aria-label={lang === 'ru' ? 'Развернуть SEO' : 'Expand SEO'}
                        className="h-7 w-7 inline-flex items-center justify-center rounded-md text-muted-foreground hover:bg-sidebar-accent hover:text-sidebar-accent-foreground transition-colors"
                      >
                        <ChevronDown
                          className={`h-4 w-4 transition-transform ${seoOpen ? 'rotate-180' : ''}`}
                        />
                      </CollapsibleTrigger>
                    )}
                  </div>
                </SidebarMenuItem>

                <CollapsibleContent>
                  <div className={collapsed ? '' : 'pl-3 mt-1 border-l border-border/40 ml-3 space-y-1'}>
                    {SEO_SECTIONS.map((section) => {
                      const open = seoSubOpen[section.label] ?? false;
                      return (
                        <Collapsible
                          key={label(section.label)}
                          open={collapsed ? true : open}
                          onOpenChange={(v) =>
                            setSeoSubOpen((s) => ({ ...s, [section.label]: v }))
                          }
                        >
                          {!collapsed && (
                            <CollapsibleTrigger className="w-full flex items-center justify-between px-2 py-1.5 text-[11px] font-semibold uppercase tracking-wide text-muted-foreground hover:text-foreground transition-colors">
                              <span>{label(section.label)}</span>
                              <ChevronDown
                                className={`h-3.5 w-3.5 transition-transform ${open ? 'rotate-180' : ''}`}
                              />
                            </CollapsibleTrigger>
                          )}
                          <CollapsibleContent>
                            {section.items.map((item) => {
                              const Icon = item.icon;
                              return (
                                <SidebarMenuItem key={item.path}>
                                  <SidebarMenuButton
                                    asChild
                                    isActive={isActive(item.path)}
                                    tooltip={label(item.label)}
                                  >
                                    <NavLink
                                      to={item.path}
                                      className="flex items-center gap-2"
                                      onMouseEnter={() => prefetch(item.path)}
                                      onFocus={() => prefetch(item.path)}
                                      onTouchStart={() => prefetch(item.path)}
                                    >
                                      <Icon className="h-4 w-4 shrink-0" />
                                      <span>{label(item.label)}</span>
                                    </NavLink>
                                  </SidebarMenuButton>
                                </SidebarMenuItem>
                              );
                            })}
                          </CollapsibleContent>
                        </Collapsible>
                      );
                    })}
                  </div>
                </CollapsibleContent>
              </SidebarMenu>
            </Collapsible>
          </SidebarGroupContent>
        </SidebarGroup>

        <SidebarGroup>
          {!collapsed && (
            <SidebarGroupLabel className="flex items-center gap-2">
              <span>{lang === 'ru' ? 'РЕКЛАМА' : 'ADVERTISING'}</span>
              <span className="text-[9px] font-semibold uppercase px-1.5 py-0.5 rounded-md bg-blue-500/15 text-blue-400 border border-blue-500/30 tracking-wide">
                {lang === 'ru' ? 'Новое' : 'New'}
              </span>
            </SidebarGroupLabel>
          )}
          <SidebarGroupContent>
            <Collapsible open={collapsed ? true : adsOpen} onOpenChange={setAdsOpen}>
              <SidebarMenu>
                <SidebarMenuItem>
                  <div className="flex items-center gap-1">
                    <SidebarMenuButton
                      asChild
                      isActive={isActive('/ads')}
                      tooltip={lang === 'ru' ? 'Реклама — Обзор' : 'Advertising — Overview'}
                      className="flex-1"
                    >
                      <NavLink
                        to="/ads"
                        className="flex items-center gap-2"
                        onMouseEnter={() => prefetch('/ads')}
                        onFocus={() => prefetch('/ads')}
                      >
                        <Megaphone className="h-4 w-4 shrink-0" />
                        <span>{lang === 'ru' ? 'Реклама' : 'Advertising'}</span>
                      </NavLink>
                    </SidebarMenuButton>
                    {!collapsed && (
                      <CollapsibleTrigger
                        aria-label={lang === 'ru' ? 'Развернуть Реклама' : 'Expand advertising'}
                        className="h-7 w-7 inline-flex items-center justify-center rounded-md text-muted-foreground hover:bg-sidebar-accent hover:text-sidebar-accent-foreground transition-colors"
                      >
                        <ChevronDown
                          className={`h-4 w-4 transition-transform ${adsOpen ? 'rotate-180' : ''}`}
                        />
                      </CollapsibleTrigger>
                    )}
                  </div>
                </SidebarMenuItem>

                <CollapsibleContent>
                  <div className={collapsed ? '' : 'pl-3 mt-1 border-l border-border/40 ml-3'}>
                    {ADS_ITEMS.map((item) => {
                      const Icon = item.icon;
                      return (
                        <SidebarMenuItem key={item.path}>
                          <SidebarMenuButton asChild isActive={isActive(item.path)} tooltip={label(item.label)}>
                            <NavLink
                              to={item.path}
                              className="flex items-center gap-2"
                              onMouseEnter={() => prefetch(item.path)}
                              onFocus={() => prefetch(item.path)}
                              onTouchStart={() => prefetch(item.path)}
                            >
                              <Icon className="h-4 w-4 shrink-0" />
                              <span>{label(item.label)}</span>
                            </NavLink>
                          </SidebarMenuButton>
                        </SidebarMenuItem>
                      );
                    })}
                  </div>
                </CollapsibleContent>
              </SidebarMenu>
            </Collapsible>
          </SidebarGroupContent>
        </SidebarGroup>

        <SidebarGroup>
          {!collapsed && (
            <SidebarGroupLabel className="flex items-center gap-2">
              <span>{lang === 'ru' ? 'АНАЛИТИКА' : 'ANALYTICS'}</span>
              <span className="text-[9px] font-semibold uppercase px-1.5 py-0.5 rounded-md bg-blue-500/15 text-blue-400 border border-blue-500/30 tracking-wide">
                {lang === 'ru' ? 'Новое' : 'New'}
              </span>
            </SidebarGroupLabel>
          )}
          <SidebarGroupContent>
            <Collapsible
              open={collapsed ? true : analyticsOpen}
              onOpenChange={setAnalyticsOpen}
            >
              <SidebarMenu>
                <SidebarMenuItem>
                  <div className="flex items-center gap-1">
                    <SidebarMenuButton
                      asChild
                      isActive={isActive('/analytics')}
                      tooltip={lang === 'ru' ? 'Аналитика' : 'Analytics'}
                      className="flex-1"
                    >
                      <NavLink to="/analytics" className="flex items-center gap-2">
                        <PieChart className="h-4 w-4 shrink-0" />
                        <span>{lang === 'ru' ? 'Аналитика' : 'Analytics'}</span>
                      </NavLink>
                    </SidebarMenuButton>
                    {!collapsed && (
                      <CollapsibleTrigger
                        aria-label={lang === 'ru' ? 'Развернуть Аналитика' : 'Expand analytics'}
                        className="h-7 w-7 inline-flex items-center justify-center rounded-md text-muted-foreground hover:bg-sidebar-accent hover:text-sidebar-accent-foreground transition-colors"
                      >
                        <ChevronDown
                          className={`h-4 w-4 transition-transform ${analyticsOpen ? 'rotate-180' : ''}`}
                        />
                      </CollapsibleTrigger>
                    )}
                  </div>
                </SidebarMenuItem>

                <CollapsibleContent>
                  <div className={collapsed ? '' : 'pl-3 mt-1 border-l border-border/40 ml-3 space-y-1'}>
                    {ANALYTICS_SECTIONS.map((section) => {
                      const open = analyticsSubOpen[section.label] ?? false;
                      return (
                        <Collapsible
                          key={label(section.label)}
                          open={collapsed ? true : open}
                          onOpenChange={(v) =>
                            setAnalyticsSubOpen((s) => ({ ...s, [section.label]: v }))
                          }
                        >
                          {!collapsed && (
                            <CollapsibleTrigger className="w-full flex items-center justify-between px-2 py-1.5 text-[11px] font-semibold uppercase tracking-wide text-muted-foreground hover:text-foreground transition-colors">
                              <span>{label(section.label)}</span>
                              <ChevronDown
                                className={`h-3.5 w-3.5 transition-transform ${open ? 'rotate-180' : ''}`}
                              />
                            </CollapsibleTrigger>
                          )}
                          <CollapsibleContent>
                            {section.items.map((item) => {
                              const Icon = item.icon;
                              return (
                                <SidebarMenuItem key={item.path}>
                                  <SidebarMenuButton
                                    asChild
                                    isActive={isActive(item.path)}
                                    tooltip={label(item.label)}
                                  >
                                    <NavLink to={item.path} className="flex items-center gap-2">
                                      <Icon className="h-4 w-4 shrink-0" />
                                      <span>{label(item.label)}</span>
                                    </NavLink>
                                  </SidebarMenuButton>
                                </SidebarMenuItem>
                              );
                            })}
                          </CollapsibleContent>
                        </Collapsible>
                      );
                    })}
                  </div>
                </CollapsibleContent>
              </SidebarMenu>
            </Collapsible>
          </SidebarGroupContent>
        </SidebarGroup>
      </SidebarContent>

      <SidebarFooter className="border-t border-border/60">
        <SidebarMenu>
          {bottomItems.map((item) => {
            const Icon = item.icon;
            return (
              <SidebarMenuItem key={item.path}>
                <SidebarMenuButton asChild isActive={isActive(item.path)} tooltip={label(item.label)}>
                  <NavLink
                    to={item.path}
                    className="flex items-center gap-2"
                    onMouseEnter={() => prefetch(item.path)}
                    onFocus={() => prefetch(item.path)}
                    onTouchStart={() => prefetch(item.path)}
                  >
                    <Icon className="h-4 w-4 shrink-0" />
                    <span>{label(item.label)}</span>
                  </NavLink>
                </SidebarMenuButton>
              </SidebarMenuItem>
            );
          })}

          <SidebarMenuItem>
            <DropdownMenu>
              <DropdownMenuTrigger asChild>
                <SidebarMenuButton
                  size="lg"
                  tooltip={user?.name ?? tr.nav.account}
                  className="data-[state=open]:bg-sidebar-accent data-[state=open]:text-sidebar-accent-foreground"
                >
                  <Avatar className="h-7 w-7 rounded-md">
                    <AvatarFallback className="rounded-md bg-primary/15 text-primary text-xs font-semibold">
                      {initials}
                    </AvatarFallback>
                  </Avatar>
                  {!collapsed && (
                    <>
                      <div className="grid flex-1 text-left text-sm leading-tight min-w-0">
                        <span className="truncate font-medium">{user?.name ?? tr.nav.account}</span>
                        <span className="truncate text-[11px] text-muted-foreground">
                          {user?.email ?? ''}
                        </span>
                      </div>
                      <ChevronsUpDown className="ml-auto h-4 w-4 opacity-60" />
                    </>
                  )}
                </SidebarMenuButton>
              </DropdownMenuTrigger>
              <DropdownMenuContent
                side="top"
                align="end"
                className="w-56"
                sideOffset={8}
              >
                <DropdownMenuLabel className="font-normal">
                  <div className="flex flex-col">
                    <span className="text-sm font-medium truncate">{user?.name ?? tr.nav.account}</span>
                    <span className="text-[11px] text-muted-foreground truncate">{user?.email}</span>
                  </div>
                </DropdownMenuLabel>
                <DropdownMenuSeparator />
                <DropdownMenuItem onClick={() => navigate('/account')}>
                  <UserCircle2 className="w-4 h-4 mr-2" />
                  {lang === 'ru' ? 'Профиль' : 'Profile'}
                </DropdownMenuItem>
                <DropdownMenuItem onClick={() => navigate('/account')}>
                  <UsersRound className="w-4 h-4 mr-2" />
                  {lang === 'ru' ? 'Команда' : 'Team'}
                </DropdownMenuItem>
                <DropdownMenuItem onClick={() => navigate('/account')}>
                  <CreditCard className="w-4 h-4 mr-2" />
                  {lang === 'ru' ? 'Биллинг / Подписка' : 'Billing / Subscription'}
                </DropdownMenuItem>
                <DropdownMenuSeparator />
                <DropdownMenuItem
                  onClick={handleLogout}
                  className="text-red-500 focus:text-red-500 focus:bg-red-500/10"
                >
                  <LogOut className="w-4 h-4 mr-2" />
                  {lang === 'ru' ? 'Выйти' : 'Sign out'}
                </DropdownMenuItem>
              </DropdownMenuContent>
            </DropdownMenu>
          </SidebarMenuItem>
        </SidebarMenu>
      </SidebarFooter>
    </Sidebar>
  );
}