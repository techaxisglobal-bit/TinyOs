import { createContext, useContext, useMemo, useSyncExternalStore } from 'react';
import { PixelRatio, Platform, StatusBar, useWindowDimensions } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { TabBarMetrics } from '../tokens';

/**
 * Returns the effective top safe-area inset across iOS and Android edge-to-edge screens/modals.
 * Falls back to StatusBar.currentHeight on Android if safe-area insets briefly report 0.
 */
export function getSafeTopInset(insetsTop: number): number {
  const androidStatusHeight = Platform.OS === 'android' ? (StatusBar.currentHeight ?? 0) : 0;
  return Math.max(0, insetsTop, androidStatusHeight);
}

/**
 * Tracks whether the current screen is rendered inside a phone bottom-tab navigator
 * where PebbleTabBar floats over the bottom edge.
 */
export const TabBarPresenceContext = createContext<boolean | null>(null);

let measuredTabBarDockHeight: number = TabBarMetrics.height;
const dockHeightListeners = new Set<() => void>();

function subscribeDockHeight(listener: () => void): () => void {
  dockHeightListeners.add(listener);
  return () => {
    dockHeightListeners.delete(listener);
  };
}

function getMeasuredDockHeight(): number {
  return measuredTabBarDockHeight;
}

/**
 * Updates the shared floating tab bar dock height measured from PebbleTabBar.onLayout
 * so ScrollViews adapt immediately when large accessibility fonts expand the dock.
 */
export function reportMeasuredTabBarDockHeight(nextHeight: number) {
  const normalized = Math.max(TabBarMetrics.height, Math.ceil(nextHeight));
  if (Math.abs(normalized - measuredTabBarDockHeight) < 1) return;
  measuredTabBarDockHeight = normalized;
  dockHeightListeners.forEach((listener) => listener());
}

/**
 * Computes the effective floating tab bar height (dock height + bottom margin with safe area)
 * plus safe-area-aware scroll padding so the bottom-most items remain fully reachable.
 */
export function useTabBarSpacing(options?: {
  hasTabBar?: boolean;
  defaultHasTabBar?: boolean;
  extraSpacing?: number;
}) {
  const insets = useSafeAreaInsets();
  const { width, height } = useWindowDimensions();
  const contextHasTabBar = useContext(TabBarPresenceContext);
  const dockHeight = useSyncExternalStore(
    subscribeDockHeight,
    getMeasuredDockHeight,
    getMeasuredDockHeight
  );

  const hasTabBarOption = options?.hasTabBar;
  const defaultHasTabBarOption = options?.defaultHasTabBar;
  const extraSpacingOption = options?.extraSpacing;

  return useMemo(() => {
    const isWide = width >= 768;
    const isCompactHeight = height < 460;
    const fontScale = PixelRatio.getFontScale?.() ?? 1;

    // Estimate scaled dock height before onLayout fires when system text size is enlarged
    const fontScaleAllowance = Math.max(0, Math.round((Math.min(fontScale, 1.8) - 1) * 20));
    const effectiveDockHeight = Math.max(
      dockHeight,
      TabBarMetrics.height + fontScaleAllowance
    );

    const hasFloatingTabBar =
      !isWide && (hasTabBarOption ?? contextHasTabBar ?? defaultHasTabBarOption ?? false);
    const tabBarBottomMargin = Math.max(insets.bottom, TabBarMetrics.bottomMargin);
    const tabBarTotalHeight = effectiveDockHeight + tabBarBottomMargin;

    const extraSpacing = extraSpacingOption ?? TabBarMetrics.extraSpacing;
    const scrollBottomPadding = hasFloatingTabBar
      ? tabBarTotalHeight + extraSpacing
      : Math.max(insets.bottom, 16) + extraSpacing;

    const topSafeInset = getSafeTopInset(insets.top);
    const horizontalPad = width < 360 ? 14 : 18;
    const horizontalInsets = {
      paddingLeft: Math.max(horizontalPad, insets.left + 12),
      paddingRight: Math.max(horizontalPad, insets.right + 12),
    };

    return {
      isWide,
      isCompactHeight,
      fontScale,
      hasFloatingTabBar,
      tabBarDockHeight: effectiveDockHeight,
      tabBarBottomMargin,
      tabBarTotalHeight,
      extraSpacing,
      scrollBottomPadding,
      topSafeInset,
      bottomSafeInset: insets.bottom,
      insets,
      horizontalInsets,
    };
  }, [contextHasTabBar, defaultHasTabBarOption, dockHeight, extraSpacingOption, hasTabBarOption, height, insets, width]);
}
