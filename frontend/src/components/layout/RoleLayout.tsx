import { useAuthStore } from '@/store/authStore';
import { AppLayout } from './AppLayout';
import { CitizenLayout } from '@/features/citizen/components/CitizenLayout';
import { WorkerLayout } from '@/features/worker/components/WorkerLayout';
import { PublicLayout } from '@/features/public/components/PublicLayout';

/**
 * Selects the appropriate sidebar layout for shared authenticated routes
 * (/notifications, /profile) based on the signed-in user's role.
 */
export function RoleLayout() {
  const role = useAuthStore((s) => s.profile?.role);

  if (role === 'administrator') {
    return <AppLayout />;
  }

  if (role === 'field_worker') {
    return <WorkerLayout />;
  }

  return <CitizenLayout />;
}

/**
 * Renders CitizenLayout when an active citizen visits shared exploration routes
 * (/explore, /issues), and PublicLayout for anonymous or staff visitors.
 */
export function CitizenOrPublicLayout() {
  const profile = useAuthStore((s) => s.profile);

  if (profile?.is_active && profile.role === 'citizen') {
    return <CitizenLayout />;
  }

  return <PublicLayout />;
}
