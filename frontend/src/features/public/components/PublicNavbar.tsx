import { useEffect, useRef, useState } from 'react';
import { Link, NavLink, useNavigate } from 'react-router-dom';
import { ChevronDown, LayoutDashboard, LogOut, Menu, User, X } from 'lucide-react';
import { useAuthStore } from '@/store/authStore';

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
    document.addEventListener('mousedown', handleOutside);
    return () => document.removeEventListener('mousedown', handleOutside);
  }, []);

  const dashboardPath =
    profile?.role === 'administrator'
      ? '/admin'
      : profile?.role === 'field_worker'
        ? '/worker'
        : '/dashboard';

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
                className="flex items-center gap-2 rounded-lg border border-[#E5EBE7] bg-white px-2.5 py-1.5 text-sm font-medium text-[#17231E] hover:bg-[#F8FAF9]"
              >
                {profile.avatar_url ? (
                  <img
                    src={profile.avatar_url}
                    alt={profile.full_name}
                    referrerPolicy="no-referrer"
                    className="h-6 w-6 rounded-full object-cover"
                  />
                ) : (
                  <span className="flex h-6 w-6 items-center justify-center rounded-full bg-[#E8F1EC] text-xs font-semibold text-[#176B4D]">
                    {profile.full_name.charAt(0).toUpperCase()}
                  </span>
                )}
                <span className="max-w-[120px] truncate">{profile.full_name}</span>
                <ChevronDown className="h-3.5 w-3.5 text-[#68766F]" />
              </button>

              {userMenuOpen && (
                <div className="absolute right-0 mt-2 w-48 rounded-xl border border-[#E5EBE7] bg-white py-1.5 shadow-lg">
                  <Link
                    to={dashboardPath}
                    onClick={() => setUserMenuOpen(false)}
                    className="flex items-center gap-2 px-3.5 py-2 text-sm text-[#17231E] hover:bg-[#F8FAF9]"
                  >
                    <LayoutDashboard className="h-4 w-4 text-[#68766F]" />
                    Dashboard
                  </Link>
                  <Link
                    to="/profile"
                    onClick={() => setUserMenuOpen(false)}
                    className="flex items-center gap-2 px-3.5 py-2 text-sm text-[#17231E] hover:bg-[#F8FAF9]"
                  >
                    <User className="h-4 w-4 text-[#68766F]" />
                    My Profile
                  </Link>
                  <div className="my-1 border-t border-[#E5EBE7]" />
                  <button
                    type="button"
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
                  <Link
                    to={dashboardPath}
                    onClick={() => setMobileOpen(false)}
                    className="rounded-lg border border-[#E5EBE7] px-4 py-2 text-center text-sm font-medium text-[#17231E]"
                  >
                    Go to Dashboard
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
