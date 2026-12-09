import { Redirect, useLocalSearchParams } from 'expo-router';
import React from 'react';

import { normalizeInviteCode } from '@/lib/auth/validation';

export default function DeepLinkJoinRedirect() {
  const { code } = useLocalSearchParams<{ code?: string }>();
  const normalized = code ? normalizeInviteCode(String(code)) : '';
  return (
    <Redirect
      href={{
        pathname: '/(auth)/invite',
        params: normalized ? { code: normalized } : undefined,
      }}
    />
  );
}

