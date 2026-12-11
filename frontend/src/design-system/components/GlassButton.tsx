import { LinearGradient } from 'expo-linear-gradient';
import React, { memo, useCallback, useEffect, useMemo } from 'react';
import {
  ActivityIndicator,
  Pressable,
  StyleSheet,
  Text,
  View,
  type StyleProp,
  type ViewStyle,
} from 'react-native';
import Animated, {
  cancelAnimation,
  Easing,
  useAnimatedStyle,
  useSharedValue,
  withSequence,
  withSpring,
  withTiming,
} from 'react-native-reanimated';

import { haptics } from '@/lib/haptics';

import { useTheme } from '../theme/useTheme';
import { FontFamilies, Radii, Shadows } from '../tokens';

export type GlassButtonVariant =
  | 'primary'
  | 'secondary'
  | 'ghost'
  | 'blush'
  | 'aqua'
  | 'violet'
  | 'glass'
  | 'danger';

export interface GlassButtonProps {
  label: string;
  onPress: () => void;
  variant?: GlassButtonVariant;
  icon?: React.ReactNode;
  disabled?: boolean;
  loading?: boolean;
  style?: StyleProp<ViewStyle>;
  accessibilityLabel?: string;
  testID?: string;
}

const AnimatedPressable = Animated.createAnimatedComponent(Pressable);
const GRADIENT_START = { x: 0, y: 0 } as const;
const GRADIENT_END = { x: 1, y: 1 } as const;

function GlassButtonComponent({
  label,
  onPress,
  variant = 'primary',
  icon,
  disabled = false,
  loading = false,
  style,
  accessibilityLabel,
  testID,
}: GlassButtonProps) {
  const { colors, reduceMotion } = useTheme();
  const scale = useSharedValue(1);
  const rippleScale = useSharedValue(0.2);
  const rippleOpacity = useSharedValue(0);

  useEffect(() => {
    return () => {
      cancelAnimation(scale);
      cancelAnimation(rippleScale);
      cancelAnimation(rippleOpacity);
    };
  }, [rippleOpacity, rippleScale, scale]);

  const animatedStyle = useAnimatedStyle(() => ({
    transform: [{ scale: scale.value }],
    opacity: disabled ? 0.55 : 1,
  }));

  const rippleStyle = useAnimatedStyle(() => ({
    transform: [{ scale: rippleScale.value }],
    opacity: rippleOpacity.value,
  }));

  const palette = useMemo<
    Record<
      GlassButtonVariant,
      { colors: [string, string]; text: string; borderColor?: string; rippleColor: string }
    >
  >(
    () => ({
      primary: {
        colors: colors.gradientPrimary,
        text: colors.textOnViolet,
        rippleColor: colors.brandLavender,
      },
      violet: {
        colors: [colors.brandPrimaryRich, colors.brandPrimaryText],
        text: colors.textOnViolet,
        rippleColor: colors.brandLavender,
      },
      aqua: {
        colors: colors.gradientPrimary,
        text: colors.textOnViolet,
        rippleColor: colors.brandLavender,
      },
      secondary: {
        colors: colors.gradientSecondary,
        text: colors.textPrimary,
        borderColor: colors.brandLavender,
        rippleColor: colors.brandLavender,
      },
      blush: {
        colors: colors.gradientBlush,
        text: colors.textOnBrightBlush,
        borderColor: colors.brandPink,
        rippleColor: colors.brandLavender,
      },
      danger: {
        colors: colors.gradientDanger,
        text: colors.textOnViolet,
        rippleColor: colors.brandPink,
      },
      ghost: {
        colors: ['transparent', 'transparent'],
        text: colors.linkText,
        borderColor: colors.chipBorder,
        rippleColor: colors.brandLavender,
      },
      glass: {
        colors: [colors.glassFillElevated, colors.glassFill],
        text: colors.textPrimary,
        borderColor: colors.cardBorder,
        rippleColor: colors.brandLavender,
      },
    }),
    [colors]
  );

  const current = palette[variant];
  const hasOutline = Boolean(current.borderColor);

  const handlePress = useCallback(() => {
    haptics.medium();
    onPress();
  }, [onPress]);

  const handlePressIn = useCallback(() => {
    if (reduceMotion) return;
    scale.set(withSpring(0.96, { damping: 16, stiffness: 360 }));
    rippleScale.set(0.25);
    rippleOpacity.set(0.36);
    rippleScale.set(
      withTiming(1.9, { duration: 260, easing: Easing.out(Easing.cubic) })
    );
    rippleOpacity.set(
      withSequence(
        withTiming(0.28, { duration: 90 }),
        withTiming(0, { duration: 200, easing: Easing.out(Easing.ease) })
      )
    );
  }, [reduceMotion, rippleOpacity, rippleScale, scale]);

  const handlePressOut = useCallback(() => {
    scale.set(withSpring(1, { damping: 16, stiffness: 320 }));
  }, [scale]);

  return (
    <AnimatedPressable
      testID={testID}
      accessibilityRole="button"
      accessibilityLabel={accessibilityLabel ?? label}
      accessibilityState={{ disabled: disabled || loading }}
      disabled={disabled || loading}
      onPress={handlePress}
      onPressIn={handlePressIn}
      onPressOut={handlePressOut}
      style={[
        styles.base,
        variant === 'ghost' && styles.noShadow,
        animatedStyle,
        style,
      ]}
    >
      <LinearGradient
        colors={current.colors}
        start={GRADIENT_START}
        end={GRADIENT_END}
        style={[
          styles.gradient,
          hasOutline && {
            borderWidth: 1.25,
            borderColor: current.borderColor,
          },
        ]}
      >
        {/* Soft Lavender press ripple */}
        <Animated.View
          pointerEvents="none"
          style={[
            styles.rippleOverlay,
            rippleStyle,
            { backgroundColor: current.rippleColor },
          ]}
        />

        {loading ? (
          <ActivityIndicator color={current.text} size="small" />
        ) : (
          <View style={styles.row}>
            {icon}
            <Text style={[styles.label, { color: current.text }]}>{label}</Text>
          </View>
        )}
      </LinearGradient>
    </AnimatedPressable>
  );
}

export const GlassButton = memo(GlassButtonComponent);

const styles = StyleSheet.create({
  base: {
    minHeight: 48,
    borderRadius: Radii.pill,
    overflow: 'hidden',
    ...Shadows.soft,
  },
  noShadow: {
    shadowOpacity: 0,
    elevation: 0,
  },
  gradient: {
    minHeight: 48,
    paddingHorizontal: 20,
    paddingVertical: 12,
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: Radii.pill,
    overflow: 'hidden',
  },
  rippleOverlay: {
    position: 'absolute',
    width: 140,
    height: 140,
    borderRadius: 70,
  },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    flexShrink: 1,
  },
  label: {
    fontFamily: FontFamilies.semibold,
    fontSize: 15,
    letterSpacing: 0.15,
    flexShrink: 1,
    textAlign: 'center',
  },
});
