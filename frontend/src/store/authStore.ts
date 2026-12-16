import { create } from 'zustand';
import type { ExplanationLevel, LanguageMode } from '@codedrishti/shared';

export interface AuthUser {
  id: string;
  name: string;
  email: string;
  avatarUrl?: string | null;
  preferredLevel: ExplanationLevel;
  preferredLangMode: LanguageMode;
  githubUsername?: string | null;
}

interface AuthState {
  user: AuthUser | null;
  accessToken: string | null;
  initialized: boolean;
  setSession: (user: AuthUser, accessToken: string) => void;
  setUser: (user: AuthUser) => void;
  clearSession: () => void;
  setInitialized: (val: boolean) => void;
}

export const useAuthStore = create<AuthState>((set) => ({
  user: null,
  accessToken: null,
  initialized: false,
  setSession: (user, accessToken) => set({ user, accessToken, initialized: true }),
  setUser: (user) => set({ user }),
  clearSession: () => set({ user: null, accessToken: null, initialized: true }),
  setInitialized: (initialized) => set({ initialized }),
}));
