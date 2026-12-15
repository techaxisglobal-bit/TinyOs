import { zodResolver } from '@hookform/resolvers/zod';
import { router } from 'expo-router';
import React, { useRef, useState } from 'react';
import { Controller, useForm, useWatch } from 'react-hook-form';
import { useTranslation } from 'react-i18next';
import { Pressable, StyleSheet, Switch, Text, View } from 'react-native';
import type { z } from 'zod';

import { AuthDebugPanel, RawAuthErrorDetailsBox } from '@/components/auth/AuthDebugPanel';
import { AuthScaffold } from '@/components/auth/AuthScaffold';
import { LegalLinksRow } from '@/components/auth/LegalLinksRow';
import { PasswordStrengthMeter } from '@/components/auth/PasswordStrengthMeter';
import { SocialAuthButtons } from '@/components/auth/SocialAuthButtons';
import {
  CloudChip,
  FontFamilies,
  GlassButton,
  GlassCard,
  GlassInput,
  type GlassInputHandle,
  useTheme,
} from '@/design-system';
import { useAuth } from '@/hooks/useAuth';
import { navigatePostAuth } from '@/lib/auth/navigation';
import { signUpSchema } from '@/lib/auth/validation';
import { haptics } from '@/lib/haptics';
import type { UserRole } from '@/lib/types/domain';
import { useAppStore } from '@/stores/appStore';
import { useAuthStore } from '@/stores/authStore';

type SignUpForm = z.infer<typeof signUpSchema>;

const ACCOUNT_OPTIONS: { key: UserRole; label: string; hint: string }[] = [
  { key: 'parent', label: 'Parent', hint: 'Open family registration' },
  { key: 'teacher', label: 'Teacher', hint: 'Requires center invite code' },
  { key: 'director', label: 'Center / Admin', hint: 'Create a new center' },
];

export default function SignUpScreen() {
  const { t } = useTranslation();
  const { colors } = useTheme();
  const isOnline = useAppStore((s) => s.isOnline);
  const { signUpWithEmail, loading: authLoading } = useAuth();

  const [submitting, setSubmitting] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);
  const isBusy = submitting || authLoading;

  const fullNameRef = useRef<GlassInputHandle>(null);
  const emailRef = useRef<GlassInputHandle>(null);
  const passwordRef = useRef<GlassInputHandle>(null);
  const confirmPasswordRef = useRef<GlassInputHandle>(null);
  const roleExtraRef = useRef<GlassInputHandle>(null);

  const {
    control,
    handleSubmit,
    setValue,
    formState: { errors },
  } = useForm<SignUpForm>({
    resolver: zodResolver(signUpSchema),
    defaultValues: {
      fullName: '',
      email: '',
      password: '',
      confirmPassword: '',
      accountType: 'parent',
      inviteCode: '',
      centerName: '',
      acceptTerms: false,
    },
  });

  const passwordVal = useWatch({ control, name: 'password', defaultValue: '' });
  const accountType = useWatch({ control, name: 'accountType', defaultValue: 'parent' });

  const onSubmit = async (data: SignUpForm) => {
    if (isBusy) return;
    setFormError(null);
    setSubmitting(true);
    try {
      const res = await signUpWithEmail({
        fullName: data.fullName,
        email: data.email,
        password: data.password,
        accountType: data.accountType,
        inviteCode: data.inviteCode,
        centerName: data.centerName,
        acceptTerms: data.acceptTerms,
      });

      if (!res.ok) {
        haptics.error();
        setFormError(res.error);
        return;
      }

      haptics.success();
      if (res.needsVerification || res.next === 'verify_email') {
        router.replace('/(auth)/verify-email');
      } else if (res.next === 'complete_profile') {
        router.replace('/(auth)/complete-profile');
      } else {
        const role = res.role ?? useAuthStore.getState().activeMembership?.role;
        if (role) {
          navigatePostAuth(role);
        } else {
          router.replace('/(auth)/complete-profile');
        }
      }
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <AuthScaffold title={t('authFlow.signUpTitle')} subtitle={t('authFlow.signUpSub')}>
      <GlassCard elevated style={styles.card}>
        <View style={styles.fieldGroup}>
          <Text style={[styles.label, { color: colors.textSecondary }]}>Account Type</Text>
          <View style={styles.chipRow}>
            {ACCOUNT_OPTIONS.map((option) => (
              <View key={option.key} testID={`signup-role-${option.key}`}>
                <CloudChip
                  label={option.label}
                  selected={accountType === option.key}
                  onPress={() => {
                    haptics.selection();
                    setValue('accountType', option.key, { shouldValidate: false });
                    setFormError(null);
                  }}
                />
              </View>
            ))}
          </View>
          <Text style={[styles.hintText, { color: colors.textMuted }]}>
            {ACCOUNT_OPTIONS.find((opt) => opt.key === accountType)?.hint}
          </Text>
        </View>

        <Controller
          control={control}
          name="fullName"
          render={({ field: { onChange, value } }) => (
            <GlassInput
              ref={fullNameRef}
              name="signup-fullname"
              testID="signup-fullname-input"
              label={t('authFlow.fullNameLabel')}
              value={value}
              onChangeText={onChange}
              autoCapitalize="words"
              autoComplete="name"
              textContentType="name"
              returnKeyType="next"
              blurOnSubmit={false}
              onSubmitEditing={() => emailRef.current?.focus()}
              placeholder="Maya Patel"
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
              name="signup-email"
              testID="signup-email-input"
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
              placeholder="you@example.com"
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
              name="signup-password"
              testID="signup-password-input"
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
              placeholder="8+ characters with a letter and number"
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
              name="signup-confirm-password"
              testID="signup-confirm-password-input"
              label={t('auth.confirmPasswordLabel')}
              value={value}
              onChangeText={onChange}
              secureTextEntry
              showPasswordToggle
              autoCapitalize="none"
              autoCorrect={false}
              autoComplete="new-password"
              textContentType="newPassword"
              returnKeyType={accountType === 'parent' ? 'done' : 'next'}
              blurOnSubmit={accountType === 'parent'}
              onSubmitEditing={() => {
                if (accountType === 'parent') {
                  void handleSubmit(onSubmit)();
                } else {
                  roleExtraRef.current?.focus();
                }
              }}
              placeholder="Re-enter your password"
              error={errors.confirmPassword?.message}
            />
          )}
        />

        {accountType === 'teacher' ? (
          <Controller
            control={control}
            name="inviteCode"
            render={({ field: { onChange, value } }) => (
              <GlassInput
                ref={roleExtraRef}
                name="signup-invite-code"
                testID="signup-invite-input"
                label="Center Invite Code"
                value={value ?? ''}
                onChangeText={onChange}
                autoCapitalize="characters"
                autoCorrect={false}
                autoComplete="off"
                textContentType="none"
                returnKeyType="done"
                onSubmitEditing={() => {
                  void handleSubmit(onSubmit)();
                }}
                placeholder="e.g. ST4M9R"
                helperText="Teachers must enter an invite code issued by their center admin."
                error={errors.inviteCode?.message}
              />
            )}
          />
        ) : null}

        {accountType === 'director' ? (
          <Controller
            control={control}
            name="centerName"
            render={({ field: { onChange, value } }) => (
              <GlassInput
                ref={roleExtraRef}
                name="signup-center-name"
                testID="signup-center-input"
                label={t('authFlow.centerNameLabel')}
                value={value ?? ''}
                onChangeText={onChange}
                autoCapitalize="words"
                autoComplete="organization"
                textContentType="organizationName"
                returnKeyType="done"
                onSubmitEditing={() => {
                  void handleSubmit(onSubmit)();
                }}
                placeholder="Sunnybrook Early Learning"
                error={errors.centerName?.message}
              />
            )}
          />
        ) : null}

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
                  testID="signup-terms-switch"
                  accessibilityLabel="Accept Terms of Service and Privacy Policy"
                  value={Boolean(value)}
                  trackColor={{ true: colors.switchTrackTrue, false: colors.switchTrackFalse }}
                  thumbColor={colors.textOnViolet}
                  onValueChange={(next) => onChange(next)}
                />
              </View>
              <LegalLinksRow />
              {errors.acceptTerms?.message ? (
                <Text style={[styles.errText, { color: colors.statusDanger }]}>
                  {errors.acceptTerms.message}
                </Text>
              ) : null}
            </View>
          )}
        />

        {formError ? (
          <Text accessibilityLiveRegion="polite" style={[styles.errText, { color: colors.statusDanger }]}>
            {formError}
          </Text>
        ) : null}

        <GlassButton
          testID="signup-submit-btn"
          label="Create Account"
          loading={isBusy}
          disabled={isBusy || !isOnline}
          onPress={handleSubmit(onSubmit)}
        />

        <View style={styles.dividerRow}>
          <View style={[styles.dividerLine, { backgroundColor: colors.cardBorder }]} />
          <Text style={[styles.dividerText, { color: colors.textMuted }]}>or</Text>
          <View style={[styles.dividerLine, { backgroundColor: colors.cardBorder }]} />
        </View>

        <SocialAuthButtons disabled={isBusy} onError={setFormError} />

        <RawAuthErrorDetailsBox />

        <Pressable
          accessibilityRole="link"
          testID="signup-login-link"
          onPress={() => router.replace('/(auth)/sign-in')}
          style={styles.loginLink}
        >
          <Text style={[styles.loginLinkText, { color: colors.brandPrimaryText }]}>
            Already have an account? Log In
          </Text>
        </Pressable>
      </GlassCard>

      <AuthDebugPanel />
    </AuthScaffold>
  );
}

const styles = StyleSheet.create({
  card: {
    gap: 14,
  },
  fieldGroup: {
    gap: 8,
  },
  label: {
    fontFamily: FontFamilies.semibold,
    fontSize: 13,
    paddingHorizontal: 4,
  },
  chipRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
  },
  hintText: {
    fontFamily: FontFamilies.regular,
    fontSize: 12,
    paddingHorizontal: 4,
  },
  termsBlock: {
    gap: 6,
  },
  switchRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 12,
  },
  termsText: {
    flex: 1,
    fontFamily: FontFamilies.medium,
    fontSize: 13,
    lineHeight: 18,
  },
  errText: {
    fontFamily: FontFamilies.medium,
    fontSize: 13,
    lineHeight: 19,
  },
  dividerRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
  },
  dividerLine: {
    flex: 1,
    height: StyleSheet.hairlineWidth,
  },
  dividerText: {
    fontFamily: FontFamilies.medium,
    fontSize: 12,
  },
  loginLink: {
    alignItems: 'center',
    justifyContent: 'center',
    minHeight: 40,
  },
  loginLinkText: {
    fontFamily: FontFamilies.semibold,
    fontSize: 14,
  },
});
