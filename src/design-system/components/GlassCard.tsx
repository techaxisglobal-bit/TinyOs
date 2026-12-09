import { BackdropFilter, Blur, Canvas, Fill } from '@shopify/react-native-skia';
import { BlurView } from 'expo-blur';
import { LinearGradient } from 'expo-linear-gradient';
import React, { useState } from 'react';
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
  useAnimatedStyle,
  useSharedValue,
  withSpring,
} from 'react-native-reanimated';

import { haptics } from '@/lib/haptics';

import { useTinyTheme } from '../theme/useTinyTheme';
import { Radii } from '../tokens';

export interface GlassCardProps {
  children: React.ReactNode;
  style?: StyleProp<ViewStyle>;
  contentStyle?: StyleProp<ViewStyle>;
  radius?: number;
  elevated?: boolean;
  tintColor?: string;
  shadowTint?: string;
  onPress?: () => void;
  onLongPress?: () => void;
  accessibilityLabel?: string;
  accessibilityHint?: string;
  testID?: string;
}

const AnimatedPressable = Animated.createAnimatedComponent(Pressable);

export function GlassCard({
  children,
  style,
  contentStyle,
  radius = Radii.card,
  elevated = false,
  tintColor,
  shadowTint,
  onPress,
  onLongPress,
  accessibilityLabel,
  accessibilityHint,
  testID,
}: GlassCardProps) {
  const { tokens, isDark, reduceMotion } = useTinyTheme();
  const [size, setSize] = useState({ width: 0, height: 0 });
  const scale = useSharedValue(1);
  const refraction = useSharedValue(0);

  const animatedStyle = useAnimatedStyle(() => ({
    transform: [{ scale: scale.value }],
  }));

  const refractionStyle = useAnimatedStyle(() => ({
    opacity: refraction.value,
  }));

  const handleLayout = (e: LayoutChangeEvent) => {
    const w = Math.round(e.nativeEvent.layout.width);
    const h = Math.round(e.nativeEvent.layout.height);
    if (Math.abs(w - size.width) >= 2 || Math.abs(h - size.height) >= 2) {
      setSize({ width: w, height: h });
    }
  };

  const handlePressIn = () => {
    if (!onPress && !onLongPress) return;
    if (!reduceMotion) {
      scale.set(withSpring(0.982, { damping: 18, stiffness: 360 }));
      refraction.set(withSpring(1, { damping: 20, stiffness: 320 }));
    }
  };

  const handlePressOut = () => {
    if (!onPress && !onLongPress) return;
    scale.set(withSpring(1, { damping: 16, stiffness: 300 }));
    refraction.set(withSpring(0, { damping: 18, stiffness: 280 }));
  };

  const fill = tintColor ?? (elevated ? tokens.glassFillElevated : tokens.glassFill);

  const inner = (
    <View
      onLayout={handleLayout}
      style={[
        styles.wrapper,
        {
          borderRadius: radius,
          shadowColor: shadowTint ?? tokens.shadowColor,
        },
      ]}
    >
      {/* Platform-adaptive glass backdrop */}
      {Platform.OS === 'ios' ? (
        <BlurView
          intensity={elevated ? 48 : 34}
          tint={isDark ? 'dark' : 'light'}
          style={[StyleSheet.absoluteFill, { borderRadius: radius, overflow: 'hidden' }]}
        />
      ) : Platform.OS === 'android' && size.width > 0 && size.height > 0 ? (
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
        colors={[tokens.specularStart, 'rgba(255,255,255,0.06)', tokens.specularEnd]}
        start={{ x: 0, y: 0 }}
        end={{ x: 1, y: 1 }}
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
      {(onPress || onLongPress) && (
        <Animated.View
          pointerEvents="none"
          style={[
            StyleSheet.absoluteFill,
            refractionStyle,
            {
              borderRadius: radius,
              backgroundColor: isDark
                ? 'rgba(255, 255, 255, 0.08)'
                : 'rgba(255, 255, 255, 0.36)',
            },
          ]}
        />
      )}

      <View style={[styles.content, { borderRadius: radius }, contentStyle]}>{children}</View>
    </View>
  );

  if (onPress || onLongPress) {
    return (
      <AnimatedPressable
        testID={testID}
        accessibilityRole="button"
        accessibilityLabel={accessibilityLabel}
        accessibilityHint={accessibilityHint}
        onPress={() => {
          haptics.light();
          onPress?.();
        }}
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

const styles = StyleSheet.create({
  interactiveMin: {
    minHeight: 44,
  },
  wrapper: {
    overflow: 'hidden',
    shadowOffset: { width: 0, height: 10 },
    shadowOpacity: 0.22,
    shadowRadius: 20,
    elevation: 5,
  },
  content: {
    padding: 16,
  },
});

