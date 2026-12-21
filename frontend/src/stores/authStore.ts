import type { Session } from '@supabase/supabase-js';
import { create } from 'zustand';

import { authService, extractLinkedProviders, ProfileRoleError } from '@/lib/auth/authService';
import {
  extractAuthErrorDetails,
  mapAuthError,
  normalizeInviteCode,
  type RawAuthErrorDetails,
} from '@/lib/auth/validation';
import { unregisterPushTokenAsync } from '@/lib/notifications';
import { queryClient } from '@/lib/queryClient';
import { appStorage, clearSessionStorage } from '@/lib/storage';
import { clearSecureSessionTokens } from '@/lib/supabase';
import type {
  AppUser,
  AuthProviderId,
  CenterInvite,
  Classroom,
  InviteLookupResult,
  Membership,
  UserRole,
} from '@/lib/types/domain';
import { useAppStore } from '@/stores/appStore';

export type AuthStatus =
  | 'unauthenticated'
  | 'verify_email'
  | 'complete_profile'
  | 'mfa_required'
  | 'role_picker'
  | 'profile_error'
  | 'authenticated'
  | 'signed_out';

export type SignOutReason = 'user' | 'expired' | null;

const STORAGE_AUTO_LOCK_KEY = 'TINYOS_AUTO_LOCK_MINUTES';
const STORAGE_KIOSK_PIN_KEY = 'TINYOS_HAS_KIOSK_PIN';
const STORAGE_ACTIVE_MEMBERSHIP_KEY = 'TINYOS_ACTIVE_MEMBERSHIP_ID';

const MAX_FAILED_LOGIN_ATTEMPTS = 5;
const LOGIN_LOCKOUT_MS = 60_000;

function offlineAuthError(): string | null {
  if (!useAppStore.getState().isOnline) {
    return "You're offline. Reconnect to the internet to continue.";
  }
  return null;
}

interface PendingRegistration {
  accountType: UserRole;
  fullName: string;
  acceptTerms: boolean;
  inviteCode?: string;
  centerName?: string;
  country?: string;
  timezone?: string;
}

function syncUserToAppStore(user: AppUser, membership: Membership): void {
  const autoLockMinutes =
    Number(appStorage.getString(STORAGE_AUTO_LOCK_KEY) ?? '') || user.autoLockMinutes || 5;
  const hasKioskPin =
    appStorage.getString(STORAGE_KIOSK_PIN_KEY) === '1' || Boolean(user.hasKioskPin);

  appStorage.set(STORAGE_ACTIVE_MEMBERSHIP_KEY, membership.id);
  const effectiveCenterId = (membership.centerId ?? membership.organizationId ?? '').trim();

  const syncedUser: AppUser = {
    ...user,
    organizationId: effectiveCenterId,
    centerId: effectiveCenterId || null,
    role: membership.role,
    assignedClassroomIds: membership.classroomIds,
    childIds: membership.childIds,
    autoLockMinutes,
    hasKioskPin,
  };

  useAppStore.setState((state) => {
    const sameOrg = state.organization.id === effectiveCenterId;
    return {
      currentUser: syncedUser,
      isLocked: false,
      organization: {
        ...state.organization,
        id: effectiveCenterId || state.organization.id,
        name: membership.organizationName || state.organization.name,
      },
      sites: sameOrg ? state.sites : state.sites.filter((s) => s.organizationId === effectiveCenterId),
      classrooms: sameOrg
        ? state.classrooms
        : state.classrooms.filter((c) => (c.centerId ?? c.organizationId) === effectiveCenterId),
      children: sameOrg
        ? state.children
        : state.children.filter((c) => (c.centerId ?? c.organizationId) === effectiveCenterId),
      pickups: sameOrg ? state.pickups : state.pickups.filter((p) => p.organizationId === effectiveCenterId),
      attendance: sameOrg
        ? state.attendance
        : state.attendance.filter((a) => a.organizationId === effectiveCenterId),
      activityLogs: sameOrg
        ? state.activityLogs
        : state.activityLogs.filter((l) => l.organizationId === effectiveCenterId),
      invoices: sameOrg
        ? state.invoices
        : state.invoices.filter((i) => i.organizationId === effectiveCenterId),
      payments: sameOrg
        ? state.payments
        : state.payments.filter((p) => p.organizationId === effectiveCenterId),
      ledger: sameOrg ? state.ledger : state.ledger.filter((e) => e.organizationId === effectiveCenterId),
      activeChildId: membership.childIds[0] ?? null,
      activeClassroomId:
        membership.classroomIds[0] ?? (sameOrg ? state.classrooms[0]?.id ?? null : null),
    };
  });

  if (useAppStore.getState().isOnline) {
    useAppStore.getState().refreshWorkspaceData().catch(() => {});
  }
}

type MembershipLookupResult =
  | {
      status: 'ok';
      userBase: AppUser;
      memberships: Membership[];
      linkedProviders: AuthProviderId[];
      rawRole: string | null;
    }
  | {
      status: 'incomplete';
      hasProfileRow: boolean;
      rawRole: string | null;
    };

async function resolveMembershipLookup(params: {
  userId: string;
  email: string;
  fullName?: string;
  linkedProviders?: AuthProviderId[];
}): Promise<MembershipLookupResult> {
  const authoritative = await authService.fetchAuthoritativeMemberships(params.userId);
  if (!authoritative || authoritative.memberships.length === 0) {
    return {
      status: 'incomplete',
      hasProfileRow: Boolean(authoritative?.hasProfileRow),
      rawRole: authoritative?.rawRole ?? null,
    };
  }

  const profile = authoritative.profile;
  const primary = authoritative.memberships[0];
  const rawPrefs = (profile?.notification_preferences as Record<string, unknown> | null) ?? {};
  const providers =
    authoritative.linkedProviders.length > 0
      ? authoritative.linkedProviders
      : (params.linkedProviders ?? ['email']);

  const userBase: AppUser = {
    id: params.userId,
    organizationId: profile?.organization_id ?? primary.organizationId,
    email: profile?.email ?? params.email,
    fullName:
      profile?.full_name ??
      params.fullName ??
      (authoritative.authUser?.user_metadata?.full_name as string | undefined) ??
      params.email.split('@')[0] ??
      'TinyOs Member',
    phone: profile?.phone ?? undefined,
    role: primary.role,
    assignedClassroomIds: primary.classroomIds,
    childIds: primary.childIds,
    locale: 'en',
    authProvider: providers[0],
    authProviders: providers,
    biometricEnabled: Boolean(profile?.biometric_enabled),
    autoLockMinutes: profile?.auto_lock_minutes ?? 5,
    consentSignedAt: authoritative.consentSignedAt,
    quietHoursStart: profile?.quiet_hours_start ?? '21:00',
    quietHoursEnd: profile?.quiet_hours_end ?? '07:00',
    notificationPreferences: {
      push: rawPrefs.push !== false,
      email: rawPrefs.email !== false,
      sms: Boolean(rawPrefs.sms),
      emergencyBypass: rawPrefs.emergency_bypass !== false,
    },
  };

  return {
    status: 'ok',
    userBase,
    memberships: authoritative.memberships,
    linkedProviders: providers,
    rawRole: authoritative.rawRole ?? primary.role,
  };
}

async function resolveMembershipsForUser(params: {
  userId: string;
  email: string;
  fullName?: string;
  linkedProviders?: AuthProviderId[];
}): Promise<{
  userBase: AppUser;
  memberships: Membership[];
  linkedProviders: AuthProviderId[];
  rawRole: string | null;
} | null> {
  const result = await resolveMembershipLookup(params);
  if (result.status !== 'ok') {
    return null;
  }
  return {
    userBase: result.userBase,
    memberships: result.memberships,
    linkedProviders: result.linkedProviders,
    rawRole: result.rawRole,
  };
}

function buildPendingProfileUser(params: {
  userId: string;
  email: string;
  fullName?: string;
  providers: AuthProviderId[];
}): AppUser {
  return {
    id: params.userId,
    organizationId: '',
    email: params.email,
    fullName: params.fullName ?? '',
    role: 'parent',
    assignedClassroomIds: [],
    childIds: [],
    locale: 'en',
    authProvider: params.providers[0] ?? 'email',
    authProviders: params.providers,
    biometricEnabled: false,
    autoLockMinutes: 5,
    consentSignedAt: null,
    quietHoursStart: '21:00',
    quietHoursEnd: '07:00',
    notificationPreferences: {
      push: true,
      email: true,
      sms: false,
      emergencyBypass: true,
    },
  };
}

export type RawAuthErrorRecord = RawAuthErrorDetails & {
  source: string;
  timestamp: string;
};

interface AuthState {
  session: Session | null;
  initialized: boolean;
  loading: boolean;
  profileLoading: boolean;
  profileError: string | null;
  rawRole: string | null;
  isSigningOut: boolean;
  status: AuthStatus;
  signOutReason: SignOutReason;
  debugAuthEnabled: boolean;
  lastRawAuthError: RawAuthErrorRecord | null;
  authDeepLinkError: string | null;
  pendingDeepLink: string | null;
  pendingVerificationEmail: string | null;
  pendingRecoveryEmail: string | null;
  pendingRegistration: PendingRegistration | null;
  pendingWizard: {
    fullName: string;
    email: string;
    centerName: string;
    country: string;
    timezone: string;
    organizationId?: string;
    siteId?: string;
  } | null;
  mfaFactorId: string | null;
  pendingUser: AppUser | null;
  linkedProviders: AuthProviderId[];
  memberships: Membership[];
  activeMembership: Membership | null;
  invites: CenterInvite[];
  failedAttempts: number;
  lockoutUntil: number | null;
  autoLockMinutes: number;
  lastBackgroundAt: number | null;
  hasKioskPin: boolean;

  bootstrapSession: () => Promise<void>;
  retryProfileLoad: () => Promise<void>;
  hydrateAuthDeepLink: (
    url: string,
    fallbackType?: 'recovery' | 'email' | 'magiclink'
  ) => Promise<{ ok: boolean; handled: boolean; error?: string; type?: string }>;
  setSession: (session: Session | null) => void;
  setPendingDeepLink: (link: string | null) => void;
  consumePendingDeepLink: () => string | null;

  signInWithPassword: (
    email: string,
    password: string
  ) => Promise<{ ok: true; next: AuthStatus } | { ok: false; error: string }>;

  signUpWithEmail: (input: {
    fullName: string;
    email: string;
    password: string;
    accountType: UserRole;
    inviteCode?: string;
    centerName?: string;
    country?: string;
    timezone?: string;
    acceptTerms: boolean;
  }) => Promise<
    | { ok: true; needsVerification: boolean; next: AuthStatus; role?: UserRole }
    | { ok: false; error: string }
  >;

  signInWithOAuth: (
    provider: 'apple' | 'google'
  ) => Promise<
    | { ok: true; next: AuthStatus }
    | { ok: false; canceled: true }
    | { ok: false; canceled?: false; error: string }
  >;

  completeProfile: (input: {
    fullName: string;
    accountType: UserRole;
    inviteCode?: string;
    centerName?: string;
    country?: string;
    timezone?: string;
    acceptTerms: boolean;
  }) => Promise<{ ok: true; role: UserRole } | { ok: false; error: string }>;

  verifyMfaCode: (code: string) => Promise<{ ok: boolean; error?: string }>;

  signUpAdminAccount: (input: {
    fullName: string;
    email: string;
    password: string;
    centerName: string;
    country: string;
    timezone: string;
  }) => Promise<{ ok: true; needsVerification: boolean } | { ok: false; error: string }>;

  completeAdminWizard: (input: {
    classroomName: string;
    ageGroup: Classroom['ageGroup'];
    capacity: number;
    targetRatioChildren: number;
    firstStaffEmail?: string;
    firstStaffPhone?: string;
  }) => Promise<{ ok: boolean; inviteCode?: string; error?: string }>;

  resendVerificationEmail: () => Promise<{ ok: boolean; error?: string }>;
  resendOtp: (explicitEmail?: string) => Promise<{ ok: boolean; error?: string }>;
  verifyEmailOtp: (
    code: string,
    explicitEmail?: string
  ) => Promise<{ ok: true; next: AuthStatus; role?: UserRole } | { ok: false; error: string }>;
  checkAndAdvanceVerification: () => Promise<boolean>;

  requestPasswordReset: (email: string) => Promise<{ ok: boolean; error?: string }>;
  verifyRecoveryOtp: (
    email: string,
    code: string
  ) => Promise<{ ok: boolean; error?: string }>;
  updatePassword: (newPassword: string) => Promise<{ ok: boolean; error?: string }>;
  changePassword: (
    currentPassword: string,
    newPassword: string
  ) => Promise<{ ok: boolean; error?: string }>;
  deleteAccount: (currentPassword?: string) => Promise<{ ok: boolean; error?: string }>;

  lookupInvite: (rawCode: string) => Promise<InviteLookupResult>;
  redeemInvite: (input: {
    code: string;
    fullName: string;
    email: string;
    password?: string;
    childNameConfirmation?: string;
    provider?: 'email' | 'apple' | 'google';
  }) => Promise<
    { ok: true; needsVerification: boolean; role: UserRole } | { ok: false; error: string }
  >;

  selectMembership: (membershipId: string) => void;
  createInvite: (input: {
    role: 'teacher' | 'parent';
    deliveryChannel: 'email' | 'sms' | 'code';
    email?: string;
    phone?: string;
    classroomId?: string;
    childId?: string;
    expiresInHours: number;
  }) => Promise<CenterInvite>;
  revokeInvite: (inviteId: string) => Promise<void>;

  saveParentKioskPin: (pin: string) => Promise<void>;
  setAutoLockMinutes: (minutes: number) => void;
  recordBackgrounded: () => void;
  checkInactivityLock: () => void;

  signOut: (reason?: 'user' | 'expired') => Promise<void>;
  clearSignedOutState: () => void;
  setDebugAuthEnabled: (enabled: boolean) => void;
  clearLastRawAuthError: () => void;
  resetRateLimitForTest: () => void;
}

function buildRawAuthError(source: string, err: unknown): RawAuthErrorRecord {
  return {
    source,
    timestamp: new Date().toISOString(),
    ...extractAuthErrorDetails(err),
  };
}

const initialDebugAuth = process.env.EXPO_PUBLIC_DEBUG_AUTH === 'true';

const savedAutoLock = Number(appStorage.getString(STORAGE_AUTO_LOCK_KEY) ?? '5');
const initialAutoLock = Number.isFinite(savedAutoLock) && savedAutoLock >= 0 ? savedAutoLock : 5;

let activeBootstrapPromise: Promise<void> | null = null;
const processedDeepLinkPromises = new Map<
  string,
  Promise<{ ok: boolean; handled: boolean; error?: string; type?: string }>
>();
let activeDeepLinkPromise: Promise<unknown> | null = null;

export const useAuthStore = create<AuthState>((set, get) => ({
  session: null,
  initialized: false,
  loading: false,
  profileLoading: false,
  profileError: null,
  rawRole: null,
  isSigningOut: false,
  status: 'unauthenticated',
  signOutReason: null,
  debugAuthEnabled: initialDebugAuth,
  lastRawAuthError: null,
  authDeepLinkError: null,
  pendingDeepLink: null,
  pendingVerificationEmail: null,
  pendingRecoveryEmail: null,
  pendingRegistration: null,
  pendingWizard: null,
  mfaFactorId: null,
  pendingUser: null,
  linkedProviders: [],
  memberships: [],
  activeMembership: null,
  invites: [],
  failedAttempts: 0,
  lockoutUntil: null,
  autoLockMinutes: initialAutoLock,
  lastBackgroundAt: null,
  hasKioskPin: appStorage.getString(STORAGE_KIOSK_PIN_KEY) === '1',

  bootstrapSession: async () => {
    if (activeBootstrapPromise) {
      return activeBootstrapPromise;
    }

    activeBootstrapPromise = (async () => {
      try {
        const { session, user } = await authService.getSessionSnapshot();
        if (!session || !user) {
          useAppStore.getState().resetSessionData();
          set({
            session: null,
            initialized: true,
            profileLoading: false,
            profileError: null,
            rawRole: null,
            status: 'unauthenticated',
            pendingUser: null,
            memberships: [],
            activeMembership: null,
            linkedProviders: [],
          });
          return;
        }

        set({
          session,
          ...(get().initialized ? { profileLoading: true, profileError: null } : {}),
        });
        const providers = extractLinkedProviders(user);

        if (!user.email_confirmed_at && providers.includes('email')) {
          set({
            initialized: true,
            profileLoading: false,
            profileError: null,
            status: 'verify_email',
            pendingVerificationEmail: user.email ?? null,
            linkedProviders: providers,
          });
          return;
        }

        const mfa = await authService.checkAdminMfaRequired();
        const lookup = await resolveMembershipLookup({
          userId: user.id,
          email: user.email ?? '',
          fullName:
            typeof user.user_metadata?.full_name === 'string'
              ? user.user_metadata.full_name
              : undefined,
          linkedProviders: providers,
        });

        if (lookup.status === 'incomplete') {
          if (
            !lookup.hasProfileRow &&
            !providers.some((p) => p !== 'email') &&
            !get().pendingRegistration &&
            !get().pendingWizard
          ) {
            set({
              initialized: true,
              profileLoading: false,
              status: 'profile_error',
              profileError:
                'Missing profile row: no row was found in public.profiles, public.users, or public.roles for this account.',
              rawRole: lookup.rawRole,
              linkedProviders: providers,
              memberships: [],
              activeMembership: null,
            });
            return;
          }

          set({
            initialized: true,
            profileLoading: false,
            profileError: null,
            rawRole: lookup.rawRole,
            status: 'complete_profile',
            pendingUser: buildPendingProfileUser({
              userId: user.id,
              email: user.email ?? '',
              fullName:
                typeof user.user_metadata?.full_name === 'string'
                  ? user.user_metadata.full_name
                  : undefined,
              providers,
            }),
            linkedProviders: providers,
            memberships: [],
            activeMembership: null,
          });
          return;
        }

        const savedMembershipId = appStorage.getString(STORAGE_ACTIVE_MEMBERSHIP_KEY);
        const selected =
          lookup.memberships.find((m) => m.id === savedMembershipId) ?? lookup.memberships[0];

        if (mfa.required && mfa.factorId) {
          set({
            initialized: true,
            profileLoading: false,
            profileError: null,
            rawRole: lookup.rawRole,
            status: 'mfa_required',
            mfaFactorId: mfa.factorId,
            pendingUser: lookup.userBase,
            linkedProviders: lookup.linkedProviders,
            memberships: lookup.memberships,
            activeMembership: selected,
          });
          return;
        }

        if (lookup.memberships.length > 1 && !savedMembershipId) {
          set({
            initialized: true,
            profileLoading: false,
            profileError: null,
            rawRole: lookup.rawRole,
            status: 'role_picker',
            pendingUser: lookup.userBase,
            linkedProviders: lookup.linkedProviders,
            memberships: lookup.memberships,
            activeMembership: selected,
          });
          return;
        }

        syncUserToAppStore(lookup.userBase, selected);
        set({
          initialized: true,
          profileLoading: false,
          profileError: null,
          rawRole: lookup.rawRole,
          status: 'authenticated',
          pendingUser: null,
          linkedProviders: lookup.linkedProviders,
          memberships: lookup.memberships,
          activeMembership: selected,
        });
      } catch (err) {
        const currentSession = get().session;
        if (err instanceof ProfileRoleError || currentSession) {
          set({
            initialized: true,
            profileLoading: false,
            status: 'profile_error',
            profileError:
              err instanceof Error && err.message
                ? err.message
                : 'Unable to load profile or role assignment.',
            rawRole: err instanceof ProfileRoleError ? (err.rawRole ?? null) : null,
          });
          return;
        }

        useAppStore.getState().resetSessionData();
        set({
          initialized: true,
          profileLoading: false,
          profileError: null,
          rawRole: null,
          status: 'unauthenticated',
          memberships: [],
          activeMembership: null,
          pendingUser: null,
          linkedProviders: [],
        });
      } finally {
        activeBootstrapPromise = null;
      }
    })();

    return activeBootstrapPromise;
  },

  retryProfileLoad: async () => {
    set({ profileLoading: true, profileError: null });
    try {
      const { session, user } = await authService.getSessionSnapshot();
      if (!session || !user) {
        useAppStore.getState().resetSessionData();
        set({
          session: null,
          initialized: true,
          profileLoading: false,
          profileError: null,
          rawRole: null,
          status: 'unauthenticated',
          pendingUser: null,
          memberships: [],
          activeMembership: null,
          linkedProviders: [],
        });
        return;
      }

      set({ session });
      const providers = extractLinkedProviders(user);
      const mfa = await authService.checkAdminMfaRequired();
      const lookup = await resolveMembershipLookup({
        userId: user.id,
        email: user.email ?? '',
        fullName:
          typeof user.user_metadata?.full_name === 'string'
            ? user.user_metadata.full_name
            : undefined,
        linkedProviders: providers,
      });

      if (lookup.status === 'incomplete') {
        if (!lookup.hasProfileRow && !providers.some((p) => p !== 'email')) {
          set({
            initialized: true,
            profileLoading: false,
            status: 'profile_error',
            profileError:
              'Missing profile row: no row was found in public.profiles, public.users, or public.roles for this account.',
            rawRole: lookup.rawRole,
            linkedProviders: providers,
            memberships: [],
            activeMembership: null,
          });
          return;
        }
        set({
          initialized: true,
          profileLoading: false,
          profileError: null,
          rawRole: lookup.rawRole,
          status: 'complete_profile',
          pendingUser: buildPendingProfileUser({
            userId: user.id,
            email: user.email ?? '',
            fullName:
              typeof user.user_metadata?.full_name === 'string'
                ? user.user_metadata.full_name
                : undefined,
            providers,
          }),
          linkedProviders: providers,
          memberships: [],
          activeMembership: null,
        });
        return;
      }

      const savedMembershipId = appStorage.getString(STORAGE_ACTIVE_MEMBERSHIP_KEY);
      const selected =
        lookup.memberships.find((m) => m.id === savedMembershipId) ?? lookup.memberships[0];

      if (mfa.required && mfa.factorId) {
        set({
          initialized: true,
          profileLoading: false,
          profileError: null,
          rawRole: lookup.rawRole,
          status: 'mfa_required',
          mfaFactorId: mfa.factorId,
          pendingUser: lookup.userBase,
          linkedProviders: lookup.linkedProviders,
          memberships: lookup.memberships,
          activeMembership: selected,
        });
        return;
      }

      if (lookup.memberships.length > 1 && !savedMembershipId) {
        set({
          initialized: true,
          profileLoading: false,
          profileError: null,
          rawRole: lookup.rawRole,
          status: 'role_picker',
          pendingUser: lookup.userBase,
          linkedProviders: lookup.linkedProviders,
          memberships: lookup.memberships,
          activeMembership: selected,
        });
        return;
      }

      syncUserToAppStore(lookup.userBase, selected);
      set({
        initialized: true,
        profileLoading: false,
        profileError: null,
        rawRole: lookup.rawRole,
        status: 'authenticated',
        pendingUser: null,
        linkedProviders: lookup.linkedProviders,
        memberships: lookup.memberships,
        activeMembership: selected,
      });
    } catch (err) {
      set({
        initialized: true,
        profileLoading: false,
        status: 'profile_error',
        profileError:
          err instanceof Error && err.message
            ? err.message
            : 'Unable to load profile or role assignment.',
        rawRole: err instanceof ProfileRoleError ? (err.rawRole ?? null) : null,
      });
    }
  },

  setSession: (session) => {
    const prev = get().session;
    if (
      prev?.access_token === session?.access_token &&
      prev?.user?.id === session?.user?.id
    ) {
      return;
    }
    set({ session });
  },

  hydrateAuthDeepLink: async (url, fallbackType = 'email') => {
    const cacheKey = `${fallbackType}|${url.trim()}`;
    const existing = processedDeepLinkPromises.get(cacheKey);
    if (existing) {
      return existing;
    }

    let task: Promise<{ ok: boolean; handled: boolean; error?: string; type?: string }> | null = null;
    task = (async () => {
      set({ authDeepLinkError: null, lastRawAuthError: null });
      try {
        const res = await authService.establishSessionFromDeepLink(url, fallbackType);
        if (res.handled && res.session) {
          set({ session: res.session, authDeepLinkError: null });
        }
        return {
          ok: true,
          handled: res.handled,
          type: 'type' in res ? res.type : undefined,
        };
      } catch (err) {
        processedDeepLinkPromises.delete(cacheKey);
        const mapped = mapAuthError(err);
        set({
          lastRawAuthError: buildRawAuthError('hydrateAuthDeepLink', err),
          authDeepLinkError: mapped,
        });
        return { ok: false, handled: true, error: mapped };
      } finally {
        if (activeDeepLinkPromise === task) {
          activeDeepLinkPromise = null;
        }
      }
    })();

    processedDeepLinkPromises.set(cacheKey, task);
    activeDeepLinkPromise = task;
    return task;
  },

  setPendingDeepLink: (link) => set({ pendingDeepLink: link }),

  consumePendingDeepLink: () => {
    const link = get().pendingDeepLink;
    if (link) {
      set({ pendingDeepLink: null });
    }
    return link;
  },

  signInWithPassword: async (email, password) => {
    const offline = offlineAuthError();
    if (offline) {
      return { ok: false, error: offline };
    }
    const now = Date.now();
    const { lockoutUntil, failedAttempts } = get();
    if (lockoutUntil && now < lockoutUntil) {
      const waitSeconds = Math.max(1, Math.ceil((lockoutUntil - now) / 1000));
      return {
        ok: false,
        error: `Too many sign-in attempts. Wait ${waitSeconds}s before trying again.`,
      };
    }

    set({ loading: true, lastRawAuthError: null });
    try {
      const res = await authService.signInWithPassword(email, password);
      set({ session: res.session ?? null, failedAttempts: 0, lockoutUntil: null });
      const providers = extractLinkedProviders(res.user);

      if (!res.user.email_confirmed_at) {
        const cleanEmail = res.user.email ?? email.trim().toLowerCase();
        await authService.resendVerificationEmail(cleanEmail).catch(() => {});
        set({
          status: 'verify_email',
          pendingVerificationEmail: cleanEmail,
          linkedProviders: providers,
        });
        return { ok: true, next: 'verify_email' };
      }

      const mfa = await authService.checkAdminMfaRequired();
      const lookup = await resolveMembershipLookup({
        userId: res.user.id,
        email: res.user.email ?? email.trim().toLowerCase(),
        linkedProviders: providers,
      });

      if (lookup.status === 'incomplete') {
        if (!lookup.hasProfileRow && !get().pendingRegistration && !get().pendingWizard) {
          set({
            status: 'profile_error',
            profileError:
              'Missing profile row: no row was found in public.profiles, public.users, or public.roles for this account.',
            rawRole: lookup.rawRole,
            pendingUser: null,
            linkedProviders: providers,
            memberships: [],
            activeMembership: null,
          });
          return { ok: true, next: 'profile_error' };
        }

        set({
          status: 'complete_profile',
          profileError: null,
          rawRole: lookup.rawRole,
          pendingUser: buildPendingProfileUser({
            userId: res.user.id,
            email: res.user.email ?? email.trim().toLowerCase(),
            fullName:
              typeof res.user.user_metadata?.full_name === 'string'
                ? res.user.user_metadata.full_name
                : undefined,
            providers,
          }),
          linkedProviders: providers,
          memberships: [],
          activeMembership: null,
        });
        return { ok: true, next: 'complete_profile' };
      }

      if (mfa.required && mfa.factorId) {
        set({
          status: 'mfa_required',
          profileError: null,
          rawRole: lookup.rawRole,
          mfaFactorId: mfa.factorId,
          pendingUser: lookup.userBase,
          linkedProviders: lookup.linkedProviders,
          memberships: lookup.memberships,
          activeMembership: lookup.memberships[0],
        });
        return { ok: true, next: 'mfa_required' };
      }

      if (lookup.memberships.length > 1) {
        set({
          status: 'role_picker',
          profileError: null,
          rawRole: lookup.rawRole,
          pendingUser: lookup.userBase,
          linkedProviders: lookup.linkedProviders,
          memberships: lookup.memberships,
          activeMembership: lookup.memberships[0],
        });
        return { ok: true, next: 'role_picker' };
      }

      const primary = lookup.memberships[0];
      syncUserToAppStore(lookup.userBase, primary);
      set({
        status: 'authenticated',
        profileError: null,
        rawRole: lookup.rawRole,
        signOutReason: null,
        pendingUser: null,
        linkedProviders: lookup.linkedProviders,
        memberships: lookup.memberships,
        activeMembership: primary,
      });
      return { ok: true, next: 'authenticated' };
    } catch (err) {
      if (err instanceof ProfileRoleError) {
        set({
          status: 'profile_error',
          profileError: err.message,
          rawRole: err.rawRole ?? null,
          lastRawAuthError: buildRawAuthError('signInWithPassword', err),
        });
        return { ok: true, next: 'profile_error' };
      }
      const errMsg =
        err && typeof err === 'object' && 'message' in err
          ? String((err as { message?: unknown }).message ?? '').toLowerCase()
          : '';
      const errCode =
        err && typeof err === 'object' && 'code' in err
          ? String((err as { code?: unknown }).code ?? '').toLowerCase()
          : '';
      if (
        errMsg.includes('email not confirmed') ||
        errCode.includes('email_not_confirmed')
      ) {
        const cleanEmail = email.trim().toLowerCase();
        await authService.resendVerificationEmail(cleanEmail).catch(() => {});
        set({
          session: null,
          status: 'verify_email',
          pendingVerificationEmail: cleanEmail,
          failedAttempts: 0,
          lockoutUntil: null,
        });
        return { ok: true, next: 'verify_email' };
      }

      const nextAttempts = failedAttempts + 1;
      const shouldLock = nextAttempts >= MAX_FAILED_LOGIN_ATTEMPTS;
      set({
        failedAttempts: shouldLock ? 0 : nextAttempts,
        lockoutUntil: shouldLock ? Date.now() + LOGIN_LOCKOUT_MS : null,
        lastRawAuthError: buildRawAuthError('signInWithPassword', err),
      });
      return {
        ok: false,
        error: shouldLock
          ? 'Too many incorrect attempts. Sign-in is paused for 60 seconds.'
          : mapAuthError(err),
      };
    } finally {
      set({ loading: false });
    }
  },

  signUpWithEmail: async (input) => {
    const offline = offlineAuthError();
    if (offline) {
      return { ok: false, error: offline };
    }
    set({ loading: true });
    try {
      const cleanEmail = input.email.trim().toLowerCase();
      const cleanName = input.fullName.trim();
      const tz =
        input.timezone?.trim() ||
        Intl.DateTimeFormat().resolvedOptions().timeZone ||
        'America/Chicago';
      const normalizedCode = input.inviteCode ? normalizeInviteCode(input.inviteCode) : undefined;

      // Validate teacher invite before creating account so errors surface before verification wait
      if (input.accountType === 'teacher') {
        if (!normalizedCode) {
          return { ok: false, error: 'Teachers must enter a valid center invite code.' };
        }
        const preview = await authService.lookupInvite(normalizedCode);
        if (!preview?.valid || preview.role !== 'teacher') {
          return {
            ok: false,
            error: 'That invite code is invalid, expired, or not assigned to a teacher role.',
          };
        }
      }

      const signUpRes = await authService.signUpWithEmail(
        cleanEmail,
        input.password,
        cleanName,
        input.acceptTerms,
        input.accountType
      );

      if (signUpRes.session) {
        set({ session: signUpRes.session });
      }

      const pendingReg: PendingRegistration = {
        accountType: input.accountType,
        fullName: cleanName,
        acceptTerms: input.acceptTerms,
        inviteCode: normalizedCode,
        centerName: input.centerName?.trim(),
        country: input.country ?? 'United States',
        timezone: tz,
      };

      if (signUpRes.needsEmailVerification) {
        set({
          status: 'verify_email',
          pendingVerificationEmail: cleanEmail,
          pendingRegistration: pendingReg,
          linkedProviders: ['email'],
        });
        return {
          ok: true,
          needsVerification: true,
          next: 'verify_email',
          role: input.accountType,
        };
      }

      if (input.accountType === 'parent') {
        await authService.registerParentProfile({
          fullName: cleanName,
          acceptTerms: input.acceptTerms,
          timezone: tz,
        });
      } else if (input.accountType === 'teacher' && normalizedCode) {
        await authService.redeemInvite(normalizedCode);
      } else if (input.accountType === 'director' && input.centerName) {
        await authService.createOrganization({
          fullName: cleanName,
          centerName: input.centerName.trim(),
          country: input.country ?? 'United States',
          timezone: tz,
          locale: 'en',
        });
      }

      const resolved = await resolveMembershipsForUser({
        userId: signUpRes.user.id,
        email: cleanEmail,
        fullName: cleanName,
        linkedProviders: ['email'],
      });
      if (!resolved) {
        set({
          status: 'complete_profile',
          pendingUser: buildPendingProfileUser({
            userId: signUpRes.user.id,
            email: cleanEmail,
            fullName: cleanName,
            providers: ['email'],
          }),
          linkedProviders: ['email'],
        });
        return {
          ok: true,
          needsVerification: false,
          next: 'complete_profile',
        };
      }

      const primary = resolved.memberships[0];
      syncUserToAppStore(resolved.userBase, primary);
      set({
        status: 'authenticated',
        pendingRegistration: null,
        pendingVerificationEmail: null,
        pendingUser: null,
        linkedProviders: resolved.linkedProviders,
        memberships: resolved.memberships,
        activeMembership: primary,
      });
      return {
        ok: true,
        needsVerification: false,
        next: 'authenticated',
        role: primary.role,
      };
    } catch (err) {
      set({ lastRawAuthError: buildRawAuthError('signUpWithEmail', err) });
      return { ok: false, error: mapAuthError(err) };
    } finally {
      set({ loading: false });
    }
  },

  signInWithOAuth: async (provider) => {
    const offline = offlineAuthError();
    if (offline) {
      return { ok: false, error: offline };
    }
    set({ loading: true, lastRawAuthError: null });
    try {
      const oauthRes =
        provider === 'apple'
          ? await authService.signInWithApple()
          : await authService.signInWithGoogle();

      if (oauthRes.canceled) {
        return { ok: false, canceled: true };
      }

      set({ session: oauthRes.session ?? null });
      const providers = extractLinkedProviders(oauthRes.user);
      const mfa = await authService.checkAdminMfaRequired();
      const lookup = await resolveMembershipLookup({
        userId: oauthRes.user.id,
        email: oauthRes.email ?? oauthRes.user.email ?? '',
        fullName: oauthRes.fullName,
        linkedProviders: providers,
      });

      if (lookup.status === 'incomplete') {
        set({
          status: 'complete_profile',
          profileError: null,
          rawRole: lookup.rawRole,
          signOutReason: null,
          pendingUser: buildPendingProfileUser({
            userId: oauthRes.user.id,
            email: oauthRes.email ?? oauthRes.user.email ?? '',
            fullName: oauthRes.fullName,
            providers,
          }),
          linkedProviders: providers,
          memberships: [],
          activeMembership: null,
        });
        return { ok: true, next: 'complete_profile' };
      }

      if (mfa.required && mfa.factorId) {
        set({
          status: 'mfa_required',
          profileError: null,
          rawRole: lookup.rawRole,
          mfaFactorId: mfa.factorId,
          pendingUser: lookup.userBase,
          linkedProviders: lookup.linkedProviders,
          memberships: lookup.memberships,
          activeMembership: lookup.memberships[0],
        });
        return { ok: true, next: 'mfa_required' };
      }

      if (lookup.memberships.length > 1) {
        set({
          status: 'role_picker',
          profileError: null,
          rawRole: lookup.rawRole,
          pendingUser: lookup.userBase,
          linkedProviders: lookup.linkedProviders,
          memberships: lookup.memberships,
          activeMembership: lookup.memberships[0],
        });
        return { ok: true, next: 'role_picker' };
      }

      const primary = lookup.memberships[0];
      syncUserToAppStore(lookup.userBase, primary);
      set({
        status: 'authenticated',
        profileError: null,
        rawRole: lookup.rawRole,
        signOutReason: null,
        pendingUser: null,
        linkedProviders: lookup.linkedProviders,
        memberships: lookup.memberships,
        activeMembership: primary,
      });
      return { ok: true, next: 'authenticated' };
    } catch (err) {
      if (err instanceof ProfileRoleError) {
        set({
          status: 'profile_error',
          profileError: err.message,
          rawRole: err.rawRole ?? null,
          lastRawAuthError: buildRawAuthError(`signInWithOAuth:${provider}`, err),
        });
        return { ok: true, next: 'profile_error' };
      }
      set({ lastRawAuthError: buildRawAuthError(`signInWithOAuth:${provider}`, err) });
      return { ok: false, error: mapAuthError(err) };
    } finally {
      set({ loading: false });
    }
  },

  completeProfile: async (input) => {
    const offline = offlineAuthError();
    if (offline) {
      return { ok: false, error: offline };
    }
    set({ loading: true, lastRawAuthError: null });
    try {
      const { user } = await authService.getSessionSnapshot();
      const pending = get().pendingUser;
      const userId = user?.id ?? pending?.id;
      const email = user?.email ?? pending?.email ?? '';
      if (!userId) {
        return { ok: false, error: 'Your session expired. Please sign in again.' };
      }

      const cleanName = input.fullName.trim();
      const tz =
        input.timezone?.trim() ||
        Intl.DateTimeFormat().resolvedOptions().timeZone ||
        'America/Chicago';

      if (input.accountType === 'parent') {
        await authService.registerParentProfile({
          fullName: cleanName,
          acceptTerms: input.acceptTerms,
          timezone: tz,
        });
      } else if (input.accountType === 'teacher') {
        const code = normalizeInviteCode(input.inviteCode ?? '');
        if (!code) {
          return { ok: false, error: 'Teachers require an active invite code from their center.' };
        }
        await authService.redeemInvite(code);
      } else if (input.accountType === 'director') {
        if (!input.centerName?.trim()) {
          return { ok: false, error: 'Please enter your center or school name.' };
        }
        await authService.createOrganization({
          fullName: cleanName,
          centerName: input.centerName.trim(),
          country: input.country ?? 'United States',
          timezone: tz,
          locale: 'en',
        });
      }

      const providers = user ? extractLinkedProviders(user) : get().linkedProviders;
      const resolved = await resolveMembershipsForUser({
        userId,
        email,
        fullName: cleanName,
        linkedProviders: providers,
      });

      if (!resolved) {
        return { ok: false, error: 'Profile saved, but no active membership was returned yet.' };
      }

      const primary = resolved.memberships[0];
      syncUserToAppStore(
        {
          ...resolved.userBase,
          consentSignedAt: resolved.userBase.consentSignedAt ?? new Date().toISOString(),
        },
        primary
      );
      set({
        status: 'authenticated',
        signOutReason: null,
        pendingUser: null,
        linkedProviders: resolved.linkedProviders,
        memberships: resolved.memberships,
        activeMembership: primary,
      });
      return { ok: true, role: primary.role };
    } catch (err) {
      set({ lastRawAuthError: buildRawAuthError('completeProfile', err) });
      return { ok: false, error: mapAuthError(err) };
    } finally {
      set({ loading: false });
    }
  },

  verifyMfaCode: async (code) => {
    const { mfaFactorId, pendingUser, memberships, linkedProviders } = get();
    if (!mfaFactorId || !pendingUser || memberships.length === 0) {
      return { ok: false, error: 'No active MFA challenge.' };
    }
    try {
      const verified = await authService.verifyTotpCode(mfaFactorId, code);
      if (!verified) {
        return { ok: false, error: 'Code did not match. Try again.' };
      }
      if (memberships.length > 1) {
        set({ status: 'role_picker', mfaFactorId: null });
        return { ok: true };
      }
      syncUserToAppStore(pendingUser, memberships[0]);
      set({
        status: 'authenticated',
        mfaFactorId: null,
        pendingUser: null,
        linkedProviders,
        activeMembership: memberships[0],
      });
      return { ok: true };
    } catch (err) {
      set({ lastRawAuthError: buildRawAuthError('verifyMfaCode', err) });
      return { ok: false, error: mapAuthError(err) };
    }
  },

  signUpAdminAccount: async (input) => {
    set({ loading: true, lastRawAuthError: null });
    try {
      const cleanEmail = input.email.trim().toLowerCase();
      const signUpRes = await authService.signUpWithEmail(
        cleanEmail,
        input.password,
        input.fullName.trim(),
        true
      );

      if (!signUpRes.needsEmailVerification) {
        const created = await authService.createOrganization({
          fullName: input.fullName.trim(),
          centerName: input.centerName.trim(),
          country: input.country,
          timezone: input.timezone,
          locale: 'en',
        });

        set({
          status: 'verify_email',
          pendingVerificationEmail: cleanEmail,
          pendingRegistration: null,
          pendingWizard: {
            fullName: input.fullName.trim(),
            email: cleanEmail,
            centerName: input.centerName.trim(),
            country: input.country,
            timezone: input.timezone,
            organizationId: created?.organizationId,
            siteId: created?.siteId,
          },
        });
        return { ok: true, needsVerification: false };
      }

      set({
        status: 'verify_email',
        pendingVerificationEmail: cleanEmail,
        pendingRegistration: {
          accountType: 'director',
          fullName: input.fullName.trim(),
          acceptTerms: true,
          centerName: input.centerName.trim(),
          country: input.country,
          timezone: input.timezone,
        },
        pendingWizard: {
          fullName: input.fullName.trim(),
          email: cleanEmail,
          centerName: input.centerName.trim(),
          country: input.country,
          timezone: input.timezone,
        },
      });
      return { ok: true, needsVerification: true };
    } catch (err) {
      set({ lastRawAuthError: buildRawAuthError('signUpAdminAccount', err) });
      return { ok: false, error: mapAuthError(err) };
    } finally {
      set({ loading: false });
    }
  },

  completeAdminWizard: async (input) => {
    const wizard = get().pendingWizard;
    if (!wizard) {
      return { ok: false, error: 'Missing center details. Start setup again.' };
    }

    try {
      if (!wizard.organizationId) {
        await authService.createOrganization({
          fullName: wizard.fullName,
          centerName: wizard.centerName,
          country: wizard.country,
          timezone: wizard.timezone,
          locale: 'en',
          firstClassroom: {
            name: input.classroomName,
            ageGroup: input.ageGroup,
            capacity: input.capacity,
            targetRatioChildren: input.targetRatioChildren,
          },
        });
      }

      const sessionSnap = await authService.getSessionSnapshot();
      const userId = sessionSnap.user?.id;
      let resolved = userId
        ? await resolveMembershipsForUser({
            userId,
            email: wizard.email,
            fullName: wizard.fullName,
          })
        : null;

      if (!resolved) {
        return { ok: false, error: 'Could not verify your new center workspace.' };
      }

      let createdCode: string | undefined;
      if (input.firstStaffEmail || input.firstStaffPhone) {
        const invite = await authService.createInvite({
          organizationId: resolved.memberships[0].organizationId,
          role: 'teacher',
          deliveryChannel: input.firstStaffEmail ? 'email' : 'sms',
          email: input.firstStaffEmail,
          phone: input.firstStaffPhone,
          expiresInHours: 168,
        });
        createdCode = invite?.invite?.shortCode;
        resolved =
          (await resolveMembershipsForUser({
            userId: userId!,
            email: wizard.email,
            fullName: wizard.fullName,
          })) ?? resolved;
      }

      syncUserToAppStore(
        { ...resolved.userBase, consentSignedAt: new Date().toISOString() },
        resolved.memberships[0]
      );

      set({
        status: 'authenticated',
        pendingWizard: null,
        pendingRegistration: null,
        pendingVerificationEmail: null,
        linkedProviders: resolved.linkedProviders,
        memberships: resolved.memberships,
        activeMembership: resolved.memberships[0],
      });

      return { ok: true, inviteCode: createdCode };
    } catch (err) {
      set({ lastRawAuthError: buildRawAuthError('completeAdminWizard', err) });
      return { ok: false, error: mapAuthError(err) };
    }
  },

  resendVerificationEmail: async () => {
    return get().resendOtp();
  },

  resendOtp: async (explicitEmail) => {
    const offline = offlineAuthError();
    if (offline) return { ok: false, error: offline };
    const email = (explicitEmail ?? get().pendingVerificationEmail ?? '').trim().toLowerCase();
    if (!email) return { ok: false, error: 'No pending email to verify.' };
    try {
      await authService.resendVerificationEmail(email);
      return { ok: true };
    } catch (err) {
      set({ lastRawAuthError: buildRawAuthError('resendOtp', err) });
      return { ok: false, error: mapAuthError(err) };
    }
  },

  verifyEmailOtp: async (code, explicitEmail) => {
    const offline = offlineAuthError();
    if (offline) return { ok: false, error: offline };
    const cleanEmail = (explicitEmail ?? get().pendingVerificationEmail ?? '').trim().toLowerCase();
    const cleanCode = code.replace(/\D/g, '').slice(0, 8);
    if (!cleanEmail) {
      return { ok: false, error: 'Missing email address for verification.' };
    }
    if (cleanCode.length < 6 || cleanCode.length > 8) {
      return { ok: false, error: 'Enter the 6 to 8-digit verification code sent to your email.' };
    }

    set({ loading: true });
    try {
      const { session, user } = await authService.verifyEmailOtp(cleanEmail, cleanCode);
      set({ session: session ?? null });

      const { pendingRegistration, pendingWizard } = get();
      if (pendingRegistration) {
        if (pendingRegistration.accountType === 'parent') {
          await authService.registerParentProfile({
            fullName: pendingRegistration.fullName,
            acceptTerms: pendingRegistration.acceptTerms,
            timezone: pendingRegistration.timezone,
          });
        } else if (
          pendingRegistration.accountType === 'teacher' &&
          pendingRegistration.inviteCode
        ) {
          await authService.redeemInvite(pendingRegistration.inviteCode);
        } else if (
          pendingRegistration.accountType === 'director' &&
          pendingRegistration.centerName &&
          !pendingWizard?.organizationId
        ) {
          const created = await authService.createOrganization({
            fullName: pendingRegistration.fullName,
            centerName: pendingRegistration.centerName,
            country: pendingRegistration.country ?? 'United States',
            timezone: pendingRegistration.timezone ?? 'America/Chicago',
            locale: 'en',
          });
          if (pendingWizard) {
            set({
              pendingWizard: {
                ...pendingWizard,
                organizationId: created?.organizationId,
                siteId: created?.siteId,
              },
            });
          }
        }
      }

      if (pendingWizard) {
        set({
          pendingVerificationEmail: null,
          pendingRegistration: null,
        });
        return { ok: true, next: 'verify_email' };
      }

      const providers = extractLinkedProviders(user);
      const resolved = await resolveMembershipsForUser({
        userId: user.id,
        email: user.email ?? cleanEmail,
        fullName:
          pendingRegistration?.fullName ??
          (typeof user.user_metadata?.full_name === 'string'
            ? user.user_metadata.full_name
            : undefined),
        linkedProviders: providers,
      });

      if (!resolved) {
        set({
          status: 'complete_profile',
          pendingVerificationEmail: null,
          pendingRegistration: null,
          pendingUser: buildPendingProfileUser({
            userId: user.id,
            email: user.email ?? cleanEmail,
            fullName:
              pendingRegistration?.fullName ??
              (typeof user.user_metadata?.full_name === 'string'
                ? user.user_metadata.full_name
                : undefined),
            providers,
          }),
          linkedProviders: providers,
        });
        return { ok: true, next: 'complete_profile' };
      }

      const primary = resolved.memberships[0];
      syncUserToAppStore(resolved.userBase, primary);
      set({
        status: 'authenticated',
        pendingVerificationEmail: null,
        pendingRegistration: null,
        pendingUser: null,
        linkedProviders: resolved.linkedProviders,
        memberships: resolved.memberships,
        activeMembership: primary,
      });
      return { ok: true, next: 'authenticated', role: primary.role };
    } catch (err) {
      set({ lastRawAuthError: buildRawAuthError('verifyEmailOtp', err) });
      return { ok: false, error: mapAuthError(err) };
    } finally {
      set({ loading: false });
    }
  },

  checkAndAdvanceVerification: async () => {
    const verified = await authService.checkEmailVerified();
    if (!verified) return false;

    const { pendingRegistration, pendingWizard, pendingVerificationEmail } = get();
    const { session, user } = await authService.getSessionSnapshot();
    if (session) set({ session });
    const userId = user?.id;
    const email = user?.email ?? pendingVerificationEmail ?? '';

    if (pendingRegistration) {
      if (pendingRegistration.accountType === 'parent') {
        await authService.registerParentProfile({
          fullName: pendingRegistration.fullName,
          acceptTerms: pendingRegistration.acceptTerms,
          timezone: pendingRegistration.timezone,
        });
      } else if (
        pendingRegistration.accountType === 'teacher' &&
        pendingRegistration.inviteCode
      ) {
        await authService.redeemInvite(pendingRegistration.inviteCode);
      } else if (
        pendingRegistration.accountType === 'director' &&
        pendingRegistration.centerName &&
        !pendingWizard?.organizationId
      ) {
        const created = await authService.createOrganization({
          fullName: pendingRegistration.fullName,
          centerName: pendingRegistration.centerName,
          country: pendingRegistration.country ?? 'United States',
          timezone: pendingRegistration.timezone ?? 'America/Chicago',
          locale: 'en',
        });
        if (pendingWizard) {
          set({
            pendingWizard: {
              ...pendingWizard,
              organizationId: created?.organizationId,
              siteId: created?.siteId,
            },
          });
        }
      }
    }

    if (pendingWizard) {
      set({
        pendingVerificationEmail: null,
        pendingRegistration: null,
      });
      return true;
    }

    if (userId) {
      const resolved = await resolveMembershipsForUser({
        userId,
        email,
        fullName: pendingRegistration?.fullName,
      });
      if (resolved) {
        const primary = resolved.memberships[0];
        syncUserToAppStore(resolved.userBase, primary);
        set({
          status: 'authenticated',
          pendingVerificationEmail: null,
          pendingRegistration: null,
          linkedProviders: resolved.linkedProviders,
          memberships: resolved.memberships,
          activeMembership: primary,
        });
        return true;
      }

      set({
        status: 'complete_profile',
        pendingVerificationEmail: null,
        pendingRegistration: null,
        pendingUser: buildPendingProfileUser({
          userId,
          email,
          fullName: pendingRegistration?.fullName,
          providers: ['email'],
        }),
      });
      return true;
    }

    set({ status: 'complete_profile', pendingVerificationEmail: null });
    return true;
  },

  requestPasswordReset: async (email) => {
    const offline = offlineAuthError();
    if (offline) return { ok: false, error: offline };
    set({ loading: true });
    try {
      const cleanEmail = email.trim().toLowerCase();
      await authService.requestPasswordReset(cleanEmail);
      set({ pendingRecoveryEmail: cleanEmail });
      return { ok: true };
    } catch (err) {
      set({ lastRawAuthError: buildRawAuthError('requestPasswordReset', err) });
      return { ok: false, error: mapAuthError(err) };
    } finally {
      set({ loading: false });
    }
  },

  verifyRecoveryOtp: async (email, code) => {
    const offline = offlineAuthError();
    if (offline) return { ok: false, error: offline };
    const cleanEmail = email.trim().toLowerCase();
    const cleanCode = code.replace(/\D/g, '').slice(0, 8);
    if (cleanCode.length < 6 || cleanCode.length > 8) {
      return { ok: false, error: 'Enter the 6 to 8-digit recovery code from your email.' };
    }
    set({ loading: true, lastRawAuthError: null, authDeepLinkError: null });
    try {
      const { session } = await authService.verifyRecoveryOtp(cleanEmail, cleanCode);
      set({ session: session ?? null, pendingRecoveryEmail: cleanEmail });
      return { ok: true };
    } catch (err) {
      set({ lastRawAuthError: buildRawAuthError('verifyRecoveryOtp', err) });
      return { ok: false, error: mapAuthError(err) };
    } finally {
      set({ loading: false });
    }
  },

  updatePassword: async (newPassword) => {
    const offline = offlineAuthError();
    if (offline) return { ok: false, error: offline };
    set({ loading: true, lastRawAuthError: null, authDeepLinkError: null });
    try {
      if (activeDeepLinkPromise) {
        await activeDeepLinkPromise.catch(() => {});
      }
      await authService.updatePassword(newPassword);
      set({ isSigningOut: true });
      try {
        await authService.signOut().catch(() => {});
      } finally {
        useAppStore.getState().resetSessionData();
        set({
          isSigningOut: false,
          session: null,
          status: 'unauthenticated',
          pendingRecoveryEmail: null,
          pendingUser: null,
          memberships: [],
          activeMembership: null,
          profileError: null,
        });
      }
      return { ok: true };
    } catch (err) {
      set({ lastRawAuthError: buildRawAuthError('updatePassword', err) });
      return { ok: false, error: mapAuthError(err) };
    } finally {
      set({ loading: false });
    }
  },

  changePassword: async (currentPassword, newPassword) => {
    set({ loading: true, lastRawAuthError: null });
    try {
      await authService.changePassword(currentPassword, newPassword);
      return { ok: true };
    } catch (err) {
      set({ lastRawAuthError: buildRawAuthError('changePassword', err) });
      return { ok: false, error: mapAuthError(err) };
    } finally {
      set({ loading: false });
    }
  },

  deleteAccount: async (currentPassword) => {
    set({ loading: true, lastRawAuthError: null });
    try {
      const orgId = useAppStore.getState().currentUser?.organizationId;
      await authService.deleteAccount({
        currentPassword,
        organizationId: orgId || undefined,
      });
      queryClient.clear();
      clearSessionStorage();
      await clearSecureSessionTokens().catch(() => {});
      useAppStore.getState().resetSessionData();
      set({
        session: null,
        status: 'unauthenticated',
        signOutReason: null,
        pendingDeepLink: null,
        pendingVerificationEmail: null,
        pendingRecoveryEmail: null,
        pendingRegistration: null,
        pendingWizard: null,
        mfaFactorId: null,
        pendingUser: null,
        linkedProviders: [],
        memberships: [],
        activeMembership: null,
        invites: [],
        failedAttempts: 0,
        lockoutUntil: null,
      });
      return { ok: true };
    } catch (err) {
      set({ lastRawAuthError: buildRawAuthError('deleteAccount', err) });
      return { ok: false, error: mapAuthError(err) };
    } finally {
      set({ loading: false });
    }
  },

  lookupInvite: async (rawCode) => {
    const code = normalizeInviteCode(rawCode);
    if (code.length < 4) {
      return { valid: false, status: 'invalid' };
    }
    try {
      const res = await authService.lookupInvite(code);
      return res as InviteLookupResult;
    } catch {
      return { valid: false, status: 'invalid' };
    }
  },

  redeemInvite: async (input) => {
    const code = normalizeInviteCode(input.code);
    const lookup = await get().lookupInvite(code);
    if (!lookup.valid || !lookup.role) {
      return {
        ok: false,
        error: 'This invite code is expired, already used, or no longer valid.',
      };
    }

    set({ loading: true });
    try {
      let needsVerification = false;

      if (input.provider === 'apple') {
        const res = await authService.signInWithApple();
        if (res.canceled) {
          return { ok: false, error: 'Apple sign-in was canceled.' };
        }
      } else if (input.provider === 'google') {
        const res = await authService.signInWithGoogle();
        if (res.canceled) {
          return { ok: false, error: 'Google sign-in was canceled.' };
        }
      } else if (input.password) {
        const signUpRes = await authService.signUpWithEmail(
          input.email,
          input.password,
          input.fullName,
          true
        );
        needsVerification = signUpRes.needsEmailVerification;
      }

      if (needsVerification) {
        set({
          status: 'verify_email',
          pendingVerificationEmail: input.email.trim().toLowerCase(),
          pendingRegistration: {
            accountType: lookup.role,
            fullName: input.fullName.trim(),
            acceptTerms: true,
            inviteCode: code,
          },
        });
        return { ok: true, needsVerification: true, role: lookup.role };
      }

      const redeemed = await authService.redeemInvite(code, input.childNameConfirmation);
      const { user } = await authService.getSessionSnapshot();
      const userId = user?.id;
      const role = (redeemed?.role ?? lookup.role) as UserRole;

      if (userId) {
        const resolved = await resolveMembershipsForUser({
          userId,
          email: input.email || user.email || '',
          fullName: input.fullName,
        });
        if (resolved) {
          syncUserToAppStore(resolved.userBase, resolved.memberships[0]);
          set({
            status: 'authenticated',
            linkedProviders: resolved.linkedProviders,
            memberships: resolved.memberships,
            activeMembership: resolved.memberships[0],
          });
          return { ok: true, needsVerification: false, role: resolved.memberships[0].role };
        }
      }

      return { ok: true, needsVerification: false, role };
    } catch (err) {
      set({ lastRawAuthError: buildRawAuthError('redeemInvite', err) });
      return { ok: false, error: mapAuthError(err) };
    } finally {
      set({ loading: false });
    }
  },

  selectMembership: (membershipId) => {
    const { memberships, pendingUser } = get();
    const target = memberships.find((m) => m.id === membershipId);
    if (!target) return;
    const baseUser = pendingUser ?? useAppStore.getState().currentUser;
    if (!baseUser) return;
    syncUserToAppStore(baseUser, target);
    set({
      status: 'authenticated',
      pendingUser: null,
      activeMembership: target,
    });
  },

  createInvite: async (input) => {
    if (useAppStore.getState().currentUser?.role !== 'director') {
      throw new Error('Only center administrators can issue invites.');
    }
    const orgId =
      useAppStore.getState().currentUser?.organizationId ??
      get().activeMembership?.organizationId ??
      '';
    const res = await authService.createInvite({
      organizationId: orgId,
      ...input,
    });
    const createdInvite = res.invite as CenterInvite;
    set((state) => ({ invites: [createdInvite, ...state.invites] }));
    return createdInvite;
  },

  revokeInvite: async (inviteId) => {
    if (useAppStore.getState().currentUser?.role !== 'director') {
      throw new Error('Only center administrators can revoke invites.');
    }
    await authService.revokeInvite(inviteId);
    set((state) => ({
      invites: state.invites.map((i) =>
        i.id === inviteId ? { ...i, revokedAt: new Date().toISOString() } : i
      ),
    }));
  },

  saveParentKioskPin: async (pin) => {
    await authService.saveParentKioskPin(pin);
    appStorage.set(STORAGE_KIOSK_PIN_KEY, '1');
    set({ hasKioskPin: true });
    useAppStore.setState((s) => ({
      currentUser: s.currentUser ? { ...s.currentUser, hasKioskPin: true } : null,
    }));
  },

  setAutoLockMinutes: (minutes) => {
    appStorage.set(STORAGE_AUTO_LOCK_KEY, String(minutes));
    set({ autoLockMinutes: minutes });
    useAppStore.setState((s) => ({
      currentUser: s.currentUser ? { ...s.currentUser, autoLockMinutes: minutes } : null,
    }));
  },

  recordBackgrounded: () => set({ lastBackgroundAt: Date.now() }),

  checkInactivityLock: () => {
    const { lastBackgroundAt, autoLockMinutes } = get();
    const user = useAppStore.getState().currentUser;
    if (!user || !user.biometricEnabled || !lastBackgroundAt || autoLockMinutes <= 0) return;
    const elapsedMs = Date.now() - lastBackgroundAt;
    if (elapsedMs >= autoLockMinutes * 60_000) {
      useAppStore.getState().setLocked(true);
    }
    set({ lastBackgroundAt: null });
  },

  signOut: async (reason = 'user') => {
    set({ isSigningOut: true });
    try {
      const currentUserId = useAppStore.getState().currentUser?.id;
      await unregisterPushTokenAsync(currentUserId).catch(() => {});
      await authService.signOut();
      useAppStore.getState().resetSessionData();
      queryClient.clear();
      clearSessionStorage();
      set({
        session: null,
        profileLoading: false,
        profileError: null,
        rawRole: null,
        status: 'signed_out',
        signOutReason: reason,
        pendingDeepLink: null,
        pendingVerificationEmail: null,
        pendingRecoveryEmail: null,
        pendingRegistration: null,
        pendingWizard: null,
        mfaFactorId: null,
        pendingUser: null,
        linkedProviders: [],
        memberships: [],
        activeMembership: null,
        invites: [],
        lastBackgroundAt: null,
      });
    } finally {
      set({ isSigningOut: false });
    }
  },

  clearSignedOutState: () =>
    set({
      status: 'unauthenticated',
      signOutReason: null,
    }),

  setDebugAuthEnabled: (enabled) => set({ debugAuthEnabled: enabled }),

  clearLastRawAuthError: () => set({ lastRawAuthError: null, authDeepLinkError: null }),

  resetRateLimitForTest: () => set({ failedAttempts: 0, lockoutUntil: null }),
}));
