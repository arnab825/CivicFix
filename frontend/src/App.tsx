import { useEffect } from 'react';
import { BrowserRouter, Navigate, Route, Routes } from 'react-router-dom';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { Toaster } from 'sonner';
import { supabase, isSupabaseConfigured } from '@/lib/supabase';
import { useAuthStore } from '@/store/authStore';
import { api } from '@/lib/api';
import { AppLayout } from '@/components/layout/AppLayout';
import { PublicLayout } from '@/features/public/components/PublicLayout';
import { HomePage } from '@/features/public/pages/HomePage';
import { AboutPage } from '@/features/public/pages/AboutPage';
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
import { DashboardPage } from '@/features/dashboard/DashboardPage';
import { ReportIssuePage } from '@/features/citizen/ReportIssuePage';
import { ProfilePage } from '@/features/citizen/ProfilePage';
import { AdminDashboardPage } from '@/features/admin/AdminDashboardPage';
import { AdminUsersPage } from '@/features/admin/AdminUsersPage';
import { WorkerDashboardPage } from '@/features/worker/WorkerDashboardPage';
import { AnalyticsPage } from '@/features/analytics/AnalyticsPage';
import type { UserRole } from '@/types';

const queryClient = new QueryClient({
  defaultOptions: {
    queries: {
      retry: 1,
      staleTime: 30_000,
    },
  },
});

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
    return <Navigate to="/explore" replace />;
  }
  return <>{children}</>;
}

export function App() {
  const { fetchProfile, setLoading } = useAuthStore();

  useEffect(() => {
    if (!isSupabaseConfigured) {
      setLoading(false);
      return;
    }
    supabase.auth.getSession().then(({ data }) => {
      if (data.session) fetchProfile();
      else setLoading(false);
    });
    const { data: listener } = supabase.auth.onAuthStateChange((event, session) => {
      if (session) {
        fetchProfile().then(async () => {
          if (event === 'SIGNED_IN') {
            // If the user came from Google OAuth on the Worker portal,
            // localStorage will have cf_pending_role=field_worker → upgrade backend profile
            const pendingRole = localStorage.getItem('cf_pending_role');
            if (pendingRole === 'field_worker') {
              try {
                await api.post('/auth/me/request-worker-role', {});
                await fetchProfile(); // refresh with updated role
              } catch {
                // already field_worker or admin — safe to ignore
              } finally {
                localStorage.removeItem('cf_pending_role');
              }
            }
            // Route to the correct dashboard
            const role = useAuthStore.getState().profile?.role;
            const path = window.location.pathname;
            if (path === '/login' || path === '/register' || path === '/') {
              if (role === 'administrator') window.location.replace('/admin');
              else if (role === 'field_worker') window.location.replace('/worker');
              else window.location.replace('/dashboard');
            }
          }
        });
      }
    });
    return () => listener.subscription.unsubscribe();
  }, [fetchProfile, setLoading]);

  return (
    <QueryClientProvider client={queryClient}>
      <Toaster richColors position="top-right" closeButton />
      <BrowserRouter>
        <Routes>
          {/* Public Website Routes */}
          <Route element={<PublicLayout />}>
            <Route path="/" element={<HomePage />} />
            <Route
              path="/explore"
              element={
                <div className="mx-auto max-w-7xl px-4 py-10 sm:px-6 lg:px-8">
                  <PublicExplorePage />
                </div>
              }
            />
            <Route path="/about" element={<AboutPage />} />
            <Route path="/how-it-works" element={<HowItWorksPage />} />
            <Route
              path="/issues"
              element={
                <div className="mx-auto max-w-7xl px-4 py-10 sm:px-6 lg:px-8">
                  <PublicExplorePage />
                </div>
              }
            />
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
            <Route path="/login" element={<LoginPage />} />
            <Route path="/register" element={<LoginPage />} />
          </Route>

          {/* Authenticated Application Routes */}
          <Route element={<AppLayout />}>
            <Route
              path="/citizen/dashboard"
              element={
                <ProtectedRoute>
                  <DashboardPage />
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
              path="/admin/dashboard"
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
              path="/worker/dashboard"
              element={
                <ProtectedRoute allowedRoles={['field_worker', 'administrator']}>
                  <WorkerDashboardPage />
                </ProtectedRoute>
              }
            />
            <Route
              path="/dashboard"
              element={
                <ProtectedRoute>
                  <DashboardPage />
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
              path="/admin"
              element={
                <ProtectedRoute allowedRoles={['administrator']}>
                  <AdminDashboardPage />
                </ProtectedRoute>
              }
            />
            <Route
              path="/worker"
              element={
                <ProtectedRoute allowedRoles={['field_worker', 'administrator']}>
                  <WorkerDashboardPage />
                </ProtectedRoute>
              }
            />
            <Route
              path="/analytics"
              element={
                <ProtectedRoute>
                  <AnalyticsPage />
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
      </BrowserRouter>
    </QueryClientProvider>
  );
}

export default App;
