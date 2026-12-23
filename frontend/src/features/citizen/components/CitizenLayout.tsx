import { useState } from 'react';
import { Outlet, useNavigate } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import {
  Bell,
  Compass,
  FilePlus2,
  FileText,
  Home,
  Menu,
  SearchCheck,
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
 * Clean website-style layout with a persistent left sidebar for citizens.
 * Renders the selected page directly without dashboard topbars or KPI clutter.
 */
export function CitizenLayout() {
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
      items: [
        { to: '/', label: 'Home', icon: Home, end: true },
        { to: '/my-reports', label: 'My Reports', icon: FileText, end: true },
        { to: '/report', label: 'Report an Issue', icon: FilePlus2 },
        { to: '/track', label: 'Track Issues', icon: SearchCheck },
        { to: '/explore', label: 'Explore Issues', icon: Compass },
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
        brandTo="/"
        brandSubtitle="Citizen Services"
        sections={sections}
        collapsed={collapsed}
        onToggleCollapse={() => setCollapsed((prev) => !prev)}
        profile={profile}
        onSignOut={() => void handleSignOut()}
      />

      <MobileNavigationDrawer
        open={mobileOpen}
        onClose={() => setMobileOpen(false)}
        brandTo="/"
        brandSubtitle="Citizen Services"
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
              aria-label="Open navigation"
              aria-expanded={mobileOpen}
              className="rounded-lg p-1.5 text-[#68766F] hover:bg-[#F4F7F5] hover:text-[#17231E]"
            >
              <Menu className="h-5 w-5" />
            </button>
            <span className="text-sm font-semibold text-[#17231E]">CivicFix</span>
          </div>
        </header>

        <main className="min-w-0 flex-1 bg-white px-5 py-6 sm:px-8 lg:px-10">
          <Outlet />
        </main>
      </div>
    </div>
  );
}

