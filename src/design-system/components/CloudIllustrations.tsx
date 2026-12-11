import React from 'react';
import { StyleSheet, View } from 'react-native';
import Svg, { Circle, Defs, Ellipse, LinearGradient as SvgLinearGradient, Path, Stop } from 'react-native-svg';

import { useTheme } from '../theme/useTheme';
import { Palette } from '../tokens';

/**
 * TinyOs emblem rendered strictly in Lavender Cloud palette colors:
 * soft Lavender cloud embracing a floating Violet star & Blush moon accent.
 */
export function TinyOsLogoMark({ size = 64 }: { size?: number }) {
  const { colors, isDark } = useTheme();
  return (
    <View style={[styles.wrap, { width: size, height: size }]}>
      <Svg width={size} height={size} viewBox="0 0 96 96" fill="none">
        <Defs>
          <SvgLinearGradient id="cloudGrad" x1="12" y1="22" x2="84" y2="76" gradientUnits="userSpaceOnUse">
            <Stop offset="0%" stopColor={isDark ? Palette.lavender : Palette.cloudWhite} />
            <Stop offset="100%" stopColor={Palette.lavender} />
          </SvgLinearGradient>
          <SvgLinearGradient id="violetOrb" x1="30" y1="16" x2="68" y2="54" gradientUnits="userSpaceOnUse">
            <Stop offset="0%" stopColor={Palette.violet} />
            <Stop offset="100%" stopColor={Palette.violetRich} />
          </SvgLinearGradient>
        </Defs>

        {/* Soft glow ring */}
        <Circle cx="48" cy="48" r="44" fill={Palette.violetTint} />

        {/* Back violet circle & blush bubble */}
        <Circle cx="36" cy="36" r="18" fill="url(#violetOrb)" />
        <Circle cx="67" cy="31" r="11" fill={Palette.blushPink} />

        {/* Friendly cloud silhouette */}
        <Path
          d="M28 69h40c8.837 0 16-6.94 16-15.5 0-7.795-5.94-14.245-13.68-15.335C67.87 30.89 60.83 26 52.5 26 42.283 26 34 33.835 34 43.5c0 .75.05 1.488.148 2.21C25.96 46.84 20 53.68 20 61.5 20 65.64 23.582 69 28 69Z"
          fill="url(#cloudGrad)"
          stroke={colors.brandLavender}
          strokeOpacity={0.35}
          strokeWidth={2}
        />

        {/* Twinkle star inside cloud */}
        <Path
          d="M52 43l2.2 4.8 4.8 2.2-4.8 2.2L52 57l-2.2-4.8L45 50l4.8-2.2L52 43Z"
          fill={Palette.deepNavy}
        />
      </Svg>
    </View>
  );
}

export type CloudSceneVariant = 'empty' | 'error' | 'offline' | 'celebrate' | 'welcome';

/**
 * Illustrated soft clouds, stars, and organic blobs strictly using the 5 Lavender Cloud hues.
 */
export function CloudSceneIllustration({
  variant = 'empty',
  width = 180,
  height = 120,
}: {
  variant?: CloudSceneVariant;
  width?: number;
  height?: number;
}) {
  const { colors, isDark } = useTheme();
  const cloudFill = isDark ? colors.surfaceElevated : Palette.lavenderSoft;
  const secondaryCloud = isDark ? colors.surfaceTintedLavender : Palette.lavender;
  const starColor = variant === 'celebrate' ? Palette.blushPink : Palette.violet;
  const accentBlob = variant === 'error' || variant === 'offline' ? Palette.blushPink : Palette.lavender;

  return (
    <View style={[styles.wrap, { width, height }]}>
      <Svg width={width} height={height} viewBox="0 0 180 120" fill="none">
        {/* Background soft blob */}
        <Ellipse cx="90" cy="64" rx="74" ry="44" fill={Palette.violetTint} />
        <Circle cx="136" cy="36" r="18" fill={accentBlob} fillOpacity={0.55} />
        <Circle cx="44" cy="40" r="14" fill={Palette.lavender} fillOpacity={0.55} />

        {/* Secondary drifted cloud */}
        <Path
          d="M96 54h40c6.6 0 12-5.1 12-11.5S142.6 31 136 31c-1.1 0-2.1.15-3.1.42C130.6 25.9 125.2 22 118.8 22c-8.3 0-15 6.4-15 14.3 0 1.2.15 2.4.43 3.5-5.6.9-9.9 5.5-9.9 11.2 0 1.7 1.3 3 1.7 3Z"
          fill={secondaryCloud}
        />

        {/* Primary hero cloud */}
        <Path
          d="M42 94h76c11.046 0 20-8.6 20-19.2 0-9.6-7.35-17.55-16.95-18.9C118.02 47.0 109.4 41 99 41c-12.7 0-23 9.7-23 21.7 0 .93.06 1.85.18 2.75C66.05 66.85 58 75.3 58 85c0 5 4 9-16 9Z"
          fill={cloudFill}
          stroke={Palette.violet}
          strokeOpacity={0.28}
          strokeWidth={2}
        />

        {/* Decorative stars & blush spark */}
        <Path
          d="M52 24l2 4.4 4.4 2-4.4 2-2 4.4-2-4.4-4.4-2 4.4-2 2-4.4Z"
          fill={starColor}
        />
        <Path
          d="M142 74l1.7 3.6 3.6 1.7-3.6 1.7-1.7 3.6-1.7-3.6-3.6-1.7 3.6-1.7 1.7-3.6Z"
          fill={Palette.blushPink}
        />

        {/* Symbol dot depending on state */}
        {variant === 'offline' ? (
          <Path
            d="M78 72c6-6 18-6 24 0M72 82h36"
            stroke={colors.textPrimary}
            strokeWidth={3}
            strokeLinecap="round"
          />
        ) : variant === 'error' ? (
          <Path
            d="M90 66v10M90 83v.5"
            stroke={colors.textPrimary}
            strokeWidth={3.5}
            strokeLinecap="round"
          />
        ) : (
          <Circle cx="90" cy="74" r="6" fill={Palette.violet} />
        )}
      </Svg>
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: {
    alignItems: 'center',
    justifyContent: 'center',
  },
});
