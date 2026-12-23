import { useState } from 'react';
import { Link, Outlet, useNavigate } from 'react-router-dom';
import { Menu } from 'lucide-react';
import { useAuthStore } from '@/store/authStore';
import { useOnlinePresence } from '@/hooks/useOnlinePresence';
import type { SidebarSectionConfig } from './types';
import { SidebarItem } from './SidebarItem';
import { MobileNavigationDrawer } from './MobileNavigationDrawer';
import { NotificationBell } from '@/components/ui/NotificationBell';
import { ProfileMenu, type ProfileMenuItem } from '@/components/ui/ProfileMenu';

interface WebsiteSidebarLayoutProps {
  brandTo: string;
  brandSubtitle: string;
  roleLabel: string;
  sections: SidebarSectionConfig[];
}

/**
 * GitHub-Settings-style website layout with a top bar and a clean,
 * borderless sticky left navigation column (no full-height empty box).
 */
export function WebsiteSidebarLayout({
  brandTo,
  brandSubtitle,
  roleLabel,
  sections,
}: WebsiteSidebarLayoutProps) {
  useOnlinePresence();
  const [mobileOpen, setMobileOpen] = useState(false);
  const { profile, signOut } = useAuthStore();
  const navigate = useNavigate();

  const handleSignOut = async () => {
    await signOut();
    navigate('/');
  };

  const profileMenuItems: ProfileMenuItem[] = sections
    .flatMap((section) => section.items)
    .filter((item) => item.to !== '/profile')
    .map((item) => ({
      to: item.to,
      label: item.label,
      icon: item.icon,
      end: item.end,
    }));

  return (
    <div className="min-h-screen w-full bg-white text-[#17231E]">
      {/* Clean Top Website Header */}
      <header className="sticky top-0 z-30 border-b border-[#E5EBE7] bg-white">
        <div className="mx-auto flex h-14 max-w-[1440px] items-center justify-between gap-3 px-4 sm:px-6 lg:px-8">
          <div className="flex min-w-0 items-center gap-2.5">
            <button
              type="button"
              onClick={() => setMobileOpen(true)}
              aria-label="Open navigation"
              aria-expanded={mobileOpen}
              className="rounded-lg p-1.5 text-[#68766F] hover:bg-[#F4F7F5] hover:text-[#17231E] md:hidden"
            >
              <Menu className="h-5 w-5" />
            </button>
            <Link to={brandTo} className="flex min-w-0 items-center gap-2.5">
              <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-[#176B4D] text-sm font-bold text-white">
                C
              </div>
              <div className="min-w-0 leading-tight">
                <span className="block truncate text-sm font-semibold tracking-tight text-[#17231E]">
                  CivicFix
                </span>
                <span className="block truncate text-[11px] text-[#68766F]">{brandSubtitle}</span>
              </div>
            </Link>
          </div>

          <div className="flex shrink-0 items-center gap-2">
            <NotificationBell />
            {profile && (
              <ProfileMenu
                profile={profile}
                roleLabel={roleLabel}
                items={profileMenuItems}
                onBeforeOpen={() => setMobileOpen(false)}
                onSignOut={() => void handleSignOut()}
              />
            )}
          </div>
        </div>
      </header>

      <MobileNavigationDrawer
        open={mobileOpen}
        onClose={() => setMobileOpen(false)}
        brandTo={brandTo}
        brandSubtitle={brandSubtitle}
        sections={sections}
        profile={profile}
      />

      {/* Website Content Container: Borderless Left Nav + Main Page */}
      <div className="mx-auto flex w-full max-w-[1440px] gap-8 px-4 py-6 sm:px-6 lg:px-8">
        <aside className="hidden w-56 shrink-0 md:block">
          <nav
            className="sticky top-20 space-y-5"
            aria-label="Sidebar navigation"
          >
            {sections.map((section, idx) => (
              <div key={section.title ?? `section-${idx}`} className="space-y-0.5">
                {section.title && (
                  <div className="px-2.5 pb-1.5 text-[11px] font-semibold uppercase tracking-wider text-[#68766F]/80">
                    {section.title}
                  </div>
                )}
                {section.items.map((item) => (
                  <SidebarItem key={item.to} item={item} />
                ))}
              </div>
            ))}
          </nav>
        </aside>

        <main className="min-w-0 flex-1">
          <Outlet />
        </main>
      </div>
    </div>
  );
}
