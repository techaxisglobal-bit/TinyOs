import { Image } from 'expo-image';
import {
  AlertCircle,
  Baby,
  CheckCircle2,
  HeartHandshake,
  Moon,
  Palette as PaletteIcon,
  Pill,
  Sparkles,
  Utensils,
} from 'lucide-react-native';
import React, { memo, useCallback, useMemo } from 'react';
import { useTranslation } from 'react-i18next';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import Animated, { FadeInDown } from 'react-native-reanimated';

import { TINYOS_IMAGE_BLURHASH, TINYOS_IMAGE_TRANSITION_MS } from '@/lib/imageConfig';
import type { ActivityLog, ActivityType } from '@/lib/types/domain';

import { useTheme } from '../theme/useTheme';
import { FontFamilies, Radii } from '../tokens';
import { GlassButton } from './GlassButton';
import { GlassCard } from './GlassCard';

export interface TimelineItemProps {
  log: ActivityLog;
  index: number;
  childName?: string;
  onPressMedia?: (log: ActivityLog) => void;
  onAcknowledgeIncident?: (logId: string) => void;
}

const ICON_MAP: Record<ActivityType, { tone: 'violet' | 'blush'; Icon: React.ComponentType<any> }> = {
  meal: { tone: 'violet', Icon: Utensils },
  nap: { tone: 'violet', Icon: Moon },
  diaper: { tone: 'violet', Icon: Baby },
  potty: { tone: 'violet', Icon: Baby },
  mood: { tone: 'blush', Icon: HeartHandshake },
  activity: { tone: 'violet', Icon: PaletteIcon },
  incident: { tone: 'blush', Icon: AlertCircle },
  medication: { tone: 'violet', Icon: Pill },
  eod_summary: { tone: 'violet', Icon: Sparkles },
};

function TimelineItemComponent({
  log,
  index,
  childName,
  onPressMedia,
  onAcknowledgeIncident,
}: TimelineItemProps) {
  const { t } = useTranslation();
  const { colors, reduceMotion } = useTheme();
  const meta = ICON_MAP[log.type];
  const metaColor = meta.tone === 'blush' ? colors.brandPinkText : colors.brandPrimaryText;
  const metaBg = meta.tone === 'blush' ? colors.surfaceTintedBlush : colors.surfaceTintedLavender;
  const Icon = meta.Icon;

  const formattedTime = useMemo(
    () =>
      new Date(log.occurredAt).toLocaleTimeString([], {
        hour: 'numeric',
        minute: '2-digit',
      }),
    [log.occurredAt]
  );

  const entering =
    reduceMotion || index >= 5
      ? undefined
      : FadeInDown.delay(index * 45)
          .springify()
          .damping(16)
          .stiffness(220);

  const handlePressMedia = useCallback(() => {
    onPressMedia?.(log);
  }, [log, onPressMedia]);

  const handleAcknowledge = useCallback(() => {
    onAcknowledgeIncident?.(log.id);
  }, [log.id, onAcknowledgeIncident]);

  return (
    <Animated.View entering={entering} style={styles.row}>
      <View style={styles.railCol}>
        <View style={[styles.iconBubble, { backgroundColor: metaBg, borderColor: metaColor }]}>
          <Icon size={16} color={metaColor} />
        </View>
        <View style={[styles.railLine, { backgroundColor: colors.divider }]} />
      </View>

      <GlassCard
        style={styles.cardWrap}
        tintColor={
          log.type === 'incident' && !log.acknowledgedAt ? colors.surfaceTintedBlush : undefined
        }
      >
        <View style={styles.headerRow}>
          <Text style={[styles.title, { color: colors.textPrimary }]}>{log.title}</Text>
          <Text style={[styles.time, { color: colors.textMuted }]}>{formattedTime}</Text>
        </View>

        {childName ? (
          <Text style={[styles.childBadge, { color: metaColor }]}>{childName}</Text>
        ) : null}

        {log.notes ? (
          <Text style={[styles.notes, { color: colors.textSecondary }]}>{log.notes}</Text>
        ) : null}

        {log.mediaUri ? (
          <Pressable
            onPress={handlePressMedia}
            accessibilityRole="imagebutton"
            accessibilityLabel={`View photo for ${log.title}`}
            style={({ pressed }) => [styles.mediaWrap, pressed && styles.pressedFade]}
          >
            <Image
              source={{ uri: log.mediaUri }}
              cachePolicy="memory-disk"
              placeholder={{ blurhash: TINYOS_IMAGE_BLURHASH }}
              recyclingKey={log.id}
              style={styles.media}
              contentFit="cover"
              transition={TINYOS_IMAGE_TRANSITION_MS}
            />
          </Pressable>
        ) : null}

        <View style={styles.footerMetaRow}>
          <Text style={[styles.author, { color: colors.textMuted }]}>By {log.authorName}</Text>
          {log.requiresParentAck && log.acknowledgedAt ? (
            <View style={[styles.ackDone, { backgroundColor: colors.surfaceTintedLavender }]}>
              <CheckCircle2 size={14} color={colors.statusSuccess} />
              <Text style={[styles.ackDoneText, { color: colors.statusSuccess }]}>
                {t('parent.incidentAcknowledged')}
              </Text>
            </View>
          ) : null}
        </View>

        {log.requiresParentAck && !log.acknowledgedAt && onAcknowledgeIncident ? (
          <View style={styles.ackActionRow}>
            <GlassButton
              testID={`incident-ack-btn-${log.id}`}
              label={t('parent.acknowledgeIncident')}
              variant="danger"
              onPress={handleAcknowledge}
              style={styles.ackBtn}
            />
          </View>
        ) : null}
      </GlassCard>
    </Animated.View>
  );
}

export const TimelineItem = memo(TimelineItemComponent);

const styles = StyleSheet.create({
  row: {
    flexDirection: 'row',
    gap: 12,
    marginBottom: 12,
  },
  railCol: {
    alignItems: 'center',
    width: 36,
  },
  iconBubble: {
    width: 36,
    height: 36,
    borderRadius: 18,
    borderWidth: 1.5,
    alignItems: 'center',
    justifyContent: 'center',
  },
  railLine: {
    flex: 1,
    width: 2,
    marginTop: 6,
    borderRadius: 1,
  },
  cardWrap: {
    flex: 1,
    minWidth: 0,
  },
  headerRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    justifyContent: 'space-between',
    alignItems: 'flex-start',
    gap: 8,
  },
  title: {
    flexGrow: 1,
    flexShrink: 1,
    fontFamily: FontFamilies.bold,
    fontSize: 15,
  },
  time: {
    fontFamily: FontFamilies.medium,
    fontSize: 12,
    fontVariant: ['tabular-nums'],
  },
  childBadge: {
    fontFamily: FontFamilies.semibold,
    fontSize: 12,
    marginTop: 2,
  },
  notes: {
    fontFamily: FontFamilies.regular,
    fontSize: 14,
    lineHeight: 20,
    marginTop: 6,
  },
  mediaWrap: {
    marginTop: 10,
    borderRadius: 18,
    overflow: 'hidden',
  },
  pressedFade: {
    opacity: 0.88,
  },
  media: {
    width: '100%',
    height: 170,
    borderRadius: 18,
  },
  footerMetaRow: {
    marginTop: 10,
    flexDirection: 'row',
    flexWrap: 'wrap',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 8,
  },
  author: {
    fontFamily: FontFamilies.medium,
    fontSize: 12,
    flexShrink: 1,
  },
  ackDone: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderRadius: Radii.pill,
  },
  ackDoneText: {
    fontFamily: FontFamilies.semibold,
    fontSize: 12,
    flexShrink: 1,
  },
  ackActionRow: {
    marginTop: 12,
    width: '100%',
  },
  ackBtn: {
    width: '100%',
    minHeight: 48,
  },
});

