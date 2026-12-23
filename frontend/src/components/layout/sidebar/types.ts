import type { LucideIcon } from 'lucide-react';

export interface SidebarItemConfig {
  to: string;
  label: string;
  icon: LucideIcon;
  badge?: number;
  end?: boolean;
}

export interface SidebarSectionConfig {
  title?: string;
  items: SidebarItemConfig[];
}

