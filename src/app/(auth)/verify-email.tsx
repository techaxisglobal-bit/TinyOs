import { router } from 'expo-router';
import { MailCheck, RefreshCw } from 'lucide-react-native';
import React, { useCallback, useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { AppState, StyleSheet, Text, View } from 'react-native';

import { AuthScaffold } from '@/components/auth/AuthScaffold';
import { Accents, FontFamilies, GlassButton, GlassCard, useTinyTheme } from '@/design-system';
import { navigatePostAuth } from '@/lib/auth/navigation';
import { haptics } from '@/lib/haptics';
import { useAuthStore } from '@/stores/authStore';

export default function VerifyEmailScreen() {
  const { t } = useTranslation();
  const { tokens } = useTinyTheme();

  const pendingEmail = useAuthStore((s) => s.pendingVerificationEmail);
  const pendingWizard = useAuthStore((s) => s.pendingWizard);
  const resendVerificationEmail = useAuthStore((s) => s.resendVerificationEmail);
  const checkAndAdvanceVerification = useAuthStore((s) => s.checkAndAdvanceVerification);

  const [cooldown, setCooldown] = useState(30);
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
    const timer = setInterval(() => {
      setCooldown((prev) => (prev > 0 ? prev - 1 : 0));
    }, 1000);
    return () => clearInterval(timer);
  }, []);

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

  const handleResend = async () => {
    setStatusNote(null);
    const res = await resendVerificationEmail();
    if (res.ok) {
      haptics.success();
      setCooldown(60);
      setStatusNote('Verification email sent again.');
    } else {
      haptics.error();
      setStatusNote(res.error ?? 'Could not resend right now.');
    }
  };

  return (
    <AuthScaffold
      title={t('authFlow.verifyEmailTitle')}
      subtitle={t('authFlow.verifyEmailSub', { email: pendingEmail ?? 'your email' })}
    >
      <GlassCard elevated style={styles.card}>
        <View style={[styles.iconCircle, { backgroundColor: Accents.aquaSoft }]}>
          <MailCheck size={28} color={Accents.aqua} />
        </View>

        <Text style={[styles.body, { color: tokens.textPrimary }]}>
          Tap the confirmation link in your email. Once verified, TinyOs continues automatically.
        </Text>

        {statusNote ? (
          <Text style={[styles.note, { color: Accents.mint }]}>{statusNote}</Text>
        ) : null}

        <GlassButton
          testID="verify-resend-btn"
          label={
            cooldown > 0
              ? t('authFlow.resendIn', { seconds: cooldown })
              : t('authFlow.resendEmail')
          }
          variant="glass"
          disabled={cooldown > 0}
          icon={<RefreshCw size={16} color={tokens.textPrimary} />}
          onPress={handleResend}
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

