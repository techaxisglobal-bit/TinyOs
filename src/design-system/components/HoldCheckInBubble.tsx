import { Canvas, Path, Skia } from '@shopify/react-native-skia';
import { AlertTriangle, Check, Clock } from 'lucide-react-native';
import React, { memo, useCallback, useEffect, useMemo, useRef } from 'react';
import { Platform, Pressable, StyleSheet, Text, View } from 'react-native';
import Animated, {
  cancelAnimation,
  runOnJS,
  useAnimatedStyle,
  useDerivedValue,
  useSharedValue,
  withSpring,
  withTiming,
} from 'react-native-reanimated';

import { haptics } from '@/lib/haptics';
import type { AttendanceStatus, Child } from '@/lib/types/domain';

import { useTheme } from '../theme/useTheme';
import { FontFamilies, Radii } from '../tokens';

export interface HoldCheckInBubbleProps {
  child: Child;
  status: AttendanceStatus | 'not_arrived';
  pendingSync?: boolean;
  onCompleteCheckIn?: (childId: string) => void;
  onTapCheckedIn?: (child: Child) => void;
  onOpenProfile?: (childId: string) => void;
}

const HOLD_MS = 650;
const RING_SIZE = 74;
const STROKE = 5;

function HoldCheckInBubbleComponent({
  child,
  status,
  pendingSync = false,
  onCompleteCheckIn,
  onTapCheckedIn,
  onOpenProfile,
}: HoldCheckInBubbleProps) {
  const { colors, reduceMotion } = useTheme();
  const progress = useSharedValue(0);
  const scale = useSharedValue(1);
  const completedRef = useRef(false);

  const initials = `${child.firstName[0] ?? ''}${child.lastName[0] ?? ''}`.toUpperCase();
  const isPresent = status === 'checked_in';
  const isCheckedOut = status === 'checked_out';
  const isAbsent = status === 'absent';

  const circlePath = useMemo(() => {
    const center = RING_SIZE / 2;
    const radius = (RING_SIZE - STROKE) / 2;
    return Skia.Path.Circle(center, center, radius);
  }, []);

  const ringEnd = useDerivedValue(() => progress.value);

  useEffect(() => {
    return () => {
      cancelAnimation(progress);
      cancelAnimation(scale);
    };
  }, [progress, scale]);

  const finishHold = useCallback(() => {
    if (completedRef.current) return;
    completedRef.current = true;
    haptics.success();
    scale.set(
      withSpring(1.08, { damping: 10, stiffness: 320 }, () => {
        scale.set(withSpring(1, { damping: 14, stiffness: 260 }));
      })
    );
    onCompleteCheckIn?.(child.id);
  }, [child.id, onCompleteCheckIn, scale]);

  const handlePressIn = useCallback(() => {
    if (isPresent) {
      if (!reduceMotion) {
        scale.set(withSpring(0.96, { damping: 16, stiffness: 320 }));
      }
      return;
    }

    completedRef.current = false;
    haptics.light();
    if (!reduceMotion) {
      scale.set(withSpring(0.95, { damping: 18, stiffness: 300 }));
    }
    progress.set(
      withTiming(1, { duration: reduceMotion ? 120 : HOLD_MS }, (finished) => {
        if (finished) {
          runOnJS(finishHold)();
        }
      })
    );
  }, [finishHold, isPresent, progress, reduceMotion, scale]);

  const handlePressOut = useCallback(() => {
    if (isPresent) {
      scale.set(withSpring(1, { damping: 16, stiffness: 300 }));
      return;
    }
    if (!completedRef.current) {
      cancelAnimation(progress);
      progress.set(withTiming(0, { duration: 180 }));
      scale.set(withSpring(1, { damping: 16, stiffness: 300 }));
    } else {
      progress.set(withTiming(0, { duration: 220 }));
    }
  }, [isPresent, progress, scale]);

  const handlePress = useCallback(() => {
    if (isPresent) {
      haptics.medium();
      onTapCheckedIn?.(child);
    }
  }, [child, isPresent, onTapCheckedIn]);

  const handleLongPress = useCallback(() => {
    // Web / accessibility fallback if long-press fires before timing callback
    if (!isPresent && !completedRef.current) {
      finishHold();
    }
  }, [finishHold, isPresent]);

  const handleOpenProfile = useCallback(() => {
    onOpenProfile?.(child.id);
  }, [child.id, onOpenProfile]);

  const cardAnimStyle = useAnimatedStyle(() => ({
    transform: [{ scale: scale.value }],
  }));

  const statusColor = isPresent
    ? colors.brandPrimaryText
    : isCheckedOut
      ? colors.brandLavender
      : isAbsent
        ? colors.brandPinkText
        : colors.textMuted;

  const statusText = isPresent
    ? 'Present'
    : isCheckedOut
      ? 'Picked Up'
      : isAbsent
        ? 'Absent'
        : 'Hold to Check In';

  return (
    <Animated.View style={[styles.container, cardAnimStyle]}>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={`${child.firstName} ${child.lastName}, ${statusText}`}
        accessibilityHint={isPresent ? 'Double tap to check out' : 'Press and hold to check in'}
        onPress={handlePress}
        onLongPress={handleLongPress}
        onPressIn={handlePressIn}
        onPressOut={handlePressOut}
        style={[
          styles.card,
          {
            backgroundColor: isPresent ? colors.surfaceTintedLavender : colors.cardBg,
            borderColor: isPresent ? colors.brandPrimary : colors.cardBorder,
          },
        ]}
      >
        <View style={styles.ringWrap}>
          {Platform.OS !== 'web' ? (
            <Canvas style={styles.ringCanvas} pointerEvents="none">
              <Path
                path={circlePath}
                color={isPresent ? colors.brandPrimary : colors.chipBorder}
                style="stroke"
                strokeWidth={STROKE}
              />
              <Path
                path={circlePath}
                color={colors.brandPink}
                style="stroke"
                strokeWidth={STROKE}
                strokeCap="round"
                start={0}
                end={ringEnd}
              />
            </Canvas>
          ) : null}

          <View style={[styles.avatar, { backgroundColor: child.avatarColor || colors.brandPrimary }]}>
            <Text style={[styles.initials, { color: colors.textOnViolet }]}>{initials}</Text>
            {isPresent ? (
              <View
                style={[
                  styles.presentBadge,
                  { backgroundColor: colors.brandPrimary, borderColor: colors.surfaceElevated },
                ]}
              >
                <Check size={12} color={colors.textOnViolet} strokeWidth={3} />
              </View>
            ) : null}
          </View>
        </View>

        <Text style={[styles.name, { color: colors.textPrimary }]}>
          {child.firstName} {child.lastName[0]}.
        </Text>

        <View style={styles.statusRow}>
          <View style={[styles.dot, { backgroundColor: statusColor }]} />
          <Text style={[styles.statusLabel, { color: statusColor }]}>
            {statusText}
          </Text>
          {pendingSync ? <Clock size={11} color={colors.statusWarning} /> : null}
        </View>

        {child.allergies.length > 0 ? (
          <Pressable
            onPress={handleOpenProfile}
            hitSlop={8}
            accessibilityLabel={`Allergies: ${child.allergies.join(', ')}`}
            style={({ pressed }) => [
              styles.allergyPill,
              { backgroundColor: colors.brandPink },
              pressed && { opacity: 0.8 },
            ]}
          >
            <AlertTriangle size={10} color={colors.textOnBrightBlush} />
            <Text style={[styles.allergyText, { color: colors.textOnBrightBlush }]}>
              {child.allergies[0]}
            </Text>
          </Pressable>
        ) : null}
      </Pressable>
    </Animated.View>
  );
}

export const HoldCheckInBubble = memo(HoldCheckInBubbleComponent);

const styles = StyleSheet.create({
  container: {
    width: '100%',
  },
  card: {
    width: '100%',
    borderRadius: Radii.card,
    borderWidth: 1.2,
    paddingVertical: 14,
    paddingHorizontal: 10,
    alignItems: 'center',
    gap: 6,
    minHeight: 156,
  },
  ringWrap: {
    width: RING_SIZE,
    height: RING_SIZE,
    alignItems: 'center',
    justifyContent: 'center',
  },
  ringCanvas: {
    position: 'absolute',
    width: RING_SIZE,
    height: RING_SIZE,
  },
  avatar: {
    width: 58,
    height: 58,
    borderRadius: 29,
    alignItems: 'center',
    justifyContent: 'center',
  },
  initials: {
    fontFamily: FontFamilies.bold,
    fontSize: 19,
  },
  presentBadge: {
    position: 'absolute',
    right: -2,
    bottom: -2,
    width: 22,
    height: 22,
    borderRadius: 11,
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 2,
  },
  name: {
    fontFamily: FontFamilies.semibold,
    fontSize: 15,
    marginTop: 2,
    textAlign: 'center',
  },
  statusRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    flexWrap: 'wrap',
    gap: 5,
  },
  dot: {
    width: 7,
    height: 7,
    borderRadius: 4,
  },
  statusLabel: {
    fontFamily: FontFamilies.medium,
    fontSize: 12,
    textAlign: 'center',
    flexShrink: 1,
  },
  allergyPill: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    flexWrap: 'wrap',
    gap: 4,
    paddingHorizontal: 8,
    paddingVertical: 4,
    borderRadius: Radii.pill,
  },
  allergyText: {
    fontFamily: FontFamilies.semibold,
    fontSize: 10,
    textAlign: 'center',
    flexShrink: 1,
  },
});

