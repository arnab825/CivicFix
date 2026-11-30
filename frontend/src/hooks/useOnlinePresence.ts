import { useEffect, useRef, useState } from 'react';
import type { RealtimeChannel } from '@supabase/supabase-js';
import { isSupabaseConfigured, supabase } from '@/lib/supabase';
import { useAuthStore } from '@/store/authStore';

const CHANNEL_NAME = 'online-users';

/**
 * Tracks the current user's browser visibility via Supabase Realtime Presence
 * and returns the set of currently online user IDs.
 *
 * Safe to call from multiple components — reuses the same channel singleton
 * to avoid the "cannot add presence callbacks after subscribe()" error.
 */
export function useOnlinePresence(): Set<string> {
  const { profile } = useAuthStore();
  const [onlineIds, setOnlineIds] = useState<Set<string>>(new Set());
  const channelRef = useRef<RealtimeChannel | null>(null);

  useEffect(() => {
    if (!isSupabaseConfigured || !profile) return;

    // Reuse an existing subscribed channel instead of creating a duplicate
    const existing = supabase.getChannels().find((c) => c.topic === `realtime:${CHANNEL_NAME}`);
    const isNew = !existing;
    const channel: RealtimeChannel = existing ?? supabase.channel(CHANNEL_NAME, {
      config: { presence: { key: profile.id } },
    });

    channelRef.current = channel;

    const syncPresence = () => {
      setOnlineIds(new Set(Object.keys(channel.presenceState())));
    };

    if (isNew) {
      channel
        .on('presence', { event: 'sync' }, syncPresence)
        .subscribe(async (status) => {
          if (status === 'SUBSCRIBED' && document.visibilityState === 'visible') {
            await channel.track({ user_id: profile.id });
          }
        });
    } else {
      // Channel already subscribed — sync state and re-track if visible
      syncPresence();
      if (document.visibilityState === 'visible') {
        void channel.track({ user_id: profile.id });
      }
    }

    const handleVisibility = async () => {
      const ch = channelRef.current;
      if (!ch) return;
      if (document.visibilityState === 'visible') {
        await ch.track({ user_id: profile.id });
      } else {
        await ch.untrack();
      }
    };

    const handleUnload = () => void channelRef.current?.untrack();

    document.addEventListener('visibilitychange', handleVisibility);
    window.addEventListener('beforeunload', handleUnload);
    window.addEventListener('pagehide', handleUnload);

    return () => {
      document.removeEventListener('visibilitychange', handleVisibility);
      window.removeEventListener('beforeunload', handleUnload);
      window.removeEventListener('pagehide', handleUnload);
      // Don't destroy the channel on component unmount — AppLayout and
      // AdminUsersPage both use it simultaneously. Cleaned up on sign-out.
    };
  }, [profile]);

  return onlineIds;
}
