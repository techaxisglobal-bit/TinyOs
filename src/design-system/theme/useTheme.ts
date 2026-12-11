import type { Theme } from 'expo-router';
import { useMemo, useSyncExternalStore } from 'react';
import { AccessibilityInfo, Platform, useColorScheme } from 'react-native';

import {
  DarkColors,
  LightColors,
  type ThemeColors,
} from '@/design-system/colors';
import { useAppStore, type ThemePreference } from '@/stores/appStore';

const NAVIGATION_FONTS: Theme['fonts'] = Platform.select({
  web: {
    regular: {
      fontFamily:
        'system-ui, "Segoe UI", Roboto, Helvetica, Arial, sans-serif, "Apple Color Emoji", "Segoe UI Emoji", "Segoe UI Symbol"',
      fontWeight: '400',
    },
    medium: {
      fontFamily:
        'system-ui, "Segoe UI", Roboto, Helvetica, Arial, sans-serif, "Apple Color Emoji", "Segoe UI Emoji", "Segoe UI Symbol"',
      fontWeight: '500',
    },
    bold: {
      fontFamily:
        'system-ui, "Segoe UI", Roboto, Helvetica, Arial, sans-serif, "Apple Color Emoji", "Segoe UI Emoji", "Segoe UI Symbol"',
      fontWeight: '600',
    },
    heavy: {
      fontFamily:
        'system-ui, "Segoe UI", Roboto, Helvetica, Arial, sans-serif, "Apple Color Emoji", "Segoe UI Emoji", "Segoe UI Symbol"',
      fontWeight: '700',
    },
  },
  ios: {
    regular: { fontFamily: 'System', fontWeight: '400' },
    medium: { fontFamily: 'System', fontWeight: '500' },
    bold: { fontFamily: 'System', fontWeight: '600' },
    heavy: { fontFamily: 'System', fontWeight: '700' },
  },
  default: {
    regular: { fontFamily: 'sans-serif', fontWeight: 'normal' },
    medium: { fontFamily: 'sans-serif-medium', fontWeight: 'normal' },
    bold: { fontFamily: 'sans-serif', fontWeight: '600' },
    heavy: { fontFamily: 'sans-serif', fontWeight: '700' },
  },
});

interface AccessibilityState {
  reduceMotion: boolean;
  reduceTransparency: boolean;
}

let accessibilityState: AccessibilityState = {
  reduceMotion: false,
  reduceTransparency: false,
};
const accessibilityListeners = new Set<() => void>();
let teardownAccessibilitySubscriptions: (() => void) | null = null;
let didFetchInitialAccessibility = false;

function notifyAccessibilityListeners() {
  accessibilityListeners.forEach((listener) => listener());
}

function ensureAccessibilitySubscriptions() {
  if (!didFetchInitialAccessibility) {
    didFetchInitialAccessibility = true;
    AccessibilityInfo.isReduceMotionEnabled()
      .then((enabled) => {
        if (accessibilityState.reduceMotion !== enabled) {
          accessibilityState = { ...accessibilityState, reduceMotion: enabled };
          notifyAccessibilityListeners();
        }
      })
      .catch(() => {});

    AccessibilityInfo.isReduceTransparencyEnabled?.()
      .then((enabled) => {
        if (accessibilityState.reduceTransparency !== enabled) {
          accessibilityState = { ...accessibilityState, reduceTransparency: enabled };
          notifyAccessibilityListeners();
        }
      })
      .catch(() => {});
  }

  if (teardownAccessibilitySubscriptions) return;

  const motionSub = AccessibilityInfo.addEventListener('reduceMotionChanged', (enabled) => {
    if (accessibilityState.reduceMotion !== enabled) {
      accessibilityState = { ...accessibilityState, reduceMotion: enabled };
      notifyAccessibilityListeners();
    }
  });
  const transparencySub = AccessibilityInfo.addEventListener?.(
    'reduceTransparencyChanged',
    (enabled) => {
      if (accessibilityState.reduceTransparency !== enabled) {
        accessibilityState = { ...accessibilityState, reduceTransparency: enabled };
        notifyAccessibilityListeners();
      }
    }
  );

  teardownAccessibilitySubscriptions = () => {
    motionSub?.remove?.();
    transparencySub?.remove?.();
    teardownAccessibilitySubscriptions = null;
  };
}

function subscribeAccessibility(listener: () => void): () => void {
  accessibilityListeners.add(listener);
  ensureAccessibilitySubscriptions();
  return () => {
    accessibilityListeners.delete(listener);
    if (accessibilityListeners.size === 0 && teardownAccessibilitySubscriptions) {
      teardownAccessibilitySubscriptions();
    }
  };
}

function getReduceMotionSnapshot(): boolean {
  return accessibilityState.reduceMotion;
}

function getReduceTransparencySnapshot(): boolean {
  return accessibilityState.reduceTransparency;
}

export function useReduceMotion(): boolean {
  return useSyncExternalStore(
    subscribeAccessibility,
    getReduceMotionSnapshot,
    getReduceMotionSnapshot
  );
}

export function useReduceTransparency(): boolean {
  return useSyncExternalStore(
    subscribeAccessibility,
    getReduceTransparencySnapshot,
    getReduceTransparencySnapshot
  );
}

export function buildNavigationTheme(colors: ThemeColors): Theme {
  return {
    dark: colors.isDark,
    colors: {
      primary: colors.brandPrimary,
      background: colors.background,
      card: colors.surfaceDock,
      text: colors.textPrimary,
      border: colors.borderSubtle,
      notification: colors.brandPink,
    },
    fonts: NAVIGATION_FONTS,
  };
}

const LIGHT_NAVIGATION_THEME = buildNavigationTheme(LightColors);
const DARK_NAVIGATION_THEME = buildNavigationTheme(DarkColors);

export interface TinyThemeResult {
  colors: ThemeColors;
  tokens: ThemeColors;
  isDark: boolean;
  colorScheme: 'light' | 'dark';
  themePreference: ThemePreference;
  navigationTheme: Theme;
  reduceMotion: boolean;
  reduceTransparency: boolean;
}

/**
 * Unified TinyOs theme hook driven by the system color scheme (`useColorScheme`)
 * and user theme preference (`system | light | dark`). Uses shared singleton listeners
 * for accessibility flags and cached navigation themes to avoid per-row mount overhead.
 */
export function useTheme(): TinyThemeResult {
  const systemScheme = useColorScheme();
  const themePreference = useAppStore((s) => s.themePreference);
  const userReducedBlur = useAppStore((s) => s.reducedBlur);
  const reduceMotion = useReduceMotion();
  const systemReduceTransparency = useReduceTransparency();

  const resolvedScheme: 'light' | 'dark' =
    themePreference === 'dark' || (themePreference === 'system' && systemScheme === 'dark')
      ? 'dark'
      : 'light';

  const isDark = resolvedScheme === 'dark';
  const colors = isDark ? DarkColors : LightColors;
  const navigationTheme = isDark ? DARK_NAVIGATION_THEME : LIGHT_NAVIGATION_THEME;
  const reduceTransparency = systemReduceTransparency || userReducedBlur;

  return useMemo(
    () => ({
      colors,
      tokens: colors,
      isDark,
      colorScheme: resolvedScheme,
      themePreference,
      navigationTheme,
      reduceMotion,
      reduceTransparency,
    }),
    [colors, isDark, navigationTheme, reduceMotion, reduceTransparency, resolvedScheme, themePreference]
  );
}
