import { useState } from 'react';
import { Link, Outlet, useNavigate } from 'react-router-dom';
import {
  Bell,
  Bot,
  Building2,
  FileBarChart,
  GitBranch,
  GitMerge,
  HardHat,
  Landmark,
  Map as MapIcon,
  MapPin,
  Menu,
  Scale,
  ScrollText,
  Shield,
  User,
  Users,
} from 'lucide-react';
import { useAuthStore } from '@/store/authStore';
import { useOnlinePresence } from '@/hooks/useOnlinePresence';
import { useNotifications } from '@/hooks/useNotifications';
import { Sidebar } from './sidebar/Sidebar';
import { MobileNavigationDrawer } from './sidebar/MobileNavigationDrawer';
import type { SidebarSectionConfig } from './sidebar/types';
import { NotificationBell } from '@/components/ui/NotificationBell';
import { ProfileMenu } from '@/components/ui/ProfileMenu';

export function AppLayout() {
  useOnlinePresence();
  const [mobileOpen, setMobileOpen] = useState(false);
  const [collapsed, setCollapsed] = useState(
    () => typeof window !== 'undefined' && window.innerWidth >= 768 && window.innerWidth < 1024,
  );
  const { profile, signOut } = useAuthStore();
  const navigate = useNavigate();
  const { unreadCount } = useNotifications();

  const isAdmin = Boolean(profile?.is_active && profile?.role === 'administrator');

  const sections: SidebarSectionConfig[] = isAdmin
    ? [
        {
          title: 'Overview',
          items: [{ to: '/admin', label: 'Command Centre', icon: Landmark, end: true }],
        },
        {
          title: 'Issue Management',
          items: [
            { to: '/admin/triage', label: 'All Reports & Triage', icon: Shield },
            { to: '/admin/map', label: 'Operations Map', icon: MapIcon },
            { to: '/admin/routing', label: 'Department Routing', icon: GitBranch },
            { to: '/admin/coordination', label: 'Dept Coordination', icon: GitMerge },
          ],
        },
        {
          title: 'People & Resources',
          items: [
            { to: '/admin/workforce', label: 'Workforce Management', icon: HardHat },
            { to: '/admin/users', label: 'User Management', icon: Users },
          ],
        },
        {
          title: 'Governance',
          items: [
            { to: '/admin/sla', label: 'SLA & Escalations', icon: Scale },
            { to: '/admin/ai-governance', label: 'AI Governance', icon: Bot },
            { to: '/admin/reports', label: 'Reports & Analytics', icon: FileBarChart },
            { to: '/admin/audit-logs', label: 'Audit Logs', icon: ScrollText },
          ],
        },
        {
          title: 'Configuration',
          items: [
            { to: '/admin/departments', label: 'Departments & Categories', icon: Building2 },
            { to: '/admin/wards', label: 'Wards & Service Areas', icon: MapPin },
          ],
        },
        {
          title: 'Account',
          items: [
            { to: '/notifications', label: 'Notifications', icon: Bell, badge: unreadCount },
            { to: '/profile', label: 'Profile', icon: User },
          ],
        },
      ]
    : [];

  const handleSignOut = async () => {
    await signOut();
    navigate('/');
  };

  return (
    <div className="flex min-h-screen w-full overflow-x-clip bg-[#F6F8F7] text-[#17231E]">
      <Sidebar
        brandTo="/admin"
        brandSubtitle="Admin Console"
        sections={sections}
        collapsed={collapsed}
        onToggleCollapse={() => setCollapsed((prev) => !prev)}
        profile={profile}
        onSignOut={() => void handleSignOut()}
      />

      <MobileNavigationDrawer
        open={mobileOpen}
        onClose={() => setMobileOpen(false)}
        brandTo="/admin"
        brandSubtitle="Admin Console"
        sections={sections}
        profile={profile}
        onSignOut={() => void handleSignOut()}
      />

      <div className="flex min-w-0 flex-1 flex-col">
        <header className="sticky top-0 z-20 flex h-14 shrink-0 items-center justify-between gap-2 border-b border-[#E5EBE7] bg-white px-3 sm:px-4 lg:px-7">
          <div className="flex min-w-0 flex-1 items-center gap-2.5">
            <button
              type="button"
              onClick={() => setMobileOpen(true)}
              aria-label="Open navigation"
              className="shrink-0 rounded-lg p-1.5 text-[#68766F] hover:bg-[#F4F7F5] md:hidden"
            >
              <Menu className="h-5 w-5" />
            </button>
            <div className="flex min-w-0 items-center gap-2.5">
              <span className="truncate text-sm font-semibold text-[#17231E]">
                <span className="sm:hidden">Admin Console</span>
                <span className="hidden sm:inline">Municipal Admin Console</span>
              </span>
              <span className="hidden shrink-0 items-center gap-1 rounded-full bg-[#E8F1EC] px-2 py-0.5 text-[11px] font-medium text-[#176B4D] sm:inline-flex">
                <span className="h-1.5 w-1.5 rounded-full bg-[#176B4D]" />
                Operations
              </span>
            </div>
          </div>

          <div className="flex shrink-0 items-center gap-2">
            <NotificationBell />
            {isAdmin && (
              <Link
                to="/admin/triage"
                className="inline-flex items-center gap-1.5 rounded-lg border border-[#E5EBE7] bg-white px-2.5 py-1.5 text-xs font-medium text-[#17231E] hover:bg-[#F8FAF9]"
              >
                <Shield className="h-3.5 w-3.5 text-[#176B4D]" />
                <span className="hidden sm:inline">Triage</span>
              </Link>
            )}
            {profile && (
              <ProfileMenu
                profile={profile}
                roleLabel="Administrator"
                items={[
                  { to: '/admin', label: 'Command Centre', icon: Landmark, end: true },
                  { to: '/admin/triage', label: 'All Reports & Triage', icon: Shield },
                  { to: '/notifications', label: 'Notifications', icon: Bell },
                ]}
                onSignOut={() => void handleSignOut()}
              />
            )}
          </div>
        </header>

        <main className="min-w-0 flex-1 bg-[#F6F8F7] p-4 sm:p-6 lg:p-7">
          <div className="mx-auto w-full max-w-[1440px]">
            <Outlet />
          </div>
        </main>
      </div>
    </div>
  );
}

export const AdminLayout = AppLayout;
