import { HeaderHeightContext } from 'expo-router/react-navigation';
import { StatusBar } from 'expo-status-bar';
import React, { createContext, useContext, useMemo } from 'react';
import {
  KeyboardAvoidingView,
  Platform,
  type RefreshControlProps,
  ScrollView,
  type StyleProp,
  StyleSheet,
  View,
  type ViewStyle,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import {
  KeyboardAwareContext,
  useKeyboardScrollController,
  useTabBarSpacing,
  useTheme,
} from '@/design-system';

const FallbackHeaderHeightContext = createContext<number | undefined>(undefined);

function useOptionalHeaderHeight(): number {
  const height = useContext(HeaderHeightContext ?? FallbackHeaderHeightContext);
  return typeof height === 'number' && Number.isFinite(height) ? height : 0;
}

export interface KeyboardScreenProps {
  children: React.ReactNode;
  style?: StyleProp<ViewStyle>;
  contentContainerStyle?: StyleProp<ViewStyle>;
  innerStyle?: StyleProp<ViewStyle>;
  maxWidth?: number;
  scrollable?: boolean;
  /** Additional iOS KeyboardAvoidingView vertical offset beyond native header height. */
  keyboardVerticalOffset?: number;
  extraBottomPadding?: number;
  topPadding?: number;
  bottomPaddingOverride?: number;
  horizontalPaddingOverride?: {
    paddingLeft?: number;
    paddingRight?: number;
  };
  applyTopSafeArea?: boolean;
  /** Set true when rendered inside an iOS presentation:'modal' pageSheet route. */
  modalSheet?: boolean;
  transparentSurface?: boolean;
  showsVerticalScrollIndicator?: boolean;
  refreshControl?: React.ReactElement<RefreshControlProps>;
  scrollTestID?: string;
}

/**
 * Shared keyboard-aware container used by every screen with inputs.
 *
 * iOS: uses KeyboardAvoidingView("padding") with native header height + safe-area
 * clearance and ScrollView(automaticallyAdjustKeyboardInsets={false},
 * contentInsetAdjustmentBehavior="automatic", keyboardDismissMode="interactive")
 * so system inset adjustment never doubles KeyboardAvoidingView padding.
 *
 * Android: keeps behavior="height" paired with softwareKeyboardLayoutMode="resize"
 * and keyboardDismissMode="on-drag".
 */
export function KeyboardScreen({
  children,
  style,
  contentContainerStyle,
  innerStyle,
  maxWidth,
  scrollable = true,
  keyboardVerticalOffset = 0,
  extraBottomPadding = 20,
  topPadding,
  bottomPaddingOverride,
  horizontalPaddingOverride,
  applyTopSafeArea = true,
  modalSheet = false,
  transparentSurface = false,
  showsVerticalScrollIndicator = false,
  refreshControl,
  scrollTestID,
}: KeyboardScreenProps) {
  const { colors, isDark } = useTheme();
  const insets = useSafeAreaInsets();
  const headerHeight = useOptionalHeaderHeight();
  const { hasFloatingTabBar, scrollBottomPadding } = useTabBarSpacing();
  const { scrollRef, handleScroll, keyboardVisible, keyboardHeight, scrollToTarget } =
    useKeyboardScrollController();

  const surfaceBg = transparentSurface
    ? 'transparent'
    : isDark
      ? colors.background
      : colors.background;

  const contextValue = useMemo(
    () => ({ keyboardVisible, keyboardHeight, scrollToTarget }),
    [keyboardVisible, keyboardHeight, scrollToTarget]
  );

  const horizontalPad = Math.max(16, insets.left + 8, insets.right + 8);
  const topInset = applyTopSafeArea && !modalSheet ? Math.max(0, insets.top) : 0;
  const computedIosOffset =
    (headerHeight > 0 ? headerHeight : modalSheet ? Math.max(insets.top, 8) : 0) +
    keyboardVerticalOffset;

  const bottomPadding = keyboardVisible
    ? Math.max(extraBottomPadding, 20)
    : bottomPaddingOverride !== undefined
      ? bottomPaddingOverride
      : hasFloatingTabBar
        ? scrollBottomPadding + extraBottomPadding
        : Math.max(insets.bottom, 16) + extraBottomPadding;

  const resolvedTopPadding =
    topPadding !== undefined
      ? topPadding
      : modalSheet
        ? 12
        : applyTopSafeArea
          ? 12
          : Math.max(12, insets.top);

  const scrollContentStyle: StyleProp<ViewStyle> = [
    styles.scrollContent,
    {
      paddingTop: resolvedTopPadding,
      paddingLeft: horizontalPaddingOverride?.paddingLeft ?? horizontalPad,
      paddingRight: horizontalPaddingOverride?.paddingRight ?? horizontalPad,
      paddingBottom: bottomPadding,
    },
    contentContainerStyle,
  ];

  const innerColumnStyle: StyleProp<ViewStyle> = [
    styles.inner,
    maxWidth ? { maxWidth, alignSelf: 'center', width: '100%' } : null,
    innerStyle,
  ];

  return (
    <KeyboardAwareContext.Provider value={contextValue}>
      <KeyboardAvoidingView
        style={[
          styles.flex,
          {
            backgroundColor: surfaceBg,
            paddingTop: topInset,
          },
          style,
        ]}
        behavior={Platform.OS === 'ios' ? 'padding' : 'height'}
        keyboardVerticalOffset={Platform.OS === 'ios' ? computedIosOffset : 0}
      >
        <StatusBar style="auto" />
        {scrollable ? (
          <ScrollView
            ref={scrollRef}
            testID={scrollTestID}
            style={[styles.flex, { backgroundColor: surfaceBg }]}
            keyboardShouldPersistTaps="handled"
            keyboardDismissMode={Platform.OS === 'ios' ? 'interactive' : 'on-drag'}
            contentInsetAdjustmentBehavior="automatic"
            automaticallyAdjustKeyboardInsets={false}
            bounces={Platform.OS === 'ios'}
            alwaysBounceVertical={Boolean(refreshControl) && Platform.OS === 'ios'}
            overScrollMode="auto"
            scrollEventThrottle={16}
            onScroll={handleScroll}
            refreshControl={refreshControl}
            showsVerticalScrollIndicator={showsVerticalScrollIndicator}
            contentContainerStyle={scrollContentStyle}
          >
            <View style={innerColumnStyle}>{children}</View>
          </ScrollView>
        ) : (
          <View style={[styles.flex, innerStyle]}>{children}</View>
        )}
      </KeyboardAvoidingView>
    </KeyboardAwareContext.Provider>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  scrollContent: {
    flexGrow: 1,
  },
  inner: {
    width: '100%',
    gap: 14,
  },
});
