import { router } from 'expo-router';
import {
  AlertTriangle,
  BarChart3,
  BellRing,
  Building2,
  Megaphone,
  Plus,
  TrendingUp,
  UserCheck,
  UserPlus,
  Users,
} from 'lucide-react-native';
import React, { useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { StyleSheet, Text, View } from 'react-native';

import { KeyboardModal } from '@/components/KeyboardModal';
import { ScreenListShell } from '@/components/ScreenShell';
import {
  BarTrendChart,
  CloudBadge,
  EmptyState,
  FontFamilies,
  GlassButton,
  GlassCard,
  GlassInput,
  type GlassInputHandle,
  Radii,
  RoomBubble,
  useTheme,
} from '@/design-system';
import { haptics } from '@/lib/haptics';
import type { AuditLogEntry } from '@/lib/types/domain';
import { computeClassroomRatio, useAppStore } from '@/stores/appStore';
import { useToastStore } from '@/stores/toastStore';

const GROWTH_SERIES = [
  { label: 'Jul', value: 64 },
  { label: 'Aug', value: 72 },
  { label: 'Sep', value: 81 },
  { label: 'Oct', value: 86 },
  { label: 'Nov', value: 92 },
  { label: 'Dec', value: 96, highlight: true },
];

export default function OwnerOverviewScreen() {
  const { t } = useTranslation();
  const { colors } = useTheme();

  const organization = useAppStore((s) => s.organization);
  const centerTagline = useAppStore((s) => s.centerTagline);
  const classrooms = useAppStore((s) => s.classrooms);
  const children = useAppStore((s) => s.children);
  const attendance = useAppStore((s) => s.attendance);
  const managedUsers = useAppStore((s) => s.managedUsers);
  const auditLogs = useAppStore((s) => s.auditLogs);
  const learningActivities = useAppStore((s) => s.learningActivities);
  const assignStaffToRoom = useAppStore((s) => s.assignStaffToRoom);
  const setActiveClassroomId = useAppStore((s) => s.setActiveClassroomId);
  const postAnnouncement = useAppStore((s) => s.postAnnouncement);

  const [alertOpen, setAlertOpen] = useState(false);
  const [alertTitle, setAlertTitle] = useState('');
  const [alertBody, setAlertBody] = useState('');
  const [isEmergency, setIsEmergency] = useState(false);
  const [alertTitleError, setAlertTitleError] = useState<string | null>(null);
  const alertTitleRef = useRef<GlassInputHandle>(null);
  const bodyRef = useRef<GlassInputHandle>(null);

  const presentTotal = attendance.filter((a) => a.status === 'checked_in').length;
  const totalUsers = managedUsers.length + children.length;
  const completedActivities = learningActivities.reduce(
    (sum, a) => sum + a.completedByChildIds.length,
    0
  );
  const engagementRate = Math.min(99, 86 + completedActivities * 2);

  const roomRatios = classrooms.map((room) => ({
    room,
    ratio: computeClassroomRatio(room, attendance),
  }));
  const overRatioRooms = roomRatios.filter((r) => r.ratio.isOverRatio);

  const sendBroadcast = () => {
    if (!alertTitle.trim()) {
      haptics.error();
      setAlertTitleError('Enter a headline for this notice.');
      alertTitleRef.current?.focus();
      return;
    }
    haptics.success();
    postAnnouncement({
      title: alertTitle.trim(),
      body: alertBody.trim() || alertTitle.trim(),
      priority: isEmergency ? 'emergency' : 'normal',
    });
    setAlertTitle('');
    setAlertBody('');
    setAlertTitleError(null);
    setAlertOpen(false);
    useToastStore.getState().show({
      title: isEmergency ? 'Urgent Notice Broadcasted' : 'Announcement Published',
      tone: isEmergency ? 'blush' : 'violet',
    });
  };

  const statCards = [
    { label: 'Total Users', value: String(totalUsers), trend: '+12%', Icon: Users },
    { label: 'Active Classes', value: String(classrooms.length), trend: '+1 room', Icon: Building2 },
    { label: 'Engagement', value: `${engagementRate}%`, trend: '+6.4%', Icon: BarChart3 },
    { label: 'Live Present', value: `${presentTotal}/${children.length}`, trend: 'Today', Icon: UserCheck },
  ];

  const listHeader = (
    <View style={styles.headerBlock}>
      {/* Clean Stat Cards with Trend Arrows */}
      <View style={styles.kpiGrid}>
        {statCards.map((card) => {
          const Icon = card.Icon;
          return (
            <GlassCard key={card.label} elevated style={styles.kpiCard}>
              <View style={styles.kpiTop}>
                <View style={[styles.kpiIcon, { backgroundColor: colors.surfaceTintedLavender }]}>
                  <Icon size={16} color={colors.tintedLavenderText} />
                </View>
                <View style={[styles.trendPill, { backgroundColor: colors.surfaceTintedBlush }]}>
                  <TrendingUp size={12} color={colors.tintedBlushText} />
                  <Text style={[styles.trendText, { color: colors.tintedBlushText }]}>
                    {card.trend}
                  </Text>
                </View>
              </View>
              <Text style={[styles.kpiValue, { color: colors.textPrimary }]}>{card.value}</Text>
              <Text style={[styles.kpiLabel, { color: colors.textSecondary }]}>{card.label}</Text>
            </GlassCard>
          );
        })}
      </View>

      {/* Growth Chart */}
      <GlassCard elevated>
        <View style={styles.sectionHeader}>
          <Text style={[styles.sectionTitle, { color: colors.textPrimary }]}>
            Family & Learning Growth
          </Text>
          <CloudBadge label="6-Month Index" tone="lavender" />
        </View>
        <BarTrendChart data={GROWTH_SERIES} unit="%" />
      </GlassCard>

      {/* Real-time Over-Ratio Warnings */}
      {overRatioRooms.map(({ room, ratio }) => (
        <GlassCard key={room.id} tintColor={colors.surfaceTintedBlush} style={styles.alertCard}>
          <View style={styles.alertRow}>
            <AlertTriangle size={20} color={colors.brandPinkText} />
            <View style={styles.flex}>
              <Text style={[styles.alertTitle, { color: colors.tintedBlushText }]}>
                {t('director.overRatioAlert', { room: room.name })}
              </Text>
              <Text style={[styles.alertSub, { color: colors.tintedBlushMuted }]}>
                {ratio.presentCount} children · {ratio.staffCount} staff (max {ratio.maxAllowed})
              </Text>
            </View>
            <GlassButton
              label="+1 Staff"
              variant="primary"
              icon={<UserPlus size={14} color={colors.textOnViolet} />}
              onPress={() => {
                haptics.success();
                assignStaffToRoom(room.id, 1);
                useToastStore.getState().show({ title: `Added staff to ${room.name}`, tone: 'violet' });
              }}
            />
          </View>
        </GlassCard>
      ))}

      {/* Room Ratio Bubbles & Announcements Trigger */}
      <GlassCard>
        <View style={styles.sectionHeader}>
          <Text style={[styles.sectionTitle, { color: colors.textPrimary }]}>
            {t('director.roomBubbles')}
          </Text>
          <View style={styles.rowActions}>
            <GlassButton
              label="Urgent Alert"
              variant="danger"
              icon={<BellRing size={14} color={colors.textOnViolet} />}
              onPress={() => {
                setIsEmergency(true);
                setAlertOpen(true);
              }}
            />
            <GlassButton
              label="Billing"
              variant="secondary"
              onPress={() => router.push('/director-billing')}
            />
          </View>
        </View>
        <View style={styles.bubbleCluster}>
          {roomRatios.map(({ room, ratio }) => (
            <RoomBubble
              key={room.id}
              classroom={room}
              ratio={ratio}
              onPress={() => {
                setActiveClassroomId(room.id);
                router.push('/attendance');
              }}
            />
          ))}
        </View>
      </GlassCard>

      <View style={styles.sectionHeader}>
        <Text style={[styles.sectionTitle, { color: colors.textPrimary }]}>
          Recent Center Activity
        </Text>
        <GlassButton
          label={t('director.broadcastTitle')}
          variant="ghost"
          icon={<Plus size={14} color={colors.linkText} />}
          onPress={() => {
            setIsEmergency(false);
            setAlertOpen(true);
          }}
        />
      </View>
    </View>
  );

  return (
    <ScreenListShell<AuditLogEntry>
      title="Owner Overview"
      subtitle={`${organization.name} · ${centerTagline}`}
      rightSlot={
        <GlassButton
          label="Broadcast"
          variant="blush"
          icon={<Megaphone size={15} color={colors.textOnBrightBlush} />}
          onPress={() => {
            setIsEmergency(false);
            setAlertOpen(true);
          }}
        />
      }
      data={auditLogs.slice(0, 8)}
      keyExtractor={(aud) => aud.id}
      itemGap={10}
      listHeader={listHeader}
      ListEmptyComponent={
        <EmptyState
          variant="empty"
          title="No center activity yet"
          subtitle="Room transitions, broadcasts, and security audit entries appear here."
        />
      }
      renderItem={({ item: aud }) => (
        <GlassCard>
          <View style={styles.feedRowFlat}>
            <View style={[styles.feedDot, { backgroundColor: colors.brandPrimary }]} />
            <View style={styles.flex}>
              <Text style={[styles.alertTitle, { color: colors.textPrimary }]}>{aud.action}</Text>
              <Text style={[styles.alertSub, { color: colors.textSecondary }]}>
                By {aud.actorName} · {new Date(aud.createdAt).toLocaleString()}
              </Text>
            </View>
          </View>
        </GlassCard>
      )}
      overlayChildren={
        <KeyboardModal
          visible={alertOpen}
          onClose={() => {
            setAlertTitleError(null);
            setAlertOpen(false);
          }}
        >
          <Text style={[styles.modalTitle, { color: colors.textPrimary }]}>
            {isEmergency ? t('director.emergencyAlert') : t('director.broadcastTitle')}
          </Text>
          <GlassInput
            ref={alertTitleRef}
            name="pulse-alert-title"
            label="Title"
            value={alertTitle}
            onChangeText={(next) => {
              setAlertTitle(next);
              setAlertTitleError(null);
            }}
            autoCapitalize="sentences"
            returnKeyType="next"
            blurOnSubmit={false}
            onSubmitEditing={() => bodyRef.current?.focus()}
            placeholder="Winter Gallery Schedule / Weather Notice"
            error={alertTitleError ?? undefined}
          />
          <GlassInput
            ref={bodyRef}
            name="pulse-alert-body"
            label="Message"
            value={alertBody}
            onChangeText={setAlertBody}
            multiline
            autoCapitalize="sentences"
            placeholder="Clear details for families & educators…"
          />
          <View style={styles.modalActions}>
            <GlassButton label={t('common.cancel')} variant="ghost" onPress={() => setAlertOpen(false)} style={styles.modalBtn} />
            <GlassButton label={t('common.send')} variant={isEmergency ? 'danger' : 'primary'} onPress={sendBroadcast} style={styles.modalBtn} />
          </View>
        </KeyboardModal>
      }
    />
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  headerBlock: { gap: 14 },
  kpiGrid: { flexDirection: 'row', flexWrap: 'wrap', gap: 10 },
  kpiCard: { flexGrow: 1, flexBasis: 150, minWidth: 145 },
  kpiTop: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginBottom: 8 },
  kpiIcon: { width: 32, height: 32, borderRadius: 16, alignItems: 'center', justifyContent: 'center' },
  trendPill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 3,
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: Radii.pill,
  },
  trendText: { fontFamily: FontFamilies.bold, fontSize: 11 },
  kpiValue: { fontFamily: FontFamilies.bold, fontSize: 26, fontVariant: ['tabular-nums'] },
  kpiLabel: { fontFamily: FontFamilies.medium, fontSize: 12, marginTop: 2 },
  alertCard: { marginTop: 2 },
  alertRow: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', gap: 10 },
  alertTitle: { fontFamily: FontFamilies.bold, fontSize: 14 },
  alertSub: { fontFamily: FontFamilies.medium, fontSize: 12, marginTop: 2 },
  sectionHeader: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 8,
    marginBottom: 8,
  },
  sectionTitle: { fontFamily: FontFamilies.bold, fontSize: 16 },
  rowActions: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  bubbleCluster: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    justifyContent: 'space-around',
    alignItems: 'center',
    gap: 16,
    paddingVertical: 10,
  },
  feedRowFlat: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
  },
  feedDot: { width: 8, height: 8, borderRadius: 4 },
  modalTitle: { fontFamily: FontFamilies.bold, fontSize: 18 },
  modalActions: { flexDirection: 'row', flexWrap: 'wrap', gap: 10 },
  modalBtn: { flexGrow: 1, minWidth: 110 },
});
