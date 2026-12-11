import { router } from 'expo-router';
import { AlertTriangle, BellRing, Plus, UserPlus } from 'lucide-react-native';
import React, { useMemo, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Modal, RefreshControl, SectionList, StyleSheet, Text, View } from 'react-native';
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
  Radii,
  RoomBubble,
  useTinyTheme,
} from '@/design-system';
import { haptics } from '@/lib/haptics';
import { usePullToRefresh } from '@/lib/hooks/usePullToRefresh';
import {
  getVerticalBounceProps,
  useTabBarClearance,
  VERTICAL_SCROLL_PROPS,
} from '@/lib/scrollDefaults';
import type { Classroom } from '@/lib/types/domain';
import { computeClassroomRatio, useAppStore, type RatioStatus } from '@/stores/appStore';

interface RoomRatioItem {
  room: Classroom;
  ratio: RatioStatus;
}

type PulseSectionItem =
  | { kind: 'alert'; id: string; item: RoomRatioItem }
  | { kind: 'bubble_row'; id: string; pair: RoomRatioItem[] };

interface PulseSection {
  key: 'alerts' | 'bubbles';
  data: PulseSectionItem[];
}

export default function DirectorPulseScreen() {
  const { t } = useTranslation();
  const { tokens } = useTinyTheme();
  const insets = useSafeAreaInsets();
  const tabClearance = useTabBarClearance();
  const { refreshing, onRefresh } = usePullToRefresh();

  const organization = useAppStore((s) => s.organization);
  const classrooms = useAppStore((s) => s.classrooms);
  const children = useAppStore((s) => s.children);
  const attendance = useAppStore((s) => s.attendance);
  const assignStaffToRoom = useAppStore((s) => s.assignStaffToRoom);
  const setActiveClassroomId = useAppStore((s) => s.setActiveClassroomId);
  const postAnnouncement = useAppStore((s) => s.postAnnouncement);

  const [alertOpen, setAlertOpen] = useState(false);
  const [alertTitle, setAlertTitle] = useState('');
  const [alertBody, setAlertBody] = useState('');
  const [isEmergency, setIsEmergency] = useState(false);

  const presentTotal = attendance.filter((a) => a.status === 'checked_in').length;
  const roomRatios = useMemo(
    () =>
      classrooms.map((room) => ({
        room,
        ratio: computeClassroomRatio(room, attendance),
      })),
    [classrooms, attendance]
  );
  const overRatioRooms = useMemo(
    () => roomRatios.filter((r) => r.ratio.isOverRatio),
    [roomRatios]
  );

  const sections = useMemo<PulseSection[]>(() => {
    const bubbleRows: PulseSectionItem[] = [];
    for (let i = 0; i < roomRatios.length; i += 2) {
      const pair = roomRatios.slice(i, i + 2);
      bubbleRows.push({
        kind: 'bubble_row',
        id: pair.map((p) => p.room.id).join('-'),
        pair,
      });
    }

    const list: PulseSection[] = [];
    if (overRatioRooms.length > 0) {
      list.push({
        key: 'alerts',
        data: overRatioRooms.map((item) => ({
          kind: 'alert',
          id: `alert-${item.room.id}`,
          item,
        })),
      });
    }
    list.push({
      key: 'bubbles',
      data: bubbleRows,
    });
    return list;
  }, [overRatioRooms, roomRatios]);

  const sendBroadcast = () => {
    if (!alertTitle.trim()) return;
    haptics.success();
    postAnnouncement({
      title: alertTitle,
      body: alertBody || alertTitle,
      priority: isEmergency ? 'emergency' : 'normal',
    });
    setAlertTitle('');
    setAlertBody('');
    setAlertOpen(false);
  };

  return (
    <View style={styles.flex}>
      <SectionList<PulseSectionItem, PulseSection>
        {...VERTICAL_SCROLL_PROPS}
        {...getVerticalBounceProps(true)}
        sections={sections}
        keyExtractor={(item) => item.id}
        stickySectionHeadersEnabled={false}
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
          <View style={styles.headerGap}>
            <ScreenShellHeader title={t('director.centerPulse')} subtitle={organization.name} />
            <GlassCard elevated radius={Radii.cardLarge}>
              <View style={styles.heroRow}>
                <View style={styles.flex}>
                  <Text style={[styles.heroLabel, { color: tokens.textSecondary }]}>
                    {t('director.liveHeadcount')}
                  </Text>
                  <Text style={[styles.heroNum, { color: tokens.textPrimary }]}>
                    {presentTotal}
                    <Text style={[styles.heroMax, { color: tokens.textMuted }]}> / {children.length}</Text>
                  </Text>
                </View>
                <View style={styles.heroActions}>
                  <GlassButton
                    label={t('director.emergencyAlert')}
                    variant="danger"
                    icon={<BellRing size={15} color="#FFF" />}
                    onPress={() => {
                      setIsEmergency(true);
                      setAlertOpen(true);
                    }}
                  />
                </View>
              </View>
            </GlassCard>
          </View>
        }
        renderSectionHeader={({ section }) => {
          if (section.key === 'alerts') return null;
          return (
            <View style={styles.sectionHeader}>
              <Text style={[styles.sectionTitle, { color: tokens.textPrimary }]}>
                {t('director.roomBubbles')}
              </Text>
              <GlassButton
                label={t('director.broadcastTitle')}
                variant="glass"
                icon={<Plus size={14} color={tokens.textPrimary} />}
                onPress={() => {
                  setIsEmergency(false);
                  setAlertOpen(true);
                }}
              />
            </View>
          );
        }}
        renderItem={({ item }) => {
          if (item.kind === 'alert') {
            const { room, ratio } = item.item;
            return (
              <GlassCard tintColor="rgba(245, 158, 11, 0.22)" style={styles.alertCard}>
                <View style={styles.alertRow}>
                  <AlertTriangle size={20} color={Accents.amberAlert} />
                  <View style={styles.flex}>
                    <Text style={[styles.alertTitle, { color: tokens.textPrimary }]}>
                      {t('director.overRatioAlert', { room: room.name })}
                    </Text>
                    <Text style={[styles.alertSub, { color: tokens.textSecondary }]}>
                      {ratio.presentCount} children · {ratio.staffCount} staff (max {ratio.maxAllowed})
                    </Text>
                  </View>
                  <GlassButton
                    label="+1 Staff"
                    variant="aqua"
                    icon={<UserPlus size={14} color="#FFF" />}
                    onPress={() => {
                      haptics.success();
                      assignStaffToRoom(room.id, 1);
                    }}
                  />
                </View>
              </GlassCard>
            );
          }

          return (
            <View style={styles.bubbleCluster}>
              {item.pair.map(({ room, ratio }) => (
                <RoomBubble
                  key={room.id}
                  classroom={room}
                  ratio={ratio}
                  onPress={() => {
                    setActiveClassroomId(room.id);
                    router.push('/(director)/attendance');
                  }}
                />
              ))}
            </View>
          );
        }}
        ListEmptyComponent={
          <EmptyState title="No classrooms yet" subtitle="Add a classroom from the Center tab." />
        }
      />

      <Modal visible={alertOpen} transparent animationType="fade" onRequestClose={() => setAlertOpen(false)}>
        <ModalScrollContainer>
          <GlassCard elevated style={styles.modalCard}>
            <Text style={[styles.modalTitle, { color: tokens.textPrimary }]}>
              {isEmergency ? t('director.emergencyAlert') : t('director.broadcastTitle')}
            </Text>
            <GlassInput label="Title" value={alertTitle} onChangeText={setAlertTitle} placeholder="Early Dismissal / Weather Update" />
            <GlassInput label="Message" value={alertBody} onChangeText={setAlertBody} multiline placeholder="Details for families & staff…" />
            <View style={styles.alertRow}>
              <GlassButton label={t('common.cancel')} variant="glass" onPress={() => setAlertOpen(false)} style={styles.flex} />
              <GlassButton label={t('common.send')} variant={isEmergency ? 'danger' : 'primary'} onPress={sendBroadcast} style={styles.flex} />
            </View>
          </GlassCard>
        </ModalScrollContainer>
      </Modal>
    </View>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  scrollContent: { paddingHorizontal: 18, gap: 14 },
  headerGap: { gap: 14 },
  heroRow: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  heroLabel: { fontFamily: FontFamilies.semibold, fontSize: 13 },
  heroNum: { fontFamily: FontFamilies.extrabold, fontSize: 42, fontVariant: ['tabular-nums'], lineHeight: 48 },
  heroMax: { fontFamily: FontFamilies.semibold, fontSize: 22 },
  heroActions: { alignItems: 'flex-end' },
  alertCard: { marginTop: 2 },
  alertRow: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  alertTitle: { fontFamily: FontFamilies.bold, fontSize: 14 },
  alertSub: { fontFamily: FontFamilies.medium, fontSize: 12, marginTop: 2 },
  sectionHeader: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginTop: 4 },
  sectionTitle: { fontFamily: FontFamilies.bold, fontSize: 16 },
  bubbleCluster: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    justifyContent: 'space-around',
    alignItems: 'center',
    gap: 16,
    paddingVertical: 10,
  },
  modalCard: { width: '100%', maxWidth: 400, gap: 12 },
  modalTitle: { fontFamily: FontFamilies.bold, fontSize: 18 },
});
