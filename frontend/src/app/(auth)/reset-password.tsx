import { zodResolver } from '@hookform/resolvers/zod';
import { router } from 'expo-router';
import { CheckCircle2 } from 'lucide-react-native';
import React, { useRef, useState } from 'react';
import { Controller, useForm, useWatch } from 'react-hook-form';
import { useTranslation } from 'react-i18next';
import { StyleSheet, Text, View } from 'react-native';
import type { z } from 'zod';

import { AuthDebugPanel, RawAuthErrorDetailsBox } from '@/components/auth/AuthDebugPanel';
import { AuthScaffold } from '@/components/auth/AuthScaffold';
import { PasswordStrengthMeter } from '@/components/auth/PasswordStrengthMeter';
import { FontFamilies, GlassButton, GlassCard, GlassInput, type GlassInputHandle, useTheme } from '@/design-system';
import { useAuth } from '@/hooks/useAuth';
import { resetPasswordSchema } from '@/lib/auth/validation';
import { haptics } from '@/lib/haptics';
import { useAppStore } from '@/stores/appStore';
import { useAuthStore } from '@/stores/authStore';

type ResetForm = z.infer<typeof resetPasswordSchema>;

export default function ResetPasswordScreen() {
  const { t } = useTranslation();
  const { colors } = useTheme();
  const { updatePassword, loading: authLoading } = useAuth();
  const isOnline = useAppStore((s) => s.isOnline);
  const authDeepLinkError = useAuthStore((s) => s.authDeepLinkError);
  const [done, setDone] = useState(false);
  const [loading, setLoading] = useState(false);
  const [errMsg, setErrMsg] = useState<string | null>(null);
  const passwordRef = useRef<GlassInputHandle>(null);
  const confirmPasswordRef = useRef<GlassInputHandle>(null);
  const isBusy = loading || authLoading;
  const displayError = errMsg ?? authDeepLinkError;

  const {
    control,
    handleSubmit,
    formState: { errors },
  } = useForm<ResetForm>({
    resolver: zodResolver(resetPasswordSchema),
    defaultValues: { password: '', confirmPassword: '' },
  });
  const passwordVal = useWatch({ control, name: 'password', defaultValue: '' });

  const onSubmit = async (data: ResetForm) => {
    if (isBusy) return;
    setErrMsg(null);
    setLoading(true);
    try {
      const res = await updatePassword(data.password);
      if (!res.ok) {
        haptics.error();
        setErrMsg(res.error ?? 'Could not update your password right now.');
        return;
      }
      haptics.success();
      setDone(true);
    } finally {
      setLoading(false);
    }
  };

  if (done) {
    return (
      <AuthScaffold title="Password updated" subtitle="You are ready to sign in" showBack={false}>
        <GlassCard elevated style={styles.card}>
          <View style={[styles.iconCircle, { backgroundColor: colors.surfaceTintedLavender }]}>
            <CheckCircle2 size={28} color={colors.brandPrimaryText} />
          </View>
          <Text style={[styles.body, { color: colors.textPrimary }]}>
            Your new password is saved cleanly.
          </Text>
          <GlassButton
            testID="reset-done-signin-btn"
            label={t('auth.signIn')}
            onPress={() => router.replace('/(auth)/sign-in')}
          />
        </GlassCard>
      </AuthScaffold>
    );
  }

  return (
    <AuthScaffold title={t('authFlow.resetPasswordTitle')} subtitle="Create a calm, memorable new password">
      <GlassCard elevated style={styles.card}>
        <Controller
          control={control}
          name="password"
          render={({ field: { onChange, value } }) => (
            <GlassInput
              ref={passwordRef}
              name="reset-password"
              testID="reset-password-input"
              label="New Password"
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
              placeholder="At least 8 characters with a number"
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
              name="reset-confirm-password"
              testID="reset-confirm-input"
              label="Confirm Password"
              value={value}
              onChangeText={onChange}
              secureTextEntry
              showPasswordToggle
              autoCapitalize="none"
              autoCorrect={false}
              autoComplete="new-password"
              textContentType="newPassword"
              returnKeyType="done"
              onSubmitEditing={() => {
                void handleSubmit(onSubmit)();
              }}
              placeholder="Re-enter your password"
              error={errors.confirmPassword?.message ?? displayError ?? undefined}
            />
          )}
        />

        {displayError ? <RawAuthErrorDetailsBox /> : null}

        <GlassButton
          testID="reset-submit-btn"
          label="Save New Password"
          loading={isBusy}
          disabled={isBusy || !isOnline}
          onPress={handleSubmit(onSubmit)}
        />

        {displayError ? (
          <GlassButton
            testID="reset-request-new-btn"
            label="Request New Reset Code"
            variant="ghost"
            disabled={isBusy}
            onPress={() => router.replace('/(auth)/forgot-password')}
          />
        ) : null}
      </GlassCard>

      <AuthDebugPanel />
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

