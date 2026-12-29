import { BlurView } from 'expo-blur';
import { StatusBar } from 'expo-status-bar';
import { BellRing, CheckCircle2, Sparkles, X } from 'lucide-react-native';
import React, { useEffect, useMemo } from 'react';
import {
  Keyboard,
  KeyboardAvoidingView,
  Modal,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  useWindowDimensions,
  View,
} from 'react-native';
import Animated, {
  Easing,
  SlideInDown,
  SlideInUp,
  useAnimatedStyle,
  useSharedValue,
  withTiming,
} from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { haptics } from '@/lib/haptics';
import { useToastStore } from '@/stores/toastStore';

import {
  KeyboardAwareContext,
  useKeyboardScrollController,
  type KeyboardAwareContextValue,
} from '../theme/KeyboardAwareContext';
import { useTheme } from '../theme/useTheme';
import { getSafeTopInset } from '../theme/useTabBarSpacing';
import { FontFamilies, Radii, Shadows } from '../tokens';

export interface CloudBottomSheetProps {
  visible: boolean;
  onClose: () => void;
  title?: string;
  subtitle?: string;
  children: React.ReactNode;
}

/**
 * Spring-eased glassmorphic bottom sheet supporting portrait & landscape and native iOS keyboard insets.
 */
export function CloudBottomSheet({
  visible,
  onClose,
  title,
  subtitle,
  children,
}: CloudBottomSheetProps) {
  const insets = useSafeAreaInsets();
  const { height: windowHeight } = useWindowDimensions();
  const { colors, isDark, reduceMotion, reduceTransparency } = useTheme();
  const isIos = Platform.OS === 'ios';
  const {
    scrollRef,
    handleScroll,
    keyboardVisible,
    keyboardHeight,
    scrollToTarget,
  } = useKeyboardScrollController({ disabled: isIos, emitState: !isIos });

  const contextValue = useMemo<KeyboardAwareContextValue>(
    () => ({
      keyboardVisible,
      keyboardHeight,
      scrollToTarget,
      useNativeKeyboardInsets: isIos,
    }),
    [isIos, keyboardVisible, keyboardHeight, scrollToTarget]
  );

  const safeTop = getSafeTopInset(insets.top);
  const androidMaxHeight = Math.max(
    200,
    windowHeight - Math.max(safeTop, 16) - (keyboardVisible ? 20 : 24)
  );

  return (
    <Modal
      visible={visible}
      transparent
      animationType="fade"
      statusBarTranslucent
      supportedOrientations={['portrait', 'portrait-upside-down', 'landscape']}
      onRequestClose={onClose}
    >
      <StatusBar style="auto" />
      <KeyboardAwareContext.Provider value={contextValue}>
        <KeyboardAvoidingView
          enabled={!isIos}
          behavior={isIos ? 'padding' : 'height'}
          style={[styles.flex, { backgroundColor: colors.sheetBackdrop }]}
        >
          <View
            pointerEvents="box-none"
            style={[styles.sheetBackdrop, { paddingTop: Math.max(safeTop, 16) }]}
          >
            <Pressable
              accessible={false}
              onPress={() => {
                Keyboard.dismiss();
                onClose();
              }}
              style={StyleSheet.absoluteFill}
            />

            <Animated.View
              entering={
                reduceMotion
                  ? undefined
                  : SlideInDown.springify().damping(20).stiffness(240).mass(0.8)
              }
              style={[
                styles.sheetContainer,
                {
                  flexShrink: 1,
                  maxHeight: isIos ? '100%' : androidMaxHeight,
                  backgroundColor: reduceTransparency ? colors.glassFillOpaque : colors.bgElevated,
                  borderColor: colors.cardBorder,
                  paddingBottom: !isIos && keyboardVisible ? 12 : Math.max(20, insets.bottom + 12),
                  paddingLeft: Math.max(20, insets.left + 12),
                  paddingRight: Math.max(20, insets.right + 12),
                },
              ]}
            >
              {isIos && !reduceTransparency ? (
                <View pointerEvents="none" style={StyleSheet.absoluteFill}>
                  <BlurView
                    intensity={42}
                    tint={isDark ? 'dark' : 'light'}
                    style={StyleSheet.absoluteFill}
                  />
                </View>
              ) : null}

            <View style={[styles.handleBar, { backgroundColor: colors.brandLavender }]} />

            {title ? (
              <View style={styles.sheetHeader}>
                <View style={styles.flex}>
                  <Text style={[styles.sheetTitle, { color: colors.textPrimary }]}>{title}</Text>
                  {subtitle ? (
                    <Text style={[styles.sheetSub, { color: colors.textSecondary }]}>
                      {subtitle}
                    </Text>
                  ) : null}
                </View>
                <Pressable
                  accessibilityRole="button"
                  accessibilityLabel="Close sheet"
                  onPress={onClose}
                  style={[styles.closeCircle, { backgroundColor: colors.chipBg }]}
                >
                  <X size={18} color={colors.textPrimary} />
                </Pressable>
              </View>
            ) : null}

            <ScrollView
              ref={scrollRef}
              onScroll={handleScroll}
              scrollEventThrottle={16}
              keyboardShouldPersistTaps="handled"
              keyboardDismissMode="on-drag"
              contentInsetAdjustmentBehavior="never"
              automaticallyAdjustKeyboardInsets={isIos}
              showsVerticalScrollIndicator={false}
              bounces={isIos}
              overScrollMode="never"
              nestedScrollEnabled
              contentContainerStyle={styles.sheetScroll}
            >
              {children}
            </ScrollView>
          </Animated.View>
          </View>
        </KeyboardAvoidingView>
      </KeyboardAwareContext.Provider>
    </Modal>
  );
}

export interface SegmentedTabItem<T extends string> {
  key: T;
  label: string;
}

/**
 * Animated pill-indicator segmented control in Lavender Cloud tokens.
 */
export function CloudSegmentedTabs<T extends string>({
  items,
  value,
  onChange,
}: {
  items: SegmentedTabItem<T>[];
  value: T;
  onChange: (next: T) => void;
}) {
  const { colors, reduceMotion } = useTheme();
  const activeIdx = Math.max(0, items.findIndex((i) => i.key === value));
  const [width, setWidth] = React.useState(0);
  const segW = items.length > 0 && width > 8 ? (width - 8) / items.length : 0;
  const tx = useSharedValue(0);

  useEffect(() => {
    if (segW <= 0) return;
    tx.value = reduceMotion
      ? activeIdx * segW
      : withTiming(activeIdx * segW, { duration: 220, easing: Easing.out(Easing.cubic) });
  }, [activeIdx, reduceMotion, segW, tx]);

  const indicatorStyle = useAnimatedStyle(() => ({
    width: Math.max(0, segW),
    transform: [{ translateX: tx.value }],
  }));

  return (
    <View
      onLayout={(e) => setWidth(e.nativeEvent.layout.width)}
      style={[
        styles.tabsTrack,
        {
          backgroundColor: colors.chipBg,
          borderColor: colors.cardBorder,
        },
      ]}
    >
      {segW > 0 ? (
        <Animated.View
          style={[styles.tabsIndicator, { backgroundColor: colors.brandPrimary }, indicatorStyle]}
        />
      ) : null}
      {items.map((item) => {
        const active = item.key === value;
        return (
          <Pressable
            key={item.key}
            accessibilityRole="tab"
            accessibilityState={{ selected: active }}
            onPress={() => {
              haptics.selection();
              onChange(item.key);
            }}
            style={styles.tabBtn}
          >
            <Text
              numberOfLines={2}
              style={[
                styles.tabBtnText,
                {
                  color: active ? colors.textOnViolet : colors.textPrimary,
                  fontFamily: active ? FontFamilies.bold : FontFamilies.semibold,
                },
              ]}
            >
              {item.label}
            </Text>
          </Pressable>
        );
      })}
    </View>
  );
}

/** Global floating Lavender Cloud toast mounted at root layout. */
export function ToastHost() {
  const current = useToastStore((s) => s.current);
  const dismiss = useToastStore((s) => s.dismiss);
  const insets = useSafeAreaInsets();
  const { colors, reduceMotion } = useTheme();

  if (!current) return null;

  const isBlush = current.tone === 'blush';
  const bg = isBlush ? colors.surfaceBlushStrong : colors.toastBg;
  const textColor = isBlush ? colors.tintedBlushText : colors.toastText;
  const iconColor = isBlush ? colors.brandPinkText : colors.brandPink;
  const Icon = isBlush ? Sparkles : current.tone === 'lavender' ? BellRing : CheckCircle2;

  return (
    <Animated.View
      entering={reduceMotion ? undefined : SlideInUp.duration(220)}
      style={[
        styles.toastWrap,
        {
          top: getSafeTopInset(insets.top) + 12,
          left: Math.max(16, insets.left + 12),
          right: Math.max(16, insets.right + 12),
        },
      ]}
      pointerEvents="box-none"
    >
      <Pressable
        accessibilityRole="alert"
        onPress={dismiss}
        style={[
          styles.toastCard,
          {
            backgroundColor: bg,
            borderColor: isBlush ? colors.brandPink : colors.brandLavender,
          },
        ]}
      >
        <View style={[styles.toastIcon, { backgroundColor: colors.surfaceTintedLavender }]}>
          <Icon size={18} color={iconColor} />
        </View>
        <View style={styles.flex}>
          <Text numberOfLines={2} style={[styles.toastTitle, { color: textColor }]}>
            {current.title}
          </Text>
          {current.message ? (
            <Text numberOfLines={3} style={[styles.toastMsg, { color: textColor }]}>
              {current.message}
            </Text>
          ) : null}
        </View>
      </Pressable>
    </Animated.View>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  sheetBackdrop: {
    flex: 1,
    justifyContent: 'flex-end',
    alignItems: 'center',
  },
  sheetContainer: {
    width: '100%',
    maxWidth: 600,
    borderTopLeftRadius: Radii.cardLarge,
    borderTopRightRadius: Radii.cardLarge,
    borderWidth: 1,
    paddingTop: 12,
    overflow: 'hidden',
    ...Shadows.elevated,
  },
  handleBar: {
    width: 44,
    height: 5,
    borderRadius: 99,
    alignSelf: 'center',
    marginBottom: 14,
  },
  sheetHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    marginBottom: 14,
  },
  sheetTitle: {
    fontFamily: FontFamilies.bold,
    fontSize: 19,
  },
  sheetSub: {
    fontFamily: FontFamilies.regular,
    fontSize: 13,
    marginTop: 2,
  },
  closeCircle: {
    width: 36,
    height: 36,
    borderRadius: 18,
    alignItems: 'center',
    justifyContent: 'center',
  },
  sheetScroll: {
    gap: 12,
    paddingBottom: 12,
  },
  tabsTrack: {
    flexDirection: 'row',
    alignItems: 'center',
    padding: 4,
    borderRadius: Radii.pill,
    borderWidth: 1,
    minHeight: 46,
    position: 'relative',
  },
  tabsIndicator: {
    position: 'absolute',
    left: 4,
    top: 4,
    bottom: 4,
    borderRadius: Radii.pill,
  },
  tabBtn: {
    flex: 1,
    minHeight: 40,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 10,
    paddingVertical: 6,
    zIndex: 2,
  },
  tabBtnText: {
    fontSize: 13,
    textAlign: 'center',
  },
  toastWrap: {
    position: 'absolute',
    alignItems: 'center',
    zIndex: 100,
  },
  toastCard: {
    width: '100%',
    maxWidth: 480,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    paddingHorizontal: 16,
    paddingVertical: 12,
    borderRadius: Radii.card,
    borderWidth: 1,
    ...Shadows.elevated,
  },
  toastIcon: {
    width: 34,
    height: 34,
    borderRadius: 17,
    alignItems: 'center',
    justifyContent: 'center',
  },
  toastTitle: {
    fontFamily: FontFamilies.bold,
    fontSize: 14,
  },
  toastMsg: {
    fontFamily: FontFamilies.regular,
    fontSize: 12,
    opacity: 0.9,
    marginTop: 1,
  },
});
