import { useEffect, useRef, useState } from 'react';
import { Link, NavLink, useNavigate } from 'react-router-dom';
import {
  Bell,
  FileText,
  LayoutDashboard,
  LogOut,
  Menu,
  SearchCheck,
  User,
  X,
} from 'lucide-react';
import { getDashboardPath, useAuthStore } from '@/store/authStore';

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
  const [userMenuOpen, setUserMenuOpen] = useState(false);
  const userMenuRef = useRef<HTMLDivElement>(null);
  const { profile, signOut } = useAuthStore();
  const navigate = useNavigate();

  useEffect(() => {
    const handleOutside = (e: MouseEvent) => {
      if (userMenuRef.current && !userMenuRef.current.contains(e.target as Node)) {
        setUserMenuOpen(false);
      }
    };
    const handleKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setUserMenuOpen(false);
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

  const dashboardPath = getDashboardPath(profile?.role);
  const roleLabel =
    profile?.role === 'administrator'
      ? 'Administrator'
      : profile?.role === 'field_worker'
        ? 'Field Worker'
        : 'Citizen Account';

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

        {/* Right: Auth / CTA */}
        <div className="hidden items-center gap-3 lg:flex">
          {profile ? (
            <div className="relative" ref={userMenuRef}>
              <button
                type="button"
                onClick={() => setUserMenuOpen((prev) => !prev)}
                aria-label={`${profile.full_name} account menu`}
                title={profile.full_name}
                aria-expanded={userMenuOpen}
                aria-haspopup="menu"
                className="flex items-center justify-center rounded-full border border-[#E5EBE7] bg-white p-0.5 transition-colors hover:border-[#176B4D] focus:outline-none focus:ring-2 focus:ring-[#176B4D]/25"
              >
                {profile.avatar_url ? (
                  <img
                    src={profile.avatar_url}
                    alt={profile.full_name}
                    referrerPolicy="no-referrer"
                    className="h-8 w-8 rounded-full object-cover"
                  />
                ) : (
                  <span className="flex h-8 w-8 items-center justify-center rounded-full bg-[#E8F1EC] text-xs font-semibold text-[#176B4D]">
                    {profile.full_name.charAt(0).toUpperCase()}
                  </span>
                )}
              </button>

              {userMenuOpen && (
                <div
                  role="menu"
                  className="absolute right-0 mt-2 w-60 rounded-xl border border-[#E5EBE7] bg-white py-1.5 shadow-lg"
                >
                  <div className="flex items-center gap-2.5 border-b border-[#E5EBE7] px-3.5 py-2.5">
                    {profile.avatar_url ? (
                      <img
                        src={profile.avatar_url}
                        alt={profile.full_name}
                        referrerPolicy="no-referrer"
                        className="h-9 w-9 shrink-0 rounded-full object-cover"
                      />
                    ) : (
                      <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-[#E8F1EC] text-sm font-semibold text-[#176B4D]">
                        {profile.full_name.charAt(0).toUpperCase()}
                      </span>
                    )}
                    <div className="min-w-0">
                      <p className="truncate text-sm font-semibold text-[#17231E]">
                        {profile.full_name}
                      </p>
                      <p className="truncate text-xs text-[#68766F]">{roleLabel}</p>
                    </div>
                  </div>
                  {profile.role === 'citizen' ? (
                    <>
                      <NavLink
                        to="/my-reports"
                        role="menuitem"
                        onClick={() => setUserMenuOpen(false)}
                        className={({ isActive }) =>
                          `flex items-center gap-2 px-3.5 py-2 text-sm ${
                            isActive
                              ? 'bg-[#E8F1EC] font-medium text-[#176B4D]'
                              : 'text-[#17231E] hover:bg-[#F8FAF9]'
                          }`
                        }
                      >
                        <FileText className="h-4 w-4 text-[#68766F]" />
                        My Reports
                      </NavLink>
                      <NavLink
                        to="/track"
                        role="menuitem"
                        onClick={() => setUserMenuOpen(false)}
                        className={({ isActive }) =>
                          `flex items-center gap-2 px-3.5 py-2 text-sm ${
                            isActive
                              ? 'bg-[#E8F1EC] font-medium text-[#176B4D]'
                              : 'text-[#17231E] hover:bg-[#F8FAF9]'
                          }`
                        }
                      >
                        <SearchCheck className="h-4 w-4 text-[#68766F]" />
                        Track Issues
                      </NavLink>
                    </>
                  ) : (
                    <Link
                      to={dashboardPath}
                      role="menuitem"
                      onClick={() => setUserMenuOpen(false)}
                      className="flex items-center gap-2 px-3.5 py-2 text-sm text-[#17231E] hover:bg-[#F8FAF9]"
                    >
                      <LayoutDashboard className="h-4 w-4 text-[#68766F]" />
                      {profile.role === 'administrator' ? 'Admin Console' : 'My Work'}
                    </Link>
                  )}
                  <NavLink
                    to="/notifications"
                    role="menuitem"
                    onClick={() => setUserMenuOpen(false)}
                    className={({ isActive }) =>
                      `flex items-center gap-2 px-3.5 py-2 text-sm ${
                        isActive
                          ? 'bg-[#E8F1EC] font-medium text-[#176B4D]'
                          : 'text-[#17231E] hover:bg-[#F8FAF9]'
                      }`
                    }
                  >
                    <Bell className="h-4 w-4 text-[#68766F]" />
                    Notifications
                  </NavLink>
                  <NavLink
                    to="/profile"
                    role="menuitem"
                    onClick={() => setUserMenuOpen(false)}
                    className={({ isActive }) =>
                      `flex items-center gap-2 px-3.5 py-2 text-sm ${
                        isActive
                          ? 'bg-[#E8F1EC] font-medium text-[#176B4D]'
                          : 'text-[#17231E] hover:bg-[#F8FAF9]'
                      }`
                    }
                  >
                    <User className="h-4 w-4 text-[#68766F]" />
                    My Profile
                  </NavLink>
                  <div className="my-1 border-t border-[#E5EBE7]" />
                  <button
                    type="button"
                    role="menuitem"
                    onClick={() => {
                      setUserMenuOpen(false);
                      handleSignOut();
                    }}
                    className="flex w-full items-center gap-2 px-3.5 py-2 text-left text-sm text-[#D94B4B] hover:bg-red-50"
                  >
                    <LogOut className="h-4 w-4" />
                    Sign Out
                  </button>
                </div>
              )}
            </div>
          ) : (
            <Link
              to="/login"
              className="rounded-lg px-3.5 py-2 text-sm font-medium text-[#17231E] hover:bg-[#F8FAF9]"
            >
              Sign In
            </Link>
          )}
          {(!profile || profile.role === 'citizen') ? (
            <Link
              to="/report"
              className="rounded-lg bg-[#176B4D] px-4 py-2 text-sm font-medium text-white transition-colors hover:bg-[#2E8B68]"
            >
              Report an Issue
            </Link>
          ) : (
            <Link
              to={dashboardPath}
              className="rounded-lg bg-[#176B4D] px-4 py-2 text-sm font-medium text-white transition-colors hover:bg-[#2E8B68]"
            >
              {profile.role === 'administrator' ? 'Admin Console' : 'My Assignments'}
            </Link>
          )}
        </div>

        {/* Mobile menu button */}
        <button
          type="button"
          onClick={() => setMobileOpen(!mobileOpen)}
          aria-label={mobileOpen ? 'Close menu' : 'Open menu'}
          className="rounded-lg p-2 text-[#68766F] hover:bg-[#F8FAF9] lg:hidden"
        >
          {mobileOpen ? <X className="h-5 w-5" /> : <Menu className="h-5 w-5" />}
        </button>
      </div>

      {/* Mobile Dropdown */}
      {mobileOpen && (
        <div className="border-t border-[#E5EBE7] bg-white px-4 py-4 lg:hidden">
          <nav className="flex flex-col space-y-2" aria-label="Mobile navigation">
            {NAV_LINKS.map((item) =>
              item.to.startsWith('/#') ? (
                <a
                  key={item.label}
                  href={item.to}
                  onClick={() => setMobileOpen(false)}
                  className="rounded-lg px-3 py-2 text-sm font-medium text-[#17231E] hover:bg-[#F8FAF9]"
                >
                  {item.label}
                </a>
              ) : (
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
              )
            )}
            <div className="mt-2 flex flex-col gap-2 border-t border-[#E5EBE7] pt-3">
              {profile ? (
                <>
                  <div className="rounded-lg bg-[#F8FAF9] px-3 py-2">
                    <p className="text-sm font-semibold text-[#17231E]">{profile.full_name}</p>
                    <p className="text-xs text-[#68766F]">{roleLabel}</p>
                  </div>
                  {profile.role === 'citizen' ? (
                    <>
                      <Link
                        to="/my-reports"
                        onClick={() => setMobileOpen(false)}
                        className="rounded-lg border border-[#E5EBE7] px-4 py-2 text-center text-sm font-medium text-[#17231E]"
                      >
                        My Reports
                      </Link>
                      <Link
                        to="/track"
                        onClick={() => setMobileOpen(false)}
                        className="rounded-lg border border-[#E5EBE7] px-4 py-2 text-center text-sm font-medium text-[#17231E]"
                      >
                        Track Issues
                      </Link>
                    </>
                  ) : (
                    <Link
                      to={dashboardPath}
                      onClick={() => setMobileOpen(false)}
                      className="rounded-lg border border-[#E5EBE7] px-4 py-2 text-center text-sm font-medium text-[#17231E]"
                    >
                      {profile.role === 'administrator' ? 'Admin Console' : 'My Work'}
                    </Link>
                  )}
                  <Link
                    to="/notifications"
                    onClick={() => setMobileOpen(false)}
                    className="rounded-lg border border-[#E5EBE7] px-4 py-2 text-center text-sm font-medium text-[#17231E]"
                  >
                    Notifications
                  </Link>
                  <Link
                    to="/profile"
                    onClick={() => setMobileOpen(false)}
                    className="rounded-lg border border-[#E5EBE7] px-4 py-2 text-center text-sm font-medium text-[#17231E]"
                  >
                    My Profile
                  </Link>
                  <button
                    type="button"
                    onClick={handleSignOut}
                    className="rounded-lg px-4 py-2 text-sm font-medium text-[#D94B4B]"
                  >
                    Sign Out
                  </button>
                </>
              ) : (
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
