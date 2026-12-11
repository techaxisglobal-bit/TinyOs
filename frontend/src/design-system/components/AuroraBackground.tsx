import { Canvas, Fill, Shader, Skia } from '@shopify/react-native-skia';
import { LinearGradient } from 'expo-linear-gradient';
import React, { memo, useEffect, useMemo } from 'react';
import { Platform, StyleSheet, useWindowDimensions, View } from 'react-native';
import {
  cancelAnimation,
  useDerivedValue,
  useSharedValue,
  withRepeat,
  withTiming,
} from 'react-native-reanimated';

import { useAppStore } from '@/stores/appStore';

import { useTheme } from '../theme/useTheme';
import { getAuroraPalette, getTimeOfDay } from '../tokens';

const AURORA_SKSL = `
uniform float2 u_resolution;
uniform float u_time;
uniform vec3 u_c1;
uniform vec3 u_c2;
uniform vec3 u_c3;

half4 main(vec2 fragCoord) {
  vec2 uv = fragCoord / max(u_resolution, vec2(1.0, 1.0));
  float t = u_time * 0.25;
  float wave1 = 0.5 + 0.5 * sin(uv.x * 2.6 + t + cos(uv.y * 2.1 - t * 0.7));
  float wave2 = 0.5 + 0.5 * cos(uv.y * 2.4 - t * 0.8 + sin(uv.x * 1.9 + t * 0.5));
  vec3 col = mix(u_c1, u_c2, smoothstep(0.1, 0.9, wave1));
  col = mix(col, u_c3, smoothstep(0.15, 0.88, wave2) * 0.65);
  return half4(col, 1.0);
}
`;

function hexToRgbTuple(hex: string): [number, number, number] {
  const clean = hex.replace('#', '');
  const num = parseInt(clean, 16);
  if (Number.isNaN(num)) return [0.95, 0.95, 0.98];
  return [((num >> 16) & 255) / 255, ((num >> 8) & 255) / 255, (num & 255) / 255];
}

function AuroraBackgroundComponent() {
  const { width, height } = useWindowDimensions();
  const { colors, isDark, reduceMotion } = useTheme();
  const role = useAppStore((s) => s.currentUser?.role ?? null);
  const timeOfDay = useMemo(() => getTimeOfDay(), []);
  const [c1, c2, c3] = useMemo(
    () => getAuroraPalette(role, timeOfDay, isDark),
    [isDark, role, timeOfDay]
  );

  const time = useSharedValue(0);

  useEffect(() => {
    if (reduceMotion) {
      cancelAnimation(time);
      time.value = 0;
      return;
    }
    time.value = withRepeat(withTiming(Math.PI * 4, { duration: 24000 }), -1, true);
    return () => cancelAnimation(time);
  }, [reduceMotion, time]);

  const effect = useMemo(() => {
    if (Platform.OS === 'web') return null;
    try {
      return Skia.RuntimeEffect.Make(AURORA_SKSL);
    } catch {
      return null;
    }
  }, []);

  const rgb1 = useMemo(() => hexToRgbTuple(c1), [c1]);
  const rgb2 = useMemo(() => hexToRgbTuple(c2), [c2]);
  const rgb3 = useMemo(() => hexToRgbTuple(c3), [c3]);

  const uniforms = useDerivedValue(() => ({
    u_resolution: [width, height],
    u_time: time.value,
    u_c1: rgb1,
    u_c2: rgb2,
    u_c3: rgb3,
  }));

  if (isDark) {
    return <View pointerEvents="none" style={[StyleSheet.absoluteFill, { backgroundColor: colors.background }]} />;
  }

  if (!effect || reduceMotion || Platform.OS === 'web') {
    return (
      <View pointerEvents="none" style={StyleSheet.absoluteFill}>
        <LinearGradient
          colors={[c1, c2, c3]}
          start={{ x: 0.05, y: 0.0 }}
          end={{ x: 0.95, y: 1.0 }}
          style={StyleSheet.absoluteFill}
        />
      </View>
    );
  }

  return (
    <View pointerEvents="none" style={StyleSheet.absoluteFill}>
      <Canvas style={StyleSheet.absoluteFill}>
        <Fill>
          <Shader source={effect} uniforms={uniforms} />
        </Fill>
      </Canvas>
    </View>
  );
}

export const AuroraBackground = memo(AuroraBackgroundComponent);

