import { router } from 'expo-router';
import { CalendarX2, CheckCircle2, Sparkles } from 'lucide-react-native';
import React, { useMemo, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { FlatList, Modal, Pressable, RefreshControl, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { ModalScrollContainer } from '@/components/ModalScrollContainer';
import { ScreenShellHeader } from '@/components/ScreenShell';
import {
  Accents,
  EmptyState,
  FontFamilies,
  GlassButton,
  GlassCard,
  GlassInput,
  HorizontalChipRow,
  Radii,
  TimelineItem,
  useTinyTheme,
} from '@/design-system';
import { haptics } from '@/lib/haptics';
import { usePullToRefresh } from '@/lib/hooks/usePullToRefresh';
import {
  getVerticalBounceProps,
  useTabBarClearance,
  VERTICAL_SCROLL_PROPS,
} from '@/lib/scrollDefaults';
import type { ActivityLog } from '@/lib/types/domain';
import { useAppStore } from '@/stores/appStore';

export default function ParentTodayScreen() {
  const { t } = useTranslation();
  const { tokens } = useTinyTheme();
  const insets = useSafeAreaInsets();
  const tabClearance = useTabBarClearance();
  const { refreshing, onRefresh } = usePullToRefresh();

  const currentUser = useAppStore((s) => s.currentUser);
  const children = useAppStore((s) => s.children);
  const classrooms = useAppStore((s) => s.classrooms);
  const attendance = useAppStore((s) => s.attendance);
  const activityLogs = useAppStore((s) => s.activityLogs);
  const activeChildId = useAppStore((s) => s.activeChildId);
  const setActiveChildId = useAppStore((s) => s.setActiveChildId);
  const acknowledgeIncident = useAppStore((s) => s.acknowledgeIncident);
  const reportParentAbsence = useAppStore((s) => s.reportParentAbsence);

  const [absenceModalOpen, setAbsenceModalOpen] = useState(false);
  const [absenceReason, setAbsenceReason] = useState('');

  const myChildren = useMemo(() => {
    const ids = currentUser?.childIds ?? [];
    const list = children.filter((c) => ids.includes(c.id));
    return list.length > 0 ? list : children.slice(0, 2);
  }, [children, currentUser]);

  const selectedChild = myChildren.find((c) => c.id === activeChildId) ?? myChildren[0];
  const classroom = classrooms.find((r) => r.id === selectedChild?.classroomId);
  const childAttendance = attendance.find((a) => a.childId === selectedChild?.id);

  const childLogs = useMemo(
    () =>
      activityLogs
        .filter((l) => l.childId === selectedChild?.id)
        .sort((a, b) => new Date(b.occurredAt).getTime() - new Date(a.occurredAt).getTime()),
    [activityLogs, selectedChild?.id]
  );

  const submitAbsence = () => {
    if (!selectedChild) return;
    haptics.success();
    reportParentAbsence(selectedChild.id, absenceReason || 'Family day');
    setAbsenceReason('');
    setAbsenceModalOpen(false);
  };

  const hour = new Date().getHours();
  const greetingKey =
    hour < 12 ? 'parent.goodMorning' : hour < 17 ? 'parent.goodAfternoon' : 'parent.goodEvening';

  return (
    <View style={styles.flex}>
      <FlatList<ActivityLog>
        {...VERTICAL_SCROLL_PROPS}
        {...getVerticalBounceProps(true)}
        data={childLogs}
        keyExtractor={(log) => log.id}
        style={styles.flex}
        refreshControl={
          <RefreshControl
            refreshing={refreshing}
            onRefresh={onRefresh}
            tintColor={Accents.coral}
            colors={[Accents.coral, Accents.aqua]}
          />
        }
        contentContainerStyle={[
          styles.scrollContent,
          {
            paddingTop: insets.top + 8,
            paddingBottom: tabClearance,
          },
        ]}
        ListHeaderComponent={
          <View style={styles.headerBlock}>
            <ScreenShellHeader
              title={t('tabs.today')}
              subtitle={t(greetingKey, { name: currentUser?.fullName?.split(' ')[0] ?? 'Maya' })}
            />

            <HorizontalChipRow
              data={myChildren}
              keyExtractor={(child) => child.id}
              selectedKey={selectedChild?.id ?? null}
              edgeBleed={18}
              accessibilityLabel="Child selector"
              renderChip={(child) => {
                const active = child.id === selectedChild?.id;
                return (
                  <Pressable
                    accessibilityRole="tab"
                    accessibilityState={{ selected: active }}
                    onPress={() => {
                      haptics.selection();
                      setActiveChildId(child.id);
                    }}
                    style={[
                      styles.childPill,
                      {
                        backgroundColor: active ? Accents.coral : tokens.glassFillElevated,
                        borderColor: active ? Accents.coral : tokens.specularStart,
                      },
                    ]}
                  >
                    <Text
                      style={[
                        styles.childPillText,
                        { color: active ? '#FFFFFF' : tokens.textPrimary },
                      ]}
                    >
                      {child.firstName}
                    </Text>
                  </Pressable>
                );
              }}
            />

            {selectedChild ? (
              <GlassCard elevated>
                <View style={styles.statusRow}>
                  <View style={[styles.avatar, { backgroundColor: selectedChild.avatarColor }]}>
                    <Text style={styles.avatarText}>
                      {selectedChild.firstName[0]}
                      {selectedChild.lastName[0]}
                    </Text>
                  </View>
                  <View style={styles.flex}>
                    <Text style={[styles.childName, { color: tokens.textPrimary }]}>
                      {selectedChild.firstName} {selectedChild.lastName}
                    </Text>
                    <Text style={[styles.roomMeta, { color: tokens.textSecondary }]}>
                      {classroom?.name ?? 'Classroom'} ·{' '}
                      {childAttendance?.status === 'checked_in'
                        ? t('teacher.present')
                        : childAttendance?.status === 'absent'
                          ? t('teacher.absent')
                          : t('teacher.notArrived')}
                    </Text>
                  </View>
                  <Pressable
                    accessibilityRole="button"
                    accessibilityLabel={t('parent.reportAbsence')}
                    onPress={() => setAbsenceModalOpen(true)}
                    style={[styles.absenceChip, { borderColor: tokens.specularStart }]}
                  >
                    <CalendarX2 size={15} color={Accents.coral} />
                    <Text style={[styles.absenceChipText, { color: tokens.textPrimary }]}>
                      {t('parent.reportAbsence')}
                    </Text>
                  </Pressable>
                </View>
              </GlassCard>
            ) : null}

            <View style={styles.sectionHeader}>
              <Sparkles size={16} color={Accents.aqua} />
              <Text style={[styles.sectionTitle, { color: tokens.textPrimary }]}>
                {t('parent.livingTimeline')}
              </Text>
            </View>
          </View>
        }
        renderItem={({ item: log, index }) => (
          <TimelineItem
            log={log}
            index={index}
            onPressMedia={(item) =>
              router.push({ pathname: '/media/[mediaId]', params: { mediaId: item.id } })
            }
            onAcknowledgeIncident={(logId) => {
              haptics.success();
              acknowledgeIncident(logId);
            }}
          />
        )}
        ListEmptyComponent={
          <EmptyState
            title="A quiet morning so far"
            subtitle="Meals, naps, photos, and joyful moments will ripple in live as teachers log them."
          />
        }
      />

      {/* Absence Report Modal */}
      <Modal
        visible={absenceModalOpen}
        transparent
        animationType="fade"
        onRequestClose={() => setAbsenceModalOpen(false)}
      >
        <ModalScrollContainer>
          <GlassCard elevated style={styles.modalCard}>
            <Text style={[styles.modalTitle, { color: tokens.textPrimary }]}>
              {t('parent.reportAbsence')} · {selectedChild?.firstName}
            </Text>
            <GlassInput
              label="Reason"
              value={absenceReason}
              onChangeText={setAbsenceReason}
              placeholder={t('parent.absenceReasonPlaceholder')}
            />
            <View style={styles.modalActions}>
              <GlassButton
                label={t('common.cancel')}
                variant="glass"
                onPress={() => setAbsenceModalOpen(false)}
                style={styles.flex}
              />
              <GlassButton
                label={t('common.confirm')}
                icon={<CheckCircle2 size={16} color="#FFF" />}
                onPress={submitAbsence}
                style={styles.flex}
              />
            </View>
          </GlassCard>
        </ModalScrollContainer>
      </Modal>
    </View>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  scrollContent: { paddingHorizontal: 18 },
  headerBlock: { gap: 14, marginBottom: 12 },
  childPill: {
    minHeight: 44,
    paddingHorizontal: 18,
    borderRadius: Radii.pill,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  childPillText: {
    fontFamily: FontFamilies.bold,
    fontSize: 14,
  },
  statusRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
  },
  avatar: {
    width: 48,
    height: 48,
    borderRadius: 24,
    alignItems: 'center',
    justifyContent: 'center',
  },
  avatarText: {
    color: '#FFF',
    fontFamily: FontFamilies.bold,
    fontSize: 17,
  },
  childName: {
    fontFamily: FontFamilies.bold,
    fontSize: 17,
  },
  roomMeta: {
    fontFamily: FontFamilies.medium,
    fontSize: 13,
    marginTop: 2,
  },
  absenceChip: {
    minHeight: 44,
    paddingHorizontal: 12,
    borderRadius: Radii.pill,
    borderWidth: 1,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  absenceChipText: {
    fontFamily: FontFamilies.semibold,
    fontSize: 12,
  },
  sectionHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    marginTop: 4,
    paddingHorizontal: 2,
  },
  sectionTitle: {
    fontFamily: FontFamilies.bold,
    fontSize: 16,
  },
  modalCard: {
    width: '100%',
    maxWidth: 400,
    gap: 14,
  },
  modalTitle: {
    fontFamily: FontFamilies.bold,
    fontSize: 18,
  },
  modalActions: {
    flexDirection: 'row',
    gap: 10,
  },
});
