import { router } from 'expo-router';
import { CheckCircle2, Clock, Play, Sparkles } from 'lucide-react-native';
import React, { memo, useCallback, useMemo, useState } from 'react';
import { StyleSheet, Text, View, type ListRenderItem } from 'react-native';

import { ScreenListShell } from '@/components/ScreenShell';
import {
  CloudBadge,
  CloudChip,
  EmptyState,
  FontFamilies,
  GlassButton,
  GlassCard,
  HorizontalChipScroller,
  useTheme,
} from '@/design-system';
import { canAccessChild } from '@/lib/auth/rbac';
import type { LearningActivity, LearningCategory } from '@/lib/types/domain';
import { useAppStore } from '@/stores/appStore';

const CATEGORIES: { key: 'all' | LearningCategory; label: string }[] = [
  { key: 'all', label: 'All' },
  { key: 'language', label: 'Language' },
  { key: 'math', label: 'Math' },
  { key: 'creativity', label: 'Creativity' },
  { key: 'motor', label: 'Motor Skills' },
  { key: 'social', label: 'Social' },
];

const activityKeyExtractor = (act: LearningActivity) => act.id;
const categoryKeyExtractor = (cat: { key: 'all' | LearningCategory; label: string }) => cat.key;

const ParentActivityCard = memo(function ParentActivityCard({
  activity,
  isDone,
  isAssigned,
  onStartActivity,
}: {
  activity: LearningActivity;
  isDone: boolean;
  isAssigned: boolean;
  onStartActivity: (activityId: string) => void;
}) {
  const { colors } = useTheme();
  const handleStart = useCallback(() => {
    onStartActivity(activity.id);
  }, [activity.id, onStartActivity]);

  return (
    <GlassCard elevated={isAssigned}>
      <View style={styles.topBadges}>
        <CloudBadge label={activity.category.toUpperCase()} tone="lavender" />
        <CloudBadge label={activity.difficulty} tone="blush" />
        {isDone ? (
          <CloudBadge label="Completed" tone="violet" dot />
        ) : isAssigned ? (
          <CloudBadge label="Assigned" tone="lavender" />
        ) : null}
      </View>

      <Text style={[styles.title, { color: colors.textPrimary }]}>{activity.title}</Text>
      <Text style={[styles.summary, { color: colors.textSecondary }]}>{activity.summary}</Text>

      <View style={styles.footer}>
        <View style={styles.durationRow}>
          <Clock size={14} color={colors.textMuted} />
          <Text style={[styles.metaText, { color: colors.textMuted }]}>
            {activity.durationMinutes} min · {activity.steps.length} guided steps
          </Text>
        </View>

        <GlassButton
          label={isDone ? 'Play Again' : 'Start Activity'}
          variant={isDone ? 'secondary' : 'primary'}
          icon={
            isDone ? (
              <CheckCircle2 size={15} color={colors.textPrimary} />
            ) : (
              <Play size={15} color={colors.textOnViolet} />
            )
          }
          onPress={handleStart}
        />
      </View>
    </GlassCard>
  );
});

export default function ParentActivitiesScreen() {
  const { colors } = useTheme();
  const currentUser = useAppStore((s) => s.currentUser);
  const children = useAppStore((s) => s.children);
  const activeChildId = useAppStore((s) => s.activeChildId);
  const learningActivities = useAppStore((s) => s.learningActivities);

  const [category, setCategory] = useState<'all' | LearningCategory>('all');

  const myChildren = useMemo(
    () => children.filter((c) => canAccessChild(currentUser, c)),
    [children, currentUser]
  );
  const child = useMemo(
    () => myChildren.find((c) => c.id === activeChildId) ?? myChildren[0],
    [activeChildId, myChildren]
  );
  const filtered = useMemo(
    () =>
      category === 'all'
        ? learningActivities
        : learningActivities.filter((a) => a.category === category),
    [category, learningActivities]
  );

  const handleStartActivity = useCallback((activityId: string) => {
    router.push({ pathname: '/activity/[activityId]', params: { activityId } });
  }, []);

  const renderCategoryChip = useCallback(
    (cat: { key: 'all' | LearningCategory; label: string }) => (
      <CloudChip
        label={cat.label}
        selected={category === cat.key}
        onPress={() => setCategory(cat.key)}
      />
    ),
    [category]
  );

  const renderActivity = useCallback<ListRenderItem<LearningActivity>>(
    ({ item: act }) => (
      <ParentActivityCard
        activity={act}
        isDone={child ? act.completedByChildIds.includes(child.id) : false}
        isAssigned={child ? act.assignedChildIds.includes(child.id) : false}
        onStartActivity={handleStartActivity}
      />
    ),
    [child, handleStartActivity]
  );

  const listHeader = useMemo(
    () => (
      <HorizontalChipScroller
        data={CATEGORIES}
        keyExtractor={categoryKeyExtractor}
        selectedKey={category}
        style={styles.horizontalScroll}
        contentContainerStyle={styles.chipsScroll}
        renderItem={renderCategoryChip}
      />
    ),
    [category, renderCategoryChip]
  );

  const listFooter = useMemo(
    () => (
      <GlassCard tintColor={colors.surfaceTintedLavender}>
        <View style={styles.tipRow}>
          <Sparkles size={18} color={colors.tintedLavenderText} />
          <Text style={[styles.tipText, { color: colors.tintedLavenderText }]}>
            Completing an activity updates {child?.firstName ?? 'your child'}’s skill radar and triggers a celebration badge.
          </Text>
        </View>
      </GlassCard>
    ),
    [child?.firstName, colors.surfaceTintedLavender, colors.tintedLavenderText]
  );

  return (
    <ScreenListShell<LearningActivity>
      title="Learning Studio"
      subtitle={`Gentle play invitations for ${child?.firstName ?? 'your child'}`}
      data={filtered}
      keyExtractor={activityKeyExtractor}
      listHeader={listHeader}
      ListEmptyComponent={
        <EmptyState
          variant="empty"
          title="No activities in this category yet"
          subtitle="Pick another learning pillar or ask a teacher to assign a new studio card."
        />
      }
      listFooter={listFooter}
      renderItem={renderActivity}
    />
  );
}

const styles = StyleSheet.create({
  horizontalScroll: { flexGrow: 0, flexShrink: 0 },
  chipsScroll: { flexDirection: 'row', alignItems: 'center', gap: 8, paddingVertical: 4, paddingHorizontal: 2 },
  topBadges: { flexDirection: 'row', flexWrap: 'wrap', gap: 6 },
  title: { fontFamily: FontFamilies.bold, fontSize: 18, marginTop: 4 },
  summary: { fontFamily: FontFamilies.regular, fontSize: 14, lineHeight: 21 },
  footer: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 10,
    marginTop: 6,
  },
  durationRow: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  metaText: { fontFamily: FontFamilies.medium, fontSize: 12 },
  tipRow: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  tipText: { flex: 1, fontFamily: FontFamilies.semibold, fontSize: 13 },
});
