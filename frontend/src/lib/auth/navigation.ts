import { router, type Href } from 'expo-router';

import type { UserRole } from '@/lib/types/domain';
import { useAppStore } from '@/stores/appStore';
import { useAuthStore } from '@/stores/authStore';

import { canonicalizeRoute } from './deepLinks';
import { canAccessPendingDeepLink } from './rbac';
import { getHomeHrefForRole, normalizeRole, ROLE_HOME_ROUTE } from './roles';

export { canonicalizeRoute };

/** Canonical home route for each authenticated role. */
export function routeForRole(role: UserRole | string): Href {
  return getHomeHrefForRole(role) ?? ROLE_HOME_ROUTE.parent;
}

/** Resolves the safe fallback destination for the current session state. */
export function resolveSafeHome(): Href {
  const currentUser = useAppStore.getState().currentUser;
  const authStatus = useAuthStore.getState().status;

  if (!currentUser) {
    if (authStatus === 'verify_email') return '/(auth)/verify-email';
    if (authStatus === 'complete_profile') return '/(auth)/complete-profile';
    if (authStatus === 'mfa_required') return '/(auth)/mfa-verify';
    if (authStatus === 'role_picker') return '/(auth)/role-picker';
    return authStatus === 'signed_out' ? '/(auth)/signed-out' : '/(auth)/welcome';
  }
  const normalized = normalizeRole(currentUser.role);
  if (!normalized) {
    return '/(auth)/welcome';
  }
  return routeForRole(normalized);
}

/**
 * Safely navigates back if stack history exists; otherwise replaces with the user's role home
 * (or welcome/sign-in when signed out) so Back never reaches an unmatched `tinyos:///` route.
 */
export function safeBack(fallbackHref?: Href) {
  if (router.canGoBack()) {
    router.back();
    return;
  }
  router.replace(fallbackHref ?? resolveSafeHome());
}

/** Routes after successful authentication, validating any pending deep link against `role`. */
export function navigatePostAuth(role: UserRole) {
  const pendingDeepLink = useAuthStore.getState().consumePendingDeepLink();
  const normalizedPending = pendingDeepLink ? canonicalizeRoute(pendingDeepLink) : null;
  const target =
    normalizedPending && canAccessPendingDeepLink(role, normalizedPending)
      ? (normalizedPending as Href)
      : routeForRole(role);

  if (router.canDismiss()) {
    router.dismissAll();
  }
  router.replace(target);
}
