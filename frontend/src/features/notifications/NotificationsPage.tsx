import { useState } from 'react';
import { Link } from 'react-router-dom';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Bell, Check, CheckCircle2 } from 'lucide-react';
import { toast } from 'sonner';
import { api } from '@/lib/api';
import { useAuthStore } from '@/store/authStore';
import { LoadingSkeleton } from '@/components/ui/LoadingSkeleton';
import { EmptyState } from '@/components/ui/EmptyState';

interface NotificationItem {
  id: string;
  issue_id?: string | null;
  type: string;
  title: string;
  message: string;
  is_read: boolean;
  created_at: string;
}

export function NotificationsPage() {
  const { profile } = useAuthStore();
  const queryClient = useQueryClient();
  const [filter, setFilter] = useState<'all' | 'unread'>('all');

  const { data: notifications = [], isLoading, isError, refetch } = useQuery({
    queryKey: ['notifications', profile?.id],
    queryFn: async () => (await api.get<NotificationItem[]>('/notifications')).data,
  });

  const markReadMutation = useMutation({
    mutationFn: async (id: string) => api.patch(`/notifications/${id}/read`),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['notifications', profile?.id] });
    },
    onError: () => {
      toast.error('Failed to mark notification as read.');
    },
  });

  const filtered = notifications.filter((n) => (filter === 'unread' ? !n.is_read : true));
  const unreadCount = notifications.filter((n) => !n.is_read).length;

  if (isLoading) return <LoadingSkeleton rows={5} />;
  if (isError) {
    return (
      <div className="rounded-xl border border-red-200 bg-red-50/70 p-6 text-center">
        <p className="text-sm font-medium text-[#D94B4B]">Failed to load notifications.</p>
        <button
          type="button"
          onClick={() => void refetch()}
          className="mt-3 rounded-lg bg-[#176B4D] px-3.5 py-1.5 text-xs font-medium text-white hover:bg-[#2E8B68]"
        >
          Retry
        </button>
      </div>
    );
  }

  return (
    <div className="space-y-5 pb-16 lg:pb-6">
      <div className="flex flex-col justify-between gap-3 sm:flex-row sm:items-center">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight text-[#17231E]">Notifications</h1>
          <p className="mt-1 text-sm text-[#68766F]">
            Real-time updates on report verification, worker dispatches, and resolution progress.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          {unreadCount > 0 && (
            <button
              type="button"
              onClick={() => {
                notifications
                  .filter((n) => !n.is_read)
                  .forEach((n) => markReadMutation.mutate(n.id));
              }}
              className="rounded-lg border border-[#E5EBE7] bg-white px-3 py-1.5 text-xs font-medium text-[#176B4D] hover:bg-[#E8F1EC]/50"
            >
              Mark all read
            </button>
          )}
          <div className="grid w-full grid-cols-2 gap-1 rounded-lg border border-[#E5EBE7] bg-white p-1 sm:inline-flex sm:w-auto">
          {(
            [
              { id: 'all', label: `All (${notifications.length})` },
              { id: 'unread', label: `Unread (${unreadCount})` },
            ] as const
          ).map((t) => (
            <button
              key={t.id}
              type="button"
              onClick={() => setFilter(t.id)}
              className={`rounded-md px-3 py-1.5 text-xs font-medium transition-colors ${
                filter === t.id ? 'bg-[#176B4D] text-white' : 'text-[#68766F] hover:text-[#17231E]'
              }`}
            >
              {t.label}
            </button>
          ))}
          </div>
        </div>
      </div>

      {filtered.length === 0 ? (
        <EmptyState
          icon={Bell}
          title={filter === 'unread' ? 'All caught up!' : 'No notifications yet'}
          description="Status updates, assignments, and resolution alerts will appear here."
        />
      ) : (
        <div className="divide-y divide-[#E5EBE7] overflow-hidden rounded-xl border border-[#E5EBE7] bg-white shadow-2xs">
          {filtered.map((n) => {
            const targetUrl = n.issue_id
              ? profile?.role === 'field_worker'
                ? `/worker/tasks/${n.issue_id}`
                : profile?.role === 'administrator'
                  ? `/admin/issues/${n.issue_id}`
                  : `/issues/${n.issue_id}`
              : null;
            return (
              <div
                key={n.id}
                className={`flex flex-col justify-between gap-3 p-4 sm:flex-row sm:items-center ${
                  n.is_read ? 'bg-white' : 'bg-[#E8F1EC]/35'
                }`}
              >
                <div className="min-w-0 flex-1 space-y-1">
                  <div className="flex flex-wrap items-center justify-between gap-x-2 gap-y-0.5">
                    <div className="flex items-center gap-2">
                      {!n.is_read ? (
                        <span className="h-2 w-2 shrink-0 rounded-full bg-[#176B4D]" />
                      ) : (
                        <CheckCircle2 className="h-3.5 w-3.5 shrink-0 text-[#68766F]" />
                      )}
                      <span className="text-sm font-semibold text-[#17231E]">{n.title}</span>
                    </div>
                    <span className="text-[11px] text-[#68766F]">
                      {new Date(n.created_at).toLocaleString()}
                    </span>
                  </div>
                  <p className="text-xs leading-relaxed text-[#68766F] sm:text-sm">{n.message}</p>
                </div>

                <div className="flex shrink-0 items-center gap-2">
                  {targetUrl && (
                    <Link
                      to={targetUrl}
                      onClick={() => {
                        if (!n.is_read) markReadMutation.mutate(n.id);
                      }}
                      className="rounded-lg border border-[#E5EBE7] px-3 py-1.5 text-xs font-medium text-[#17231E] hover:bg-[#F8FAF9]"
                    >
                      Open
                    </Link>
                  )}
                  {!n.is_read && (
                    <button
                      type="button"
                      onClick={() => markReadMutation.mutate(n.id)}
                      className="inline-flex items-center gap-1 rounded-lg bg-[#E8F1EC] px-3 py-1.5 text-xs font-medium text-[#176B4D] hover:bg-[#176B4D] hover:text-white"
                    >
                      <Check className="h-3.5 w-3.5" />
                      Mark Read
                    </button>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
