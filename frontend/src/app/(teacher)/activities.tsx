import { BookOpen, CheckCircle2, PlusCircle } from 'lucide-react-native';
import React, { useMemo, useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';

import { ScreenListShell } from '@/components/ScreenShell';
import {
  CloudAvatar,
  CloudBadge,
  CloudChip,
  CloudProgressBar,
  FontFamilies,
  GlassButton,
  GlassCard,
  HorizontalChipScroller,
  useTheme,
} from '@/design-system';
import { getAccessibleClassrooms } from '@/lib/auth/rbac';
import { haptics } from '@/lib/haptics';
import type { LearningActivity } from '@/lib/types/domain';
import { useAppStore } from '@/stores/appStore';
import { useToastStore } from '@/stores/toastStore';

export default function TeacherActivitiesScreen() {
  const { colors } = useTheme();
  const currentUser = useAppStore((s) => s.currentUser);
  const classrooms = useAppStore((s) => s.classrooms);
  const children = useAppStore((s) => s.children);
  const activeClassroomId = useAppStore((s) => s.activeClassroomId);
  const learningActivities = useAppStore((s) => s.learningActivities);
  const assignLearningActivity = useAppStore((s) => s.assignLearningActivity);

  const visibleRooms = useMemo(
    () => getAccessibleClassrooms(currentUser, classrooms),
    [classrooms, currentUser]
  );
  const room = visibleRooms.find((c) => c.id === activeClassroomId) ?? visibleRooms[0];
  const roomChildren = useMemo(
    () => children.filter((c) => c.classroomId === room?.id),
    [children, room?.id]
  );

  const [selectedChildId, setSelectedChildId] = useState<string | null>(null);
  const targetChildren = selectedChildId
    ? roomChildren.filter((c) => c.id === selectedChildId)
    : roomChildren;

  const chipItems = useMemo(
    () => [{ id: 'all', label: 'All in Class' }, ...roomChildren.map((c) => ({ id: c.id, label: c.firstName }))],
    [roomChildren]
  );

  const classCompletionPct = useMemo(() => {
    if (roomChildren.length === 0 || learningActivities.length === 0) return 0.4;
    const totalDone = learningActivities.reduce(
      (sum, a) =>
        sum + roomChildren.filter((c) => a.completedByChildIds.includes(c.id)).length,
      0
    );
    return totalDone / Math.max(1, roomChildren.length * learningActivities.length);
  }, [learningActivities, roomChildren]);

  const listHeader = (
    <View style={styles.headerBlock}>
      {/* Class Progress Overview */}
      <GlassCard elevated style={styles.card}>
        <View style={styles.rowBetween}>
          <Text style={[styles.cardTitle, { color: colors.textPrimary }]}>
            Class Weekly Mastery
          </Text>
          <CloudBadge label={`${Math.round(classCompletionPct * 100)}% completed`} tone="blush" dot />
        </View>
        <CloudProgressBar progress={classCompletionPct} />
        <Text style={[styles.meta, { color: colors.textSecondary }]}>
          Select an individual child or assign learning cards across all {roomChildren.length} children in {room?.name}.
        </Text>
      </GlassCard>

      {/* Per-Child Selector & Progress */}
      <HorizontalChipScroller
        data={chipItems}
        keyExtractor={(item) => item.id}
        selectedKey={selectedChildId ?? 'all'}
        style={styles.horizontalScroll}
        contentContainerStyle={styles.chipsRow}
        renderItem={(item) => (
          <CloudChip
            label={item.label}
            selected={item.id === 'all' ? selectedChildId === null : selectedChildId === item.id}
            onPress={() => setSelectedChildId(item.id === 'all' ? null : item.id)}
          />
        )}
      />

      {roomChildren.map((child) => {
        const doneCount = learningActivities.filter((a) =>
          a.completedByChildIds.includes(child.id)
        ).length;
        const pct = doneCount / Math.max(1, learningActivities.length);
        return (
          <GlassCard key={child.id} style={styles.childCard}>
            <View style={styles.childRow}>
              <CloudAvatar
                name={`${child.firstName} ${child.lastName}`}
                size={40}
                backgroundColor={colors.brandLavender}
              />
              <View style={styles.flex}>
                <View style={styles.rowBetween}>
                  <Text style={[styles.childName, { color: colors.textPrimary }]}>
                    {child.firstName} {child.lastName}
                  </Text>
                  <Text style={[styles.pctText, { color: colors.linkText }]}>
                    {doneCount}/{learningActivities.length} done
                  </Text>
                </View>
                <CloudProgressBar progress={pct} height={8} />
              </View>
            </View>
          </GlassCard>
        );
      })}

      {/* Assignable Activity Library */}
      <Text style={[styles.sectionTitle, { color: colors.textPrimary }]}>
        Assign Learning Invitations
      </Text>
    </View>
  );

  return (
    <ScreenListShell<LearningActivity>
      title="Learning Tracker"
      subtitle={`${room?.name ?? 'Class'} · Assign activities & track progress`}
      data={learningActivities}
      keyExtractor={(act) => act.id}
      listHeader={listHeader}
      renderItem={({ item: act }) => {
        const assignedCount = targetChildren.filter((c) =>
          act.assignedChildIds.includes(c.id)
        ).length;
        const allAssigned = targetChildren.length > 0 && assignedCount === targetChildren.length;

        return (
          <GlassCard>
            <View style={styles.rowBetween}>
              <CloudBadge label={act.category.toUpperCase()} tone="lavender" />
              <CloudBadge label={`${act.durationMinutes} min`} tone="blush" />
            </View>
            <View style={styles.actHead}>
              <BookOpen size={18} color={colors.brandPrimaryText} />
              <Text style={[styles.actTitle, { color: colors.textPrimary }]}>{act.title}</Text>
            </View>
            <Text style={[styles.meta, { color: colors.textSecondary }]}>{act.summary}</Text>
            <GlassButton
              label={
                allAssigned
                  ? `Assigned (${assignedCount}/${targetChildren.length})`
                  : selectedChildId
                    ? `Assign to ${targetChildren[0]?.firstName ?? 'Child'}`
                    : `Assign to ${room?.name ?? 'Class'}`
              }
              variant={allAssigned ? 'secondary' : 'primary'}
              icon={
                allAssigned ? (
                  <CheckCircle2 size={15} color={colors.textPrimary} />
                ) : (
                  <PlusCircle size={15} color={colors.textOnViolet} />
                )
              }
              onPress={() => {
                haptics.success();
                targetChildren.forEach((c) => assignLearningActivity(act.id, c.id));
                useToastStore.getState().show({
                  title: 'Activity assigned',
                  message: `${act.title} shared with ${targetChildren.length} learner(s).`,
                  tone: 'violet',
                });
              }}
            />
          </GlassCard>
        );
      }}
    />
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1, minWidth: 0 },
  headerBlock: { gap: 12 },
  horizontalScroll: { flexGrow: 0, flexShrink: 0 },
  card: { gap: 10 },
  rowBetween: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: 8 },
  cardTitle: { fontFamily: FontFamilies.bold, fontSize: 16 },
  meta: { fontFamily: FontFamilies.regular, fontSize: 13, lineHeight: 19 },
  chipsRow: { flexDirection: 'row', alignItems: 'center', gap: 8, paddingVertical: 4, paddingHorizontal: 2 },
  childCard: { paddingVertical: 0 },
  childRow: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  childName: { fontFamily: FontFamilies.bold, fontSize: 15 },
  pctText: { fontFamily: FontFamilies.bold, fontSize: 12 },
  sectionTitle: { fontFamily: FontFamilies.bold, fontSize: 17, marginTop: 4 },
  actHead: { flexDirection: 'row', alignItems: 'center', gap: 8, marginTop: 4 },
  actTitle: { flex: 1, fontFamily: FontFamilies.bold, fontSize: 17 },
});
