import { normalizeInviteCode } from './validation';

/** Maps legacy group sub-routes to their canonical root or role stack paths. */
export function canonicalizeRoute(path: string): string {
  const clean = path.split('#')[0].split('?')[0].replace(/\/+$/, '') || '/';
  const map: Record<string, string> = {
    '/': '/',
    '/reset-password': '/(auth)/reset-password',
    '/verify-email': '/(auth)/verify-email',
    '/forgot-password': '/(auth)/forgot-password',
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

export interface SupabaseUrlAuthParams {
  accessToken?: string;
  refreshToken?: string;
  code?: string;
  tokenHash?: string;
  type?: string;
  error?: string;
  errorCode?: string;
  errorDescription?: string;
}

/** Extracts Supabase Auth tokens, PKCE codes, OTP hashes, or redirect errors from query and hash segments. */
export function extractSupabaseAuthParams(url: string): SupabaseUrlAuthParams | null {
  const trimmed = url.trim();
  const queryStart = trimmed.indexOf('?');
  const hashStart = trimmed.indexOf('#');
  const queryPart =
    queryStart >= 0
      ? trimmed.slice(queryStart + 1, hashStart > queryStart ? hashStart : undefined)
      : '';
  const hashPart = hashStart >= 0 ? trimmed.slice(hashStart + 1) : '';
  const combined = [queryPart, hashPart].filter(Boolean).join('&');
  if (!combined) {
    return null;
  }

  const params = new URLSearchParams(combined);
  const pick = (key: string): string | undefined => {
    const val = params.get(key)?.trim();
    return val ? val : undefined;
  };

  const result: SupabaseUrlAuthParams = {
    accessToken: pick('access_token'),
    refreshToken: pick('refresh_token'),
    code: pick('code'),
    tokenHash: pick('token_hash'),
    type: pick('type'),
    error: pick('error'),
    errorCode: pick('error_code'),
    errorDescription: pick('error_description'),
  };

  const hasAny = Object.values(result).some(Boolean);
  return hasAny ? result : null;
}

export type ParsedTinyOsLink =
  | { kind: 'join'; code: string }
  | { kind: 'reset-password'; tokenHash?: string; authParams?: SupabaseUrlAuthParams }
  | { kind: 'verify-email'; authParams?: SupabaseUrlAuthParams }
  | { kind: 'auth-callback'; code?: string; authParams?: SupabaseUrlAuthParams }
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
    const authParams = extractSupabaseAuthParams(trimmed) ?? undefined;
    const tokenHash = authParams?.tokenHash ?? authParams?.accessToken;
    return {
      kind: 'reset-password',
      ...(tokenHash ? { tokenHash } : {}),
      ...(authParams ? { authParams } : {}),
    };
  }

  if (/verify-email/i.test(trimmed)) {
    const authParams = extractSupabaseAuthParams(trimmed) ?? undefined;
    return {
      kind: 'verify-email',
      ...(authParams ? { authParams } : {}),
    };
  }

  if (/auth\/callback/i.test(trimmed)) {
    const authParams = extractSupabaseAuthParams(trimmed) ?? undefined;
    return {
      kind: 'auth-callback',
      ...(authParams?.code ? { code: authParams.code } : {}),
      ...(authParams ? { authParams } : {}),
    };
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
