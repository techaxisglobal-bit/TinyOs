import React, { useEffect } from 'react';
import { StyleSheet, type DimensionValue } from 'react-native';
import Animated, {
  cancelAnimation,
  useAnimatedStyle,
  useSharedValue,
  withRepeat,
  withTiming,
} from 'react-native-reanimated';

import { useTinyTheme } from '../theme/useTinyTheme';
import { Radii } from '../tokens';

export interface SkeletonShimmerProps {
  width?: DimensionValue;
  height?: number;
  borderRadius?: number;
}

export function SkeletonShimmer({
  width = '100%',
  height = 72,
  borderRadius = Radii.card,
}: SkeletonShimmerProps) {
  const { tokens, reduceMotion } = useTinyTheme();
  const opacity = useSharedValue(0.45);

  useEffect(() => {
    if (reduceMotion) return;
    opacity.value = withRepeat(withTiming(0.85, { duration: 900 }), -1, true);
    return () => cancelAnimation(opacity);
  }, [opacity, reduceMotion]);

  const animStyle = useAnimatedStyle(() => ({
    opacity: opacity.value,
  }));

  return (
    <Animated.View
      style={[
        styles.box,
        animStyle,
        {
          width,
          height,
          borderRadius,
          backgroundColor: tokens.glassFill,
        },
      ]}
    />
  );
}

const styles = StyleSheet.create({
  box: {
    overflow: 'hidden',
  },
});

