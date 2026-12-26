import { router } from 'expo-router';
import { BookOpen, Building2, Plus, UserPlus } from 'lucide-react-native';
import React, { useMemo, useRef, useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';

import { FormInput, type FormInputHandle } from '@/components/FormInput';
import { KeyboardModal } from '@/components/KeyboardModal';
import { ScreenSectionShell } from '@/components/ScreenShell';
import {
  CloudBadge,
  CloudChip,
  EmptyState,
  FontFamilies,
  GlassButton,
  GlassCard,
  useTheme,
} from '@/design-system';
import { canAccessChild } from '@/lib/auth/rbac';
import { haptics } from '@/lib/haptics';
import type { ActivityDifficulty, Classroom, LearningActivity, LearningCategory } from '@/lib/types/domain';
import { computeClassroomRatio, useAppStore } from '@/stores/appStore';
import { useToastStore } from '@/stores/toastStore';

export default function OwnerClassesAndCurriculumScreen() {
  const { colors } = useTheme();

  const currentUser = useAppStore((s) => s.currentUser);
  const classrooms = useAppStore((s) => s.classrooms);
  const children = useAppStore((s) => s.children);
  const attendance = useAppStore((s) => s.attendance);
  const staff = useAppStore((s) => s.staff);
  const learningActivities = useAppStore((s) => s.learningActivities);
  const addClassroom = useAppStore((s) => s.addClassroom);
  const assignStaffToRoom = useAppStore((s) => s.assignStaffToRoom);
  const addLearningActivity = useAppStore((s) => s.addLearningActivity);

  const [roomOpen, setRoomOpen] = useState(false);
  const [roomName, setRoomName] = useState('');
  const [ratio, setRatio] = useState('6');
  const [roomNameError, setRoomNameError] = useState<string | null>(null);
  const roomNameRef = useRef<FormInputHandle>(null);
  const ratioRef = useRef<FormInputHandle>(null);

  const [actOpen, setActOpen] = useState(false);
  const [actTitle, setActTitle] = useState('');
  const [actCategory, setActCategory] = useState<LearningCategory>('creativity');
  const [actDifficulty, setActDifficulty] = useState<ActivityDifficulty>('explorer');
  const [actSummary, setActSummary] = useState('');
  const [actTitleError, setActTitleError] = useState<string | null>(null);
  const actTitleRef = useRef<FormInputHandle>(null);
  const summaryRef = useRef<FormInputHandle>(null);

  const handleCreateRoom = () => {
    if (!roomName.trim()) {
      haptics.error();
      setRoomNameError('Enter a classroom name.');
      roomNameRef.current?.focus();
      return;
    }
    haptics.success();
    addClassroom({
      name: roomName.trim(),
      ageGroup: 'preschool',
      targetRatioChildren: Math.max(1, Number(ratio || 6)),
      capacity: 14,
      colorToken: 'violet',
    });
    setRoomName('');
    setRoomNameError(null);
    setRoomOpen(false);
    useToastStore.getState().show({ title: 'Classroom created', tone: 'violet' });
  };

  const handleCreateActivity = () => {
    if (!actTitle.trim()) {
      haptics.error();
      setActTitleError('Enter a title for this activity.');
      actTitleRef.current?.focus();
      return;
    }
    haptics.success();
    addLearningActivity({
      title: actTitle.trim(),
      category: actCategory,
      difficulty: actDifficulty,
      durationMinutes: 12,
      summary: actSummary.trim() || 'Guided classroom invitation designed for curious learners.',
    });
    setActTitle('');
    setActSummary('');
    setActTitleError(null);
    setActOpen(false);
    useToastStore.getState().show({ title: 'Added to curriculum library', tone: 'blush' });
  };

  type ClassesSectionItem =
    | { kind: 'classroom'; id: string; classroom: Classroom }
    | { kind: 'activity'; id: string; activity: LearningActivity };

  type ClassesSection = {
    kind: 'classrooms' | 'activities';
    title: string;
    data: ClassesSectionItem[];
  };

  const accessibleChildren = useMemo(
    () =>
      children.filter((ch) => (currentUser ? canAccessChild(currentUser, ch) : true)),
    [children, currentUser]
  );

  const sections = useMemo<ClassesSection[]>(
    () => [
      {
        kind: 'classrooms',
        title: `Classrooms (${classrooms.length})`,
        data: classrooms.map((classroom) => ({
          kind: 'classroom',
          id: classroom.id,
          classroom,
        })),
      },
      {
        kind: 'activities',
        title: `Curriculum Library (${learningActivities.length})`,
        data: learningActivities.map((activity) => ({
          kind: 'activity',
          id: activity.id,
          activity,
        })),
      },
    ],
    [classrooms, learningActivities]
  );

  return (
    <ScreenSectionShell<ClassesSectionItem, ClassesSection>
      title="Classes & Curriculum"
      subtitle="Create rooms, assign teachers & curate activities"
      sections={sections}
      keyExtractor={(item) => `${item.kind}-${item.id}`}
      extraData={{ attendance, staff, accessibleChildren }}
      ListEmptyComponent={
        <EmptyState
          variant="empty"
          title="No classrooms or activities yet"
          subtitle="Create a classroom or learning activity to organize your center."
        />
      }
      renderSectionHeader={({ section }) =>
        section.kind === 'classrooms' ? (
          <View style={styles.sectionHeader}>
            <View style={styles.titleRow}>
              <Building2 size={18} color={colors.brandPrimaryText} />
              <Text style={[styles.sectionTitle, { color: colors.textPrimary }]}>
                {section.title}
              </Text>
            </View>
            <GlassButton
              label="New Class"
              variant="primary"
              icon={<Plus size={14} color={colors.textOnViolet} />}
              onPress={() => setRoomOpen(true)}
            />
          </View>
        ) : (
          <View style={[styles.sectionHeader, { marginTop: 8 }]}>
            <View style={styles.titleRow}>
              <BookOpen size={18} color={colors.brandPrimaryText} />
              <Text style={[styles.sectionTitle, { color: colors.textPrimary }]}>
                {section.title}
              </Text>
            </View>
            <GlassButton
              label="New Activity"
              variant="secondary"
              icon={<Plus size={14} color={colors.textPrimary} />}
              onPress={() => setActOpen(true)}
            />
          </View>
        )
      }
      renderItem={({ item }) => {
        if (item.kind === 'classroom') {
          const c = item.classroom;
          const roomRatio = computeClassroomRatio(c, attendance);
          const assignedTeachers = staff.filter((s) => s.classroomIds.includes(c.id));
          const roomChildren = accessibleChildren.filter((ch) => ch.classroomId === c.id);
          return (
            <GlassCard style={styles.cardGap}>
              <View style={styles.sectionHeader}>
                <View style={styles.flex}>
                  <Text style={[styles.cardTitle, { color: colors.textPrimary }]}>{c.name}</Text>
                  <Text style={[styles.meta, { color: colors.textSecondary }]}>
                    {c.ageGroup.toUpperCase()} · {roomRatio.presentCount} present · Capacity {c.capacity} · Ratio {c.targetRatioChildren}:1
                  </Text>
                </View>
                <CloudBadge
                  label={`${c.activeStaffCount} teacher(s)`}
                  tone={roomRatio.isOverRatio ? 'blush' : 'lavender'}
                />
              </View>

              <View style={styles.chipWrap}>
                {assignedTeachers.map((st) => (
                  <CloudChip key={st.id} label={`${st.fullName} (${st.title})`} />
                ))}
                {assignedTeachers.length === 0 ? <CloudChip label="Float Teacher Coverage" tone="blush" /> : null}
              </View>

              {roomChildren.length > 0 ? (
                <View style={styles.chipWrap}>
                  {roomChildren.map((ch) => (
                    <CloudChip
                      key={ch.id}
                      label={`${ch.firstName} ${ch.lastName}`}
                      tone="lavender"
                      onPress={() =>
                        router.push({ pathname: '/child/[childId]', params: { childId: ch.id } })
                      }
                    />
                  ))}
                </View>
              ) : null}

              <View style={styles.btnRow}>
                <GlassButton
                  label="+ Assign Teacher"
                  variant="secondary"
                  icon={<UserPlus size={14} color={colors.textPrimary} />}
                  onPress={() => {
                    assignStaffToRoom(c.id, 1);
                    useToastStore.getState().show({ title: `Teacher assigned to ${c.name}`, tone: 'violet' });
                  }}
                  style={styles.flexBtn}
                />
                {c.activeStaffCount > 1 ? (
                  <GlassButton
                    label="Release 1 Teacher"
                    variant="ghost"
                    onPress={() => assignStaffToRoom(c.id, -1)}
                    style={styles.flexBtn}
                  />
                ) : null}
              </View>
            </GlassCard>
          );
        }

        const act = item.activity;
        return (
          <GlassCard>
            <View style={styles.chipWrap}>
              <CloudBadge label={act.category.toUpperCase()} tone="lavender" />
              <CloudBadge label={act.difficulty} tone="blush" />
              <CloudBadge label={`${act.durationMinutes} min`} tone="violet" />
            </View>
            <Text style={[styles.cardTitle, { color: colors.textPrimary, marginTop: 4 }]}>
              {act.title}
            </Text>
            <Text style={[styles.meta, { color: colors.textSecondary }]}>{act.summary}</Text>
          </GlassCard>
        );
      }}
      overlayChildren={
        <>
          {/* New Class Modal */}
          <KeyboardModal
            visible={roomOpen}
            initialFocusRef={roomNameRef}
            onClose={() => {
              setRoomNameError(null);
              setRoomOpen(false);
            }}
          >
            <Text style={[styles.modalTitle, { color: colors.textPrimary }]}>Create Classroom</Text>
            <FormInput
              ref={roomNameRef}
              preset="text"
              autoCapitalize="words"
              name="create-room-name"
              label="Classroom Name"
              value={roomName}
              onChangeText={(next) => {
                setRoomName(next);
                setRoomNameError(null);
              }}
              placeholder="Starlight Pre-K"
              nextFieldRef={ratioRef}
              error={roomNameError ?? undefined}
            />
            <FormInput
              ref={ratioRef}
              preset="numeric"
              name="create-room-ratio"
              label="Target Children per Teacher"
              value={ratio}
              onChangeText={setRatio}
              returnKeyType="done"
              onSubmitEditing={handleCreateRoom}
            />
            <View style={styles.btnRow}>
              <GlassButton label="Cancel" variant="ghost" style={styles.flexBtn} onPress={() => setRoomOpen(false)} />
              <GlassButton label="Create" variant="primary" style={styles.flexBtn} onPress={handleCreateRoom} />
            </View>
          </KeyboardModal>

          {/* New Curriculum Activity Modal */}
          <KeyboardModal
            visible={actOpen}
            initialFocusRef={actTitleRef}
            onClose={() => {
              setActTitleError(null);
              setActOpen(false);
            }}
          >
            <Text style={[styles.modalTitle, { color: colors.textPrimary }]}>New Learning Activity</Text>
            <FormInput
              ref={actTitleRef}
              preset="text"
              autoCapitalize="words"
              name="create-activity-title"
              label="Activity Title"
              value={actTitle}
              onChangeText={(next) => {
                setActTitle(next);
                setActTitleError(null);
              }}
              placeholder="Lavender Moon Rhythm"
              nextFieldRef={summaryRef}
              error={actTitleError ?? undefined}
            />
            <View style={styles.chipWrap}>
              {(['language', 'math', 'creativity', 'motor', 'social'] as LearningCategory[]).map((cat) => (
                <CloudChip
                  key={cat}
                  label={cat}
                  selected={actCategory === cat}
                  onPress={() => setActCategory(cat)}
                />
              ))}
            </View>
            <View style={styles.chipWrap}>
              {(['explorer', 'builder', 'star'] as ActivityDifficulty[]).map((diff) => (
                <CloudChip
                  key={diff}
                  label={diff}
                  tone="blush"
                  selected={actDifficulty === diff}
                  onPress={() => setActDifficulty(diff)}
                />
              ))}
            </View>
            <FormInput
              ref={summaryRef}
              preset="multiline"
              name="create-activity-summary"
              label="Prompt Summary"
              value={actSummary}
              onChangeText={setActSummary}
              placeholder="Guide gentle exploratory steps…"
            />
            <View style={styles.btnRow}>
              <GlassButton label="Cancel" variant="ghost" style={styles.flexBtn} onPress={() => setActOpen(false)} />
              <GlassButton label="Save Activity" variant="primary" style={styles.flexBtn} onPress={handleCreateActivity} />
            </View>
          </KeyboardModal>
        </>
      }
    />
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  sectionHeader: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 8,
  },
  titleRow: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  sectionTitle: { fontFamily: FontFamilies.bold, fontSize: 17 },
  cardGap: { gap: 10 },
  cardTitle: { fontFamily: FontFamilies.bold, fontSize: 16 },
  meta: { fontFamily: FontFamilies.regular, fontSize: 13, lineHeight: 19, marginTop: 2 },
  chipWrap: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  btnRow: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  flexBtn: { flexGrow: 1, minWidth: 120 },
  modalTitle: { fontFamily: FontFamilies.bold, fontSize: 18 },
});
