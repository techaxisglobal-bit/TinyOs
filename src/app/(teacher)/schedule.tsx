import { Calendar, Clock, Plus, Sparkles } from 'lucide-react-native';
import React, { useRef, useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';

import { KeyboardModal } from '@/components/KeyboardModal';
import { ScreenListShell } from '@/components/ScreenShell';
import {
  CloudBadge,
  CloudSegmentedTabs,
  EmptyState,
  FontFamilies,
  GlassButton,
  GlassCard,
  GlassInput,
  type GlassInputHandle,
  useTheme,
} from '@/design-system';
import { getAccessibleClassrooms } from '@/lib/auth/rbac';
import { haptics } from '@/lib/haptics';
import type { CalendarEvent } from '@/lib/types/domain';
import { useAppStore } from '@/stores/appStore';
import { useToastStore } from '@/stores/toastStore';

const DAILY_RHYTHM = [
  { time: '8:30 AM', title: 'Warm Welcome & Sensory Table', detail: 'Lavender & light discovery with check-ins' },
  { time: '9:30 AM', title: 'Morning Snack & Circle Song', detail: 'Allergy-verified organic fruit & warm oats' },
  { time: '10:15 AM', title: 'Outdoor Meadow Exploration', detail: 'Gross motor play & nature treasure basket' },
  { time: '12:00 PM', title: 'Rest & Lullaby Nap Window', detail: 'Quiet crib & cot checks every 15 min' },
  { time: '3:00 PM', title: 'Watercolor & Music Studio', detail: 'Deliver End-of-Day reports by 4:45 PM' },
];

export default function TeacherScheduleScreen() {
  const { colors } = useTheme();
  const currentUser = useAppStore((s) => s.currentUser);
  const classrooms = useAppStore((s) => s.classrooms);
  const activeClassroomId = useAppStore((s) => s.activeClassroomId);
  const calendarEvents = useAppStore((s) => s.calendarEvents);
  const addCalendarEvent = useAppStore((s) => s.addCalendarEvent);

  const [tab, setTab] = useState<'rhythm' | 'calendar'>('rhythm');
  const [addOpen, setAddOpen] = useState(false);
  const [title, setTitle] = useState('');
  const [timeRange, setTimeRange] = useState('10:30 AM');
  const [detail, setDetail] = useState('');
  const [titleError, setTitleError] = useState<string | null>(null);
  const titleRef = useRef<GlassInputHandle>(null);
  const timeRef = useRef<GlassInputHandle>(null);
  const detailRef = useRef<GlassInputHandle>(null);

  const visibleRooms = getAccessibleClassrooms(currentUser, classrooms);
  const room = visibleRooms.find((c) => c.id === activeClassroomId) ?? visibleRooms[0];

  const handleAddLesson = () => {
    if (!title.trim()) {
      haptics.error();
      setTitleError('Enter a lesson title.');
      titleRef.current?.focus();
      return;
    }
    haptics.success();
    addCalendarEvent({
      title: title.trim(),
      dateLabel: 'This Week',
      timeRange: timeRange.trim(),
      location: room?.name ?? 'Studio',
      category: 'lesson',
      description: detail.trim() || title.trim(),
    });
    setTitle('');
    setDetail('');
    setTitleError(null);
    setAddOpen(false);
    useToastStore.getState().show({ title: 'Added to lesson planner', tone: 'violet' });
  };

  type ScheduleListItem =
    | { kind: 'rhythm'; id: string; time: string; title: string; detail: string }
    | { kind: 'calendar'; id: string; event: CalendarEvent };

  const listData: ScheduleListItem[] =
    tab === 'rhythm'
      ? DAILY_RHYTHM.map((b) => ({ kind: 'rhythm', id: b.time, ...b }))
      : calendarEvents.map((ev) => ({ kind: 'calendar', id: ev.id, event: ev }));

  const listHeader = (
    <View style={styles.headerBlock}>
      <GlassCard elevated>
        <View style={styles.themeRow}>
          <Sparkles size={20} color={colors.brandPrimaryText} />
          <View style={styles.flex}>
            <Text style={[styles.themeLabel, { color: colors.textSecondary }]}>
              This Week’s Curriculum Theme
            </Text>
            <Text style={[styles.themeTitle, { color: colors.textPrimary }]}>
              Calm Clouds, Colors & Rhythms
            </Text>
          </View>
          <CloudBadge label="Active" tone="blush" />
        </View>
      </GlassCard>

      <CloudSegmentedTabs
        items={[
          { key: 'rhythm', label: 'Daily Rhythm' },
          { key: 'calendar', label: `Lesson Calendar (${calendarEvents.length})` },
        ]}
        value={tab}
        onChange={setTab}
      />
    </View>
  );

  return (
    <ScreenListShell<ScheduleListItem>
      title="Planner & Calendar"
      subtitle={`${room?.name} · ${currentUser?.fullName}`}
      rightSlot={
        <GlassButton
          label="Add Lesson"
          variant="secondary"
          icon={<Plus size={15} color={colors.textPrimary} />}
          onPress={() => setAddOpen(true)}
        />
      }
      data={listData}
      keyExtractor={(item) => item.id}
      listHeader={listHeader}
      ListEmptyComponent={
        <EmptyState
          variant="empty"
          title="No scheduled items yet"
          subtitle="Tap Add Lesson to add a lesson plan or classroom event."
        />
      }
      renderItem={({ item }) =>
        item.kind === 'rhythm' ? (
          <GlassCard>
            <View style={styles.row}>
              <Clock size={18} color={colors.brandPrimaryText} />
              <View style={styles.flex}>
                <Text style={[styles.time, { color: colors.linkText }]}>{item.time}</Text>
                <Text style={[styles.blockTitle, { color: colors.textPrimary }]}>{item.title}</Text>
                <Text style={[styles.detail, { color: colors.textSecondary }]}>{item.detail}</Text>
              </View>
            </View>
          </GlassCard>
        ) : (
          <GlassCard>
            <View style={styles.rowBetween}>
              <CloudBadge
                label={item.event.category.toUpperCase()}
                tone={item.event.category === 'lesson' ? 'violet' : 'lavender'}
              />
              <Text style={[styles.time, { color: colors.linkText }]}>{item.event.dateLabel}</Text>
            </View>
            <View style={styles.row}>
              <Calendar size={17} color={colors.brandPrimaryText} />
              <View style={styles.flex}>
                <Text style={[styles.blockTitle, { color: colors.textPrimary }]}>
                  {item.event.title}
                </Text>
                <Text style={[styles.detail, { color: colors.textSecondary }]}>
                  {item.event.timeRange} · {item.event.location}
                </Text>
                <Text style={[styles.detail, { color: colors.textMuted }]}>
                  {item.event.description}
                </Text>
              </View>
            </View>
          </GlassCard>
        )
      }
      overlayChildren={
        <KeyboardModal
          visible={addOpen}
          onClose={() => {
            setTitleError(null);
            setAddOpen(false);
          }}
        >
          <Text style={[styles.modalTitle, { color: colors.textPrimary }]}>
            New Lesson Plan / Event
          </Text>
          <GlassInput
            ref={titleRef}
            name="lesson-title"
            label="Lesson Title"
            value={title}
            onChangeText={(next) => {
              setTitle(next);
              setTitleError(null);
            }}
            autoCapitalize="sentences"
            placeholder="Paper Cloud Mobiles"
            returnKeyType="next"
            blurOnSubmit={false}
            onSubmitEditing={() => timeRef.current?.focus()}
            error={titleError ?? undefined}
          />
          <GlassInput
            ref={timeRef}
            name="lesson-time-window"
            label="Time Window"
            value={timeRange}
            onChangeText={setTimeRange}
            autoCapitalize="none"
            returnKeyType="next"
            blurOnSubmit={false}
            onSubmitEditing={() => detailRef.current?.focus()}
          />
          <GlassInput
            ref={detailRef}
            name="lesson-notes"
            label="Materials & Notes"
            value={detail}
            onChangeText={setDetail}
            multiline
            autoCapitalize="sentences"
            placeholder="Cotton wool, lavender construction cards…"
          />
          <View style={styles.modalActions}>
            <GlassButton label="Cancel" variant="ghost" style={styles.modalBtn} onPress={() => setAddOpen(false)} />
            <GlassButton label="Save Lesson" variant="primary" style={styles.modalBtn} onPress={handleAddLesson} />
          </View>
        </KeyboardModal>
      }
    />
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  headerBlock: { gap: 14 },
  themeRow: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  themeLabel: { fontFamily: FontFamilies.medium, fontSize: 12 },
  themeTitle: { fontFamily: FontFamilies.bold, fontSize: 18, marginTop: 2 },
  row: { flexDirection: 'row', alignItems: 'flex-start', gap: 12 },
  rowBetween: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginBottom: 4 },
  time: { fontFamily: FontFamilies.bold, fontSize: 12, fontVariant: ['tabular-nums'] },
  blockTitle: { fontFamily: FontFamilies.bold, fontSize: 15, marginTop: 2 },
  detail: { fontFamily: FontFamilies.regular, fontSize: 13, marginTop: 2 },
  modalTitle: { fontFamily: FontFamilies.bold, fontSize: 18 },
  modalActions: { flexDirection: 'row', flexWrap: 'wrap', gap: 10 },
  modalBtn: { flexGrow: 1, minWidth: 110 },
});
