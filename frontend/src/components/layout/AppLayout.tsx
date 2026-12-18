import { useEffect, useRef, useState } from 'react';
import { Link, NavLink, Outlet, useNavigate } from 'react-router-dom';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import {
  Bell,
  Bot,
  Building2,
  ChevronLeft,
  ChevronRight,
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
  ScrollText,
  SearchCheck,
  Shield,
  User,
  Users,
  Wrench,
  X,
} from 'lucide-react';
import type { LucideIcon } from 'lucide-react';
import { api } from '@/lib/api';
import { getDashboardPath, useAuthStore } from '@/store/authStore';
import { useOnlinePresence } from '@/hooks/useOnlinePresence';

interface NotificationItem {
  id: string;
  issue_id?: string | null;
  title: string;
  message: string;
  is_read: boolean;
  created_at: string;
}

type NavSection =
  | 'Operations'
  | 'Oversight'
  | 'Overview'
  | 'Issue Management'
  | 'People & Resources'
  | 'Governance'
  | 'Configuration'
  | 'Account';

interface NavItem {
  to: string;
  label: string;
  icon: LucideIcon;
  section: NavSection;
  badge?: number;
}

export function AppLayout() {
  useOnlinePresence();
  const [mobileOpen, setMobileOpen] = useState(false);
  const [collapsed, setCollapsed] = useState(false);
  const [notifOpen, setNotifOpen] = useState(false);
  const notifRef = useRef<HTMLDivElement>(null);
  const { profile, signOut } = useAuthStore();
  const navigate = useNavigate();
  const queryClient = useQueryClient();

  const isActive = Boolean(profile?.is_active);

  useEffect(() => {
    const handleOutside = (e: MouseEvent) => {
      if (notifRef.current && !notifRef.current.contains(e.target as Node)) {
        setNotifOpen(false);
      }
    };
    document.addEventListener('mousedown', handleOutside);
    return () => document.removeEventListener('mousedown', handleOutside);
  }, []);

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

  const navItems: NavItem[] = [
    // Citizen
    ...(isActive && profile?.role === 'citizen'
      ? [
          { to: '/dashboard', label: 'Dashboard', icon: LayoutDashboard, section: 'Operations' as const },
          { to: '/report', label: 'Report Issue', icon: FilePlus2, section: 'Operations' as const },
          { to: '/track', label: 'Track Status', icon: SearchCheck, section: 'Operations' as const },
          { to: '/explore', label: 'Public Map', icon: Compass, section: 'Operations' as const },
        ]
      : []),

    // Field Worker
    ...(isActive && profile?.role === 'field_worker'
      ? [
          { to: '/worker', label: 'My Work', icon: Wrench, section: 'Operations' as const },
          { to: '/worker/map', label: 'Route & Site Map', icon: MapPin, section: 'Operations' as const },
          { to: '/worker/history', label: 'Completed History', icon: History, section: 'Operations' as const },
        ]
      : []),

    // Administrator (Consolidated Municipal Administration Portal)
    ...(isActive && profile?.role === 'administrator'
      ? [
          { to: '/admin', label: 'Command Centre', icon: Landmark, section: 'Overview' as const },
          { to: '/admin/triage', label: 'All Reports & Triage', icon: Shield, section: 'Issue Management' as const },
          { to: '/admin/map', label: 'Operations Map', icon: MapIcon, section: 'Issue Management' as const },
          { to: '/admin/coordination', label: 'Dept Coordination', icon: GitMerge, section: 'Issue Management' as const },
          { to: '/admin/workforce', label: 'Workforce Management', icon: HardHat, section: 'People & Resources' as const },
          { to: '/admin/users', label: 'User Management', icon: Users, section: 'People & Resources' as const },
          { to: '/admin/sla', label: 'SLA & Escalations', icon: Scale, section: 'Governance' as const },
          { to: '/admin/ai-governance', label: 'AI Governance', icon: Bot, section: 'Governance' as const },
          { to: '/admin/reports', label: 'Reports & Analytics', icon: FileBarChart, section: 'Governance' as const },
          { to: '/admin/audit-logs', label: 'Audit Logs', icon: ScrollText, section: 'Governance' as const },
          { to: '/admin/departments', label: 'Departments & Categories', icon: Building2, section: 'Configuration' as const },
          { to: '/admin/wards', label: 'Wards & Service Areas', icon: MapPin, section: 'Configuration' as const },
        ]
      : []),

    // Shared Account
    ...(isActive && profile
      ? [
          { to: '/notifications', label: 'Notifications', icon: Bell, section: 'Account' as const, badge: unreadCount },
          { to: '/profile', label: 'Profile', icon: User, section: 'Account' as const },
        ]
      : []),
  ];

  const sectionOrder: NavSection[] = [
    'Overview',
    'Issue Management',
    'People & Resources',
    'Governance',
    'Configuration',
    'Operations',
    'Oversight',
    'Account',
  ];

  const sections = sectionOrder
    .map((sec) => ({
      title: sec,
      items: navItems.filter((item) => item.section === sec),
    }))
    .filter((sec) => sec.items.length > 0);

  const portalLabel =
    profile?.role === 'administrator'
      ? 'Municipal Admin Console'
      : profile?.role === 'field_worker'
        ? 'Field Operations Portal'
        : 'Citizen Reporting Portal';

  const renderNavLinks = (isMobile = false) =>
    sections.map((section) => (
      <div key={section.title} className="space-y-0.5">
        {(!collapsed || isMobile) && (
          <div className="px-2.5 pb-1 pt-2 text-[10px] font-semibold uppercase tracking-wider text-[#68766F]/80">
            {section.title}
          </div>
        )}
        {section.items.map((item) => {
          const Icon = item.icon;
          const badge = item.badge ?? 0;
          return (
            <NavLink
              key={item.to}
              to={item.to}
              end={item.to === '/admin' || item.to === '/worker'}
              onClick={isMobile ? () => setMobileOpen(false) : undefined}
              title={collapsed && !isMobile ? item.label : undefined}
              className={({ isActive: active }) =>
                `flex items-center justify-between rounded-lg px-2.5 py-1.5 text-[13px] font-medium transition-colors ${
                  active
                    ? 'bg-[#E8F1EC] text-[#176B4D]'
                    : 'text-[#68766F] hover:bg-[#F8FAF9] hover:text-[#17231E]'
                } ${collapsed && !isMobile ? 'justify-center px-2' : ''}`
              }
            >
              <span className="flex min-w-0 items-center gap-2.5">
                <Icon className="h-4 w-4 shrink-0" aria-hidden="true" />
                {(!collapsed || isMobile) && <span className="truncate">{item.label}</span>}
              </span>
              {badge > 0 && (!collapsed || isMobile) && (
                <span className="ml-2 shrink-0 rounded-full bg-[#D94B4B] px-1.5 py-0.5 text-[10px] font-semibold leading-none text-white">
                  {badge > 9 ? '9+' : badge}
                </span>
              )}
            </NavLink>
          );
        })}
      </div>
    ));

  return (
    <div className="flex min-h-screen w-full overflow-x-hidden bg-[#F8FAF9] text-[#17231E]">
      {/* Desktop Sidebar */}
      <aside
        className={`sticky top-0 z-30 hidden h-screen shrink-0 flex-col border-r border-[#E5EBE7] bg-white transition-all duration-150 lg:flex ${
          collapsed ? 'w-16' : 'w-56'
        }`}
      >
        <div
          className={`flex h-12 shrink-0 items-center border-b border-[#E5EBE7] ${
            collapsed ? 'justify-center px-2' : 'justify-between px-3.5'
          }`}
        >
          <Link
            to={profile ? getDashboardPath(profile.role) : '/'}
            className="flex items-center gap-2 overflow-hidden"
          >
            <div className="flex h-7 w-7 shrink-0 items-center justify-center rounded-lg bg-[#176B4D] text-xs font-bold text-white">
              C
            </div>
            {!collapsed && (
              <span className="truncate text-sm font-semibold tracking-tight text-[#17231E]">
                CivicFix
              </span>
            )}
          </Link>
          {!collapsed && (
            <button
              type="button"
              onClick={() => setCollapsed(true)}
              aria-label="Collapse sidebar"
              className="rounded-md p-1 text-[#68766F] hover:bg-[#F8FAF9] hover:text-[#17231E]"
            >
              <ChevronLeft className="h-4 w-4" />
            </button>
          )}
        </div>

        <nav className="flex-1 space-y-2 overflow-y-auto px-2.5 py-2" aria-label="Main navigation">
          {renderNavLinks(false)}
        </nav>

        <div className="shrink-0 border-t border-[#E5EBE7] p-2.5">
          {collapsed && (
            <button
              type="button"
              onClick={() => setCollapsed(false)}
              aria-label="Expand sidebar"
              className="mb-2 flex w-full items-center justify-center rounded-lg p-1.5 text-[#68766F] hover:bg-[#F8FAF9] hover:text-[#17231E]"
            >
              <ChevronRight className="h-4 w-4" />
            </button>
          )}
          {profile ? (
            <div
              className={`flex items-center ${
                collapsed ? 'flex-col gap-2' : 'justify-between gap-2 px-1'
              }`}
            >
              <Link
                to="/profile"
                title={profile.full_name}
                className="flex min-w-0 items-center gap-2 hover:opacity-80"
              >
                {profile.avatar_url ? (
                  <img
                    src={profile.avatar_url}
                    alt={profile.full_name}
                    referrerPolicy="no-referrer"
                    className="h-7 w-7 shrink-0 rounded-full object-cover"
                  />
                ) : (
                  <div className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-[#E8F1EC] text-xs font-semibold text-[#176B4D]">
                    {profile.full_name.charAt(0).toUpperCase()}
                  </div>
                )}
                {!collapsed && (
                  <div className="min-w-0">
                    <p className="truncate text-xs font-semibold text-[#17231E]">
                      {profile.full_name}
                    </p>
                    <p className="truncate text-[10px] capitalize text-[#68766F]">
                      {profile.role.replace('_', ' ')}
                    </p>
                  </div>
                )}
              </Link>
              <button
                type="button"
                onClick={handleSignOut}
                title="Sign out"
                aria-label="Sign out"
                className="shrink-0 rounded-lg p-1.5 text-[#68766F] hover:bg-red-50 hover:text-[#D94B4B]"
              >
                <LogOut className="h-3.5 w-3.5" />
              </button>
            </div>
          ) : (
            <Link
              to="/login"
              className="flex w-full items-center justify-center rounded-lg bg-[#176B4D] px-3 py-1.5 text-xs font-medium text-white hover:bg-[#2E8B68]"
            >
              {collapsed ? 'In' : 'Sign In'}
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
          <aside className="relative z-10 flex h-full w-64 flex-col bg-white p-3.5 shadow-xl">
            <div className="flex items-center justify-between border-b border-[#E5EBE7] pb-3">
              <div className="flex items-center gap-2">
                <div className="flex h-7 w-7 items-center justify-center rounded-lg bg-[#176B4D] text-xs font-bold text-white">
                  C
                </div>
                <span className="text-sm font-semibold text-[#17231E]">CivicFix</span>
              </div>
              <button
                type="button"
                onClick={() => setMobileOpen(false)}
                aria-label="Close navigation"
                className="rounded-lg p-1 text-[#68766F] hover:bg-[#F8FAF9]"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
            <nav className="mt-2 flex-1 space-y-2 overflow-y-auto">{renderNavLinks(true)}</nav>
            {profile && (
              <div className="border-t border-[#E5EBE7] pt-3">
                <button
                  type="button"
                  onClick={() => {
                    setMobileOpen(false);
                    void handleSignOut();
                  }}
                  className="flex w-full items-center gap-2 rounded-lg px-2.5 py-2 text-xs font-medium text-[#D94B4B] hover:bg-red-50"
                >
                  <LogOut className="h-3.5 w-3.5" />
                  Sign Out
                </button>
              </div>
            )}
          </aside>
        </div>
      )}

      {/* Main Content */}
      <div className="flex min-w-0 flex-1 flex-col">
        <header className="sticky top-0 z-20 flex h-12 shrink-0 items-center justify-between border-b border-[#E5EBE7] bg-white/95 px-4 backdrop-blur-xs lg:px-6">
          <div className="flex min-w-0 items-center gap-2.5">
            <button
              type="button"
              onClick={() => setMobileOpen(true)}
              aria-label="Open navigation"
              className="rounded-lg p-1.5 text-[#68766F] hover:bg-[#F8FAF9] lg:hidden"
            >
              <Menu className="h-4 w-4" />
            </button>
            <span className="truncate text-xs font-semibold text-[#17231E]">{portalLabel}</span>
          </div>

          <div className="flex items-center gap-2">
            {profile && isActive && (
              <div className="relative" ref={notifRef}>
                <button
                  type="button"
                  onClick={() => setNotifOpen((prev) => !prev)}
                  className="relative rounded-lg p-1.5 text-[#68766F] hover:bg-[#F8FAF9] hover:text-[#17231E]"
                  aria-label="Notifications"
                  aria-expanded={notifOpen}
                >
                  <Bell className="h-4 w-4" />
                  {unreadCount > 0 && (
                    <span className="absolute right-0.5 top-0.5 flex h-3.5 min-w-3.5 items-center justify-center rounded-full bg-[#D94B4B] px-1 text-[9px] font-bold text-white">
                      {unreadCount > 9 ? '9+' : unreadCount}
                    </span>
                  )}
                </button>

                {notifOpen && (
                  <div className="absolute right-0 z-40 mt-2 w-[min(20rem,calc(100vw-2rem))] overflow-hidden rounded-xl border border-[#E5EBE7] bg-white shadow-lg">
                    <div className="flex items-center justify-between border-b border-[#E5EBE7] px-3.5 py-2">
                      <span className="text-xs font-semibold text-[#17231E]">
                        Notifications ({unreadCount} unread)
                      </span>
                      <Link
                        to="/notifications"
                        onClick={() => setNotifOpen(false)}
                        className="text-[11px] font-medium text-[#176B4D] hover:underline"
                      >
                        View all
                      </Link>
                    </div>
                    <div className="max-h-72 divide-y divide-[#E5EBE7] overflow-y-auto">
                      {notifications.length === 0 ? (
                        <p className="px-4 py-5 text-center text-xs text-[#68766F]">
                          No notifications yet.
                        </p>
                      ) : (
                        notifications.slice(0, 12).map((n) => (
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
                            className={`block w-full px-3.5 py-2.5 text-left hover:bg-[#F8FAF9] ${
                              n.is_read ? 'opacity-70' : 'bg-[#E8F1EC]/35'
                            }`}
                          >
                            <div className="flex items-center justify-between gap-2">
                              <span className="text-xs font-semibold text-[#17231E]">{n.title}</span>
                              {!n.is_read && (
                                <span className="h-1.5 w-1.5 shrink-0 rounded-full bg-[#176B4D]" />
                              )}
                            </div>
                            <p className="mt-0.5 line-clamp-2 text-[11px] text-[#68766F]">{n.message}</p>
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
                className="inline-flex items-center gap-1.5 rounded-lg bg-[#176B4D] px-3 py-1.5 text-xs font-medium text-white hover:bg-[#2E8B68]"
              >
                <ClipboardList className="h-3.5 w-3.5" />
                <span className="hidden sm:inline">Report Issue</span>
              </Link>
            )}
            {profile?.is_active && profile.role === 'administrator' && (
              <Link
                to="/admin/triage"
                className="inline-flex items-center gap-1.5 rounded-lg border border-[#E5EBE7] bg-white px-2.5 py-1 text-xs font-medium text-[#17231E] hover:bg-[#F8FAF9]"
              >
                <Shield className="h-3.5 w-3.5 text-[#176B4D]" />
                <span className="hidden sm:inline">Triage</span>
              </Link>
            )}
          </div>
        </header>

        <main className="min-w-0 flex-1 p-4 lg:p-5">
          <Outlet />
        </main>
      </div>
    </div>
  );
}
