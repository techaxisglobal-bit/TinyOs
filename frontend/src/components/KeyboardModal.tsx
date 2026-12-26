import { StatusBar } from 'expo-status-bar';
import React, { useMemo, type RefObject } from 'react';
import {
  Keyboard,
  KeyboardAvoidingView,
  Modal,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  useWindowDimensions,
  View,
  type StyleProp,
  type ViewStyle,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import {
  GlassCard,
  KeyboardAwareContext,
  getSafeTopInset,
  useKeyboardScrollController,
  useTheme,
  type KeyboardAwareContextValue,
} from '@/design-system';
import type { FocusableInputHandle } from '@/lib/focus';

export interface KeyboardModalProps {
  visible: boolean;
  onClose: () => void;
  children: React.ReactNode;
  maxWidth?: number;
  cardStyle?: StyleProp<ViewStyle>;
  initialFocusRef?: RefObject<FocusableInputHandle | null>;
}

/**
 * Shared responsive, keyboard-aware modal wrapper supporting small phones, tablets,
 * and portrait/landscape orientations without clipping inputs or buttons behind the keyboard.
 */
export function KeyboardModal({
  visible,
  onClose,
  children,
  maxWidth = 440,
  cardStyle,
  initialFocusRef,
}: KeyboardModalProps) {
  const insets = useSafeAreaInsets();
  const { height: windowHeight } = useWindowDimensions();
  const { colors } = useTheme();
  const isIos = Platform.OS === 'ios';
  const {
    scrollRef,
    handleScroll,
    keyboardVisible,
    keyboardHeight,
    scrollToTarget,
  } = useKeyboardScrollController({ emitState: !isIos });

  const contextValue = useMemo<KeyboardAwareContextValue>(
    () => ({
      keyboardVisible,
      keyboardHeight,
      scrollToTarget,
    }),
    [keyboardVisible, keyboardHeight, scrollToTarget]
  );

  const safeTop = getSafeTopInset(insets.top);
  // On iOS, KeyboardAvoidingView("padding") is the sole container resizer; keeping maxHeight static ('100%')
  // prevents React state re-renders from fighting UIKit's keyboard animation. Android keeps its dynamic bound.
  const androidAvailableHeight = Math.max(
    200,
    windowHeight -
      Math.max(safeTop, 16) -
      (keyboardVisible ? 20 : Math.max(insets.bottom, 16) + 24)
  );

  return (
    <Modal
      visible={visible}
      transparent
      animationType="fade"
      statusBarTranslucent
      supportedOrientations={['portrait', 'portrait-upside-down', 'landscape']}
      onShow={() => {
        if (isIos) initialFocusRef?.current?.focus();
      }}
      onRequestClose={onClose}
    >
      <StatusBar style="auto" />
      <KeyboardAwareContext.Provider value={contextValue}>
        <KeyboardAvoidingView
          behavior={isIos ? 'padding' : 'height'}
          style={[styles.flex, { backgroundColor: colors.backdrop }]}
        >
          <View
            pointerEvents="box-none"
            style={[
              styles.backdrop,
              {
                paddingTop: Math.max(16, safeTop + 8),
                paddingBottom: !isIos && keyboardVisible ? 10 : Math.max(16, insets.bottom + 8),
                paddingLeft: Math.max(16, insets.left + 12),
                paddingRight: Math.max(16, insets.right + 12),
              },
            ]}
          >
            <Pressable
              accessible={false}
              onPress={() => {
                Keyboard.dismiss();
                onClose();
              }}
              style={StyleSheet.absoluteFill}
            />

            <GlassCard
              elevated
              style={[
                styles.card,
                {
                  maxWidth,
                  maxHeight: isIos ? '100%' : androidAvailableHeight,
                },
                cardStyle,
              ]}
              contentStyle={styles.cardContent}
            >
              <ScrollView
                ref={scrollRef}
                onScroll={handleScroll}
                scrollEventThrottle={16}
                keyboardShouldPersistTaps="handled"
                keyboardDismissMode="on-drag"
                contentInsetAdjustmentBehavior="never"
                automaticallyAdjustKeyboardInsets={false}
                showsVerticalScrollIndicator={false}
                bounces={isIos}
                overScrollMode="never"
                nestedScrollEnabled
                contentContainerStyle={styles.scrollBody}
              >
                <View style={styles.formGap}>
                  {children}
                </View>
              </ScrollView>
            </GlassCard>
          </View>
        </KeyboardAvoidingView>
      </KeyboardAwareContext.Provider>
    </Modal>
  );
}

const styles = StyleSheet.create({
  flex: {
    flex: 1,
  },
  backdrop: {
    flex: 1,
    width: '100%',
    alignItems: 'center',
    justifyContent: 'center',
  },
  card: {
    width: '100%',
    flexShrink: 1,
  },
  cardContent: {
    padding: 18,
  },
  scrollBody: {
    flexGrow: 1,
  },
  formGap: {
    gap: 12,
  },
});
