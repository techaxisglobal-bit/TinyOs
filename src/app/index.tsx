import { Redirect } from 'expo-router';
import React from 'react';

import { routeForRole } from '@/lib/auth/navigation';
import { useAppStore } from '@/stores/appStore';
import { useAuthStore } from '@/stores/authStore';

export default function EntryIndex() {
  const currentUser = useAppStore((s) => s.currentUser);
  const authStatus = useAuthStore((s) => s.status);

  if (authStatus === 'signed_out') {
    return <Redirect href="/(auth)/signed-out" />;
  }

  if (authStatus === 'verify_email') {
    return <Redirect href="/(auth)/verify-email" />;
  }

  if (authStatus === 'mfa_required') {
    return <Redirect href="/(auth)/mfa-verify" />;
  }

  if (authStatus === 'role_picker') {
    return <Redirect href="/(auth)/role-picker" />;
  }

  if (!currentUser) {
    return <Redirect href="/(auth)/welcome" />;
  }

  if (!currentUser.consentSignedAt) {
    return <Redirect href="/(auth)/onboarding" />;
  }

  return <Redirect href={routeForRole(currentUser.role)} />;
}
