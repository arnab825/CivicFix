import { NavLink } from 'react-router-dom';
import type { SidebarItemConfig } from './types';

interface SidebarItemProps {
  item: SidebarItemConfig;
  collapsed?: boolean;
  onNavigate?: () => void;
}

export function SidebarItem({ item, collapsed = false, onNavigate }: SidebarItemProps) {
  const Icon = item.icon;
  const badge = item.badge ?? 0;

  return (
    <NavLink
      to={item.to}
      end={item.end}
      onClick={onNavigate}
      title={collapsed ? item.label : undefined}
      aria-label={collapsed ? item.label : undefined}
      className={({ isActive }) =>
        `group flex items-center justify-between rounded-lg px-2.5 py-2 text-[13px] font-medium transition-colors focus:outline-none focus-visible:ring-2 focus-visible:ring-[#176B4D]/40 ${
          isActive
            ? 'bg-[#E8F1EC] text-[#176B4D]'
            : 'text-[#4B5852] hover:bg-[#F4F7F5] hover:text-[#17231E]'
        } ${collapsed ? 'justify-center px-2' : ''}`
      }
    >
      <span className="flex min-w-0 items-center gap-2.5">
        <Icon className="h-4 w-4 shrink-0" aria-hidden="true" />
        {!collapsed && <span className="truncate">{item.label}</span>}
      </span>
      {badge > 0 && !collapsed && (
        <span className="ml-2 shrink-0 rounded-full bg-[#176B4D] px-1.5 py-0.5 text-[10px] font-semibold leading-none text-white">
          {badge > 9 ? '9+' : badge}
        </span>
      )}
    </NavLink>
  );
}

