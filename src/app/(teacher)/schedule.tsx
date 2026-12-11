import { Clock, Sparkles } from 'lucide-react-native';
import React from 'react';
import { useTranslation } from 'react-i18next';
import { FlatList, RefreshControl, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { ScreenShellHeader } from '@/components/ScreenShell';
import { Accents, FontFamilies, GlassCard, useTinyTheme } from '@/design-system';
import { usePullToRefresh } from '@/lib/hooks/usePullToRefresh';
import {
  getVerticalBounceProps,
  useTabBarClearance,
  VERTICAL_SCROLL_PROPS,
} from '@/lib/scrollDefaults';
import { useAppStore } from '@/stores/appStore';

interface ScheduleBlock {
  time: string;
  title: string;
  detail: string;
}

const DAILY_RHYTHM: ScheduleBlock[] = [
  { time: '8:30 AM', title: 'Warm Welcome & Sensory Table', detail: 'Liquid color discovery & check-ins' },
  { time: '9:30 AM', title: 'Morning Snack & Circle Song', detail: 'Allergy-verified organic fruit & oats' },
  { time: '10:15 AM', title: 'Outdoor Meadow Exploration', detail: 'Gross motor play & nature basket' },
  { time: '12:00 PM', title: 'Rest & Lullaby Nap Window', detail: 'Quiet crib & cot checks every 15 min' },
  { time: '3:00 PM', title: 'Watercolor & Music Studio', detail: 'Send End-of-Day reports by 4:45 PM' },
];

export default function TeacherScheduleScreen() {
  const { t } = useTranslation();
  const { tokens } = useTinyTheme();
  const insets = useSafeAreaInsets();
  const tabClearance = useTabBarClearance();
  const { refreshing, onRefresh } = usePullToRefresh();

  const currentUser = useAppStore((s) => s.currentUser);
  const classrooms = useAppStore((s) => s.classrooms);
  const activeClassroomId = useAppStore((s) => s.activeClassroomId);
  const room = classrooms.find((c) => c.id === activeClassroomId) ?? classrooms[0];

  return (
    <FlatList<ScheduleBlock>
      {...VERTICAL_SCROLL_PROPS}
      {...getVerticalBounceProps(true)}
      data={DAILY_RHYTHM}
      keyExtractor={(block) => block.time}
      style={styles.flex}
      refreshControl={
        <RefreshControl
          refreshing={refreshing}
          onRefresh={onRefresh}
          tintColor={Accents.aqua}
          colors={[Accents.aqua, Accents.coral]}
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
            title={t('tabs.schedule')}
            subtitle={`${room?.name} · ${currentUser?.fullName}`}
          />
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
        </View>
      }
      renderItem={({ item: block }) => (
        <GlassCard>
          <View style={styles.row}>
            <Clock size={18} color={Accents.aqua} />
            <View style={styles.flex}>
              <Text style={[styles.time, { color: Accents.aqua }]}>{block.time}</Text>
              <Text style={[styles.blockTitle, { color: tokens.textPrimary }]}>{block.title}</Text>
              <Text style={[styles.detail, { color: tokens.textSecondary }]}>{block.detail}</Text>
            </View>
          </View>
        </GlassCard>
      )}
    />
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  scrollContent: { paddingHorizontal: 18, gap: 14 },
  headerBlock: { gap: 14 },
  themeRow: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  themeLabel: { fontFamily: FontFamilies.medium, fontSize: 12 },
  themeTitle: { fontFamily: FontFamilies.bold, fontSize: 18, marginTop: 2 },
  row: { flexDirection: 'row', alignItems: 'flex-start', gap: 12 },
  time: { fontFamily: FontFamilies.bold, fontSize: 12, fontVariant: ['tabular-nums'] },
  blockTitle: { fontFamily: FontFamilies.bold, fontSize: 15, marginTop: 2 },
  detail: { fontFamily: FontFamilies.regular, fontSize: 13, marginTop: 2 },
});
