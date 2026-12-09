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

export const appStorage = createStorage();

export const querySyncStorage = {
  getItem: (key: string): string | null => appStorage.getString(key) ?? null,
  setItem: (key: string, value: string): void => appStorage.set(key, value),
  removeItem: (key: string): void => appStorage.remove(key),
};

