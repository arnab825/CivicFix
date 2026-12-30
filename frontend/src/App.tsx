import { useEffect } from 'react';
import { BrowserRouter, Navigate, Outlet, Route, Routes, useLocation } from 'react-router-dom';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { Toaster, toast } from 'sonner';
import { CivicChatbotWidget } from '@/components/chat/CivicChatbotWidget';
import { supabase, isSupabaseConfigured } from '@/lib/supabase';
import {
  deleteCookie,
  getCookie,
  isSessionInactiveExpired,
  PENDING_ROLE_COOKIE,
  touchLastActive,
} from '@/lib/cookies';
import { getDashboardPath, useAuthStore } from '@/store/authStore';
import { api } from '@/lib/api';
import { AppLayout } from '@/components/layout/AppLayout';
import { RoleLayout } from '@/components/layout/RoleLayout';
import { PublicLayout } from '@/features/public/components/PublicLayout';
import { WorkerLayout } from '@/features/worker/components/WorkerLayout';
import { HomePage } from '@/features/public/pages/HomePage';
import { AboutPage } from '@/features/public/pages/AboutPage';
import { DepartmentsPage } from '@/features/public/pages/DepartmentsPage';
import { HowItWorksPage } from '@/features/public/pages/HowItWorksPage';
import { FullMapPage } from '@/features/public/pages/FullMapPage';
import { CommunityPage } from '@/features/public/pages/CommunityPage';
import { ImpactPage } from '@/features/public/pages/ImpactPage';
import { ContactPage } from '@/features/public/pages/ContactPage';
import { FaqPage } from '@/features/public/pages/FaqPage';
import { LegalPage } from '@/features/public/pages/LegalPage';
import { PublicExplorePage } from '@/features/issues/PublicExplorePage';
import { IssueDetailPage } from '@/features/issues/IssueDetailPage';
import { LoginPage } from '@/features/auth/LoginPage';
import {
  CitizenDashboardPage as DashboardPage,
  ReportIssuePage,
  TrackReportPage,
} from '@/features/citizen';
import {
  WorkerDashboardPage,
  WorkerHistoryPage,
  WorkerMapPage,
  WorkerTaskDetailPage,
} from '@/features/worker';
import {
  AdminAuditLogsPage,
  AdminDashboardPage,
  AdminDepartmentsPage,
  AdminIssueDetailPage,
  AdminMapPage,
  AdminSlaPage,
  AdminUsersPage,
} from '@/features/admin';
import {
  GovernmentAIGovernancePage,
  GovernmentAccountabilityPage,
  GovernmentCoordinationPage,
  GovernmentDashboardPage,
  GovernmentReportsPage,
  GovernmentWardsPage,
  GovernmentWorkforcePage,
} from '@/features/government';
import { ProfilePage } from '@/features/profile/ProfilePage';
import { NotificationsPage } from '@/features/notifications/NotificationsPage';
import { AnalyticsPage } from '@/features/analytics/AnalyticsPage';
import type { Profile, UserRole } from '@/types';

const queryClient = new QueryClient({
  defaultOptions: {
    queries: {
      retry: 1,
      staleTime: 30_000,
    },
  },
});

function WebsiteContainerLayout() {
  return (
    <div className="mx-auto w-full max-w-6xl px-4 py-8 sm:px-6 lg:px-8">
      <Outlet />
    </div>
  );
}

function ScrollToTop() {
  const { pathname } = useLocation();
  useEffect(() => {
    window.scrollTo({ top: 0, behavior: 'smooth' });
  }, [pathname]);
  return null;
}

function ProtectedRoute({
  children,
  allowedRoles,
}: {
  children: React.ReactNode;
  allowedRoles?: UserRole[];
}) {
  const { profile, loading, fetchProfile, signOut } = useAuthStore();
  if (loading) return <div className="p-8 text-sm text-[#68766F]">Loading session...</div>;
  if (!profile) return <Navigate to="/login" replace />;
  if (!profile.is_active) {
    const isWorker = profile.role === 'field_worker';
    return (
      <div className="mx-auto mt-12 max-w-lg rounded-2xl border border-[#E5EBE7] bg-white p-8 text-center shadow-sm">
        <div className="mx-auto mb-4 flex h-12 w-12 items-center justify-center rounded-full bg-amber-50 text-[#D99A27]">
          <span className="text-xl" aria-hidden="true">⏳</span>
        </div>
        <h1 className="text-xl font-semibold text-[#17231E]">
          {isWorker ? 'Worker Account Pending Approval' : 'Account Deactivated'}
        </h1>
        <p className="mt-2 text-sm text-[#68766F]">
          {isWorker
            ? `Your field worker registration (${profile.email}) is awaiting administrator approval. You will be able to access your assigned tasks once an admin approves your account.`
            : `Your account (${profile.email}) is currently inactive. Please contact an administrator for assistance.`}
        </p>
        <div className="mt-6 flex flex-wrap items-center justify-center gap-3">
          {isWorker && (
            <button
              type="button"
              onClick={() => void fetchProfile()}
              className="rounded-lg bg-[#176B4D] px-4 py-2 text-sm font-medium text-white hover:bg-[#2E8B68]"
            >
              Check Approval Status
            </button>
          )}
          <button
            type="button"
            onClick={() => void signOut()}
            className="rounded-lg border border-[#E5EBE7] bg-white px-4 py-2 text-sm font-medium text-[#17231E] hover:bg-[#F8FAF9]"
          >
            Sign Out
          </button>
        </div>
      </div>
    );
  }
  if (allowedRoles && !allowedRoles.includes(profile.role)) {
    return <Navigate to={getDashboardPath(profile.role)} replace />;
  }
  return <>{children}</>;
}

export function App() {
  const { fetchProfile, setAuthInProgress, setLoading, setProfile, signOut } = useAuthStore();

  useEffect(() => {
    if (!isSupabaseConfigured) {
      setLoading(false);
      return;
    }

    const expireIfInactive = async (): Promise<boolean> => {
      if (isSessionInactiveExpired()) {
        await signOut();
        setLoading(false);
        toast.info('Session expired after 7 days of inactivity. Please sign in again.');
        return true;
      }
      return false;
    };

    let resolvingSession = false;
    const syncSession = async (event?: string) => {
      if (resolvingSession || useAuthStore.getState().authInProgress) return;
      resolvingSession = true;
      try {
        if (await expireIfInactive()) return;
        touchLastActive();

        const pendingPortal = getCookie(PENDING_ROLE_COOKIE);
        if (pendingPortal) {
          setAuthInProgress(true);
          try {
            if (pendingPortal === 'field_worker') {
              await api.post('/auth/me/request-worker-role', {});
            }
            const { data: verifiedProfile } = await api.post<Profile>('/auth/verify-portal', {
              expected_role: pendingPortal,
            });
            deleteCookie(PENDING_ROLE_COOKIE);
            setProfile(verifiedProfile);
          } catch (err: unknown) {
            const detail =
              (err as { response?: { data?: { detail?: string } } })?.response?.data?.detail ||
              'This account belongs to a different portal and cannot sign in here.';
            deleteCookie(PENDING_ROLE_COOKIE);
            await signOut();
            window.location.replace(`/login?portal_error=${encodeURIComponent(detail)}`);
            return;
          } finally {
            setAuthInProgress(false);
          }
          return;
        }

        if (event === 'PASSWORD_RECOVERY') {
          await fetchProfile();
          if (window.location.pathname !== '/profile') {
            window.location.replace('/profile?recovery=1');
          }
          return;
        }

        if (!useAuthStore.getState().profile || event === 'SIGNED_IN' || event === 'TOKEN_REFRESHED') {
          await fetchProfile();
        }
      } finally {
        resolvingSession = false;
      }
    };

    supabase.auth.getSession().then(async ({ data }) => {
      if (data.session) {
        await syncSession('INITIAL_SESSION');
      } else {
        setLoading(false);
      }
    });

    const { data: listener } = supabase.auth.onAuthStateChange((event, session) => {
      if (useAuthStore.getState().authInProgress) return;
      if (session) {
        void syncSession(event);
      } else {
        setProfile(null);
      }
    });

    // Slide the 7-day inactivity window forward on user activity (throttled to 60s)
    let lastTouch = 0;
    const handleActivity = () => {
      const now = Date.now();
      if (now - lastTouch < 60_000) return;
      lastTouch = now;
      if (useAuthStore.getState().profile) {
        void expireIfInactive().then((expired) => {
          if (!expired) touchLastActive();
        });
      }
    };

    window.addEventListener('pointerdown', handleActivity, { passive: true });
    window.addEventListener('keydown', handleActivity, { passive: true });
    document.addEventListener('visibilitychange', handleActivity);

    return () => {
      listener.subscription.unsubscribe();
      window.removeEventListener('pointerdown', handleActivity);
      window.removeEventListener('keydown', handleActivity);
      document.removeEventListener('visibilitychange', handleActivity);
    };
  }, [fetchProfile, setAuthInProgress, setLoading, setProfile, signOut]);

  return (
    <QueryClientProvider client={queryClient}>
      <Toaster richColors position="top-right" closeButton />
      <BrowserRouter>
        <ScrollToTop />
        <Routes>
          {/* Public Website Routes */}
          <Route element={<PublicLayout />}>
            <Route path="/" element={<HomePage />} />
            <Route path="/about" element={<AboutPage />} />
            <Route path="/departments" element={<DepartmentsPage />} />
            <Route path="/how-it-works" element={<HowItWorksPage />} />
            <Route path="/issues/:id" element={<IssueDetailPage />} />
            <Route path="/map" element={<FullMapPage />} />
            <Route path="/community" element={<CommunityPage />} />
            <Route path="/impact" element={<ImpactPage />} />
            <Route path="/contact" element={<ContactPage />} />
            <Route path="/faq" element={<FaqPage />} />
            <Route
              path="/privacy"
              element={
                <LegalPage
                  title="Privacy Policy"
                  description="How CivicFix handles account, report, and location data."
                />
              }
            />
            <Route
              path="/terms"
              element={
                <LegalPage
                  title="Terms of Service"
                  description="Guidelines for using the CivicFix public issue reporting platform."
                />
              }
            />
            <Route
              path="/accessibility"
              element={
                <LegalPage
                  title="Accessibility Statement"
                  description="Our commitment to WCAG 2.2 AA-oriented accessible design."
                />
              }
            />
            <Route path="/explore" element={<PublicExplorePage />} />
            <Route path="/issues" element={<PublicExplorePage />} />
            <Route path="/login" element={<LoginPage />} />
            <Route path="/register" element={<LoginPage />} />

            {/* Citizen Website Routes (uses PublicNavbar + profile dropdown, no sidebar) */}
            <Route element={<WebsiteContainerLayout />}>
              <Route
                path="/my-reports"
                element={
                  <ProtectedRoute allowedRoles={['citizen']}>
                    <DashboardPage />
                  </ProtectedRoute>
                }
              />
              <Route
                path="/dashboard"
                element={
                  <ProtectedRoute allowedRoles={['citizen']}>
                    <Navigate to="/my-reports" replace />
                  </ProtectedRoute>
                }
              />
              <Route
                path="/citizen/dashboard"
                element={
                  <ProtectedRoute allowedRoles={['citizen']}>
                    <Navigate to="/my-reports" replace />
                  </ProtectedRoute>
                }
              />
              <Route
                path="/report"
                element={
                  <ProtectedRoute allowedRoles={['citizen', 'administrator']}>
                    <ReportIssuePage />
                  </ProtectedRoute>
                }
              />
              <Route
                path="/citizen/report/new"
                element={
                  <ProtectedRoute allowedRoles={['citizen', 'administrator']}>
                    <ReportIssuePage />
                  </ProtectedRoute>
                }
              />
              <Route
                path="/track"
                element={
                  <ProtectedRoute allowedRoles={['citizen', 'administrator']}>
                    <TrackReportPage />
                  </ProtectedRoute>
                }
              />
            </Route>
          </Route>

          {/* Field Worker Website Routes */}
          <Route element={<WorkerLayout />}>
            <Route
              path="/worker"
              element={
                <ProtectedRoute allowedRoles={['field_worker', 'administrator']}>
                  <WorkerDashboardPage />
                </ProtectedRoute>
              }
            />
            <Route
              path="/worker/dashboard"
              element={
                <ProtectedRoute allowedRoles={['field_worker', 'administrator']}>
                  <Navigate to="/worker" replace />
                </ProtectedRoute>
              }
            />
            <Route
              path="/worker/coordination"
              element={
                <ProtectedRoute allowedRoles={['field_worker', 'administrator']}>
                  <WorkerDashboardPage />
                </ProtectedRoute>
              }
            />
            <Route
              path="/worker/tasks/:id"
              element={
                <ProtectedRoute allowedRoles={['field_worker', 'administrator']}>
                  <WorkerTaskDetailPage />
                </ProtectedRoute>
              }
            />
            <Route
              path="/worker/map"
              element={
                <ProtectedRoute allowedRoles={['field_worker', 'administrator']}>
                  <WorkerMapPage />
                </ProtectedRoute>
              }
            />
            <Route
              path="/worker/history"
              element={
                <ProtectedRoute allowedRoles={['field_worker', 'administrator']}>
                  <WorkerHistoryPage />
                </ProtectedRoute>
              }
            />
          </Route>

          {/* Administrator Dashboard Routes */}
          <Route element={<AppLayout />}>
            <Route
              path="/admin"
              element={
                <ProtectedRoute allowedRoles={['administrator']}>
                  <GovernmentDashboardPage />
                </ProtectedRoute>
              }
            />
            <Route
              path="/admin/dashboard"
              element={
                <ProtectedRoute allowedRoles={['administrator']}>
                  <Navigate to="/admin" replace />
                </ProtectedRoute>
              }
            />
            <Route
              path="/admin/triage"
              element={
                <ProtectedRoute allowedRoles={['administrator']}>
                  <AdminDashboardPage />
                </ProtectedRoute>
              }
            />
            <Route
              path="/admin/users"
              element={
                <ProtectedRoute allowedRoles={['administrator']}>
                  <AdminUsersPage />
                </ProtectedRoute>
              }
            />
            <Route
              path="/admin/departments"
              element={
                <ProtectedRoute allowedRoles={['administrator']}>
                  <AdminDepartmentsPage />
                </ProtectedRoute>
              }
            />
            <Route
              path="/admin/routing"
              element={
                <ProtectedRoute allowedRoles={['administrator']}>
                  <AdminDepartmentsPage />
                </ProtectedRoute>
              }
            />
            <Route
              path="/admin/wards"
              element={
                <ProtectedRoute allowedRoles={['administrator']}>
                  <GovernmentWardsPage />
                </ProtectedRoute>
              }
            />
            <Route
              path="/admin/coordination"
              element={
                <ProtectedRoute allowedRoles={['administrator']}>
                  <GovernmentCoordinationPage />
                </ProtectedRoute>
              }
            />
            <Route
              path="/admin/workforce"
              element={
                <ProtectedRoute allowedRoles={['administrator']}>
                  <GovernmentWorkforcePage />
                </ProtectedRoute>
              }
            />
            <Route
              path="/admin/audit-logs"
              element={
                <ProtectedRoute allowedRoles={['administrator']}>
                  <AdminAuditLogsPage />
                </ProtectedRoute>
              }
            />
            <Route
              path="/admin/map"
              element={
                <ProtectedRoute allowedRoles={['administrator']}>
                  <AdminMapPage />
                </ProtectedRoute>
              }
            />
            <Route
              path="/admin/sla"
              element={
                <ProtectedRoute allowedRoles={['administrator']}>
                  <GovernmentAccountabilityPage />
                </ProtectedRoute>
              }
            />
            <Route
              path="/admin/sla-rules"
              element={
                <ProtectedRoute allowedRoles={['administrator']}>
                  <AdminSlaPage />
                </ProtectedRoute>
              }
            />
            <Route
              path="/admin/ai-governance"
              element={
                <ProtectedRoute allowedRoles={['administrator']}>
                  <GovernmentAIGovernancePage />
                </ProtectedRoute>
              }
            />
            <Route
              path="/admin/reports"
              element={
                <ProtectedRoute allowedRoles={['administrator']}>
                  <GovernmentReportsPage />
                </ProtectedRoute>
              }
            />
            <Route
              path="/admin/issues/:id"
              element={
                <ProtectedRoute allowedRoles={['administrator']}>
                  <AdminIssueDetailPage />
                </ProtectedRoute>
              }
            />
            {/* Legacy /government/* redirects preserved for backward compatibility */}
            <Route
              path="/government/dashboard"
              element={
                <ProtectedRoute allowedRoles={['administrator']}>
                  <Navigate to="/admin" replace />
                </ProtectedRoute>
              }
            />
            <Route
              path="/government/wards"
              element={
                <ProtectedRoute allowedRoles={['administrator']}>
                  <Navigate to="/admin/wards" replace />
                </ProtectedRoute>
              }
            />
            <Route
              path="/government/coordination"
              element={
                <ProtectedRoute allowedRoles={['administrator']}>
                  <Navigate to="/admin/coordination" replace />
                </ProtectedRoute>
              }
            />
            <Route
              path="/government/workforce"
              element={
                <ProtectedRoute allowedRoles={['administrator']}>
                  <Navigate to="/admin/workforce" replace />
                </ProtectedRoute>
              }
            />
            <Route
              path="/government/accountability"
              element={
                <ProtectedRoute allowedRoles={['administrator']}>
                  <Navigate to="/admin/sla" replace />
                </ProtectedRoute>
              }
            />
            <Route
              path="/government/ai-governance"
              element={
                <ProtectedRoute allowedRoles={['administrator']}>
                  <Navigate to="/admin/ai-governance" replace />
                </ProtectedRoute>
              }
            />
            <Route
              path="/government/reports"
              element={
                <ProtectedRoute allowedRoles={['administrator']}>
                  <Navigate to="/admin/reports" replace />
                </ProtectedRoute>
              }
            />
            <Route
              path="/analytics"
              element={
                <ProtectedRoute allowedRoles={['field_worker', 'administrator']}>
                  <AnalyticsPage />
                </ProtectedRoute>
              }
            />
          </Route>

          {/* Shared Role-Aware Routes */}
          <Route element={<RoleLayout />}>
            <Route
              path="/notifications"
              element={
                <ProtectedRoute>
                  <NotificationsPage />
                </ProtectedRoute>
              }
            />
            <Route
              path="/profile"
              element={
                <ProtectedRoute>
                  <ProfilePage />
                </ProtectedRoute>
              }
            />
          </Route>
        </Routes>
        <CivicChatbotWidget />
      </BrowserRouter>
    </QueryClientProvider>
  );
}

export default App;
