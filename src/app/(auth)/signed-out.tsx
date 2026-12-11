import { router } from 'expo-router';
import { Clock, LogOut } from 'lucide-react-native';
import React from 'react';
import { useTranslation } from 'react-i18next';
import { StyleSheet, Text, View } from 'react-native';

import { AuthScaffold } from '@/components/auth/AuthScaffold';
import { FontFamilies, GlassButton, GlassCard, useTheme } from '@/design-system';
import { useAuthStore } from '@/stores/authStore';

export default function SignedOutScreen() {
  const { t } = useTranslation();
  const { colors } = useTheme();
  const signOutReason = useAuthStore((s) => s.signOutReason);
  const clearSignedOutState = useAuthStore((s) => s.clearSignedOutState);

  const expired = signOutReason === 'expired';

  const goSignIn = () => {
    clearSignedOutState();
    router.replace('/(auth)/sign-in');
  };

  const goWelcome = () => {
    clearSignedOutState();
    router.replace('/(auth)/welcome');
  };

  return (
    <AuthScaffold
      title={expired ? t('authFlow.sessionExpiredTitle') : t('authFlow.signedOutTitle')}
      subtitle={t('authFlow.signedOutBody')}
      showBack={false}
    >
      <GlassCard elevated style={styles.card}>
        <View
          style={[
            styles.iconCircle,
            { backgroundColor: expired ? colors.surfaceWarning : colors.surfaceTintedBlush },
          ]}
        >
          {expired ? (
            <Clock size={28} color={colors.statusWarning} />
          ) : (
            <LogOut size={28} color={colors.brandPinkText} />
          )}
        </View>
        <Text style={[styles.body, { color: colors.textPrimary }]}>
          {expired
            ? 'For your family and classroom privacy, your session timed out cleanly.'
            : 'Your workspace is safely closed on this device.'}
        </Text>
        <GlassButton
          testID="signedout-signin-btn"
          label={t('authFlow.signInAgain')}
          onPress={goSignIn}
        />
        <GlassButton
          testID="signedout-welcome-btn"
          label="Back to Welcome"
          variant="glass"
          onPress={goWelcome}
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

