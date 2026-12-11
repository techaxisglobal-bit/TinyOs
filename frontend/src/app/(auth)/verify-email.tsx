import { router } from 'expo-router';
import { MailCheck, RefreshCw } from 'lucide-react-native';
import React, { memo, useCallback, useEffect, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { StyleSheet, Text, View } from 'react-native';

import { AuthScaffold } from '@/components/auth/AuthScaffold';
import { OTP_CODE_LENGTH, OtpCodeInput } from '@/components/auth/OtpCodeInput';
import { FontFamilies, GlassButton, GlassCard, useTheme } from '@/design-system';
import { useAuth } from '@/hooks/useAuth';
import { navigatePostAuth } from '@/lib/auth/navigation';
import { haptics } from '@/lib/haptics';
import { useAppStore } from '@/stores/appStore';
import { useAuthStore } from '@/stores/authStore';

/** Isolated resend countdown button so the 1s tick never re-renders VerifyEmailScreen. */
const ResendVerificationButton = memo(function ResendVerificationButton({
  disabled,
  onStatusError,
  onStatusNote,
  resendOtp,
}: {
  disabled?: boolean;
  onStatusError: (msg: string | null) => void;
  onStatusNote: (msg: string | null) => void;
  resendOtp: () => Promise<{ ok: boolean; error?: string }>;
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
      const res = await resendOtp();
      if (res.ok) {
        haptics.success();
        setCooldown(60);
        onStatusNote('A fresh 6-digit verification code was sent to your email.');
      } else {
        haptics.error();
        onStatusError(res.error ?? 'Could not send a new verification code right now.');
      }
    } finally {
      setResending(false);
    }
  }, [cooldown, onStatusError, onStatusNote, resendOtp, resending]);

  return (
    <GlassButton
      testID="verify-resend-btn"
      label={
        cooldown > 0
          ? t('authFlow.resendIn', { seconds: cooldown })
          : t('authFlow.resendEmail')
      }
      variant="glass"
      loading={resending}
      disabled={Boolean(disabled) || resending || cooldown > 0}
      icon={<RefreshCw size={16} color={colors.textPrimary} />}
      onPress={handleResend}
    />
  );
});

export default function VerifyEmailScreen() {
  const { t } = useTranslation();
  const { colors } = useTheme();
  const isOnline = useAppStore((s) => s.isOnline);
  const { verifyEmailOtp, resendOtp, signOut, loading: authLoading } = useAuth();

  const pendingEmail = useAuthStore((s) => s.pendingVerificationEmail);
  const pendingWizard = useAuthStore((s) => s.pendingWizard);

  const [code, setCode] = useState('');
  const [statusNote, setStatusNote] = useState<string | null>(null);
  const [statusError, setStatusError] = useState<string | null>(null);
  const [verifying, setVerifying] = useState(false);
  const submittingRef = useRef(false);

  const isBusy = verifying || authLoading;

  const handleVerify = useCallback(
    async (candidateCode: string) => {
      const cleanCode = candidateCode.replace(/\D/g, '').slice(0, OTP_CODE_LENGTH);
      if (submittingRef.current || isBusy) return;
      if (!isOnline) {
        haptics.error();
        setStatusError(t('authFlow.offlineAuthNotice'));
        return;
      }
      if (cleanCode.length !== OTP_CODE_LENGTH) {
        haptics.warning();
        setStatusError('Enter the 6-digit verification code sent to your email.');
        return;
      }

      submittingRef.current = true;
      setVerifying(true);
      setStatusError(null);
      setStatusNote(null);

      try {
        const res = await verifyEmailOtp(cleanCode);
        if (!res.ok) {
          haptics.error();
          setStatusError(res.error);
          return;
        }

        haptics.success();
        if (pendingWizard) {
          router.replace('/(auth)/admin-wizard');
          return;
        }
        if (res.next === 'complete_profile') {
          router.replace('/(auth)/complete-profile');
          return;
        }
        const resolvedRole = res.role ?? useAuthStore.getState().activeMembership?.role;
        if (resolvedRole) {
          navigatePostAuth(resolvedRole);
        } else {
          router.replace('/(auth)/complete-profile');
        }
      } finally {
        submittingRef.current = false;
        setVerifying(false);
      }
    },
    [isBusy, isOnline, pendingWizard, t, verifyEmailOtp]
  );

  return (
    <AuthScaffold
      showBack={false}
      title={t('authFlow.verifyEmailTitle')}
      subtitle={t('authFlow.verifyEmailSub', { email: pendingEmail ?? 'your email' })}
    >
      <GlassCard elevated style={styles.card}>
        <View style={[styles.iconCircle, { backgroundColor: colors.surfaceTintedLavender }]}>
          <MailCheck size={28} color={colors.brandPrimaryText} />
        </View>

        <Text style={[styles.body, { color: colors.textPrimary }]}>
          Enter the 6-digit code sent to your inbox to confirm your email and unlock TinyOs.
        </Text>

        <OtpCodeInput
          testIDPrefix="verify-otp"
          label="6-digit verification code"
          value={code}
          onChange={(next) => {
            setCode(next);
            setStatusError(null);
            setStatusNote(null);
          }}
          onComplete={(fullCode) => {
            void handleVerify(fullCode);
          }}
          error={statusError}
          disabled={isBusy}
        />

        {statusNote ? (
          <Text accessibilityLiveRegion="polite" style={[styles.note, { color: colors.brandPrimaryText }]}>
            {statusNote}
          </Text>
        ) : null}

        <GlassButton
          testID="verify-submit-btn"
          label="Verify Email Code"
          loading={isBusy}
          disabled={isBusy || code.replace(/\D/g, '').length < OTP_CODE_LENGTH}
          onPress={() => {
            void handleVerify(code);
          }}
        />

        <ResendVerificationButton
          disabled={isBusy}
          onStatusError={setStatusError}
          onStatusNote={setStatusNote}
          resendOtp={resendOtp}
        />

        <GlassButton
          testID="verify-signout-btn"
          label="Use a Different Account"
          variant="ghost"
          disabled={isBusy}
          onPress={async () => {
            await signOut('user');
            router.replace('/(auth)/welcome');
          }}
        />
      </GlassCard>
    </AuthScaffold>
  );
}

const styles = StyleSheet.create({
  card: { gap: 16 },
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
