import { router, type Href } from 'expo-router';

import type { UserRole } from '@/lib/types/domain';
import { useAuthStore } from '@/stores/authStore';

export function routeForRole(role: UserRole): Href {
  if (role === 'director') return '/(director)/pulse';
  if (role === 'teacher') return '/(teacher)/room';
  return '/(parent)/today';
}

/** Routes after successful authentication, honoring any preserved deep link first. */
export function navigatePostAuth(role: UserRole) {
  const pendingDeepLink = useAuthStore.getState().consumePendingDeepLink();
  if (pendingDeepLink && !pendingDeepLink.startsWith('/(auth)')) {
    router.replace(pendingDeepLink as Href);
    return;
  }
  router.replace(routeForRole(role));
}

