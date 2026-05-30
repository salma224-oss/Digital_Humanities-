/**
 * Auth Store - Global authentication state (Zustand)
 * 
 * Features:
 * - Persistent auth state across page reloads
 * - Automatic token refresh on app startup
 * - Role-based access helpers
 * - Refresh token storage
 */

import { create } from 'zustand';
import { persist } from 'zustand/middleware';
import type { AuthUser, PlatformMode } from '@/types';

interface AuthState {
  // State
  user: AuthUser | null;
  token: string | null;
  refreshToken: string | null;
  isAuthenticated: boolean;
  isLoading: boolean;
  isInitialized: boolean;
  error: string | null;

  // Actions
  setAuth: (user: AuthUser, token: string, refreshToken?: string) => void;
  setUser: (user: AuthUser) => void;
  setToken: (token: string) => void;
  setLoading: (isLoading: boolean) => void;
  setError: (error: string | null) => void;
  setInitialized: (initialized: boolean) => void;
  logout: () => void;
  clearError: () => void;

  // Role helpers
  isProfessor: () => boolean;
  isStudent: () => boolean;
  isExplorer: () => boolean;
  isAdmin: () => boolean;
  hasRole: (...roles: string[]) => boolean;
  getPreferredMode: () => PlatformMode;
  getDefaultRoute: () => string;
}

const initialState = {
  user: null,
  token: null,
  refreshToken: null,
  isAuthenticated: false,
  isLoading: false,
  isInitialized: false,
  error: null,
};

export const useAuthStore = create<AuthState>()(
  persist(
    (set, get) => ({
      ...initialState,

      setAuth: (user, token, refreshToken) =>
        set({
          user,
          token,
          refreshToken: refreshToken || get().refreshToken,
          isAuthenticated: true,
          isInitialized: true,
          error: null,
        }),

      setUser: (user) => set({ user }),

      setToken: (token) => set({ token }),

      setLoading: (isLoading) => set({ isLoading }),

      setError: (error) => set({ error }),

      setInitialized: (initialized) => set({ isInitialized: initialized }),

      logout: () =>
        set({
          ...initialState,
          isInitialized: true, // Keep initialized so we don't re-check
        }),

      clearError: () => set({ error: null }),

      // ─── Role helpers ──────────────────────────────
      isProfessor: () => get().user?.role === 'professor',
      isStudent: () => get().user?.role === 'student',
      isExplorer: () => get().user?.role === 'explorer',
      isAdmin: () => get().user?.role === 'admin',

      hasRole: (...roles) => {
        const currentRole = get().user?.role;
        return currentRole ? roles.includes(currentRole) : false;
      },

      getPreferredMode: () => {
        const user = get().user;
        if (!user) return 'explorer';
        return user.preferredMode || 'explorer';
      },

      getDefaultRoute: () => {
        const user = get().user;
        if (!user) return '/auth';

        switch (user.role) {
          case 'professor':
          case 'student':
            return user.preferredMode === 'classroom' ? '/classroom' : '/explorer';
          case 'admin':
            return '/classroom';
          case 'explorer':
          default:
            return '/explorer';
        }
      },
    }),
    {
      name: 'temporal-atlas-auth',
      partialize: (state) => ({
        user: state.user,
        token: state.token,
        refreshToken: state.refreshToken,
        isAuthenticated: state.isAuthenticated,
      }),
    }
  )
);

// ─── Selectors ────────────────────────────────────────────────────
export const selectIsAuthenticated = (state: AuthState) => state.isAuthenticated;
export const selectUser = (state: AuthState) => state.user;
export const selectToken = (state: AuthState) => state.token;
export const selectIsInitialized = (state: AuthState) => state.isInitialized;
export const selectUserRole = (state: AuthState) => state.user?.role ?? null;
