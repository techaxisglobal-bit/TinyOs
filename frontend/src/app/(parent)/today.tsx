import { router } from 'expo-router';
import {
  BarChart3,
  BookOpen,
  Calendar,
  CalendarX2,
  CheckCircle2,
  CreditCard,
  Image as ImageIcon,
  MessageCircle,
  Sparkles,
} from 'lucide-react-native';
import React, { useCallback, useMemo, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Pressable, StyleSheet, Text, View, type ListRenderItem } from 'react-native';

import { FormInput, type FormInputHandle } from '@/components/FormInput';
import { KeyboardModal } from '@/components/KeyboardModal';
import { ScreenListShell } from '@/components/ScreenShell';
import {
  CloudAvatar,
  CloudBadge,
  EmptyState,
  FontFamilies,
  GlassButton,
  GlassCard,
  HorizontalChipScroller,
  ProgressRing,
  Radii,
  TimelineItem,
  useTheme,
} from '@/design-system';
import { canAccessChild, canAccessConversation } from '@/lib/auth/rbac';
import { haptics } from '@/lib/haptics';
import type { ActivityLog, Child } from '@/lib/types/domain';
import { useAppStore } from '@/stores/appStore';

const logKeyExtractor = (log: ActivityLog) => log.id;
const childKeyExtractor = (child: Child) => child.id;

const QUICK_ACTIONS = [
  { label: 'Learn', icon: BookOpen, route: '/(parent)/activities' },
  { label: 'Progress', icon: BarChart3, route: '/(parent)/progress' },
  { label: 'Calendar', icon: Calendar, route: '/calendar' },
  { label: 'Gallery', icon: ImageIcon, route: '/gallery' },
  { label: 'Billing', icon: CreditCard, route: '/billing' },
] as const;

export default function ParentTodayScreen() {
  const { t } = useTranslation();
  const { colors, isDark } = useTheme();

  const currentUser = useAppStore((s) => s.currentUser);
  const children = useAppStore((s) => s.children);
  const classrooms = useAppStore((s) => s.classrooms);
  const attendance = useAppStore((s) => s.attendance);
  const activityLogs = useAppStore((s) => s.activityLogs);
  const learningActivities = useAppStore((s) => s.learningActivities);
  const conversations = useAppStore((s) => s.conversations);
  const activeChildId = useAppStore((s) => s.activeChildId);
  const setActiveChildId = useAppStore((s) => s.setActiveChildId);
  const acknowledgeIncident = useAppStore((s) => s.acknowledgeIncident);
  const reportParentAbsence = useAppStore((s) => s.reportParentAbsence);

  const [absenceModalOpen, setAbsenceModalOpen] = useState(false);
  const [absenceReason, setAbsenceReason] = useState('');
  const absenceReasonRef = useRef<FormInputHandle>(null);

  const myChildren = useMemo(
    () => children.filter((c) => canAccessChild(currentUser, c)),
    [children, currentUser]
  );

  const selectedChild = useMemo(
    () => myChildren.find((c) => c.id === activeChildId) ?? myChildren[0],
    [activeChildId, myChildren]
  );
  const classroomById = useMemo(() => {
    const map = new Map(classrooms.map((r) => [r.id, r]));
    return map;
  }, [classrooms]);
  const classroom = selectedChild ? classroomById.get(selectedChild.classroomId) : undefined;
  const childAttendance = useMemo(
    () => attendance.find((a) => a.childId === selectedChild?.id),
    [attendance, selectedChild?.id]
  );

  const childLogs = useMemo(
    () =>
      activityLogs
        .filter((l) => l.childId === selectedChild?.id)
        .sort((a, b) => new Date(b.occurredAt).getTime() - new Date(a.occurredAt).getTime()),
    [activityLogs, selectedChild?.id]
  );

  const assignedActivities = useMemo(
    () =>
      learningActivities.filter((a) =>
        selectedChild ? a.assignedChildIds.includes(selectedChild.id) : true
      ),
    [learningActivities, selectedChild]
  );
  const completedCount = useMemo(
    () =>
      assignedActivities.filter((a) =>
        selectedChild ? a.completedByChildIds.includes(selectedChild.id) : false
      ).length,
    [assignedActivities, selectedChild]
  );
  const totalGoal = Math.max(1, assignedActivities.length);
  const dailyProgress = (completedCount + Math.min(2, childLogs.length)) / (totalGoal + 2);

  const latestMessage = useMemo(
    () => conversations.find((c) => canAccessConversation(currentUser, c)),
    [conversations, currentUser]
  );

  const submitAbsence = useCallback(() => {
    if (!selectedChild) return;
    haptics.success();
    reportParentAbsence(selectedChild.id, absenceReason || 'Family day');
    setAbsenceReason('');
    setAbsenceModalOpen(false);
  }, [absenceReason, reportParentAbsence, selectedChild]);

  const greetingKey = useMemo(() => {
    const hour = new Date().getHours();
    return hour < 12
      ? 'parent.goodMorning'
      : hour < 17
        ? 'parent.goodAfternoon'
        : 'parent.goodEvening';
  }, []);

  const handleOpenChildProfile = useCallback(() => {
    if (!selectedChild) return;
    router.push({ pathname: '/child/[childId]', params: { childId: selectedChild.id } });
  }, [selectedChild]);

  const handleOpenAbsenceModal = useCallback(() => setAbsenceModalOpen(true), []);

  const handleOpenLatestMessage = useCallback(() => {
    if (!latestMessage) return;
    router.push({
      pathname: '/chat/[conversationId]',
      params: { conversationId: latestMessage.id },
    });
  }, [latestMessage]);

  const handlePressMedia = useCallback((item: ActivityLog) => {
    router.push({ pathname: '/media/[mediaId]', params: { mediaId: item.id } });
  }, []);

  const handleAcknowledgeIncident = useCallback(
    (logId: string) => {
      haptics.success();
      acknowledgeIncident(logId);
    },
    [acknowledgeIncident]
  );

  const renderTimelineItem = useCallback<ListRenderItem<ActivityLog>>(
    ({ item: log, index }) => (
      <TimelineItem
        log={log}
        index={index}
        onPressMedia={handlePressMedia}
        onAcknowledgeIncident={handleAcknowledgeIncident}
      />
    ),
    [handleAcknowledgeIncident, handlePressMedia]
  );

  const renderChildChip = useCallback(
    (child: Child) => {
      const active = child.id === selectedChild?.id;
      return (
        <Pressable
          accessibilityRole="tab"
          accessibilityState={{ selected: active }}
          onPress={() => {
            haptics.selection();
            setActiveChildId(child.id);
          }}
          style={({ pressed }) => [
            styles.carouselCard,
            {
              backgroundColor: active ? colors.brandPrimary : colors.cardBg,
              borderColor: active ? colors.brandPrimary : colors.cardBorder,
            },
            pressed && styles.pressedScale,
          ]}
        >
          <CloudAvatar
            name={`${child.firstName} ${child.lastName}`}
            size={40}
            backgroundColor={active ? colors.bgBase : colors.brandLavender}
            ringColor={active ? colors.brandPink : undefined}
          />
          <View style={styles.carouselTextCol}>
            <Text
              style={[
                styles.carouselName,
                { color: active ? colors.textOnViolet : colors.textPrimary },
              ]}
            >
              {child.firstName}
            </Text>
            <Text
              style={[
                styles.carouselSub,
                {
                  color: active
                    ? colors.textOnVioletMuted
                    : isDark
                      ? colors.brandLavender
                      : colors.textMuted,
                },
              ]}
            >
              {classroomById.get(child.classroomId)?.name ?? 'Studio'}
            </Text>
          </View>
        </Pressable>
      );
    },
    [
      classroomById,
      colors.bgBase,
      colors.brandLavender,
      colors.brandPink,
      colors.brandPrimary,
      colors.cardBg,
      colors.cardBorder,
      colors.textMuted,
      colors.textOnViolet,
      colors.textOnVioletMuted,
      colors.textPrimary,
      isDark,
      selectedChild?.id,
      setActiveChildId,
    ]
  );

  const listHeader = useMemo(
    () => (
      <View style={styles.headerBlock}>
        {/* Child Switcher Avatar Carousel */}
        <HorizontalChipScroller
          data={myChildren}
          keyExtractor={childKeyExtractor}
          selectedKey={selectedChild?.id ?? null}
          style={styles.horizontalScroll}
          contentContainerStyle={styles.carouselRow}
          renderItem={renderChildChip}
        />

        {/* Daily Progress Ring + Attendance Hero */}
        {selectedChild ? (
          <GlassCard elevated radius={Radii.cardLarge}>
            <View style={styles.heroWrap}>
              <ProgressRing
                progress={dailyProgress}
                size={92}
                caption="Today"
                accentColor={colors.brandPrimary}
              />
              <View style={styles.heroMeta}>
                <View style={styles.heroTitleRow}>
                  <Text style={[styles.childName, { color: colors.textPrimary }]}>
                    {selectedChild.firstName}’s Day
                  </Text>
                  <CloudBadge
                    label={
                      childAttendance?.status === 'checked_in'
                        ? t('teacher.present')
                        : childAttendance?.status === 'absent'
                          ? t('teacher.absent')
                          : t('teacher.notArrived')
                    }
                    tone={childAttendance?.status === 'checked_in' ? 'lavender' : 'blush'}
                    dot
                  />
                </View>
                <Text style={[styles.roomMeta, { color: colors.textSecondary }]}>
                  {classroom?.name ?? 'Studio'} · {completedCount} of {assignedActivities.length} activities finished · {childLogs.length} moments logged
                </Text>
                <View style={styles.heroBtnRow}>
                  <GlassButton
                    label="Child Profile"
                    variant="secondary"
                    onPress={handleOpenChildProfile}
                    style={styles.compactBtn}
                  />
                  <Pressable
                    accessibilityRole="button"
                    accessibilityLabel={t('parent.reportAbsence')}
                    onPress={handleOpenAbsenceModal}
                    style={({ pressed }) => [
                      styles.absenceChip,
                      { backgroundColor: colors.chipBg, borderColor: colors.cardBorder },
                      pressed && styles.pressedScale,
                    ]}
                  >
                    <CalendarX2 size={15} color={colors.brandPinkText} />
                    <Text style={[styles.absenceChipText, { color: colors.textPrimary }]}>
                      Absence
                    </Text>
                  </Pressable>
                </View>
              </View>
            </View>
          </GlassCard>
        ) : null}

        {/* Quick Actions */}
        <View style={styles.quickGrid}>
          {QUICK_ACTIONS.map((qa) => {
            const Icon = qa.icon;
            return (
              <Pressable
                key={qa.label}
                accessibilityRole="button"
                accessibilityLabel={qa.label}
                onPress={() => {
                  haptics.light();
                  router.push(qa.route);
                }}
                style={({ pressed }) => [
                  styles.quickTile,
                  { backgroundColor: colors.cardBg, borderColor: colors.cardBorder },
                  pressed && styles.pressedScale,
                ]}
              >
                <View style={[styles.quickIcon, { backgroundColor: colors.surfaceTintedLavender }]}>
                  <Icon size={18} color={colors.tintedLavenderText} strokeWidth={2} />
                </View>
                <Text style={[styles.quickLabel, { color: colors.textPrimary }]}>
                  {qa.label}
                </Text>
              </Pressable>
            );
          })}
        </View>

        {/* Latest Teacher Message Card */}
        {latestMessage ? (
          <GlassCard
            tintColor={colors.surfaceTintedLavender}
            onPress={handleOpenLatestMessage}
          >
            <View style={styles.msgRow}>
              <View style={[styles.msgIcon, { backgroundColor: colors.brandPrimary }]}>
                <MessageCircle size={18} color={colors.textOnViolet} strokeWidth={2} />
              </View>
              <View style={styles.flex}>
                <View style={styles.msgTop}>
                  <Text style={[styles.msgTitle, { color: colors.tintedLavenderText }]}>
                    Latest from {latestMessage.title}
                  </Text>
                  {latestMessage.unreadCount > 0 ? (
                    <CloudBadge label={`${latestMessage.unreadCount} new`} tone="blush" dot />
                  ) : null}
                </View>
                <Text numberOfLines={2} style={[styles.msgPreview, { color: colors.tintedLavenderMuted }]}>
                  {latestMessage.lastMessagePreview}
                </Text>
              </View>
            </View>
          </GlassCard>
        ) : null}

        {/* Today's Activities Timeline */}
        <View style={styles.sectionHeader}>
          <Sparkles size={16} color={colors.brandPrimaryText} />
          <Text style={[styles.sectionTitle, { color: colors.textPrimary }]}>
            Today’s Moments & Activities
          </Text>
        </View>
      </View>
    ),
    [
      assignedActivities.length,
      childAttendance?.status,
      childLogs.length,
      classroom?.name,
      colors.brandPinkText,
      colors.brandPrimary,
      colors.brandPrimaryText,
      colors.cardBg,
      colors.cardBorder,
      colors.chipBg,
      colors.surfaceTintedLavender,
      colors.textOnViolet,
      colors.textPrimary,
      colors.textSecondary,
      colors.tintedLavenderMuted,
      colors.tintedLavenderText,
      completedCount,
      dailyProgress,
      handleOpenAbsenceModal,
      handleOpenChildProfile,
      handleOpenLatestMessage,
      latestMessage,
      myChildren,
      renderChildChip,
      selectedChild,
      t,
    ]
  );

  return (
    <ScreenListShell<ActivityLog>
      title="Home"
      subtitle={t(greetingKey, { name: currentUser?.fullName?.split(' ')[0] ?? 'Maya' })}
      data={childLogs}
      keyExtractor={logKeyExtractor}
      itemGap={0}
      listHeader={listHeader}
      ListEmptyComponent={
        <EmptyState
          variant="empty"
          title="A calm morning so far"
          subtitle="Meals, naps, studio discoveries, and warm notes will drift in live as teachers log them."
        />
      }
      renderItem={renderTimelineItem}
      overlayChildren={
        <KeyboardModal visible={absenceModalOpen} onClose={() => setAbsenceModalOpen(false)}>
          <Text style={[styles.modalTitle, { color: colors.textPrimary }]}>
            {t('parent.reportAbsence')} · {selectedChild?.firstName}
          </Text>
          <FormInput
            ref={absenceReasonRef}
            preset="text"
            name="absence-reason"
            label="Reason"
            value={absenceReason}
            onChangeText={setAbsenceReason}
            returnKeyType="done"
            onSubmitEditing={submitAbsence}
            placeholder={t('parent.absenceReasonPlaceholder')}
          />
          <View style={styles.modalActions}>
            <GlassButton
              label={t('common.cancel')}
              variant="ghost"
              onPress={() => setAbsenceModalOpen(false)}
              style={styles.modalBtn}
            />
            <GlassButton
              label={t('common.confirm')}
              icon={<CheckCircle2 size={16} color={colors.textOnViolet} />}
              onPress={submitAbsence}
              style={styles.modalBtn}
            />
          </View>
        </KeyboardModal>
      }
    />
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1, minWidth: 0 },
  headerBlock: { gap: 14 },
  horizontalScroll: { flexGrow: 0, flexShrink: 0 },
  carouselRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    paddingVertical: 4,
    paddingHorizontal: 2,
  },
  carouselCard: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    minHeight: 58,
    paddingHorizontal: 14,
    paddingVertical: 8,
    borderRadius: Radii.pill,
    borderWidth: 1,
  },
  carouselTextCol: { gap: 1 },
  carouselName: { fontFamily: FontFamilies.bold, fontSize: 15 },
  carouselSub: { fontFamily: FontFamilies.medium, fontSize: 11 },
  heroWrap: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    alignItems: 'center',
    gap: 16,
  },
  heroMeta: {
    flex: 1,
    minWidth: 190,
    gap: 6,
  },
  heroTitleRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    flexWrap: 'wrap',
    gap: 8,
  },
  childName: { fontFamily: FontFamilies.bold, fontSize: 20 },
  roomMeta: { fontFamily: FontFamilies.regular, fontSize: 13, lineHeight: 19 },
  heroBtnRow: { flexDirection: 'row', flexWrap: 'wrap', gap: 8, marginTop: 4 },
  compactBtn: { minHeight: 44 },
  absenceChip: {
    minHeight: 44,
    paddingHorizontal: 14,
    borderRadius: Radii.pill,
    borderWidth: 1,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  absenceChipText: { fontFamily: FontFamilies.semibold, fontSize: 13 },
  quickGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 10,
  },
  quickTile: {
    flexGrow: 1,
    minWidth: 100,
    minHeight: 74,
    borderRadius: Radii.card,
    borderWidth: 1,
    padding: 10,
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
  },
  quickIcon: {
    width: 34,
    height: 34,
    borderRadius: 17,
    alignItems: 'center',
    justifyContent: 'center',
  },
  quickLabel: { fontFamily: FontFamilies.bold, fontSize: 12, textAlign: 'center' },
  msgRow: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  msgIcon: {
    width: 40,
    height: 40,
    borderRadius: 20,
    alignItems: 'center',
    justifyContent: 'center',
  },
  msgTop: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', justifyContent: 'space-between', gap: 8 },
  msgTitle: { flexGrow: 1, flexShrink: 1, fontFamily: FontFamilies.bold, fontSize: 14 },
  msgPreview: { fontFamily: FontFamilies.regular, fontSize: 13, marginTop: 2 },
  sectionHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    marginTop: 4,
  },
  sectionTitle: { fontFamily: FontFamilies.bold, fontSize: 17 },
  modalTitle: { fontFamily: FontFamilies.bold, fontSize: 18 },
  modalActions: { flexDirection: 'row', flexWrap: 'wrap', gap: 10 },
  modalBtn: { flexGrow: 1, minWidth: 110 },
  pressedScale: {
    opacity: 0.8,
    transform: [{ scale: 0.97 }],
  },
});
