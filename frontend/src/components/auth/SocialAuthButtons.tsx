import * as AppleAuthentication from 'expo-apple-authentication';
import { router } from 'expo-router';
import React, { useEffect, useState } from 'react';
import { Platform, StyleSheet, View } from 'react-native';

import { GoogleLogoIcon } from '@/components/auth/GoogleLogoIcon';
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
  onPressProvider?: (provider: 'apple' | 'google') => Promise<void> | void;
}

export function SocialAuthButtons({
  disabled = false,
  onError,
  onSuccessNext,
  onPressProvider,
}: SocialAuthButtonsProps) {
  const { isDark } = useTheme();
  const isOnline = useAppStore((s) => s.isOnline);
  const { signInWithGoogle, signInWithApple, loading: authLoading } = useAuth();
  const [pendingProvider, setPendingProvider] = useState<'apple' | 'google' | null>(null);
  const [appleAvailable, setAppleAvailable] = useState(false);

  useEffect(() => {
    if (Platform.OS !== 'ios') {
      return;
    }
    let mounted = true;
    AppleAuthentication.isAvailableAsync()
      .then((available) => {
        if (mounted) {
          setAppleAvailable(Boolean(available));
        }
      })
      .catch(() => {
        if (mounted) {
          setAppleAvailable(false);
        }
      });
    return () => {
      mounted = false;
    };
  }, []);

  const isBusy = disabled || pendingProvider !== null || authLoading;

  const handleOAuth = async (provider: 'apple' | 'google') => {
    if (isBusy) return;
    if (onPressProvider) {
      await onPressProvider(provider);
      return;
    }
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
      {Platform.OS === 'ios' && appleAvailable ? (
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
        icon={<GoogleLogoIcon size={18} />}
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
