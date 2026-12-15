import Constants from 'expo-constants';
import { isSupabaseConfigured } from '@/lib/supabase';

export interface EnvVarCheckResult {
  key: string;
  present: boolean;
  valid: boolean;
  preview: string;
}

export interface AuthRuntimeDiagnostics {
  supabaseConfigured: boolean;
  debugFlagFromEnv: boolean;
  vars: EnvVarCheckResult[];
  googleIosUrlScheme: string;
}

function maskPreview(value: string, head = 12, tail = 6): string {
  if (!value) return 'MISSING';
  if (value.length <= head + tail + 3) {
    return `${value.slice(0, Math.min(4, value.length))}…(${value.length} chars)`;
  }
  return `${value.slice(0, head)}…${value.slice(-tail)} (${value.length} chars)`;
}

/**
 * Inspects EAS/Expo build-time inlined `EXPO_PUBLIC_*` variables via static dot-notation
 * so Metro inlines their exact values in production/TestFlight bundles.
 */
export function getAuthRuntimeDiagnostics(): AuthRuntimeDiagnostics {
  const extraAuth = (
    Constants.expoConfig?.extra as
      | {
          auth?: {
            googleWebClientId?: string;
            googleIosClientId?: string;
            googleIosUrlScheme?: string;
          };
        }
      | undefined
  )?.auth;

  const supabaseUrl = (process.env.EXPO_PUBLIC_SUPABASE_URL ?? '').trim();
  const supabaseAnonKey = (process.env.EXPO_PUBLIC_SUPABASE_ANON_KEY ?? '').trim();
  const googleWebClientId = (
    process.env.EXPO_PUBLIC_GOOGLE_WEB_CLIENT_ID ||
    extraAuth?.googleWebClientId ||
    ''
  ).trim();
  const googleIosClientId = (
    process.env.EXPO_PUBLIC_GOOGLE_IOS_CLIENT_ID ||
    extraAuth?.googleIosClientId ||
    ''
  ).trim();
  const googleIosUrlScheme = (
    process.env.EXPO_PUBLIC_GOOGLE_IOS_URL_SCHEME ||
    extraAuth?.googleIosUrlScheme ||
    ''
  ).trim();

  return {
    supabaseConfigured: isSupabaseConfigured,
    debugFlagFromEnv: process.env.EXPO_PUBLIC_DEBUG_AUTH === 'true',
    googleIosUrlScheme: googleIosUrlScheme || 'MISSING',
    vars: [
      {
        key: 'EXPO_PUBLIC_SUPABASE_URL',
        present: Boolean(supabaseUrl),
        valid:
          Boolean(supabaseUrl) &&
          /^https?:\/\//i.test(supabaseUrl) &&
          !supabaseUrl.includes('your-project'),
        preview: supabaseUrl ? supabaseUrl : 'MISSING',
      },
      {
        key: 'EXPO_PUBLIC_SUPABASE_ANON_KEY',
        present: Boolean(supabaseAnonKey),
        valid: Boolean(supabaseAnonKey) && !supabaseAnonKey.includes('your-anon'),
        preview: maskPreview(supabaseAnonKey, 14, 6),
      },
      {
        key: 'EXPO_PUBLIC_GOOGLE_WEB_CLIENT_ID',
        present: Boolean(googleWebClientId),
        valid:
          Boolean(googleWebClientId) &&
          !googleWebClientId.includes('your-web-client-id') &&
          googleWebClientId.endsWith('.apps.googleusercontent.com'),
        preview: maskPreview(googleWebClientId, 16, 26),
      },
      {
        key: 'EXPO_PUBLIC_GOOGLE_IOS_CLIENT_ID',
        present: Boolean(googleIosClientId),
        valid:
          Boolean(googleIosClientId) &&
          !googleIosClientId.includes('your-ios-client-id') &&
          googleIosClientId.endsWith('.apps.googleusercontent.com'),
        preview: maskPreview(googleIosClientId, 16, 26),
      },
    ],
  };
}
