import { useEffect, useRef, useState } from 'react';
import { Link, NavLink, Outlet, useNavigate } from 'react-router-dom';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import {
  Bell,
  ChevronDown,
  ClipboardList,
  History,
  LogOut,
  MapPin,
  Menu,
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

export function WorkerWorkspaceLayout() {
  useOnlinePresence();
  const [mobileOpen, setMobileOpen] = useState(false);
  const [notifOpen, setNotifOpen] = useState(false);
  const [profileMenuOpen, setProfileMenuOpen] = useState(false);
  const notifRef = useRef<HTMLDivElement>(null);
  const profileRef = useRef<HTMLDivElement>(null);
  const { profile, signOut } = useAuthStore();
  const navigate = useNavigate();
  const queryClient = useQueryClient();

  const isActive = Boolean(profile?.is_active);

  useEffect(() => {
    const handleOutside = (e: MouseEvent) => {
      if (notifRef.current && !notifRef.current.contains(e.target as Node)) {
        setNotifOpen(false);
      }
      if (profileRef.current && !profileRef.current.contains(e.target as Node)) {
        setProfileMenuOpen(false);
      }
    };
    const handleKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setNotifOpen(false);
        setProfileMenuOpen(false);
        setMobileOpen(false);
      }
    };
    document.addEventListener('mousedown', handleOutside);
    document.addEventListener('keydown', handleKey);
    return () => {
      document.removeEventListener('mousedown', handleOutside);
      document.removeEventListener('keydown', handleKey);
    };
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
    setProfileMenuOpen(false);
    setMobileOpen(false);
    await signOut();
    navigate('/');
  };

  const navItems = [
    { to: '/worker', label: 'My Work', icon: Wrench, end: true },
    { to: '/worker/dashboard', label: 'Assignments', icon: ClipboardList, end: true },
    { to: '/worker/map', label: 'Route & Site Map', icon: MapPin, end: false },
    { to: '/worker/history', label: 'Work History', icon: History, end: false },
    { to: '/notifications', label: 'Notifications', icon: Bell, end: false, badge: unreadCount },
  ];

  return (
    <div className="flex min-h-screen w-full flex-col bg-[#F8FAF9] text-[#17231E]">
      {/* Worker Top Navbar */}
      <header className="sticky top-0 z-30 border-b border-[#E5EBE7] bg-white">
        <div className="mx-auto flex h-14 max-w-[1440px] items-center justify-between gap-4 px-4 lg:px-6">
          <div className="flex items-center gap-3">
            <button
              type="button"
              onClick={() => setMobileOpen((prev) => !prev)}
              aria-label={mobileOpen ? 'Close workspace menu' : 'Open workspace menu'}
              aria-expanded={mobileOpen}
              className="rounded-lg p-1.5 text-[#68766F] hover:bg-[#F8FAF9] hover:text-[#17231E] lg:hidden"
            >
              {mobileOpen ? <X className="h-5 w-5" /> : <Menu className="h-5 w-5" />}
            </button>

            <Link to="/worker" className="flex items-center gap-2.5">
              <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-[#176B4D] text-sm font-bold text-white">
                C
              </div>
              <div className="leading-tight">
                <span className="block text-sm font-semibold tracking-tight text-[#17231E]">
                  CivicFix
                </span>
                <span className="block text-[11px] font-medium text-[#68766F]">
                  Field Worker Workspace
                </span>
              </div>
            </Link>
          </div>

          {/* Desktop Top Navigation */}
          <nav className="hidden items-center gap-1 lg:flex" aria-label="Worker primary navigation">
            {navItems.map((item) => {
              const Icon = item.icon;
              return (
                <NavLink
                  key={item.to}
                  to={item.to}
                  end={item.end}
                  className={({ isActive: active }) =>
                    `inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-[13px] font-medium transition-colors ${
                      active
                        ? 'bg-[#E8F1EC] text-[#176B4D]'
                        : 'text-[#68766F] hover:bg-[#F8FAF9] hover:text-[#17231E]'
                    }`
                  }
                >
                  <Icon className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                  <span>{item.label}</span>
                  {item.badge !== undefined && item.badge > 0 && (
                    <span className="rounded-full bg-[#D94B4B] px-1.5 py-0.5 text-[10px] font-semibold leading-none text-white">
                      {item.badge > 9 ? '9+' : item.badge}
                    </span>
                  )}
                </NavLink>
              );
            })}
          </nav>

          {/* Right Controls: Notifications & Profile */}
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
                                navigate(`/worker/tasks/${n.issue_id}`);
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

            {profile && (
              <div className="relative" ref={profileRef}>
                <button
                  type="button"
                  onClick={() => setProfileMenuOpen((prev) => !prev)}
                  aria-expanded={profileMenuOpen}
                  aria-haspopup="menu"
                  className="inline-flex items-center gap-2 rounded-lg border border-[#E5EBE7] bg-white px-2.5 py-1.5 text-xs font-medium text-[#17231E] transition-colors hover:bg-[#F8FAF9]"
                >
                  {profile.avatar_url ? (
                    <img
                      src={profile.avatar_url}
                      alt={profile.full_name}
                      referrerPolicy="no-referrer"
                      className="h-6 w-6 rounded-full object-cover"
                    />
                  ) : (
                    <div className="flex h-6 w-6 items-center justify-center rounded-full bg-[#E8F1EC] text-[11px] font-semibold text-[#176B4D]">
                      {profile.full_name.charAt(0).toUpperCase()}
                    </div>
                  )}
                  <span className="hidden max-w-[120px] truncate sm:inline">
                    {profile.full_name}
                  </span>
                  <ChevronDown className="h-3.5 w-3.5 text-[#68766F]" aria-hidden="true" />
                </button>

                {profileMenuOpen && (
                  <div
                    role="menu"
                    className="absolute right-0 z-40 mt-2 w-52 overflow-hidden rounded-xl border border-[#E5EBE7] bg-white py-1 shadow-lg"
                  >
                    <div className="border-b border-[#E5EBE7] px-3.5 py-2.5">
                      <p className="truncate text-xs font-semibold text-[#17231E]">
                        {profile.full_name}
                      </p>
                      <p className="truncate text-[11px] text-[#68766F]">Field Worker</p>
                    </div>
                    <Link
                      to="/profile"
                      role="menuitem"
                      onClick={() => setProfileMenuOpen(false)}
                      className="flex items-center gap-2 px-3.5 py-2 text-xs font-medium text-[#17231E] hover:bg-[#F8FAF9]"
                    >
                      <User className="h-3.5 w-3.5 text-[#68766F]" />
                      My Profile
                    </Link>
                    <button
                      type="button"
                      role="menuitem"
                      onClick={handleSignOut}
                      className="flex w-full items-center gap-2 px-3.5 py-2 text-xs font-medium text-[#D94B4B] hover:bg-red-50"
                    >
                      <LogOut className="h-3.5 w-3.5" />
                      Sign Out
                    </button>
                  </div>
                )}
              </div>
            )}
          </div>
        </div>
      </header>

      {/* Mobile Collapsible Navigation */}
      {mobileOpen && (
        <div className="border-b border-[#E5EBE7] bg-white px-4 py-3 lg:hidden">
          <nav className="flex flex-col gap-1" aria-label="Worker mobile navigation">
            {navItems.map((item) => {
              const Icon = item.icon;
              return (
                <NavLink
                  key={item.to}
                  to={item.to}
                  end={item.end}
                  onClick={() => setMobileOpen(false)}
                  className={({ isActive: active }) =>
                    `flex items-center justify-between rounded-lg px-3 py-2 text-sm font-medium ${
                      active
                        ? 'bg-[#E8F1EC] text-[#176B4D]'
                        : 'text-[#68766F] hover:bg-[#F8FAF9] hover:text-[#17231E]'
                    }`
                  }
                >
                  <span className="flex items-center gap-2.5">
                    <Icon className="h-4 w-4 shrink-0" aria-hidden="true" />
                    <span>{item.label}</span>
                  </span>
                  {item.badge !== undefined && item.badge > 0 && (
                    <span className="rounded-full bg-[#D94B4B] px-1.5 py-0.5 text-[10px] font-semibold text-white">
                      {item.badge > 9 ? '9+' : item.badge}
                    </span>
                  )}
                </NavLink>
              );
            })}
            <NavLink
              to="/profile"
              onClick={() => setMobileOpen(false)}
              className={({ isActive: active }) =>
                `flex items-center gap-2.5 rounded-lg px-3 py-2 text-sm font-medium ${
                  active
                    ? 'bg-[#E8F1EC] text-[#176B4D]'
                    : 'text-[#68766F] hover:bg-[#F8FAF9] hover:text-[#17231E]'
                }`
              }
            >
              <User className="h-4 w-4 shrink-0" aria-hidden="true" />
              <span>My Profile</span>
            </NavLink>
          </nav>
        </div>
      )}

      {/* Body with Compact Contextual Sidebar (Desktop) + Main Content */}
      <div className="mx-auto flex w-full max-w-[1440px] flex-1">
        <aside className="hidden w-52 shrink-0 flex-col border-r border-[#E5EBE7] bg-white px-3 py-4 lg:flex">
          <div className="px-2.5 pb-2 text-[10px] font-semibold uppercase tracking-wider text-[#68766F]">
            Field Operations
          </div>
          <nav className="space-y-1" aria-label="Worker contextual navigation">
            {navItems.map((item) => {
              const Icon = item.icon;
              return (
                <NavLink
                  key={item.to}
                  to={item.to}
                  end={item.end}
                  className={({ isActive: active }) =>
                    `flex items-center justify-between rounded-lg px-2.5 py-2 text-[13px] font-medium transition-colors ${
                      active
                        ? 'bg-[#E8F1EC] text-[#176B4D]'
                        : 'text-[#68766F] hover:bg-[#F8FAF9] hover:text-[#17231E]'
                    }`
                  }
                >
                  <span className="flex items-center gap-2.5">
                    <Icon className="h-4 w-4 shrink-0" aria-hidden="true" />
                    <span>{item.label}</span>
                  </span>
                  {item.badge !== undefined && item.badge > 0 && (
                    <span className="rounded-full bg-[#D94B4B] px-1.5 py-0.5 text-[10px] font-semibold leading-none text-white">
                      {item.badge > 9 ? '9+' : item.badge}
                    </span>
                  )}
                </NavLink>
              );
            })}
          </nav>
          <div className="mt-auto border-t border-[#E5EBE7] pt-3">
            <NavLink
              to="/profile"
              className={({ isActive: active }) =>
                `flex items-center gap-2.5 rounded-lg px-2.5 py-2 text-[13px] font-medium transition-colors ${
                  active
                    ? 'bg-[#E8F1EC] text-[#176B4D]'
                    : 'text-[#68766F] hover:bg-[#F8FAF9] hover:text-[#17231E]'
                }`
              }
            >
              <User className="h-4 w-4 shrink-0" aria-hidden="true" />
              <span>My Profile</span>
            </NavLink>
          </div>
        </aside>

        <main className="min-w-0 flex-1 p-4 lg:p-6">
          <Outlet />
        </main>
      </div>
    </div>
  );
}
