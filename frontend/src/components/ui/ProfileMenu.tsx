import { useEffect, useRef, useState } from 'react';
import { NavLink } from 'react-router-dom';
import { LogOut, User } from 'lucide-react';
import type { LucideIcon } from 'lucide-react';
import type { Profile } from '@/types';
import { UserAvatar } from './UserAvatar';

export interface ProfileMenuItem {
  to: string;
  label: string;
  icon: LucideIcon;
  end?: boolean;
}

interface ProfileMenuProps {
  profile: Profile;
  roleLabel: string;
  items?: ProfileMenuItem[];
  onSignOut: () => void;
  onBeforeOpen?: () => void;
}

export function ProfileMenu({
  profile,
  roleLabel,
  items = [],
  onSignOut,
  onBeforeOpen,
}: ProfileMenuProps) {
  const [open, setOpen] = useState(false);
  const containerRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const handleOutside = (e: MouseEvent) => {
      if (containerRef.current && !containerRef.current.contains(e.target as Node)) {
        setOpen(false);
      }
    };
    const handleKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setOpen(false);
    };
    document.addEventListener('mousedown', handleOutside);
    document.addEventListener('keydown', handleKey);
    return () => {
      document.removeEventListener('mousedown', handleOutside);
      document.removeEventListener('keydown', handleKey);
    };
  }, []);

  return (
    <div className="relative" ref={containerRef}>
      <button
        type="button"
        onClick={() => {
          if (!open) onBeforeOpen?.();
          setOpen((prev) => !prev);
        }}
        aria-label={`${profile.full_name} account menu`}
        title={profile.full_name}
        aria-expanded={open}
        aria-haspopup="menu"
        className="flex items-center justify-center rounded-full border border-[#E5EBE7] bg-white p-0.5 transition-colors hover:border-[#176B4D] focus:outline-none focus:ring-2 focus:ring-[#176B4D]/25"
      >
        <UserAvatar profile={profile} size="md" />
      </button>

      {open && (
        <div
          role="menu"
          className="absolute right-0 z-50 mt-2 max-h-[calc(100vh-5rem)] w-60 overflow-y-auto rounded-xl border border-[#E5EBE7] bg-white py-1.5 shadow-lg"
        >
          <div className="flex items-center gap-2.5 border-b border-[#E5EBE7] px-3.5 py-2.5">
            <UserAvatar profile={profile} size="lg" />
            <div className="min-w-0">
              <p className="truncate text-sm font-semibold text-[#17231E]">
                {profile.full_name}
              </p>
              <p className="truncate text-xs text-[#68766F]">{roleLabel}</p>
            </div>
          </div>

          {items.map((item) => {
            const Icon = item.icon;
            return (
              <NavLink
                key={item.to}
                to={item.to}
                end={item.end}
                role="menuitem"
                onClick={() => setOpen(false)}
                className={({ isActive }) =>
                  `flex items-center gap-2.5 px-3.5 py-2 text-sm ${
                    isActive
                      ? 'bg-[#E8F1EC] font-medium text-[#176B4D]'
                      : 'text-[#17231E] hover:bg-[#F8FAF9]'
                  }`
                }
              >
                <Icon className="h-4 w-4 text-[#68766F]" aria-hidden="true" />
                {item.label}
              </NavLink>
            );
          })}

          <NavLink
            to="/profile"
            role="menuitem"
            onClick={() => setOpen(false)}
            className={({ isActive }) =>
              `flex items-center gap-2.5 px-3.5 py-2 text-sm ${
                isActive
                  ? 'bg-[#E8F1EC] font-medium text-[#176B4D]'
                  : 'text-[#17231E] hover:bg-[#F8FAF9]'
              }`
            }
          >
            <User className="h-4 w-4 text-[#68766F]" aria-hidden="true" />
            My Profile
          </NavLink>

          <div className="my-1 border-t border-[#E5EBE7]" />

          <button
            type="button"
            role="menuitem"
            onClick={() => {
              setOpen(false);
              onSignOut();
            }}
            className="flex w-full items-center gap-2.5 px-3.5 py-2 text-left text-sm text-[#D94B4B] hover:bg-red-50"
          >
            <LogOut className="h-4 w-4" aria-hidden="true" />
            Sign Out
          </button>
        </div>
      )}
    </div>
  );
}
