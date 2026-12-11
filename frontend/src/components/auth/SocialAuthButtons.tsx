import * as AppleAuthentication from 'expo-apple-authentication';
import { router } from 'expo-router';
import { Globe } from 'lucide-react-native';
import React, { useState } from 'react';
import { Platform, StyleSheet, View } from 'react-native';

import { GlassButton, useTheme } from '@/design-system';
import { useAuth } from '@/hooks/useAuth';
import { navigatePostAuth } from '@/lib/auth/navigation';
import { haptics } from '@/lib/haptics';
import { useAppStore } from '@/stores/appStore';
import { type AuthStatus, useAuthStore } from '@/stores/authStore';

export interface SocialAuthButtonsProps {
  disabled?: boolean;
  onError?: (error: string | null) => void;
  onSuccessNext?: (next: AuthStatus) => void;
}

export function SocialAuthButtons({
  disabled = false,
  onError,
  onSuccessNext,
}: SocialAuthButtonsProps) {
  const { colors, isDark } = useTheme();
  const isOnline = useAppStore((s) => s.isOnline);
  const { signInWithGoogle, signInWithApple, loading: authLoading } = useAuth();
  const [pendingProvider, setPendingProvider] = useState<'apple' | 'google' | null>(null);

  const isBusy = disabled || pendingProvider !== null || authLoading;

  const handleOAuth = async (provider: 'apple' | 'google') => {
    if (isBusy) return;
    if (!isOnline) {
      haptics.error();
      onError?.("You're offline. Check your connection and try again.");
      return;
    }
    onError?.(null);
    setPendingProvider(provider);
    try {
      const res =
        provider === 'apple' ? await signInWithApple() : await signInWithGoogle();
      if (!res.ok) {
        if (res.canceled) {
          // User canceled Google/Apple prompt; keep UI quiet with no error message
          return;
        }
        haptics.error();
        onError?.(res.error);
        return;
      }

      haptics.success();
      if (onSuccessNext) {
        onSuccessNext(res.next);
        return;
      }

      if (res.next === 'complete_profile') {
        router.replace('/(auth)/complete-profile');
      } else if (res.next === 'verify_email') {
        router.replace('/(auth)/verify-email');
      } else if (res.next === 'mfa_required') {
        router.replace('/(auth)/mfa-verify');
      } else if (res.next === 'role_picker') {
        router.replace('/(auth)/role-picker');
      } else {
        const role = useAuthStore.getState().activeMembership?.role;
        if (role) {
          navigatePostAuth(role);
        } else {
          router.replace('/(auth)/complete-profile');
        }
      }
    } finally {
      setPendingProvider(null);
    }
  };

  return (
    <View style={styles.container}>
      {Platform.OS === 'ios' ? (
        <AppleAuthentication.AppleAuthenticationButton
          buttonType={AppleAuthentication.AppleAuthenticationButtonType.CONTINUE}
          buttonStyle={
            isDark
              ? AppleAuthentication.AppleAuthenticationButtonStyle.WHITE
              : AppleAuthentication.AppleAuthenticationButtonStyle.BLACK
          }
          cornerRadius={999}
          style={[styles.appleBtn, (isBusy || !isOnline) && styles.disabledApple]}
          onPress={() => handleOAuth('apple')}
        />
      ) : null}

      <GlassButton
        testID="oauth-google-btn"
        label="Continue with Google"
        variant="glass"
        icon={<Globe size={18} color={colors.textPrimary} />}
        loading={pendingProvider === 'google'}
        disabled={isBusy || !isOnline}
        style={styles.googleBtn}
        onPress={() => handleOAuth('google')}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    gap: 10,
    width: '100%',
  },
  appleBtn: {
    height: 50,
    width: '100%',
  },
  disabledApple: {
    opacity: 0.55,
  },
  googleBtn: {
    minHeight: 50,
  },
});
