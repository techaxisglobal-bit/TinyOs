import { router, useLocalSearchParams } from 'expo-router';
import { AlertTriangle, Phone, ShieldCheck, X } from 'lucide-react-native';
import React, { useMemo } from 'react';
import { Pressable, RefreshControl, SectionList, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { Accents, EmptyState, FontFamilies, GlassCard, useTinyTheme } from '@/design-system';
import { usePullToRefresh } from '@/lib/hooks/usePullToRefresh';
import { getVerticalBounceProps, VERTICAL_SCROLL_PROPS } from '@/lib/scrollDefaults';
import type { AuthorizedPickup, EmergencyContact } from '@/lib/types/domain';
import { useAppStore } from '@/stores/appStore';

type ProfileRow =
  | { kind: 'contact'; id: string; contact: EmergencyContact }
  | { kind: 'pickup'; id: string; pickup: AuthorizedPickup };

interface ProfileSection {
  key: 'contacts' | 'pickups';
  title: string;
  data: ProfileRow[];
}

export default function ChildProfileModal() {
  const { childId } = useLocalSearchParams<{ childId: string }>();
  const insets = useSafeAreaInsets();
  const { tokens } = useTinyTheme();
  const { refreshing, onRefresh } = usePullToRefresh();

  const children = useAppStore((s) => s.children);
  const classrooms = useAppStore((s) => s.classrooms);
  const pickups = useAppStore((s) => s.pickups);

  const child = children.find((c) => c.id === childId);
  const room = classrooms.find((r) => r.id === child?.classroomId);
  const childPickups = useMemo(
    () => pickups.filter((p) => p.childId === childId),
    [pickups, childId]
  );

  const sections = useMemo<ProfileSection[]>(() => {
    if (!child) return [];
    return [
      {
        key: 'contacts',
        title: 'Emergency Contacts',
        data: child.emergencyContacts.map((contact, idx) => ({
          kind: 'contact',
          id: `ec-${idx}-${contact.phone}`,
          contact,
        })),
      },
      {
        key: 'pickups',
        title: 'Authorized Pickups',
        data: childPickups.map((pickup) => ({
          kind: 'pickup',
          id: pickup.id,
          pickup,
        })),
      },
    ];
  }, [child, childPickups]);

  if (!child) return null;

  return (
    <SectionList<ProfileRow, ProfileSection>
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
        styles.container,
        { paddingTop: insets.top + 16, paddingBottom: insets.bottom + 32 },
      ]}
      ListHeaderComponent={
        <View style={styles.headerBlock}>
          <View style={styles.topRow}>
            <Text style={[styles.title, { color: tokens.textPrimary }]}>
              {child.firstName} {child.lastName}
            </Text>
            <Pressable
              accessibilityRole="button"
              accessibilityLabel="Close"
              onPress={() => router.back()}
              style={styles.closeBtn}
            >
              <X size={22} color={tokens.textPrimary} />
            </Pressable>
          </View>

          <GlassCard elevated>
            <Text style={[styles.meta, { color: tokens.textSecondary }]}>
              Classroom: {room?.name} · DOB: {child.dob}
            </Text>
            {child.allergies.length > 0 ? (
              <View style={styles.allergyBox}>
                <AlertTriangle size={16} color={Accents.amberAlert} />
                <Text style={styles.allergyText}>Allergies: {child.allergies.join(', ')}</Text>
              </View>
            ) : null}
            {child.medicalNotes ? (
              <Text style={[styles.notes, { color: tokens.textPrimary }]}>
                Medical Notes: {child.medicalNotes}
              </Text>
            ) : null}
          </GlassCard>
        </View>
      }
      renderSectionHeader={({ section }) => (
        <Text style={[styles.section, { color: tokens.textPrimary }]}>{section.title}</Text>
      )}
      renderItem={({ item }) => {
        if (item.kind === 'contact') {
          const { contact: ec } = item;
          return (
            <GlassCard>
              <View style={styles.row}>
                <Phone size={18} color={Accents.aqua} />
                <View style={styles.flex}>
                  <Text style={[styles.name, { color: tokens.textPrimary }]}>
                    {ec.name} ({ec.relation})
                  </Text>
                  <Text style={[styles.meta, { color: tokens.textSecondary }]}>{ec.phone}</Text>
                </View>
              </View>
            </GlassCard>
          );
        }

        const { pickup: pk } = item;
        return (
          <GlassCard>
            <View style={styles.row}>
              <ShieldCheck size={18} color={Accents.mint} />
              <View style={styles.flex}>
                <Text style={[styles.name, { color: tokens.textPrimary }]}>
                  {pk.fullName} ({pk.relationship})
                </Text>
                <Text style={[styles.meta, { color: tokens.textSecondary }]}>
                  PIN: {pk.pinCode} · QR: {pk.qrToken}
                </Text>
              </View>
            </View>
          </GlassCard>
        );
      }}
      ListEmptyComponent={
        <EmptyState
          title="No contacts listed"
          subtitle="Emergency contacts and authorized pickups will show here."
        />
      }
    />
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  container: { paddingHorizontal: 20, gap: 12 },
  headerBlock: { gap: 12 },
  topRow: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  closeBtn: { width: 44, height: 44, alignItems: 'center', justifyContent: 'center' },
  title: { fontFamily: FontFamilies.extrabold, fontSize: 26 },
  section: { fontFamily: FontFamilies.bold, fontSize: 16, marginTop: 6 },
  name: { fontFamily: FontFamilies.bold, fontSize: 15 },
  meta: { fontFamily: FontFamilies.regular, fontSize: 13 },
  notes: { fontFamily: FontFamilies.medium, fontSize: 14, marginTop: 8 },
  allergyBox: { flexDirection: 'row', alignItems: 'center', gap: 6, marginTop: 8 },
  allergyText: { color: Accents.amberAlert, fontFamily: FontFamilies.bold, fontSize: 13 },
  row: { flexDirection: 'row', alignItems: 'center', gap: 12 },
});
