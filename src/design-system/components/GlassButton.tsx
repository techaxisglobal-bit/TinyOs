import { LinearGradient } from 'expo-linear-gradient';
import React from 'react';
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
  useAnimatedStyle,
  useSharedValue,
  withSpring,
} from 'react-native-reanimated';

import { haptics } from '@/lib/haptics';

import { useTinyTheme } from '../theme/useTinyTheme';
import { Accents, FontFamilies, Radii } from '../tokens';

export type GlassButtonVariant = 'primary' | 'aqua' | 'violet' | 'glass' | 'danger';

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

export function GlassButton({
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
  const { tokens, reduceMotion } = useTinyTheme();
  const scale = useSharedValue(1);

  const animatedStyle = useAnimatedStyle(() => ({
    transform: [{ scale: scale.value }],
    opacity: disabled ? 0.55 : 1,
  }));

  const palette: Record<GlassButtonVariant, { colors: [string, string]; text: string }> = {
    primary: { colors: ['#FF7B6B', '#FF564F'], text: '#FFFFFF' },
    aqua: { colors: ['#14B8A6', '#0D9488'], text: '#FFFFFF' },
    violet: { colors: ['#8B6EFF', '#6D4AFF'], text: '#FFFFFF' },
    danger: { colors: ['#EF4444', '#DC2626'], text: '#FFFFFF' },
    glass: {
      colors: [tokens.glassFillElevated, tokens.glassFill],
      text: tokens.textPrimary,
    },
  };

  const current = palette[variant];

  return (
    <AnimatedPressable
      testID={testID}
      accessibilityRole="button"
      accessibilityLabel={accessibilityLabel ?? label}
      accessibilityState={{ disabled: disabled || loading }}
      disabled={disabled || loading}
      onPress={() => {
        haptics.medium();
        onPress();
      }}
      onPressIn={() => {
        if (!reduceMotion) {
          scale.set(withSpring(0.96, { damping: 16, stiffness: 360 }));
        }
      }}
      onPressOut={() => {
        scale.set(withSpring(1, { damping: 16, stiffness: 320 }));
      }}
      style={[styles.base, animatedStyle, style]}
    >
      <LinearGradient
        colors={current.colors}
        start={{ x: 0, y: 0 }}
        end={{ x: 1, y: 1 }}
        style={[
          styles.gradient,
          variant === 'glass' && {
            borderWidth: 1,
            borderColor: tokens.specularStart,
          },
        ]}
      >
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

const styles = StyleSheet.create({
  base: {
    minHeight: 48,
    borderRadius: Radii.pill,
    overflow: 'hidden',
    shadowColor: Accents.coral,
    shadowOffset: { width: 0, height: 6 },
    shadowOpacity: 0.16,
    shadowRadius: 12,
    elevation: 3,
  },
  gradient: {
    minHeight: 48,
    paddingHorizontal: 20,
    paddingVertical: 12,
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: Radii.pill,
  },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
  },
  label: {
    fontFamily: FontFamilies.semibold,
    fontSize: 15,
    letterSpacing: 0.2,
  },
});

