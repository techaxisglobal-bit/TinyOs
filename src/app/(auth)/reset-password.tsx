import { zodResolver } from '@hookform/resolvers/zod';
import { router } from 'expo-router';
import { CheckCircle2 } from 'lucide-react-native';
import React, { useState } from 'react';
import { Controller, useForm } from 'react-hook-form';
import { useTranslation } from 'react-i18next';
import { StyleSheet, Text, View } from 'react-native';
import type { z } from 'zod';

import { AuthScaffold } from '@/components/auth/AuthScaffold';
import { PasswordStrengthMeter } from '@/components/auth/PasswordStrengthMeter';
import { Accents, FontFamilies, GlassButton, GlassCard, GlassInput, useTinyTheme } from '@/design-system';
import { authService } from '@/lib/auth/authService';
import { mapAuthError, resetPasswordSchema } from '@/lib/auth/validation';
import { haptics } from '@/lib/haptics';
import { useAppStore } from '@/stores/appStore';

type ResetForm = z.infer<typeof resetPasswordSchema>;

export default function ResetPasswordScreen() {
  const { t } = useTranslation();
  const { tokens } = useTinyTheme();
  const isOnline = useAppStore((s) => s.isOnline);
  const [done, setDone] = useState(false);
  const [loading, setLoading] = useState(false);
  const [errMsg, setErrMsg] = useState<string | null>(null);
  const [passwordVal, setPasswordVal] = useState('');

  const {
    control,
    handleSubmit,
    formState: { errors },
  } = useForm<ResetForm>({
    resolver: zodResolver(resetPasswordSchema),
    defaultValues: { password: '', confirmPassword: '' },
  });

  const onSubmit = async (data: ResetForm) => {
    setErrMsg(null);
    setLoading(true);
    try {
      await authService.updatePassword(data.password);
      haptics.success();
      setDone(true);
    } catch (err) {
      haptics.error();
      setErrMsg(mapAuthError(err, isOnline));
    } finally {
      setLoading(false);
    }
  };

  if (done) {
    return (
      <AuthScaffold title="Password updated" subtitle="You are ready to sign in" showBack={false}>
        <GlassCard elevated style={styles.card}>
          <View style={[styles.iconCircle, { backgroundColor: Accents.mintSoft }]}>
            <CheckCircle2 size={28} color={Accents.mint} />
          </View>
          <Text style={[styles.body, { color: tokens.textPrimary }]}>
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
              testID="reset-password-input"
              label="New Password"
              value={value}
              onChangeText={(text) => {
                onChange(text);
                setPasswordVal(text);
              }}
              secureTextEntry
              showPasswordToggle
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
              testID="reset-confirm-input"
              label="Confirm Password"
              value={value}
              onChangeText={(text) => {
                onChange(text);
                setPasswordVal(text);
              }}
              secureTextEntry
              showPasswordToggle
              placeholder="Re-enter your password"
              error={errors.confirmPassword?.message ?? errMsg ?? undefined}
            />
          )}
        />

        <GlassButton
          testID="reset-submit-btn"
          label="Save New Password"
          loading={loading}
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

