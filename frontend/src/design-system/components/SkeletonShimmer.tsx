import { LinearGradient } from 'expo-linear-gradient';
import React, { memo, useEffect } from 'react';
import { StyleSheet, View, type DimensionValue } from 'react-native';
import Animated, {
  cancelAnimation,
  Easing,
  useAnimatedStyle,
  useSharedValue,
  withRepeat,
  withTiming,
} from 'react-native-reanimated';

import { useTheme } from '../theme/useTheme';
import { Radii } from '../tokens';

export interface SkeletonShimmerProps {
  width?: DimensionValue;
  height?: number;
  borderRadius?: number;
}

/**
 * Shimmering Lavender (#C9C0F0) -> Cloud White (#F8F6FC) skeleton loader.
 */
function SkeletonShimmerComponent({
  width = '100%',
  height = 72,
  borderRadius = Radii.card,
}: SkeletonShimmerProps) {
  const { colors, reduceMotion } = useTheme();
  const translateX = useSharedValue(-160);
  const pulseOpacity = useSharedValue(0.65);

  useEffect(() => {
    if (reduceMotion) return;
    translateX.value = withRepeat(
      withTiming(260, { duration: 1350, easing: Easing.inOut(Easing.ease) }),
      -1,
      false
    );
    pulseOpacity.value = withRepeat(withTiming(0.92, { duration: 950 }), -1, true);
    return () => {
      cancelAnimation(translateX);
      cancelAnimation(pulseOpacity);
    };
  }, [pulseOpacity, reduceMotion, translateX]);

  const shimmerStyle = useAnimatedStyle(() => ({
    transform: [{ translateX: translateX.value }],
  }));

  const boxStyle = useAnimatedStyle(() => ({
    opacity: pulseOpacity.value,
  }));

  const baseColor = colors.surface;
  const shimmerColors = colors.skeletonShimmer;

  return (
    <Animated.View
      style={[
        styles.box,
        boxStyle,
        {
          width,
          height,
          borderRadius,
          backgroundColor: baseColor,
        },
      ]}
    >
      <View pointerEvents="none" style={StyleSheet.absoluteFill}>
        <Animated.View style={[styles.glide, shimmerStyle]}>
          <LinearGradient
            colors={shimmerColors}
            start={{ x: 0, y: 0.5 }}
            end={{ x: 1, y: 0.5 }}
            style={styles.gradient}
          />
        </Animated.View>
      </View>
    </Animated.View>
  );
}

export const SkeletonShimmer = memo(SkeletonShimmerComponent);

const styles = StyleSheet.create({
  box: {
    overflow: 'hidden',
  },
  glide: {
    width: 180,
    height: '100%',
  },
  gradient: {
    flex: 1,
  },
});
