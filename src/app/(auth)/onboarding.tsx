import * as LocalAuthentication from 'expo-local-authentication';
import { router } from 'expo-router';
import { Bell, Clock, Fingerprint, KeyRound, ShieldCheck } from 'lucide-react-native';
import React, { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Pressable, StyleSheet, Switch, Text, View } from 'react-native';

import { AuthScaffold } from '@/components/auth/AuthScaffold';
import { FontFamilies, GlassButton, GlassCard, Radii, useTheme } from '@/design-system';
import { navigatePostAuth } from '@/lib/auth/navigation';
import { haptics } from '@/lib/haptics';
import { registerForPushNotificationsAsync } from '@/lib/notifications';
import { useAppStore } from '@/stores/appStore';
import { useAuthStore } from '@/stores/authStore';

const LOCK_WINDOWS = [
  { label: '1 min', minutes: 1 },
  { label: '5 min', minutes: 5 },
  { label: '15 min', minutes: 15 },
  { label: 'Off', minutes: 0 },
];

export default function OnboardingScreen() {
  const { t } = useTranslation();
  const { colors } = useTheme();

  const currentUser = useAppStore((s) => s.currentUser);
  const signConsent = useAppStore((s) => s.signConsent);
  const toggleBiometrics = useAppStore((s) => s.toggleBiometrics);
  const autoLockMinutes = useAuthStore((s) => s.autoLockMinutes);
  const setAutoLockMinutes = useAuthStore((s) => s.setAutoLockMinutes);

  const [biometricsOn, setBiometricsOn] = useState(currentUser?.biometricEnabled ?? false);
  const [agreed, setAgreed] = useState(Boolean(currentUser?.consentSignedAt));
  const [alertsStatus, setAlertsStatus] = useState<string | null>(null);

  const onEnableAlerts = async () => {
    const res = await registerForPushNotificationsAsync(currentUser?.id);
    if (res.status === 'granted') {
      haptics.success();
      setAlertsStatus(res.token ? 'Push alerts enabled on this device.' : res.reason ?? 'Alerts enabled.');
    } else {
      haptics.warning();
      setAlertsStatus(res.reason ?? 'You can enable alerts later in Settings.');
    }
  };

  const onToggleBiometrics = async (next: boolean) => {
    if (next) {
      const hasHardware = await LocalAuthentication.hasHardwareAsync().catch(() => false);
      if (hasHardware) {
        await LocalAuthentication.authenticateAsync({
          promptMessage: t('auth.biometricPrompt'),
        }).catch(() => {});
      }
    }
    setBiometricsOn(next);
    toggleBiometrics(next);
  };

  const finish = () => {
    haptics.success();
    signConsent();
    navigatePostAuth(currentUser?.role ?? 'parent');
  };

  return (
    <AuthScaffold
      title={`Welcome, ${currentUser?.fullName ?? 'Friend'}`}
      subtitle={`Role: ${currentUser ? t(`roles.${currentUser.role}`) : 'Parent'}`}
      showBack={false}
    >
      <GlassCard elevated style={styles.card}>
        <View style={styles.row}>
          <ShieldCheck size={24} color={colors.brandPrimaryText} />
          <Text style={[styles.cardTitle, { color: colors.textPrimary }]}>
            {t('auth.consentTitle')}
          </Text>
        </View>
        <Text style={[styles.body, { color: colors.textSecondary }]}>{t('auth.consentBody')}</Text>
        <View style={styles.switchRow}>
          <Text style={[styles.switchLabel, { color: colors.textPrimary }]}>
            {t('auth.consentAgree')}
          </Text>
          <Switch
            testID="onboarding-consent-switch"
            value={agreed}
            trackColor={{ true: colors.switchTrackTrue, false: colors.switchTrackFalse }}
            onValueChange={setAgreed}
          />
        </View>
      </GlassCard>

      <GlassCard style={styles.card}>
        <View style={styles.switchRow}>
          <View style={styles.row}>
            <Fingerprint size={22} color={colors.brandPrimaryText} />
            <Text style={[styles.switchLabel, { color: colors.textPrimary }]}>
              Quick Unlock with Face ID / Fingerprint
            </Text>
          </View>
          <Switch
            testID="onboarding-biometrics-switch"
            value={biometricsOn}
            trackColor={{ true: colors.switchTrackTrue, false: colors.switchTrackFalse }}
            onValueChange={onToggleBiometrics}
          />
        </View>

        {biometricsOn ? (
          <View style={styles.lockWindowBlock}>
            <View style={styles.row}>
              <Clock size={15} color={colors.textSecondary} />
              <Text style={[styles.lockLabel, { color: colors.textSecondary }]}>
                {t('authFlow.autoLockLabel')}
              </Text>
            </View>
            <View style={styles.pillRow}>
              {LOCK_WINDOWS.map((opt) => {
                const active = autoLockMinutes === opt.minutes;
                return (
                  <Pressable
                    key={opt.minutes}
                    accessibilityRole="button"
                    onPress={() => {
                      haptics.selection();
                      setAutoLockMinutes(opt.minutes);
                    }}
                    style={[
                      styles.pill,
                      {
                        backgroundColor: active ? colors.brandPrimary : colors.chipBg,
                        borderColor: active ? colors.brandPrimary : colors.chipBorder,
                      },
                    ]}
                  >
                    <Text
                      style={[
                        styles.pillText,
                        { color: active ? colors.textOnViolet : colors.textPrimary },
                      ]}
                    >
                      {opt.label}
                    </Text>
                  </Pressable>
                );
              })}
            </View>
          </View>
        ) : null}
      </GlassCard>

      <GlassCard style={styles.card}>
        <View style={styles.row}>
          <Bell size={20} color={colors.brandPrimaryText} />
          <Text style={[styles.cardTitle, { color: colors.textPrimary }]}>
            Daily Updates & Pickup Alerts
          </Text>
        </View>
        <Text style={[styles.body, { color: colors.textSecondary }]}>
          Get notified when your child checks in, receives a daily photo, or if a teacher messages you.
        </Text>
        <GlassButton
          label={alertsStatus ? 'Alerts Configured' : 'Enable Push Alerts'}
          variant="aqua"
          onPress={onEnableAlerts}
        />
        {alertsStatus ? (
          <Text style={[styles.lockLabel, { color: colors.statusSuccess }]}>{alertsStatus}</Text>
        ) : null}
      </GlassCard>

      {currentUser?.role === 'parent' ? (
        <GlassCard style={styles.card}>
          <View style={styles.row}>
            <KeyRound size={20} color={colors.brandPinkText} />
            <Text style={[styles.cardTitle, { color: colors.textPrimary }]}>
              {t('authFlow.kioskPinTitle')}
            </Text>
          </View>
          <Text style={[styles.body, { color: colors.textSecondary }]}>
            {t('authFlow.kioskPinSub')}
          </Text>
          <GlassButton
            label="Set Tablet Check-In PIN"
            variant="glass"
            onPress={() => router.push('/(auth)/kiosk-pin')}
          />
        </GlassCard>
      ) : null}

      <GlassButton
        testID="onboarding-done-btn"
        label={t('common.done')}
        disabled={!agreed}
        onPress={finish}
      />
    </AuthScaffold>
  );
}

const styles = StyleSheet.create({
  card: { gap: 12 },
  row: { flexDirection: 'row', alignItems: 'center', gap: 10, flex: 1 },
  cardTitle: { fontFamily: FontFamilies.bold, fontSize: 17, flex: 1 },
  body: { fontFamily: FontFamilies.regular, fontSize: 14, lineHeight: 20 },
  switchRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 12,
    minHeight: 44,
  },
  switchLabel: { flex: 1, fontFamily: FontFamilies.semibold, fontSize: 14 },
  lockWindowBlock: { gap: 8, paddingTop: 4 },
  lockLabel: { fontFamily: FontFamilies.medium, fontSize: 13 },
  pillRow: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  pill: {
    minHeight: 44,
    paddingHorizontal: 14,
    borderRadius: Radii.pill,
    borderWidth: 1,
    justifyContent: 'center',
  },
  pillText: { fontFamily: FontFamilies.bold, fontSize: 12 },
});
