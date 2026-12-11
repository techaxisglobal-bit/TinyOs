import { Check } from 'lucide-react-native';
import React, { memo, useCallback, useEffect } from 'react';
import {
  Pressable,
  StyleSheet,
  Text,
  View,
  type StyleProp,
  type ViewStyle,
} from 'react-native';
import Animated, {
  cancelAnimation,
  useAnimatedStyle,
  useSharedValue,
  withSpring,
} from 'react-native-reanimated';

import { haptics } from '@/lib/haptics';

import { Palette } from '../colors';
import { useTheme } from '../theme/useTheme';
import { FontFamilies, Radii } from '../tokens';

export type CloudChipTone = 'lavender' | 'violet' | 'blush';

export interface CloudChipProps {
  label: string;
  selected?: boolean;
  tone?: CloudChipTone;
  icon?: React.ReactNode;
  onPress?: () => void;
  style?: StyleProp<ViewStyle>;
  accessibilityLabel?: string;
}

/**
 * Fully rounded Lavender Cloud pill chip with >= 36px/44px accessible interactive height.
 */
function CloudChipComponent({
  label,
  selected = false,
  tone = 'lavender',
  icon,
  onPress,
  style,
  accessibilityLabel,
}: CloudChipProps) {
  const { colors } = useTheme();

  const bg = selected
    ? tone === 'blush'
      ? colors.brandPink
      : colors.brandPrimary
    : tone === 'blush'
      ? colors.surfaceTintedBlush
      : colors.chipBg;

  const textColor = selected
    ? tone === 'blush'
      ? colors.textOnBrightBlush
      : colors.textOnViolet
    : tone === 'blush'
      ? colors.tintedBlushText
      : colors.chipText;

  const borderColor = selected
    ? tone === 'blush'
      ? colors.brandPink
      : colors.brandPrimary
    : tone === 'blush'
      ? colors.brandPinkText
      : colors.chipBorder;

  const handlePress = useCallback(() => {
    if (!onPress) return;
    haptics.selection();
    onPress();
  }, [onPress]);

  if (onPress) {
    return (
      <Pressable
        accessibilityRole="button"
        accessibilityState={{ selected }}
        accessibilityLabel={accessibilityLabel ?? label}
        onPress={handlePress}
        style={({ pressed }) => [
          styles.chipInteractive,
          { backgroundColor: bg, borderColor },
          pressed && styles.chipPressed,
          style,
        ]}
      >
        {icon}
        <Text
          style={[
            styles.chipText,
            {
              color: textColor,
              fontFamily: selected ? FontFamilies.bold : FontFamilies.semibold,
            },
          ]}
        >
          {label}
        </Text>
      </Pressable>
    );
  }

  return (
    <View style={[styles.chipStatic, { backgroundColor: bg, borderColor }, style]}>
      {icon}
      <Text style={[styles.chipText, { color: textColor }]}>
        {label}
      </Text>
    </View>
  );
}

export const CloudChip = memo(CloudChipComponent);

export interface CloudBadgeProps {
  label: string;
  tone?: 'violet' | 'lavender' | 'blush' | 'navy';
  dot?: boolean;
  style?: StyleProp<ViewStyle>;
}

function CloudBadgeComponent({ label, tone = 'lavender', dot = false, style }: CloudBadgeProps) {
  const { colors } = useTheme();

  const palette = {
    violet: { bg: colors.brandPrimary, text: colors.textOnViolet },
    lavender: {
      bg: colors.surfaceTintedLavender,
      text: colors.tintedLavenderText,
    },
    blush: { bg: colors.brandPink, text: colors.textOnBrightBlush },
    navy: { bg: colors.surfaceElevated, text: colors.textPrimary },
  }[tone];

  return (
    <View style={[styles.badge, { backgroundColor: palette.bg }, style]}>
      {dot ? (
        <View
          style={[
            styles.badgeDot,
            { backgroundColor: tone === 'blush' ? colors.textOnBrightBlush : colors.brandPink },
          ]}
        />
      ) : null}
      <Text style={[styles.badgeText, { color: palette.text }]}>
        {label}
      </Text>
    </View>
  );
}

export const CloudBadge = memo(CloudBadgeComponent);

export interface CloudAvatarProps {
  name: string;
  size?: number;
  backgroundColor?: string;
  ringColor?: string;
  showOnlineDot?: boolean;
}

function CloudAvatarComponent({
  name,
  size = 44,
  backgroundColor = Palette.violet,
  ringColor,
  showOnlineDot = false,
}: CloudAvatarProps) {
  const parts = name.trim().split(/\s+/);
  const initials =
    parts.length >= 2
      ? `${parts[0][0] ?? ''}${parts[1][0] ?? ''}`.toUpperCase()
      : (parts[0]?.slice(0, 2) ?? 'TO').toUpperCase();

  const useDarkText = backgroundColor === Palette.lavender || backgroundColor === Palette.blushPink || backgroundColor === Palette.cloudWhite;

  return (
    <View
      style={[
        styles.avatarWrap,
        {
          width: size,
          height: size,
          borderRadius: size / 2,
          backgroundColor,
          borderWidth: ringColor ? 2.5 : 0,
          borderColor: ringColor ?? 'transparent',
        },
      ]}
    >
      <Text
        maxFontSizeMultiplier={1.25}
        style={[
          styles.avatarText,
          {
            fontSize: Math.round(size * 0.36),
            color: useDarkText ? Palette.deepNavy : Palette.pureWhite,
          },
        ]}
      >
        {initials}
      </Text>
      {showOnlineDot ? (
        <View
          style={[
            styles.onlineDot,
            {
              width: Math.max(10, Math.round(size * 0.24)),
              height: Math.max(10, Math.round(size * 0.24)),
            },
          ]}
        />
      ) : null}
    </View>
  );
}

export const CloudAvatar = memo(CloudAvatarComponent);

/** Bouncing animated checkmark on completion. */
function BouncingCheckmarkComponent({ size = 54 }: { size?: number }) {
  const { colors, reduceMotion } = useTheme();
  const scale = useSharedValue(reduceMotion ? 1 : 0.3);

  useEffect(() => {
    if (reduceMotion) return;
    scale.value = withSpring(1, { damping: 9, stiffness: 260, mass: 0.75 });
    return () => cancelAnimation(scale);
  }, [reduceMotion, scale]);

  const animStyle = useAnimatedStyle(() => ({
    transform: [{ scale: scale.value }],
  }));

  return (
    <Animated.View
      style={[
        styles.checkCircle,
        animStyle,
        {
          width: size,
          height: size,
          borderRadius: size / 2,
          backgroundColor: colors.brandPink,
          borderColor: colors.brandPrimary,
        },
      ]}
    >
      <Check size={Math.round(size * 0.52)} color={colors.textOnBrightBlush} strokeWidth={2.6} />
    </Animated.View>
  );
}

export const BouncingCheckmark = memo(BouncingCheckmarkComponent);

const styles = StyleSheet.create({
  chipInteractive: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    minHeight: 44,
    paddingHorizontal: 16,
    paddingVertical: 8,
    borderRadius: Radii.pill,
    borderWidth: 1,
  },
  chipPressed: {
    opacity: 0.8,
    transform: [{ scale: 0.97 }],
  },
  chipStatic: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    minHeight: 32,
    paddingHorizontal: 12,
    paddingVertical: 5,
    borderRadius: Radii.pill,
    borderWidth: 1,
  },
  chipText: {
    fontFamily: FontFamilies.semibold,
    fontSize: 13,
    flexShrink: 1,
    textAlign: 'center',
  },
  badge: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderRadius: Radii.pill,
  },
  badgeDot: {
    width: 7,
    height: 7,
    borderRadius: 4,
  },
  badgeText: {
    fontFamily: FontFamilies.bold,
    fontSize: 11,
    flexShrink: 1,
  },
  avatarWrap: {
    alignItems: 'center',
    justifyContent: 'center',
  },
  avatarText: {
    fontFamily: FontFamilies.bold,
  },
  onlineDot: {
    position: 'absolute',
    right: -1,
    bottom: -1,
    borderRadius: 99,
    backgroundColor: Palette.blushPink,
    borderWidth: 2,
    borderColor: Palette.pureWhite,
  },
  checkCircle: {
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 3,
  },
});
