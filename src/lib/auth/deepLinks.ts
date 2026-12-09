import { normalizeInviteCode } from './validation';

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

  // Internal deep links (e.g., tinyos://(parent)/billing or tinyos://child/c1)
  const schemeStripped = trimmed.replace(/^tinyos:\/\//i, '/');
  if (schemeStripped.startsWith('/') && !schemeStripped.startsWith('/(auth)')) {
    return { kind: 'protected-route', route: schemeStripped };
  }

  return null;
}

