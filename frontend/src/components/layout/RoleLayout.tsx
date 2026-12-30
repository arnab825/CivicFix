import { Outlet } from 'react-router-dom';
import { useAuthStore } from '@/store/authStore';
import { AppLayout } from './AppLayout';
import { WorkerLayout } from '@/features/worker/components/WorkerLayout';
import { AnnouncementBar } from '@/features/public/components/AnnouncementBar';
import { PublicNavbar } from '@/features/public/components/PublicNavbar';
import { PublicFooter } from '@/features/public/components/PublicFooter';
import { CIVIC_IMAGES } from '@/features/public/assets/images';

/**
 * Selects the appropriate shell for shared authenticated routes
 * (/notifications, /profile) based on the signed-in user's role.
 * Citizens use the normal public website navbar + dropdown (no sidebar).
 */
export function RoleLayout() {
  const role = useAuthStore((s) => s.profile?.role);

  if (role === 'administrator') {
    return <AppLayout />;
  }

  if (role === 'field_worker') {
    return <WorkerLayout />;
  }

  return (
    <div className="relative flex min-h-screen flex-col bg-[#F8FAF9] text-[#17231E]">
      <div
        aria-hidden="true"
        className="pointer-events-none fixed inset-0 z-0 bg-cover bg-center opacity-[0.04]"
        style={{ backgroundImage: `url(${CIVIC_IMAGES.ctaNeighborhood.url})` }}
      />
      <div className="relative z-10 flex min-h-screen flex-col">
        <AnnouncementBar />
        <PublicNavbar />
        <main className="flex-1">
          <div className="mx-auto w-full max-w-6xl px-4 py-8 sm:px-6 lg:px-8">
            <Outlet />
          </div>
        </main>
        <PublicFooter />
      </div>
    </div>
  );
}
