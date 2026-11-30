import { useState } from 'react';
import { Link, NavLink, Outlet, useNavigate } from 'react-router-dom';
import {
  BarChart3,
  Bell,
  ClipboardList,
  Compass,
  FilePlus2,
  LayoutDashboard,
  LogOut,
  Menu,
  Shield,
  User,
  Users,
  Wrench,
  X,
} from 'lucide-react';
import { useAuthStore } from '@/store/authStore';
import { useOnlinePresence } from '@/hooks/useOnlinePresence';

export function AppLayout() {
  useOnlinePresence();
  const [mobileOpen, setMobileOpen] = useState(false);
  const { profile, signOut } = useAuthStore();
  const navigate = useNavigate();

  const handleSignOut = async () => {
    await signOut();
    navigate('/');
  };

  const isActive = Boolean(profile?.is_active);
  const navItems = [
    { to: '/explore', label: 'Public Map', icon: Compass, show: profile?.role !== 'administrator' },
    {
      to: '/dashboard',
      label: 'Dashboard',
      icon: LayoutDashboard,
      show: isActive && profile?.role === 'citizen',
    },
    {
      to: '/report',
      label: 'Report Issue',
      icon: FilePlus2,
      show: isActive && profile?.role === 'citizen',
    },
    {
      to: '/admin',
      label: 'Admin Triage',
      icon: Shield,
      show: isActive && profile?.role === 'administrator',
    },
    {
      to: '/admin/users',
      label: 'Users & Approvals',
      icon: Users,
      show: isActive && profile?.role === 'administrator',
    },
    {
      to: '/worker',
      label: 'My Assignments',
      icon: Wrench,
      show: isActive && profile?.role === 'field_worker',
    },
    {
      to: '/analytics',
      label: 'Analytics',
      icon: BarChart3,
      show: isActive && Boolean(profile),
    },
    {
      to: '/profile',
      label: 'Profile',
      icon: User,
      show: isActive && Boolean(profile),
    },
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

        <nav className="flex-1 space-y-1 p-4" aria-label="Main navigation">
          {navItems.map((item) => {
            const Icon = item.icon;
            return (
              <NavLink
                key={item.to}
                to={item.to}
                className={({ isActive }) =>
                  `flex items-center gap-3 rounded-lg px-3 py-2 text-sm font-medium transition-colors ${
                    isActive
                      ? 'bg-[#E8F1EC] text-[#176B4D]'
                      : 'text-[#68766F] hover:bg-[#F8FAF9] hover:text-[#17231E]'
                  }`
                }
              >
                <Icon className="h-4 w-4" aria-hidden="true" />
                <span>{item.label}</span>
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
      <div className="flex flex-1 flex-col">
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
              Smart Public Issue Reporting &amp; Resolution
            </span>
          </div>

          <div className="flex items-center gap-3">
            {profile && (
              <button
                type="button"
                className="relative rounded-lg p-2 text-[#68766F] hover:bg-[#F8FAF9] hover:text-[#17231E]"
                aria-label="Notifications"
              >
                <Bell className="h-5 w-5" />
              </button>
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

        <main className="flex-1 p-4 lg:p-8">
          <Outlet />
        </main>
      </div>
    </div>
  );
}
