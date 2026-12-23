import { create } from 'zustand';
import type { Profile, UserRole } from '@/types';
import { supabase } from '@/lib/supabase';
import { api } from '@/lib/api';
import { clearAuthCookies, touchLastActive } from '@/lib/cookies';

export function getDashboardPath(role?: UserRole): string {
  if (role === 'administrator') return '/admin';
  if (role === 'field_worker') return '/worker';
  return '/my-reports';
}

interface AuthState {
  profile: Profile | null;
  loading: boolean;
  authInProgress: boolean;
  setProfile: (profile: Profile | null) => void;
  setLoading: (loading: boolean) => void;
  setAuthInProgress: (authInProgress: boolean) => void;
  fetchProfile: () => Promise<void>;
  signOut: () => Promise<void>;
}

export const useAuthStore = create<AuthState>((set) => ({
  profile: null,
  loading: true,
  authInProgress: false,
  setProfile: (profile) => set({ profile, loading: false }),
  setLoading: (loading) => set({ loading }),
  setAuthInProgress: (authInProgress) => set({ authInProgress }),
  fetchProfile: async () => {
    try {
      const { data } = await api.get<Profile>('/auth/me');
      touchLastActive();
      set({ profile: data, loading: false });
    } catch {
      set({ profile: null, loading: false });
    }
  },
  signOut: async () => {
    await supabase.auth.signOut();
    clearAuthCookies();
    set({ profile: null, loading: false });
  },
}));
