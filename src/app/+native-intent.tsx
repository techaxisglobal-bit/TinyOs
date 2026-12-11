import { canonicalizeRoute, resolveSafeHome, routeForRole } from '@/lib/auth/navigation';
import { canAccessRoute } from '@/lib/auth/rbac';
import { useAppStore } from '@/stores/appStore';

/**
 * Normalizes incoming native deep links (`tinyos://...` / `tinyos:///`) before Expo Router matches routes,
 * ensuring empty scheme URLs, Stripe return URLs, and unauthorized cross-role routes never hit Unmatched Route or cross-role screens.
 */
export function redirectSystemPath({ path }: { path: string; initial: boolean }): string {
  const trimmed = (path ?? '').trim();

  if (!trimmed || trimmed === '/' || trimmed === '//' || trimmed === '///' || /^\/?--\/?$/.test(trimmed)) {
    const target = resolveSafeHome();
    return typeof target === 'string' ? target : '/';
  }

  if (trimmed.includes('stripe-redirect')) {
    const target = resolveSafeHome();
    return typeof target === 'string' ? target : '/billing';
  }

  const normalized = trimmed.replace(/^\/+/, '/').replace(/^\/--\//, '/');
  const canonical = canonicalizeRoute(normalized);

  const currentUser = useAppStore.getState().currentUser;
  if (currentUser && !canAccessRoute(currentUser.role, canonical)) {
    const roleHome = routeForRole(currentUser.role);
    return typeof roleHome === 'string' ? roleHome : '/';
  }

  return canonical;
}
