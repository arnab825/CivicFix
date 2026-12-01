import { useState } from 'react';
import { Link, NavLink, Outlet, useNavigate } from 'react-router-dom';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import {
  BarChart3,
  Bell,
  Bot,
  ClipboardList,
  Compass,
  FileBarChart,
  FilePlus2,
  GitMerge,
  HardHat,
  History,
  Landmark,
  LayoutDashboard,
  LogOut,
  Map as MapIcon,
  MapPin,
  Menu,
  Scale,
  SearchCheck,
  Shield,
  User,
  Wrench,
  X,
} from 'lucide-react';
import { api } from '@/lib/api';
import { useAuthStore } from '@/store/authStore';
import { useOnlinePresence } from '@/hooks/useOnlinePresence';

interface NotificationItem {
  id: string;
  issue_id?: string | null;
  title: string;
  message: string;
  is_read: boolean;
  created_at: string;
}

export function AppLayout() {
  useOnlinePresence();
  const [mobileOpen, setMobileOpen] = useState(false);
  const [notifOpen, setNotifOpen] = useState(false);
  const { profile, signOut } = useAuthStore();
  const navigate = useNavigate();
  const queryClient = useQueryClient();

  const isActive = Boolean(profile?.is_active);

  const { data: notifications = [] } = useQuery({
    queryKey: ['notifications', profile?.id],
    queryFn: async () => (await api.get<NotificationItem[]>('/notifications')).data,
    enabled: Boolean(profile && isActive),
    refetchInterval: 30_000,
  });

  const markReadMutation = useMutation({
    mutationFn: async (id: string) => api.patch(`/notifications/${id}/read`),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['notifications', profile?.id] });
    },
  });

  const unreadCount = notifications.filter((n) => !n.is_read).length;

  const handleSignOut = async () => {
    await signOut();
    navigate('/');
  };

  const navItems = [
    // Citizen
    { to: '/dashboard', label: 'Dashboard', icon: LayoutDashboard, show: isActive && profile?.role === 'citizen', badge: 0 },
    { to: '/report', label: 'Report Issue', icon: FilePlus2, show: isActive && profile?.role === 'citizen', badge: 0 },
    { to: '/track', label: 'Track Status', icon: SearchCheck, show: isActive && profile?.role === 'citizen', badge: 0 },
    { to: '/explore', label: 'Public Map', icon: Compass, show: isActive && profile?.role === 'citizen', badge: 0 },

    // Field Worker
    { to: '/worker', label: 'My Assignments', icon: Wrench, show: isActive && profile?.role === 'field_worker', badge: 0 },
    { to: '/worker/map', label: 'Route & Site Map', icon: MapPin, show: isActive && profile?.role === 'field_worker', badge: 0 },
    { to: '/worker/history', label: 'Completed History', icon: History, show: isActive && profile?.role === 'field_worker', badge: 0 },

    // Government Command Centre & Admin Operations (Compact)
    { to: '/government/dashboard', label: 'Command Centre', icon: Landmark, show: isActive && profile?.role === 'administrator', badge: 0 },
    { to: '/admin', label: 'Admin Triage', icon: Shield, show: isActive && profile?.role === 'administrator', badge: 0 },
    { to: '/government/wards', label: 'Wards & Ops Map', icon: MapIcon, show: isActive && profile?.role === 'administrator', badge: 0 },
    { to: '/government/coordination', label: 'Dept Coordination', icon: GitMerge, show: isActive && profile?.role === 'administrator', badge: 0 },
    { to: '/government/workforce', label: 'Workforce & Users', icon: HardHat, show: isActive && profile?.role === 'administrator', badge: 0 },
    { to: '/government/accountability', label: 'Accountability & SLA', icon: Scale, show: isActive && profile?.role === 'administrator', badge: 0 },
    { to: '/government/ai-governance', label: 'AI Governance', icon: Bot, show: isActive && profile?.role === 'administrator', badge: 0 },
    { to: '/government/reports', label: 'Reports & Analytics', icon: FileBarChart, show: isActive && profile?.role === 'administrator', badge: 0 },

    // Shared Authenticated
    { to: '/notifications', label: 'Notifications', icon: Bell, show: isActive && Boolean(profile), badge: unreadCount },
    { to: '/analytics', label: 'Analytics', icon: BarChart3, show: isActive && profile?.role === 'field_worker', badge: 0 },
    { to: '/profile', label: 'Profile', icon: User, show: isActive && Boolean(profile), badge: 0 },
  ].filter((item) => item.show);

  return (
    <div className="flex min-h-screen bg-[#F8FAF9] text-[#17231E]">
      {/* Desktop Sidebar */}
      <aside className="sticky top-0 hidden h-screen w-64 shrink-0 flex-col border-r border-[#E5EBE7] bg-white lg:flex">
        <div className="flex h-16 items-center gap-2.5 border-b border-[#E5EBE7] px-6">
          <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-[#176B4D] text-white font-bold">
            C
          </div>
          <Link to="/" className="text-lg font-semibold tracking-tight text-[#17231E]">
            CivicFix
          </Link>
        </div>

        <nav className="flex-1 space-y-1 overflow-y-auto p-4" aria-label="Main navigation">
          {navItems.map((item) => {
            const Icon = item.icon;
            return (
              <NavLink
                key={item.to}
                to={item.to}
                end={item.to === '/admin' || item.to === '/worker'}
                className={({ isActive }) =>
                  `flex items-center justify-between rounded-lg px-3 py-2 text-sm font-medium transition-colors ${
                    isActive
                      ? 'bg-[#E8F1EC] text-[#176B4D]'
                      : 'text-[#68766F] hover:bg-[#F8FAF9] hover:text-[#17231E]'
                  }`
                }
              >
                <span className="flex items-center gap-3">
                  <Icon className="h-4 w-4" aria-hidden="true" />
                  <span>{item.label}</span>
                </span>
                {item.badge > 0 && (
                  <span className="rounded-full bg-[#D94B4B] px-1.5 py-0.5 text-[10px] font-semibold text-white">
                    {item.badge > 9 ? '9+' : item.badge}
                  </span>
                )}
              </NavLink>
            );
          })}
        </nav>

        <div className="border-t border-[#E5EBE7] p-4">
          {profile ? (
            <div className="flex items-center justify-between gap-2 px-1">
              <Link to="/profile" className="flex min-w-0 items-center gap-2.5 hover:opacity-80">
                {profile.avatar_url ? (
                  <img
                    src={profile.avatar_url}
                    alt={profile.full_name}
                    referrerPolicy="no-referrer"
                    className="h-8 w-8 shrink-0 rounded-full object-cover"
                  />
                ) : (
                  <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-[#E8F1EC] text-xs font-semibold text-[#176B4D]">
                    {profile.full_name.charAt(0).toUpperCase()}
                  </div>
                )}
                <div className="min-w-0">
                  <p className="truncate text-sm font-medium text-[#17231E]">{profile.full_name}</p>
                  <p className="truncate text-xs capitalize text-[#68766F]">
                    {profile.role.replace('_', ' ')}
                  </p>
                </div>
              </Link>
              <button
                type="button"
                onClick={handleSignOut}
                title="Sign out"
                aria-label="Sign out"
                className="shrink-0 rounded-lg p-2 text-[#68766F] hover:bg-red-50 hover:text-[#D94B4B]"
              >
                <LogOut className="h-4 w-4" />
              </button>
            </div>
          ) : (
            <Link
              to="/login"
              className="flex w-full items-center justify-center rounded-lg bg-[#176B4D] px-4 py-2 text-sm font-medium text-white hover:bg-[#2E8B68]"
            >
              Sign in / Demo
            </Link>
          )}
        </div>
      </aside>

      {/* Mobile Drawer */}
      {mobileOpen && (
        <div className="fixed inset-0 z-50 flex lg:hidden">
          <div
            className="fixed inset-0 bg-black/30"
            onClick={() => setMobileOpen(false)}
            aria-hidden="true"
          />
          <aside className="relative z-10 flex w-64 flex-col bg-white p-4 shadow-xl">
            <div className="flex items-center justify-between border-b border-[#E5EBE7] pb-4">
              <span className="text-lg font-semibold text-[#17231E]">CivicFix</span>
              <button
                onClick={() => setMobileOpen(false)}
                aria-label="Close navigation"
                className="rounded-lg p-1 text-[#68766F] hover:bg-[#F8FAF9]"
              >
                <X className="h-5 w-5" />
              </button>
            </div>
            <nav className="mt-4 flex-1 space-y-1">
              {navItems.map((item) => {
                const Icon = item.icon;
                return (
                  <NavLink
                    key={item.to}
                    to={item.to}
                    onClick={() => setMobileOpen(false)}
                    className={({ isActive }) =>
                      `flex items-center gap-3 rounded-lg px-3 py-2 text-sm font-medium ${
                        isActive ? 'bg-[#E8F1EC] text-[#176B4D]' : 'text-[#68766F]'
                      }`
                    }
                  >
                    <Icon className="h-4 w-4" />
                    <span>{item.label}</span>
                  </NavLink>
                );
              })}
            </nav>
          </aside>
        </div>
      )}

      {/* Main Content */}
      <div className="flex min-w-0 flex-1 flex-col">
        <header className="flex h-16 items-center justify-between border-b border-[#E5EBE7] bg-white px-4 lg:px-8">
          <div className="flex items-center gap-3">
            <button
              onClick={() => setMobileOpen(true)}
              aria-label="Open navigation"
              className="rounded-lg p-2 text-[#68766F] hover:bg-[#F8FAF9] lg:hidden"
            >
              <Menu className="h-5 w-5" />
            </button>
            <span className="text-sm font-medium text-[#68766F]">
              {profile?.role === 'administrator'
                ? 'Municipal Admin Console'
                : profile?.role === 'field_worker'
                  ? 'Field Operations Portal'
                  : 'Citizen Reporting Portal'}
            </span>
          </div>

          <div className="flex items-center gap-3">
            {profile && isActive && (
              <div className="relative">
                <button
                  type="button"
                  onClick={() => setNotifOpen((prev) => !prev)}
                  className="relative rounded-lg p-2 text-[#68766F] hover:bg-[#F8FAF9] hover:text-[#17231E]"
                  aria-label="Notifications"
                >
                  <Bell className="h-5 w-5" />
                  {unreadCount > 0 && (
                    <span className="absolute right-1 top-1 flex h-4 min-w-4 items-center justify-center rounded-full bg-[#D94B4B] px-1 text-[10px] font-bold text-white">
                      {unreadCount > 9 ? '9+' : unreadCount}
                    </span>
                  )}
                </button>

                {notifOpen && (
                  <div className="absolute right-0 z-40 mt-2 w-80 overflow-hidden rounded-xl border border-[#E5EBE7] bg-white shadow-lg">
                    <div className="flex items-center justify-between border-b border-[#E5EBE7] px-4 py-2.5">
                      <span className="text-xs font-semibold text-[#17231E]">
                        Notifications ({unreadCount} unread)
                      </span>
                      <button
                        type="button"
                        onClick={() => setNotifOpen(false)}
                        className="text-xs text-[#68766F] hover:text-[#17231E]"
                      >
                        Close
                      </button>
                    </div>
                    <div className="max-h-80 divide-y divide-[#E5EBE7] overflow-y-auto">
                      {notifications.length === 0 ? (
                        <p className="px-4 py-6 text-center text-xs text-[#68766F]">
                          No notifications yet.
                        </p>
                      ) : (
                        notifications.slice(0, 15).map((n) => (
                          <button
                            key={n.id}
                            type="button"
                            onClick={() => {
                              if (!n.is_read) markReadMutation.mutate(n.id);
                              setNotifOpen(false);
                              if (n.issue_id) {
                                navigate(
                                  profile.role === 'field_worker'
                                    ? `/worker/tasks/${n.issue_id}`
                                    : profile.role === 'administrator'
                                      ? `/admin/issues/${n.issue_id}`
                                      : `/issues/${n.issue_id}`,
                                );
                              }
                            }}
                            className={`block w-full px-4 py-3 text-left hover:bg-[#F8FAF9] ${
                              n.is_read ? 'opacity-70' : 'bg-[#E8F1EC]/35'
                            }`}
                          >
                            <div className="flex items-center justify-between gap-2">
                              <span className="text-xs font-semibold text-[#17231E]">{n.title}</span>
                              {!n.is_read && (
                                <span className="h-2 w-2 shrink-0 rounded-full bg-[#176B4D]" />
                              )}
                            </div>
                            <p className="mt-0.5 text-xs text-[#68766F]">{n.message}</p>
                            <p className="mt-1 text-[10px] text-[#68766F]">
                              {new Date(n.created_at).toLocaleString()}
                            </p>
                          </button>
                        ))
                      )}
                    </div>
                  </div>
                )}
              </div>
            )}
            {profile?.is_active && profile.role === 'citizen' && (
              <Link
                to="/report"
                className="inline-flex items-center gap-2 rounded-lg bg-[#176B4D] px-3.5 py-2 text-sm font-medium text-white hover:bg-[#2E8B68]"
              >
                <ClipboardList className="h-4 w-4" />
                <span className="hidden sm:inline">Report Issue</span>
              </Link>
            )}
          </div>
        </header>

        <main className="min-w-0 flex-1 p-4 lg:p-8">
          <Outlet />
        </main>
      </div>
    </div>
  );
}
