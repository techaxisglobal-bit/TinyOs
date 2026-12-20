import { router } from 'expo-router';
import { CreditCard, Download, FileSpreadsheet, FileText } from 'lucide-react-native';
import React, { useMemo, useState } from 'react';
import { Alert, Share, StyleSheet, Text, View } from 'react-native';

import { ScreenShell } from '@/components/ScreenShell';
import {
  BarTrendChart,
  CloudBadge,
  CloudChip,
  CloudSegmentedTabs,
  FontFamilies,
  GlassButton,
  GlassCard,
  LedgerAmount,
  SkillRadarChart,
  useTheme,
} from '@/design-system';
import { canAccessChild } from '@/lib/auth/rbac';
import { haptics } from '@/lib/haptics';
import { useAppStore } from '@/stores/appStore';
import { useToastStore } from '@/stores/toastStore';

export default function OwnerAnalyticsScreen() {
  const { colors } = useTheme();

  const currentUser = useAppStore((s) => s.currentUser);
  const organization = useAppStore((s) => s.organization);
  const children = useAppStore((s) => s.children);
  const invoices = useAppStore((s) => s.invoices);
  const attendance = useAppStore((s) => s.attendance);
  const classrooms = useAppStore((s) => s.classrooms);

  const [period, setPeriod] = useState<'monthly' | 'quarterly'>('monthly');

  const centerChildren = useMemo(
    () => children.filter((c) => (currentUser ? canAccessChild(currentUser, c) : true)),
    [children, currentUser]
  );

  const paidCents = invoices.filter((i) => i.status === 'paid').reduce((s, i) => s + i.totalCents, 0);
  const presentCount = attendance.filter((a) => a.status === 'checked_in').length;

  const attendanceSeries =
    period === 'monthly'
      ? [
          { label: 'Wk 1', value: 89 },
          { label: 'Wk 2', value: 92 },
          { label: 'Wk 3', value: 95, highlight: true },
          { label: 'Wk 4', value: 94 },
        ]
      : [
          { label: 'Oct', value: 88 },
          { label: 'Nov', value: 91 },
          { label: 'Dec', value: 95, highlight: true },
        ];

  const exportReport = async (format: 'PDF' | 'CSV') => {
    haptics.success();
    const csvRows = [
      'Organization,Enrolled,PresentToday,Classrooms,TuitionCollectedUSD',
      `${organization.name},${centerChildren.length},${presentCount},${classrooms.length},${(paidCents / 100).toFixed(2)}`,
    ].join('\n');

    try {
      await Share.share({
        title: `${organization.name} ${format} Analytics Report`,
        message:
          format === 'CSV'
            ? csvRows
            : `${organization.name} Center Analytics Summary (${period}): ${centerChildren.length} learners, ${presentCount} active today, $${(paidCents / 100).toFixed(2)} MTD collected.`,
      });
    } catch {
      Alert.alert(`${format} Export Ready`, csvRows);
    }
    useToastStore.getState().show({ title: `${format} export generated`, tone: 'violet' });
  };

  return (
    <ScreenShell
      title="Reports & Analytics"
      subtitle={`${organization.name} · Center insights & exports`}
    >
      <CloudSegmentedTabs
        items={[
          { key: 'monthly', label: 'Monthly' },
          { key: 'quarterly', label: 'Quarterly' },
        ]}
        value={period}
        onChange={setPeriod}
      />

      {/* Export Controls */}
      <GlassCard elevated style={styles.cardGap}>
        <View style={styles.rowBetween}>
          <Text style={[styles.cardTitle, { color: colors.textPrimary }]}>
            Export Center Reports
          </Text>
          <CloudBadge label="COPPA Safe" tone="blush" />
        </View>
        <Text style={[styles.meta, { color: colors.textSecondary }]}>
          Generate board-ready center summaries or raw attendance & tuition spreadsheets.
        </Text>
        <View style={styles.btnRow}>
          <GlassButton
            label="Export PDF Summary"
            variant="primary"
            icon={<FileText size={15} color={colors.textOnViolet} />}
            onPress={() => void exportReport('PDF')}
            style={styles.flexBtn}
          />
          <GlassButton
            label="Export CSV"
            variant="secondary"
            icon={<FileSpreadsheet size={15} color={colors.textPrimary} />}
            onPress={() => void exportReport('CSV')}
            style={styles.flexBtn}
          />
        </View>
      </GlassCard>

      {/* Attendance & Engagement Bar Chart */}
      <GlassCard>
        <View style={styles.rowBetween}>
          <Text style={[styles.cardTitle, { color: colors.textPrimary }]}>
            Attendance Consistency
          </Text>
          <CloudBadge label="95% Avg" tone="lavender" />
        </View>
        <BarTrendChart data={attendanceSeries} unit="%" />
      </GlassCard>

      {/* Center Curriculum Domain Balance */}
      <GlassCard>
        <Text style={[styles.cardTitle, { color: colors.textPrimary }]}>
          Center Learning Domain Averages
        </Text>
        <SkillRadarChart
          axes={[
            { label: 'Language', value: 86 },
            { label: 'Math', value: 80 },
            { label: 'Creative', value: 92 },
            { label: 'Motor', value: 84 },
            { label: 'Social', value: 90 },
          ]}
        />
      </GlassCard>

      <GlassCard style={styles.cardGap}>
        <View style={styles.rowBetween}>
          <Text style={[styles.cardTitle, { color: colors.textPrimary }]}>
            Tuition Ledger & Stripe Connect
          </Text>
          <Download size={16} color={colors.brandPrimaryText} />
        </View>
        <View style={styles.collectedRow}>
          <Text style={[styles.meta, { color: colors.textSecondary }]}>Collected to date:</Text>
          <LedgerAmount
            testID="analytics-collected-amount"
            amountCents={paidCents}
            kind="collected"
            showSign={false}
            accessibilityPrefix="Collected to date"
            style={styles.collectedAmt}
          />
          <Text style={[styles.meta, { color: colors.textSecondary }]}>
            across {invoices.length} invoices.
          </Text>
        </View>
        <GlassButton
          label="Open Full Billing & Ledger"
          variant="secondary"
          icon={<CreditCard size={15} color={colors.textPrimary} />}
          onPress={() => router.push('/director-billing')}
        />
      </GlassCard>

      {centerChildren.length > 0 ? (
        <GlassCard style={styles.cardGap}>
          <View style={styles.rowBetween}>
            <Text style={[styles.cardTitle, { color: colors.textPrimary }]}>
              Enrolled Child Profiles
            </Text>
            <CloudBadge label={`${centerChildren.length} learners`} tone="lavender" />
          </View>
          <View style={styles.btnRow}>
            {centerChildren.map((ch) => (
              <CloudChip
                key={ch.id}
                label={`${ch.firstName} ${ch.lastName}`}
                tone="lavender"
                onPress={() =>
                  router.push({ pathname: '/child/[childId]', params: { childId: ch.id } })
                }
              />
            ))}
          </View>
        </GlassCard>
      ) : null}
    </ScreenShell>
  );
}

const styles = StyleSheet.create({
  cardGap: { gap: 10 },
  rowBetween: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', justifyContent: 'space-between', gap: 8 },
  cardTitle: { fontFamily: FontFamilies.bold, fontSize: 16 },
  meta: { fontFamily: FontFamilies.regular, fontSize: 13, lineHeight: 19 },
  collectedRow: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', gap: 5 },
  collectedAmt: { fontFamily: FontFamilies.bold, fontSize: 13, lineHeight: 19 },
  btnRow: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  flexBtn: { flexGrow: 1, minWidth: 140 },
});
