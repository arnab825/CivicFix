import {
  Bell,
  ClipboardList,
  GitMerge,
  History,
  MapPin,
  User,
} from 'lucide-react';
import { useNotifications } from '@/hooks/useNotifications';
import { WebsiteSidebarLayout } from '@/components/layout/sidebar/WebsiteSidebarLayout';
import type { SidebarSectionConfig } from '@/components/layout/sidebar/types';

export function WorkerLayout() {
  const { unreadCount } = useNotifications();

  const sections: SidebarSectionConfig[] = [
    {
      title: 'Work',
      items: [
        { to: '/worker', label: 'My Assignments', icon: ClipboardList, end: true },
        { to: '/worker/history', label: 'Assignment History', icon: History },
        { to: '/worker/map', label: 'Site Map', icon: MapPin },
        {
          to: '/worker/coordination',
          label: 'Department Coordination',
          icon: GitMerge,
          end: true,
        },
      ],
    },
    {
      title: 'Account',
      items: [
        { to: '/notifications', label: 'Notifications', icon: Bell, badge: unreadCount },
        { to: '/profile', label: 'My Profile', icon: User },
      ],
    },
  ];

  return (
    <WebsiteSidebarLayout
      brandTo="/worker"
      brandSubtitle="CivicFix Worker"
      roleLabel="Field Worker"
      sections={sections}
    />
  );
}
