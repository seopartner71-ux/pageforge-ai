import { useState, useEffect, Suspense, lazy } from 'react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { BrowserRouter, Route, Routes, Navigate } from 'react-router-dom';
import { useLocation } from 'react-router-dom';
import { Toaster as Sonner } from '@/components/ui/sonner';
import { Toaster } from '@/components/ui/toaster';
import { TooltipProvider } from '@/components/ui/tooltip';
import { LangProvider } from '@/contexts/LangContext';
import { ThemeProvider } from '@/contexts/ThemeContext';
import { supabase } from '@/integrations/supabase/client';
import { PendingApprovalScreen } from '@/components/PendingApprovalScreen';
import { useAdminRole } from '@/hooks/useAdminRole';
import { useStaffRole } from '@/hooks/useStaffRole';

const LandingPage = lazy(() => import('./pages/LandingPage.tsx'));
const AuthPage = lazy(() => import('./pages/AuthPage.tsx'));
const NotFound = lazy(() => import('./pages/NotFound.tsx'));
const DashboardPage = lazy(() => import('./pages/DashboardPage.tsx'));
const HistoryPage = lazy(() => import('./pages/HistoryPage.tsx'));
const AccountPage = lazy(() => import('./pages/AccountPage.tsx'));

const ReportRouterPage = lazy(() => import('./pages/ReportRouterPage.tsx'));
const AdminPage = lazy(() => import('./pages/AdminPage.tsx'));
const GeoAuditPage = lazy(() => import('./pages/GeoAuditPage.tsx'));
const EeatAuditPage = lazy(() => import('./pages/EeatAuditPage.tsx'));
const SharedReportPage = lazy(() => import('./pages/SharedReportPage.tsx'));
const PrivacyPage = lazy(() => import('./pages/PrivacyPage.tsx'));
const TermsPage = lazy(() => import('./pages/TermsPage.tsx'));
const LinkAuditPage = lazy(() => import('./pages/LinkAuditPage.tsx'));
const LinkProfilePage = lazy(() => import('./pages/LinkProfilePage.tsx'));
const InternalLinkAuditPage = lazy(() => import('./pages/InternalLinkAuditPage.tsx'));
const CompetitorsPage = lazy(() => import('./pages/CompetitorsPage.tsx'));
const TopAnalysisPage = lazy(() => import('./pages/TopAnalysisPage.tsx'));
const IntentPage = lazy(() => import('./pages/IntentPage.tsx'));
const SemanticCorePage = lazy(() => import('./pages/SemanticCorePage.tsx'));
const BlogTopicsPage = lazy(() => import('./pages/BlogTopicsPage.tsx'));
const SchemaAuditPage = lazy(() => import('./pages/SchemaAuditPage.tsx'));
const SerpHistoryPage = lazy(() => import('./pages/SerpHistoryPage.tsx'));
const PageSpeedPage = lazy(() => import('./pages/PageSpeedPage.tsx'));
const ResponsivePage = lazy(() => import('./pages/ResponsivePage.tsx'));
const TechnicalAuditPage = lazy(() => import('./pages/TechnicalAuditPage.tsx'));
const YandexWebmasterPage = lazy(() => import('./pages/YandexWebmasterPage.tsx'));
const YandexBusinessAuditPage = lazy(() => import('./pages/YandexBusinessAuditPage.tsx'));
const ToolsHubPage = lazy(() => import('./pages/ToolsHubPage.tsx'));
const StaffHubPage = lazy(() => import('./pages/StaffHubPage.tsx'));
const AiVisibilityPage = lazy(() => import('./pages/AiVisibilityPage.tsx'));
const AliceVisibilityPage = lazy(() => import('./pages/AliceVisibilityPage.tsx'));
const ProductVisibilityPage = lazy(() => import('./pages/ProductVisibilityPage.tsx'));
const ProductVisibilityStudyPage = lazy(() => import('./pages/ProductVisibilityStudyPage.tsx'));
const AiTrafficPage = lazy(() => import('./pages/AiTrafficPage.tsx'));
const AiKnowledgeProfilePage = lazy(() => import('./pages/AiKnowledgeProfilePage.tsx'));
const ProjectsPage = lazy(() => import('./pages/ProjectsPage.tsx'));
const SeoDashboardPage = lazy(() => import('./pages/SeoDashboardPage.tsx'));
const AdsOverviewPage = lazy(() => import('./pages/AdsOverviewPage.tsx'));
const AdsPlaceholderPage = lazy(() => import('./pages/AdsPlaceholderPage.tsx'));
const AdsAccountsPage = lazy(() => import('./pages/AdsAccountsPage.tsx'));
const AnalyticsPlaceholderPage = lazy(() => import('./pages/AnalyticsPlaceholderPage.tsx'));
const NicheOverviewPage = lazy(() => import('./pages/analytics/NicheOverviewPage.tsx'));
const NicheOpportunitiesPage = lazy(() => import('./pages/analytics/NicheOpportunitiesPage.tsx'));
const NicheEntryBarrierPage = lazy(() => import('./pages/analytics/NicheEntryBarrierPage.tsx'));
const NicheMonetizationPage = lazy(() => import('./pages/analytics/NicheMonetizationPage.tsx'));
const DemandMapPage = lazy(() => import('./pages/analytics/DemandMapPage.tsx'));
const TrendsPage = lazy(() => import('./pages/analytics/TrendsPage.tsx'));
const DemandSeasonalityPage = lazy(() => import('./pages/analytics/DemandSeasonalityPage.tsx'));
const DemandGeoLocalPage = lazy(() => import('./pages/analytics/DemandGeoLocalPage.tsx'));
const AudiencePainsPage = lazy(() => import('./pages/analytics/AudiencePainsPage.tsx'));
const AudienceSegmentsPage = lazy(() => import('./pages/analytics/AudienceSegmentsPage.tsx'));
const AudienceJtbdPage = lazy(() => import('./pages/analytics/AudienceJtbdPage.tsx'));
const FreeTopicsPage = lazy(() => import('./pages/analytics/FreeTopicsPage.tsx'));
const SeoRecoveryPage = lazy(() => import('./pages/analytics/SeoRecoveryPage.tsx'));
const SeoMonitoringPage = lazy(() => import('./pages/analytics/SeoMonitoringPage.tsx'));
const ModuleAnalysisPage = lazy(() => import('./pages/analytics/ModuleAnalysisPage.tsx'));
const SeoForecastPage = lazy(() => import('./pages/analytics/SeoForecastPage.tsx'));
const SeoPlaceholderPage = lazy(() => import('./pages/SeoPlaceholderPage.tsx'));
const AppLayout = lazy(() => import('./components/AppLayout.tsx'));
const DataCopilotWidget = lazy(() => import('./components/DataCopilotWidget.tsx'));

const queryClient = new QueryClient();

function PageLoader() {
  return (
    <div className="min-h-screen flex items-center justify-center bg-background">
      <div className="w-8 h-8 rounded-lg btn-gradient animate-pulse" />
    </div>
  );
}

function useAuthSession() {
  const [session, setSession] = useState<any>(undefined);

  useEffect(() => {
    const { data: { subscription } } = supabase.auth.onAuthStateChange((_event, nextSession) => {
      setSession(nextSession);
    });

    supabase.auth.getSession().then(({ data }) => setSession(data.session));

    return () => subscription.unsubscribe();
  }, []);

  return session;
}

function AuthGate({ children }: { children: React.ReactNode }) {
  const session = useAuthSession();
  const [isApproved, setIsApproved] = useState<boolean | undefined>(undefined);
  const location = useLocation();

  useEffect(() => {
    if (!session?.user) {
      setIsApproved(undefined);
      return;
    }

    supabase
      .from('profiles')
      .select('is_approved')
      .eq('user_id', session.user.id)
      .maybeSingle()
      .then(({ data }) => {
        setIsApproved(data?.is_approved ?? false);
      });
  }, [session?.user?.id]);

  if (session === undefined) return <PageLoader />;
  if (!session) return <Navigate to="/auth" replace state={{ from: location.pathname + location.search }} />;
  if (isApproved === undefined) return <PageLoader />;
  if (!isApproved) return <PendingApprovalScreen />;
  return <>{children}</>;
}

function AdminGate({ children }: { children: React.ReactNode }) {
  const session = useAuthSession();
  const { isAdmin, loading } = useAdminRole();
  const location = useLocation();

  if (session === undefined || loading) return <PageLoader />;
  if (!session) return <Navigate to="/auth" replace state={{ from: location.pathname + location.search }} />;
  if (!isAdmin) return <Navigate to="/dashboard" replace />;

  return <>{children}</>;
}

function StaffGate({ children }: { children: React.ReactNode }) {
  const session = useAuthSession();
  const { isStaff, loading } = useStaffRole();
  const location = useLocation();

  if (session === undefined || loading) return <PageLoader />;
  if (!session) return <Navigate to="/auth" replace state={{ from: location.pathname + location.search }} />;
  if (!isStaff) return <Navigate to="/dashboard" replace />;

  return <>{children}</>;
}

const App = () => (
  <QueryClientProvider client={queryClient}>
    <ThemeProvider>
      <LangProvider>
        <TooltipProvider>
          <Toaster />
          <Sonner />
          <BrowserRouter>
            <Suspense fallback={<PageLoader />}>
              <Routes>
                <Route path="/" element={<LandingPage />} />
                <Route path="/auth" element={<AuthPage />} />
                <Route path="/privacy" element={<PrivacyPage />} />
                <Route path="/terms" element={<TermsPage />} />
                <Route element={<AuthGate><AppLayout /></AuthGate>}>
                  <Route path="/tools" element={<ToolsHubPage />} />
                  <Route path="/seo" element={<SeoDashboardPage />} />
                  <Route path="/seo/*" element={<SeoPlaceholderPage />} />
                  <Route path="/ads" element={<AdsOverviewPage />} />
                  <Route path="/ads/accounts" element={<AdsAccountsPage />} />
                  <Route path="/ads/*" element={<AdsPlaceholderPage />} />
                  <Route path="/analytics" element={<Navigate to="/analytics/seo-forecast" replace />} />
                  <Route path="/analytics/niche/overview" element={<NicheOverviewPage />} />
                  <Route path="/analytics/niche/opportunities" element={<NicheOpportunitiesPage />} />
                  <Route path="/analytics/niche/entry-barrier" element={<NicheEntryBarrierPage />} />
                  <Route path="/analytics/niche/monetization" element={<NicheMonetizationPage />} />
                  <Route path="/analytics/niche/free-topics" element={<FreeTopicsPage />} />
                  <Route path="/analytics/demand/map" element={<DemandMapPage />} />
                  <Route path="/analytics/demand/trends" element={<TrendsPage />} />
                  <Route path="/analytics/demand/seasonality" element={<DemandSeasonalityPage />} />
                  <Route path="/analytics/demand/geo" element={<DemandGeoLocalPage />} />
                  <Route path="/analytics/audience/pains" element={<AudiencePainsPage />} />
                  <Route path="/analytics/audience/segments" element={<AudienceSegmentsPage />} />
                  <Route path="/analytics/audience/jtbd" element={<AudienceJtbdPage />} />
                  <Route path="/analytics/recovery/main" element={<SeoRecoveryPage />} />
                  <Route path="/analytics/recovery/monitoring" element={<SeoMonitoringPage />} />
                  <Route path="/analytics/seo-forecast" element={<SeoForecastPage />} />
                  <Route path="/analytics/ln/overview" element={<NicheOverviewPage />} />
                  <Route path="/analytics/demand/commercial" element={<ModuleAnalysisPage />} />
                  <Route path="/analytics/audience/journey" element={<ModuleAnalysisPage />} />
                  <Route path="/analytics/audience/journey-v2" element={<ModuleAnalysisPage />} />
                  <Route path="/analytics/audience/language" element={<ModuleAnalysisPage />} />
                  <Route path="/analytics/audience/community" element={<ModuleAnalysisPage />} />
                  <Route path="/analytics/ai/formats" element={<ModuleAnalysisPage />} />
                  <Route path="/analytics/competition/serp-reality" element={<ModuleAnalysisPage />} />
                  <Route path="/analytics/ai/ecosystem" element={<ModuleAnalysisPage />} />
                  <Route path="/analytics/competition/linkability" element={<ModuleAnalysisPage />} />
                  <Route path="/analytics/ai/eeat" element={<ModuleAnalysisPage />} />
                  <Route path="/analytics/ai/entities" element={<ModuleAnalysisPage />} />
                  <Route path="/analytics/ai/risks" element={<ModuleAnalysisPage />} />
                  <Route path="/analytics/ai/search" element={<ModuleAnalysisPage />} />
                  <Route path="/analytics/*" element={<AnalyticsPlaceholderPage />} />
                  <Route path="/dashboard" element={<DashboardPage />} />
                  <Route path="/history" element={<HistoryPage />} />
                  <Route path="/report/:id" element={<ReportRouterPage />} />
                  <Route path="/account" element={<AccountPage />} />
                  <Route path="/geo-audit" element={<GeoAuditPage />} />
                  <Route path="/eeat-audit" element={<EeatAuditPage />} />
                  <Route path="/link-audit" element={<LinkAuditPage />} />
                  <Route path="/link-profile" element={<LinkProfilePage />} />
                  <Route path="/internal-link-audit" element={<InternalLinkAuditPage />} />
                  <Route path="/competitors" element={<CompetitorsPage />} />
                  <Route path="/top-analysis" element={<TopAnalysisPage />} />
                  <Route path="/intent" element={<IntentPage />} />
                  <Route path="/semantic-core" element={<SemanticCorePage />} />
                  <Route path="/blog-topics" element={<BlogTopicsPage />} />
                  <Route path="/schema-audit" element={<SchemaAuditPage />} />
                  <Route path="/serp-history" element={<SerpHistoryPage />} />
                  <Route path="/pagespeed" element={<PageSpeedPage />} />
                  <Route path="/responsive" element={<ResponsivePage />} />
                  <Route path="/technical-audit" element={<TechnicalAuditPage />} />
                  <Route path="/yandex-webmaster" element={<YandexWebmasterPage />} />
                  <Route path="/yandex-business-audit" element={<YandexBusinessAuditPage />} />
                  <Route path="/ai-visibility" element={<AiVisibilityPage />} />
                  <Route path="/alice-visibility" element={<AliceVisibilityPage />} />
                  <Route path="/ai-traffic" element={<AiTrafficPage />} />
                  <Route path="/product-visibility" element={<ProductVisibilityPage />} />
                  <Route path="/product-visibility/:id" element={<ProductVisibilityStudyPage />} />
                  <Route path="/ai-knowledge-profile" element={<AiKnowledgeProfilePage />} />
                  <Route path="/projects" element={<ProjectsPage />} />
                </Route>
                <Route element={<AdminGate><AppLayout /></AdminGate>}>
                  <Route path="/admin" element={<AdminPage />} />
                </Route>
                <Route element={<StaffGate><AppLayout /></StaffGate>}>
                  <Route path="/staff-hub" element={<StaffHubPage />} />
                </Route>
                <Route path="/shared/:token" element={<SharedReportPage />} />
                <Route path="*" element={<NotFound />} />
              </Routes>
              <DataCopilotWidget />
            </Suspense>
          </BrowserRouter>
        </TooltipProvider>
      </LangProvider>
    </ThemeProvider>
  </QueryClientProvider>
);

export default App;
