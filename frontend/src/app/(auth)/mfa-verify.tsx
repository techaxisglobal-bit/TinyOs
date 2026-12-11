import { ShieldCheck } from 'lucide-react-native';
import React, { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { StyleSheet, View } from 'react-native';

import { AuthScaffold } from '@/components/auth/AuthScaffold';
import { OtpCodeInput } from '@/components/auth/OtpCodeInput';
import { GlassButton, GlassCard, useTheme } from '@/design-system';
import { navigatePostAuth } from '@/lib/auth/navigation';
import { haptics } from '@/lib/haptics';
import { useAuthStore } from '@/stores/authStore';

export default function MfaVerifyScreen() {
  const { t } = useTranslation();
  const { colors } = useTheme();
  const verifyMfaCode = useAuthStore((s) => s.verifyMfaCode);
  const [code, setCode] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);

  const onVerify = async (submittedCode = code) => {
    if (loading) return;
    setError(null);
    const clean = submittedCode.trim();
    if (!/^\d{6}$/.test(clean)) {
      haptics.error();
      setError('Enter the 6-digit code from your authenticator app.');
      return;
    }
    setLoading(true);
    try {
      const res = await verifyMfaCode(clean);
      if (!res.ok) {
        haptics.error();
        setError(res.error ?? 'Code did not match. Try again.');
        return;
      }
      haptics.success();
      navigatePostAuth('director');
    } finally {
      setLoading(false);
    }
  };

  return (
    <AuthScaffold title={t('authFlow.mfaTitle')} subtitle={t('authFlow.mfaSub')}>
      <GlassCard elevated style={styles.card}>
        <View style={[styles.iconBox, { backgroundColor: colors.surfaceTintedLavender }]}>
          <ShieldCheck size={28} color={colors.brandPrimaryText} />
        </View>
        <OtpCodeInput
          testIDPrefix="mfa-code"
          label="6-Digit Authenticator Code"
          value={code}
          onChange={(next) => {
            setCode(next);
            setError(null);
          }}
          onComplete={(full) => {
            void onVerify(full);
          }}
          error={error}
          disabled={loading}
        />
        <GlassButton
          testID="mfa-submit-btn"
          label="Verify & Open Center"
          variant="violet"
          loading={loading}
          disabled={loading}
          onPress={() => onVerify()}
        />
      </GlassCard>
    </AuthScaffold>
  );
}

const styles = StyleSheet.create({
  card: { gap: 14 },
  iconBox: {
    width: 56,
    height: 56,
    borderRadius: 28,
    alignItems: 'center',
    justifyContent: 'center',
  },
});
