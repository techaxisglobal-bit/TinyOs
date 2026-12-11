import { create } from 'zustand';

import { authService } from '@/lib/auth/authService';
import { mapAuthError, normalizeInviteCode } from '@/lib/auth/validation';
import { DEMO_CHILDREN, DEMO_CLASSROOMS, DEMO_ORG, DEMO_SITES, DEMO_USERS } from '@/lib/demoSeed';
import i18n from '@/lib/i18n';
import { queryClient } from '@/lib/queryClient';
import { appStorage, clearSessionStorage } from '@/lib/storage';
import { isSupabaseConfigured, supabase } from '@/lib/supabase';
import type {
  AppUser,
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
  | 'mfa_required'
  | 'role_picker'
  | 'authenticated'
  | 'signed_out';

export type SignOutReason = 'user' | 'expired' | null;

const STORAGE_AUTO_LOCK_KEY = 'TINYOS_AUTO_LOCK_MINUTES';
const STORAGE_KIOSK_PIN_KEY = 'TINYOS_HAS_KIOSK_PIN';

const SEED_INVITES: CenterInvite[] = [
  {
    id: 'inv-seed-parent-1',
    organizationId: DEMO_ORG.id,
    shortCode: 'SB7K2P',
    token: 'SUNNY-PARENT-2026',
    deepLink: 'tinyos://join/SB7K2P',
    role: 'parent',
    email: 'newparent@demo.tinyos',
    deliveryChannel: 'email',
    childId: DEMO_CHILDREN[0].id,
    childNameHint: 'Milo',
    expiresAt: new Date(Date.now() + 14 * 86400_000).toISOString(),
    createdAt: new Date(Date.now() - 86400_000).toISOString(),
  },
  {
    id: 'inv-seed-teacher-1',
    organizationId: DEMO_ORG.id,
    shortCode: 'ST4M9R',
    token: 'SUNNY-STAFF-2026',
    deepLink: 'tinyos://join/ST4M9R',
    role: 'teacher',
    email: 'newteacher@demo.tinyos',
    deliveryChannel: 'email',
    classroomId: DEMO_CLASSROOMS[1].id,
    expiresAt: new Date(Date.now() + 14 * 86400_000).toISOString(),
    createdAt: new Date(Date.now() - 86400_000).toISOString(),
  },
  {
    id: 'inv-seed-expired-1',
    organizationId: DEMO_ORG.id,
    shortCode: 'EXP123',
    token: 'SUNNY-EXPIRED-2026',
    deepLink: 'tinyos://join/EXP123',
    role: 'parent',
    email: 'expired@demo.tinyos',
    deliveryChannel: 'code',
    childId: DEMO_CHILDREN[3].id,
    childNameHint: 'Aria',
    expiresAt: new Date(Date.now() - 2 * 86400_000).toISOString(),
    createdAt: new Date(Date.now() - 9 * 86400_000).toISOString(),
  },
  {
    id: 'inv-seed-used-1',
    organizationId: DEMO_ORG.id,
    shortCode: 'USED99',
    token: 'SUNNY-USED-2026',
    deepLink: 'tinyos://join/USED99',
    role: 'teacher',
    email: 'used@demo.tinyos',
    deliveryChannel: 'code',
    classroomId: DEMO_CLASSROOMS[1].id,
    expiresAt: new Date(Date.now() + 7 * 86400_000).toISOString(),
    usedAt: new Date(Date.now() - 86400_000).toISOString(),
    createdAt: new Date(Date.now() - 3 * 86400_000).toISOString(),
  },
];

function buildDemoMembershipsForEmail(email: string): {
  userBase: AppUser;
  memberships: Membership[];
} {
  const lower = email.trim().toLowerCase();

  if (lower === 'dual@demo.tinyos') {
    return {
      userBase: {
        ...DEMO_USERS.teacher,
        id: 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaa14',
        email: lower,
        fullName: 'Elena Vega',
      },
      memberships: [
        {
          id: 'mem-dual-teacher',
          organizationId: DEMO_ORG.id,
          organizationName: DEMO_ORG.name,
          role: 'teacher',
          isOwner: false,
          siteId: DEMO_SITES[0].id,
          classroomIds: [DEMO_CLASSROOMS[0].id, DEMO_CLASSROOMS[1].id],
          childIds: [],
          status: 'active',
        },
        {
          id: 'mem-dual-parent',
          organizationId: DEMO_ORG.id,
          organizationName: DEMO_ORG.name,
          role: 'parent',
          isOwner: false,
          siteId: DEMO_SITES[0].id,
          classroomIds: [],
          childIds: [DEMO_CHILDREN[0].id, DEMO_CHILDREN[3].id],
          status: 'active',
        },
      ],
    };
  }

  let role: UserRole = 'parent';
  if (
    lower.includes('admin') ||
    lower.includes('director') ||
    lower === 'claire@sunnybrook.demo'
  ) {
    role = 'director';
  } else if (
    lower.includes('teacher') ||
    lower.includes('elena') ||
    lower.includes('marcus') ||
    lower.includes('sofia')
  ) {
    role = 'teacher';
  }

  const template = DEMO_USERS[role];
  return {
    userBase: {
      ...template,
      email: lower || template.email,
      fullName:
        lower === 'admin@demo.tinyos'
          ? 'Claire Admin'
          : lower === 'teacher@demo.tinyos'
            ? 'Elena Teacher'
            : lower === 'parent@demo.tinyos'
              ? 'Maya Parent'
              : template.fullName,
    },
    memberships: [
      {
        id: `mem-${role}-primary`,
        organizationId: DEMO_ORG.id,
        organizationName: DEMO_ORG.name,
        role,
        isOwner: role === 'director',
        siteId: DEMO_SITES[0].id,
        classroomIds: template.assignedClassroomIds,
        childIds: template.childIds,
        status: 'active',
      },
    ],
  };
}

function syncUserToAppStore(user: AppUser, membership: Membership) {
  if (!isSupabaseConfigured) {
    useAppStore.getState().hydrateDemoData();
  }

  const autoLockMinutes =
    Number(appStorage.getString(STORAGE_AUTO_LOCK_KEY) ?? '') || user.autoLockMinutes || 5;
  const hasKioskPin = appStorage.getString(STORAGE_KIOSK_PIN_KEY) === '1' || Boolean(user.hasKioskPin);

  const syncedUser: AppUser = {
    ...user,
    organizationId: membership.organizationId,
    role: membership.role,
    assignedClassroomIds: membership.classroomIds,
    childIds: membership.childIds,
    autoLockMinutes,
    hasKioskPin,
  };

  i18n.changeLanguage(syncedUser.locale);

  useAppStore.setState((state) => ({
    currentUser: syncedUser,
    isLocked: false,
    activeChildId: membership.childIds[0] ?? null,
    activeClassroomId: membership.classroomIds[0] ?? state.classrooms[0]?.id ?? null,
  }));
}

interface AuthState {
  status: AuthStatus;
  signOutReason: SignOutReason;
  pendingDeepLink: string | null;
  pendingVerificationEmail: string | null;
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
  memberships: Membership[];
  activeMembership: Membership | null;
  invites: CenterInvite[];
  failedAttempts: number;
  lockoutUntil: number | null;
  autoLockMinutes: number;
  lastBackgroundAt: number | null;
  hasKioskPin: boolean;

  setPendingDeepLink: (link: string | null) => void;
  consumePendingDeepLink: () => string | null;

  signInWithPassword: (email: string, password: string) => Promise<{ ok: true; next: AuthStatus } | { ok: false; error: string }>;
  signInDemoRole: (role: UserRole) => void;
  signInWithOAuth: (provider: 'apple' | 'google') => Promise<{ ok: true; next: AuthStatus } | { ok: false; error: string }>;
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
  checkAndAdvanceVerification: (forceDemoVerify?: boolean) => Promise<boolean>;

  lookupInvite: (rawCode: string) => Promise<InviteLookupResult>;
  redeemInvite: (input: {
    code: string;
    fullName: string;
    email: string;
    password?: string;
    childNameConfirmation?: string;
    provider?: 'email' | 'apple' | 'google';
  }) => Promise<{ ok: true; needsVerification: boolean; role: UserRole } | { ok: false; error: string }>;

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
  resetRateLimitForTest: () => void;
}

async function resolveMembershipsForAuth(params: {
  userId?: string;
  email: string;
  fullName?: string;
  isDemo: boolean;
}): Promise<{ userBase: AppUser; memberships: Membership[] } | null> {
  if (params.isDemo || !isSupabaseConfigured || !params.userId) {
    return buildDemoMembershipsForEmail(params.email);
  }

  const authoritative = await authService.fetchAuthoritativeMemberships(params.userId);
  if (!authoritative || authoritative.memberships.length === 0) {
    return null;
  }

  const profile = authoritative.profile;
  const primary = authoritative.memberships[0];
  const rawPrefs = (profile?.notification_preferences as Record<string, unknown> | null) ?? {};
  const userBase: AppUser = {
    id: params.userId,
    organizationId: profile?.organization_id ?? primary.organizationId,
    email: profile?.email ?? params.email,
    fullName: profile?.full_name ?? params.fullName ?? params.email.split('@')[0] ?? 'TinyOs Member',
    phone: profile?.phone ?? undefined,
    role: primary.role,
    assignedClassroomIds: primary.classroomIds,
    childIds: primary.childIds,
    locale: profile?.locale === 'es' ? 'es' : 'en',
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
    userBase,
    memberships: authoritative.memberships,
  };
}

const savedAutoLock = Number(appStorage.getString(STORAGE_AUTO_LOCK_KEY) ?? '5');
const initialAutoLock = Number.isFinite(savedAutoLock) && savedAutoLock >= 0 ? savedAutoLock : 5;

export const useAuthStore = create<AuthState>((set, get) => ({
  status: 'unauthenticated',
  signOutReason: null,
  pendingDeepLink: null,
  pendingVerificationEmail: null,
  pendingWizard: null,
  mfaFactorId: null,
  pendingUser: null,
  memberships: [],
  activeMembership: null,
  invites: SEED_INVITES,
  failedAttempts: 0,
  lockoutUntil: null,
  autoLockMinutes: initialAutoLock,
  lastBackgroundAt: null,
  hasKioskPin: appStorage.getString(STORAGE_KIOSK_PIN_KEY) === '1',

  setPendingDeepLink: (link) => set({ pendingDeepLink: link }),

  consumePendingDeepLink: () => {
    const current = get().pendingDeepLink;
    if (current) set({ pendingDeepLink: null });
    return current;
  },

  signInWithPassword: async (email, password) => {
    const isOnline = useAppStore.getState().isOnline;
    if (!isOnline) {
      return { ok: false, error: "You're offline. Reconnect to sign in." };
    }

    const lockout = get().lockoutUntil;
    if (lockout && Date.now() < lockout) {
      const secs = Math.max(1, Math.ceil((lockout - Date.now()) / 1000));
      return { ok: false, error: `Too many sign-in attempts. Please wait ${secs}s and try again.` };
    }

    try {
      const res = await authService.signInWithPassword(email, password);

      if (!res.demo && res.user && !res.user.email_confirmed_at) {
        set({
          status: 'verify_email',
          pendingVerificationEmail: email,
          failedAttempts: 0,
          lockoutUntil: null,
        });
        return { ok: true, next: 'verify_email' };
      }

      if (!res.demo) {
        const mfa = await authService.checkAdminMfaRequired();
        if (mfa.required && mfa.factorId) {
          set({
            status: 'mfa_required',
            mfaFactorId: mfa.factorId,
            failedAttempts: 0,
            lockoutUntil: null,
          });
          return { ok: true, next: 'mfa_required' };
        }
      }

      const resolved = await resolveMembershipsForAuth({
        userId: res.user?.id,
        email,
        fullName: (res.user?.user_metadata?.full_name as string | undefined) ?? undefined,
        isDemo: res.demo,
      });
      if (!resolved) {
        await authService.signOut();
        return {
          ok: false,
          error: 'This account does not have an active workspace role yet. Accept an invite or ask your center owner.',
        };
      }
      const { userBase, memberships } = resolved;

      if (memberships.length > 1) {
        set({
          status: 'role_picker',
          pendingUser: userBase,
          memberships,
          activeMembership: null,
          failedAttempts: 0,
          lockoutUntil: null,
          signOutReason: null,
        });
        return { ok: true, next: 'role_picker' };
      }

      const primary = memberships[0];
      syncUserToAppStore(userBase, primary);
      set({
        status: 'authenticated',
        pendingUser: userBase,
        memberships,
        activeMembership: primary,
        failedAttempts: 0,
        lockoutUntil: null,
        signOutReason: null,
      });
      return { ok: true, next: 'authenticated' };
    } catch (err) {
      const nextAttempts = get().failedAttempts + 1;
      const shouldLock = nextAttempts >= 5;
      const backoffMs = shouldLock ? Math.min(300_000, 30_000 * Math.pow(2, nextAttempts - 5)) : 0;
      set({
        failedAttempts: nextAttempts,
        lockoutUntil: shouldLock ? Date.now() + backoffMs : null,
      });
      return { ok: false, error: mapAuthError(err, isOnline) };
    }
  },

  signInDemoRole: (role) => {
    const user = { ...DEMO_USERS[role] };
    const membership: Membership = {
      id: `mem-demo-${role}`,
      organizationId: DEMO_ORG.id,
      organizationName: DEMO_ORG.name,
      role,
      isOwner: role === 'director',
      siteId: DEMO_SITES[0].id,
      classroomIds: user.assignedClassroomIds,
      childIds: user.childIds,
      status: 'active',
    };
    syncUserToAppStore(user, membership);
    set({
      status: 'authenticated',
      pendingUser: user,
      memberships: [membership],
      activeMembership: membership,
      signOutReason: null,
      failedAttempts: 0,
      lockoutUntil: null,
    });
  },

  signInWithOAuth: async (provider) => {
    const isOnline = useAppStore.getState().isOnline;
    if (!isOnline) {
      return { ok: false, error: "You're offline. Reconnect to sign in." };
    }
    try {
      const oauthRes =
        provider === 'apple'
          ? await authService.signInWithApple()
          : await authService.signInWithGoogle();

      if (oauthRes.demo) {
        const { userBase, memberships } = buildDemoMembershipsForEmail('parent@demo.tinyos');
        const primary = memberships[0];
        syncUserToAppStore(userBase, primary);
        set({
          status: 'authenticated',
          pendingUser: userBase,
          memberships,
          activeMembership: primary,
          signOutReason: null,
        });
        return { ok: true, next: 'authenticated' };
      }

      const mfa = await authService.checkAdminMfaRequired();
      if (mfa.required && mfa.factorId) {
        set({
          status: 'mfa_required',
          mfaFactorId: mfa.factorId,
          failedAttempts: 0,
          lockoutUntil: null,
        });
        return { ok: true, next: 'mfa_required' };
      }

      const authEmail =
        ('email' in oauthRes ? oauthRes.email : undefined) ??
        oauthRes.user?.email ??
        '';
      const authFullName =
        ('fullName' in oauthRes ? oauthRes.fullName : undefined) ??
        (oauthRes.user?.user_metadata?.full_name as string | undefined) ??
        'TinyOs Member';

      const resolved = await resolveMembershipsForAuth({
        userId: oauthRes.user?.id,
        email: authEmail,
        fullName: authFullName,
        isDemo: oauthRes.demo,
      });
      if (!resolved) {
        await authService.signOut();
        return {
          ok: false,
          error: 'No active center membership is linked to this account yet. Use your invite code to join.',
        };
      }
      const { userBase, memberships } = resolved;
      const hydratedUser: AppUser = {
        ...userBase,
        id: oauthRes.user?.id ?? userBase.id,
        email: authEmail || userBase.email,
        fullName: authFullName || userBase.fullName,
      };
      const primary = memberships[0];
      syncUserToAppStore(hydratedUser, primary);
      set({
        status: 'authenticated',
        pendingUser: hydratedUser,
        memberships,
        activeMembership: primary,
        signOutReason: null,
      });
      return { ok: true, next: 'authenticated' };
    } catch (err) {
      return { ok: false, error: mapAuthError(err, isOnline) };
    }
  },

  verifyMfaCode: async (code) => {
    const factorId = get().mfaFactorId;
    if (!factorId) return { ok: false, error: 'MFA session not initialized' };
    try {
      await authService.verifyTotpCode(factorId, code);
      const resolved = isSupabaseConfigured
        ? await (async () => {
            const { data } = await supabase.auth.getUser();
            if (!data.user) return null;
            return resolveMembershipsForAuth({
              userId: data.user.id,
              email: data.user.email ?? '',
              fullName: (data.user.user_metadata?.full_name as string | undefined) ?? undefined,
              isDemo: false,
            });
          })()
        : buildDemoMembershipsForEmail('admin@demo.tinyos');
      if (!resolved) {
        return { ok: false, error: 'Account membership could not be loaded.' };
      }
      const { userBase, memberships } = resolved;
      const primary = memberships[0];
      syncUserToAppStore(userBase, primary);
      set({
        status: 'authenticated',
        mfaFactorId: null,
        pendingUser: userBase,
        memberships,
        activeMembership: primary,
      });
      return { ok: true };
    } catch (err) {
      return { ok: false, error: mapAuthError(err, useAppStore.getState().isOnline) };
    }
  },

  signUpAdminAccount: async (input) => {
    const isOnline = useAppStore.getState().isOnline;
    if (!isOnline) {
      return { ok: false, error: "You're offline. Reconnect to create your center." };
    }
    try {
      const signUpRes = await authService.signUpWithEmail(input.email, input.password, input.fullName);

      if (!signUpRes.demo && !signUpRes.needsEmailVerification) {
        const created = await authService.createOrganization({
          fullName: input.fullName,
          centerName: input.centerName,
          country: input.country,
          timezone: input.timezone,
          locale: i18n.language === 'es' ? 'es' : 'en',
        });

        const orgId = created?.organization?.id ?? DEMO_ORG.id;
        const siteId = created?.site?.id ?? DEMO_SITES[0].id;
        set({
          pendingWizard: {
            fullName: input.fullName,
            email: input.email,
            centerName: input.centerName,
            country: input.country,
            timezone: input.timezone,
            organizationId: orgId,
            siteId,
          },
        });
      } else {
        set({
          pendingWizard: {
            fullName: input.fullName,
            email: input.email,
            centerName: input.centerName,
            country: input.country,
            timezone: input.timezone,
          },
        });
      }

      if (signUpRes.needsEmailVerification) {
        set({
          status: 'verify_email',
          pendingVerificationEmail: input.email,
        });
        return { ok: true, needsVerification: true };
      }

      return { ok: true, needsVerification: false };
    } catch (err) {
      return { ok: false, error: mapAuthError(err, isOnline) };
    }
  },

  completeAdminWizard: async (input) => {
    const isOnline = useAppStore.getState().isOnline;
    const wizard = get().pendingWizard;
    if (!wizard) {
      return { ok: false, error: 'Center registration details missing. Please start again.' };
    }
    if (!isSupabaseConfigured) {
      useAppStore.getState().hydrateDemoData();
    }

    try {
      let orgId = wizard.organizationId ?? `org-${Date.now()}`;
      let siteId = wizard.siteId ?? `site-${Date.now()}`;

      if (isSupabaseConfigured) {
        if (!wizard.organizationId) {
          const created = await authService.createOrganization({
            fullName: wizard.fullName,
            centerName: wizard.centerName,
            country: wizard.country,
            timezone: wizard.timezone,
            locale: i18n.language === 'es' ? 'es' : 'en',
            firstClassroom: {
              name: input.classroomName,
              ageGroup: input.ageGroup,
              capacity: input.capacity,
              targetRatioChildren: input.targetRatioChildren,
            },
          });
          orgId = created?.organization?.id ?? orgId;
          siteId = created?.site?.id ?? siteId;
        } else {
          await supabase.from('classrooms').insert({
            organization_id: orgId,
            site_id: siteId,
            name: input.classroomName,
            age_group: input.ageGroup,
            capacity: input.capacity,
            target_ratio_children: input.targetRatioChildren,
            target_ratio_staff: 1,
            color_token: 'coral',
          });
        }
      }

      useAppStore.setState((state) => {
        const newRoom: Classroom = {
          id: `room-${Date.now()}`,
          organizationId: orgId,
          siteId,
          name: input.classroomName,
          ageGroup: input.ageGroup,
          targetRatioChildren: input.targetRatioChildren,
          targetRatioStaff: 1,
          capacity: input.capacity,
          colorToken: 'coral',
          activeStaffCount: 1,
        };
        return {
          organization: {
            ...state.organization,
            id: orgId,
            name: wizard.centerName,
            timezone: wizard.timezone,
          },
          sites: [{ id: siteId, organizationId: orgId, name: `${wizard.centerName} — Main Campus` }],
          classrooms: [newRoom, ...state.classrooms],
        };
      });

      let inviteCode: string | undefined;
      if (input.firstStaffEmail?.trim() || input.firstStaffPhone?.trim()) {
        const inv = await get().createInvite({
          role: 'teacher',
          deliveryChannel: input.firstStaffEmail?.trim() ? 'email' : 'sms',
          email: input.firstStaffEmail?.trim(),
          phone: input.firstStaffPhone?.trim(),
          expiresInHours: 168,
        });
        inviteCode = inv.shortCode;
      }

      const adminUser: AppUser = {
        ...DEMO_USERS.director,
        id: `usr-${Date.now()}`,
        organizationId: orgId,
        email: wizard.email,
        fullName: wizard.fullName,
        consentSignedAt: new Date().toISOString(),
      };
      const membership: Membership = {
        id: `mem-${Date.now()}`,
        organizationId: orgId,
        organizationName: wizard.centerName,
        role: 'director',
        isOwner: true,
        siteId,
        classroomIds: [],
        childIds: [],
        status: 'active',
      };

      syncUserToAppStore(adminUser, membership);
      set({
        status: 'authenticated',
        pendingWizard: null,
        pendingUser: adminUser,
        memberships: [membership],
        activeMembership: membership,
        signOutReason: null,
      });
      return { ok: true, inviteCode };
    } catch (err) {
      return { ok: false, error: mapAuthError(err, isOnline) };
    }
  },

  resendVerificationEmail: async () => {
    const email = get().pendingVerificationEmail;
    if (!email) return { ok: false, error: 'Missing email address' };
    try {
      await authService.resendVerificationEmail(email);
      return { ok: true };
    } catch (err) {
      return { ok: false, error: mapAuthError(err, useAppStore.getState().isOnline) };
    }
  },

  checkAndAdvanceVerification: async (forceDemoVerify = false) => {
    if (isSupabaseConfigured && !forceDemoVerify) {
      const verified = await authService.checkEmailVerified();
      if (!verified) return false;
    } else if (!forceDemoVerify) {
      return false;
    }

    const wizard = get().pendingWizard;
    if (wizard) {
      // Wizard continues at /(auth)/admin-wizard; caller checks pendingWizard
      return true;
    }

    const pendingUser = get().pendingUser;
    let resolvedUser = pendingUser ?? DEMO_USERS.parent;
    let memberships = get().memberships;

    if (isSupabaseConfigured) {
      const { data } = await supabase.auth.getUser();
      if (!data.user) return false;
      const resolved = await resolveMembershipsForAuth({
        userId: data.user.id,
        email: data.user.email ?? resolvedUser.email,
        fullName: (data.user.user_metadata?.full_name as string | undefined) ?? undefined,
        isDemo: false,
      });
      if (!resolved) return false;
      resolvedUser = resolved.userBase;
      memberships = resolved.memberships;
    } else if (!memberships.length) {
      const fallback = buildDemoMembershipsForEmail(resolvedUser.email);
      resolvedUser = fallback.userBase;
      memberships = fallback.memberships;
    }

    const primary = memberships[0];
    syncUserToAppStore(resolvedUser, primary);
    set({
      status: 'authenticated',
      pendingVerificationEmail: null,
      pendingUser: resolvedUser,
      activeMembership: primary,
      memberships,
    });
    return true;
  },

  lookupInvite: async (rawCode) => {
    const code = normalizeInviteCode(rawCode);
    if (!code) {
      return { valid: false, status: 'invalid' };
    }

    if (isSupabaseConfigured) {
      try {
        const res = await authService.lookupInvite(code);
        return res as InviteLookupResult;
      } catch {
        return { valid: false, status: 'invalid' };
      }
    }

    const found = get().invites.find(
      (i) => i.shortCode.toUpperCase() === code || i.token.toUpperCase() === code
    );
    if (!found) return { valid: false, status: 'invalid' };
    if (found.revokedAt) return { valid: false, status: 'revoked', centerName: DEMO_ORG.name };
    if (found.usedAt) return { valid: false, status: 'used', centerName: DEMO_ORG.name };
    if (new Date(found.expiresAt).getTime() <= Date.now()) {
      return { valid: false, status: 'expired', centerName: DEMO_ORG.name };
    }

    return {
      valid: true,
      status: 'valid',
      centerName: DEMO_ORG.name,
      role: found.role,
      requiresChildConfirmation: found.role === 'parent' && Boolean(found.childNameHint),
      childHintInitial: found.childNameHint ? `${found.childNameHint[0]}...` : null,
      expiresAt: found.expiresAt,
      invite: found,
    };
  },

  redeemInvite: async (input) => {
    const isOnline = useAppStore.getState().isOnline;
    if (!isOnline) {
      return { ok: false, error: "You're offline. Reconnect to accept your invite." };
    }

    const code = normalizeInviteCode(input.code);
    try {
      if (isSupabaseConfigured) {
        let oauthEmail = input.email;
        let oauthName = input.fullName;
        if (input.provider === 'apple') {
          const appleRes = await authService.signInWithApple();
          if (!appleRes.demo) {
            oauthEmail = appleRes.email ?? oauthEmail;
            oauthName = appleRes.fullName ?? oauthName;
          }
        } else if (input.provider === 'google') {
          const googleRes = await authService.signInWithGoogle();
          if (!googleRes.demo) {
            oauthEmail = googleRes.email ?? oauthEmail;
            oauthName = googleRes.fullName ?? oauthName;
          }
        } else if (input.password) {
          const signUpRes = await authService.signUpWithEmail(input.email, input.password, input.fullName);
          if (signUpRes.needsEmailVerification) {
            set({ status: 'verify_email', pendingVerificationEmail: input.email });
            return { ok: true, needsVerification: true, role: 'parent' };
          }
        }
        const redeemed = await authService.redeemInvite(code, input.childNameConfirmation);
        const role = (redeemed?.role ?? 'parent') as UserRole;
        const { data: userData } = await supabase.auth.getUser().catch(() => ({ data: { user: null } }));
        const resolved = userData.user
          ? await resolveMembershipsForAuth({
              userId: userData.user.id,
              email: oauthEmail,
              fullName: oauthName,
              isDemo: false,
            })
          : null;
        if (!resolved) {
          return { ok: false, error: 'Membership activation pending. Please sign in again.' };
        }
        const primary = resolved.memberships.find((m) => m.role === role) ?? resolved.memberships[0];
        syncUserToAppStore(resolved.userBase, primary);
        set({
          status: 'authenticated',
          pendingUser: resolved.userBase,
          memberships: resolved.memberships,
          activeMembership: primary,
          signOutReason: null,
        });
        return { ok: true, needsVerification: false, role: primary.role };
      }

      const preview = await get().lookupInvite(code);
      if (!preview.valid || !preview.invite) {
        const msg =
          preview.status === 'expired'
            ? 'This invite has expired.'
            : preview.status === 'used'
              ? 'This invite has already been used.'
              : preview.status === 'revoked'
                ? 'This invite was revoked by the center.'
                : 'We could not find an invite with that code.';
        return { ok: false, error: msg };
      }

      if (preview.requiresChildConfirmation && preview.invite.childNameHint) {
        const expected = preview.invite.childNameHint.trim().toLowerCase();
        const answer = (input.childNameConfirmation ?? '').trim().toLowerCase();
        if (!answer || !answer.includes(expected)) {
          return {
            ok: false,
            error: "Please enter your child's first name to confirm this family invite.",
          };
        }
      }

      const role: UserRole = preview.invite.role;
      const nowIso = new Date().toISOString();

      const joinedUser: AppUser = {
        ...DEMO_USERS[role],
        id: `usr-${Date.now()}`,
        email: input.email.trim().toLowerCase(),
        fullName: input.fullName.trim(),
        role,
        childIds: preview.invite.childId ? [preview.invite.childId] : DEMO_USERS[role].childIds,
        assignedClassroomIds: preview.invite.classroomId
          ? [preview.invite.classroomId]
          : DEMO_USERS[role].assignedClassroomIds,
      };
      const membership: Membership = {
        id: `mem-${Date.now()}`,
        organizationId: preview.invite.organizationId,
        organizationName: preview.centerName ?? DEMO_ORG.name,
        role,
        isOwner: false,
        siteId: DEMO_SITES[0].id,
        classroomIds: joinedUser.assignedClassroomIds,
        childIds: joinedUser.childIds,
        status: 'active',
      };

      syncUserToAppStore(joinedUser, membership);
      set((state) => ({
        status: 'authenticated',
        pendingUser: joinedUser,
        memberships: [membership],
        activeMembership: membership,
        signOutReason: null,
        invites: state.invites.map((inv) =>
          inv.id === preview.invite!.id ? { ...inv, usedAt: nowIso } : inv
        ),
      }));

      return { ok: true, needsVerification: false, role };
    } catch (err) {
      return { ok: false, error: mapAuthError(err, isOnline) };
    }
  },

  selectMembership: (membershipId) => {
    const membership = get().memberships.find((m) => m.id === membershipId);
    const user = get().pendingUser ?? useAppStore.getState().currentUser;
    if (!membership || !user) return;
    syncUserToAppStore(user, membership);
    set({
      status: 'authenticated',
      activeMembership: membership,
      signOutReason: null,
    });
  },

  createInvite: async (input) => {
    const activeRole = useAppStore.getState().currentUser?.role ?? get().activeMembership?.role;
    if (activeRole && activeRole !== 'director') {
      throw new Error('Only center administrators can create invitations.');
    }
    const orgId = useAppStore.getState().organization.id;
    if (isSupabaseConfigured) {
      const res = await authService.createInvite({
        organizationId: orgId,
        ...input,
      });
      const created: CenterInvite = {
        id: res.invite.id,
        organizationId: orgId,
        shortCode: res.invite.shortCode,
        token: res.invite.token,
        deepLink: res.invite.deepLink,
        role: input.role,
        email: input.email,
        phone: input.phone,
        deliveryChannel: input.deliveryChannel,
        classroomId: input.classroomId,
        childId: input.childId,
        expiresAt: res.invite.expiresAt,
        createdAt: new Date().toISOString(),
      };
      set((state) => ({ invites: [created, ...state.invites] }));
      return created;
    }

    const alphabet = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
    let shortCode = '';
    for (let i = 0; i < 6; i += 1) {
      shortCode += alphabet[Math.floor(Math.random() * alphabet.length)];
    }

    const child = input.childId
      ? useAppStore.getState().children.find((c) => c.id === input.childId)
      : undefined;

    const created: CenterInvite = {
      id: `inv-${Date.now()}`,
      organizationId: orgId,
      shortCode,
      token: `TINYOS-${shortCode}`,
      deepLink: `tinyos://join/${shortCode}`,
      role: input.role,
      email: input.email || null,
      phone: input.phone || null,
      deliveryChannel: input.deliveryChannel,
      classroomId: input.classroomId ?? null,
      childId: input.childId ?? null,
      childNameHint: child?.firstName ?? null,
      expiresAt: new Date(Date.now() + input.expiresInHours * 3600_000).toISOString(),
      createdAt: new Date().toISOString(),
    };
    set((state) => ({ invites: [created, ...state.invites] }));
    return created;
  },

  revokeInvite: async (inviteId) => {
    const activeRole = useAppStore.getState().currentUser?.role ?? get().activeMembership?.role;
    if (activeRole && activeRole !== 'director') {
      throw new Error('Only center administrators can revoke invitations.');
    }
    if (isSupabaseConfigured) {
      await authService.revokeInvite(inviteId);
    }
    const nowIso = new Date().toISOString();
    set((state) => ({
      invites: state.invites.map((inv) =>
        inv.id === inviteId ? { ...inv, revokedAt: nowIso } : inv
      ),
    }));
  },

  saveParentKioskPin: async (pin) => {
    const activeUser = useAppStore.getState().currentUser;
    if (activeUser && activeUser.role !== 'parent') {
      throw new Error('Only parent accounts can configure a tablet pickup PIN.');
    }
    await authService.saveParentKioskPin(pin);
    appStorage.set(STORAGE_KIOSK_PIN_KEY, '1');
    set({ hasKioskPin: true });
    useAppStore.setState((state) => ({
      currentUser: state.currentUser ? { ...state.currentUser, hasKioskPin: true } : null,
    }));
  },

  setAutoLockMinutes: (minutes) => {
    appStorage.set(STORAGE_AUTO_LOCK_KEY, String(minutes));
    set({ autoLockMinutes: minutes });
    useAppStore.setState((state) => ({
      currentUser: state.currentUser ? { ...state.currentUser, autoLockMinutes: minutes } : null,
    }));
  },

  recordBackgrounded: () => {
    const user = useAppStore.getState().currentUser;
    if (user && user.biometricEnabled) {
      set({ lastBackgroundAt: Date.now() });
    }
  },

  checkInactivityLock: () => {
    const { autoLockMinutes, lastBackgroundAt } = get();
    const user = useAppStore.getState().currentUser;
    if (!user || !user.biometricEnabled || !lastBackgroundAt || autoLockMinutes <= 0) {
      return;
    }
    const elapsedMs = Date.now() - lastBackgroundAt;
    if (elapsedMs >= autoLockMinutes * 60_000) {
      useAppStore.getState().setLocked(true);
    }
    set({ lastBackgroundAt: null });
  },

  signOut: async (reason = 'user') => {
    await authService.signOut();
    clearSessionStorage();
    queryClient.clear();
    useAppStore.getState().resetSessionData();
    set({
      status: 'signed_out',
      signOutReason: reason,
      pendingUser: null,
      activeMembership: null,
      memberships: [],
      pendingDeepLink: null,
      pendingWizard: null,
      mfaFactorId: null,
      pendingVerificationEmail: null,
      lastBackgroundAt: null,
      hasKioskPin: false,
      autoLockMinutes: 5,
      invites: isSupabaseConfigured ? [] : SEED_INVITES,
    });
  },

  clearSignedOutState: () => {
    set({ status: 'unauthenticated', signOutReason: null });
  },

  resetRateLimitForTest: () => {
    set({ failedAttempts: 0, lockoutUntil: null });
  },
}));

