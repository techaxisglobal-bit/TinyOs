import { zodResolver } from '@hookform/resolvers/zod';
import * as AppleAuthentication from 'expo-apple-authentication';
import { router } from 'expo-router';
import { Mail, ShieldCheck } from 'lucide-react-native';
import React, { type ComponentRef, useRef, useState } from 'react';
import { Controller, useForm } from 'react-hook-form';
import { useTranslation } from 'react-i18next';
import { Platform, Pressable, StyleSheet, Text, TextInput, View } from 'react-native';

import { AuthScaffold } from '@/components/auth/AuthScaffold';
import { Accents, FontFamilies, GlassButton, GlassCard, GlassInput, Radii, useTinyTheme } from '@/design-system';
import { authService } from '@/lib/auth/authService';
import { navigatePostAuth } from '@/lib/auth/navigation';
import { mapAuthError, signInSchema } from '@/lib/auth/validation';
import { haptics } from '@/lib/haptics';
import { isSupabaseConfigured } from '@/lib/supabase';
import { useAppStore } from '@/stores/appStore';
import { useAuthStore } from '@/stores/authStore';
import type { z } from 'zod';

type SignInForm = z.infer<typeof signInSchema>;

export default function SignInScreen() {
  const { t } = useTranslation();
  const { tokens } = useTinyTheme();
  const isOnline = useAppStore((s) => s.isOnline);
  const signInWithPassword = useAuthStore((s) => s.signInWithPassword);
  const signInWithOAuth = useAuthStore((s) => s.signInWithOAuth);

  const passwordInputRef = useRef<ComponentRef<typeof TextInput>>(null);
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
        const role = useAuthStore.getState().activeMembership?.role ?? 'parent';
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
        const role = useAuthStore.getState().activeMembership?.role ?? 'parent';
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
      setFormError('Enter a valid email address first to receive a magic link.');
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
      const role = useAuthStore.getState().activeMembership?.role ?? 'parent';
      navigatePostAuth(role);
    } finally {
      setLoading(false);
    }
  };

  return (
    <AuthScaffold title={t('auth.signIn')} subtitle="Welcome back to your center">
      <GlassCard elevated style={styles.card}>
        <Controller
          control={control}
          name="email"
          render={({ field: { onChange, value } }) => (
            <GlassInput
              testID="signin-email-input"
              label={t('auth.emailLabel')}
              value={value}
              onChangeText={onChange}
              keyboardType="email-address"
              autoCapitalize="none"
              autoCorrect={false}
              autoComplete="email"
              returnKeyType="next"
              onSubmitEditing={() => passwordInputRef.current?.focus()}
              placeholder="you@center.org"
              error={errors.email?.message}
            />
          )}
        />

        <Controller
          control={control}
          name="password"
          render={({ field: { onChange, value } }) => (
            <GlassInput
              ref={passwordInputRef}
              testID="signin-password-input"
              label={t('auth.passwordLabel')}
              value={value}
              onChangeText={onChange}
              secureTextEntry
              showPasswordToggle
              autoComplete="password"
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
          <Text style={[styles.forgotText, { color: Accents.aqua }]}>
            {t('authFlow.forgotPassword')}
          </Text>
        </Pressable>

        {formError ? (
          <View
            accessibilityLiveRegion="polite"
            style={[styles.errorBanner, { backgroundColor: 'rgba(220, 38, 38, 0.14)', borderColor: Accents.danger }]}
          >
            <Text style={styles.errorBannerText}>{formError}</Text>
          </View>
        ) : null}

        <GlassButton
          testID="signin-submit-btn"
          label={t('auth.signIn')}
          loading={loading}
          onPress={handleSubmit(onPasswordSignIn)}
        />

        <GlassButton
          testID="signin-magic-btn"
          label={t('auth.magicLink')}
          variant="glass"
          disabled={loading}
          icon={<Mail size={16} color={tokens.textPrimary} />}
          onPress={onMagicLink}
        />

        {magicSentTo ? (
          <View style={styles.magicBox}>
            <View style={styles.magicBanner}>
              <ShieldCheck size={16} color={Accents.mint} />
              <Text style={[styles.magicText, { color: tokens.textPrimary }]}>
                {t('auth.magicLinkSent', { email: magicSentTo })}
              </Text>
            </View>
            {!isSupabaseConfigured ? (
              <GlassButton
                testID="signin-demo-magic-open-btn"
                label="Open Magic Link (Sandbox)"
                variant="aqua"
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
            buttonStyle={AppleAuthentication.AppleAuthenticationButtonStyle.BLACK}
            cornerRadius={Radii.pill}
            style={styles.appleBtn}
            onPress={() => onOAuth('apple')}
          />
        ) : null}

        <GlassButton
          testID="signin-google-btn"
          label={t('auth.googleSignIn')}
          variant="glass"
          disabled={loading}
          onPress={() => onOAuth('google')}
        />
      </View>

      {__DEV__ || !isSupabaseConfigured ? (
        <GlassCard style={styles.devCard}>
          <Text style={[styles.devTitle, { color: tokens.textMuted }]}>
            Quick Demo Sign-In (Sandbox)
          </Text>
          <View style={styles.devRow}>
            {[
              { label: 'Admin', email: 'admin@demo.tinyos' },
              { label: 'Teacher', email: 'teacher@demo.tinyos' },
              { label: 'Parent', email: 'parent@demo.tinyos' },
              { label: 'Dual Role', email: 'dual@demo.tinyos' },
            ].map((item) => (
              <Pressable
                key={item.email}
                accessibilityRole="button"
                onPress={() => {
                  setValue('email', item.email);
                  setValue('password', 'TinyOsDemo123!');
                }}
                style={[styles.devChip, { backgroundColor: tokens.glassFill, borderColor: tokens.specularStart }]}
              >
                <Text style={[styles.devChipText, { color: tokens.textPrimary }]}>{item.label}</Text>
              </Pressable>
            ))}
          </View>
        </GlassCard>
      ) : null}
    </AuthScaffold>
  );
}

const styles = StyleSheet.create({
  card: { gap: 14 },
  forgotLink: {
    alignSelf: 'flex-end',
    minHeight: 44,
    justifyContent: 'center',
    paddingHorizontal: 4,
  },
  forgotText: { fontFamily: FontFamilies.semibold, fontSize: 13 },
  errorBanner: {
    borderRadius: 14,
    borderWidth: 1,
    paddingHorizontal: 14,
    paddingVertical: 10,
  },
  errorBannerText: { color: Accents.danger, fontFamily: FontFamilies.medium, fontSize: 13 },
  magicBox: { gap: 10, paddingTop: 4 },
  magicBanner: { flexDirection: 'row', alignItems: 'center', gap: 8, paddingTop: 4 },
  magicText: { flex: 1, fontFamily: FontFamilies.medium, fontSize: 13 },
  oauthCol: { gap: 10 },
  appleBtn: { height: 50, width: '100%' },
  devCard: { gap: 8, marginTop: 4 },
  devTitle: { fontFamily: FontFamilies.medium, fontSize: 12 },
  devRow: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  devChip: {
    minHeight: 44,
    paddingHorizontal: 14,
    borderRadius: Radii.pill,
    borderWidth: 1,
    justifyContent: 'center',
  },
  devChipText: { fontFamily: FontFamilies.semibold, fontSize: 12 },
});
