import { Link } from 'react-router-dom';
import { ChevronLeft, ChevronRight, LogOut } from 'lucide-react';
import type { Profile } from '@/types';
import type { SidebarSectionConfig } from './types';
import { SidebarItem } from './SidebarItem';

interface SidebarProps {
  brandTo: string;
  brandSubtitle: string;
  sections: SidebarSectionConfig[];
  collapsed: boolean;
  onToggleCollapse: () => void;
  profile: Profile | null;
  onSignOut: () => void;
}

export function Sidebar({
  brandTo,
  brandSubtitle,
  sections,
  collapsed,
  onToggleCollapse,
  profile,
  onSignOut,
}: SidebarProps) {
  return (
    <aside
      className={`sticky top-0 z-30 hidden h-screen shrink-0 flex-col border-r border-[#E5EBE7] bg-[#FAFAFA] transition-all duration-150 md:flex ${
        collapsed ? 'w-16' : 'w-60'
      }`}
    >
      {/* Top Branding + Collapse Toggle */}
      <div
        className={`flex h-14 shrink-0 items-center border-b border-[#E5EBE7] ${
          collapsed ? 'justify-center px-2' : 'justify-between px-3.5'
        }`}
      >
        <Link to={brandTo} className="flex min-w-0 items-center gap-2.5 overflow-hidden">
          <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-[#176B4D] text-sm font-bold text-white">
            C
          </div>
          {!collapsed && (
            <div className="min-w-0 leading-tight">
              <span className="block truncate text-sm font-semibold tracking-tight text-[#17231E]">
                CivicFix
              </span>
              <span className="block truncate text-[11px] text-[#68766F]">{brandSubtitle}</span>
            </div>
          )}
        </Link>
        {!collapsed && (
          <button
            type="button"
            onClick={onToggleCollapse}
            aria-label="Collapse sidebar"
            title="Collapse sidebar"
            className="rounded-md p-1 text-[#68766F] transition-colors hover:bg-[#F4F7F5] hover:text-[#17231E]"
          >
            <ChevronLeft className="h-4 w-4" />
          </button>
        )}
      </div>

      {/* Navigation Links */}
      <nav className="flex-1 space-y-4 overflow-y-auto px-2.5 py-3" aria-label="Sidebar navigation">
        {sections.map((section, idx) => (
          <div key={section.title ?? `section-${idx}`} className="space-y-0.5">
            {section.title && !collapsed && (
              <div className="px-2.5 pb-1 text-[11px] font-semibold uppercase tracking-wider text-[#68766F]/80">
                {section.title}
              </div>
            )}
            {section.items.map((item) => (
              <SidebarItem key={item.to} item={item} collapsed={collapsed} />
            ))}
          </div>
        ))}
      </nav>

      {/* Bottom Profile & Sign Out */}
      <div className="shrink-0 border-t border-[#E5EBE7] p-2.5">
        {collapsed && (
          <button
            type="button"
            onClick={onToggleCollapse}
            aria-label="Expand sidebar"
            title="Expand sidebar"
            className="mb-2 flex w-full items-center justify-center rounded-lg p-1.5 text-[#68766F] transition-colors hover:bg-[#F4F7F5] hover:text-[#17231E]"
          >
            <ChevronRight className="h-4 w-4" />
          </button>
        )}

        {profile ? (
          <div className="space-y-1.5">
            <Link
              to="/profile"
              title={profile.full_name}
              className={`flex items-center gap-2.5 rounded-lg px-2 py-1.5 hover:bg-[#F4F7F5] ${
                collapsed ? 'justify-center px-1' : ''
              }`}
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
                  <p className="truncate text-[11px] capitalize text-[#68766F]">
                    {profile.role.replace('_', ' ')}
                  </p>
                </div>
              )}
            </Link>
            <button
              type="button"
              onClick={onSignOut}
              title="Sign Out"
              aria-label="Sign Out"
              className={`flex w-full items-center gap-2.5 rounded-lg px-2.5 py-1.5 text-xs font-medium text-[#D94B4B] transition-colors hover:bg-red-50 ${
                collapsed ? 'justify-center px-2' : ''
              }`}
            >
              <LogOut className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
              {!collapsed && <span>Sign Out</span>}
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
  );
}

