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
import type { AppNotification, UserRole } from '@/lib/types/domain';

const PUSH_TOKEN_STORAGE_KEY = 'TINYOS_EXPO_PUSH_TOKEN';
const PUSH_PROMPT_KEY_PREFIX = 'TINYOS_PUSH_PROMPTED_V1_';

const UUID_REGEX = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

function isUuid(value: string | null | undefined): value is string {
  return Boolean(value && UUID_REGEX.test(value));
}

function hasCallableMethod(obj: unknown, method: string): boolean {
  return Boolean(obj && typeof (obj as Record<string, unknown>)[method] === 'function');
}

async function hasActiveSupabaseSession(): Promise<boolean> {
  if (!isSupabaseConfigured) return false;
  try {
    if (!hasCallableMethod(supabase.auth, 'getSession')) return false;
    const { data } = await supabase.auth.getSession();
    return Boolean(data?.session?.user?.id);
  } catch {
    return false;
  }
}

export type NotificationChannelId = 'default' | 'urgent' | 'reports' | 'meetings' | 'messages';

export type NotificationEventKey =
  | 'announcement'
  | 'meeting'
  | 'meeting_rsvp'
  | 'event'
  | 'attendance'
  | 'absence'
  | 'observation'
  | 'eod_report'
  | 'incident'
  | 'incident_ack'
  | 'message'
  | 'invoice'
  | 'payment'
  | 'ratio_alert'
  | 'learning'
  | 'test';

export type NotificationTarget =
  | { scope: 'org_all'; includeSender?: boolean }
  | { scope: 'directors'; includeSender?: boolean }
  | { scope: 'role'; roles: UserRole[]; includeSender?: boolean }
  | { scope: 'classroom'; classroomId: string; includeSender?: boolean }
  | { scope: 'child_guardians'; childId: string; includeSender?: boolean }
  | { scope: 'child_staff'; childId: string; includeSender?: boolean }
  | { scope: 'conversation'; conversationId: string; includeSender?: boolean };

export interface DispatchPushParams {
  organizationId: string;
  target?: NotificationTarget;
  recipientUserIds?: string[];
  title: string;
  body: string;
  priority?: 'normal' | 'urgent' | 'emergency';
  channels?: ('push' | 'email' | 'sms')[];
  eventKey: NotificationEventKey;
  category?: AppNotification['category'];
  channelId?: NotificationChannelId;
  routeByRole?: Partial<Record<UserRole, string>>;
  data?: Record<string, unknown>;
}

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

export interface RegisterPushOptions {
  /** When false, refreshes the token only if permission is already granted (never prompts). */
  promptIfUndetermined?: boolean;
}

export function getCachedExpoPushToken(): string | null {
  return appStorage.getString(PUSH_TOKEN_STORAGE_KEY) ?? null;
}

export function hasPromptedPushForUser(userId: string): boolean {
  return appStorage.getString(`${PUSH_PROMPT_KEY_PREFIX}${userId}`) === '1';
}

export function markPushPromptedForUser(userId: string): void {
  appStorage.set(`${PUSH_PROMPT_KEY_PREFIX}${userId}`, '1');
}

export function formatNotificationRelativeTime(isoString?: string | null): string {
  if (!isoString) return 'Just now';
  const ts = new Date(isoString).getTime();
  if (!Number.isFinite(ts)) return 'Just now';
  const diffSec = Math.max(0, Math.floor((Date.now() - ts) / 1000));
  if (diffSec < 60) return 'Just now';
  const diffMin = Math.floor(diffSec / 60);
  if (diffMin < 60) return `${diffMin}m ago`;
  const diffHr = Math.floor(diffMin / 60);
  if (diffHr < 24) return `${diffHr}h ago`;
  const diffDays = Math.floor(diffHr / 24);
  if (diffDays === 1) return 'Yesterday';
  if (diffDays < 7) return `${diffDays}d ago`;
  return new Date(ts).toLocaleDateString();
}

export async function ensureAndroidNotificationChannels(): Promise<void> {
  if (Platform.OS !== 'android') return;
  try {
    await Promise.all([
      setNotificationChannelAsync('default', {
        name: 'TinyOs Alerts',
        importance: AndroidImportance.HIGH,
        vibrationPattern: [0, 200, 150, 200],
        lightColor: '#9588D9',
      }),
      setNotificationChannelAsync('urgent', {
        name: 'Urgent & Incident Alerts',
        importance: AndroidImportance.MAX,
        vibrationPattern: [0, 350, 200, 350, 200, 350],
        lightColor: '#E15B64',
        bypassDnd: false,
      }),
      setNotificationChannelAsync('reports', {
        name: 'Daily Reports & Attendance',
        importance: AndroidImportance.HIGH,
        vibrationPattern: [0, 200, 120, 200],
        lightColor: '#9588D9',
      }),
      setNotificationChannelAsync('meetings', {
        name: 'Announcements & Meetings',
        importance: AndroidImportance.HIGH,
        vibrationPattern: [0, 220, 150, 220],
        lightColor: '#B39DDB',
      }),
      setNotificationChannelAsync('messages', {
        name: 'Messages',
        importance: AndroidImportance.HIGH,
        vibrationPattern: [0, 180, 120, 180],
        lightColor: '#9588D9',
      }),
    ]);
  } catch {
    // Ignore when native module is absent in tests
  }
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

async function persistExpoPushToken(
  token: string,
  userId?: string,
  organizationId?: string | null
): Promise<void> {
  if (!isSupabaseConfigured || !userId || !isUuid(userId)) return;
  if (!(await hasActiveSupabaseSession())) return;

  const platform: 'ios' | 'android' = Platform.OS === 'ios' ? 'ios' : 'android';
  const orgId = isUuid(organizationId) ? organizationId : null;
  const deviceName = Device.deviceName ?? Device.modelName ?? undefined;
  const appVersion = Constants.expoConfig?.version ?? undefined;

  try {
    const pushTokensTable = supabase.from('push_tokens' as never) as unknown as {
      upsert?: (
        values: Record<string, unknown>,
        opts?: { onConflict?: string }
      ) => PromiseLike<unknown>;
    };
    if (typeof pushTokensTable?.upsert === 'function') {
      await pushTokensTable.upsert(
        {
          user_id: userId,
          organization_id: orgId,
          expo_push_token: token,
          platform,
          device_name: deviceName ?? null,
          app_version: appVersion ?? null,
          is_active: true,
          last_seen_at: new Date().toISOString(),
        },
        { onConflict: 'user_id,expo_push_token' }
      );
    }
  } catch {
    // Ignore if migration hasn't been applied yet; fallback to users.expo_push_token below.
  }

  try {
    const usersTable = supabase.from('users');
    if (hasCallableMethod(usersTable, 'update')) {
      await usersTable.update({ expo_push_token: token }).eq('id', userId);
    }
  } catch {
    // Non-fatal
  }
}

/**
 * Registers Android notification channels, optionally requests permission at an intentional
 * user moment (never on unauthenticated launch), and stores the Expo Push Token backed by
 * APNs (iOS) or FCM v1 (Android) in Supabase.
 */
export async function registerForPushNotificationsAsync(
  userId?: string,
  organizationId?: string | null,
  options?: RegisterPushOptions
): Promise<PushRegistrationResult> {
  if (Platform.OS === 'web') {
    return { status: 'unavailable', token: null, reason: 'Push notifications are mobile-only.' };
  }

  const promptIfUndetermined = options?.promptIfUndetermined ?? true;

  try {
    await ensureAndroidNotificationChannels();

    const existing = await getPermissionsAsync();
    let finalStatus = existing.status;

    if (finalStatus !== 'granted') {
      if (!promptIfUndetermined) {
        return {
          status: finalStatus === 'denied' ? 'denied' : 'undetermined',
          token: null,
        };
      }
      if (userId) markPushPromptedForUser(userId);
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
        reason: 'Enable notifications in device Settings to receive announcements, meetings, and child alerts.',
      };
    }

    if (!Device.isDevice) {
      return {
        status: 'granted',
        token: null,
        reason: 'Local notifications work here; remote APNs/FCM push tokens require a physical device.',
      };
    }

    const projectId =
      Constants.expoConfig?.extra?.eas?.projectId ??
      (Constants as unknown as { easConfig?: { projectId?: string } }).easConfig?.projectId;

    const tokenResponse = await getExpoPushTokenAsync(projectId ? { projectId } : undefined);
    const token = tokenResponse.data;
    appStorage.set(PUSH_TOKEN_STORAGE_KEY, token);

    await persistExpoPushToken(token, userId, organizationId);

    return { status: 'granted', token };
  } catch (err) {
    const message = err instanceof Error ? err.message : 'Unable to register push notifications';
    return { status: 'unavailable', token: null, reason: message };
  }
}

/**
 * Deactivates this device's push token on sign-out so shared tablets or signed-out phones
 * stop receiving alerts intended for the previous user.
 */
export async function unregisterPushTokenAsync(userId?: string): Promise<void> {
  const token = getCachedExpoPushToken();
  appStorage.remove(PUSH_TOKEN_STORAGE_KEY);
  if (!token || !isSupabaseConfigured || !userId || !isUuid(userId)) return;
  if (!(await hasActiveSupabaseSession())) return;

  try {
    const pushTokensTable = supabase.from('push_tokens' as never) as unknown as {
      update?: (values: Record<string, unknown>) => {
        eq: (column: string, value: string) => {
          eq: (column: string, value: string) => PromiseLike<unknown>;
        };
      };
    };
    if (typeof pushTokensTable?.update === 'function') {
      await pushTokensTable
        .update({ is_active: false })
        .eq('user_id', userId)
        .eq('expo_push_token', token);
    }
  } catch {
    // Non-fatal
  }

  try {
    const usersTable = supabase.from('users');
    if (hasCallableMethod(usersTable, 'update')) {
      await usersTable
        .update({ expo_push_token: null })
        .eq('id', userId)
        .eq('expo_push_token', token);
    }
  } catch {
    // Non-fatal
  }
}

/**
 * Dispatches a push + in-app notification via Supabase Edge Function `send-notification`.
 * Safely no-ops offline, in demo mode, or in Jest without throwing or blocking UI mutations.
 */
export async function dispatchPushNotification(params: DispatchPushParams): Promise<boolean> {
  if (process.env.JEST_WORKER_ID) return false;
  if (!isSupabaseConfigured || !isUuid(params.organizationId)) return false;
  if (!params.target && (!params.recipientUserIds || params.recipientUserIds.length === 0)) {
    return false;
  }
  if (!(await hasActiveSupabaseSession())) return false;
  if (!hasCallableMethod(supabase.functions, 'invoke')) return false;

  try {
    const { error } = await supabase.functions.invoke('send-notification', {
      body: {
        organizationId: params.organizationId,
        target: params.target,
        recipientUserIds: params.recipientUserIds,
        title: params.title,
        body: params.body,
        priority: params.priority ?? 'normal',
        channels: params.channels ?? ['push'],
        eventKey: params.eventKey,
        category: params.category,
        channelId: params.channelId,
        routeByRole: params.routeByRole,
        data: params.data ?? {},
      },
    });
    return !error;
  } catch {
    return false;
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

  const reg = await registerForPushNotificationsAsync(params?.userId, params?.organizationId, {
    promptIfUndetermined: true,
  });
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
      ? 'Center announcements, ratio notices, and meeting alerts are verified on this device.'
      : params?.role === 'teacher'
        ? 'Saplings alerts, absence notices, and meeting reminders are verified on this device.'
        : 'Child check-ins, daily reports, announcements, and meetings are verified on this device.';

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
      channelId: 'default',
    },
  });

  if (
    isSupabaseConfigured &&
    params?.userId &&
    isUuid(params.userId) &&
    params?.organizationId &&
    isUuid(params.organizationId) &&
    reg.token
  ) {
    const dispatched = await dispatchPushNotification({
      organizationId: params.organizationId,
      recipientUserIds: [params.userId],
      title: 'TinyOs Remote Push Test',
      body: 'Remote push delivery via APNs / FCM & Expo is verified.',
      eventKey: 'test',
      category: 'reminder',
      channelId: 'default',
      data: { route: targetRoute },
    });
    if (dispatched) {
      return {
        ok: true,
        mode: 'remote',
        message: 'Scheduled local test alert and dispatched remote push notification.',
      };
    }
  }

  return {
    ok: true,
    mode: 'local',
    message: reg.token
      ? 'Test notification arriving in ~2s (push token registered).'
      : 'Local test notification arriving in ~2s.',
  };
}
