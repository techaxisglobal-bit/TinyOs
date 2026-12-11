import { zodResolver } from '@hookform/resolvers/zod';
import { router } from 'expo-router';
import { CheckCircle2, Mail } from 'lucide-react-native';
import React, { useRef, useState } from 'react';
import { Controller, useForm } from 'react-hook-form';
import { useTranslation } from 'react-i18next';
import { StyleSheet, Text, View } from 'react-native';
import type { z } from 'zod';

import { AuthScaffold } from '@/components/auth/AuthScaffold';
import { FontFamilies, GlassButton, GlassCard, GlassInput, type GlassInputHandle, useTheme } from '@/design-system';
import { authService } from '@/lib/auth/authService';
import { isSupabaseConfigured } from '@/lib/supabase';
import { mapAuthError, forgotPasswordSchema } from '@/lib/auth/validation';
import { haptics } from '@/lib/haptics';
import { useAppStore } from '@/stores/appStore';

type ForgotForm = z.infer<typeof forgotPasswordSchema>;

export default function ForgotPasswordScreen() {
  const { t } = useTranslation();
  const { colors } = useTheme();
  const isOnline = useAppStore((s) => s.isOnline);
  const [sentEmail, setSentEmail] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const emailRef = useRef<GlassInputHandle>(null);

  const {
    control,
    handleSubmit,
    formState: { errors },
  } = useForm<ForgotForm>({
    resolver: zodResolver(forgotPasswordSchema),
    defaultValues: { email: '' },
  });

  const onSubmit = async (data: ForgotForm) => {
    setErrorMsg(null);
    if (!isOnline) {
      haptics.error();
      setErrorMsg(t('authFlow.offlineAuthNotice'));
      return;
    }
    setLoading(true);
    try {
      await authService.requestPasswordReset(data.email);
      haptics.success();
      setSentEmail(data.email);
    } catch (err) {
      haptics.error();
      setErrorMsg(mapAuthError(err, isOnline));
    } finally {
      setLoading(false);
    }
  };

  if (sentEmail) {
    return (
      <AuthScaffold title={t('authFlow.resetSentTitle')} subtitle="Check your email inbox">
        <GlassCard elevated style={styles.card}>
          <View style={[styles.iconCircle, { backgroundColor: colors.surfaceTintedLavender }]}>
            <CheckCircle2 size={28} color={colors.brandPrimaryText} />
          </View>
          <Text style={[styles.body, { color: colors.textPrimary }]}>
            If an account matches {sentEmail}, we sent a calm one-tap link to reset your password.
          </Text>
          <GlassButton
            testID="forgot-back-signin-btn"
            label="Back to Sign In"
            onPress={() => router.replace('/(auth)/sign-in')}
          />
          {__DEV__ || !isSupabaseConfigured ? (
            <GlassButton
              testID="forgot-dev-reset-btn"
              label="Open Reset Screen"
              variant="glass"
              onPress={() => router.replace('/(auth)/reset-password')}
            />
          ) : null}
        </GlassCard>
      </AuthScaffold>
    );
  }

  return (
    <AuthScaffold title={t('authFlow.forgotTitle')} subtitle={t('authFlow.forgotSub')}>
      <GlassCard elevated style={styles.card}>
        <Controller
          control={control}
          name="email"
          render={({ field: { onChange, value } }) => (
            <GlassInput
              ref={emailRef}
              name="forgot-email"
              testID="forgot-email-input"
              label={t('auth.emailLabel')}
              value={value}
              onChangeText={onChange}
              keyboardType="email-address"
              autoCapitalize="none"
              autoCorrect={false}
              autoComplete="email"
              textContentType="emailAddress"
              returnKeyType="send"
              onSubmitEditing={() => {
                void handleSubmit(onSubmit)();
              }}
              placeholder="you@example.com"
              error={errors.email?.message ?? errorMsg ?? undefined}
            />
          )}
        />
        <GlassButton
          testID="forgot-submit-btn"
          label="Send Reset Link"
          loading={loading}
          icon={<Mail size={16} color={colors.textOnViolet} />}
          onPress={handleSubmit(onSubmit)}
        />
      </GlassCard>
    </AuthScaffold>
  );
}

const styles = StyleSheet.create({
  card: { gap: 14 },
  iconCircle: {
    width: 56,
    height: 56,
    borderRadius: 28,
    alignItems: 'center',
    justifyContent: 'center',
  },
  body: { fontFamily: FontFamilies.regular, fontSize: 15, lineHeight: 22 },
});

