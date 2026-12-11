import { zodResolver } from '@hookform/resolvers/zod';
import * as AppleAuthentication from 'expo-apple-authentication';
import { router } from 'expo-router';
import { KeyRound, Mail, ShieldCheck } from 'lucide-react-native';
import React, { useRef, useState } from 'react';
import { Controller, useForm } from 'react-hook-form';
import { useTranslation } from 'react-i18next';
import { Platform, Pressable, StyleSheet, Text, View } from 'react-native';
import type { z } from 'zod';

import { AuthScaffold } from '@/components/auth/AuthScaffold';
import {
  CloudChip,
  CloudSegmentedTabs,
  FontFamilies,
  GlassButton,
  GlassCard,
  GlassInput,
  type GlassInputHandle,
  Radii,
  useTheme,
} from '@/design-system';
import { authService } from '@/lib/auth/authService';
import { navigatePostAuth } from '@/lib/auth/navigation';
import { mapAuthError, signInSchema } from '@/lib/auth/validation';
import { haptics } from '@/lib/haptics';
import { isSupabaseConfigured } from '@/lib/supabase';
import type { UserRole } from '@/lib/types/domain';
import { useAppStore } from '@/stores/appStore';
import { useAuthStore } from '@/stores/authStore';

type SignInForm = z.infer<typeof signInSchema>;

const ROLE_EMAILS: Record<UserRole, string> = {
  parent: 'parent@demo.tinyos',
  teacher: 'teacher@demo.tinyos',
  director: 'admin@demo.tinyos',
};

export default function SignInScreen() {
  const { t } = useTranslation();
  const { colors, isDark } = useTheme();
  const isOnline = useAppStore((s) => s.isOnline);
  const signInWithPassword = useAuthStore((s) => s.signInWithPassword);
  const signInWithOAuth = useAuthStore((s) => s.signInWithOAuth);

  const emailInputRef = useRef<GlassInputHandle>(null);
  const passwordInputRef = useRef<GlassInputHandle>(null);
  const otpInputRef = useRef<GlassInputHandle>(null);
  const [selectedRole, setSelectedRole] = useState<UserRole>('parent');
  const [authMode, setAuthMode] = useState<'password' | 'otp'>('password');
  const [otpCode, setOtpCode] = useState('');
  const [magicSentTo, setMagicSentTo] = useState<string | null>(null);
  const [formError, setFormError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);

  const {
    control,
    handleSubmit,
    getValues,
    setValue,
    formState: { errors },
  } = useForm<SignInForm>({
    resolver: zodResolver(signInSchema),
    defaultValues: { email: '', password: '' },
  });

  const completeDemoMagicSignIn = async (email: string) => {
    setFormError(null);
    setLoading(true);
    try {
      const result = await signInWithPassword(email, 'TinyOsDemo123!');
      if (!result.ok) {
        haptics.error();
        setFormError(result.error);
        return;
      }
      haptics.success();
      if (result.next === 'role_picker') {
        router.replace('/(auth)/role-picker');
      } else {
        const role = useAuthStore.getState().activeMembership?.role;
        if (!role) {
          setFormError('No active workspace role is assigned to this account.');
          return;
        }
        navigatePostAuth(role);
      }
    } finally {
      setLoading(false);
    }
  };

  const onPasswordSignIn = async (data: SignInForm) => {
    setFormError(null);
    setMagicSentTo(null);
    setLoading(true);
    try {
      const result = await signInWithPassword(data.email, data.password);
      if (!result.ok) {
        haptics.error();
        setFormError(result.error);
        return;
      }
      haptics.success();
      if (result.next === 'verify_email') {
        router.replace('/(auth)/verify-email');
      } else if (result.next === 'mfa_required') {
        router.replace('/(auth)/mfa-verify');
      } else if (result.next === 'role_picker') {
        router.replace('/(auth)/role-picker');
      } else {
        const role = useAuthStore.getState().activeMembership?.role;
        if (!role) {
          setFormError('No active workspace role is assigned to this account.');
          return;
        }
        navigatePostAuth(role);
      }
    } finally {
      setLoading(false);
    }
  };

  const onMagicLink = async () => {
    setFormError(null);
    const email = getValues('email').trim();
    if (!email || !email.includes('@')) {
      haptics.error();
      setFormError('Enter a valid email address first to receive your one-time code.');
      return;
    }
    if (!isOnline) {
      haptics.error();
      setFormError(t('authFlow.offlineAuthNotice'));
      return;
    }
    setLoading(true);
    try {
      await authService.sendMagicLink(email);
      haptics.success();
      setMagicSentTo(email);
    } catch (err) {
      haptics.error();
      setFormError(mapAuthError(err, isOnline));
    } finally {
      setLoading(false);
    }
  };

  const onVerifyOtpDemo = async () => {
    const email = magicSentTo ?? getValues('email').trim();
    if (otpCode.trim().length < 4) {
      setFormError('Enter the 6-digit code sent to your inbox (or tap Open Sandbox).');
      return;
    }
    await completeDemoMagicSignIn(email || ROLE_EMAILS[selectedRole]);
  };

  const onOAuth = async (provider: 'apple' | 'google') => {
    setFormError(null);
    setLoading(true);
    try {
      const result = await signInWithOAuth(provider);
      if (!result.ok) {
        haptics.error();
        setFormError(result.error);
        return;
      }
      haptics.success();
      const role = useAuthStore.getState().activeMembership?.role;
      if (!role) {
        setFormError('No active workspace role is assigned to this account.');
        return;
      }
      navigatePostAuth(role);
    } finally {
      setLoading(false);
    }
  };

  const selectRolePrefill = (role: UserRole) => {
    setSelectedRole(role);
    setFormError(null);
    if (__DEV__ || !isSupabaseConfigured) {
      setValue('email', ROLE_EMAILS[role]);
      setValue('password', 'TinyOsDemo123!');
    }
  };

  return (
    <AuthScaffold title={t('auth.signIn')} subtitle="Sign in to access your TinyOs workspace">
      {/* Dev/sandbox quick account prefill */}
      {__DEV__ || !isSupabaseConfigured ? (
        <View style={styles.roleChips}>
          <CloudChip
            label="Parent"
            selected={selectedRole === 'parent'}
            onPress={() => selectRolePrefill('parent')}
          />
          <CloudChip
            label="Teacher"
            selected={selectedRole === 'teacher'}
            onPress={() => selectRolePrefill('teacher')}
          />
          <CloudChip
            label="Application Owner"
            selected={selectedRole === 'director'}
            tone="blush"
            onPress={() => selectRolePrefill('director')}
          />
        </View>
      ) : null}

      <GlassCard elevated style={styles.card}>
        <CloudSegmentedTabs
          items={[
            { key: 'password', label: 'Password' },
            { key: 'otp', label: 'OTP / Magic Code' },
          ]}
          value={authMode}
          onChange={(next) => {
            setAuthMode(next);
            setFormError(null);
          }}
        />

        <Controller
          control={control}
          name="email"
          render={({ field: { onChange, value } }) => (
            <GlassInput
              ref={emailInputRef}
              name="signin-email"
              testID="signin-email-input"
              label={t('auth.emailLabel')}
              value={value}
              onChangeText={onChange}
              keyboardType="email-address"
              autoCapitalize="none"
              autoCorrect={false}
              autoComplete="email"
              textContentType="emailAddress"
              returnKeyType={authMode === 'password' ? 'next' : 'send'}
              blurOnSubmit={false}
              onSubmitEditing={() => {
                if (authMode === 'password') {
                  passwordInputRef.current?.focus();
                } else {
                  void onMagicLink();
                }
              }}
              placeholder={ROLE_EMAILS[selectedRole]}
              error={errors.email?.message}
            />
          )}
        />

        {authMode === 'password' ? (
          <>
            <Controller
              control={control}
              name="password"
              render={({ field: { onChange, value } }) => (
                <GlassInput
                  ref={passwordInputRef}
                  name="signin-password"
                  testID="signin-password-input"
                  label={t('auth.passwordLabel')}
                  value={value}
                  onChangeText={onChange}
                  secureTextEntry
                  showPasswordToggle
                  autoCapitalize="none"
                  autoCorrect={false}
                  autoComplete="password"
                  textContentType="password"
                  returnKeyType="done"
                  onSubmitEditing={() => {
                    void handleSubmit(onPasswordSignIn)();
                  }}
                  placeholder="Enter your password"
                  error={errors.password?.message}
                />
              )}
            />

            <Pressable
              testID="signin-forgot-link"
              accessibilityRole="button"
              onPress={() => router.push('/(auth)/forgot-password')}
              style={styles.forgotLink}
            >
              <Text style={[styles.forgotText, { color: colors.linkText }]}>
                {t('authFlow.forgotPassword')}
              </Text>
            </Pressable>
          </>
        ) : (
          <View style={styles.otpWrap}>
            {magicSentTo ? (
              <GlassInput
                ref={otpInputRef}
                name="signin-otp"
                label="6-Digit One-Time Code"
                value={otpCode}
                onChangeText={setOtpCode}
                keyboardType="number-pad"
                autoCapitalize="none"
                autoCorrect={false}
                autoComplete="one-time-code"
                textContentType="oneTimeCode"
                maxLength={6}
                placeholder="Enter 6-digit code"
                returnKeyType="done"
                onSubmitEditing={onVerifyOtpDemo}
              />
            ) : (
              <Text style={[styles.otpHint, { color: colors.textSecondary }]}>
                We will email a password-free login link & 6-digit code to verify your session.
              </Text>
            )}
          </View>
        )}

        {formError ? (
          <View
            accessibilityLiveRegion="polite"
            style={[
              styles.errorBanner,
              { backgroundColor: colors.surfaceTintedBlush, borderColor: colors.brandPinkText },
            ]}
          >
            <Text style={[styles.errorBannerText, { color: colors.tintedBlushText }]}>
              {formError}
            </Text>
          </View>
        ) : null}

        {authMode === 'password' ? (
          <GlassButton
            testID="signin-submit-btn"
            label={t('auth.signIn')}
            loading={loading}
            onPress={handleSubmit(onPasswordSignIn)}
          />
        ) : magicSentTo ? (
          <GlassButton
            label="Verify OTP Code"
            loading={loading}
            icon={<KeyRound size={16} color={colors.textOnViolet} />}
            onPress={onVerifyOtpDemo}
          />
        ) : null}

        <GlassButton
          testID="signin-magic-btn"
          label={authMode === 'otp' && magicSentTo ? 'Resend One-Time Code' : t('auth.magicLink')}
          variant={authMode === 'otp' && !magicSentTo ? 'primary' : 'secondary'}
          disabled={loading}
          icon={
            <Mail
              size={16}
              color={
                authMode === 'otp' && !magicSentTo ? colors.textOnViolet : colors.textPrimary
              }
            />
          }
          onPress={onMagicLink}
        />

        {magicSentTo ? (
          <View style={styles.magicBox}>
            <View style={styles.magicBanner}>
              <ShieldCheck size={16} color={colors.brandPrimaryText} />
              <Text style={[styles.magicText, { color: colors.textPrimary }]}>
                {t('auth.magicLinkSent', { email: magicSentTo })}
              </Text>
            </View>
            {!isSupabaseConfigured ? (
              <GlassButton
                testID="signin-demo-magic-open-btn"
                label="Open Magic Link (Sandbox)"
                variant="blush"
                disabled={loading}
                onPress={() => completeDemoMagicSignIn(magicSentTo)}
              />
            ) : null}
          </View>
        ) : null}
      </GlassCard>

      <View style={styles.oauthCol}>
        {Platform.OS === 'ios' ? (
          <AppleAuthentication.AppleAuthenticationButton
            buttonType={AppleAuthentication.AppleAuthenticationButtonType.CONTINUE}
            buttonStyle={
              isDark
                ? AppleAuthentication.AppleAuthenticationButtonStyle.WHITE
                : AppleAuthentication.AppleAuthenticationButtonStyle.BLACK
            }
            cornerRadius={Radii.pill}
            style={styles.appleBtn}
            onPress={() => onOAuth('apple')}
          />
        ) : null}

        <GlassButton
          testID="signin-google-btn"
          label={t('auth.googleSignIn')}
          variant="ghost"
          disabled={loading}
          onPress={() => onOAuth('google')}
        />
      </View>
    </AuthScaffold>
  );
}

const styles = StyleSheet.create({
  roleChips: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  card: { gap: 14 },
  forgotLink: {
    alignSelf: 'flex-end',
    minHeight: 44,
    justifyContent: 'center',
    paddingHorizontal: 4,
  },
  forgotText: { fontFamily: FontFamilies.semibold, fontSize: 13 },
  otpWrap: { gap: 8 },
  otpHint: { fontFamily: FontFamilies.regular, fontSize: 13, lineHeight: 20 },
  errorBanner: {
    borderRadius: 14,
    borderWidth: 1,
    paddingHorizontal: 14,
    paddingVertical: 10,
  },
  errorBannerText: { fontFamily: FontFamilies.semibold, fontSize: 13 },
  magicBox: { gap: 10, paddingTop: 4 },
  magicBanner: { flexDirection: 'row', alignItems: 'center', gap: 8, paddingTop: 4 },
  magicText: { flex: 1, fontFamily: FontFamilies.medium, fontSize: 13 },
  oauthCol: { gap: 10 },
  appleBtn: { height: 50, width: '100%' },
});
