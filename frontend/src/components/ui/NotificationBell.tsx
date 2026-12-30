import { useEffect, useRef, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { Bell } from 'lucide-react';
import { useAuthStore } from '@/store/authStore';
import { useNotifications } from '@/hooks/useNotifications';

export function NotificationBell() {
  const [open, setOpen] = useState(false);
  const containerRef = useRef<HTMLDivElement>(null);
  const profile = useAuthStore((s) => s.profile);
  const navigate = useNavigate();
  const { notifications, unreadCount, markRead, markAllRead, isMarkingAll } = useNotifications();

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

  if (!profile?.is_active) return null;

  return (
    <div className="relative" ref={containerRef}>
      <button
        type="button"
        onClick={() => setOpen((prev) => !prev)}
        className="relative rounded-lg p-1.5 text-[#68766F] transition-colors hover:bg-[#F8FAF9] hover:text-[#17231E] focus:outline-none focus-visible:ring-2 focus-visible:ring-[#176B4D]/30"
        aria-label="Notifications"
        aria-expanded={open}
      >
        <Bell className="h-4 w-4" />
        {unreadCount > 0 && (
          <span className="absolute right-0.5 top-0.5 flex h-3.5 min-w-3.5 items-center justify-center rounded-full bg-[#D94B4B] px-1 text-[9px] font-bold text-white">
            {unreadCount > 9 ? '9+' : unreadCount}
          </span>
        )}
      </button>

      {open && (
        <div className="absolute right-0 z-40 mt-2 w-[min(20rem,calc(100vw-2rem))] overflow-hidden rounded-xl border border-[#E5EBE7] bg-white shadow-lg">
          <div className="flex items-center justify-between gap-2 border-b border-[#E5EBE7] px-3.5 py-2">
            <span className="text-xs font-semibold text-[#17231E]">
              Notifications ({unreadCount} unread)
            </span>
            <div className="flex items-center gap-2.5">
              {unreadCount > 0 && (
                <button
                  type="button"
                  disabled={isMarkingAll}
                  onClick={() => markAllRead()}
                  className="text-[11px] font-medium text-[#68766F] hover:text-[#176B4D] disabled:opacity-50"
                >
                  {isMarkingAll ? 'Marking...' : 'Mark all read'}
                </button>
              )}
              <Link
                to="/notifications"
                onClick={() => setOpen(false)}
                className="text-[11px] font-medium text-[#176B4D] hover:underline"
              >
                View all
              </Link>
            </div>
          </div>
          <div className="max-h-72 divide-y divide-[#E5EBE7] overflow-y-auto">
            {notifications.length === 0 ? (
              <p className="px-4 py-5 text-center text-xs text-[#68766F]">
                No notifications yet.
              </p>
            ) : (
              notifications.slice(0, 12).map((n) => (
                <button
                  key={n.id}
                  type="button"
                  onClick={() => {
                    if (!n.is_read) markRead(n.id);
                    setOpen(false);
                    if (n.issue_id) {
                      navigate(
                        profile.role === 'field_worker'
                          ? `/worker/tasks/${n.issue_id}`
                          : profile.role === 'administrator'
                            ? `/admin/issues/${n.issue_id}`
                            : `/issues/${n.issue_id}`,
                      );
                    }
                  }}
                  className={`block w-full px-3.5 py-2.5 text-left hover:bg-[#F8FAF9] ${
                    n.is_read ? 'opacity-70' : 'bg-[#E8F1EC]/35'
                  }`}
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-xs font-semibold text-[#17231E]">{n.title}</span>
                    {!n.is_read && (
                      <span className="h-1.5 w-1.5 shrink-0 rounded-full bg-[#176B4D]" />
                    )}
                  </div>
                  <p className="mt-0.5 line-clamp-2 text-[11px] text-[#68766F]">{n.message}</p>
                  <p className="mt-1 text-[10px] text-[#68766F]">
                    {new Date(n.created_at).toLocaleString()}
                  </p>
                </button>
              ))
            )}
          </div>
        </div>
      )}
    </div>
  );
}
