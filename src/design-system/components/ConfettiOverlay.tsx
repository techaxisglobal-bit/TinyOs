import React, { useEffect } from 'react';
import { StyleSheet, View } from 'react-native';
import Animated, {
  Easing,
  useAnimatedStyle,
  useSharedValue,
  withDelay,
  withSequence,
  withTiming,
} from 'react-native-reanimated';

import { useTheme } from '../theme/useTheme';
import { Palette } from '../tokens';

const PIECES = [
  { x: '8%', delay: 0, color: Palette.blushPink, size: 10, dx: -14 },
  { x: '18%', delay: 70, color: Palette.violet, size: 12, dx: 18 },
  { x: '29%', delay: 30, color: Palette.lavender, size: 9, dx: -10 },
  { x: '41%', delay: 110, color: Palette.blushPink, size: 11, dx: 16 },
  { x: '54%', delay: 20, color: Palette.violet, size: 10, dx: -18 },
  { x: '66%', delay: 90, color: Palette.blushPink, size: 13, dx: 12 },
  { x: '78%', delay: 40, color: Palette.lavender, size: 10, dx: -14 },
  { x: '89%', delay: 130, color: Palette.violet, size: 11, dx: 10 },
] as const;

function ConfettiPiece({
  piece,
  active,
}: {
  piece: (typeof PIECES)[number];
  active: boolean;
}) {
  const { reduceMotion } = useTheme();
  const translateY = useSharedValue(-20);
  const translateX = useSharedValue(0);
  const rotate = useSharedValue(0);
  const opacity = useSharedValue(0);

  useEffect(() => {
    if (!active || reduceMotion) {
      opacity.value = 0;
      return;
    }
    translateY.value = -10;
    translateX.value = 0;
    rotate.value = 0;
    opacity.value = withDelay(
      piece.delay,
      withSequence(
        withTiming(1, { duration: 140 }),
        withDelay(900, withTiming(0, { duration: 380 }))
      )
    );
    translateY.value = withDelay(
      piece.delay,
      withTiming(240, { duration: 1350, easing: Easing.out(Easing.quad) })
    );
    translateX.value = withDelay(
      piece.delay,
      withTiming(piece.dx, { duration: 1350 })
    );
    rotate.value = withDelay(piece.delay, withTiming(220, { duration: 1350 }));
  }, [active, opacity, piece.delay, piece.dx, reduceMotion, rotate, translateX, translateY]);

  const animStyle = useAnimatedStyle(() => ({
    opacity: opacity.value,
    transform: [
      { translateY: translateY.value },
      { translateX: translateX.value },
      { rotate: `${rotate.value}deg` },
    ],
  }));

  return (
    <Animated.View
      style={[
        styles.piece,
        animStyle,
        {
          left: piece.x,
          width: piece.size,
          height: piece.size * 0.65,
          backgroundColor: piece.color,
        },
      ]}
    />
  );
}

/** Celebratory confetti strictly in Blush Pink (#F3C9D5), Violet (#9588D9), and Lavender (#C9C0F0). */
export function ConfettiOverlay({ active }: { active: boolean }) {
  if (!active) return null;
  return (
    <View pointerEvents="none" style={styles.container}>
      {PIECES.map((piece, idx) => (
        <ConfettiPiece key={idx} piece={piece} active={active} />
      ))}
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    ...StyleSheet.absoluteFill,
    overflow: 'hidden',
    zIndex: 20,
  },
  piece: {
    position: 'absolute',
    top: 12,
    borderRadius: 4,
  },
});
