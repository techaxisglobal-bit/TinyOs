import { router } from 'expo-router';
import { QrCode, Upload } from 'lucide-react-native';
import React, { memo, useCallback, useMemo, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Alert, StyleSheet, Text, View, type ListRenderItem } from 'react-native';

import { FormInput, type FormInputHandle } from '@/components/FormInput';
import { KeyboardModal } from '@/components/KeyboardModal';
import { ScreenListShell } from '@/components/ScreenShell';
import {
  CloudAvatar,
  CloudChip,
  EmptyState,
  FontFamilies,
  GlassButton,
  GlassCard,
  HorizontalChipScroller,
  useTheme,
} from '@/design-system';
import type { AttendanceStatus, Child } from '@/lib/types/domain';
import { useAppStore } from '@/stores/appStore';

const SAMPLE_CSV = `first_name,last_name,dob,allergies\nLina,Torres,2024-04-12,Dairy\nEzra,Park,2023-11-05,`;
const childKeyExtractor = (child: Child) => child.id;
const filterKeyExtractor = (opt: { id: string; name: string }) => opt.id;

const DirectorAttendanceRow = memo(function DirectorAttendanceRow({
  child,
  roomName,
  status,
  onToggleAttendance,
}: {
  child: Child;
  roomName?: string;
  status: AttendanceStatus | 'not_arrived';
  onToggleAttendance: (childId: string, isCurrentlyIn: boolean) => void;
}) {
  const { colors } = useTheme();
  const isIn = status === 'checked_in';
  const handlePress = useCallback(() => {
    onToggleAttendance(child.id, isIn);
  }, [child.id, isIn, onToggleAttendance]);

  return (
    <GlassCard>
      <View style={styles.row}>
        <CloudAvatar
          name={`${child.firstName} ${child.lastName}`}
          size={42}
          backgroundColor={child.avatarColor}
        />
        <View style={styles.flex}>
          <Text style={[styles.name, { color: colors.textPrimary }]}>
            {child.firstName} {child.lastName}
          </Text>
          <Text style={[styles.sub, { color: colors.textSecondary }]}>
            {roomName} · {status}
          </Text>
        </View>
        <GlassButton
          label={isIn ? 'Check Out' : 'Check In'}
          variant={isIn ? 'glass' : 'aqua'}
          onPress={handlePress}
        />
      </View>
    </GlassCard>
  );
});

export default function DirectorAttendanceScreen() {
  const { t } = useTranslation();
  const { colors } = useTheme();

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
  const csvRef = useRef<FormInputHandle>(null);

  const attendanceByChildId = useMemo(
    () => new Map(attendance.map((a) => [a.childId, a.status])),
    [attendance]
  );

  const classroomNameById = useMemo(
    () => new Map(classrooms.map((r) => [r.id, r.name])),
    [classrooms]
  );

  const filteredChildren = useMemo(() => {
    if (filterAll) return children;
    return children.filter((c) => c.classroomId === activeClassroomId);
  }, [children, filterAll, activeClassroomId]);

  const filterOptions = useMemo(
    () => [
      { id: 'all', name: t('common.allRooms') },
      ...classrooms.map((c) => ({ id: c.id, name: c.name })),
    ],
    [classrooms, t]
  );

  const handleImport = useCallback(() => {
    const targetRoom = activeClassroomId ?? classrooms[0]?.id;
    if (!targetRoom) return;
    const count = importChildrenCsv(csvText, targetRoom);
    setCsvOpen(false);
    Alert.alert(
      'CSV Import Complete',
      `Added ${count} children to ${classroomNameById.get(targetRoom)}.`
    );
  }, [activeClassroomId, classroomNameById, classrooms, csvText, importChildrenCsv]);

  const handleToggleAttendance = useCallback(
    (childId: string, isCurrentlyIn: boolean) => {
      if (isCurrentlyIn) {
        checkOutChild(childId, 'tap');
      } else {
        checkInChild(childId, 'tap');
      }
    },
    [checkInChild, checkOutChild]
  );

  const renderFilterChip = useCallback(
    (opt: { id: string; name: string }) => (
      <CloudChip
        label={opt.name}
        selected={opt.id === 'all' ? filterAll : !filterAll && activeClassroomId === opt.id}
        onPress={() => {
          if (opt.id === 'all') {
            setFilterAll(true);
          } else {
            setFilterAll(false);
            setActiveClassroomId(opt.id);
          }
        }}
      />
    ),
    [activeClassroomId, filterAll, setActiveClassroomId]
  );

  const renderChildRow = useCallback<ListRenderItem<Child>>(
    ({ item: child }) => (
      <DirectorAttendanceRow
        child={child}
        roomName={classroomNameById.get(child.classroomId)}
        status={attendanceByChildId.get(child.id) ?? 'not_arrived'}
        onToggleAttendance={handleToggleAttendance}
      />
    ),
    [attendanceByChildId, classroomNameById, handleToggleAttendance]
  );

  const listHeader = useMemo(
    () => (
      <View style={styles.headerBlock}>
        <View style={styles.topActions}>
          <GlassButton
            label={t('teacher.kioskMode')}
            variant="aqua"
            icon={<QrCode size={15} color={colors.textOnViolet} />}
            onPress={() => router.push('/kiosk')}
            style={styles.flex}
          />
          <GlassButton
            label={t('director.importCsv')}
            variant="glass"
            icon={<Upload size={15} color={colors.textPrimary} />}
            onPress={() => setCsvOpen(true)}
            style={styles.flex}
          />
        </View>

        <HorizontalChipScroller
          data={filterOptions}
          keyExtractor={filterKeyExtractor}
          selectedKey={filterAll ? 'all' : activeClassroomId ?? 'all'}
          renderItem={renderFilterChip}
        />
      </View>
    ),
    [activeClassroomId, colors.textOnViolet, colors.textPrimary, filterAll, filterOptions, renderFilterChip, t]
  );

  return (
    <ScreenListShell<Child>
      title={t('tabs.attendance')}
      subtitle={`${children.length} enrolled children`}
      showBack
      backFallback="/(center)/pulse"
      data={filteredChildren}
      keyExtractor={childKeyExtractor}
      extraData={attendanceByChildId}
      listHeader={listHeader}
      ListEmptyComponent={
        <EmptyState
          variant="empty"
          title="No enrolled children match this room"
          subtitle="Switch classroom filter above or import enrollment via CSV."
        />
      }
      renderItem={renderChildRow}
      overlayChildren={
        <KeyboardModal visible={csvOpen} onClose={() => setCsvOpen(false)}>
          <Text style={[styles.name, { color: colors.textPrimary }]}>{t('director.importCsv')}</Text>
          <FormInput
            ref={csvRef}
            preset="multiline"
            name="attendance-csv"
            label="CSV Rows (first,last,dob,allergies)"
            value={csvText}
            onChangeText={setCsvText}
            autoCapitalize="none"
            autoCorrect={false}
          />
          <View style={styles.modalActions}>
            <GlassButton label={t('common.cancel')} variant="glass" onPress={() => setCsvOpen(false)} style={styles.modalBtn} />
            <GlassButton label="Import" onPress={handleImport} style={styles.modalBtn} />
          </View>
        </KeyboardModal>
      }
    />
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  headerBlock: { gap: 12 },
  topActions: { flexDirection: 'row', flexWrap: 'wrap', gap: 10 },
  row: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  name: { fontFamily: FontFamilies.bold, fontSize: 15 },
  sub: { fontFamily: FontFamilies.regular, fontSize: 12, marginTop: 2 },
  modalActions: { flexDirection: 'row', flexWrap: 'wrap', gap: 10 },
  modalBtn: { flexGrow: 1, minWidth: 110 },
});
