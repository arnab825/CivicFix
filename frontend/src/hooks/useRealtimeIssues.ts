import { useEffect } from 'react';
import { useQueryClient } from '@tanstack/react-query';
import { isSupabaseConfigured, supabase } from '@/lib/supabase';

/**
 * Subscribes to Supabase Realtime changes on the `issues` table
 * and invalidates issue & analytics queries automatically.
 */
export function useRealtimeIssues() {
  const queryClient = useQueryClient();

  useEffect(() => {
    if (!isSupabaseConfigured) return;

    const channel = supabase
      .channel('realtime-issues')
      .on(
        'postgres_changes',
        { event: '*', schema: 'public', table: 'issues' },
        () => {
          queryClient.invalidateQueries({ queryKey: ['public-issues'] });
          queryClient.invalidateQueries({ queryKey: ['analytics-summary'] });
          queryClient.invalidateQueries({ queryKey: ['my-issues'] });
          queryClient.invalidateQueries({ queryKey: ['admin-issues'] });
        }
      )
      .subscribe();

    return () => {
      supabase.removeChannel(channel);
    };
  }, [queryClient]);
}
