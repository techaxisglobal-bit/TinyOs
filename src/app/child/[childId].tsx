import { useLocalSearchParams } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import {
  AlertTriangle,
  Calendar,
  HeartPulse,
  Phone,
  ShieldCheck,
  Sparkles,
  X,
} from 'lucide-react-native';
import React, { useState } from 'react';
import { Platform, Pressable, RefreshControl, ScrollView, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import {
  CloudAvatar,
  CloudBadge,
  CloudChip,
  EmptyState,
  FontFamilies,
  GlassButton,
  GlassCard,
  Radii,
  useTheme,
} from '@/design-system';
import { safeBack } from '@/lib/auth/navigation';
import { canAccessChild } from '@/lib/auth/rbac';
import { useAppStore } from '@/stores/appStore';

const MONTH_DAYS = Array.from({ length: 18 }, (_, i) => ({
  day: i + 1,
  status:
    i === 5 || i === 12
      ? 'weekend'
      : i === 6 || i === 13
        ? 'weekend'
        : i === 9
          ? 'absent'
          : i <= 10
            ? 'present'
            : 'upcoming',
}));

export default function ChildProfileModal() {
  const { childId } = useLocalSearchParams<{ childId: string }>();
  const insets = useSafeAreaInsets();
  const { colors } = useTheme();

  const currentUser = useAppStore((s) => s.currentUser);
  const children = useAppStore((s) => s.children);
  const classrooms = useAppStore((s) => s.classrooms);
  const pickups = useAppStore((s) => s.pickups);
  const milestones = useAppStore((s) => s.milestones);
  const refreshWorkspaceData = useAppStore((s) => s.refreshWorkspaceData);
  const [refreshing, setRefreshing] = useState(false);

  const handleRefresh = async () => {
    setRefreshing(true);
    try {
      await refreshWorkspaceData();
    } finally {
      setRefreshing(false);
    }
  };

  const candidateChild = children.find((c) => c.id === childId);
  const child = canAccessChild(currentUser, candidateChild) ? candidateChild : undefined;
  const room = classrooms.find((r) => r.id === child?.classroomId);
  const childPickups = pickups.filter((p) => p.childId === child?.id);
  const childMilestones = milestones.filter((m) => m.childId === child?.id);

  if (!child) {
    return (
      <View style={[styles.flex, { backgroundColor: colors.background, paddingTop: Math.max(0, insets.top) }]}>
        <StatusBar style="auto" />
        <ScrollView
          style={[styles.flex, { backgroundColor: colors.background }]}
          keyboardShouldPersistTaps="handled"
          bounces={Platform.OS === 'ios'}
          overScrollMode="auto"
          contentContainerStyle={[
            styles.container,
            {
              backgroundColor: colors.background,
              paddingTop: 12,
              paddingBottom: Math.max(insets.bottom, 16) + 28,
              paddingLeft: Math.max(20, insets.left + 12),
              paddingRight: Math.max(20, insets.right + 12),
            },
          ]}
        >
          <View style={styles.innerColumn}>
            <View style={styles.topRow}>
              <Text style={[styles.title, { color: colors.textPrimary }]}>Child Profile</Text>
              <Pressable
                accessibilityRole="button"
                accessibilityLabel="Close profile"
                onPress={() => safeBack()}
                style={[styles.closeBtn, { backgroundColor: colors.chipBg }]}
              >
                <X size={20} color={colors.textPrimary} />
              </Pressable>
            </View>
            <EmptyState
              variant="error"
              title="Profile unavailable"
              subtitle="This child profile is outside your account permissions."
            />
            <GlassButton label="Return to Home" onPress={() => safeBack()} />
          </View>
        </ScrollView>
      </View>
    );
  }

  const birthYear = Number(child.dob.slice(0, 4)) || 2023;
  const approxAge = Math.max(1, 2026 - birthYear);

  return (
    <View style={[styles.flex, { backgroundColor: colors.background, paddingTop: Math.max(0, insets.top) }]}>
      <StatusBar style="auto" />
      <ScrollView
        style={[styles.flex, { backgroundColor: colors.background }]}
        keyboardShouldPersistTaps="handled"
        bounces={Platform.OS === 'ios'}
        alwaysBounceVertical={Platform.OS === 'ios'}
        overScrollMode="auto"
        refreshControl={
          <RefreshControl
            refreshing={refreshing}
            onRefresh={handleRefresh}
            tintColor={colors.brandPrimary}
            colors={[colors.brandPrimary]}
          />
        }
        contentContainerStyle={[
          styles.container,
          {
            backgroundColor: colors.background,
            paddingTop: 12,
            paddingBottom: Math.max(insets.bottom, 16) + 28,
            paddingLeft: Math.max(20, insets.left + 12),
            paddingRight: Math.max(20, insets.right + 12),
          },
        ]}
        showsVerticalScrollIndicator={false}
      >
      <View style={styles.innerColumn}>
        <View style={styles.topRow}>
          <Text style={[styles.title, { color: colors.textPrimary }]}>Child Profile</Text>
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="Close profile"
            onPress={() => safeBack()}
            style={[styles.closeBtn, { backgroundColor: colors.chipBg }]}
          >
            <X size={20} color={colors.textPrimary} />
          </Pressable>
        </View>

        {/* Hero Profile Card */}
        <GlassCard elevated style={styles.card}>
          <View style={styles.heroRow}>
            <CloudAvatar
              name={`${child.firstName} ${child.lastName}`}
              size={64}
              backgroundColor={colors.brandPrimary}
              ringColor={colors.brandLavender}
              showOnlineDot
            />
            <View style={styles.flex}>
              <Text style={[styles.childName, { color: colors.textPrimary }]}>
                {child.firstName} {child.lastName}
              </Text>
              <Text style={[styles.meta, { color: colors.textSecondary }]}>
                Age {approxAge} · {room?.name ?? 'Studio'} Class · DOB {child.dob}
              </Text>
              <View style={styles.badgeRow}>
                <CloudBadge label={room?.ageGroup ?? 'preschool'} tone="lavender" />
                <CloudBadge label={child.enrollmentStatus} tone="blush" />
              </View>
            </View>
          </View>

          {child.strengths && child.strengths.length > 0 ? (
            <View style={styles.strengthsWrap}>
              <Text style={[styles.subTitle, { color: colors.textSecondary }]}>
                Strengths & Interests
              </Text>
              <View style={styles.chipsRow}>
                {child.strengths.map((tag) => (
                  <CloudChip key={tag} label={tag} />
                ))}
              </View>
            </View>
          ) : null}
        </GlassCard>

        {/* Health Notes & Allergies */}
        <GlassCard style={styles.card}>
          <View style={styles.row}>
            <HeartPulse size={18} color={colors.brandPinkText} />
            <Text style={[styles.section, { color: colors.textPrimary }]}>Health & Safety Notes</Text>
          </View>
          {child.allergies.length > 0 ? (
            <View style={[styles.allergyBox, { backgroundColor: colors.surfaceTintedBlush }]}>
              <AlertTriangle size={15} color={colors.tintedBlushText} />
              <Text style={[styles.allergyText, { color: colors.tintedBlushText }]}>
                Allergies: {child.allergies.join(', ')}
              </Text>
            </View>
          ) : (
            <Text style={[styles.meta, { color: colors.textSecondary }]}>No listed allergies.</Text>
          )}
          <Text style={[styles.notes, { color: colors.textPrimary }]}>
            {child.medicalNotes || 'Carries a gentle rest routine; hydrated throughout outdoor studio.'}
          </Text>
        </GlassCard>

        {/* Development Milestones Timeline */}
        <GlassCard style={styles.card}>
          <View style={styles.row}>
            <Sparkles size={18} color={colors.brandPrimaryText} />
            <Text style={[styles.section, { color: colors.textPrimary }]}>
              Development Milestones
            </Text>
          </View>
          {childMilestones.length === 0 ? (
            <Text style={[styles.meta, { color: colors.textSecondary }]}>
              Milestones appear as teachers document growth moments.
            </Text>
          ) : (
            childMilestones.map((ms) => (
              <View key={ms.id} style={[styles.milestoneRow, { borderLeftColor: colors.brandPrimary }]}>
                <View style={styles.milestoneHeader}>
                  <CloudBadge label={ms.domain.toUpperCase()} tone="lavender" />
                  <Text style={[styles.meta, { color: colors.textMuted }]}>{ms.achievedAt}</Text>
                </View>
                <Text style={[styles.name, { color: colors.textPrimary }]}>{ms.title}</Text>
                <Text style={[styles.meta, { color: colors.textSecondary }]}>{ms.note}</Text>
              </View>
            ))
          )}
        </GlassCard>

        {/* Attendance Calendar Preview */}
        <GlassCard style={styles.card}>
          <View style={styles.row}>
            <Calendar size={18} color={colors.brandPrimaryText} />
            <Text style={[styles.section, { color: colors.textPrimary }]}>
              December Attendance Calendar
            </Text>
          </View>
          <View style={styles.calendarGrid}>
            {MONTH_DAYS.map((d) => {
              const bg =
                d.status === 'present'
                  ? colors.brandPrimary
                  : d.status === 'absent'
                    ? colors.brandPink
                    : d.status === 'upcoming'
                      ? colors.chipBg
                      : 'transparent';
              const textColor =
                d.status === 'present'
                  ? colors.textOnViolet
                  : d.status === 'absent'
                    ? colors.textOnBrightBlush
                    : colors.textSecondary;
              return (
                <View key={d.day} style={[styles.calCell, { backgroundColor: bg }]}>
                  <Text style={[styles.calDay, { color: textColor }]}>{d.day}</Text>
                </View>
              );
            })}
          </View>
          <View style={styles.legendRow}>
            <CloudBadge label="Present" tone="violet" />
            <CloudBadge label="Family Day" tone="blush" />
            <CloudBadge label="Upcoming" tone="lavender" />
          </View>
        </GlassCard>

        {/* Emergency Contacts */}
        <Text style={[styles.outerHeading, { color: colors.textPrimary }]}>Emergency Contacts</Text>
        {child.emergencyContacts.map((ec, idx) => (
          <GlassCard key={idx}>
            <View style={styles.row}>
              <Phone size={18} color={colors.brandPrimaryText} />
              <View>
                <Text style={[styles.name, { color: colors.textPrimary }]}>
                  {ec.name} ({ec.relation})
                </Text>
                <Text style={[styles.meta, { color: colors.textSecondary }]}>{ec.phone}</Text>
              </View>
            </View>
          </GlassCard>
        ))}

        {/* Authorized Pickups */}
        <Text style={[styles.outerHeading, { color: colors.textPrimary }]}>Authorized Pickups</Text>
        {childPickups.map((pk) => (
          <GlassCard key={pk.id}>
            <View style={styles.row}>
              <ShieldCheck size={18} color={colors.brandPrimaryText} />
              <View>
                <Text style={[styles.name, { color: colors.textPrimary }]}>
                  {pk.fullName} ({pk.relationship})
                </Text>
                <Text style={[styles.meta, { color: colors.textSecondary }]}>
                  PIN: {pk.pinCode} · QR: {pk.qrToken}
                </Text>
              </View>
            </View>
          </GlassCard>
        ))}
      </View>
      </ScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flexGrow: 1 },
  innerColumn: { width: '100%', maxWidth: 720, alignSelf: 'center', gap: 14 },
  topRow: { flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'space-between', alignItems: 'center', gap: 10 },
  closeBtn: {
    width: 44,
    height: 44,
    borderRadius: 22,
    alignItems: 'center',
    justifyContent: 'center',
  },
  title: { flex: 1, flexShrink: 1, fontFamily: FontFamilies.bold, fontSize: 26 },
  card: { gap: 12 },
  flex: { flex: 1 },
  heroRow: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', gap: 14 },
  childName: { fontFamily: FontFamilies.bold, fontSize: 21 },
  badgeRow: { flexDirection: 'row', flexWrap: 'wrap', gap: 6, marginTop: 6 },
  strengthsWrap: { gap: 8, marginTop: 4 },
  subTitle: { fontFamily: FontFamilies.semibold, fontSize: 13 },
  chipsRow: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  row: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', gap: 10 },
  section: { flex: 1, fontFamily: FontFamilies.bold, fontSize: 16 },
  outerHeading: { fontFamily: FontFamilies.bold, fontSize: 16, marginTop: 4 },
  name: { fontFamily: FontFamilies.bold, fontSize: 15 },
  meta: { fontFamily: FontFamilies.regular, fontSize: 13, lineHeight: 19 },
  notes: { fontFamily: FontFamilies.medium, fontSize: 14, lineHeight: 21 },
  allergyBox: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    alignItems: 'center',
    gap: 8,
    paddingHorizontal: 12,
    paddingVertical: 8,
    borderRadius: Radii.md,
  },
  allergyText: { flex: 1, fontFamily: FontFamilies.bold, fontSize: 13 },
  milestoneRow: {
    borderLeftWidth: 3,
    paddingLeft: 12,
    paddingVertical: 4,
    gap: 4,
  },
  milestoneHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 8,
  },
  calendarGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
  },
  calCell: {
    width: 38,
    height: 38,
    borderRadius: 12,
    alignItems: 'center',
    justifyContent: 'center',
  },
  calDay: {
    fontFamily: FontFamilies.bold,
    fontSize: 13,
  },
  legendRow: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
});
