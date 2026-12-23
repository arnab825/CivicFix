import { useEffect, useState } from 'react';
import { Link, NavLink, useNavigate } from 'react-router-dom';
import {
  Bell,
  FilePlus2,
  FileText,
  LayoutDashboard,
  Menu,
  SearchCheck,
  X,
} from 'lucide-react';
import { getDashboardPath, useAuthStore } from '@/store/authStore';
import { ProfileMenu, type ProfileMenuItem } from '@/components/ui/ProfileMenu';

const NAV_LINKS = [
  { label: 'Home', to: '/' },
  { label: 'Explore Issues', to: '/explore' },
  { label: 'How It Works', to: '/how-it-works' },
  { label: 'Departments', to: '/departments' },
  { label: 'About Us', to: '/about' },
  { label: 'Contact', to: '/contact' },
];

export function PublicNavbar() {
  const [mobileOpen, setMobileOpen] = useState(false);
  const { profile, signOut } = useAuthStore();
  const navigate = useNavigate();

  useEffect(() => {
    const handleKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setMobileOpen(false);
    };
    document.addEventListener('keydown', handleKey);
    return () => document.removeEventListener('keydown', handleKey);
  }, []);

  const dashboardPath = getDashboardPath(profile?.role);
  const roleLabel =
    profile?.role === 'administrator'
      ? 'Administrator'
      : profile?.role === 'field_worker'
        ? 'Field Worker'
        : 'Citizen Account';

  const profileMenuItems: ProfileMenuItem[] = profile
    ? [
        ...(profile.role === 'citizen'
          ? [
              { to: '/my-reports', label: 'My Reports', icon: FileText, end: true },
              { to: '/report', label: 'Report an Issue', icon: FilePlus2 },
              { to: '/track', label: 'Track Issues', icon: SearchCheck },
            ]
          : [
              {
                to: dashboardPath,
                label: profile.role === 'administrator' ? 'Admin Console' : 'My Assignments',
                icon: LayoutDashboard,
              },
            ]),
        { to: '/notifications', label: 'Notifications', icon: Bell },
      ]
    : [];

  const handleSignOut = async () => {
    await signOut();
    setMobileOpen(false);
    navigate('/');
  };

  return (
    <header className="sticky top-0 z-40 border-b border-[#E5EBE7] bg-white/95 backdrop-blur-xs">
      <div className="mx-auto flex h-16 max-w-7xl items-center justify-between px-4 sm:px-6 lg:px-8">
        {/* Left: Brand */}
        <Link to="/" className="flex items-center gap-2.5 focus:outline-none">
          <div className="flex h-9 w-9 items-center justify-center rounded-lg bg-[#176B4D] text-base font-bold text-white">
            C
          </div>
          <div className="leading-tight">
            <span className="block text-base font-semibold tracking-tight text-[#17231E]">
              CivicFix
            </span>
            <span className="hidden text-[11px] text-[#68766F] sm:block">
              Building Better Communities Together.
            </span>
          </div>
        </Link>

        {/* Center: Navigation */}
        <nav className="hidden items-center gap-1 lg:flex" aria-label="Primary">
          {NAV_LINKS.map((item) => (
            <NavLink
              key={item.label}
              to={item.to}
              end={item.to === '/'}
              className={({ isActive }) =>
                `whitespace-nowrap rounded-lg px-3 py-1.5 text-sm font-medium transition-colors focus:outline-none ${
                  isActive
                    ? 'bg-[#E8F1EC] text-[#176B4D]'
                    : 'text-[#68766F] hover:bg-[#F8FAF9] hover:text-[#17231E]'
                }`
              }
            >
              {item.label}
            </NavLink>
          ))}
        </nav>

        {/* Right: Profile / Auth / CTA + Mobile Menu */}
        <div className="flex items-center gap-2.5">
          {profile ? (
            <ProfileMenu
              profile={profile}
              roleLabel={roleLabel}
              items={profileMenuItems}
              onBeforeOpen={() => setMobileOpen(false)}
              onSignOut={() => void handleSignOut()}
            />
          ) : (
            <Link
              to="/login"
              className="hidden rounded-lg px-3.5 py-2 text-sm font-medium text-[#17231E] hover:bg-[#F8FAF9] lg:inline-flex"
            >
              Sign In
            </Link>
          )}

          {!profile || profile.role === 'citizen' ? (
            <Link
              to="/report"
              className="hidden rounded-lg bg-[#176B4D] px-4 py-2 text-sm font-medium text-white transition-colors hover:bg-[#2E8B68] lg:inline-flex"
            >
              Report an Issue
            </Link>
          ) : (
            <Link
              to={dashboardPath}
              className="hidden rounded-lg bg-[#176B4D] px-4 py-2 text-sm font-medium text-white transition-colors hover:bg-[#2E8B68] lg:inline-flex"
            >
              {profile.role === 'administrator' ? 'Admin Console' : 'My Assignments'}
            </Link>
          )}

          <button
            type="button"
            onClick={() => setMobileOpen((prev) => !prev)}
            aria-label={mobileOpen ? 'Close menu' : 'Open menu'}
            className="rounded-lg p-2 text-[#68766F] hover:bg-[#F8FAF9] lg:hidden"
          >
            {mobileOpen ? <X className="h-5 w-5" /> : <Menu className="h-5 w-5" />}
          </button>
        </div>
      </div>

      {/* Mobile Navigation Drawer */}
      {mobileOpen && (
        <div className="max-h-[calc(100vh-4rem)] overflow-y-auto border-t border-[#E5EBE7] bg-white px-4 py-4 lg:hidden">
          <nav className="flex flex-col space-y-1.5" aria-label="Mobile navigation">
            {NAV_LINKS.map((item) => (
              <NavLink
                key={item.label}
                to={item.to}
                end={item.to === '/'}
                onClick={() => setMobileOpen(false)}
                className={({ isActive }) =>
                  `rounded-lg px-3 py-2 text-sm font-medium ${
                    isActive ? 'bg-[#E8F1EC] text-[#176B4D]' : 'text-[#17231E] hover:bg-[#F8FAF9]'
                  }`
                }
              >
                {item.label}
              </NavLink>
            ))}
            <div className="mt-2 flex flex-col gap-2 border-t border-[#E5EBE7] pt-3">
              {!profile && (
                <Link
                  to="/login"
                  onClick={() => setMobileOpen(false)}
                  className="rounded-lg border border-[#E5EBE7] px-4 py-2 text-center text-sm font-medium text-[#17231E]"
                >
                  Sign In
                </Link>
              )}
              <Link
                to="/report"
                onClick={() => setMobileOpen(false)}
                className="rounded-lg bg-[#176B4D] px-4 py-2 text-center text-sm font-medium text-white"
              >
                Report an Issue
              </Link>
            </div>
          </nav>
        </div>
      )}
    </header>
  );
}
