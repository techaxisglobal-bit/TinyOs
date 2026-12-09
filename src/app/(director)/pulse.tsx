import { router } from 'expo-router';
import { AlertTriangle, BellRing, Plus, UserPlus } from 'lucide-react-native';
import React, { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Modal, StyleSheet, Text, View } from 'react-native';

import { ScreenShell } from '@/components/ScreenShell';
import {
  Accents,
  FontFamilies,
  GlassButton,
  GlassCard,
  GlassInput,
  Radii,
  RoomBubble,
  useTinyTheme,
} from '@/design-system';
import { haptics } from '@/lib/haptics';
import { computeClassroomRatio, useAppStore } from '@/stores/appStore';

export default function DirectorPulseScreen() {
  const { t } = useTranslation();
  const { tokens } = useTinyTheme();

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
  const roomRatios = classrooms.map((room) => ({
    room,
    ratio: computeClassroomRatio(room, attendance),
  }));
  const overRatioRooms = roomRatios.filter((r) => r.ratio.isOverRatio);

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
    <ScreenShell title={t('director.centerPulse')} subtitle={organization.name}>
      {/* Live Headcount Hero */}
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

      {/* Real-time Over-Ratio Warnings */}
      {overRatioRooms.map(({ room, ratio }) => (
        <GlassCard
          key={room.id}
          tintColor="rgba(245, 158, 11, 0.22)"
          style={styles.alertCard}
        >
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
      ))}

      {/* Room Bubbles Cluster */}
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

      <View style={styles.bubbleCluster}>
        {roomRatios.map(({ room, ratio }) => (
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

      <Modal visible={alertOpen} transparent animationType="fade" onRequestClose={() => setAlertOpen(false)}>
        <View style={styles.modalBackdrop}>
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
        </View>
      </Modal>
    </ScreenShell>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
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
  modalBackdrop: {
    flex: 1,
    backgroundColor: 'rgba(15, 23, 42, 0.48)',
    alignItems: 'center',
    justifyContent: 'center',
    padding: 20,
  },
  modalCard: { width: '100%', maxWidth: 400, gap: 12 },
  modalTitle: { fontFamily: FontFamilies.bold, fontSize: 18 },
});

