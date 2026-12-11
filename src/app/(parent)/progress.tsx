import { router } from 'expo-router';
import { CreditCard, Download, Image as ImageIcon, Sparkles } from 'lucide-react-native';
import React, { useState } from 'react';
import { Alert, Share, StyleSheet, Text, View } from 'react-native';

import { ScreenShell } from '@/components/ScreenShell';
import {
  BarTrendChart,
  CloudBadge,
  CloudSegmentedTabs,
  FontFamilies,
  GlassButton,
  GlassCard,
  ProgressRing,
  SkillRadarChart,
  useTheme,
} from '@/design-system';
import { canAccessChild } from '@/lib/auth/rbac';
import { haptics } from '@/lib/haptics';
import { useAppStore } from '@/stores/appStore';
import { useToastStore } from '@/stores/toastStore';

export default function ParentProgressScreen() {
  const { colors } = useTheme();
  const currentUser = useAppStore((s) => s.currentUser);
  const children = useAppStore((s) => s.children);
  const activeChildId = useAppStore((s) => s.activeChildId);
  const skillProgress = useAppStore((s) => s.skillProgress);

  const [windowMode, setWindowMode] = useState<'weekly' | 'monthly'>('weekly');

  const myChildren = children.filter((c) => canAccessChild(currentUser, c));
  const child = myChildren.find((c) => c.id === activeChildId) ?? myChildren[0];
  const progress = (child ? skillProgress[child.id] : undefined) ?? {
    childId: child?.id ?? 'default',
    scores: { language: 88, math: 82, creativity: 94, motor: 79, social: 91 },
    weeklyMinutes: [22, 28, 18, 34, 30, 15, 25],
    monthlyAttendancePct: 96,
  };

  const chartData =
    windowMode === 'weekly'
      ? ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'].map((label, i) => ({
          label,
          value: progress.weeklyMinutes[i] ?? 20,
          highlight: i === 3,
        }))
      : [
          { label: 'Wk 1', value: 112 },
          { label: 'Wk 2', value: 134 },
          { label: 'Wk 3', value: 148, highlight: true },
          { label: 'Wk 4', value: 162 },
        ];

  const radarAxes = [
    { label: 'Language', value: progress.scores.language },
    { label: 'Math', value: progress.scores.math },
    { label: 'Creative', value: progress.scores.creativity },
    { label: 'Motor', value: progress.scores.motor },
    { label: 'Social', value: progress.scores.social },
  ];

  const handleDownloadReport = async (reportTitle: string) => {
    haptics.success();
    try {
      await Share.share({
        title: reportTitle,
        message: `${reportTitle} for ${child?.firstName ?? 'Child'} — Language ${progress.scores.language}%, Creativity ${progress.scores.creativity}%, Social ${progress.scores.social}%. Attendance ${progress.monthlyAttendancePct}%.`,
      });
    } catch {
      Alert.alert('Report Exported', `${reportTitle} saved to your device share sheet.`);
    }
    useToastStore.getState().show({ title: 'Teacher report ready', tone: 'violet' });
  };

  return (
    <ScreenShell
      title="Progress & Reports"
      subtitle={`${child?.firstName ?? 'Child'}'s developmental insights`}
    >
      <CloudSegmentedTabs
        items={[
          { key: 'weekly', label: 'Weekly View' },
          { key: 'monthly', label: 'Monthly View' },
        ]}
        value={windowMode}
        onChange={setWindowMode}
      />

      {/* Play & Attendance Summary */}
      <GlassCard elevated>
        <View style={styles.summaryRow}>
          <ProgressRing
            progress={progress.monthlyAttendancePct / 100}
            size={84}
            caption="Present"
            accentColor={colors.brandPrimary}
          />
          <View style={styles.flex}>
            <View style={styles.badgeLine}>
              <CloudBadge label="Thriving Growth" tone="blush" dot />
            </View>
            <Text style={[styles.cardTitle, { color: colors.textPrimary }]}>
              {windowMode === 'weekly' ? '172 playful learning mins' : '556 mins this month'}
            </Text>
            <Text style={[styles.meta, { color: colors.textSecondary }]}>
              Strongest domain: Creativity ({progress.scores.creativity}%)
            </Text>
          </View>
        </View>
      </GlassCard>

      {/* Bar Trend Chart */}
      <GlassCard>
        <Text style={[styles.cardTitle, { color: colors.textPrimary }]}>
          {windowMode === 'weekly' ? 'Daily Learning Minutes' : 'Monthly Studio Engagement'}
        </Text>
        <BarTrendChart data={chartData} unit="m" />
      </GlassCard>

      {/* Skill Radar Chart */}
      <GlassCard>
        <View style={styles.sectionHead}>
          <Sparkles size={16} color={colors.brandPrimaryText} />
          <Text style={[styles.cardTitle, { color: colors.textPrimary }]}>Skill Balance Radar</Text>
        </View>
        <SkillRadarChart axes={radarAxes} />
      </GlassCard>

      {/* Downloadable Teacher Reports */}
      <GlassCard style={styles.gapCard}>
        <Text style={[styles.cardTitle, { color: colors.textPrimary }]}>Teacher Reports</Text>
        {[
          {
            id: 'rep-1',
            title: 'Winter Development Reflection (Dec 2026)',
            meta: 'Prepared by Ms. Elena Morales · PDF / Summary',
          },
          {
            id: 'rep-2',
            title: 'Autumn Social & Language Snapshot',
            meta: 'Prepared by Saplings Teaching Team · Portfolio',
          },
        ].map((rep) => (
          <View key={rep.id} style={[styles.repRow, { borderColor: colors.divider }]}>
            <View style={styles.flex}>
              <Text style={[styles.repTitle, { color: colors.textPrimary }]}>{rep.title}</Text>
              <Text style={[styles.meta, { color: colors.textSecondary }]}>{rep.meta}</Text>
            </View>
            <GlassButton
              label="Download"
              variant="secondary"
              icon={<Download size={14} color={colors.textPrimary} />}
              onPress={() => void handleDownloadReport(rep.title)}
            />
          </View>
        ))}
      </GlassCard>

      {/* Quick Shortcuts */}
      <View style={styles.shortcutRow}>
        <GlassButton
          label="Artwork Gallery"
          variant="secondary"
          icon={<ImageIcon size={16} color={colors.textPrimary} />}
          onPress={() => router.push('/gallery')}
          style={styles.flexBtn}
        />
        <GlassButton
          label="Tuition & Receipts"
          variant="ghost"
          icon={<CreditCard size={16} color={colors.linkText} />}
          onPress={() => router.push('/billing')}
          style={styles.flexBtn}
        />
      </View>
    </ScreenShell>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  summaryRow: { flexDirection: 'row', alignItems: 'center', gap: 14 },
  badgeLine: { flexDirection: 'row', marginBottom: 4 },
  cardTitle: { fontFamily: FontFamilies.bold, fontSize: 16 },
  meta: { fontFamily: FontFamilies.regular, fontSize: 13, lineHeight: 19, marginTop: 2 },
  sectionHead: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  gapCard: { gap: 12 },
  repRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 10,
    paddingTop: 10,
    borderTopWidth: 1,
  },
  repTitle: { fontFamily: FontFamilies.semibold, fontSize: 14 },
  shortcutRow: { flexDirection: 'row', flexWrap: 'wrap', gap: 10 },
  flexBtn: { flexGrow: 1, minWidth: 145 },
});
