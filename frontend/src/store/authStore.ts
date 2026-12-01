import { create } from 'zustand';
import type { Profile, UserRole } from '@/types';
import { supabase } from '@/lib/supabase';
import { api } from '@/lib/api';
import { clearAuthCookies, touchLastActive } from '@/lib/cookies';

interface AuthState {
  profile: Profile | null;
  loading: boolean;
  demoRole: UserRole | null;
  setProfile: (profile: Profile | null) => void;
  setLoading: (loading: boolean) => void;
  setDemoRole: (role: UserRole | null) => void;
  fetchProfile: () => Promise<void>;
  signOut: () => Promise<void>;
}

export const useAuthStore = create<AuthState>((set) => ({
  profile: null,
  loading: true,
  demoRole: null,
  setProfile: (profile) => set({ profile }),
  setLoading: (loading) => set({ loading }),
  setDemoRole: (role) => {
    if (!role) {
      set({ demoRole: null, profile: null });
      return;
    }
    const demoProfiles: Record<UserRole, Profile> = {
      citizen: {
        id: '11111111-1111-1111-1111-111111111111',
        email: 'citizen@civicfix.demo',
        full_name: 'Alex Rivera (Demo Citizen)',
        role: 'citizen',
        is_active: true,
        created_at: new Date().toISOString(),
      },
      administrator: {
        id: '22222222-2222-2222-2222-222222222222',
        email: 'admin@civicfix.demo',
        full_name: 'Morgan Chen (Demo Admin)',
        role: 'administrator',
        is_active: true,
        created_at: new Date().toISOString(),
      },
      field_worker: {
        id: '33333333-3333-3333-3333-333333333333',
        email: 'worker@civicfix.demo',
        full_name: 'Samira Patel (Demo Worker)',
        role: 'field_worker',
        is_active: true,
        created_at: new Date().toISOString(),
      },
    };
    set({ demoRole: role, profile: demoProfiles[role], loading: false });
  },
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
    set({ profile: null, demoRole: null });
  },
}));
