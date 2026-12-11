import { normalizeInviteCode } from './validation';

/** Maps legacy group sub-routes to their canonical root or role stack paths. */
export function canonicalizeRoute(path: string): string {
  const clean = path.split('?')[0].replace(/\/+$/, '') || '/';
  const map: Record<string, string> = {
    '/': '/',
    '/(parent)': '/(parent)/today',
    '/(parent)/calendar': '/calendar',
    '/(parent)/gallery': '/gallery',
    '/(parent)/billing': '/billing',
    '/(teacher)': '/(teacher)/room',
    '/(center)': '/(center)/pulse',
    '/(director)': '/(center)/pulse',
    '/(director)/pulse': '/(center)/pulse',
    '/(director)/users': '/(center)/users',
    '/(director)/classes': '/(center)/classes',
    '/(director)/analytics': '/(center)/analytics',
    '/(director)/more': '/(center)/more',
    '/(director)/attendance': '/attendance',
    '/(director)/billing': '/director-billing',
    '/(director)/messages': '/director-messages',
    '/(center)/attendance': '/attendance',
    '/(center)/billing': '/director-billing',
    '/(center)/messages': '/director-messages',
    '/(auth)': '/(auth)/welcome',
  };
  return map[clean] ?? path;
}

export type ParsedTinyOsLink =
  | { kind: 'join'; code: string }
  | { kind: 'reset-password'; tokenHash?: string }
  | { kind: 'verify-email' }
  | { kind: 'auth-callback'; code?: string }
  | { kind: 'protected-route'; route: string };

/** Parses incoming `tinyos://` and universal URLs into structured auth or route targets. */
export function parseTinyOsUrl(url: string | null | undefined): ParsedTinyOsLink | null {
  if (!url) return null;
  const trimmed = url.trim();
  if (!trimmed) return null;

  // Ignore bare scheme roots (`tinyos://`, `tinyos:///`) and Stripe/system return redirects
  if (/^tinyos:\/\/\/?$/i.test(trimmed) || /^tinyos:\/\/stripe-redirect/i.test(trimmed)) {
    return null;
  }

  const joinMatch = trimmed.match(/(?:tinyos:\/\/|https?:\/\/[^/]+\/)join\/([^/?#\s]+)/i);
  if (joinMatch?.[1]) {
    return { kind: 'join', code: normalizeInviteCode(joinMatch[1]) };
  }

  if (/reset-password/i.test(trimmed)) {
    const tokenMatch = trimmed.match(/[?#&](?:token_hash|access_token)=([^&#]+)/i);
    return { kind: 'reset-password', tokenHash: tokenMatch?.[1] };
  }

  if (/verify-email/i.test(trimmed)) {
    return { kind: 'verify-email' };
  }

  if (/auth\/callback/i.test(trimmed)) {
    const codeMatch = trimmed.match(/[?&]code=([^&#]+)/i);
    return { kind: 'auth-callback', code: codeMatch?.[1] };
  }

  // Strip scheme (and Expo dev `--/` prefix if present); keep raw normalized path for validation compatibility
  const withoutScheme = trimmed
    .replace(/^tinyos:\/\/(?:--\/)?/i, '/')
    .replace(/^\/+/, '/');
  const canonical = canonicalizeRoute(withoutScheme);

  if (canonical && canonical !== '/' && !withoutScheme.startsWith('/(auth)')) {
    return { kind: 'protected-route', route: withoutScheme };
  }

  return null;
}
