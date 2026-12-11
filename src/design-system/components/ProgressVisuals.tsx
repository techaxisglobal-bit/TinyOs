import React, { memo, useEffect } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import Animated, {
  cancelAnimation,
  Easing,
  useAnimatedProps,
  useAnimatedStyle,
  useSharedValue,
  withTiming,
} from 'react-native-reanimated';
import Svg, { Circle } from 'react-native-svg';

import { useTheme } from '../theme/useTheme';
import { FontFamilies, Palette, Radii } from '../tokens';

const AnimatedCircle = Animated.createAnimatedComponent(Circle);

export interface CloudProgressBarProps {
  progress: number; // 0 to 1
  height?: number;
  fillColor?: string;
}

function CloudProgressBarComponent({
  progress,
  height = 10,
  fillColor = Palette.violet,
}: CloudProgressBarProps) {
  const { colors, reduceMotion } = useTheme();
  const clamped = Math.max(0, Math.min(1, progress));
  const widthPct = useSharedValue(reduceMotion ? clamped * 100 : 0);

  useEffect(() => {
    widthPct.value = reduceMotion
      ? clamped * 100
      : withTiming(clamped * 100, { duration: 280, easing: Easing.out(Easing.cubic) });
    return () => cancelAnimation(widthPct);
  }, [clamped, reduceMotion, widthPct]);

  const fillStyle = useAnimatedStyle(() => ({
    width: `${widthPct.value}%`,
  }));

  return (
    <View
      style={[
        styles.barTrack,
        {
          height,
          borderRadius: Radii.pill,
          backgroundColor: colors.progressTrack,
        },
      ]}
    >
      <Animated.View
        style={[
          styles.barFill,
          fillStyle,
          {
            backgroundColor: fillColor,
            borderRadius: Radii.pill,
          },
        ]}
      />
    </View>
  );
}

export const CloudProgressBar = memo(CloudProgressBarComponent);

export interface ProgressRingProps {
  progress: number; // 0..1
  size?: number;
  strokeWidth?: number;
  label?: string;
  caption?: string;
  accentColor?: string;
}

function ProgressRingComponent({
  progress,
  size = 92,
  strokeWidth = 9,
  label,
  caption,
  accentColor = Palette.violet,
}: ProgressRingProps) {
  const { colors, reduceMotion } = useTheme();
  const clamped = Math.max(0, Math.min(1, progress));
  const radius = (size - strokeWidth) / 2;
  const circumference = 2 * Math.PI * radius;

  const animatedProgress = useSharedValue(reduceMotion ? clamped : 0);

  useEffect(() => {
    animatedProgress.value = reduceMotion
      ? clamped
      : withTiming(clamped, { duration: 480, easing: Easing.out(Easing.cubic) });
    return () => cancelAnimation(animatedProgress);
  }, [animatedProgress, clamped, reduceMotion]);

  const animatedProps = useAnimatedProps(() => ({
    strokeDashoffset: circumference * (1 - animatedProgress.value),
  }));

  const pctText = label ?? `${Math.round(clamped * 100)}%`;

  return (
    <View style={[styles.ringContainer, { width: size, height: size }]}>
      <Svg width={size} height={size} style={styles.svgRotate}>
        <Circle
          cx={size / 2}
          cy={size / 2}
          r={radius}
          stroke={colors.progressTrack}
          strokeWidth={strokeWidth}
          fill="none"
        />
        <AnimatedCircle
          cx={size / 2}
          cy={size / 2}
          r={radius}
          stroke={accentColor}
          strokeWidth={strokeWidth}
          strokeDasharray={`${circumference} ${circumference}`}
          animatedProps={animatedProps}
          strokeLinecap="round"
          fill="none"
        />
      </Svg>
      <View style={styles.ringCenter}>
        <Text maxFontSizeMultiplier={1.25} style={[styles.ringLabel, { color: colors.textPrimary }]}>
          {pctText}
        </Text>
        {caption ? (
          <Text maxFontSizeMultiplier={1.2} numberOfLines={1} style={[styles.ringCaption, { color: colors.textMuted }]}>
            {caption}
          </Text>
        ) : null}
      </View>
    </View>
  );
}

export const ProgressRing = memo(ProgressRingComponent);

const styles = StyleSheet.create({
  barTrack: {
    width: '100%',
    overflow: 'hidden',
  },
  barFill: {
    height: '100%',
  },
  ringContainer: {
    alignItems: 'center',
    justifyContent: 'center',
  },
  svgRotate: {
    transform: [{ rotate: '-90deg' }],
  },
  ringCenter: {
    position: 'absolute',
    alignItems: 'center',
    justifyContent: 'center',
  },
  ringLabel: {
    fontFamily: FontFamilies.bold,
    fontSize: 18,
    fontVariant: ['tabular-nums'],
  },
  ringCaption: {
    fontFamily: FontFamilies.medium,
    fontSize: 10,
  },
});
