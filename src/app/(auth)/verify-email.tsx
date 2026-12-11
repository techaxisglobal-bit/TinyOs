import { router } from 'expo-router';
import { MailCheck, RefreshCw } from 'lucide-react-native';
import React, { memo, useCallback, useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { AppState, StyleSheet, Text, View } from 'react-native';

import { AuthScaffold } from '@/components/auth/AuthScaffold';
import { FontFamilies, GlassButton, GlassCard, useTheme } from '@/design-system';
import { navigatePostAuth } from '@/lib/auth/navigation';
import { haptics } from '@/lib/haptics';
import { useAuthStore } from '@/stores/authStore';

/** Isolated resend countdown button so the 1s tick never re-renders VerifyEmailScreen. */
const ResendVerificationButton = memo(function ResendVerificationButton({
  onStatusNote,
  resendVerificationEmail,
}: {
  onStatusNote: (msg: string | null) => void;
  resendVerificationEmail: () => Promise<{ ok: boolean; error?: string }>;
}) {
  const { t } = useTranslation();
  const { colors } = useTheme();
  const [cooldown, setCooldown] = useState(30);

  useEffect(() => {
    const timer = setInterval(() => {
      setCooldown((prev) => (prev > 0 ? prev - 1 : 0));
    }, 1000);
    return () => clearInterval(timer);
  }, []);

  const handleResend = useCallback(async () => {
    onStatusNote(null);
    const res = await resendVerificationEmail();
    if (res.ok) {
      haptics.success();
      setCooldown(60);
      onStatusNote('Verification email sent again.');
    } else {
      haptics.error();
      onStatusNote(res.error ?? 'Could not resend right now.');
    }
  }, [onStatusNote, resendVerificationEmail]);

  return (
    <GlassButton
      testID="verify-resend-btn"
      label={
        cooldown > 0
          ? t('authFlow.resendIn', { seconds: cooldown })
          : t('authFlow.resendEmail')
      }
      variant="glass"
      disabled={cooldown > 0}
      icon={<RefreshCw size={16} color={colors.textPrimary} />}
      onPress={handleResend}
    />
  );
});

export default function VerifyEmailScreen() {
  const { t } = useTranslation();
  const { colors } = useTheme();

  const pendingEmail = useAuthStore((s) => s.pendingVerificationEmail);
  const pendingWizard = useAuthStore((s) => s.pendingWizard);
  const resendVerificationEmail = useAuthStore((s) => s.resendVerificationEmail);
  const checkAndAdvanceVerification = useAuthStore((s) => s.checkAndAdvanceVerification);

  const [statusNote, setStatusNote] = useState<string | null>(null);

  const tryAdvance = useCallback(
    async (forceDemo = false) => {
      const ok = await checkAndAdvanceVerification(forceDemo);
      if (!ok) return;
      haptics.success();
      if (pendingWizard) {
        router.replace('/(auth)/admin-wizard');
      } else {
        const role = useAuthStore.getState().activeMembership?.role ?? 'parent';
        navigatePostAuth(role);
      }
    },
    [checkAndAdvanceVerification, pendingWizard]
  );

  useEffect(() => {
    const poll = setInterval(() => {
      tryAdvance(false);
    }, 3500);
    const sub = AppState.addEventListener('change', (state) => {
      if (state === 'active') {
        tryAdvance(false);
      }
    });
    return () => {
      clearInterval(poll);
      sub.remove();
    };
  }, [tryAdvance]);

  return (
    <AuthScaffold
      title={t('authFlow.verifyEmailTitle')}
      subtitle={t('authFlow.verifyEmailSub', { email: pendingEmail ?? 'your email' })}
    >
      <GlassCard elevated style={styles.card}>
        <View style={[styles.iconCircle, { backgroundColor: colors.surfaceTintedLavender }]}>
          <MailCheck size={28} color={colors.brandPrimaryText} />
        </View>

        <Text style={[styles.body, { color: colors.textPrimary }]}>
          Tap the confirmation link in your email. Once verified, TinyOs continues automatically.
        </Text>

        {statusNote ? (
          <Text style={[styles.note, { color: colors.brandPrimaryText }]}>{statusNote}</Text>
        ) : null}

        <ResendVerificationButton
          onStatusNote={setStatusNote}
          resendVerificationEmail={resendVerificationEmail}
        />

        <GlassButton
          testID="verify-check-btn"
          label="I've confirmed my email"
          onPress={() => tryAdvance(__DEV__)}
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
  note: { fontFamily: FontFamilies.semibold, fontSize: 13 },
});

