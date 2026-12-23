import { useEffect } from 'react';
import { Link } from 'react-router-dom';
import { LogOut, X } from 'lucide-react';
import type { Profile } from '@/types';
import type { SidebarSectionConfig } from './types';
import { SidebarItem } from './SidebarItem';

interface MobileNavigationDrawerProps {
  open: boolean;
  onClose: () => void;
  brandTo: string;
  brandSubtitle: string;
  sections: SidebarSectionConfig[];
  profile: Profile | null;
  onSignOut: () => void;
}

export function MobileNavigationDrawer({
  open,
  onClose,
  brandTo,
  brandSubtitle,
  sections,
  profile,
  onSignOut,
}: MobileNavigationDrawerProps) {
  useEffect(() => {
    if (!open) return;

    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';

    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    document.addEventListener('keydown', handleKeyDown);

    return () => {
      document.body.style.overflow = previousOverflow;
      document.removeEventListener('keydown', handleKeyDown);
    };
  }, [open, onClose]);

  if (!open) return null;

  return (
    <div
      className="fixed inset-0 z-50 flex md:hidden"
      role="dialog"
      aria-modal="true"
      aria-label="Mobile navigation"
    >
      <div
        className="fixed inset-0 bg-black/35 backdrop-blur-[1px]"
        onClick={onClose}
        aria-hidden="true"
      />
      <aside className="relative z-10 flex h-full w-64 max-w-[85vw] flex-col border-r border-[#E5EBE7] bg-white shadow-xl">
        <div className="flex h-14 shrink-0 items-center justify-between border-b border-[#E5EBE7] px-3.5">
          <Link to={brandTo} onClick={onClose} className="flex min-w-0 items-center gap-2.5">
            <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-[#176B4D] text-sm font-bold text-white">
              C
            </div>
            <div className="min-w-0 leading-tight">
              <span className="block truncate text-sm font-semibold text-[#17231E]">CivicFix</span>
              <span className="block truncate text-[11px] text-[#68766F]">{brandSubtitle}</span>
            </div>
          </Link>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close navigation"
            className="rounded-lg p-1.5 text-[#68766F] hover:bg-[#F4F7F5] hover:text-[#17231E]"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <nav className="flex-1 space-y-4 overflow-y-auto px-3 py-3" aria-label="Mobile sidebar navigation">
          {sections.map((section, idx) => (
            <div key={section.title ?? `m-section-${idx}`} className="space-y-0.5">
              {section.title && (
                <div className="px-2.5 pb-1 text-[11px] font-semibold uppercase tracking-wider text-[#68766F]/80">
                  {section.title}
                </div>
              )}
              {section.items.map((item) => (
                <SidebarItem key={item.to} item={item} onNavigate={onClose} />
              ))}
            </div>
          ))}
        </nav>

        {profile && (
          <div className="shrink-0 space-y-1.5 border-t border-[#E5EBE7] p-3">
            <Link
              to="/profile"
              onClick={onClose}
              className="flex items-center gap-2.5 rounded-lg px-2 py-1.5 hover:bg-[#F4F7F5]"
            >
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
                <p className="truncate text-xs font-semibold text-[#17231E]">{profile.full_name}</p>
                <p className="truncate text-[11px] capitalize text-[#68766F]">
                  {profile.role.replace('_', ' ')}
                </p>
              </div>
            </Link>
            <button
              type="button"
              onClick={() => {
                onClose();
                onSignOut();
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
  );
}

