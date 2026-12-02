import { create } from 'zustand';
import type { Profile } from '@/types';
import { supabase } from '@/lib/supabase';
import { api } from '@/lib/api';
import { clearAuthCookies, touchLastActive } from '@/lib/cookies';

interface AuthState {
  profile: Profile | null;
  loading: boolean;
  setProfile: (profile: Profile | null) => void;
  setLoading: (loading: boolean) => void;
  fetchProfile: () => Promise<void>;
  signOut: () => Promise<void>;
}

export const useAuthStore = create<AuthState>((set) => ({
  profile: null,
  loading: true,
  setProfile: (profile) => set({ profile }),
  setLoading: (loading) => set({ loading }),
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
    set({ profile: null });
  },
}));
