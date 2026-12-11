import React from 'react';
import { KeyboardAvoidingView, Platform, ScrollView, StyleSheet, type StyleProp, type ViewStyle } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { useKeyboardBottomInset } from '@/lib/hooks/useKeyboardBottomInset';
import { VERTICAL_SCROLL_PROPS } from '@/lib/scrollDefaults';

export interface ModalScrollContainerProps {
  children: React.ReactNode;
  backdropStyle?: StyleProp<ViewStyle>;
}

/**
 * Keyboard-safe, scrollable modal backdrop so tall dialogs, forms, and long option
 * lists never clip action buttons or get covered by the soft keyboard.
 */
export function ModalScrollContainer({ children, backdropStyle }: ModalScrollContainerProps) {
  const insets = useSafeAreaInsets();
  const androidKeyboardHeight = useKeyboardBottomInset();

  return (
    <KeyboardAvoidingView
      style={[styles.backdrop, backdropStyle]}
      behavior={Platform.OS === 'ios' ? 'padding' : undefined}
    >
      <ScrollView
        {...VERTICAL_SCROLL_PROPS}
        keyboardDismissMode="on-drag"
        alwaysBounceVertical={false}
        overScrollMode="never"
        style={styles.flex}
        contentContainerStyle={[
          styles.scrollContent,
          {
            paddingTop: Math.max(insets.top, 20),
            paddingBottom: Math.max(insets.bottom, 20) + androidKeyboardHeight,
          },
        ]}
      >
        {children}
      </ScrollView>
    </KeyboardAvoidingView>
  );
}

const styles = StyleSheet.create({
  flex: {
    flex: 1,
    width: '100%',
  },
  backdrop: {
    flex: 1,
    backgroundColor: 'rgba(15, 23, 42, 0.48)',
  },
  scrollContent: {
    flexGrow: 1,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 20,
  },
});

