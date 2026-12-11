import { StatusBar } from 'expo-status-bar';
import React, { useMemo } from 'react';
import {
  Keyboard,
  KeyboardAvoidingView,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  type RefreshControlProps,
  type StyleProp,
  type ViewStyle,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import {
  KeyboardAwareContext,
  useKeyboardScrollController,
  useTheme,
  type KeyboardAwareContextValue,
} from '@/design-system';

export interface KeyboardAwareScreenProps {
  children: React.ReactNode;
  scrollable?: boolean;
  maxWidth?: number;
  keyboardVerticalOffset?: number;
  extraBottomPadding?: number;
  topPadding?: number;
  bottomPaddingOverride?: number;
  horizontalPaddingOverride?: { paddingLeft: number; paddingRight: number };
  applyTopSafeArea?: boolean;
  transparentSurface?: boolean;
  style?: StyleProp<ViewStyle>;
  contentContainerStyle?: StyleProp<ViewStyle>;
  innerStyle?: StyleProp<ViewStyle>;
  scrollTestID?: string;
  refreshControl?: React.ReactElement<RefreshControlProps>;
  showsVerticalScrollIndicator?: boolean;
}

/**
 * Reusable keyboard-aware screen container for every TinyOs screen.
 * Uses KeyboardAvoidingView ("padding" on iOS, "height" on Android) + ScrollView
 * with keyboardShouldPersistTaps="handled", keyboardDismissMode="interactive",
 * tap-outside dismissal, and automatic focus-to-visible scrolling for label, input, error, and CTA.
 */
export function KeyboardAwareScreen({
  children,
  scrollable = true,
  maxWidth = 680,
  keyboardVerticalOffset = 0,
  extraBottomPadding = 32,
  topPadding = 12,
  bottomPaddingOverride,
  horizontalPaddingOverride,
  applyTopSafeArea = true,
  transparentSurface = false,
  style,
  contentContainerStyle,
  innerStyle,
  scrollTestID,
  refreshControl,
  showsVerticalScrollIndicator = false,
}: KeyboardAwareScreenProps) {
  const insets = useSafeAreaInsets();
  const { colors, isDark } = useTheme();
  const {
    scrollRef,
    handleScroll,
    keyboardVisible,
    keyboardHeight,
    scrollToTarget,
  } = useKeyboardScrollController();

  const surfaceBg = isDark
    ? colors.background
    : transparentSurface
      ? 'transparent'
      : colors.background;

  const contextValue = useMemo<KeyboardAwareContextValue>(
    () => ({
      keyboardVisible,
      keyboardHeight,
      scrollToTarget,
    }),
    [keyboardVisible, keyboardHeight, scrollToTarget]
  );

  const paddingBottom =
    bottomPaddingOverride !== undefined
      ? bottomPaddingOverride
      : Math.max(insets.bottom, 16) + extraBottomPadding;

  const horizontalInsets = horizontalPaddingOverride ?? {
    paddingLeft: Math.max(20, insets.left + 12),
    paddingRight: Math.max(20, insets.right + 12),
  };

  return (
    <KeyboardAwareContext.Provider value={contextValue}>
      <KeyboardAvoidingView
        style={[
          styles.flex,
          {
            backgroundColor: surfaceBg,
            paddingTop: applyTopSafeArea ? Math.max(0, insets.top) : 0,
          },
          style,
        ]}
        behavior={Platform.OS === 'ios' ? 'padding' : 'height'}
        keyboardVerticalOffset={Platform.OS === 'ios' ? keyboardVerticalOffset : 0}
      >
        <StatusBar style="auto" />
        {scrollable ? (
          <ScrollView
            ref={scrollRef}
            testID={scrollTestID}
            style={[styles.flex, { backgroundColor: surfaceBg }]}
            keyboardShouldPersistTaps="handled"
            keyboardDismissMode="interactive"
            automaticallyAdjustKeyboardInsets={Platform.OS === 'ios'}
            bounces={Platform.OS === 'ios'}
            alwaysBounceVertical={Boolean(refreshControl) && Platform.OS === 'ios'}
            overScrollMode="auto"
            scrollEventThrottle={16}
            onScroll={handleScroll}
            refreshControl={refreshControl}
            showsVerticalScrollIndicator={showsVerticalScrollIndicator}
            contentContainerStyle={[
              styles.scrollContent,
              horizontalInsets,
              {
                paddingTop: topPadding,
                paddingBottom,
              },
              contentContainerStyle,
            ]}
          >
            <Pressable
              accessible={false}
              onPress={Keyboard.dismiss}
              style={[styles.innerColumn, { maxWidth }, innerStyle]}
            >
              {children}
            </Pressable>
          </ScrollView>
        ) : (
          children
        )}
      </KeyboardAvoidingView>
    </KeyboardAwareContext.Provider>
  );
}

const styles = StyleSheet.create({
  flex: {
    flex: 1,
  },
  scrollContent: {
    flexGrow: 1,
  },
  innerColumn: {
    width: '100%',
    alignSelf: 'center',
    flexGrow: 1,
    gap: 14,
  },
});
