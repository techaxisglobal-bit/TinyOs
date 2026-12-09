import { Canvas, Path, Skia } from '@shopify/react-native-skia';
import { AlertTriangle, Check, Clock } from 'lucide-react-native';
import React, { useEffect, useMemo, useRef } from 'react';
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

import { useTinyTheme } from '../theme/useTinyTheme';
import { Accents, FontFamilies, Radii } from '../tokens';

export interface HoldCheckInBubbleProps {
  child: Child;
  status: AttendanceStatus | 'not_arrived';
  pendingSync?: boolean;
  onCompleteCheckIn: () => void;
  onTapCheckedIn: () => void;
  onOpenProfile?: () => void;
}

const HOLD_MS = 650;
const RING_SIZE = 74;
const STROKE = 5;

export function HoldCheckInBubble({
  child,
  status,
  pendingSync = false,
  onCompleteCheckIn,
  onTapCheckedIn,
  onOpenProfile,
}: HoldCheckInBubbleProps) {
  const { tokens, reduceMotion } = useTinyTheme();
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

  const finishHold = () => {
    if (completedRef.current) return;
    completedRef.current = true;
    haptics.success();
    scale.set(
      withSpring(1.08, { damping: 10, stiffness: 320 }, () => {
        scale.set(withSpring(1, { damping: 14, stiffness: 260 }));
      })
    );
    onCompleteCheckIn();
  };

  const handlePressIn = () => {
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
  };

  const handlePressOut = () => {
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
  };

  const cardAnimStyle = useAnimatedStyle(() => ({
    transform: [{ scale: scale.value }],
  }));

  const statusColor = isPresent
    ? Accents.mint
    : isCheckedOut
      ? Accents.violet
      : isAbsent
        ? Accents.sun
        : tokens.textMuted;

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
        onPress={() => {
          if (isPresent) {
            haptics.medium();
            onTapCheckedIn();
          }
        }}
        onLongPress={() => {
          // Web / accessibility fallback if long-press fires before timing callback
          if (!isPresent && !completedRef.current) {
            finishHold();
          }
        }}
        onPressIn={handlePressIn}
        onPressOut={handlePressOut}
        style={[
          styles.card,
          {
            backgroundColor: isPresent ? 'rgba(16, 185, 129, 0.16)' : tokens.glassFillElevated,
            borderColor: isPresent ? Accents.mint : tokens.specularStart,
          },
        ]}
      >
        <View style={styles.ringWrap}>
          {Platform.OS !== 'web' ? (
            <Canvas style={styles.ringCanvas} pointerEvents="none">
              <Path
                path={circlePath}
                color={isPresent ? Accents.mint : 'rgba(148, 163, 184, 0.28)'}
                style="stroke"
                strokeWidth={STROKE}
              />
              <Path
                path={circlePath}
                color={Accents.aquaBright}
                style="stroke"
                strokeWidth={STROKE}
                strokeCap="round"
                start={0}
                end={ringEnd}
              />
            </Canvas>
          ) : null}

          <View style={[styles.avatar, { backgroundColor: child.avatarColor }]}>
            <Text style={styles.initials}>{initials}</Text>
            {isPresent ? (
              <View style={styles.presentBadge}>
                <Check size={12} color="#FFF" strokeWidth={3} />
              </View>
            ) : null}
          </View>
        </View>

        <Text numberOfLines={1} style={[styles.name, { color: tokens.textPrimary }]}>
          {child.firstName} {child.lastName[0]}.
        </Text>

        <View style={styles.statusRow}>
          <View style={[styles.dot, { backgroundColor: statusColor }]} />
          <Text numberOfLines={1} style={[styles.statusLabel, { color: statusColor }]}>
            {statusText}
          </Text>
          {pendingSync ? <Clock size={11} color={Accents.sun} /> : null}
        </View>

        {child.allergies.length > 0 ? (
          <Pressable
            onPress={onOpenProfile}
            hitSlop={8}
            accessibilityLabel={`Allergies: ${child.allergies.join(', ')}`}
            style={styles.allergyPill}
          >
            <AlertTriangle size={10} color={Accents.amberAlert} />
            <Text numberOfLines={1} style={styles.allergyText}>
              {child.allergies[0]}
            </Text>
          </Pressable>
        ) : null}
      </Pressable>
    </Animated.View>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    minWidth: 140,
  },
  card: {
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
    color: '#FFFFFF',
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
    backgroundColor: Accents.mint,
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 2,
    borderColor: '#FFF',
  },
  name: {
    fontFamily: FontFamilies.semibold,
    fontSize: 15,
    marginTop: 2,
  },
  statusRow: {
    flexDirection: 'row',
    alignItems: 'center',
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
  },
  allergyPill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: Radii.pill,
    backgroundColor: 'rgba(245, 158, 11, 0.16)',
  },
  allergyText: {
    color: Accents.amberAlert,
    fontFamily: FontFamilies.semibold,
    fontSize: 10,
  },
});

