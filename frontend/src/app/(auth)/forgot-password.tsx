import { zodResolver } from '@hookform/resolvers/zod';
import { router } from 'expo-router';
import { KeyRound, Mail, RefreshCw } from 'lucide-react-native';
import React, { memo, useCallback, useEffect, useRef, useState } from 'react';
import { Controller, useForm } from 'react-hook-form';
import { useTranslation } from 'react-i18next';
import { StyleSheet, Text, View } from 'react-native';
import type { z } from 'zod';

import { RawAuthErrorDetailsBox } from '@/components/auth/AuthDebugPanel';
import { AuthScaffold } from '@/components/auth/AuthScaffold';
import {
  EMAIL_OTP_MAX_LENGTH,
  EMAIL_OTP_MIN_LENGTH,
  OtpCodeInput,
} from '@/components/auth/OtpCodeInput';
import {
  FontFamilies,
  GlassButton,
  GlassCard,
  GlassInput,
  type GlassInputHandle,
  useTheme,
} from '@/design-system';
import { useAuth } from '@/hooks/useAuth';
import { forgotPasswordSchema } from '@/lib/auth/validation';
import { haptics } from '@/lib/haptics';
import { useAppStore } from '@/stores/appStore';

type ForgotForm = z.infer<typeof forgotPasswordSchema>;

/** Isolated resend countdown button so the 1s tick never re-renders ForgotPasswordScreen. */
const ResendRecoveryButton = memo(function ResendRecoveryButton({
  email,
  disabled,
  onStatusError,
  onStatusNote,
  requestPasswordReset,
}: {
  email: string;
  disabled?: boolean;
  onStatusError: (msg: string | null) => void;
  onStatusNote: (msg: string | null) => void;
  requestPasswordReset: (targetEmail: string) => Promise<{ ok: boolean; error?: string }>;
}) {
  const { t } = useTranslation();
  const { colors } = useTheme();
  const [cooldown, setCooldown] = useState(60);
  const [resending, setResending] = useState(false);

  useEffect(() => {
    const timer = setInterval(() => {
      setCooldown((prev) => (prev > 0 ? prev - 1 : 0));
    }, 1000);
    return () => clearInterval(timer);
  }, []);

  const handleResend = useCallback(async () => {
    if (resending || cooldown > 0) return;
    onStatusError(null);
    onStatusNote(null);
    setResending(true);
    try {
      const res = await requestPasswordReset(email);
      if (res.ok) {
        haptics.success();
        setCooldown(60);
        onStatusNote('A fresh recovery code was sent.');
      } else {
        haptics.error();
        onStatusError(res.error ?? 'Could not send another code right now.');
      }
    } finally {
      setResending(false);
    }
  }, [cooldown, email, onStatusError, onStatusNote, requestPasswordReset, resending]);

  return (
    <GlassButton
      testID="forgot-resend-btn"
      label={
        cooldown > 0
          ? t('authFlow.resendIn', { seconds: cooldown })
          : 'Resend Code'
      }
      variant="glass"
      loading={resending}
      disabled={Boolean(disabled) || resending || cooldown > 0}
      icon={<RefreshCw size={16} color={colors.textPrimary} />}
      onPress={handleResend}
    />
  );
});

export default function ForgotPasswordScreen() {
  const { t } = useTranslation();
  const { colors } = useTheme();
  const isOnline = useAppStore((s) => s.isOnline);
  const { requestPasswordReset, verifyRecoveryOtp, loading: authLoading } = useAuth();

  const [sentEmail, setSentEmail] = useState<string | null>(null);
  const [otpCode, setOtpCode] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [statusNote, setStatusNote] = useState<string | null>(null);
  const emailRef = useRef<GlassInputHandle>(null);
  const otpSubmittingRef = useRef(false);

  const isBusy = submitting || authLoading;

  const {
    control,
    handleSubmit,
    formState: { errors },
  } = useForm<ForgotForm>({
    resolver: zodResolver(forgotPasswordSchema),
    defaultValues: { email: '' },
  });

  const onSubmitEmail = async (data: ForgotForm) => {
    if (isBusy) return;
    setErrorMsg(null);
    setStatusNote(null);
    if (!isOnline) {
      haptics.error();
      setErrorMsg(t('authFlow.offlineAuthNotice'));
      return;
    }

    setSubmitting(true);
    try {
      const res = await requestPasswordReset(data.email);
      if (!res.ok) {
        haptics.error();
        setErrorMsg(res.error ?? 'Unable to send reset code right now.');
        return;
      }
      haptics.success();
      setOtpCode('');
      setSentEmail(data.email.trim().toLowerCase());
    } finally {
      setSubmitting(false);
    }
  };

  const handleVerifyOtp = useCallback(
    async (candidate: string) => {
      if (!sentEmail || otpSubmittingRef.current || isBusy) return;
      const cleanCode = candidate.replace(/\D/g, '').slice(0, EMAIL_OTP_MAX_LENGTH);
      if (!isOnline) {
        haptics.error();
        setErrorMsg(t('authFlow.offlineAuthNotice'));
        return;
      }
      if (cleanCode.length < EMAIL_OTP_MIN_LENGTH || cleanCode.length > EMAIL_OTP_MAX_LENGTH) {
        haptics.warning();
        setErrorMsg('Enter the 6 to 8-digit recovery code sent to your email.');
        return;
      }

      otpSubmittingRef.current = true;
      setSubmitting(true);
      setErrorMsg(null);
      setStatusNote(null);

      try {
        const res = await verifyRecoveryOtp(sentEmail, cleanCode);
        if (!res.ok) {
          haptics.error();
          setErrorMsg(res.error ?? 'Invalid or expired recovery code.');
          return;
        }
        haptics.success();
        router.replace('/(auth)/reset-password');
      } finally {
        otpSubmittingRef.current = false;
        setSubmitting(false);
      }
    },
    [isBusy, isOnline, sentEmail, t, verifyRecoveryOtp]
  );

  if (sentEmail) {
    return (
      <AuthScaffold title="Enter recovery code" subtitle={`We sent a verification code to ${sentEmail}`}>
        <GlassCard elevated style={styles.card}>
          <View style={[styles.iconCircle, { backgroundColor: colors.surfaceTintedLavender }]}>
            <KeyRound size={28} color={colors.brandPrimaryText} />
          </View>
          <Text style={[styles.body, { color: colors.textPrimary }]}>
            Enter the 8-digit recovery code from your inbox to set a new password.
          </Text>

          <OtpCodeInput
            testIDPrefix="recovery-otp"
            length={EMAIL_OTP_MAX_LENGTH}
            label="8-digit recovery code"
            value={otpCode}
            onChange={(next) => {
              setOtpCode(next);
              setErrorMsg(null);
              setStatusNote(null);
            }}
            onComplete={(fullCode) => {
              void handleVerifyOtp(fullCode);
            }}
            error={errorMsg}
            disabled={isBusy}
          />

          {statusNote ? (
            <Text accessibilityLiveRegion="polite" style={[styles.note, { color: colors.brandPrimaryText }]}>
              {statusNote}
            </Text>
          ) : null}

          {errorMsg ? <RawAuthErrorDetailsBox /> : null}

          <GlassButton
            testID="forgot-verify-otp-btn"
            label="Verify Recovery Code"
            loading={isBusy}
            disabled={isBusy || otpCode.replace(/\D/g, '').length < EMAIL_OTP_MIN_LENGTH}
            onPress={() => {
              void handleVerifyOtp(otpCode);
            }}
          />

          <ResendRecoveryButton
            email={sentEmail}
            disabled={isBusy}
            onStatusError={setErrorMsg}
            onStatusNote={setStatusNote}
            requestPasswordReset={requestPasswordReset}
          />

          <GlassButton
            testID="forgot-change-email-btn"
            label="Use a Different Email"
            variant="ghost"
            disabled={isBusy}
            onPress={() => {
              setSentEmail(null);
              setOtpCode('');
              setErrorMsg(null);
              setStatusNote(null);
            }}
          />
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
              onChangeText={(next) => {
                setErrorMsg(null);
                onChange(next);
              }}
              keyboardType="email-address"
              autoCapitalize="none"
              autoCorrect={false}
              autoComplete="email"
              textContentType="emailAddress"
              returnKeyType="send"
              onSubmitEditing={() => {
                void handleSubmit(onSubmitEmail)();
              }}
              placeholder="you@example.com"
              error={errors.email?.message ?? errorMsg ?? undefined}
            />
          )}
        />
        <GlassButton
          testID="forgot-submit-btn"
          label="Send Reset Code"
          loading={isBusy}
          disabled={isBusy || !isOnline}
          icon={<Mail size={16} color={colors.textOnViolet} />}
          onPress={handleSubmit(onSubmitEmail)}
        />

        {errorMsg ? <RawAuthErrorDetailsBox /> : null}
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
  note: { fontFamily: FontFamilies.semibold, fontSize: 13, lineHeight: 19 },
});
