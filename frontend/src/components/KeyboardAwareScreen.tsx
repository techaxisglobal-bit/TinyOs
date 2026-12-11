import { StatusBar } from 'expo-status-bar';
import React, { createContext, useContext, useMemo } from 'react';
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
import { KeyboardAwareScrollView } from 'react-native-keyboard-controller';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import {
  KeyboardAwareContext,
  useKeyboardScrollController,
  useTheme,
  type KeyboardAwareContextValue,
} from '@/design-system';

export const KeyboardControllerMountedContext = createContext(false);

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
 * Uses native KeyboardAwareScrollView (react-native-keyboard-controller) when
 * KeyboardProvider is mounted, falling back cleanly to KeyboardAvoidingView
 * ("padding" on iOS, "height" on Android) + ScrollView without double insets.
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
  const hasKeyboardController = useContext(KeyboardControllerMountedContext);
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

  const scrollContentStyle = [
    styles.scrollContent,
    horizontalInsets,
    {
      paddingTop: topPadding,
      paddingBottom,
    },
    contentContainerStyle,
  ];

  const innerContent = (
    <Pressable
      accessible={false}
      onPress={Keyboard.dismiss}
      style={[styles.innerColumn, { maxWidth }, innerStyle]}
    >
      {children}
    </Pressable>
  );

  if (scrollable && hasKeyboardController && Platform.OS !== 'web') {
    return (
      <KeyboardAwareContext.Provider value={contextValue}>
        <StatusBar style="auto" />
        <KeyboardAwareScrollView
          testID={scrollTestID}
          style={[
            styles.flex,
            {
              backgroundColor: surfaceBg,
            },
            style,
          ]}
          bottomOffset={28}
          extraKeyboardSpace={16}
          keyboardShouldPersistTaps="handled"
          keyboardDismissMode="interactive"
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
              paddingTop: topPadding + (applyTopSafeArea ? Math.max(0, insets.top) : 0),
              paddingBottom,
            },
            contentContainerStyle,
          ]}
        >
          {innerContent}
        </KeyboardAwareScrollView>
      </KeyboardAwareContext.Provider>
    );
  }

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
            {innerContent}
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
