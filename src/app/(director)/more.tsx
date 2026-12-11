import { router } from 'expo-router';
import { Plus, ShieldCheck, Sparkles, Users } from 'lucide-react-native';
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
  useTinyTheme,
} from '@/design-system';
import { usePullToRefresh } from '@/lib/hooks/usePullToRefresh';
import {
  getVerticalBounceProps,
  useTabBarClearance,
  VERTICAL_SCROLL_PROPS,
} from '@/lib/scrollDefaults';
import type { AuditLogEntry, Classroom, StaffMember } from '@/lib/types/domain';
import { useAppStore } from '@/stores/appStore';

type MoreRow =
  | { kind: 'classroom'; id: string; classroom: Classroom }
  | { kind: 'staff'; id: string; member: StaffMember }
  | { kind: 'audit'; id: string; audit: AuditLogEntry };

interface MoreSection {
  key: 'classrooms' | 'staff' | 'audit';
  data: MoreRow[];
}

export default function DirectorMoreScreen() {
  const { t } = useTranslation();
  const { tokens } = useTinyTheme();
  const insets = useSafeAreaInsets();
  const tabClearance = useTabBarClearance();
  const { refreshing, onRefresh } = usePullToRefresh();

  const sites = useAppStore((s) => s.sites);
  const classrooms = useAppStore((s) => s.classrooms);
  const staff = useAppStore((s) => s.staff);
  const auditLogs = useAppStore((s) => s.auditLogs);
  const addClassroom = useAppStore((s) => s.addClassroom);

  const [roomModalOpen, setRoomModalOpen] = useState(false);
  const [roomName, setRoomName] = useState('');
  const [ratio, setRatio] = useState('6');

  const sections = useMemo<MoreSection[]>(
    () => [
      {
        key: 'classrooms',
        data: classrooms.map((classroom) => ({ kind: 'classroom', id: classroom.id, classroom })),
      },
      {
        key: 'staff',
        data: staff.map((member) => ({ kind: 'staff', id: member.id, member })),
      },
      {
        key: 'audit',
        data: auditLogs.map((audit) => ({ kind: 'audit', id: audit.id, audit })),
      },
    ],
    [auditLogs, classrooms, staff]
  );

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
    <View style={styles.flex}>
      <SectionList<MoreRow, MoreSection>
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
          <View style={styles.headerBlock}>
            <ScreenShellHeader title={t('tabs.more')} subtitle={sites[0]?.name} />
            <GlassCard elevated>
              <Text style={[styles.title, { color: tokens.textPrimary }]}>{sites[0]?.name}</Text>
              <Text style={[styles.sub, { color: tokens.textSecondary }]}>
                {sites[0]?.address} · License {sites[0]?.licenseNumber}
              </Text>
            </GlassCard>
          </View>
        }
        renderSectionHeader={({ section }) => {
          if (section.key === 'classrooms') {
            return (
              <View style={styles.rowBetween}>
                <Text style={[styles.sectionTitle, { color: tokens.textPrimary }]}>Classrooms</Text>
                <GlassButton
                  label="Add Room"
                  variant="glass"
                  icon={<Plus size={14} color={tokens.textPrimary} />}
                  onPress={() => setRoomModalOpen(true)}
                />
              </View>
            );
          }

          if (section.key === 'staff') {
            return (
              <View style={styles.rowBetween}>
                <Text style={[styles.sectionTitle, { color: tokens.textPrimary }]}>Staff & Invites</Text>
                <GlassButton
                  label={t('director.createInvite')}
                  variant="aqua"
                  icon={<Users size={14} color="#FFF" />}
                  onPress={openInviteManager}
                />
              </View>
            );
          }

          return (
            <View style={styles.auditHeaderBlock}>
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
            </View>
          );
        }}
        renderItem={({ item }) => {
          if (item.kind === 'classroom') {
            const c = item.classroom;
            return (
              <GlassCard>
                <Text style={[styles.title, { color: tokens.textPrimary }]}>{c.name}</Text>
                <Text style={[styles.sub, { color: tokens.textSecondary }]}>
                  {c.ageGroup.toUpperCase()} · Ratio {c.targetRatioChildren}:1 · Capacity {c.capacity}
                </Text>
              </GlassCard>
            );
          }

          if (item.kind === 'staff') {
            const s = item.member;
            return (
              <GlassCard>
                <Text style={[styles.title, { color: tokens.textPrimary }]}>{s.fullName}</Text>
                <Text style={[styles.sub, { color: tokens.textSecondary }]}>
                  {s.title} · Kiosk PIN: {s.kioskPin}
                </Text>
              </GlassCard>
            );
          }

          const aud = item.audit;
          return (
            <GlassCard>
              <Text style={[styles.title, { color: tokens.textPrimary }]}>{aud.action}</Text>
              <Text style={[styles.sub, { color: tokens.textMuted }]}>
                {aud.actorName} · {new Date(aud.createdAt).toLocaleString()}
              </Text>
            </GlassCard>
          );
        }}
        ListEmptyComponent={
          <EmptyState title="Center setup empty" subtitle="Add rooms and invite staff above." />
        }
      />

      <Modal visible={roomModalOpen} transparent animationType="fade" onRequestClose={() => setRoomModalOpen(false)}>
        <ModalScrollContainer>
          <GlassCard elevated style={styles.modalCard}>
            <Text style={[styles.title, { color: tokens.textPrimary }]}>Add Classroom</Text>
            <GlassInput label="Classroom Name" value={roomName} onChangeText={setRoomName} placeholder="Sunbeams" />
            <GlassInput label="Target Children per Staff" value={ratio} onChangeText={setRatio} keyboardType="number-pad" />
            <View style={styles.row}>
              <GlassButton label={t('common.cancel')} variant="glass" onPress={() => setRoomModalOpen(false)} style={styles.flex} />
              <GlassButton label={t('common.save')} onPress={handleAddRoom} style={styles.flex} />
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
  headerBlock: { gap: 14 },
  auditHeaderBlock: { gap: 14, marginTop: 4 },
  row: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  rowBetween: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginTop: 4 },
  sectionTitle: { fontFamily: FontFamilies.bold, fontSize: 16 },
  title: { fontFamily: FontFamilies.bold, fontSize: 15 },
  sub: { fontFamily: FontFamilies.regular, fontSize: 13, marginTop: 2 },
  modalCard: { width: '100%', maxWidth: 400, gap: 12 },
});
