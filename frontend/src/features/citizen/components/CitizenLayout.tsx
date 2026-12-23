import {
  Bell,
  Compass,
  FilePlus2,
  FileText,
  Home,
  SearchCheck,
  User,
} from 'lucide-react';
import { useNotifications } from '@/hooks/useNotifications';
import { WebsiteSidebarLayout } from '@/components/layout/sidebar/WebsiteSidebarLayout';
import type { SidebarSectionConfig } from '@/components/layout/sidebar/types';

export function CitizenLayout() {
  const { unreadCount } = useNotifications();

  const sections: SidebarSectionConfig[] = [
    {
      items: [
        { to: '/', label: 'Home', icon: Home, end: true },
        { to: '/my-reports', label: 'My Reports', icon: FileText, end: true },
        { to: '/report', label: 'Report an Issue', icon: FilePlus2 },
        { to: '/track', label: 'Track Issues', icon: SearchCheck },
        { to: '/explore', label: 'Explore Issues', icon: Compass },
        { to: '/notifications', label: 'Notifications', icon: Bell, badge: unreadCount },
        { to: '/profile', label: 'My Profile', icon: User },
      ],
    },
  ];

  return (
    <WebsiteSidebarLayout
      brandTo="/"
      brandSubtitle="Citizen Services"
      roleLabel="Citizen Account"
      sections={sections}
    />
  );
}
