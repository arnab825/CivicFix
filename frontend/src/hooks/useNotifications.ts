import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { api } from '@/lib/api';
import { useAuthStore } from '@/store/authStore';

export interface NotificationItem {
  id: string;
  issue_id?: string | null;
  title: string;
  message: string;
  is_read: boolean;
  created_at: string;
}

export function useNotifications() {
  const profile = useAuthStore((s) => s.profile);
  const queryClient = useQueryClient();
  const isActive = Boolean(profile?.is_active);

  const query = useQuery({
    queryKey: ['notifications', profile?.id],
    queryFn: async () => (await api.get<NotificationItem[]>('/notifications')).data,
    enabled: Boolean(profile && isActive),
    refetchInterval: 30_000,
  });

  const markReadMutation = useMutation({
    mutationFn: async (id: string) => api.patch(`/notifications/${id}/read`),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['notifications', profile?.id] });
    },
  });

  const notifications = query.data ?? [];
  const unreadCount = notifications.filter((n) => !n.is_read).length;

  return {
    notifications,
    unreadCount,
    isLoading: query.isLoading,
    markRead: (id: string) => markReadMutation.mutate(id),
  };
}
