import { useState } from 'react';
import { Outlet, useNavigate } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import {
  Bell,
  ClipboardList,
  GitMerge,
  History,
  MapPin,
  Menu,
  User,
} from 'lucide-react';
import { api } from '@/lib/api';
import { useAuthStore } from '@/store/authStore';
import { useOnlinePresence } from '@/hooks/useOnlinePresence';
import { Sidebar } from '@/components/layout/sidebar/Sidebar';
import { MobileNavigationDrawer } from '@/components/layout/sidebar/MobileNavigationDrawer';
import type { SidebarSectionConfig } from '@/components/layout/sidebar/types';

interface NotificationItem {
  id: string;
  is_read: boolean;
}

/**
 * Task-focused website layout with persistent left navigation for field workers.
 * Avoids admin dashboard topbars and monitoring chrome.
 */
export function WorkerLayout() {
  useOnlinePresence();
  const [mobileOpen, setMobileOpen] = useState(false);
  const [collapsed, setCollapsed] = useState(
    () => typeof window !== 'undefined' && window.innerWidth >= 768 && window.innerWidth < 1024,
  );
  const { profile, signOut } = useAuthStore();
  const navigate = useNavigate();

  const isActive = Boolean(profile?.is_active);

  const { data: notifications = [] } = useQuery({
    queryKey: ['notifications', profile?.id],
    queryFn: async () => (await api.get<NotificationItem[]>('/notifications')).data,
    enabled: Boolean(profile && isActive),
    refetchInterval: 30_000,
  });

  const unreadCount = notifications.filter((n) => !n.is_read).length;

  const sections: SidebarSectionConfig[] = [
    {
      title: 'Work',
      items: [
        { to: '/worker', label: 'My Assignments', icon: ClipboardList, end: true },
        { to: '/worker/history', label: 'Assignment History', icon: History },
        { to: '/worker/map', label: 'Site Map', icon: MapPin },
        {
          to: '/worker/coordination',
          label: 'Department Coordination',
          icon: GitMerge,
          end: true,
        },
      ],
    },
    {
      title: 'Account',
      items: [
        { to: '/notifications', label: 'Notifications', icon: Bell, badge: unreadCount },
        { to: '/profile', label: 'My Profile', icon: User },
      ],
    },
  ];

  const handleSignOut = async () => {
    await signOut();
    navigate('/');
  };

  return (
    <div className="flex min-h-screen w-full overflow-x-hidden bg-white text-[#17231E]">
      <Sidebar
        brandTo="/worker"
        brandSubtitle="CivicFix Worker"
        sections={sections}
        collapsed={collapsed}
        onToggleCollapse={() => setCollapsed((prev) => !prev)}
        profile={profile}
        onSignOut={() => void handleSignOut()}
      />

      <MobileNavigationDrawer
        open={mobileOpen}
        onClose={() => setMobileOpen(false)}
        brandTo="/worker"
        brandSubtitle="CivicFix Worker"
        sections={sections}
        profile={profile}
        onSignOut={() => void handleSignOut()}
      />

      <div className="flex min-w-0 flex-1 flex-col">
        <header className="sticky top-0 z-20 flex h-14 items-center justify-between border-b border-[#E5EBE7] bg-white px-4 md:hidden">
          <div className="flex items-center gap-2.5">
            <button
              type="button"
              onClick={() => setMobileOpen(true)}
              aria-label="Open worker navigation"
              aria-expanded={mobileOpen}
              className="rounded-lg p-1.5 text-[#68766F] hover:bg-[#F4F7F5] hover:text-[#17231E]"
            >
              <Menu className="h-5 w-5" />
            </button>
            <span className="text-sm font-semibold text-[#17231E]">CivicFix Worker</span>
          </div>
        </header>

        <main className="min-w-0 flex-1 bg-white px-5 py-6 sm:px-8 lg:px-10">
          <Outlet />
        </main>
      </div>
    </div>
  );
}

