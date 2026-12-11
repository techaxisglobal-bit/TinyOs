import { Image } from 'expo-image';
import { router, useLocalSearchParams } from 'expo-router';
import { X } from 'lucide-react-native';
import React from 'react';
import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import Animated, { ZoomIn } from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { FontFamilies, GlassCard, useTinyTheme } from '@/design-system';
import { VERTICAL_SCROLL_PROPS } from '@/lib/scrollDefaults';
import { useAppStore } from '@/stores/appStore';

export default function MediaViewerModal() {
  const { mediaId } = useLocalSearchParams<{ mediaId: string }>();
  const insets = useSafeAreaInsets();
  const { tokens, reduceMotion } = useTinyTheme();
  const activityLogs = useAppStore((s) => s.activityLogs);
  const log = activityLogs.find((l) => l.id === mediaId);

  return (
    <View style={styles.backdrop}>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel="Close photo"
        onPress={() => router.back()}
        style={[styles.closeBtn, { top: insets.top + 12 }]}
      >
        <X size={24} color="#FFF" />
      </Pressable>

      {log?.mediaUri ? (
        <Animated.View
          entering={reduceMotion ? undefined : ZoomIn.springify().damping(18)}
          style={styles.mediaBox}
        >
          <Image source={{ uri: log.mediaUri }} style={styles.image} contentFit="contain" />
        </Animated.View>
      ) : null}

      {log ? (
        <GlassCard elevated style={[styles.captionCard, { marginBottom: insets.bottom + 16 }]}>
          <ScrollView
            {...VERTICAL_SCROLL_PROPS}
            alwaysBounceVertical={false}
            overScrollMode="never"
            style={styles.captionScroll}
          >
            <Text style={[styles.title, { color: tokens.textPrimary }]}>{log.title}</Text>
            {log.notes ? (
              <Text style={[styles.notes, { color: tokens.textSecondary }]}>{log.notes}</Text>
            ) : null}
          </ScrollView>
        </GlassCard>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  backdrop: {
    flex: 1,
    backgroundColor: 'rgba(10, 15, 30, 0.88)',
    justifyContent: 'space-between',
    paddingHorizontal: 18,
  },
  closeBtn: {
    alignSelf: 'flex-end',
    width: 44,
    height: 44,
    borderRadius: 22,
    backgroundColor: 'rgba(255,255,255,0.16)',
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
    maxHeight: 160,
  },
  captionScroll: {
    flexGrow: 0,
  },
  title: { fontFamily: FontFamilies.bold, fontSize: 16 },
  notes: { fontFamily: FontFamilies.regular, fontSize: 14, marginTop: 4 },
});

