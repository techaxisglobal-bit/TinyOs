import { zodResolver } from '@hookform/resolvers/zod';
import * as Localization from 'expo-localization';
import { router } from 'expo-router';
import React, { useState } from 'react';
import { Controller, useForm } from 'react-hook-form';
import { useTranslation } from 'react-i18next';
import { Pressable, StyleSheet, Switch, Text, View } from 'react-native';
import type { z } from 'zod';

import { AuthScaffold } from '@/components/auth/AuthScaffold';
import { PasswordStrengthMeter } from '@/components/auth/PasswordStrengthMeter';
import { Accents, FontFamilies, GlassButton, GlassCard, GlassInput, HorizontalChipRow, Radii, useTinyTheme } from '@/design-system';
import { adminSignUpSchema } from '@/lib/auth/validation';
import { haptics } from '@/lib/haptics';
import { useAuthStore } from '@/stores/authStore';

type AdminSignUpForm = z.infer<typeof adminSignUpSchema>;

const COUNTRIES = [
  { code: 'US', label: 'United States' },
  { code: 'CA', label: 'Canada' },
  { code: 'GB', label: 'United Kingdom' },
  { code: 'MX', label: 'Mexico' },
  { code: 'ES', label: 'Spain' },
];

const TIMEZONES = [
  'America/New_York',
  'America/Chicago',
  'America/Denver',
  'America/Los_Angeles',
  'Europe/London',
  'Europe/Madrid',
];

export default function AdminSignUpScreen() {
  const { t } = useTranslation();
  const { tokens } = useTinyTheme();
  const signUpAdminAccount = useAuthStore((s) => s.signUpAdminAccount);
  const [loading, setLoading] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);
  const [passwordVal, setPasswordVal] = useState('');

  const detectedCalendar = Localization.getCalendars()[0];
  const defaultTz =
    detectedCalendar?.timeZone && TIMEZONES.includes(detectedCalendar.timeZone)
      ? detectedCalendar.timeZone
      : 'America/Chicago';

  const {
    control,
    handleSubmit,
    formState: { errors },
  } = useForm<AdminSignUpForm>({
    resolver: zodResolver(adminSignUpSchema),
    defaultValues: {
      fullName: '',
      email: '',
      password: '',
      centerName: '',
      country: 'US',
      timezone: defaultTz,
      acceptTerms: undefined as unknown as true,
    },
  });

  const onSubmit = async (data: AdminSignUpForm) => {
    setFormError(null);
    setLoading(true);
    try {
      const res = await signUpAdminAccount(data);
      if (!res.ok) {
        haptics.error();
        setFormError(res.error);
        return;
      }
      haptics.success();
      if (res.needsVerification) {
        router.replace('/(auth)/verify-email');
      } else {
        router.replace('/(auth)/admin-wizard');
      }
    } finally {
      setLoading(false);
    }
  };

  return (
    <AuthScaffold
      title={t('authFlow.adminSignUpTitle')}
      subtitle={t('authFlow.adminSignUpSub')}
    >
      <GlassCard elevated style={styles.card}>
        <Controller
          control={control}
          name="fullName"
          render={({ field: { onChange, value } }) => (
            <GlassInput
              testID="admin-fullname-input"
              label={t('authFlow.fullNameLabel')}
              value={value}
              onChangeText={onChange}
              placeholder="Claire Bennett"
              error={errors.fullName?.message}
            />
          )}
        />

        <Controller
          control={control}
          name="email"
          render={({ field: { onChange, value } }) => (
            <GlassInput
              testID="admin-email-input"
              label={t('auth.emailLabel')}
              value={value}
              onChangeText={onChange}
              keyboardType="email-address"
              autoCapitalize="none"
              placeholder="director@sunshinecare.org"
              error={errors.email?.message}
            />
          )}
        />

        <Controller
          control={control}
          name="password"
          render={({ field: { onChange, value } }) => (
            <GlassInput
              testID="admin-password-input"
              label={t('auth.passwordLabel')}
              value={value}
              onChangeText={(text) => {
                onChange(text);
                setPasswordVal(text);
              }}
              secureTextEntry
              showPasswordToggle
              placeholder="Create a strong password"
              error={errors.password?.message}
            />
          )}
        />

        <PasswordStrengthMeter password={passwordVal ?? ''} />

        <Controller
          control={control}
          name="centerName"
          render={({ field: { onChange, value } }) => (
            <GlassInput
              testID="admin-center-input"
              label={t('authFlow.centerNameLabel')}
              value={value}
              onChangeText={onChange}
              placeholder="Sunnybrook Early Learning"
              error={errors.centerName?.message}
            />
          )}
        />

        <View style={styles.fieldGroup}>
          <Text style={[styles.label, { color: tokens.textSecondary }]}>
            {t('authFlow.countryLabel')}
          </Text>
          <Controller
            control={control}
            name="country"
            render={({ field: { onChange, value } }) => (
              <HorizontalChipRow
                data={COUNTRIES}
                keyExtractor={(c) => c.code}
                selectedKey={value}
                accessibilityLabel={t('authFlow.countryLabel')}
                renderChip={(c) => {
                  const active = value === c.code;
                  return (
                    <Pressable
                      accessibilityRole="button"
                      onPress={() => {
                        haptics.selection();
                        onChange(c.code);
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
                        {c.code}
                      </Text>
                    </Pressable>
                  );
                }}
              />
            )}
          />
        </View>

        <View style={styles.fieldGroup}>
          <Text style={[styles.label, { color: tokens.textSecondary }]}>
            {t('authFlow.timezoneLabel')}
          </Text>
          <Controller
            control={control}
            name="timezone"
            render={({ field: { onChange, value } }) => (
              <HorizontalChipRow
                data={TIMEZONES}
                keyExtractor={(tz) => tz}
                selectedKey={value}
                accessibilityLabel={t('authFlow.timezoneLabel')}
                renderChip={(tz) => {
                  const active = value === tz;
                  const shortLabel = tz.split('/')[1]?.replace('_', ' ') ?? tz;
                  return (
                    <Pressable
                      accessibilityRole="button"
                      onPress={() => {
                        haptics.selection();
                        onChange(tz);
                      }}
                      style={[
                        styles.pill,
                        {
                          backgroundColor: active ? Accents.aqua : tokens.glassFill,
                          borderColor: active ? Accents.aqua : tokens.specularStart,
                        },
                      ]}
                    >
                      <Text style={[styles.pillText, { color: active ? '#FFF' : tokens.textPrimary }]}>
                        {shortLabel}
                      </Text>
                    </Pressable>
                  );
                }}
              />
            )}
          />
        </View>

        <Controller
          control={control}
          name="acceptTerms"
          render={({ field: { onChange, value } }) => (
            <View style={styles.termsBlock}>
              <View style={styles.switchRow}>
                <Text style={[styles.termsText, { color: tokens.textPrimary }]}>
                  {t('authFlow.termsAccept')}
                </Text>
                <Switch
                  testID="admin-terms-switch"
                  value={Boolean(value)}
                  onValueChange={(next) => onChange(next ? true : (false as unknown as true))}
                />
              </View>
              {errors.acceptTerms?.message ? (
                <Text style={styles.errText}>{errors.acceptTerms.message}</Text>
              ) : null}
            </View>
          )}
        />

        {formError ? <Text style={styles.errText}>{formError}</Text> : null}

        <GlassButton
          testID="admin-signup-submit-btn"
          label="Create Center"
          variant="violet"
          loading={loading}
          onPress={handleSubmit(onSubmit)}
        />
      </GlassCard>
    </AuthScaffold>
  );
}

const styles = StyleSheet.create({
  card: { gap: 14 },
  fieldGroup: { gap: 8 },
  label: { fontFamily: FontFamilies.medium, fontSize: 13, paddingHorizontal: 4 },
  pill: {
    minHeight: 44,
    paddingHorizontal: 14,
    borderRadius: Radii.pill,
    borderWidth: 1,
    justifyContent: 'center',
  },
  pillText: { fontFamily: FontFamilies.bold, fontSize: 13 },
  termsBlock: { gap: 4 },
  switchRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 12,
    minHeight: 44,
  },
  termsText: { flex: 1, fontFamily: FontFamilies.medium, fontSize: 13, lineHeight: 19 },
  errText: { color: Accents.danger, fontFamily: FontFamilies.medium, fontSize: 12 },
});

