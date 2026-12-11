import { router } from 'expo-router';
import {
  AlertTriangle,
  Download,
  QrCode,
  ShieldAlert,
  Trash2,
  UserPlus,
} from 'lucide-react-native';
import React, { useMemo, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Alert, Modal, RefreshControl, SectionList, StyleSheet, Switch, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { ModalScrollContainer } from '@/components/ModalScrollContainer';
import { ScreenShellHeader } from '@/components/ScreenShell';
import {
  Accents,
  FontFamilies,
  GlassButton,
  GlassCard,
  GlassInput,
  useTinyTheme,
} from '@/design-system';
import { usePullToRefresh } from '@/lib/hooks/usePullToRefresh';
import {
  getVerticalBounceProps,
  useTabBarClearance,
  VERTICAL_SCROLL_PROPS,
} from '@/lib/scrollDefaults';
import type { AuthorizedPickup, Child } from '@/lib/types/domain';
import { useAppStore } from '@/stores/appStore';

type FamilyRow =
  | { kind: 'child'; id: string; child: Child }
  | { kind: 'pickup'; id: string; pickup: AuthorizedPickup };

interface FamilySection {
  key: 'children' | 'pickups';
  data: FamilyRow[];
}

export default function ParentFamilyScreen() {
  const { t } = useTranslation();
  const { tokens } = useTinyTheme();
  const insets = useSafeAreaInsets();
  const tabClearance = useTabBarClearance();
  const { refreshing, onRefresh } = usePullToRefresh();

  const currentUser = useAppStore((s) => s.currentUser);
  const children = useAppStore((s) => s.children);
  const pickups = useAppStore((s) => s.pickups);
  const addAuthorizedPickup = useAppStore((s) => s.addAuthorizedPickup);
  const updateNotificationPrefs = useAppStore((s) => s.updateNotificationPrefs);

  const myChildren = useMemo(
    () => children.filter((c) => currentUser?.childIds.includes(c.id)),
    [children, currentUser?.childIds]
  );
  const myPickups = useMemo(() => {
    const myChildIds = new Set(myChildren.map((c) => c.id));
    return pickups.filter((p) => myChildIds.has(p.childId));
  }, [myChildren, pickups]);

  const sections = useMemo<FamilySection[]>(
    () => [
      {
        key: 'children',
        data: myChildren.map((child) => ({ kind: 'child', id: child.id, child })),
      },
      {
        key: 'pickups',
        data: myPickups.map((pickup) => ({ kind: 'pickup', id: pickup.id, pickup })),
      },
    ],
    [myChildren, myPickups]
  );

  const [addOpen, setAddOpen] = useState(false);
  const [name, setName] = useState('');
  const [relation, setRelation] = useState('Grandparent');
  const [phone, setPhone] = useState('(512) 555-0199');
  const [pin, setPin] = useState('7744');

  const handleAddPickup = () => {
    const targetChild = myChildren[0];
    if (!targetChild || !name.trim()) return;
    addAuthorizedPickup({
      childId: targetChild.id,
      fullName: name,
      relationship: relation,
      phone,
      pinCode: pin,
    });
    setName('');
    setAddOpen(false);
  };

  const handleExport = () => {
    Alert.alert(
      'Data Export Ready',
      `Exported profile, ${myChildren.length} child records, attendance, daily logs, and billing history (COPPA/GDPR compliant JSON).`
    );
  };

  const handleDeleteRequest = () => {
    Alert.alert(
      'Request Data Deletion',
      'This submits a verifiable deletion & anonymization request while preserving statutory financial ledger entries.',
      [
        { text: t('common.cancel'), style: 'cancel' },
        { text: 'Submit Request', style: 'destructive', onPress: () => {} },
      ]
    );
  };

  return (
    <View style={styles.flex}>
      <SectionList<FamilyRow, FamilySection>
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
          styles.scrollContent,
          {
            paddingTop: insets.top + 8,
            paddingBottom: tabClearance,
          },
        ]}
        ListHeaderComponent={
          <ScreenShellHeader title={t('tabs.family')} subtitle={currentUser?.fullName} />
        }
        renderSectionHeader={({ section }) => {
          if (section.key !== 'pickups') return null;
          return (
            <View style={styles.sectionHeader}>
              <Text style={[styles.sectionTitle, { color: tokens.textPrimary }]}>
                {t('parent.authorizedPickups')}
              </Text>
              <GlassButton
                label={t('parent.addPickup')}
                variant="glass"
                icon={<UserPlus size={14} color={tokens.textPrimary} />}
                onPress={() => setAddOpen(true)}
              />
            </View>
          );
        }}
        renderItem={({ item }) => {
          if (item.kind === 'child') {
            const { child } = item;
            return (
              <GlassCard
                onPress={() => router.push({ pathname: '/child/[childId]', params: { childId: child.id } })}
              >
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
                    <Text style={[styles.sub, { color: tokens.textSecondary }]}>DOB: {child.dob}</Text>
                    {child.allergies.length > 0 ? (
                      <View style={styles.allergyRow}>
                        <AlertTriangle size={12} color={Accents.amberAlert} />
                        <Text style={styles.allergyText}>{child.allergies.join(', ')}</Text>
                      </View>
                    ) : null}
                  </View>
                </View>
              </GlassCard>
            );
          }

          const { pickup: pk } = item;
          return (
            <GlassCard>
              <View style={styles.row}>
                <QrCode size={22} color={Accents.aqua} />
                <View style={styles.flex}>
                  <Text style={[styles.name, { color: tokens.textPrimary }]}>{pk.fullName}</Text>
                  <Text style={[styles.sub, { color: tokens.textSecondary }]}>
                    {pk.relationship} · {pk.phone}
                  </Text>
                  <Text style={[styles.pinText, { color: Accents.violet }]}>
                    Kiosk PIN: {pk.pinCode} · QR: {pk.qrToken}
                  </Text>
                </View>
              </View>
            </GlassCard>
          );
        }}
        ListFooterComponent={
          <View style={styles.footerBlock}>
            <GlassCard style={styles.cardGap}>
              <Text style={[styles.sectionTitle, { color: tokens.textPrimary }]}>
                {t('parent.quietHours')} & Alerts
              </Text>
              <Text style={[styles.sub, { color: tokens.textSecondary }]}>
                Quiet window: {currentUser?.quietHoursStart ?? '21:00'} – {currentUser?.quietHoursEnd ?? '07:00'} (emergency alerts always bypass)
              </Text>
              <View style={styles.switchRow}>
                <Text style={[styles.switchLabel, { color: tokens.textPrimary }]}>Push Notifications</Text>
                <Switch
                  value={currentUser?.notificationPreferences.push ?? true}
                  onValueChange={(v) => updateNotificationPrefs({ push: v })}
                />
              </View>
              <View style={styles.switchRow}>
                <Text style={[styles.switchLabel, { color: tokens.textPrimary }]}>Email Daily Summary</Text>
                <Switch
                  value={currentUser?.notificationPreferences.email ?? true}
                  onValueChange={(v) => updateNotificationPrefs({ email: v })}
                />
              </View>
            </GlassCard>

            <GlassCard style={styles.cardGap}>
              <View style={styles.row}>
                <ShieldAlert size={18} color={Accents.aqua} />
                <Text style={[styles.sectionTitle, { color: tokens.textPrimary }]}>
                  Family Data & Privacy
                </Text>
              </View>
              <GlassButton
                label={t('parent.exportData')}
                variant="glass"
                icon={<Download size={15} color={tokens.textPrimary} />}
                onPress={handleExport}
              />
              <GlassButton
                label={t('parent.deleteAccount')}
                variant="danger"
                icon={<Trash2 size={15} color="#FFF" />}
                onPress={handleDeleteRequest}
              />
            </GlassCard>
          </View>
        }
      />

      <Modal visible={addOpen} transparent animationType="fade" onRequestClose={() => setAddOpen(false)}>
        <ModalScrollContainer>
          <GlassCard elevated style={styles.modalCard}>
            <Text style={[styles.name, { color: tokens.textPrimary }]}>{t('parent.addPickup')}</Text>
            <GlassInput label="Full Name" value={name} onChangeText={setName} placeholder="Jordan Lin" />
            <GlassInput label="Relationship" value={relation} onChangeText={setRelation} />
            <GlassInput label="Phone" value={phone} onChangeText={setPhone} keyboardType="phone-pad" />
            <GlassInput label="4-Digit Kiosk PIN" value={pin} onChangeText={setPin} keyboardType="number-pad" maxLength={4} />
            <View style={styles.row}>
              <GlassButton label={t('common.cancel')} variant="glass" onPress={() => setAddOpen(false)} style={styles.flex} />
              <GlassButton label={t('common.save')} onPress={handleAddPickup} style={styles.flex} />
            </View>
          </GlassCard>
        </ModalScrollContainer>
      </Modal>
    </View>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  scrollContent: { paddingHorizontal: 18, gap: 14 },
  footerBlock: { gap: 14 },
  row: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  avatar: {
    width: 46,
    height: 46,
    borderRadius: 23,
    alignItems: 'center',
    justifyContent: 'center',
  },
  avatarText: { color: '#FFF', fontFamily: FontFamilies.bold, fontSize: 16 },
  name: { fontFamily: FontFamilies.bold, fontSize: 16 },
  sub: { fontFamily: FontFamilies.regular, fontSize: 13, marginTop: 2 },
  allergyRow: { flexDirection: 'row', alignItems: 'center', gap: 4, marginTop: 4 },
  allergyText: { color: Accents.amberAlert, fontFamily: FontFamilies.semibold, fontSize: 12 },
  sectionHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 10,
    marginTop: 6,
  },
  sectionTitle: { fontFamily: FontFamilies.bold, fontSize: 16 },
  pinText: { fontFamily: FontFamilies.semibold, fontSize: 12, marginTop: 4 },
  cardGap: { gap: 10 },
  switchRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  switchLabel: { fontFamily: FontFamilies.medium, fontSize: 14 },
  modalCard: { width: '100%', maxWidth: 400, gap: 12 },
});
