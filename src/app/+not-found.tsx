import { Redirect } from 'expo-router';

import { resolveSafeHome } from '@/lib/auth/navigation';

/**
 * Fallback route replacing Expo Router's default "Unmatched Route" page:
 * automatically redirects to the user's role home (or welcome/sign-in when signed out).
 */
export default function NotFoundScreen() {
  return <Redirect href={resolveSafeHome()} />;
}
