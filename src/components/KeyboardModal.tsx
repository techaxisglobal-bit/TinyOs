import { StatusBar } from 'expo-status-bar';
import React, { useMemo } from 'react';
import {
  Keyboard,
  KeyboardAvoidingView,
  Modal,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  useWindowDimensions,
  type StyleProp,
  type ViewStyle,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import {
  GlassCard,
  KeyboardAwareContext,
  useKeyboardScrollController,
  useTheme,
  type KeyboardAwareContextValue,
} from '@/design-system';

export interface KeyboardModalProps {
  visible: boolean;
  onClose: () => void;
  children: React.ReactNode;
  maxWidth?: number;
  cardStyle?: StyleProp<ViewStyle>;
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
}: KeyboardModalProps) {
  const insets = useSafeAreaInsets();
  const { height: windowHeight } = useWindowDimensions();
  const { colors } = useTheme();
  const {
    scrollRef,
    handleScroll,
    keyboardVisible,
    keyboardHeight,
    scrollToTarget,
  } = useKeyboardScrollController();

  const contextValue = useMemo<KeyboardAwareContextValue>(
    () => ({
      keyboardVisible,
      keyboardHeight,
      scrollToTarget,
    }),
    [keyboardVisible, keyboardHeight, scrollToTarget]
  );

  const availableHeight = Math.max(
    220,
    windowHeight - insets.top - (keyboardVisible ? 16 : insets.bottom + 32)
  );

  return (
    <Modal
      visible={visible}
      transparent
      animationType="fade"
      statusBarTranslucent
      supportedOrientations={['portrait', 'landscape']}
      onRequestClose={onClose}
    >
      <StatusBar style="auto" />
      <KeyboardAwareContext.Provider value={contextValue}>
        <KeyboardAvoidingView
          behavior={Platform.OS === 'ios' ? 'padding' : 'height'}
          style={[
            styles.backdrop,
            {
              backgroundColor: colors.backdrop,
              paddingTop: Math.max(16, insets.top + 8),
              paddingBottom: keyboardVisible ? 10 : Math.max(16, insets.bottom + 8),
              paddingLeft: Math.max(16, insets.left + 12),
              paddingRight: Math.max(16, insets.right + 12),
            },
          ]}
        >
          <Pressable
            accessible={false}
            onPress={Keyboard.dismiss}
            style={StyleSheet.absoluteFill}
          />

          <GlassCard
            elevated
            style={[
              styles.card,
              {
                maxWidth,
                maxHeight: availableHeight,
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
              keyboardDismissMode="interactive"
              automaticallyAdjustKeyboardInsets={Platform.OS === 'ios'}
              showsVerticalScrollIndicator={false}
              bounces={false}
              overScrollMode="never"
              nestedScrollEnabled
              contentContainerStyle={styles.scrollBody}
            >
              <Pressable accessible={false} onPress={Keyboard.dismiss} style={styles.formGap}>
                {children}
              </Pressable>
            </ScrollView>
          </GlassCard>
        </KeyboardAvoidingView>
      </KeyboardAwareContext.Provider>
    </Modal>
  );
}

const styles = StyleSheet.create({
  backdrop: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  card: {
    width: '100%',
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
