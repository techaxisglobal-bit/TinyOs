import { Platform } from 'react-native';

export interface KeyValueStorage {
  getString: (key: string) => string | undefined;
  set: (key: string, value: string) => void;
  remove: (key: string) => void;
}

const memoryFallback = new Map<string, string>();

function createStorage(): KeyValueStorage {
  if (Platform.OS === 'web') {
    return {
      getString: (key) => {
        try {
          return window.localStorage.getItem(key) ?? undefined;
        } catch {
          return memoryFallback.get(key);
        }
      },
      set: (key, value) => {
        try {
          window.localStorage.setItem(key, value);
        } catch {
          memoryFallback.set(key, value);
        }
      },
      remove: (key) => {
        try {
          window.localStorage.removeItem(key);
        } catch {
          memoryFallback.delete(key);
        }
      },
    };
  }

  try {
    // eslint-disable-next-line @typescript-eslint/no-require-imports
    const mmkvModule = require('react-native-mmkv');
    const mmkv = mmkvModule.createMMKV({ id: 'tinyos-storage' });
    return {
      getString: (key) => mmkv.getString(key),
      set: (key, value) => mmkv.set(key, value),
      remove: (key) => {
        if (typeof mmkv.remove === 'function') {
          mmkv.remove(key);
        } else if (typeof mmkv.delete === 'function') {
          mmkv.delete(key);
        }
      },
    };
  } catch {
    // Graceful fallback when running inside Expo Go without custom Nitro native binary
    return {
      getString: (key) => memoryFallback.get(key),
      set: (key, value) => memoryFallback.set(key, value),
      remove: (key) => {
        memoryFallback.delete(key);
      },
    };
  }
}

export const SESSION_STORAGE_KEYS = [
  'TINYOS_QUERY_CACHE_V1',
  'TINYOS_OFFLINE_MUTATION_QUEUE_V1',
  'TINYOS_AUTO_LOCK_MINUTES',
  'TINYOS_HAS_KIOSK_PIN',
  'TINYOS_EXPO_PUSH_TOKEN',
  'TINYOS_ACTIVE_MEMBERSHIP_ID',
] as const;

/** Clears cached query data, push tokens, offline queue, and lock metadata on logout. */
export function clearSessionStorage(): void {
  for (const key of SESSION_STORAGE_KEYS) {
    appStorage.remove(key);
  }
}

export const appStorage = createStorage();

export const querySyncStorage = {
  getItem: (key: string): string | null => appStorage.getString(key) ?? null,
  setItem: (key: string, value: string): void => appStorage.set(key, value),
  removeItem: (key: string): void => appStorage.remove(key),
};

