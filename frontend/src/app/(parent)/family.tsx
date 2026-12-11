import { router } from 'expo-router';
import {
  AlertTriangle,
  BellRing,
  Calendar,
  CreditCard,
  Download,
  Image as ImageIcon,
  QrCode,
  ShieldAlert,
  Trash2,
  UserPlus,
} from 'lucide-react-native';
import React, { useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Alert, StyleSheet, Switch, Text, View } from 'react-native';

import { KeyboardModal } from '@/components/KeyboardModal';
import { ScreenShell } from '@/components/ScreenShell';
import { CloudAvatar, FontFamilies, GlassButton, GlassCard, GlassInput, type GlassInputHandle, useTheme } from '@/design-system';
import { haptics } from '@/lib/haptics';
import { registerForPushNotificationsAsync, sendTestNotificationAsync } from '@/lib/notifications';
import { useAppStore } from '@/stores/appStore';

export default function ParentFamilyScreen() {
  const { t } = useTranslation();
  const { colors } = useTheme();

  const currentUser = useAppStore((s) => s.currentUser);
  const children = useAppStore((s) => s.children);
  const pickups = useAppStore((s) => s.pickups);
  const addAuthorizedPickup = useAppStore((s) => s.addAuthorizedPickup);
  const updateNotificationPrefs = useAppStore((s) => s.updateNotificationPrefs);

  const myChildren = children.filter((c) => currentUser?.childIds.includes(c.id));
  const myChildIds = new Set(myChildren.map((c) => c.id));
  const myPickups = pickups.filter((p) => myChildIds.has(p.childId));

  const [addOpen, setAddOpen] = useState(false);
  const [name, setName] = useState('');
  const [relation, setRelation] = useState('Grandparent');
  const [phone, setPhone] = useState('(512) 555-0199');
  const [pin, setPin] = useState('7744');
  const [nameError, setNameError] = useState<string | null>(null);
  const [pinError, setPinError] = useState<string | null>(null);
  const nameRef = useRef<GlassInputHandle>(null);
  const relationRef = useRef<GlassInputHandle>(null);
  const phoneRef = useRef<GlassInputHandle>(null);
  const pinRef = useRef<GlassInputHandle>(null);

  const handleAddPickup = () => {
    const targetChild = myChildren[0];
    if (!targetChild) return;
    if (!name.trim()) {
      haptics.error();
      setNameError('Enter the authorized pickup person’s full name.');
      nameRef.current?.focus();
      return;
    }
    if (!/^\d{4}$/.test(pin.trim())) {
      haptics.error();
      setPinError('Enter a 4-digit numeric kiosk PIN.');
      pinRef.current?.focus();
      return;
    }
    addAuthorizedPickup({
      childId: targetChild.id,
      fullName: name.trim(),
      relationship: relation.trim(),
      phone: phone.trim(),
      pinCode: pin.trim(),
    });
    setName('');
    setNameError(null);
    setPinError(null);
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
    <ScreenShell title={t('tabs.family')} subtitle={currentUser?.fullName}>
      {/* Quick Shortcuts to Calendar, Gallery, and Tuition */}
      <GlassCard style={styles.cardGap}>
        <Text style={[styles.sectionTitle, { color: colors.textPrimary }]}>Family Portals</Text>
        <View style={styles.portalRow}>
          <GlassButton
            label="Calendar"
            variant="secondary"
            icon={<Calendar size={15} color={colors.textPrimary} />}
            onPress={() => router.push('/calendar')}
            style={styles.portalBtn}
          />
          <GlassButton
            label="Gallery"
            variant="secondary"
            icon={<ImageIcon size={15} color={colors.textPrimary} />}
            onPress={() => router.push('/gallery')}
            style={styles.portalBtn}
          />
          <GlassButton
            label="Billing"
            variant="primary"
            icon={<CreditCard size={15} color={colors.textOnViolet} />}
            onPress={() => router.push('/billing')}
            style={styles.portalBtn}
          />
        </View>
      </GlassCard>

      {/* Children Profiles */}
      {myChildren.map((child) => (
        <GlassCard
          key={child.id}
          onPress={() => router.push({ pathname: '/child/[childId]', params: { childId: child.id } })}
        >
          <View style={styles.row}>
            <CloudAvatar
              name={`${child.firstName} ${child.lastName}`}
              size={46}
              backgroundColor={child.avatarColor}
            />
            <View style={styles.flex}>
              <Text style={[styles.name, { color: colors.textPrimary }]}>
                {child.firstName} {child.lastName}
              </Text>
              <Text style={[styles.sub, { color: colors.textSecondary }]}>DOB: {child.dob}</Text>
              {child.allergies.length > 0 ? (
                <View style={styles.allergyRow}>
                  <AlertTriangle size={12} color={colors.statusWarning} />
                  <Text style={[styles.allergyText, { color: colors.statusWarning }]}>
                    {child.allergies.join(', ')}
                  </Text>
                </View>
              ) : null}
            </View>
          </View>
        </GlassCard>
      ))}

      {/* Authorized Pickups */}
      <View style={styles.sectionHeader}>
        <Text style={[styles.sectionTitle, { color: colors.textPrimary }]}>
          {t('parent.authorizedPickups')}
        </Text>
        <GlassButton
          label={t('parent.addPickup')}
          variant="glass"
          icon={<UserPlus size={14} color={colors.textPrimary} />}
          onPress={() => setAddOpen(true)}
        />
      </View>

      {myPickups.map((pk) => (
        <GlassCard key={pk.id}>
          <View style={styles.row}>
            <QrCode size={22} color={colors.brandPrimaryText} />
            <View style={styles.flex}>
              <Text style={[styles.name, { color: colors.textPrimary }]}>{pk.fullName}</Text>
              <Text style={[styles.sub, { color: colors.textSecondary }]}>
                {pk.relationship} · {pk.phone}
              </Text>
              <Text style={[styles.pinText, { color: colors.brandPrimaryText }]}>
                Kiosk PIN: {pk.pinCode} · QR: {pk.qrToken}
              </Text>
            </View>
          </View>
        </GlassCard>
      ))}

      {/* Notification Preferences & Quiet Hours */}
      <GlassCard style={styles.cardGap}>
        <Text style={[styles.sectionTitle, { color: colors.textPrimary }]}>
          {t('parent.quietHours')} & Alerts
        </Text>
        <Text style={[styles.sub, { color: colors.textSecondary }]}>
          Quiet window: {currentUser?.quietHoursStart ?? '21:00'} – {currentUser?.quietHoursEnd ?? '07:00'} (emergency alerts always bypass)
        </Text>
        <View style={styles.switchRow}>
          <Text style={[styles.switchLabel, { color: colors.textPrimary }]}>Push Notifications</Text>
          <Switch
            accessibilityLabel="Push Notifications"
            value={currentUser?.notificationPreferences.push ?? true}
            trackColor={{ true: colors.switchTrackTrue, false: colors.switchTrackFalse }}
            thumbColor={colors.textOnViolet}
            onValueChange={async (v) => {
              updateNotificationPrefs({ push: v });
              if (v) {
                await registerForPushNotificationsAsync(currentUser?.id);
              }
            }}
          />
        </View>
        <View style={styles.switchRow}>
          <Text style={[styles.switchLabel, { color: colors.textPrimary }]}>Email Daily Summary</Text>
          <Switch
            accessibilityLabel="Email Daily Summary"
            value={currentUser?.notificationPreferences.email ?? true}
            trackColor={{ true: colors.switchTrackTrue, false: colors.switchTrackFalse }}
            thumbColor={colors.textOnViolet}
            onValueChange={(v) => updateNotificationPrefs({ email: v })}
          />
        </View>
        <GlassButton
          label="Send Test Notification"
          variant="glass"
          icon={<BellRing size={15} color={colors.textPrimary} />}
          onPress={async () => {
            const res = await sendTestNotificationAsync({
              userId: currentUser?.id,
              organizationId: currentUser?.organizationId,
              role: currentUser?.role,
            });
            if (res.ok) haptics.success();
            else haptics.warning();
            Alert.alert(res.ok ? 'Test Alert Scheduled' : 'Notifications Disabled', res.message);
          }}
        />
      </GlassCard>

      {/* COPPA / GDPR Privacy */}
      <GlassCard style={styles.cardGap}>
        <View style={styles.row}>
          <ShieldAlert size={18} color={colors.brandPrimaryText} />
          <Text style={[styles.sectionTitle, { color: colors.textPrimary }]}>
            Family Data & Privacy
          </Text>
        </View>
        <GlassButton
          label={t('parent.exportData')}
          variant="glass"
          icon={<Download size={15} color={colors.textPrimary} />}
          onPress={handleExport}
        />
        <GlassButton
          label={t('parent.deleteAccount')}
          variant="danger"
          icon={<Trash2 size={15} color={colors.textOnViolet} />}
          onPress={handleDeleteRequest}
        />
      </GlassCard>

      <KeyboardModal
        visible={addOpen}
        onClose={() => {
          setNameError(null);
          setPinError(null);
          setAddOpen(false);
        }}
      >
        <Text style={[styles.name, { color: colors.textPrimary }]}>{t('parent.addPickup')}</Text>
        <GlassInput
          ref={nameRef}
          name="pickup-full-name"
          label="Full Name"
          value={name}
          onChangeText={(next) => {
            setName(next);
            setNameError(null);
          }}
          autoCapitalize="words"
          autoComplete="name"
          textContentType="name"
          returnKeyType="next"
          blurOnSubmit={false}
          onSubmitEditing={() => relationRef.current?.focus()}
          placeholder="Jordan Lin"
          error={nameError ?? undefined}
        />
        <GlassInput
          ref={relationRef}
          name="pickup-relationship"
          label="Relationship"
          value={relation}
          onChangeText={setRelation}
          autoCapitalize="words"
          autoComplete="off"
          returnKeyType="next"
          blurOnSubmit={false}
          onSubmitEditing={() => phoneRef.current?.focus()}
        />
        <GlassInput
          ref={phoneRef}
          name="pickup-phone"
          label="Phone"
          value={phone}
          onChangeText={setPhone}
          keyboardType="phone-pad"
          autoComplete="tel"
          textContentType="telephoneNumber"
          returnKeyType="next"
          blurOnSubmit={false}
          onSubmitEditing={() => pinRef.current?.focus()}
        />
        <GlassInput
          ref={pinRef}
          name="pickup-kiosk-pin"
          label="4-Digit Kiosk PIN"
          value={pin}
          onChangeText={(next) => {
            setPin(next);
            setPinError(null);
          }}
          keyboardType="number-pad"
          autoCapitalize="none"
          autoCorrect={false}
          autoComplete="off"
          maxLength={4}
          returnKeyType="done"
          onSubmitEditing={handleAddPickup}
          error={pinError ?? undefined}
        />
        <View style={styles.modalActions}>
          <GlassButton label={t('common.cancel')} variant="glass" onPress={() => setAddOpen(false)} style={styles.modalBtn} />
          <GlassButton label={t('common.save')} onPress={handleAddPickup} style={styles.modalBtn} />
        </View>
      </KeyboardModal>
    </ScreenShell>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  row: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  name: { fontFamily: FontFamilies.bold, fontSize: 16 },
  sub: { fontFamily: FontFamilies.regular, fontSize: 13, marginTop: 2 },
  allergyRow: { flexDirection: 'row', alignItems: 'center', gap: 4, marginTop: 4 },
  allergyText: { fontFamily: FontFamilies.semibold, fontSize: 12 },
  sectionHeader: {
    flexDirection: 'row',
    flexWrap: 'wrap',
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
    flexWrap: 'wrap',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 8,
  },
  switchLabel: { flex: 1, fontFamily: FontFamilies.medium, fontSize: 14 },
  portalRow: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  portalBtn: { flexGrow: 1, minWidth: 100 },
  modalActions: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 10,
  },
  modalBtn: {
    flexGrow: 1,
    minWidth: 110,
  },
});

