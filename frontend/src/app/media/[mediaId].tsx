import { Image } from 'expo-image';
import { useLocalSearchParams } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import { X } from 'lucide-react-native';
import React from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import Animated, { ZoomIn } from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { FontFamilies, GlassCard, getSafeTopInset, useTheme } from '@/design-system';
import { safeBack } from '@/lib/auth/navigation';
import { canAccessActivityLog } from '@/lib/auth/rbac';
import { TINYOS_IMAGE_BLURHASH, TINYOS_IMAGE_TRANSITION_MS } from '@/lib/imageConfig';
import { useAppStore } from '@/stores/appStore';

export default function MediaViewerModal() {
  const { mediaId } = useLocalSearchParams<{ mediaId: string }>();
  const insets = useSafeAreaInsets();
  const { colors, reduceMotion } = useTheme();
  const currentUser = useAppStore((s) => s.currentUser);
  const children = useAppStore((s) => s.children);
  const activityLogs = useAppStore((s) => s.activityLogs);
  const candidateLog = activityLogs.find((l) => l.id === mediaId);
  const log = canAccessActivityLog(currentUser, candidateLog, children) ? candidateLog : undefined;

  return (
    <View
      style={[
        styles.backdrop,
        {
          backgroundColor: colors.mediaBackdrop,
          paddingTop: getSafeTopInset(insets.top) + 12,
          paddingLeft: Math.max(18, insets.left),
          paddingRight: Math.max(18, insets.right),
        },
      ]}
    >
      <StatusBar style="auto" />
      <Pressable
        accessibilityRole="button"
        accessibilityLabel="Close photo"
        onPress={() => safeBack()}
        style={({ pressed }) => [
          styles.closeBtn,
          { backgroundColor: colors.mediaControlBg },
          pressed && styles.pressed,
        ]}
      >
        <X size={24} color={colors.textOnViolet} />
      </Pressable>

      {log?.mediaUri ? (
        <Animated.View
          entering={reduceMotion ? undefined : ZoomIn.springify().damping(18)}
          style={styles.mediaBox}
        >
          <Image
            source={{ uri: log.mediaUri }}
            cachePolicy="memory-disk"
            placeholder={{ blurhash: TINYOS_IMAGE_BLURHASH }}
            recyclingKey={log.id}
            priority="high"
            transition={TINYOS_IMAGE_TRANSITION_MS}
            style={styles.image}
            contentFit="contain"
          />
        </Animated.View>
      ) : null}

      {log ? (
        <GlassCard elevated style={[styles.captionCard, { marginBottom: insets.bottom + 16 }]}>
          <Text style={[styles.title, { color: colors.textPrimary }]}>{log.title}</Text>
          {log.notes ? (
            <Text style={[styles.notes, { color: colors.textSecondary }]}>{log.notes}</Text>
          ) : null}
        </GlassCard>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  backdrop: {
    flex: 1,
    justifyContent: 'space-between',
  },
  closeBtn: {
    alignSelf: 'flex-end',
    width: 44,
    height: 44,
    borderRadius: 22,
    alignItems: 'center',
    justifyContent: 'center',
  },
  mediaBox: {
    flex: 1,
    justifyContent: 'center',
  },
  image: {
    width: '100%',
    height: '78%',
    borderRadius: 24,
  },
  captionCard: {
    marginTop: 12,
  },
  title: { fontFamily: FontFamilies.bold, fontSize: 16 },
  notes: { fontFamily: FontFamilies.regular, fontSize: 14, marginTop: 4 },
  pressed: { opacity: 0.8, transform: [{ scale: 0.95 }] },
});

