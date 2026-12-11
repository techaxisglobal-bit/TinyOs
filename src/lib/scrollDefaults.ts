import { Platform, type ScrollViewProps } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

/**
 * Floating PebbleTabBar height (~64px dock + max(insets.bottom, 10)) + 32px breathing room
 * so the final item in every scrolled list rests comfortably above the tab bar.
 */
export function useTabBarClearance(): number {
  const insets = useSafeAreaInsets();
  return Math.max(insets.bottom, 10) + 96;
}

export const VERTICAL_SCROLL_PROPS: Partial<ScrollViewProps> = {
  showsVerticalScrollIndicator: false,
  keyboardShouldPersistTaps: 'handled',
  keyboardDismissMode: Platform.OS === 'ios' ? 'interactive' : 'on-drag',
  bounces: true,
  overScrollMode: 'auto',
};

export const HORIZONTAL_CHIP_SCROLL_PROPS: Partial<ScrollViewProps> = {
  horizontal: true,
  showsHorizontalScrollIndicator: false,
  keyboardShouldPersistTaps: 'handled',
  nestedScrollEnabled: true,
  directionalLockEnabled: true,
  bounces: true,
  alwaysBounceHorizontal: false,
  overScrollMode: 'auto',
  decelerationRate: 'normal',
};

export function getVerticalBounceProps(hasRefresh: boolean): Partial<ScrollViewProps> {
  return {
    bounces: true,
    alwaysBounceVertical: hasRefresh,
    overScrollMode: 'auto',
  };
}

