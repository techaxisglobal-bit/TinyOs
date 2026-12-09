import { Canvas, Circle, Group } from '@shopify/react-native-skia';
import React, { useEffect } from 'react';
import { Platform, StyleSheet, Text, View } from 'react-native';
import Animated, {
  cancelAnimation,
  useAnimatedStyle,
  useSharedValue,
  withRepeat,
  withTiming,
} from 'react-native-reanimated';

import { useTinyTheme } from '../theme/useTinyTheme';
import { Accents, FontFamilies } from '../tokens';
import { GlassCard } from './GlassCard';

export interface EmptyStateProps {
  title: string;
  subtitle: string;
  action?: React.ReactNode;
}

export function EmptyState({ title, subtitle, action }: EmptyStateProps) {
  const { tokens, reduceMotion } = useTinyTheme();
  const bob = useSharedValue(0);

  useEffect(() => {
    if (reduceMotion) return;
    bob.value = withRepeat(withTiming(-6, { duration: 1800 }), -1, true);
    return () => cancelAnimation(bob);
  }, [bob, reduceMotion]);

  const animStyle = useAnimatedStyle(() => ({
    transform: [{ translateY: bob.value }],
  }));

  return (
    <GlassCard style={styles.card}>
      <Animated.View style={[styles.illustrationWrap, animStyle]}>
        {Platform.OS !== 'web' ? (
          <Canvas style={styles.canvas}>
            <Group>
              <Circle cx={48} cy={52} r={28} color="rgba(255, 107, 91, 0.25)" />
              <Circle cx={74} cy={42} r={22} color="rgba(44, 199, 181, 0.28)" />
              <Circle cx={60} cy={68} r={16} color="rgba(124, 92, 255, 0.25)" />
            </Group>
          </Canvas>
        ) : (
          <View style={styles.webOrbRow}>
            <View style={[styles.webOrb, { backgroundColor: Accents.coralSoft }]} />
            <View style={[styles.webOrb, { backgroundColor: Accents.aquaSoft, marginLeft: -16 }]} />
          </View>
        )}
      </Animated.View>

      <Text style={[styles.title, { color: tokens.textPrimary }]}>{title}</Text>
      <Text style={[styles.subtitle, { color: tokens.textSecondary }]}>{subtitle}</Text>
      {action ? <View style={styles.action}>{action}</View> : null}
    </GlassCard>
  );
}

const styles = StyleSheet.create({
  card: {
    alignItems: 'center',
  },
  illustrationWrap: {
    width: 120,
    height: 96,
    alignSelf: 'center',
    alignItems: 'center',
    justifyContent: 'center',
  },
  canvas: {
    width: 120,
    height: 96,
  },
  webOrbRow: {
    flexDirection: 'row',
    alignItems: 'center',
  },
  webOrb: {
    width: 44,
    height: 44,
    borderRadius: 22,
  },
  title: {
    textAlign: 'center',
    fontFamily: FontFamilies.bold,
    fontSize: 17,
    marginTop: 4,
  },
  subtitle: {
    textAlign: 'center',
    fontFamily: FontFamilies.regular,
    fontSize: 14,
    lineHeight: 20,
    marginTop: 6,
  },
  action: {
    marginTop: 14,
  },
});

