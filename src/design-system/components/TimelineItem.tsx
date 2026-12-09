import { Image } from 'expo-image';
import {
  AlertCircle,
  Baby,
  CheckCircle2,
  HeartHandshake,
  Moon,
  Palette,
  Pill,
  Sparkles,
  Utensils,
} from 'lucide-react-native';
import React from 'react';
import { useTranslation } from 'react-i18next';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import Animated, { FadeInDown } from 'react-native-reanimated';

import type { ActivityLog, ActivityType } from '@/lib/types/domain';

import { useTinyTheme } from '../theme/useTinyTheme';
import { Accents, FontFamilies, Radii } from '../tokens';
import { GlassButton } from './GlassButton';
import { GlassCard } from './GlassCard';

export interface TimelineItemProps {
  log: ActivityLog;
  index: number;
  childName?: string;
  onPressMedia?: (log: ActivityLog) => void;
  onAcknowledgeIncident?: (logId: string) => void;
}

const TYPE_META: Record<ActivityType, { color: string; Icon: React.ComponentType<any> }> = {
  meal: { color: Accents.coral, Icon: Utensils },
  nap: { color: Accents.violet, Icon: Moon },
  diaper: { color: Accents.aqua, Icon: Baby },
  potty: { color: Accents.aquaBright, Icon: Baby },
  mood: { color: Accents.sun, Icon: HeartHandshake },
  activity: { color: Accents.mint, Icon: Palette },
  incident: { color: Accents.danger, Icon: AlertCircle },
  medication: { color: Accents.violet, Icon: Pill },
  eod_summary: { color: Accents.aqua, Icon: Sparkles },
};

export function TimelineItem({
  log,
  index,
  childName,
  onPressMedia,
  onAcknowledgeIncident,
}: TimelineItemProps) {
  const { t } = useTranslation();
  const { tokens, reduceMotion } = useTinyTheme();
  const meta = TYPE_META[log.type];
  const Icon = meta.Icon;

  const formattedTime = new Date(log.occurredAt).toLocaleTimeString([], {
    hour: 'numeric',
    minute: '2-digit',
  });

  const entering = reduceMotion
    ? undefined
    : FadeInDown.delay(Math.min(index, 6) * 55)
        .springify()
        .damping(16)
        .stiffness(220);

  return (
    <Animated.View entering={entering} style={styles.row}>
      <View style={styles.railCol}>
        <View style={[styles.iconBubble, { backgroundColor: `${meta.color}24`, borderColor: meta.color }]}>
          <Icon size={16} color={meta.color} />
        </View>
        <View style={[styles.railLine, { backgroundColor: tokens.divider }]} />
      </View>

      <GlassCard
        style={styles.cardWrap}
        tintColor={
          log.type === 'incident' && !log.acknowledgedAt
            ? 'rgba(220, 38, 38, 0.12)'
            : undefined
        }
      >
        <View style={styles.headerRow}>
          <Text style={[styles.title, { color: tokens.textPrimary }]}>{log.title}</Text>
          <Text style={[styles.time, { color: tokens.textMuted }]}>{formattedTime}</Text>
        </View>

        {childName ? (
          <Text style={[styles.childBadge, { color: meta.color }]}>{childName}</Text>
        ) : null}

        {log.notes ? (
          <Text style={[styles.notes, { color: tokens.textSecondary }]}>{log.notes}</Text>
        ) : null}

        {log.mediaUri ? (
          <Pressable
            onPress={() => onPressMedia?.(log)}
            accessibilityRole="imagebutton"
            accessibilityLabel={`View photo for ${log.title}`}
            style={styles.mediaWrap}
          >
            <Image
              source={{ uri: log.mediaUri }}
              style={styles.media}
              contentFit="cover"
              transition={220}
            />
          </Pressable>
        ) : null}

        <View style={styles.footerRow}>
          <Text style={[styles.author, { color: tokens.textMuted }]}>By {log.authorName}</Text>
          {log.requiresParentAck ? (
            log.acknowledgedAt ? (
              <View style={styles.ackDone}>
                <CheckCircle2 size={14} color={Accents.mint} />
                <Text style={styles.ackDoneText}>{t('parent.incidentAcknowledged')}</Text>
              </View>
            ) : onAcknowledgeIncident ? (
              <GlassButton
                label={t('parent.acknowledgeIncident')}
                variant="danger"
                onPress={() => onAcknowledgeIncident(log.id)}
                style={styles.ackBtn}
              />
            ) : null
          ) : null}
        </View>
      </GlassCard>
    </Animated.View>
  );
}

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
  },
  headerRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'flex-start',
    gap: 8,
  },
  title: {
    flex: 1,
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
  media: {
    width: '100%',
    height: 170,
    borderRadius: 18,
  },
  footerRow: {
    marginTop: 10,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 8,
  },
  author: {
    fontFamily: FontFamilies.medium,
    fontSize: 12,
  },
  ackDone: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    backgroundColor: Accents.mintSoft,
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderRadius: Radii.pill,
  },
  ackDoneText: {
    color: Accents.mint,
    fontFamily: FontFamilies.semibold,
    fontSize: 12,
  },
  ackBtn: {
    minHeight: 44,
  },
});

