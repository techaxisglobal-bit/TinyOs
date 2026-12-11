import {
  Nunito_400Regular,
  Nunito_500Medium,
  Nunito_600SemiBold,
  Nunito_700Bold,
  Nunito_800ExtraBold,
  useFonts,
} from '@expo-google-fonts/nunito';
import NetInfo from '@react-native-community/netinfo';
import { PersistQueryClientProvider } from '@tanstack/react-query-persist-client';
import { LinearGradient } from 'expo-linear-gradient';
import * as Linking from 'expo-linking';
import * as LocalAuthentication from 'expo-local-authentication';
import * as Notifications from 'expo-notifications';
import { router, Stack, ThemeProvider, usePathname, useSegments, type Href } from 'expo-router';
import * as SplashScreen from 'expo-splash-screen';
import { StatusBar } from 'expo-status-bar';
import * as SystemUI from 'expo-system-ui';
import { Fingerprint } from 'lucide-react-native';
import React, { useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Appearance, AppState, Platform, StyleSheet, Text, View } from 'react-native';
import { GestureHandlerRootView } from 'react-native-gesture-handler';
import Animated, { FadeOut, useAnimatedStyle, useSharedValue, withSpring } from 'react-native-reanimated';
import { SafeAreaProvider, useSafeAreaInsets } from 'react-native-safe-area-context';

import {
  AuroraBackground,
  DarkColors,
  FontFamilies,
  GlassButton,
  GlassCard,
  LightColors,
  TinyOsLogoMark,
  ToastHost,
  useTheme,
} from '@/design-system';
import { parseTinyOsUrl } from '@/lib/auth/deepLinks';
import { canonicalizeRoute, routeForRole } from '@/lib/auth/navigation';
import { ALL_PROTECTED_SEGMENTS, canAccessRoute } from '@/lib/auth/rbac';
import '@/lib/i18n';
import '@/lib/notifications';
import { mmkvPersister, queryClient } from '@/lib/queryClient';
import { isSupabaseConfigured, supabase } from '@/lib/supabase';
import { useAppStore } from '@/stores/appStore';
import { useAuthStore } from '@/stores/authStore';

SplashScreen.preventAutoHideAsync().catch(() => { });

const initialThemePreference = useAppStore.getState().themePreference;
try {
  Appearance.setColorScheme?.(
    initialThemePreference === 'system' ? 'unspecified' : initialThemePreference
  );
} catch {
  // Ignore on runtimes without Appearance.setColorScheme
}
const initialIsDark =
  initialThemePreference === 'dark' ||
  (initialThemePreference === 'system' && Appearance.getColorScheme() === 'dark');
SystemUI.setBackgroundColorAsync(
  initialIsDark ? DarkColors.background : LightColors.background
).catch(() => { });

function getStripeProviderComponent(): React.ComponentType<{
  publishableKey: string;
  merchantIdentifier?: string;
  urlScheme?: string;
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
      merchantIdentifier="merchant.com.techaxis-global.tinyos"
      urlScheme="tinyos"
    >
      {children}
    </StripeProviderComponent>
  );
}

function BiometricLockOverlay() {
  const { t } = useTranslation();
  const { colors } = useTheme();
  const insets = useSafeAreaInsets();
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
    <View
      style={[
        StyleSheet.absoluteFill,
        styles.lockOverlay,
        {
          backgroundColor: colors.background,
          paddingTop: Math.max(24, insets.top + 16),
          paddingBottom: Math.max(24, insets.bottom + 16),
          paddingLeft: Math.max(24, insets.left + 16),
          paddingRight: Math.max(24, insets.right + 16),
        },
      ]}
    >
      <StatusBar style="auto" />
      <AuroraBackground />
      <GlassCard elevated style={styles.lockCard}>
        <Fingerprint size={44} color={colors.brandPrimaryText} style={styles.lockIcon} />
        <Text style={[styles.lockTitle, { color: colors.textPrimary }]}>
          {t('auth.biometricTitle')}
        </Text>
        <Text style={[styles.lockSub, { color: colors.textSecondary }]}>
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
    </View>
  );
}

const PROTECTED_SEGMENTS = ALL_PROTECTED_SEGMENTS;

const LOGIN_ONLY_AUTH_ROUTES = new Set([
  'welcome',
  'sign-in',
  'signed-out',
  'forgot-password',
  'verify-email',
  'admin-signup',
  'invite',
]);

function AnimatedSplashOverlay({ onDone }: { onDone: () => void }) {
  const { colors, reduceMotion } = useTheme();
  const insets = useSafeAreaInsets();
  const logoScale = useSharedValue(reduceMotion ? 1 : 0.78);

  useEffect(() => {
    if (!reduceMotion) {
      logoScale.value = withSpring(1, { damping: 12, stiffness: 180 });
    }
    const timer = setTimeout(onDone, reduceMotion ? 160 : 480);
    return () => clearTimeout(timer);
  }, [logoScale, onDone, reduceMotion]);

  const scaleStyle = useAnimatedStyle(() => ({
    transform: [{ scale: logoScale.value }],
  }));

  return (
    <Animated.View
      pointerEvents="none"
      exiting={reduceMotion ? undefined : FadeOut.duration(220)}
      style={[
        StyleSheet.absoluteFill,
        styles.splashOverlay,
        {
          backgroundColor: colors.background,
          paddingTop: insets.top,
          paddingBottom: insets.bottom,
          paddingLeft: insets.left,
          paddingRight: insets.right,
        },
      ]}
    >
      <LinearGradient
        colors={colors.gradientSplash}
        start={{ x: 0.1, y: 0 }}
        end={{ x: 0.9, y: 1 }}
        style={StyleSheet.absoluteFill}
      />
      <Animated.View style={[styles.splashCenter, scaleStyle]}>
        <TinyOsLogoMark size={92} />
        <Text
          style={[
            styles.splashBrand,
            { color: colors.textPrimary },
          ]}
        >
          TinyOs
        </Text>
        <Text
          style={[
            styles.splashTag,
            { color: colors.textSecondary },
          ]}
        >
          Calm early learning · Lavender Cloud
        </Text>
      </Animated.View>
    </Animated.View>
  );
}

function AuthRouteAndLinkGuard() {
  const segments = useSegments();
  const pathname = usePathname();
  const currentUser = useAppStore((s) => s.currentUser);
  const authStatus = useAuthStore((s) => s.status);
  const setPendingDeepLink = useAuthStore((s) => s.setPendingDeepLink);
  const incomingUrl = Linking.useURL();

  useEffect(() => {
    const sub = Notifications.addNotificationResponseReceivedListener((response) => {
      const route = response.notification.request.content.data?.route;
      if (typeof route === 'string' && route.startsWith('/')) {
        const canonical = canonicalizeRoute(route);
        const activeUser = useAppStore.getState().currentUser;
        if (!activeUser) {
          setPendingDeepLink(canonical);
        } else if (canonical !== '/') {
          if (canAccessRoute(activeUser.role, canonical)) {
            router.push(canonical as Href);
          } else {
            router.replace(routeForRole(activeUser.role));
          }
        }
      }
    });
    return () => sub.remove();
  }, [setPendingDeepLink]);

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
      const target = canonicalizeRoute(parsed.route);
      if (target === '/') return;
      const activeUser = useAppStore.getState().currentUser;
      if (!activeUser) {
        setPendingDeepLink(target);
        router.replace('/(auth)/sign-in');
      } else if (canAccessRoute(activeUser.role, target)) {
        router.push(target as Href);
      } else {
        router.replace(routeForRole(activeUser.role));
      }
    }
  }, [incomingUrl, setPendingDeepLink]);

  useEffect(() => {
    const firstSegment = segments[0];
    if (!firstSegment) return;

    if (!currentUser && PROTECTED_SEGMENTS.has(firstSegment)) {
      const canonical = pathname ? canonicalizeRoute(pathname) : '';
      if (canonical && canonical !== '/' && !canonical.startsWith('/(auth)')) {
        setPendingDeepLink(canonical);
      }
      if (router.canDismiss()) {
        router.dismissAll();
      }
      router.replace(authStatus === 'signed_out' ? '/(auth)/signed-out' : '/(auth)/welcome');
      return;
    }

    if (currentUser) {
      const secondSegment = (segments as string[])[1] ?? '';
      if (
        firstSegment === '(auth)' &&
        currentUser.consentSignedAt &&
        authStatus === 'authenticated' &&
        LOGIN_ONLY_AUTH_ROUTES.has(secondSegment)
      ) {
        router.replace(routeForRole(currentUser.role));
        return;
      }

      const currentPath =
        pathname && pathname !== '/'
          ? pathname
          : `/${segments.filter(Boolean).join('/')}`;

      if (!canAccessRoute(currentUser.role, currentPath)) {
        if (router.canDismiss()) {
          router.dismissAll();
        }
        router.replace(routeForRole(currentUser.role));
      }
    }
  }, [authStatus, currentUser, pathname, segments, setPendingDeepLink]);

  return null;
}

export default function RootLayout() {
  const { colors, isDark, navigationTheme, themePreference } = useTheme();
  const setOnline = useAppStore((s) => s.setOnline);
  const recordBackgrounded = useAuthStore((s) => s.recordBackgrounded);
  const checkInactivityLock = useAuthStore((s) => s.checkInactivityLock);
  const [showAnimatedSplash, setShowAnimatedSplash] = useState(true);

  useEffect(() => {
    try {
      Appearance.setColorScheme?.(
        themePreference === 'system' ? 'unspecified' : themePreference
      );
    } catch {
      // Ignore on environments without Appearance override support
    }
    SystemUI.setBackgroundColorAsync(colors.background).catch(() => { });
  }, [colors.background, themePreference]);

  const [fontsLoaded] = useFonts({
    Nunito_400Regular,
    Nunito_500Medium,
    Nunito_600SemiBold,
    Nunito_700Bold,
    Nunito_800ExtraBold,
  });

  useEffect(() => {
    if (fontsLoaded) {
      SplashScreen.hideAsync().catch(() => { });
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
    const scheduleIdle = (cb: () => void): (() => void) => {
      if (typeof globalThis.requestIdleCallback === 'function') {
        const handle = globalThis.requestIdleCallback(() => cb());
        return () => globalThis.cancelIdleCallback?.(handle);
      }
      const raf = requestAnimationFrame(cb);
      return () => cancelAnimationFrame(raf);
    };

    const runIdleSync = () => {
      const state = useAppStore.getState();
      if (state.currentUser && state.isOnline) {
        state.refreshWorkspaceData().catch(() => {});
      }
    };

    let cancelScheduled = scheduleIdle(runIdleSync);
    const sub = AppState.addEventListener('change', (nextState) => {
      if (nextState === 'background' || nextState === 'inactive') {
        recordBackgrounded();
      } else if (nextState === 'active') {
        checkInactivityLock();
        cancelScheduled();
        cancelScheduled = scheduleIdle(runIdleSync);
      }
    });
    return () => {
      cancelScheduled();
      sub.remove();
    };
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
    <SafeAreaProvider>
      <GestureHandlerRootView style={[styles.flex, { backgroundColor: colors.background }]}>
        <PersistQueryClientProvider
          client={queryClient}
          persistOptions={{ persister: mmkvPersister }}
        >
          <SafeStripeWrapper>
            <ThemeProvider value={navigationTheme}>
              <View style={[styles.flex, { backgroundColor: colors.background }]}>
                <AuroraBackground />
                <StatusBar style="auto" />
                <Stack
                  screenOptions={{
                    headerShown: false,
                    contentStyle: { backgroundColor: colors.background },
                    animation: Platform.OS === 'ios' ? 'default' : 'slide_from_right',
                    gestureEnabled: true,
                  }}
                >
                  <Stack.Screen name="index" options={{ animation: 'fade', contentStyle: { backgroundColor: isDark ? colors.background : 'transparent' } }} />
                  <Stack.Screen name="(auth)" options={{ animation: 'fade', contentStyle: { backgroundColor: isDark ? colors.background : 'transparent' } }} />
                  <Stack.Screen name="(parent)" options={{ animation: 'fade', contentStyle: { backgroundColor: isDark ? colors.background : 'transparent' } }} />
                  <Stack.Screen name="(teacher)" options={{ animation: 'fade', contentStyle: { backgroundColor: isDark ? colors.background : 'transparent' } }} />
                  <Stack.Screen name="(center)" options={{ animation: 'fade', contentStyle: { backgroundColor: isDark ? colors.background : 'transparent' } }} />
                  <Stack.Screen name="calendar" options={{ presentation: 'card', contentStyle: { backgroundColor: colors.background } }} />
                  <Stack.Screen name="gallery" options={{ presentation: 'card', contentStyle: { backgroundColor: colors.background } }} />
                  <Stack.Screen name="billing" options={{ presentation: 'card', contentStyle: { backgroundColor: colors.background } }} />
                  <Stack.Screen name="attendance" options={{ presentation: 'card', contentStyle: { backgroundColor: colors.background } }} />
                  <Stack.Screen name="director-billing" options={{ presentation: 'card', contentStyle: { backgroundColor: colors.background } }} />
                  <Stack.Screen name="director-messages" options={{ presentation: 'card', contentStyle: { backgroundColor: colors.background } }} />
                  <Stack.Screen name="chat/[conversationId]" options={{ presentation: 'card', contentStyle: { backgroundColor: colors.background } }} />
                  <Stack.Screen name="child/[childId]" options={{ presentation: 'modal', animation: 'slide_from_bottom', contentStyle: { backgroundColor: colors.background } }} />
                  <Stack.Screen name="media/[mediaId]" options={{ presentation: 'transparentModal', animation: 'fade', contentStyle: { backgroundColor: 'transparent' } }} />
                  <Stack.Screen name="activity/[activityId]" options={{ presentation: 'modal', animation: 'slide_from_bottom', contentStyle: { backgroundColor: colors.background } }} />
                  <Stack.Screen name="kiosk" options={{ presentation: 'fullScreenModal', animation: 'fade', contentStyle: { backgroundColor: colors.background } }} />
                  <Stack.Screen name="notifications" options={{ presentation: 'modal', animation: 'slide_from_bottom', contentStyle: { backgroundColor: colors.background } }} />
                  <Stack.Screen name="settings" options={{ presentation: 'modal', animation: 'slide_from_bottom', contentStyle: { backgroundColor: colors.background } }} />
                  <Stack.Screen name="invites" options={{ presentation: 'card', contentStyle: { backgroundColor: colors.background } }} />
                  <Stack.Screen name="join/[code]" options={{ animation: 'fade', contentStyle: { backgroundColor: colors.background } }} />
                  <Stack.Screen name="+not-found" options={{ animation: 'fade', contentStyle: { backgroundColor: colors.background } }} />
                </Stack>
                <AuthRouteAndLinkGuard />
                <BiometricLockOverlay />
                <ToastHost />
                {showAnimatedSplash ? (
                  <AnimatedSplashOverlay onDone={() => setShowAnimatedSplash(false)} />
                ) : null}
              </View>
            </ThemeProvider>
          </SafeStripeWrapper>
        </PersistQueryClientProvider>
      </GestureHandlerRootView>
    </SafeAreaProvider>
  );
}

const styles = StyleSheet.create({
  flex: {
    flex: 1,
  },
  lockOverlay: {
    zIndex: 99,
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
  splashOverlay: {
    zIndex: 200,
    alignItems: 'center',
    justifyContent: 'center',
  },
  splashCenter: {
    alignItems: 'center',
    gap: 10,
  },
  splashBrand: {
    fontFamily: FontFamilies.extrabold,
    fontSize: 34,
    letterSpacing: -0.6,
  },
  splashTag: {
    fontFamily: FontFamilies.medium,
    fontSize: 14,
  },
});
