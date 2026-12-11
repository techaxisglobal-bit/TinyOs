import React, { useEffect } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import Animated, {
  cancelAnimation,
  useAnimatedStyle,
  useSharedValue,
  withRepeat,
  withTiming,
} from 'react-native-reanimated';

import { useTheme } from '../theme/useTheme';
import { FontFamilies } from '../tokens';
import { CloudSceneIllustration, type CloudSceneVariant } from './CloudIllustrations';
import { GlassCard } from './GlassCard';

export interface EmptyStateProps {
  title: string;
  subtitle: string;
  variant?: CloudSceneVariant;
  action?: React.ReactNode;
}

export function EmptyState({ title, subtitle, variant = 'empty', action }: EmptyStateProps) {
  const { colors, reduceMotion } = useTheme();
  const bob = useSharedValue(0);

  useEffect(() => {
    if (reduceMotion) return;
    bob.value = withRepeat(withTiming(-5, { duration: 1900 }), -1, true);
    return () => cancelAnimation(bob);
  }, [bob, reduceMotion]);

  const animStyle = useAnimatedStyle(() => ({
    transform: [{ translateY: bob.value }],
  }));

  return (
    <GlassCard style={styles.card}>
      <Animated.View style={[styles.illustrationWrap, animStyle]}>
        <CloudSceneIllustration variant={variant} width={172} height={116} />
      </Animated.View>

      <Text style={[styles.title, { color: colors.textPrimary }]}>{title}</Text>
      <Text style={[styles.subtitle, { color: colors.textSecondary }]}>{subtitle}</Text>
      {action ? <View style={styles.action}>{action}</View> : null}
    </GlassCard>
  );
}

const styles = StyleSheet.create({
  card: {
    alignItems: 'center',
  },
  illustrationWrap: {
    alignSelf: 'center',
    alignItems: 'center',
    justifyContent: 'center',
  },
  title: {
    textAlign: 'center',
    fontFamily: FontFamilies.bold,
    fontSize: 18,
    marginTop: 6,
  },
  subtitle: {
    textAlign: 'center',
    fontFamily: FontFamilies.regular,
    fontSize: 14,
    lineHeight: 21,
    marginTop: 6,
  },
  action: {
    marginTop: 14,
    width: '100%',
  },
});
