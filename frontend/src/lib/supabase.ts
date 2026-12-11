import 'react-native-url-polyfill/auto';

import { createClient } from '@supabase/supabase-js';
import * as SecureStore from 'expo-secure-store';
import { AppState, Platform } from 'react-native';

import { clearSessionStorage } from '@/lib/storage';
import type { Database } from '@/types/database';

const CHUNK_SIZE = 1800;
const SECURE_INDEX_KEY = 'tinyos_secure_store_index_v1';
export const APPLE_AUTH_CODE_KEY = 'tinyos_apple_authorization_code_v1';

const trackedSecureKeys = new Set<string>([APPLE_AUTH_CODE_KEY]);

async function readIndexKeys(): Promise<string[]> {
  if (Platform.OS === 'web') return [];
  try {
    const raw = await SecureStore.getItemAsync(SECURE_INDEX_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed.filter((v): v is string => typeof v === 'string') : [];
  } catch {
    return [];
  }
}

async function trackSecureKey(key: string): Promise<void> {
  trackedSecureKeys.add(key);
  if (Platform.OS === 'web') return;
  try {
    const existing = new Set(await readIndexKeys());
    existing.add(key);
    await SecureStore.setItemAsync(SECURE_INDEX_KEY, JSON.stringify(Array.from(existing)));
  } catch {
    // Ignore secure store index write failures in constrained environments
  }
}

async function getChunkedSecureItem(key: string): Promise<string | null> {
  if (Platform.OS === 'web') {
    try {
      return typeof window !== 'undefined' ? window.sessionStorage.getItem(key) : null;
    } catch {
      return null;
    }
  }
  const chunkMeta = await SecureStore.getItemAsync(`${key}__chunks__`);
  if (!chunkMeta) {
    return SecureStore.getItemAsync(key);
  }
  const count = Number.parseInt(chunkMeta, 10);
  if (Number.isNaN(count) || count <= 0) {
    return null;
  }
  const parts: string[] = [];
  for (let i = 0; i < count; i += 1) {
    const piece = await SecureStore.getItemAsync(`${key}__c_${i}`);
    if (piece === null) return null;
    parts.push(piece);
  }
  return parts.join('');
}

async function deleteChunkedSecureItem(key: string): Promise<void> {
  if (Platform.OS === 'web') {
    try {
      if (typeof window !== 'undefined') {
        window.sessionStorage.removeItem(key);
      }
    } catch {
      // Ignore web storage failure
    }
    return;
  }
  const chunkMeta = await SecureStore.getItemAsync(`${key}__chunks__`).catch(() => null);
  if (chunkMeta) {
    const count = Number.parseInt(chunkMeta, 10);
    if (!Number.isNaN(count) && count > 0) {
      for (let i = 0; i < count; i += 1) {
        await SecureStore.deleteItemAsync(`${key}__c_${i}`).catch(() => {});
      }
    }
    await SecureStore.deleteItemAsync(`${key}__chunks__`).catch(() => {});
  }
  await SecureStore.deleteItemAsync(key).catch(() => {});
}

async function setChunkedSecureItem(key: string, value: string): Promise<void> {
  if (Platform.OS === 'web') {
    try {
      if (typeof window !== 'undefined') {
        window.sessionStorage.setItem(key, value);
      }
    } catch {
      // Ignore web storage failure
    }
    return;
  }
  await trackSecureKey(key);
  await deleteChunkedSecureItem(key);

  if (value.length <= CHUNK_SIZE) {
    await SecureStore.setItemAsync(key, value);
    return;
  }
  const chunks: string[] = [];
  for (let i = 0; i < value.length; i += CHUNK_SIZE) {
    chunks.push(value.slice(i, i + CHUNK_SIZE));
  }
  await SecureStore.setItemAsync(`${key}__chunks__`, String(chunks.length));
  await Promise.all(chunks.map((chunk, i) => SecureStore.setItemAsync(`${key}__c_${i}`, chunk)));
}

export const secureStoreAdapter = {
  getItem: getChunkedSecureItem,
  setItem: setChunkedSecureItem,
  removeItem: deleteChunkedSecureItem,
};

export async function setSecureValue(key: string, value: string): Promise<void> {
  await setChunkedSecureItem(key, value);
}

export async function getSecureValue(key: string): Promise<string | null> {
  return getChunkedSecureItem(key);
}

export async function deleteSecureValue(key: string): Promise<void> {
  await deleteChunkedSecureItem(key);
}

const rawSupabaseUrl = (process.env.EXPO_PUBLIC_SUPABASE_URL ?? '').trim();
const rawSupabaseAnonKey = (process.env.EXPO_PUBLIC_SUPABASE_ANON_KEY ?? '').trim();

export const isSupabaseConfigured = Boolean(
  rawSupabaseUrl &&
    rawSupabaseAnonKey &&
    /^https?:\/\//i.test(rawSupabaseUrl) &&
    !rawSupabaseUrl.includes('your-project') &&
    !rawSupabaseUrl.includes('unconfigured')
);

if (__DEV__ && !process.env.JEST_WORKER_ID && !isSupabaseConfigured) {
  console.error(
    '[TinyOs Auth] Supabase environment variables are missing or invalid. Check EXPO_PUBLIC_SUPABASE_URL and EXPO_PUBLIC_SUPABASE_ANON_KEY in .env or EAS secrets.'
  );
}

const clientUrl = isSupabaseConfigured ? rawSupabaseUrl : 'https://unconfigured.tinyos.invalid';
const clientAnonKey = isSupabaseConfigured ? rawSupabaseAnonKey : 'unconfigured-anon-key';

export const supabase = createClient<Database>(clientUrl, clientAnonKey, {
  auth: {
    storage: secureStoreAdapter,
    autoRefreshToken: !process.env.JEST_WORKER_ID,
    persistSession: !process.env.JEST_WORKER_ID,
    detectSessionInUrl: false,
  },
});

let appStateListenerBound = false;

/** Keeps Supabase token auto-refresh active in the foreground and paused in the background. */
export function bindSupabaseAppStateAutoRefresh(): void {
  if (appStateListenerBound || Platform.OS === 'web' || process.env.JEST_WORKER_ID) {
    return;
  }
  appStateListenerBound = true;
  if (AppState.currentState === 'active') {
    supabase.auth.startAutoRefresh();
  }
  AppState.addEventListener('change', (nextState) => {
    if (nextState === 'active') {
      supabase.auth.startAutoRefresh();
    } else {
      supabase.auth.stopAutoRefresh();
    }
  });
}

bindSupabaseAppStateAutoRefresh();

function resolveSupabaseAuthStorageKey(): string | null {
  try {
    const parsed = new URL(clientUrl);
    const projectRef = parsed.hostname.split('.')[0];
    return projectRef ? `sb-${projectRef}-auth-token` : null;
  } catch {
    return null;
  }
}

/** Clears Supabase SecureStore session tokens, Apple auth code, and non-sensitive cached session storage. */
export async function clearSecureSessionTokens(): Promise<void> {
  const keys = new Set<string>([
    ...trackedSecureKeys,
    ...(await readIndexKeys()),
    APPLE_AUTH_CODE_KEY,
  ]);
  const authKey = resolveSupabaseAuthStorageKey();
  if (authKey) {
    keys.add(authKey);
    keys.add(`${authKey}-code-verifier`);
  }

  for (const key of keys) {
    await deleteChunkedSecureItem(key).catch(() => {});
  }
  trackedSecureKeys.clear();

  if (Platform.OS !== 'web') {
    await SecureStore.deleteItemAsync(SECURE_INDEX_KEY).catch(() => {});
  }
  clearSessionStorage();
}
