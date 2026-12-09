import { router } from 'expo-router';
import { QrCode, Upload } from 'lucide-react-native';
import React, { useMemo, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Alert, Modal, Pressable, StyleSheet, Text, View } from 'react-native';

import { ScreenShell } from '@/components/ScreenShell';
import {
  Accents,
  FontFamilies,
  GlassButton,
  GlassCard,
  GlassInput,
  Radii,
  useTinyTheme,
} from '@/design-system';
import { haptics } from '@/lib/haptics';
import { useAppStore } from '@/stores/appStore';

const SAMPLE_CSV = `first_name,last_name,dob,allergies\nLina,Torres,2024-04-12,Dairy\nEzra,Park,2023-11-05,`;

export default function DirectorAttendanceScreen() {
  const { t } = useTranslation();
  const { tokens } = useTinyTheme();

  const classrooms = useAppStore((s) => s.classrooms);
  const children = useAppStore((s) => s.children);
  const attendance = useAppStore((s) => s.attendance);
  const activeClassroomId = useAppStore((s) => s.activeClassroomId);
  const setActiveClassroomId = useAppStore((s) => s.setActiveClassroomId);
  const checkInChild = useAppStore((s) => s.checkInChild);
  const checkOutChild = useAppStore((s) => s.checkOutChild);
  const importChildrenCsv = useAppStore((s) => s.importChildrenCsv);

  const [filterAll, setFilterAll] = useState(true);
  const [csvOpen, setCsvOpen] = useState(false);
  const [csvText, setCsvText] = useState(SAMPLE_CSV);

  const filteredChildren = useMemo(() => {
    if (filterAll) return children;
    return children.filter((c) => c.classroomId === activeClassroomId);
  }, [children, filterAll, activeClassroomId]);

  const handleImport = () => {
    const targetRoom = activeClassroomId ?? classrooms[0]?.id;
    if (!targetRoom) return;
    const count = importChildrenCsv(csvText, targetRoom);
    setCsvOpen(false);
    Alert.alert('CSV Import Complete', `Added ${count} children to ${classrooms.find((r) => r.id === targetRoom)?.name}.`);
  };

  return (
    <ScreenShell title={t('tabs.attendance')} subtitle={`${children.length} enrolled children`}>
      <View style={styles.topActions}>
        <GlassButton
          label={t('teacher.kioskMode')}
          variant="aqua"
          icon={<QrCode size={15} color="#FFF" />}
          onPress={() => router.push('/kiosk')}
          style={styles.flex}
        />
        <GlassButton
          label={t('director.importCsv')}
          variant="glass"
          icon={<Upload size={15} color={tokens.textPrimary} />}
          onPress={() => setCsvOpen(true)}
          style={styles.flex}
        />
      </View>

      <View style={styles.filterRow}>
        <Pressable
          onPress={() => {
            haptics.selection();
            setFilterAll(true);
          }}
          style={[
            styles.pill,
            {
              backgroundColor: filterAll ? Accents.coral : tokens.glassFillElevated,
              borderColor: filterAll ? Accents.coral : tokens.specularStart,
            },
          ]}
        >
          <Text style={[styles.pillText, { color: filterAll ? '#FFF' : tokens.textPrimary }]}>
            {t('common.allRooms')}
          </Text>
        </Pressable>
        {classrooms.map((c) => {
          const active = !filterAll && activeClassroomId === c.id;
          return (
            <Pressable
              key={c.id}
              onPress={() => {
                haptics.selection();
                setFilterAll(false);
                setActiveClassroomId(c.id);
              }}
              style={[
                styles.pill,
                {
                  backgroundColor: active ? Accents.coral : tokens.glassFillElevated,
                  borderColor: active ? Accents.coral : tokens.specularStart,
                },
              ]}
            >
              <Text style={[styles.pillText, { color: active ? '#FFF' : tokens.textPrimary }]}>
                {c.name}
              </Text>
            </Pressable>
          );
        })}
      </View>

      {filteredChildren.map((child) => {
        const rec = attendance.find((a) => a.childId === child.id);
        const room = classrooms.find((r) => r.id === child.classroomId);
        const isIn = rec?.status === 'checked_in';
        return (
          <GlassCard key={child.id}>
            <View style={styles.row}>
              <View style={[styles.avatar, { backgroundColor: child.avatarColor }]}>
                <Text style={styles.avatarText}>
                  {child.firstName[0]}
                  {child.lastName[0]}
                </Text>
              </View>
              <View style={styles.flex}>
                <Text style={[styles.name, { color: tokens.textPrimary }]}>
                  {child.firstName} {child.lastName}
                </Text>
                <Text style={[styles.sub, { color: tokens.textSecondary }]}>
                  {room?.name} · {rec?.status ?? 'not_arrived'}
                </Text>
              </View>
              <GlassButton
                label={isIn ? 'Check Out' : 'Check In'}
                variant={isIn ? 'glass' : 'aqua'}
                onPress={() =>
                  isIn ? checkOutChild(child.id, 'tap') : checkInChild(child.id, 'tap')
                }
              />
            </View>
          </GlassCard>
        );
      })}

      <Modal visible={csvOpen} transparent animationType="fade" onRequestClose={() => setCsvOpen(false)}>
        <View style={styles.modalBackdrop}>
          <GlassCard elevated style={styles.modalCard}>
            <Text style={[styles.name, { color: tokens.textPrimary }]}>{t('director.importCsv')}</Text>
            <GlassInput label="CSV Rows (first,last,dob,allergies)" value={csvText} onChangeText={setCsvText} multiline />
            <View style={styles.row}>
              <GlassButton label={t('common.cancel')} variant="glass" onPress={() => setCsvOpen(false)} style={styles.flex} />
              <GlassButton label="Import" onPress={handleImport} style={styles.flex} />
            </View>
          </GlassCard>
        </View>
      </Modal>
    </ScreenShell>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  topActions: { flexDirection: 'row', gap: 10 },
  filterRow: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  pill: {
    minHeight: 44,
    paddingHorizontal: 14,
    borderRadius: Radii.pill,
    borderWidth: 1,
    justifyContent: 'center',
  },
  pillText: { fontFamily: FontFamilies.bold, fontSize: 12 },
  row: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  avatar: { width: 42, height: 42, borderRadius: 21, alignItems: 'center', justifyContent: 'center' },
  avatarText: { color: '#FFF', fontFamily: FontFamilies.bold, fontSize: 15 },
  name: { fontFamily: FontFamilies.bold, fontSize: 15 },
  sub: { fontFamily: FontFamilies.regular, fontSize: 12, marginTop: 2 },
  modalBackdrop: {
    flex: 1,
    backgroundColor: 'rgba(15, 23, 42, 0.48)',
    alignItems: 'center',
    justifyContent: 'center',
    padding: 20,
  },
  modalCard: { width: '100%', maxWidth: 420, gap: 12 },
});

