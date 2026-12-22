import 'react-native-url-polyfill/auto';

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
import React, { useEffect, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Appearance, AppState, Platform, StyleSheet, Text, View } from 'react-native';
import { GestureHandlerRootView } from 'react-native-gesture-handler';
import Animated, { FadeOut, useAnimatedStyle, useSharedValue, withSpring } from 'react-native-reanimated';
import { SafeAreaProvider, initialWindowMetrics, useSafeAreaInsets } from 'react-native-safe-area-context';

import { ProfileErrorScreen } from '@/components/auth/ProfileErrorScreen';
import { AuthProvider } from '@/hooks/useAuth';
import { configureGoogleSignIn } from '@/lib/auth/authService';

import {
  AuroraBackground,
  DarkColors,
  FontFamilies,
  GlassButton,
  GlassCard,
  LightColors,
  TinyOsLogoMark,
  ToastHost,
  getSafeTopInset,
  useTheme,
} from '@/design-system';
import { parseTinyOsUrl } from '@/lib/auth/deepLinks';
import { canonicalizeRoute, routeForRole } from '@/lib/auth/navigation';
import {
  ALL_PROTECTED_SEGMENTS,
  ROLE_GROUP_SEGMENTS,
  ROLE_HOME_ROUTE,
  ROLE_TO_GROUP,
  canAccessPendingDeepLink,
  canAccessRoute,
  canRoleAccessSegment,
  normalizeRole,
} from '@/lib/auth/rbac';
import '@/lib/i18n';
import {
  formatNotificationRelativeTime,
  hasPromptedPushForUser,
  registerForPushNotificationsAsync,
} from '@/lib/notifications';
import { mmkvPersister, queryClient } from '@/lib/queryClient';
import { getStripeProviderComponent } from '@/lib/stripeNative';
import { isSupabaseConfigured, supabase } from '@/lib/supabase';
import { useAppStore } from '@/stores/appStore';
import { useAuthStore } from '@/stores/authStore';
import { useToastStore } from '@/stores/toastStore';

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
          paddingTop: Math.max(24, getSafeTopInset(insets.top) + 16),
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

const LOOP_MAX_REDIRECTS = 5;
const LOOP_WINDOW_MS = 2000;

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
          paddingTop: getSafeTopInset(insets.top),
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

export function AuthRouteAndLinkGuard() {
  const segments = useSegments();
  const pathname = usePathname();
  const pathnameRef = useRef(pathname);

  useEffect(() => {
    pathnameRef.current = pathname;
  }, [pathname]);

  const authInitialized = useAuthStore((s) => s.initialized);
  const authStatus = useAuthStore((s) => s.status);
  const sessionPresent = useAuthStore((s) => Boolean(s.session));
  const profileLoading = useAuthStore((s) => s.profileLoading);
  const profileError = useAuthStore((s) => s.profileError);
  const rawRole = useAuthStore((s) => s.rawRole);
  const retryProfileLoad = useAuthStore((s) => s.retryProfileLoad);
  const signOut = useAuthStore((s) => s.signOut);
  const hasPendingWizard = useAuthStore((s) => Boolean(s.pendingWizard));
  const setPendingDeepLink = useAuthStore((s) => s.setPendingDeepLink);
  const consumePendingDeepLink = useAuthStore((s) => s.consumePendingDeepLink);

  const currentUserRoleRaw = useAppStore((s) => s.currentUser?.role ?? null);
  const currentUserId = useAppStore((s) => s.currentUser?.id ?? null);
  const currentUserOrgId = useAppStore((s) => s.currentUser?.centerId ?? s.currentUser?.organizationId ?? null);
  const hasCurrentUser = useAppStore((s) => Boolean(s.currentUser));
  const incomingUrl = Linking.useURL();

  const normalizedRole = normalizeRole(currentUserRoleRaw);
  const allowedGroup = normalizedRole ? ROLE_TO_GROUP[normalizedRole] : null;
  const firstSegment = (segments as string[])[0] ?? '';
  const secondSegment = (segments as string[])[1] ?? '';

  const lastRedirectKeyRef = useRef<string | null>(null);
  const lastHandledIncomingUrlRef = useRef<string | null>(null);
  const lastHandledNotificationIdRef = useRef<string | null>(null);
  const redirectTimestampsRef = useRef<number[]>([]);
  const [loopHalted, setLoopHalted] = useState(false);

  useEffect(() => {
    const handleNotificationResponse = (response: Notifications.NotificationResponse | null) => {
      if (!response) return;
      const notifId = response.notification.request.identifier;
      if (notifId && lastHandledNotificationIdRef.current === notifId) return;
      if (notifId) lastHandledNotificationIdRef.current = notifId;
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
    };

    const sub = Notifications.addNotificationResponseReceivedListener(handleNotificationResponse);
    if (typeof Notifications.getLastNotificationResponseAsync === 'function') {
      Notifications.getLastNotificationResponseAsync()
        .then(handleNotificationResponse)
        .catch(() => {});
    }
    return () => sub.remove();
  }, [setPendingDeepLink]);

  // Register push token automatically after authentication (prompt once per user; silently refresh if already granted).
  useEffect(() => {
    if (process.env.JEST_WORKER_ID || !currentUserId || authStatus !== 'authenticated') return;
    if (Platform.OS === 'web') return;
    const shouldPrompt = !hasPromptedPushForUser(currentUserId);
    void registerForPushNotificationsAsync(currentUserId, currentUserOrgId, {
      promptIfUndetermined: shouldPrompt,
    });
  }, [authStatus, currentUserId, currentUserOrgId]);

  // Real-time in-app inbox sync + foreground toast for new notifications rows.
  useEffect(() => {
    if (
      process.env.JEST_WORKER_ID ||
      !isSupabaseConfigured ||
      !currentUserId ||
      authStatus !== 'authenticated' ||
      typeof supabase.channel !== 'function'
    ) {
      return;
    }

    const channel = supabase
      .channel(`tinyos-notifications-${currentUserId}`)
      .on(
        'postgres_changes',
        {
          event: 'INSERT',
          schema: 'public',
          table: 'notifications',
          filter: `user_id=eq.${currentUserId}`,
        },
        (payload) => {
          const row = payload.new as {
            id?: string;
            title?: string;
            body?: string;
            type?: string | null;
            data?: Record<string, unknown> | null;
            payload?: Record<string, unknown> | null;
            read_at?: string | null;
            created_at?: string | null;
          };
          if (!row?.id || !row?.title) return;
          const meta = (row.data ?? row.payload ?? {}) as Record<string, unknown>;
          const rawCat = typeof meta.category === 'string' ? meta.category : '';
          const category: 'achievement' | 'message' | 'reminder' | 'alert' =
            rawCat === 'achievement' || rawCat === 'message' || rawCat === 'reminder' || rawCat === 'alert'
              ? rawCat
              : row.type === 'message'
                ? 'message'
                : row.type === 'incident' || row.type === 'announcement' || row.type === 'ratio_alert' || row.type === 'absence'
                  ? 'alert'
                  : 'reminder';
          useAppStore.getState().appendLocalNotification({
            id: row.id,
            roleTarget: normalizedRole ?? 'all',
            title: row.title,
            body: row.body ?? '',
            timeLabel: formatNotificationRelativeTime(row.created_at),
            category,
            unread: !row.read_at,
            route: typeof meta.route === 'string' ? meta.route : undefined,
          });
          useToastStore.getState().show({
            title: row.title,
            message: row.body ?? undefined,
            tone: category === 'alert' ? 'blush' : 'violet',
          });
        }
      )
      .subscribe();

    return () => {
      if (typeof supabase.removeChannel === 'function') {
        void supabase.removeChannel(channel);
      }
    };
  }, [authStatus, currentUserId, normalizedRole]);

  useEffect(() => {
    if (!incomingUrl || lastHandledIncomingUrlRef.current === incomingUrl) {
      return;
    }
    const parsed = parseTinyOsUrl(incomingUrl);
    if (!parsed) return;
    lastHandledIncomingUrlRef.current = incomingUrl;

    if (parsed.kind === 'join') {
      router.replace({ pathname: '/(auth)/invite', params: { code: parsed.code } });
      return;
    }
    if (parsed.kind === 'reset-password') {
      if (parsed.authParams) {
        void useAuthStore.getState().hydrateAuthDeepLink(incomingUrl, 'recovery');
      }
      router.replace('/(auth)/reset-password');
      return;
    }
    if (parsed.kind === 'verify-email') {
      if (parsed.authParams) {
        void useAuthStore
          .getState()
          .hydrateAuthDeepLink(incomingUrl, 'email')
          .then((res) => {
            if (res.ok && res.handled) {
              void useAuthStore.getState().checkAndAdvanceVerification();
            }
          });
      }
      router.replace('/(auth)/verify-email');
      return;
    }
    if (parsed.kind === 'auth-callback') {
      if (parsed.authParams) {
        const fallbackType = parsed.authParams.type === 'recovery' ? 'recovery' : 'email';
        void useAuthStore
          .getState()
          .hydrateAuthDeepLink(incomingUrl, fallbackType)
          .then((res) => {
            if (!res.ok || !res.handled) return;
            if (res.type === 'recovery') {
              router.replace('/(auth)/reset-password');
            } else {
              void useAuthStore.getState().bootstrapSession();
            }
          });
      }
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

  const isInvalidAuthenticatedRole =
    authStatus === 'authenticated' && (!hasCurrentUser || !normalizedRole || !allowedGroup);
  const showProfileErrorScreen =
    authInitialized &&
    !profileLoading &&
    (authStatus === 'profile_error' || (sessionPresent && isInvalidAuthenticatedRole));

  useEffect(() => {
    if (!authInitialized) {
      return;
    }

    if (sessionPresent && profileLoading) {
      return;
    }

    if (authStatus === 'profile_error' || (sessionPresent && isInvalidAuthenticatedRole)) {
      lastRedirectKeyRef.current = null;
      return;
    }

    if (loopHalted) {
      return;
    }

    const performRedirect = (target: Href) => {
      const targetStr = String(target);
      const redirectKey = `${authStatus}|${normalizedRole ?? 'none'}|${firstSegment}|${secondSegment}->${targetStr}`;
      if (lastRedirectKeyRef.current === redirectKey) {
        return;
      }

      const now = Date.now();
      const recent = redirectTimestampsRef.current.filter((t) => now - t < LOOP_WINDOW_MS);
      recent.push(now);
      redirectTimestampsRef.current = recent;

      if (recent.length > LOOP_MAX_REDIRECTS) {
        setLoopHalted(true);
        return;
      }

      lastRedirectKeyRef.current = redirectKey;
      if (typeof router.canDismiss === 'function' && router.canDismiss()) {
        router.dismissAll();
      }
      router.replace(target);
    };

    if (authStatus === 'verify_email') {
      const allowedVerify =
        firstSegment === '(auth)' &&
        (secondSegment === 'verify-email' ||
          secondSegment === 'reset-password' ||
          (hasPendingWizard && secondSegment === 'admin-wizard'));
      if (!allowedVerify) {
        performRedirect('/(auth)/verify-email');
        return;
      }
      lastRedirectKeyRef.current = null;
      return;
    }

    if (authStatus === 'complete_profile') {
      const allowedComplete =
        (firstSegment === '(auth)' &&
          (secondSegment === 'complete-profile' ||
            secondSegment === 'invite' ||
            (hasPendingWizard && secondSegment === 'admin-wizard'))) ||
        firstSegment === 'join';
      if (!allowedComplete) {
        performRedirect('/(auth)/complete-profile');
        return;
      }
      lastRedirectKeyRef.current = null;
      return;
    }

    if (authStatus === 'mfa_required') {
      if (!(firstSegment === '(auth)' && secondSegment === 'mfa-verify')) {
        performRedirect('/(auth)/mfa-verify');
        return;
      }
      lastRedirectKeyRef.current = null;
      return;
    }

    if (authStatus === 'role_picker') {
      if (!(firstSegment === '(auth)' && secondSegment === 'role-picker')) {
        performRedirect('/(auth)/role-picker');
        return;
      }
      lastRedirectKeyRef.current = null;
      return;
    }

    if (authStatus === 'authenticated' && hasCurrentUser && normalizedRole && allowedGroup) {
      if (firstSegment === allowedGroup) {
        lastRedirectKeyRef.current = null;
        return;
      }

      if (firstSegment === '(auth)') {
        if (
          (hasPendingWizard && secondSegment === 'admin-wizard') ||
          secondSegment === 'reset-password'
        ) {
          lastRedirectKeyRef.current = null;
          return;
        }
        const pendingLink = consumePendingDeepLink();
        const targetHref: Href =
          pendingLink && canAccessPendingDeepLink(normalizedRole, pendingLink)
            ? (pendingLink as Href)
            : ROLE_HOME_ROUTE[normalizedRole];
        performRedirect(targetHref);
        return;
      }

      if (!firstSegment || firstSegment === 'index') {
        const pendingLink = consumePendingDeepLink();
        const targetHref: Href =
          pendingLink && canAccessPendingDeepLink(normalizedRole, pendingLink)
            ? (pendingLink as Href)
            : ROLE_HOME_ROUTE[normalizedRole];
        performRedirect(targetHref);
        return;
      }

      if (ROLE_GROUP_SEGMENTS.has(firstSegment)) {
        performRedirect(ROLE_HOME_ROUTE[normalizedRole]);
        return;
      }

      if (!canRoleAccessSegment(normalizedRole, firstSegment, secondSegment)) {
        performRedirect(ROLE_HOME_ROUTE[normalizedRole]);
        return;
      }

      lastRedirectKeyRef.current = null;
      return;
    }

    // Unauthenticated or signed out
    if (firstSegment === '(auth)' || firstSegment === 'join') {
      lastRedirectKeyRef.current = null;
      return;
    }

    if (ALL_PROTECTED_SEGMENTS.has(firstSegment)) {
      const canonical = pathnameRef.current ? canonicalizeRoute(pathnameRef.current) : '';
      if (canonical && canonical !== '/' && !canonical.startsWith('/(auth)')) {
        setPendingDeepLink(canonical);
      }
    }

    const unauthTarget: Href =
      authStatus === 'signed_out' ? '/(auth)/signed-out' : '/(auth)/welcome';
    performRedirect(unauthTarget);
  }, [
    allowedGroup,
    authInitialized,
    authStatus,
    consumePendingDeepLink,
    firstSegment,
    hasCurrentUser,
    hasPendingWizard,
    isInvalidAuthenticatedRole,
    loopHalted,
    normalizedRole,
    profileLoading,
    secondSegment,
    sessionPresent,
    setPendingDeepLink,
  ]);

  if (!showProfileErrorScreen) {
    return null;
  }

  return (
    <View style={[StyleSheet.absoluteFill, guardStyles.profileErrorLayer]} testID="profile-error-layer">
      <ProfileErrorScreen
        reason={profileError ?? 'Missing profile or invalid role assignment.'}
        rawRole={rawRole !== null ? rawRole : currentUserRoleRaw}
        loading={profileLoading}
        onRetry={() => {
          retryProfileLoad().catch(() => {});
        }}
        onSignOut={() => {
          signOut('user').catch(() => {});
        }}
      />
    </View>
  );
}

function RootLayoutShell() {
  const { colors, isDark, navigationTheme, themePreference } = useTheme();
  const setOnline = useAppStore((s) => s.setOnline);
  const authInitialized = useAuthStore((s) => s.initialized);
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

  const [fontsLoaded, fontError] = useFonts({
    Nunito_400Regular,
    Nunito_500Medium,
    Nunito_600SemiBold,
    Nunito_700Bold,
    Nunito_800ExtraBold,
  });
  const fontsReady = fontsLoaded || Boolean(fontError);

  useEffect(() => {
    if (fontsReady && authInitialized) {
      SplashScreen.hideAsync().catch(() => { });
    }
  }, [authInitialized, fontsReady]);

  // Safety guard so a slow/hung startup network check can never trap users on native splash
  useEffect(() => {
    if (process.env.JEST_WORKER_ID) return;
    const fallbackTimer = setTimeout(() => {
      if (!useAuthStore.getState().initialized) {
        useAuthStore.setState({ initialized: true });
      }
      SplashScreen.hideAsync().catch(() => { });
    }, 5000);
    return () => clearTimeout(fallbackTimer);
  }, []);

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

  if (!fontsReady || !authInitialized) {
    return null;
  }

  return (
    <SafeAreaProvider initialMetrics={initialWindowMetrics}>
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

export default function RootLayout() {
  useEffect(() => {
    if (Platform.OS !== 'web') {
      configureGoogleSignIn();
    }
  }, []);

  return (
    <AuthProvider>
      <RootLayoutShell />
    </AuthProvider>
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

const guardStyles = StyleSheet.create({
  profileErrorLayer: {
    zIndex: 90,
  },
});
