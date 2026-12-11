import { zodResolver } from '@hookform/resolvers/zod';
import * as Localization from 'expo-localization';
import { router } from 'expo-router';
import React, { useRef, useState } from 'react';
import { Controller, useForm, useWatch } from 'react-hook-form';
import { useTranslation } from 'react-i18next';
import { Keyboard, Pressable, StyleSheet, Switch, Text, View } from 'react-native';
import type { z } from 'zod';

import { AuthScaffold } from '@/components/auth/AuthScaffold';
import { LegalLinksRow } from '@/components/auth/LegalLinksRow';
import { PasswordStrengthMeter } from '@/components/auth/PasswordStrengthMeter';
import { FontFamilies, GlassButton, GlassCard, GlassInput, type GlassInputHandle, HorizontalChipScroller, Radii, useTheme } from '@/design-system';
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
  const { colors } = useTheme();
  const signUpAdminAccount = useAuthStore((s) => s.signUpAdminAccount);
  const [loading, setLoading] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);

  const fullNameRef = useRef<GlassInputHandle>(null);
  const emailRef = useRef<GlassInputHandle>(null);
  const passwordRef = useRef<GlassInputHandle>(null);
  const confirmPasswordRef = useRef<GlassInputHandle>(null);
  const centerNameRef = useRef<GlassInputHandle>(null);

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
      confirmPassword: '',
      centerName: '',
      country: 'US',
      timezone: defaultTz,
      acceptTerms: undefined as unknown as true,
    },
  });
  const passwordVal = useWatch({ control, name: 'password', defaultValue: '' });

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
              ref={fullNameRef}
              name="admin-fullname"
              testID="admin-fullname-input"
              label={t('authFlow.fullNameLabel')}
              value={value}
              onChangeText={onChange}
              autoCapitalize="words"
              autoComplete="name"
              textContentType="name"
              returnKeyType="next"
              blurOnSubmit={false}
              onSubmitEditing={() => emailRef.current?.focus()}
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
              ref={emailRef}
              name="admin-email"
              testID="admin-email-input"
              label={t('auth.emailLabel')}
              value={value}
              onChangeText={onChange}
              keyboardType="email-address"
              autoCapitalize="none"
              autoCorrect={false}
              autoComplete="email"
              textContentType="emailAddress"
              returnKeyType="next"
              blurOnSubmit={false}
              onSubmitEditing={() => passwordRef.current?.focus()}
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
              ref={passwordRef}
              name="admin-password"
              testID="admin-password-input"
              label={t('auth.passwordLabel')}
              value={value}
              onChangeText={onChange}
              secureTextEntry
              showPasswordToggle
              autoCapitalize="none"
              autoCorrect={false}
              autoComplete="new-password"
              textContentType="newPassword"
              returnKeyType="next"
              blurOnSubmit={false}
              onSubmitEditing={() => confirmPasswordRef.current?.focus()}
              placeholder="Create a strong password"
              error={errors.password?.message}
            />
          )}
        />

        <PasswordStrengthMeter password={passwordVal ?? ''} />

        <Controller
          control={control}
          name="confirmPassword"
          render={({ field: { onChange, value } }) => (
            <GlassInput
              ref={confirmPasswordRef}
              name="admin-confirm-password"
              testID="admin-confirm-password-input"
              label={t('auth.confirmPasswordLabel')}
              value={value}
              onChangeText={onChange}
              secureTextEntry
              showPasswordToggle
              autoCapitalize="none"
              autoCorrect={false}
              autoComplete="new-password"
              textContentType="newPassword"
              returnKeyType="next"
              blurOnSubmit={false}
              onSubmitEditing={() => centerNameRef.current?.focus()}
              placeholder="Re-enter your password"
              error={errors.confirmPassword?.message}
            />
          )}
        />

        <Controller
          control={control}
          name="centerName"
          render={({ field: { onChange, value } }) => (
            <GlassInput
              ref={centerNameRef}
              name="admin-center"
              testID="admin-center-input"
              label={t('authFlow.centerNameLabel')}
              value={value}
              onChangeText={onChange}
              autoCapitalize="words"
              autoComplete="organization"
              textContentType="organizationName"
              returnKeyType="done"
              onSubmitEditing={Keyboard.dismiss}
              placeholder="Sunnybrook Early Learning"
              error={errors.centerName?.message}
            />
          )}
        />

        <View style={styles.fieldGroup}>
          <Text style={[styles.label, { color: colors.textSecondary }]}>
            {t('authFlow.countryLabel')}
          </Text>
          <Controller
            control={control}
            name="country"
            render={({ field: { onChange, value } }) => (
              <HorizontalChipScroller
                testID="admin-country-scroller"
                data={COUNTRIES}
                keyExtractor={(c) => c.code}
                selectedKey={value}
                contentContainerStyle={styles.chipScrollerRow}
                renderItem={(c) => {
                  const active = value === c.code;
                  return (
                    <Pressable
                      accessibilityRole="button"
                      onPress={() => onChange(c.code)}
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
          <Text style={[styles.label, { color: colors.textSecondary }]}>
            {t('authFlow.timezoneLabel')}
          </Text>
          <Controller
            control={control}
            name="timezone"
            render={({ field: { onChange, value } }) => (
              <HorizontalChipScroller
                testID="admin-timezone-scroller"
                data={TIMEZONES}
                keyExtractor={(tz) => tz}
                selectedKey={value}
                contentContainerStyle={styles.chipScrollerRow}
                renderItem={(tz) => {
                  const active = value === tz;
                  const shortLabel = tz.split('/')[1]?.replace('_', ' ') ?? tz;
                  return (
                    <Pressable
                      accessibilityRole="button"
                      onPress={() => onChange(tz)}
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
                <Text style={[styles.termsText, { color: colors.textPrimary }]}>
                  {t('authFlow.termsAccept')}
                </Text>
                <Switch
                  testID="admin-terms-switch"
                  value={Boolean(value)}
                  trackColor={{ true: colors.switchTrackTrue, false: colors.switchTrackFalse }}
                  onValueChange={(next) => onChange(next ? true : (false as unknown as true))}
                />
              </View>
              {errors.acceptTerms?.message ? (
                <Text style={[styles.errText, { color: colors.statusDanger }]}>
                  {errors.acceptTerms.message}
                </Text>
              ) : null}
              <LegalLinksRow />
            </View>
          )}
        />

        {formError ? (
          <Text style={[styles.errText, { color: colors.statusDanger }]}>{formError}</Text>
        ) : null}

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
  chipScrollerRow: { flexDirection: 'row', alignItems: 'center', gap: 8, paddingVertical: 2 },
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
  errText: { fontFamily: FontFamilies.medium, fontSize: 12 },
});

