import { useEffect, useState } from 'react';
import { AccessibilityInfo, useColorScheme } from 'react-native';

import { useAppStore } from '@/stores/appStore';

import { DarkThemeTokens, LightThemeTokens, type ThemeTokens } from '../tokens';

export function useReduceMotion(): boolean {
  const [reduceMotion, setReduceMotion] = useState(false);

  useEffect(() => {
    let mounted = true;
    AccessibilityInfo.isReduceMotionEnabled()
      .then((enabled) => {
        if (mounted) setReduceMotion(enabled);
      })
      .catch(() => {});

    const sub = AccessibilityInfo.addEventListener('reduceMotionChanged', (enabled) => {
      setReduceMotion(enabled);
    });

    return () => {
      mounted = false;
      sub.remove();
    };
  }, []);

  return reduceMotion;
}

export function useTinyTheme(): {
  tokens: ThemeTokens;
  isDark: boolean;
  reduceMotion: boolean;
} {
  const systemScheme = useColorScheme();
  const themePreference = useAppStore((s) => s.themePreference);
  const reduceMotion = useReduceMotion();

  const isDark =
    themePreference === 'dark' || (themePreference === 'system' && systemScheme === 'dark');

  return {
    tokens: isDark ? DarkThemeTokens : LightThemeTokens,
    isDark,
    reduceMotion,
  };
}

