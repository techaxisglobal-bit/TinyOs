import {
  BricolageGrotesque_400Regular,
  BricolageGrotesque_500Medium,
  BricolageGrotesque_600SemiBold,
  BricolageGrotesque_700Bold,
  BricolageGrotesque_800ExtraBold,
  useFonts,
} from '@expo-google-fonts/bricolage-grotesque';
import NetInfo from '@react-native-community/netinfo';
import { PersistQueryClientProvider } from '@tanstack/react-query-persist-client';
import * as Linking from 'expo-linking';
import * as LocalAuthentication from 'expo-local-authentication';
import { router, Stack, usePathname, useSegments, type Href } from 'expo-router';
import * as SplashScreen from 'expo-splash-screen';
import { StatusBar } from 'expo-status-bar';
import { Fingerprint } from 'lucide-react-native';
import React, { useEffect } from 'react';
import { useTranslation } from 'react-i18next';
import { AppState, ScrollView, StyleSheet, Text, View } from 'react-native';
import { GestureHandlerRootView } from 'react-native-gesture-handler';
import { SafeAreaProvider } from 'react-native-safe-area-context';

import '@/lib/i18n';
import { AuroraBackground, GlassButton, GlassCard, useTinyTheme, FontFamilies } from '@/design-system';
import { parseTinyOsUrl } from '@/lib/auth/deepLinks';
import { mmkvPersister, queryClient } from '@/lib/queryClient';
import { VERTICAL_SCROLL_PROPS } from '@/lib/scrollDefaults';
import { isSupabaseConfigured, supabase } from '@/lib/supabase';
import { useAppStore } from '@/stores/appStore';
import { useAuthStore } from '@/stores/authStore';

SplashScreen.preventAutoHideAsync().catch(() => {});

function getStripeProviderComponent(): React.ComponentType<{
  publishableKey: string;
  merchantIdentifier?: string;
  children: React.ReactElement | React.ReactElement[];
}> | null {
  try {
    // eslint-disable-next-line @typescript-eslint/no-require-imports
    return require('@stripe/stripe-react-native').StripeProvider ?? null;
  } catch {
    return null;
  }
}

const StripeProviderComponent = getStripeProviderComponent();

function SafeStripeWrapper({ children }: { children: React.ReactElement }) {
  const publishableKey = process.env.EXPO_PUBLIC_STRIPE_PUBLISHABLE_KEY ?? '';
  if (!publishableKey || publishableKey.includes('your_publishable_key') || !StripeProviderComponent) {
    return <>{children}</>;
  }
  return (
    <StripeProviderComponent
      publishableKey={publishableKey}
      merchantIdentifier="merchant.com.tinyos.app"
    >
      {children}
    </StripeProviderComponent>
  );
}

function BiometricLockOverlay() {
  const { t } = useTranslation();
  const { tokens } = useTinyTheme();
  const isLocked = useAppStore((s) => s.isLocked);
  const currentUser = useAppStore((s) => s.currentUser);
  const setLocked = useAppStore((s) => s.setLocked);

  if (!currentUser || !currentUser.biometricEnabled || !isLocked) {
    return null;
  }

  const unlock = async () => {
    try {
      const res = await LocalAuthentication.authenticateAsync({
        promptMessage: t('auth.biometricPrompt'),
      });
      if (res.success) {
        setLocked(false);
      }
    } catch {
      setLocked(false);
    }
  };

  return (
    <View style={[StyleSheet.absoluteFill, styles.lockOverlay]}>
      <AuroraBackground />
      <ScrollView
        {...VERTICAL_SCROLL_PROPS}
        alwaysBounceVertical={false}
        overScrollMode="never"
        style={styles.flex}
        contentContainerStyle={styles.lockScroll}
      >
        <GlassCard elevated style={styles.lockCard}>
          <Fingerprint size={44} color="#FF6B5B" style={styles.lockIcon} />
          <Text style={[styles.lockTitle, { color: tokens.textPrimary }]}>
            {t('auth.biometricTitle')}
          </Text>
          <Text style={[styles.lockSub, { color: tokens.textSecondary }]}>
            {t('auth.biometricPrompt')}
          </Text>
          <GlassButton label={t('auth.biometricButton')} onPress={unlock} />
          <GlassButton
            label="Sign Out"
            variant="glass"
            onPress={async () => {
              await useAuthStore.getState().signOut('user');
              router.replace('/(auth)/signed-out');
            }}
          />
        </GlassCard>
      </ScrollView>
    </View>
  );
}

const PROTECTED_SEGMENTS = new Set([
  '(parent)',
  '(teacher)',
  '(director)',
  'settings',
  'invites',
  'kiosk',
  'chat',
  'child',
  'media',
]);

function AuthRouteAndLinkGuard() {
  const segments = useSegments();
  const pathname = usePathname();
  const currentUser = useAppStore((s) => s.currentUser);
  const authStatus = useAuthStore((s) => s.status);
  const setPendingDeepLink = useAuthStore((s) => s.setPendingDeepLink);
  const incomingUrl = Linking.useURL();

  useEffect(() => {
    const parsed = parseTinyOsUrl(incomingUrl);
    if (!parsed) return;

    if (parsed.kind === 'join') {
      router.replace({ pathname: '/(auth)/invite', params: { code: parsed.code } });
      return;
    }
    if (parsed.kind === 'reset-password') {
      router.replace('/(auth)/reset-password');
      return;
    }
    if (parsed.kind === 'verify-email') {
      router.replace('/(auth)/verify-email');
      return;
    }
    if (parsed.kind === 'protected-route') {
      if (!useAppStore.getState().currentUser) {
        setPendingDeepLink(parsed.route);
        router.replace('/(auth)/sign-in');
      } else {
        router.push(parsed.route as Href);
      }
    }
  }, [incomingUrl, setPendingDeepLink]);

  useEffect(() => {
    const firstSegment = segments[0];
    if (!firstSegment) return;

    if (!currentUser && PROTECTED_SEGMENTS.has(firstSegment)) {
      if (pathname && !pathname.startsWith('/(auth)')) {
        setPendingDeepLink(pathname);
      }
      router.replace(authStatus === 'signed_out' ? '/(auth)/signed-out' : '/(auth)/welcome');
      return;
    }

    if (currentUser) {
      const allowedGroup =
        currentUser.role === 'director'
          ? '(director)'
          : currentUser.role === 'teacher'
            ? '(teacher)'
            : '(parent)';

      if (
        (firstSegment === '(director)' ||
          firstSegment === '(teacher)' ||
          firstSegment === '(parent)') &&
        firstSegment !== allowedGroup
      ) {
        router.replace(`/${allowedGroup}` as Href);
      }
    }
  }, [authStatus, currentUser, pathname, segments, setPendingDeepLink]);

  return null;
}

export default function RootLayout() {
  const { isDark } = useTinyTheme();
  const setOnline = useAppStore((s) => s.setOnline);
  const recordBackgrounded = useAuthStore((s) => s.recordBackgrounded);
  const checkInactivityLock = useAuthStore((s) => s.checkInactivityLock);

  const [fontsLoaded] = useFonts({
    BricolageGrotesque_400Regular,
    BricolageGrotesque_500Medium,
    BricolageGrotesque_600SemiBold,
    BricolageGrotesque_700Bold,
    BricolageGrotesque_800ExtraBold,
  });

  useEffect(() => {
    if (fontsLoaded) {
      SplashScreen.hideAsync().catch(() => {});
    }
  }, [fontsLoaded]);

  useEffect(() => {
    const unsub = NetInfo.addEventListener((state) => {
      const online = state.isConnected !== false;
      setOnline(online);
    });
    return () => unsub();
  }, [setOnline]);

  useEffect(() => {
    const sub = AppState.addEventListener('change', (nextState) => {
      if (nextState === 'background' || nextState === 'inactive') {
        recordBackgrounded();
      } else if (nextState === 'active') {
        checkInactivityLock();
      }
    });
    return () => sub.remove();
  }, [checkInactivityLock, recordBackgrounded]);

  useEffect(() => {
    if (!isSupabaseConfigured) return;
    const { data } = supabase.auth.onAuthStateChange((event) => {
      if (event === 'SIGNED_OUT' && useAppStore.getState().currentUser) {
        useAuthStore.getState().signOut('expired');
      }
    });
    return () => data.subscription.unsubscribe();
  }, []);

  if (!fontsLoaded) {
    return null;
  }

  return (
    <GestureHandlerRootView style={styles.flex}>
      <SafeAreaProvider>
        <PersistQueryClientProvider
          client={queryClient}
          persistOptions={{ persister: mmkvPersister }}
        >
          <SafeStripeWrapper>
            <View style={styles.flex}>
              <AuroraBackground />
              <StatusBar style={isDark ? 'light' : 'dark'} />
              <Stack
                screenOptions={{
                  headerShown: false,
                  contentStyle: { backgroundColor: 'transparent' },
                  animation: 'fade',
                }}
              >
                <Stack.Screen name="index" />
                <Stack.Screen name="(auth)" />
                <Stack.Screen name="(parent)" />
                <Stack.Screen name="(teacher)" />
                <Stack.Screen name="(director)" />
                <Stack.Screen name="chat/[conversationId]" options={{ presentation: 'card' }} />
                <Stack.Screen name="child/[childId]" options={{ presentation: 'modal' }} />
                <Stack.Screen name="media/[mediaId]" options={{ presentation: 'transparentModal', animation: 'fade' }} />
                <Stack.Screen name="kiosk" options={{ presentation: 'fullScreenModal' }} />
                <Stack.Screen name="settings" options={{ presentation: 'modal' }} />
                <Stack.Screen name="invites" options={{ presentation: 'card' }} />
                <Stack.Screen name="join/[code]" />
              </Stack>
              <AuthRouteAndLinkGuard />
              <BiometricLockOverlay />
            </View>
          </SafeStripeWrapper>
        </PersistQueryClientProvider>
      </SafeAreaProvider>
    </GestureHandlerRootView>
  );
}

const styles = StyleSheet.create({
  flex: {
    flex: 1,
  },
  lockOverlay: {
    zIndex: 99,
  },
  lockScroll: {
    flexGrow: 1,
    alignItems: 'center',
    justifyContent: 'center',
    padding: 24,
  },
  lockCard: {
    width: '100%',
    maxWidth: 360,
    gap: 12,
  },
  lockIcon: {
    alignSelf: 'center',
  },
  lockTitle: {
    textAlign: 'center',
    fontFamily: FontFamilies.bold,
    fontSize: 22,
  },
  lockSub: {
    textAlign: 'center',
    fontFamily: FontFamilies.regular,
    fontSize: 14,
    marginBottom: 8,
  },
});
