import { router } from 'expo-router';
import { Plus, ShieldCheck, Sparkles, Users } from 'lucide-react-native';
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
  useTinyTheme,
} from '@/design-system';
import { useAppStore } from '@/stores/appStore';

export default function DirectorMoreScreen() {
  const { t } = useTranslation();
  const { tokens } = useTinyTheme();

  const sites = useAppStore((s) => s.sites);
  const classrooms = useAppStore((s) => s.classrooms);
  const staff = useAppStore((s) => s.staff);
  const auditLogs = useAppStore((s) => s.auditLogs);
  const addClassroom = useAppStore((s) => s.addClassroom);

  const [roomModalOpen, setRoomModalOpen] = useState(false);
  const [roomName, setRoomName] = useState('');
  const [ratio, setRatio] = useState('6');

  const handleAddRoom = () => {
    if (!roomName.trim()) return;
    addClassroom({
      name: roomName,
      ageGroup: 'toddler',
      targetRatioChildren: Math.max(1, Number(ratio || 6)),
      capacity: 14,
      colorToken: 'aqua',
    });
    setRoomName('');
    setRoomModalOpen(false);
  };

  const openInviteManager = () => {
    router.push('/invites');
  };

  return (
    <ScreenShell title={t('tabs.more')} subtitle={sites[0]?.name}>
      <GlassCard elevated>
        <Text style={[styles.title, { color: tokens.textPrimary }]}>{sites[0]?.name}</Text>
        <Text style={[styles.sub, { color: tokens.textSecondary }]}>
          {sites[0]?.address} · License {sites[0]?.licenseNumber}
        </Text>
      </GlassCard>

      <View style={styles.rowBetween}>
        <Text style={[styles.sectionTitle, { color: tokens.textPrimary }]}>Classrooms</Text>
        <GlassButton
          label="Add Room"
          variant="glass"
          icon={<Plus size={14} color={tokens.textPrimary} />}
          onPress={() => setRoomModalOpen(true)}
        />
      </View>

      {classrooms.map((c) => (
        <GlassCard key={c.id}>
          <Text style={[styles.title, { color: tokens.textPrimary }]}>{c.name}</Text>
          <Text style={[styles.sub, { color: tokens.textSecondary }]}>
            {c.ageGroup.toUpperCase()} · Ratio {c.targetRatioChildren}:1 · Capacity {c.capacity}
          </Text>
        </GlassCard>
      ))}

      <View style={styles.rowBetween}>
        <Text style={[styles.sectionTitle, { color: tokens.textPrimary }]}>Staff & Invites</Text>
        <GlassButton
          label={t('director.createInvite')}
          variant="aqua"
          icon={<Users size={14} color="#FFF" />}
          onPress={openInviteManager}
        />
      </View>

      {staff.map((s) => (
        <GlassCard key={s.id}>
          <Text style={[styles.title, { color: tokens.textPrimary }]}>{s.fullName}</Text>
          <Text style={[styles.sub, { color: tokens.textSecondary }]}>
            {s.title} · Kiosk PIN: {s.kioskPin}
          </Text>
        </GlassCard>
      ))}

      <GlassCard>
        <View style={styles.row}>
          <Sparkles size={18} color={Accents.violet} />
          <Text style={[styles.title, { color: tokens.textPrimary }]}>
            Coming in Phases 2 & 3
          </Text>
        </View>
        <Text style={[styles.sub, { color: tokens.textSecondary }]}>
          Admissions Waitlist, E-Sign Forms, Health Checks, Staff Time Clock, Menus, Milestones & Claude AI Drafts.
        </Text>
      </GlassCard>

      <View style={styles.row}>
        <ShieldCheck size={16} color={Accents.mint} />
        <Text style={[styles.sectionTitle, { color: tokens.textPrimary }]}>
          Security Audit Log
        </Text>
      </View>
      {auditLogs.slice(0, 5).map((aud) => (
        <GlassCard key={aud.id}>
          <Text style={[styles.title, { color: tokens.textPrimary }]}>{aud.action}</Text>
          <Text style={[styles.sub, { color: tokens.textMuted }]}>
            {aud.actorName} · {new Date(aud.createdAt).toLocaleString()}
          </Text>
        </GlassCard>
      ))}

      <Modal visible={roomModalOpen} transparent animationType="fade" onRequestClose={() => setRoomModalOpen(false)}>
        <View style={styles.modalBackdrop}>
          <GlassCard elevated style={styles.modalCard}>
            <Text style={[styles.title, { color: tokens.textPrimary }]}>Add Classroom</Text>
            <GlassInput label="Classroom Name" value={roomName} onChangeText={setRoomName} placeholder="Sunbeams" />
            <GlassInput label="Target Children per Staff" value={ratio} onChangeText={setRatio} keyboardType="number-pad" />
            <View style={styles.row}>
              <GlassButton label={t('common.cancel')} variant="glass" onPress={() => setRoomModalOpen(false)} style={styles.flex} />
              <GlassButton label={t('common.save')} onPress={handleAddRoom} style={styles.flex} />
            </View>
          </GlassCard>
        </View>
      </Modal>
    </ScreenShell>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  row: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  rowBetween: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginTop: 4 },
  sectionTitle: { fontFamily: FontFamilies.bold, fontSize: 16 },
  title: { fontFamily: FontFamilies.bold, fontSize: 15 },
  sub: { fontFamily: FontFamilies.regular, fontSize: 13, marginTop: 2 },
  modalBackdrop: {
    flex: 1,
    backgroundColor: 'rgba(15, 23, 42, 0.48)',
    alignItems: 'center',
    justifyContent: 'center',
    padding: 20,
  },
  modalCard: { width: '100%', maxWidth: 400, gap: 12 },
});

