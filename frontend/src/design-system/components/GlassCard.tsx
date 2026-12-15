import { BackdropFilter, Blur, Canvas, Fill } from '@shopify/react-native-skia';
import { BlurView } from 'expo-blur';
import { LinearGradient } from 'expo-linear-gradient';
import React, { memo, useCallback, useEffect, useMemo, useState } from 'react';
import {
  Platform,
  Pressable,
  StyleSheet,
  View,
  type LayoutChangeEvent,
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

import { useTheme } from '../theme/useTheme';
import { Radii } from '../tokens';

export interface GlassCardProps {
  children: React.ReactNode;
  style?: StyleProp<ViewStyle>;
  contentStyle?: StyleProp<ViewStyle>;
  radius?: number;
  elevated?: boolean;
  /** Enables real native blur backdrop. Defaults to `elevated` to keep dense lists fast. */
  blurBackdrop?: boolean;
  tintColor?: string;
  shadowTint?: string;
  onPress?: () => void;
  onLongPress?: () => void;
  accessibilityLabel?: string;
  accessibilityHint?: string;
  testID?: string;
}

const AnimatedPressable = Animated.createAnimatedComponent(Pressable);
const GRADIENT_START = { x: 0, y: 0 } as const;
const GRADIENT_END = { x: 1, y: 1 } as const;

function GlassCardComponent({
  children,
  style,
  contentStyle,
  radius = Radii.card,
  elevated = false,
  blurBackdrop,
  tintColor,
  shadowTint,
  onPress,
  onLongPress,
  accessibilityLabel,
  accessibilityHint,
  testID,
}: GlassCardProps) {
  const { colors, isDark, reduceMotion, reduceTransparency } = useTheme();
  const shouldRenderBlur = (blurBackdrop ?? elevated) && !reduceTransparency;
  const needsAndroidCanvasLayout = shouldRenderBlur && Platform.OS === 'android';

  const [size, setSize] = useState({ width: 0, height: 0 });
  const scale = useSharedValue(1);
  const lift = useSharedValue(0);
  const refraction = useSharedValue(0);

  useEffect(() => {
    return () => {
      cancelAnimation(scale);
      cancelAnimation(lift);
      cancelAnimation(refraction);
    };
  }, [lift, refraction, scale]);

  const flatStyle = useMemo(() => StyleSheet.flatten(style), [style]);
  const extractedGap = flatStyle?.gap;
  const extractedRowGap = flatStyle?.rowGap;

  const animatedStyle = useAnimatedStyle(() => ({
    transform: [{ translateY: lift.value }, { scale: scale.value }],
  }));

  const refractionStyle = useAnimatedStyle(() => ({
    opacity: refraction.value,
  }));

  const handleLayout = useCallback((e: LayoutChangeEvent) => {
    const w = Math.round(e.nativeEvent.layout.width);
    const h = Math.round(e.nativeEvent.layout.height);
    setSize((prev) => {
      if (Math.abs(w - prev.width) < 2 && Math.abs(h - prev.height) < 2) {
        return prev;
      }
      return { width: w, height: h };
    });
  }, []);

  const isInteractive = Boolean(onPress || onLongPress);

  const handlePressIn = useCallback(() => {
    if (!isInteractive || reduceMotion) return;
    scale.set(withSpring(0.985, { damping: 18, stiffness: 360 }));
    lift.set(withSpring(-2, { damping: 18, stiffness: 300 }));
    refraction.set(withSpring(1, { damping: 20, stiffness: 320 }));
  }, [isInteractive, lift, reduceMotion, refraction, scale]);

  const handlePressOut = useCallback(() => {
    if (!isInteractive) return;
    scale.set(withSpring(1, { damping: 16, stiffness: 300 }));
    lift.set(withSpring(0, { damping: 16, stiffness: 280 }));
    refraction.set(withSpring(0, { damping: 18, stiffness: 280 }));
  }, [isInteractive, lift, refraction, scale]);

  const handlePress = useCallback(() => {
    if (!onPress) return;
    haptics.light();
    onPress();
  }, [onPress]);

  const fill =
    tintColor ??
    (reduceTransparency
      ? colors.glassFillOpaque
      : elevated
        ? colors.glassFillElevated
        : colors.cardBg);

  const specularColors = useMemo(
    () => [colors.specularStart, colors.specularMid, colors.specularEnd] as const,
    [colors.specularEnd, colors.specularMid, colors.specularStart]
  );

  const wrapperStyle = useMemo(
    () => [
      styles.wrapper,
      elevated ? styles.wrapperElevatedShadow : styles.wrapperLightShadow,
      {
        borderRadius: radius,
        shadowColor: shadowTint ?? colors.shadowColor,
        borderColor: colors.cardBorder,
        borderWidth: 1,
      },
    ],
    [colors.cardBorder, colors.shadowColor, elevated, radius, shadowTint]
  );

  const resolvedContentStyle = useMemo(
    () => [
      styles.content,
      { borderRadius: radius },
      extractedGap !== undefined ? { gap: extractedGap } : null,
      extractedRowGap !== undefined ? { rowGap: extractedRowGap } : null,
      contentStyle,
    ],
    [contentStyle, extractedGap, extractedRowGap, radius]
  );

  const inner = (
    <View
      onLayout={needsAndroidCanvasLayout ? handleLayout : undefined}
      style={wrapperStyle}
    >
      {/* Native blur backdrop on elevated/hero glass cards; fast translucent fill on list rows */}
      {shouldRenderBlur && Platform.OS === 'ios' ? (
        <View
          pointerEvents="none"
          style={[StyleSheet.absoluteFill, { borderRadius: radius, overflow: 'hidden' }]}
        >
          <BlurView
            intensity={elevated ? 48 : 34}
            tint={isDark ? 'dark' : 'light'}
            style={StyleSheet.absoluteFill}
          />
        </View>
      ) : needsAndroidCanvasLayout && size.width > 0 && size.height > 0 ? (
        <View
          pointerEvents="none"
          style={[StyleSheet.absoluteFill, { borderRadius: radius, overflow: 'hidden' }]}
        >
          <Canvas pointerEvents="none" style={StyleSheet.absoluteFill}>
            <BackdropFilter filter={<Blur blur={14} />}>
              <Fill color={fill} />
            </BackdropFilter>
          </Canvas>
        </View>
      ) : null}

      {/* Base translucent fill */}
      <View
        pointerEvents="none"
        style={[
          StyleSheet.absoluteFill,
          {
            borderRadius: radius,
            backgroundColor: fill,
          },
        ]}
      />

      {/* Specular top-left gradient edge highlight */}
      <LinearGradient
        pointerEvents="none"
        colors={specularColors}
        start={GRADIENT_START}
        end={GRADIENT_END}
        style={[
          StyleSheet.absoluteFill,
          {
            borderRadius: radius,
            padding: 1.2,
          },
        ]}
      >
        <View
          style={{
            flex: 1,
            borderRadius: Math.max(0, radius - 1.2),
            backgroundColor: 'transparent',
          }}
        />
      </LinearGradient>

      {/* Press refraction highlight */}
      {isInteractive && (
        <Animated.View
          pointerEvents="none"
          style={[
            StyleSheet.absoluteFill,
            refractionStyle,
            {
              borderRadius: radius,
              backgroundColor: colors.pressOverlay,
            },
          ]}
        />
      )}

      <View style={resolvedContentStyle}>{children}</View>
    </View>
  );

  if (isInteractive) {
    return (
      <AnimatedPressable
        testID={testID}
        accessibilityRole="button"
        accessibilityLabel={accessibilityLabel}
        accessibilityHint={accessibilityHint}
        onPress={handlePress}
        onLongPress={onLongPress}
        onPressIn={handlePressIn}
        onPressOut={handlePressOut}
        style={[styles.interactiveMin, animatedStyle, style]}
      >
        {inner}
      </AnimatedPressable>
    );
  }

  return (
    <View testID={testID} style={style}>
      {inner}
    </View>
  );
}

export const GlassCard = memo(GlassCardComponent);

const styles = StyleSheet.create({
  interactiveMin: {
    minHeight: 44,
  },
  wrapper: {
    overflow: 'hidden',
  },
  wrapperElevatedShadow: {
    shadowOffset: { width: 0, height: 8 },
    shadowOpacity: 0.2,
    shadowRadius: 18,
    elevation: 4,
  },
  wrapperLightShadow: {
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.1,
    shadowRadius: 8,
    elevation: 2,
  },
  content: {
    padding: 16,
  },
});

