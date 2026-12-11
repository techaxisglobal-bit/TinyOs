import { ShieldCheck } from 'lucide-react-native';
import React, { useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { StyleSheet, View } from 'react-native';

import { AuthScaffold } from '@/components/auth/AuthScaffold';
import { GlassButton, GlassCard, GlassInput, type GlassInputHandle, useTheme } from '@/design-system';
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
  const codeRef = useRef<GlassInputHandle>(null);

  const onVerify = async () => {
    setError(null);
    if (!/^\d{6}$/.test(code.trim())) {
      haptics.error();
      setError('Enter the 6-digit code from your authenticator app.');
      return;
    }
    setLoading(true);
    try {
      const res = await verifyMfaCode(code.trim());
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
        <GlassInput
          ref={codeRef}
          name="mfa-code"
          testID="mfa-code-input"
          label="6-Digit Authenticator Code"
          value={code}
          onChangeText={(next) => {
            setCode(next);
            setError(null);
          }}
          keyboardType="number-pad"
          autoCapitalize="none"
          autoCorrect={false}
          textContentType="oneTimeCode"
          autoComplete="one-time-code"
          returnKeyType="done"
          onSubmitEditing={() => {
            void onVerify();
          }}
          maxLength={6}
          placeholder="123456"
          error={error ?? undefined}
        />
        <GlassButton
          testID="mfa-submit-btn"
          label="Verify & Open Center"
          variant="violet"
          loading={loading}
          onPress={onVerify}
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

