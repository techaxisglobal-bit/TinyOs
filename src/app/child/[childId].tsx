import { router, useLocalSearchParams } from 'expo-router';
import { AlertTriangle, Phone, ShieldCheck, X } from 'lucide-react-native';
import React from 'react';
import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { Accents, FontFamilies, GlassCard, useTinyTheme } from '@/design-system';
import { useAppStore } from '@/stores/appStore';

export default function ChildProfileModal() {
  const { childId } = useLocalSearchParams<{ childId: string }>();
  const insets = useSafeAreaInsets();
  const { tokens } = useTinyTheme();

  const children = useAppStore((s) => s.children);
  const classrooms = useAppStore((s) => s.classrooms);
  const pickups = useAppStore((s) => s.pickups);

  const child = children.find((c) => c.id === childId);
  const room = classrooms.find((r) => r.id === child?.classroomId);
  const childPickups = pickups.filter((p) => p.childId === childId);

  if (!child) return null;

  return (
    <ScrollView
      contentContainerStyle={[
        styles.container,
        { paddingTop: insets.top + 16, paddingBottom: insets.bottom + 32 },
      ]}
    >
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

      <Text style={[styles.section, { color: tokens.textPrimary }]}>Emergency Contacts</Text>
      {child.emergencyContacts.map((ec, idx) => (
        <GlassCard key={idx}>
          <View style={styles.row}>
            <Phone size={18} color={Accents.aqua} />
            <View>
              <Text style={[styles.name, { color: tokens.textPrimary }]}>
                {ec.name} ({ec.relation})
              </Text>
              <Text style={[styles.meta, { color: tokens.textSecondary }]}>{ec.phone}</Text>
            </View>
          </View>
        </GlassCard>
      ))}

      <Text style={[styles.section, { color: tokens.textPrimary }]}>Authorized Pickups</Text>
      {childPickups.map((pk) => (
        <GlassCard key={pk.id}>
          <View style={styles.row}>
            <ShieldCheck size={18} color={Accents.mint} />
            <View>
              <Text style={[styles.name, { color: tokens.textPrimary }]}>
                {pk.fullName} ({pk.relationship})
              </Text>
              <Text style={[styles.meta, { color: tokens.textSecondary }]}>
                PIN: {pk.pinCode} · QR: {pk.qrToken}
              </Text>
            </View>
          </View>
        </GlassCard>
      ))}
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  container: { paddingHorizontal: 20, gap: 12 },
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

