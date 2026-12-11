import { AlertTriangle, Users } from 'lucide-react-native';
import React, { useEffect } from 'react';
import { PixelRatio, Pressable, StyleSheet, Text, View } from 'react-native';
import Animated, {
  cancelAnimation,
  useAnimatedStyle,
  useSharedValue,
  withRepeat,
  withSequence,
  withSpring,
  withTiming,
} from 'react-native-reanimated';

import { haptics } from '@/lib/haptics';
import type { Classroom } from '@/lib/types/domain';
import type { RatioStatus } from '@/stores/appStore';

import { useTheme } from '../theme/useTheme';
import { FontFamilies } from '../tokens';

export interface RoomBubbleProps {
  classroom: Classroom;
  ratio: RatioStatus;
  onPress: () => void;
}

export function RoomBubble({ classroom, ratio, onPress }: RoomBubbleProps) {
  const { colors, reduceMotion } = useTheme();
  const wobble = useSharedValue(0);
  const floatY = useSharedValue(0);

  const tokenColorMap = {
    coral: colors.brandPinkText,
    aqua: colors.brandPrimaryText,
    violet: colors.brandPrimary,
    sun: colors.textPrimary,
  };

  const fontScale = Math.min(1.28, Math.max(1, PixelRatio.getFontScale?.() ?? 1));
  const baseSize = 148 + Math.round(ratio.utilization * 26);
  const bubbleDiameter = Math.round(Math.min(184, Math.max(142, baseSize)) * fontScale);

  useEffect(() => {
    if (reduceMotion) {
      cancelAnimation(wobble);
      cancelAnimation(floatY);
      wobble.value = 0;
      floatY.value = 0;
      return;
    }

    floatY.value = withRepeat(
      withSequence(withTiming(-4, { duration: 2200 }), withTiming(4, { duration: 2200 })),
      -1,
      true
    );

    if (ratio.isOverRatio) {
      wobble.value = withRepeat(
        withSequence(
          withTiming(-2.2, { duration: 240 }),
          withTiming(2.2, { duration: 240 }),
          withTiming(0, { duration: 220 })
        ),
        -1,
        false
      );
    } else {
      cancelAnimation(wobble);
      wobble.value = withSpring(0);
    }

    return () => {
      cancelAnimation(wobble);
      cancelAnimation(floatY);
    };
  }, [ratio.isOverRatio, reduceMotion, wobble, floatY]);

  const animStyle = useAnimatedStyle(() => ({
    transform: [{ translateY: floatY.value }, { rotate: `${wobble.value}deg` }],
  }));

  const accent = ratio.isOverRatio ? colors.brandPinkText : tokenColorMap[classroom.colorToken];
  const fill = ratio.isOverRatio ? colors.surfaceTintedBlush : colors.cardBg;

  return (
    <Animated.View style={animStyle}>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={`${classroom.name}: ${ratio.presentCount} of ${ratio.maxAllowed} max ratio`}
        onPress={() => {
          haptics.light();
          onPress();
        }}
        style={[
          styles.bubble,
          {
            width: bubbleDiameter,
            height: bubbleDiameter,
            borderRadius: bubbleDiameter / 2,
            backgroundColor: fill,
            borderColor: accent,
            shadowColor: accent,
          },
        ]}
      >
        <View style={[styles.glowRing, { borderColor: colors.cardBorder }]} />

        <Text
          numberOfLines={1}
          maxFontSizeMultiplier={1.3}
          style={[styles.roomName, { color: ratio.isOverRatio ? colors.tintedBlushText : colors.textPrimary }]}
        >
          {classroom.name}
        </Text>

        <Text maxFontSizeMultiplier={1.25} style={[styles.headcount, { color: accent }]}>
          {ratio.presentCount}
          <Text
            maxFontSizeMultiplier={1.25}
            style={[
              styles.maxCount,
              { color: ratio.isOverRatio ? colors.tintedBlushMuted : colors.textMuted },
            ]}
          >
            /{ratio.maxAllowed}
          </Text>
        </Text>

        <View style={styles.metaPill}>
          {ratio.isOverRatio ? (
            <AlertTriangle size={12} color={colors.brandPinkText} />
          ) : (
            <Users size={12} color={colors.textSecondary} />
          )}
          <Text
            maxFontSizeMultiplier={1.25}
            style={[
              styles.metaText,
              { color: ratio.isOverRatio ? colors.tintedBlushMuted : colors.textSecondary },
            ]}
          >
            {ratio.staffCount} staff · {classroom.targetRatioChildren}:1
          </Text>
        </View>
      </Pressable>
    </Animated.View>
  );
}

const styles = StyleSheet.create({
  bubble: {
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 2,
    padding: 14,
    gap: 4,
    shadowOffset: { width: 0, height: 12 },
    shadowOpacity: 0.28,
    shadowRadius: 22,
    elevation: 6,
  },
  glowRing: {
    ...StyleSheet.absoluteFill,
    margin: 6,
    borderRadius: 999,
    borderWidth: 1,
  },
  roomName: {
    fontFamily: FontFamilies.bold,
    fontSize: 15,
  },
  headcount: {
    fontFamily: FontFamilies.extrabold,
    fontSize: 32,
    fontVariant: ['tabular-nums'],
    lineHeight: 36,
  },
  maxCount: {
    fontFamily: FontFamilies.semibold,
    fontSize: 18,
  },
  metaPill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    marginTop: 2,
  },
  metaText: {
    fontFamily: FontFamilies.medium,
    fontSize: 11,
    fontVariant: ['tabular-nums'],
  },
});

