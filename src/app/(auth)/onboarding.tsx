import * as LocalAuthentication from 'expo-local-authentication';
import { router } from 'expo-router';
import { Clock, Fingerprint, KeyRound, ShieldCheck } from 'lucide-react-native';
import React, { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Pressable, StyleSheet, Switch, Text, View } from 'react-native';

import { AuthScaffold } from '@/components/auth/AuthScaffold';
import { Accents, FontFamilies, GlassButton, GlassCard, HorizontalChipRow, Radii, useTinyTheme } from '@/design-system';
import { navigatePostAuth } from '@/lib/auth/navigation';
import { haptics } from '@/lib/haptics';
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
  const { tokens } = useTinyTheme();

  const currentUser = useAppStore((s) => s.currentUser);
  const signConsent = useAppStore((s) => s.signConsent);
  const toggleBiometrics = useAppStore((s) => s.toggleBiometrics);
  const autoLockMinutes = useAuthStore((s) => s.autoLockMinutes);
  const setAutoLockMinutes = useAuthStore((s) => s.setAutoLockMinutes);

  const [biometricsOn, setBiometricsOn] = useState(currentUser?.biometricEnabled ?? false);
  const [agreed, setAgreed] = useState(Boolean(currentUser?.consentSignedAt));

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
          <ShieldCheck size={24} color={Accents.aqua} />
          <Text style={[styles.cardTitle, { color: tokens.textPrimary }]}>
            {t('auth.consentTitle')}
          </Text>
        </View>
        <Text style={[styles.body, { color: tokens.textSecondary }]}>{t('auth.consentBody')}</Text>
        <View style={styles.switchRow}>
          <Text style={[styles.switchLabel, { color: tokens.textPrimary }]}>
            {t('auth.consentAgree')}
          </Text>
          <Switch testID="onboarding-consent-switch" value={agreed} onValueChange={setAgreed} />
        </View>
      </GlassCard>

      <GlassCard style={styles.card}>
        <View style={styles.switchRow}>
          <View style={styles.row}>
            <Fingerprint size={22} color={Accents.violet} />
            <Text style={[styles.switchLabel, { color: tokens.textPrimary }]}>
              Quick Unlock with Face ID / Fingerprint
            </Text>
          </View>
          <Switch
            testID="onboarding-biometrics-switch"
            value={biometricsOn}
            onValueChange={onToggleBiometrics}
          />
        </View>

        {biometricsOn ? (
          <View style={styles.lockWindowBlock}>
            <View style={styles.row}>
              <Clock size={15} color={tokens.textSecondary} />
              <Text style={[styles.lockLabel, { color: tokens.textSecondary }]}>
                {t('authFlow.autoLockLabel')}
              </Text>
            </View>
            <HorizontalChipRow
              data={LOCK_WINDOWS}
              keyExtractor={(opt) => String(opt.minutes)}
              selectedKey={String(autoLockMinutes)}
              accessibilityLabel={t('authFlow.autoLockLabel')}
              renderChip={(opt) => {
                const active = autoLockMinutes === opt.minutes;
                return (
                  <Pressable
                    accessibilityRole="button"
                    onPress={() => {
                      haptics.selection();
                      setAutoLockMinutes(opt.minutes);
                    }}
                    style={[
                      styles.pill,
                      {
                        backgroundColor: active ? Accents.violet : tokens.glassFill,
                        borderColor: active ? Accents.violet : tokens.specularStart,
                      },
                    ]}
                  >
                    <Text style={[styles.pillText, { color: active ? '#FFF' : tokens.textPrimary }]}>
                      {opt.label}
                    </Text>
                  </Pressable>
                );
              }}
            />
          </View>
        ) : null}
      </GlassCard>

      {currentUser?.role === 'parent' ? (
        <GlassCard style={styles.card}>
          <View style={styles.row}>
            <KeyRound size={20} color={Accents.coral} />
            <Text style={[styles.cardTitle, { color: tokens.textPrimary }]}>
              {t('authFlow.kioskPinTitle')}
            </Text>
          </View>
          <Text style={[styles.body, { color: tokens.textSecondary }]}>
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
  pill: {
    minHeight: 44,
    paddingHorizontal: 14,
    borderRadius: Radii.pill,
    borderWidth: 1,
    justifyContent: 'center',
  },
  pillText: { fontFamily: FontFamilies.bold, fontSize: 12 },
});
