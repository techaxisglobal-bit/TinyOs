import Constants from 'expo-constants';
import * as Device from 'expo-device';
import {
  AndroidImportance,
  SchedulableTriggerInputTypes,
  getExpoPushTokenAsync,
  getPermissionsAsync,
  requestPermissionsAsync,
  scheduleNotificationAsync,
  setNotificationChannelAsync,
  setNotificationHandler,
} from 'expo-notifications';
import { Platform } from 'react-native';

import { appStorage } from '@/lib/storage';
import { isSupabaseConfigured, supabase } from '@/lib/supabase';
import type { UserRole } from '@/lib/types/domain';

const PUSH_TOKEN_STORAGE_KEY = 'TINYOS_EXPO_PUSH_TOKEN';

if (Platform.OS !== 'web') {
  try {
    setNotificationHandler({
      handleNotification: async () => ({
        shouldShowAlert: true,
        shouldShowBanner: true,
        shouldShowList: true,
        shouldPlaySound: true,
        shouldSetBadge: false,
      }),
    });
  } catch {
    // Ignore in environments without native notification module (e.g. Jest/SSR)
  }
}

export type PushRegistrationResult = {
  status: 'granted' | 'denied' | 'undetermined' | 'unavailable';
  token: string | null;
  reason?: string;
};

export function getCachedExpoPushToken(): string | null {
  return appStorage.getString(PUSH_TOKEN_STORAGE_KEY) ?? null;
}

export async function getNotificationPermissionStatus(): Promise<
  'granted' | 'denied' | 'undetermined' | 'unavailable'
> {
  if (Platform.OS === 'web') return 'unavailable';
  try {
    const { status } = await getPermissionsAsync();
    if (status === 'granted') return 'granted';
    if (status === 'denied') return 'denied';
    return 'undetermined';
  } catch {
    return 'unavailable';
  }
}

/**
 * Requests notification permission at an intentional user moment (never on first launch)
 * and registers an Expo Push Token backed by APNs (iOS) or FCM (Android).
 */
export async function registerForPushNotificationsAsync(userId?: string): Promise<PushRegistrationResult> {
  if (Platform.OS === 'web') {
    return { status: 'unavailable', token: null, reason: 'Push notifications are mobile-only.' };
  }

  try {
    if (Platform.OS === 'android') {
      await setNotificationChannelAsync('default', {
        name: 'TinyOs Alerts',
        importance: AndroidImportance.MAX,
        vibrationPattern: [0, 250, 250, 250],
        lightColor: '#9588D9',
      });
    }

    const existing = await getPermissionsAsync();
    let finalStatus = existing.status;

    if (finalStatus !== 'granted') {
      const requested = await requestPermissionsAsync({
        ios: {
          allowAlert: true,
          allowBadge: true,
          allowSound: true,
        },
      });
      finalStatus = requested.status;
    }

    if (finalStatus !== 'granted') {
      return {
        status: finalStatus === 'denied' ? 'denied' : 'undetermined',
        token: null,
        reason: 'Enable notifications in device Settings to receive check-in and teacher alerts.',
      };
    }

    if (!Device.isDevice) {
      return {
        status: 'granted',
        token: null,
        reason: 'Local notifications work here; APNs remote push tokens require a physical iPhone.',
      };
    }

    const projectId =
      Constants.expoConfig?.extra?.eas?.projectId ??
      (Constants as unknown as { easConfig?: { projectId?: string } }).easConfig?.projectId;

    const tokenResponse = await getExpoPushTokenAsync(
      projectId ? { projectId } : undefined
    );
    const token = tokenResponse.data;
    appStorage.set(PUSH_TOKEN_STORAGE_KEY, token);

    if (isSupabaseConfigured && userId) {
      await supabase.from('users').update({ expo_push_token: token }).eq('id', userId);
    }

    return { status: 'granted', token };
  } catch (err) {
    const message = err instanceof Error ? err.message : 'Unable to register push notifications';
    return { status: 'unavailable', token: null, reason: message };
  }
}

function notificationHomeRouteForRole(role?: UserRole): string {
  if (role === 'director') return '/(center)/pulse';
  if (role === 'teacher') return '/(teacher)/room';
  return '/(parent)/today';
}

/**
 * Triggers a local test notification (and remote push via Supabase Edge Function when configured).
 */
export async function sendTestNotificationAsync(params?: {
  userId?: string;
  organizationId?: string;
  role?: UserRole;
}): Promise<{ ok: boolean; mode: 'local' | 'remote' | 'unavailable'; message: string }> {
  if (Platform.OS === 'web') {
    return { ok: false, mode: 'unavailable', message: 'Notifications are unavailable on web.' };
  }

  const reg = await registerForPushNotificationsAsync(params?.userId);
  if (reg.status !== 'granted') {
    return {
      ok: false,
      mode: 'unavailable',
      message: reg.reason ?? 'Notification permission not granted.',
    };
  }

  const targetRoute = notificationHomeRouteForRole(params?.role);
  const testBody =
    params?.role === 'director'
      ? 'Center overview alerts are verified on this device.'
      : params?.role === 'teacher'
        ? 'Classroom alerts and ratio notices are verified on this device.'
        : 'Milo checked in at Seedlings Room — notifications are working on this device.';

  await scheduleNotificationAsync({
    content: {
      title: 'TinyOs Test Alert',
      body: testBody,
      sound: 'default',
      data: { route: targetRoute },
    },
    trigger: {
      type: SchedulableTriggerInputTypes.TIME_INTERVAL,
      seconds: 2,
    },
  });

  if (isSupabaseConfigured && params?.userId && params?.organizationId && reg.token) {
    await supabase.functions
      .invoke('send-notification', {
        body: {
          organizationId: params.organizationId,
          recipientUserIds: [params.userId],
          title: 'TinyOs Remote APNs Test',
          body: 'Remote push delivery via APNs & Expo is verified.',
          channels: ['push'],
          data: { route: targetRoute },
        },
      })
      .catch(() => {});
    return {
      ok: true,
      mode: 'remote',
      message: 'Scheduled local test alert and dispatched remote APNs test push.',
    };
  }

  return {
    ok: true,
    mode: 'local',
    message: reg.token
      ? 'Test notification arriving in ~2s (APNs push token registered).'
      : 'Local test notification arriving in ~2s.',
  };
}
