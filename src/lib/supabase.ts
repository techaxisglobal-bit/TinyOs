import { createClient } from '@supabase/supabase-js';
import * as SecureStore from 'expo-secure-store';
import { Platform } from 'react-native';

const supabaseUrl = process.env.EXPO_PUBLIC_SUPABASE_URL ?? '';
const supabaseAnonKey = process.env.EXPO_PUBLIC_SUPABASE_ANON_KEY ?? '';

export const isSupabaseConfigured =
  Boolean(supabaseUrl) &&
  Boolean(supabaseAnonKey) &&
  !supabaseUrl.includes('your-project-ref');

const CHUNK_SIZE = 1800; // Stay safely under iOS SecureStore 2048-byte limit per key
const CHUNK_COUNT_SUFFIX = '__chunks';

async function readSecureChunked(key: string): Promise<string | null> {
  const countStr = await SecureStore.getItemAsync(`${key}${CHUNK_COUNT_SUFFIX}`);
  if (!countStr) {
    return await SecureStore.getItemAsync(key);
  }
  const count = Number(countStr);
  if (!Number.isFinite(count) || count <= 0) return null;
  const parts: string[] = [];
  for (let i = 0; i < count; i++) {
    const part = await SecureStore.getItemAsync(`${key}__${i}`);
    if (part === null) return null;
    parts.push(part);
  }
  return parts.join('');
}

async function deleteSecureChunked(key: string): Promise<void> {
  const countStr = await SecureStore.getItemAsync(`${key}${CHUNK_COUNT_SUFFIX}`);
  if (countStr) {
    const count = Number(countStr);
    if (Number.isFinite(count) && count > 0) {
      await Promise.all(
        Array.from({ length: count }, (_, i) => SecureStore.deleteItemAsync(`${key}__${i}`))
      );
    }
    await SecureStore.deleteItemAsync(`${key}${CHUNK_COUNT_SUFFIX}`);
  }
  await SecureStore.deleteItemAsync(key);
}

async function writeSecureChunked(key: string, value: string): Promise<void> {
  await deleteSecureChunked(key);
  if (value.length <= CHUNK_SIZE) {
    await SecureStore.setItemAsync(key, value);
    return;
  }
  const chunks: string[] = [];
  for (let offset = 0; offset < value.length; offset += CHUNK_SIZE) {
    chunks.push(value.slice(offset, offset + CHUNK_SIZE));
  }
  await Promise.all(chunks.map((chunk, i) => SecureStore.setItemAsync(`${key}__${i}`, chunk)));
  await SecureStore.setItemAsync(`${key}${CHUNK_COUNT_SUFFIX}`, String(chunks.length));
}

const secureStoreAdapter = {
  getItem: async (key: string): Promise<string | null> => {
    if (Platform.OS === 'web') {
      try {
        return window.localStorage.getItem(key);
      } catch {
        return null;
      }
    }
    try {
      return await readSecureChunked(key);
    } catch {
      return null;
    }
  },
  setItem: async (key: string, value: string): Promise<void> => {
    if (Platform.OS === 'web') {
      try {
        window.localStorage.setItem(key, value);
      } catch {
        // noop
      }
      return;
    }
    try {
      await writeSecureChunked(key, value);
    } catch {
      // noop
    }
  },
  removeItem: async (key: string): Promise<void> => {
    if (Platform.OS === 'web') {
      try {
        window.localStorage.removeItem(key);
      } catch {
        // noop
      }
      return;
    }
    try {
      await deleteSecureChunked(key);
    } catch {
      // noop
    }
  },
};

export const supabase = createClient(
  isSupabaseConfigured ? supabaseUrl : 'https://demo.tinyos.local',
  isSupabaseConfigured ? supabaseAnonKey : 'demo-anon-key',
  {
    auth: {
      storage: secureStoreAdapter,
      autoRefreshToken: isSupabaseConfigured,
      persistSession: isSupabaseConfigured,
      detectSessionInUrl: false,
    },
  }
);

/** Removes any persisted Supabase auth token chunks & local PIN tokens from SecureStore on logout. */
export async function clearSecureSessionTokens(): Promise<void> {
  if (Platform.OS === 'web') {
    try {
      if (isSupabaseConfigured && supabaseUrl) {
        const ref = new URL(supabaseUrl).hostname.split('.')[0];
        window.localStorage.removeItem(`sb-${ref}-auth-token`);
      }
    } catch {
      // noop
    }
    return;
  }

  const removals: Promise<void>[] = [
    deleteSecureChunked('tinyos_kiosk_pin').catch(() => {}),
  ];
  if (isSupabaseConfigured && supabaseUrl) {
    try {
      const ref = new URL(supabaseUrl).hostname.split('.')[0];
      removals.push(deleteSecureChunked(`sb-${ref}-auth-token`).catch(() => {}));
    } catch {
      // noop
    }
  }
  await Promise.all(removals);
}
