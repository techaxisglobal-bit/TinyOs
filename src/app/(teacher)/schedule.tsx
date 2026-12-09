import { Clock, Sparkles } from 'lucide-react-native';
import React from 'react';
import { useTranslation } from 'react-i18next';
import { StyleSheet, Text, View } from 'react-native';

import { ScreenShell } from '@/components/ScreenShell';
import { Accents, FontFamilies, GlassCard, useTinyTheme } from '@/design-system';
import { useAppStore } from '@/stores/appStore';

const DAILY_RHYTHM = [
  { time: '8:30 AM', title: 'Warm Welcome & Sensory Table', detail: 'Liquid color discovery & check-ins' },
  { time: '9:30 AM', title: 'Morning Snack & Circle Song', detail: 'Allergy-verified organic fruit & oats' },
  { time: '10:15 AM', title: 'Outdoor Meadow Exploration', detail: 'Gross motor play & nature basket' },
  { time: '12:00 PM', title: 'Rest & Lullaby Nap Window', detail: 'Quiet crib & cot checks every 15 min' },
  { time: '3:00 PM', title: 'Watercolor & Music Studio', detail: 'Send End-of-Day reports by 4:45 PM' },
];

export default function TeacherScheduleScreen() {
  const { t } = useTranslation();
  const { tokens } = useTinyTheme();
  const currentUser = useAppStore((s) => s.currentUser);
  const classrooms = useAppStore((s) => s.classrooms);
  const activeClassroomId = useAppStore((s) => s.activeClassroomId);
  const room = classrooms.find((c) => c.id === activeClassroomId) ?? classrooms[0];

  return (
    <ScreenShell title={t('tabs.schedule')} subtitle={`${room?.name} · ${currentUser?.fullName}`}>
      <GlassCard elevated>
        <View style={styles.themeRow}>
          <Sparkles size={20} color={Accents.violet} />
          <View style={styles.flex}>
            <Text style={[styles.themeLabel, { color: tokens.textSecondary }]}>
              This Week’s Lesson Theme
            </Text>
            <Text style={[styles.themeTitle, { color: tokens.textPrimary }]}>
              Water, Light & Rainbows
            </Text>
          </View>
        </View>
      </GlassCard>

      {DAILY_RHYTHM.map((block) => (
        <GlassCard key={block.time}>
          <View style={styles.row}>
            <Clock size={18} color={Accents.aqua} />
            <View style={styles.flex}>
              <Text style={[styles.time, { color: Accents.aqua }]}>{block.time}</Text>
              <Text style={[styles.blockTitle, { color: tokens.textPrimary }]}>{block.title}</Text>
              <Text style={[styles.detail, { color: tokens.textSecondary }]}>{block.detail}</Text>
            </View>
          </View>
        </GlassCard>
      ))}
    </ScreenShell>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  themeRow: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  themeLabel: { fontFamily: FontFamilies.medium, fontSize: 12 },
  themeTitle: { fontFamily: FontFamilies.bold, fontSize: 18, marginTop: 2 },
  row: { flexDirection: 'row', alignItems: 'flex-start', gap: 12 },
  time: { fontFamily: FontFamilies.bold, fontSize: 12, fontVariant: ['tabular-nums'] },
  blockTitle: { fontFamily: FontFamilies.bold, fontSize: 15, marginTop: 2 },
  detail: { fontFamily: FontFamilies.regular, fontSize: 13, marginTop: 2 },
});

