import type { Session } from '@supabase/supabase-js';
import React, { createContext, useCallback, useContext, useEffect } from 'react';
import { router } from 'expo-router';

import { isSupabaseConfigured, supabase } from '@/lib/supabase';
import type { AppUser, AuthProviderId, UserRole } from '@/lib/types/domain';
import { useAppStore } from '@/stores/appStore';
import { type AuthStatus, useAuthStore } from '@/stores/authStore';

export interface AuthContextValue {
  session: Session | null;
  user: AppUser | null;
  profile: AppUser | null;
  role: UserRole | null;
  status: AuthStatus;
  initialized: boolean;
  loading: boolean;
  linkedProviders: AuthProviderId[];
  signUpWithEmail: ReturnType<typeof useAuthStore.getState>['signUpWithEmail'];
  verifyEmailOtp: ReturnType<typeof useAuthStore.getState>['verifyEmailOtp'];
  resendOtp: ReturnType<typeof useAuthStore.getState>['resendOtp'];
  resendVerification: () => Promise<{ ok: boolean; error?: string }>;
  signInWithEmail: ReturnType<typeof useAuthStore.getState>['signInWithPassword'];
  signInWithGoogle: () => Promise<
    | { ok: true; next: AuthStatus }
    | { ok: false; canceled: true }
    | { ok: false; canceled?: false; error: string }
  >;
  signInWithApple: () => Promise<
    | { ok: true; next: AuthStatus }
    | { ok: false; canceled: true }
    | { ok: false; canceled?: false; error: string }
  >;
  requestPasswordReset: ReturnType<typeof useAuthStore.getState>['requestPasswordReset'];
  resetPassword: ReturnType<typeof useAuthStore.getState>['requestPasswordReset'];
  verifyRecoveryOtp: ReturnType<typeof useAuthStore.getState>['verifyRecoveryOtp'];
  updatePassword: ReturnType<typeof useAuthStore.getState>['updatePassword'];
  signOut: ReturnType<typeof useAuthStore.getState>['signOut'];
  deleteAccount: ReturnType<typeof useAuthStore.getState>['deleteAccount'];
}

const AuthContext = createContext<AuthContextValue | null>(null);

/**
 * Root AuthProvider managing cold-start session hydration, Supabase auth state changes,
 * and unified email/OTP/Google/Apple actions.
 */
export function AuthProvider({ children }: { children: React.ReactNode }) {
  const session = useAuthStore((s) => s.session);
  const currentUser = useAppStore((s) => s.currentUser);
  const pendingUser = useAuthStore((s) => s.pendingUser);
  const status = useAuthStore((s) => s.status);
  const initialized = useAuthStore((s) => s.initialized);
  const loading = useAuthStore((s) => s.loading);
  const linkedProviders = useAuthStore((s) => s.linkedProviders);
  const bootstrapSession = useAuthStore((s) => s.bootstrapSession);
  const setSession = useAuthStore((s) => s.setSession);
  const signUpWithEmail = useAuthStore((s) => s.signUpWithEmail);
  const verifyEmailOtp = useAuthStore((s) => s.verifyEmailOtp);
  const resendOtp = useAuthStore((s) => s.resendOtp);
  const signInWithPassword = useAuthStore((s) => s.signInWithPassword);
  const signInWithOAuth = useAuthStore((s) => s.signInWithOAuth);
  const requestPasswordReset = useAuthStore((s) => s.requestPasswordReset);
  const verifyRecoveryOtp = useAuthStore((s) => s.verifyRecoveryOtp);
  const updatePassword = useAuthStore((s) => s.updatePassword);
  const signOut = useAuthStore((s) => s.signOut);
  const deleteAccount = useAuthStore((s) => s.deleteAccount);

  useEffect(() => {
    bootstrapSession().catch(() => {});
  }, [bootstrapSession]);

  useEffect(() => {
    if (!isSupabaseConfigured) return;
    const { data } = supabase.auth.onAuthStateChange((event, nextSession) => {
      setSession(nextSession);

      if (event === 'PASSWORD_RECOVERY') {
        router.replace('/(auth)/reset-password');
        return;
      }

      if (event === 'SIGNED_OUT') {
        const authState = useAuthStore.getState();
        if (authState.isSigningOut) {
          return;
        }
        if (
          useAppStore.getState().currentUser ||
          authState.status === 'complete_profile' ||
          authState.status === 'verify_email' ||
          authState.status === 'profile_error' ||
          authState.status === 'mfa_required' ||
          authState.status === 'role_picker'
        ) {
          authState.signOut('expired').catch(() => {});
        }
        return;
      }

      if (event === 'TOKEN_REFRESHED' && !nextSession && useAppStore.getState().currentUser) {
        const authState = useAuthStore.getState();
        if (!authState.isSigningOut) {
          authState.signOut('expired').catch(() => {});
        }
      }
    });
    return () => data.subscription.unsubscribe();
  }, [setSession]);

  const signInWithGoogle = useCallback(() => signInWithOAuth('google'), [signInWithOAuth]);
  const signInWithApple = useCallback(() => signInWithOAuth('apple'), [signInWithOAuth]);
  const resendVerification = useCallback(() => resendOtp(), [resendOtp]);

  const profile = currentUser ?? pendingUser;
  const role: UserRole | null = currentUser?.role ?? null;

  const value: AuthContextValue = {
    session,
    user: profile,
    profile,
    role,
    status,
    initialized,
    loading,
    linkedProviders,
    signUpWithEmail,
    verifyEmailOtp,
    resendOtp,
    resendVerification,
    signInWithEmail: signInWithPassword,
    signInWithGoogle,
    signInWithApple,
    requestPasswordReset,
    resetPassword: requestPasswordReset,
    verifyRecoveryOtp,
    updatePassword,
    signOut,
    deleteAccount,
  };

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

/** Exposes auth session, user/profile, role, loading state, and all real Supabase auth methods. */
export function useAuth(): AuthContextValue {
  const ctx = useContext(AuthContext);
  const session = useAuthStore((s) => s.session);
  const currentUser = useAppStore((s) => s.currentUser);
  const pendingUser = useAuthStore((s) => s.pendingUser);
  const status = useAuthStore((s) => s.status);
  const initialized = useAuthStore((s) => s.initialized);
  const loading = useAuthStore((s) => s.loading);
  const linkedProviders = useAuthStore((s) => s.linkedProviders);
  const signUpWithEmail = useAuthStore((s) => s.signUpWithEmail);
  const verifyEmailOtp = useAuthStore((s) => s.verifyEmailOtp);
  const resendOtp = useAuthStore((s) => s.resendOtp);
  const signInWithPassword = useAuthStore((s) => s.signInWithPassword);
  const signInWithOAuth = useAuthStore((s) => s.signInWithOAuth);
  const requestPasswordReset = useAuthStore((s) => s.requestPasswordReset);
  const verifyRecoveryOtp = useAuthStore((s) => s.verifyRecoveryOtp);
  const updatePassword = useAuthStore((s) => s.updatePassword);
  const signOut = useAuthStore((s) => s.signOut);
  const deleteAccount = useAuthStore((s) => s.deleteAccount);

  const signInWithGoogle = useCallback(() => signInWithOAuth('google'), [signInWithOAuth]);
  const signInWithApple = useCallback(() => signInWithOAuth('apple'), [signInWithOAuth]);
  const resendVerification = useCallback(() => resendOtp(), [resendOtp]);

  if (ctx) {
    return ctx;
  }

  const profile = currentUser ?? pendingUser;
  return {
    session,
    user: profile,
    profile,
    role: currentUser?.role ?? null,
    status,
    initialized,
    loading,
    linkedProviders,
    signUpWithEmail,
    verifyEmailOtp,
    resendOtp,
    resendVerification,
    signInWithEmail: signInWithPassword,
    signInWithGoogle,
    signInWithApple,
    requestPasswordReset,
    resetPassword: requestPasswordReset,
    verifyRecoveryOtp,
    updatePassword,
    signOut,
    deleteAccount,
  };
}
