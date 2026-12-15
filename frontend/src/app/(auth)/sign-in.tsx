import { zodResolver } from '@hookform/resolvers/zod';
import { router } from 'expo-router';
import React, { useRef, useState } from 'react';
import { Controller, useForm } from 'react-hook-form';
import { useTranslation } from 'react-i18next';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import type { z } from 'zod';

import { AuthDebugPanel, RawAuthErrorDetailsBox } from '@/components/auth/AuthDebugPanel';
import { AuthScaffold } from '@/components/auth/AuthScaffold';
import { SocialAuthButtons } from '@/components/auth/SocialAuthButtons';
import {
  FontFamilies,
  GlassButton,
  GlassCard,
  GlassInput,
  type GlassInputHandle,
  useTheme,
} from '@/design-system';
import { useAuth } from '@/hooks/useAuth';
import { navigatePostAuth } from '@/lib/auth/navigation';
import { signInSchema } from '@/lib/auth/validation';
import { haptics } from '@/lib/haptics';
import { useAppStore } from '@/stores/appStore';
import { type AuthStatus, useAuthStore } from '@/stores/authStore';

type SignInForm = z.infer<typeof signInSchema>;

export default function SignInScreen() {
  const { t } = useTranslation();
  const { colors } = useTheme();
  const isOnline = useAppStore((s) => s.isOnline);
  const { signInWithEmail, loading: authLoading } = useAuth();

  const [formError, setFormError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const isBusy = submitting || authLoading;

  const emailRef = useRef<GlassInputHandle>(null);
  const passwordRef = useRef<GlassInputHandle>(null);

  const {
    control,
    handleSubmit,
    formState: { errors },
  } = useForm<SignInForm>({
    resolver: zodResolver(signInSchema),
    defaultValues: { email: '', password: '' },
  });

  const routeAfterAuth = (next: AuthStatus) => {
    if (next === 'verify_email') {
      router.replace('/(auth)/verify-email');
    } else if (next === 'complete_profile') {
      router.replace('/(auth)/complete-profile');
    } else if (next === 'mfa_required') {
      router.replace('/(auth)/mfa-verify');
    } else if (next === 'role_picker') {
      router.replace('/(auth)/role-picker');
    } else {
      const role = useAuthStore.getState().activeMembership?.role;
      if (role) {
        navigatePostAuth(role);
      } else {
        router.replace('/(auth)/complete-profile');
      }
    }
  };

  const onSubmit = async (data: SignInForm) => {
    if (isBusy) return;
    setFormError(null);
    setSubmitting(true);
    try {
      const res = await signInWithEmail(data.email, data.password);
      if (!res.ok) {
        haptics.error();
        setFormError(res.error);
        return;
      }
      haptics.success();
      routeAfterAuth(res.next);
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <AuthScaffold title="Welcome back" subtitle="Log in to your TinyOs family or classroom account.">
      <GlassCard elevated style={styles.card}>
        <Controller
          control={control}
          name="email"
          render={({ field: { onChange, value } }) => (
            <GlassInput
              ref={emailRef}
              name="signin-email"
              testID="signin-email-input"
              label={t('auth.emailLabel')}
              value={value}
              onChangeText={(next) => {
                setFormError(null);
                onChange(next);
              }}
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
              name="signin-password"
              testID="signin-password-input"
              label={t('auth.passwordLabel')}
              value={value}
              onChangeText={(next) => {
                setFormError(null);
                onChange(next);
              }}
              secureTextEntry
              showPasswordToggle
              autoCapitalize="none"
              autoCorrect={false}
              autoComplete="password"
              textContentType="password"
              returnKeyType="done"
              onSubmitEditing={() => {
                void handleSubmit(onSubmit)();
              }}
              placeholder="Enter your password"
              error={errors.password?.message}
            />
          )}
        />

        <View style={styles.linksRow}>
          <Pressable
            accessibilityRole="link"
            testID="signin-forgot-link"
            onPress={() => router.push('/(auth)/forgot-password')}
            style={styles.linkHit}
          >
            <Text style={[styles.linkText, { color: colors.brandPrimaryText }]}>
              {t('authFlow.forgotPassword')}
            </Text>
          </Pressable>
          <Pressable
            accessibilityRole="link"
            testID="signin-signup-link"
            onPress={() => router.push('/(auth)/sign-up')}
            style={styles.linkHit}
          >
            <Text style={[styles.linkText, { color: colors.brandPrimaryText }]}>
              Create account
            </Text>
          </Pressable>
        </View>

        {formError ? (
          <View style={styles.errorWrap}>
            <Text accessibilityLiveRegion="polite" style={[styles.errText, { color: colors.statusDanger }]}>
              {formError}
            </Text>
            <RawAuthErrorDetailsBox />
          </View>
        ) : null}

        <GlassButton
          testID="signin-submit-btn"
          label="Log In"
          loading={isBusy}
          disabled={isBusy || !isOnline}
          onPress={handleSubmit(onSubmit)}
        />

        <View style={styles.dividerRow}>
          <View style={[styles.dividerLine, { backgroundColor: colors.cardBorder }]} />
          <Text style={[styles.dividerText, { color: colors.textMuted }]}>or</Text>
          <View style={[styles.dividerLine, { backgroundColor: colors.cardBorder }]} />
        </View>

        <SocialAuthButtons
          disabled={isBusy}
          onError={setFormError}
          onSuccessNext={routeAfterAuth}
        />
      </GlassCard>

      <GlassButton
        testID="signin-invite-btn"
        label={t('auth.redeemInvite')}
        variant="ghost"
        onPress={() => router.push('/(auth)/invite')}
      />

      <AuthDebugPanel />
    </AuthScaffold>
  );
}

const styles = StyleSheet.create({
  card: {
    gap: 14,
  },
  linksRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    flexWrap: 'wrap',
    gap: 8,
  },
  linkHit: {
    minHeight: 36,
    justifyContent: 'center',
  },
  linkText: {
    fontFamily: FontFamilies.semibold,
    fontSize: 13,
  },
  errText: {
    fontFamily: FontFamilies.medium,
    fontSize: 13,
    lineHeight: 19,
  },
  errorWrap: {
    gap: 8,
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
});
