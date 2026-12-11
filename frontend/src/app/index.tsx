import { Redirect } from 'expo-router';
import React from 'react';

import { routeForRole } from '@/lib/auth/navigation';
import { useAppStore } from '@/stores/appStore';
import { useAuthStore } from '@/stores/authStore';

export default function IndexRedirect() {
  const currentUser = useAppStore((s) => s.currentUser);
  const authStatus = useAuthStore((s) => s.status);
  const initialized = useAuthStore((s) => s.initialized);

  if (!initialized) {
    return null;
  }

  if (authStatus === 'verify_email') {
    return <Redirect href="/(auth)/verify-email" />;
  }
  if (authStatus === 'complete_profile') {
    return <Redirect href="/(auth)/complete-profile" />;
  }
  if (authStatus === 'mfa_required') {
    return <Redirect href="/(auth)/mfa-verify" />;
  }
  if (authStatus === 'role_picker') {
    return <Redirect href="/(auth)/role-picker" />;
  }
  if (!currentUser) {
    return <Redirect href={authStatus === 'signed_out' ? '/(auth)/signed-out' : '/(auth)/welcome'} />;
  }
  if (!currentUser.consentSignedAt) {
    return <Redirect href="/(auth)/onboarding" />;
  }
  return <Redirect href={routeForRole(currentUser.role)} />;
}
