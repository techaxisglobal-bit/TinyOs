import {
  GoogleSignin,
  isCancelledResponse,
  isErrorWithCode,
  isSuccessResponse,
  statusCodes,
} from '@react-native-google-signin/google-signin';
import type { User } from '@supabase/supabase-js';
import * as AppleAuthentication from 'expo-apple-authentication';
import Constants from 'expo-constants';
import * as Crypto from 'expo-crypto';
import { Platform } from 'react-native';

import { extractSupabaseAuthParams } from '@/lib/auth/deepLinks';
import { formatRawRole, normalizeRole } from '@/lib/auth/roles';
import {
  APPLE_AUTH_CODE_KEY,
  clearSecureSessionTokens,
  getSecureValue,
  isSupabaseConfigured,
  setSecureValue,
  supabase,
} from '@/lib/supabase';
import type { AuthProviderId, Membership, UserRole } from '@/lib/types/domain';

export class ProfileRoleError extends Error {
  code: 'QUERY_ERROR' | 'UNKNOWN_ROLE' | 'MISSING_PROFILE';
  rawRole?: string;

  constructor(
    code: 'QUERY_ERROR' | 'UNKNOWN_ROLE' | 'MISSING_PROFILE',
    message: string,
    rawRole?: string
  ) {
    super(message);
    this.name = 'ProfileRoleError';
    this.code = code;
    this.rawRole = rawRole;
  }
}

function requireSupabase(): void {
  if (!isSupabaseConfigured) {
    throw new Error('Authentication service is not configured.');
  }
}

function getExtraAuthConfig(): {
  googleWebClientId?: string;
  googleIosClientId?: string;
} {
  const extra = Constants.expoConfig?.extra as
    | { auth?: { googleWebClientId?: string; googleIosClientId?: string } }
    | undefined;
  return extra?.auth ?? {};
}

let googleConfiguredForKey = '';

function ensureGoogleConfigured(force = false): { webClientId: string; iosClientId?: string } {
  const extraAuth = getExtraAuthConfig();
  const webClientId = (
    process.env.EXPO_PUBLIC_GOOGLE_WEB_CLIENT_ID ??
    extraAuth.googleWebClientId ??
    ''
  ).trim();
  const iosClientId = (
    process.env.EXPO_PUBLIC_GOOGLE_IOS_CLIENT_ID ??
    extraAuth.googleIosClientId ??
    ''
  ).trim();

  if (!webClientId || webClientId.includes('your-web-client-id')) {
    throw new Error('GOOGLE_WEB_CLIENT_ID is not configured.');
  }
  if (Platform.OS === 'ios' && (!iosClientId || iosClientId.includes('your-ios-client-id'))) {
    throw new Error('GOOGLE_IOS_CLIENT_ID is not configured.');
  }

  const configKey = `${webClientId}|${iosClientId}`;
  if (force || googleConfiguredForKey !== configKey) {
    GoogleSignin.configure({
      webClientId,
      iosClientId: iosClientId || undefined,
      scopes: ['profile', 'email'],
      offlineAccess: false,
    });
    googleConfiguredForKey = configKey;
  }

  return { webClientId, iosClientId: iosClientId || undefined };
}

/**
 * Configures Google Sign-In once at app startup when client IDs are available.
 * Returns `true` when configured cleanly; `false` if client IDs are not set in env.
 */
export function configureGoogleSignIn(force = false): boolean {
  try {
    ensureGoogleConfigured(force);
    return true;
  } catch (err) {
    if (__DEV__ && !process.env.JEST_WORKER_ID) {
      console.warn('[TinyOs Auth] Google Sign-In startup configuration skipped:', err);
    }
    return false;
  }
}

export function extractLinkedProviders(user: User | null | undefined): AuthProviderId[] {
  if (!user) return [];
  const found = new Set<AuthProviderId>();
  const appProviders = user.app_metadata?.providers;
  if (Array.isArray(appProviders)) {
    for (const p of appProviders) {
      if (p === 'email' || p === 'google' || p === 'apple') {
        found.add(p);
      }
    }
  }
  const singleProvider = user.app_metadata?.provider;
  if (singleProvider === 'email' || singleProvider === 'google' || singleProvider === 'apple') {
    found.add(singleProvider);
  }
  if (Array.isArray(user.identities)) {
    for (const id of user.identities) {
      if (id.provider === 'email' || id.provider === 'google' || id.provider === 'apple') {
        found.add(id.provider);
      }
    }
  }
  if (found.size === 0 && user.email) {
    found.add('email');
  }
  return Array.from(found);
}

export type OAuthSignInResult =
  | {
      canceled: true;
    }
  | {
      canceled: false;
      session: import('@supabase/supabase-js').Session | null;
      user: User;
      fullName?: string;
      email?: string;
      provider: 'google' | 'apple';
      isPrivateRelay?: boolean;
    };

export const authService = {
  async signInWithPassword(email: string, password: string) {
    requireSupabase();
    const cleanEmail = email.trim().toLowerCase();
    const { data, error } = await supabase.auth.signInWithPassword({
      email: cleanEmail,
      password,
    });
    if (error || !data.user) {
      throw error ?? new Error('Invalid login credentials');
    }
    return { session: data.session, user: data.user };
  },

  async signUpWithEmail(
    email: string,
    password: string,
    fullName: string,
    acceptTerms = true,
    requestedRole: UserRole = 'parent'
  ) {
    requireSupabase();
    const cleanEmail = email.trim().toLowerCase();
    const cleanName = fullName.trim();
    const { data, error } = await supabase.auth.signUp({
      email: cleanEmail,
      password,
      options: {
        emailRedirectTo: 'tinyos://verify-email',
        data: {
          full_name: cleanName,
          requested_role: requestedRole,
          accept_terms: acceptTerms,
          consent_signed_at: acceptTerms ? new Date().toISOString() : null,
          auth_provider: 'email',
        },
      },
    });
    if (error) {
      throw error;
    }
    if (data.user && Array.isArray(data.user.identities) && data.user.identities.length === 0) {
      throw new Error('User already registered');
    }
    if (!data.user) {
      throw new Error('Could not create account.');
    }
    return {
      session: data.session,
      user: data.user,
      needsEmailVerification: !data.session,
    };
  },

  async verifyEmailOtp(email: string, token: string) {
    requireSupabase();
    const cleanEmail = email.trim().toLowerCase();
    const cleanToken = token.replace(/\D/g, '').slice(0, 8);
    const { data, error } = await supabase.auth.verifyOtp({
      email: cleanEmail,
      token: cleanToken,
      type: 'email',
    });
    if (error || !data.user) {
      throw error ?? new Error('Invalid or expired verification code.');
    }
    return { session: data.session, user: data.user };
  },

  async verifyRecoveryOtp(email: string, token: string) {
    requireSupabase();
    const cleanEmail = email.trim().toLowerCase();
    const cleanToken = token.replace(/\D/g, '').slice(0, 8);
    const { data, error } = await supabase.auth.verifyOtp({
      email: cleanEmail,
      token: cleanToken,
      type: 'recovery',
    });
    if (error || !data.user) {
      throw error ?? new Error('Invalid or expired recovery code.');
    }
    return { session: data.session, user: data.user };
  },

  async signInWithApple(): Promise<OAuthSignInResult> {
    requireSupabase();
    if (Platform.OS !== 'ios') {
      throw new Error('Sign in with Apple is available on iOS devices.');
    }
    if (typeof AppleAuthentication.isAvailableAsync === 'function') {
      const available = await AppleAuthentication.isAvailableAsync();
      if (!available) {
        throw new Error('Sign in with Apple is not available on this iOS device or build.');
      }
    }

    const rawNonce = Crypto.randomUUID();
    const hashedNonce = await Crypto.digestStringAsync(
      Crypto.CryptoDigestAlgorithm.SHA256,
      rawNonce
    );

    let credential: AppleAuthentication.AppleAuthenticationCredential;
    try {
      credential = await AppleAuthentication.signInAsync({
        requestedScopes: [
          AppleAuthentication.AppleAuthenticationScope.FULL_NAME,
          AppleAuthentication.AppleAuthenticationScope.EMAIL,
        ],
        nonce: hashedNonce,
      });
    } catch (err) {
      const code =
        err && typeof err === 'object' && 'code' in err ? String((err as { code?: unknown }).code) : '';
      if (
        code === 'ERR_REQUEST_CANCELED' ||
        code === 'ERR_CANCELED' ||
        code === 'ERR_APPLE_AUTHENTICATION_CANCELED' ||
        code === '1001'
      ) {
        return { canceled: true };
      }
      throw err;
    }

    if (!credential.identityToken) {
      throw new Error('Apple sign-in did not return an identity token.');
    }

    if (credential.authorizationCode) {
      await setSecureValue(APPLE_AUTH_CODE_KEY, credential.authorizationCode).catch(() => {});
    }

    const { data, error } = await supabase.auth.signInWithIdToken({
      provider: 'apple',
      token: credential.identityToken,
      nonce: rawNonce,
    });
    if (error || !data.user) {
      throw error ?? new Error('Unable to complete Sign in with Apple.');
    }

    // Apple only reveals fullName & email on the VERY FIRST sign-in; persist immediately.
    const firstSignInName = [
      credential.fullName?.givenName,
      credential.fullName?.middleName,
      credential.fullName?.familyName,
    ]
      .filter(Boolean)
      .join(' ')
      .trim();

    if (firstSignInName) {
      await supabase.auth
        .updateUser({
          data: {
            full_name: firstSignInName,
            auth_provider: 'apple',
          },
        })
        .catch(() => {});
    }

    const resolvedEmail = credential.email ?? data.user.email ?? undefined;
    const isPrivateRelay = Boolean(resolvedEmail?.toLowerCase().endsWith('@privaterelay.appleid.com'));
    const existingName =
      typeof data.user.user_metadata?.full_name === 'string'
        ? data.user.user_metadata.full_name.trim()
        : '';

    return {
      canceled: false,
      session: data.session,
      user: data.user,
      fullName: firstSignInName || existingName || undefined,
      email: resolvedEmail,
      provider: 'apple',
      isPrivateRelay,
    };
  },

  async signInWithGoogle(): Promise<OAuthSignInResult> {
    requireSupabase();
    ensureGoogleConfigured();

    let response: Awaited<ReturnType<typeof GoogleSignin.signIn>>;
    try {
      if (Platform.OS === 'android') {
        await GoogleSignin.hasPlayServices({ showPlayServicesUpdateDialog: true });
      }
      response = await GoogleSignin.signIn();
    } catch (err) {
      if (isErrorWithCode(err)) {
        if (
          err.code === statusCodes.SIGN_IN_CANCELLED ||
          err.code === '-5' ||
          err.code === '12501'
        ) {
          return { canceled: true };
        }
        if (err.code === statusCodes.PLAY_SERVICES_NOT_AVAILABLE) {
          throw new Error('Google Play Services is unavailable on this device.');
        }
      }
      const rawCode =
        err && typeof err === 'object' && 'code' in err
          ? String((err as { code?: unknown }).code)
          : '';
      if (rawCode === '-5' || rawCode === '12501' || rawCode === 'ERR_CANCELED') {
        return { canceled: true };
      }
      throw err;
    }

    if (isCancelledResponse(response)) {
      return { canceled: true };
    }

    if (!isSuccessResponse(response) || !response.data.idToken) {
      throw new Error('Google sign-in did not return an identity token.');
    }

    const { data, error } = await supabase.auth.signInWithIdToken({
      provider: 'google',
      token: response.data.idToken,
    });
    if (error || !data.user) {
      throw error ?? new Error('Unable to complete Google sign-in.');
    }

    const googleName = response.data.user.name?.trim() ?? '';
    const existingName =
      typeof data.user.user_metadata?.full_name === 'string'
        ? data.user.user_metadata.full_name.trim()
        : '';
    if (googleName && !existingName) {
      await supabase.auth
        .updateUser({
          data: {
            full_name: googleName,
            auth_provider: 'google',
          },
        })
        .catch(() => {});
    }

    return {
      canceled: false,
      session: data.session,
      user: data.user,
      fullName: googleName || existingName || undefined,
      email: response.data.user.email ?? data.user.email ?? undefined,
      provider: 'google',
    };
  },

  async registerParentProfile(payload: {
    fullName: string;
    acceptTerms: boolean;
    timezone?: string;
  }) {
    requireSupabase();
    const { data, error } = await supabase.functions.invoke('parent-register', {
      body: payload,
    });
    if (error) throw error;
    return data as { ok: true; organizationId: string; role: 'parent' };
  },

  async requestPasswordReset(email: string) {
    requireSupabase();
    const { error } = await supabase.auth.resetPasswordForEmail(email.trim().toLowerCase(), {
      redirectTo: 'tinyos://reset-password',
    });
    if (error) throw error;
  },

  async updatePassword(newPassword: string) {
    requireSupabase();
    const { error } = await supabase.auth.updateUser({ password: newPassword });
    if (error) throw error;
  },

  async establishSessionFromDeepLink(
    rawUrl: string,
    defaultOtpType: 'recovery' | 'email' | 'magiclink' = 'email'
  ) {
    requireSupabase();
    const authParams = extractSupabaseAuthParams(rawUrl);
    if (!authParams) {
      return { handled: false as const, session: null, user: null };
    }

    if (authParams.error || authParams.errorCode || authParams.errorDescription) {
      const desc = (authParams.errorDescription || authParams.error || 'Auth link is invalid or expired.').replace(/\+/g, ' ');
      const err = new Error(desc) as Error & { code?: string };
      err.name = 'DeepLinkAuthError';
      err.code = authParams.errorCode || authParams.error;
      throw err;
    }

    if (authParams.accessToken && authParams.refreshToken) {
      const { data, error } = await supabase.auth.setSession({
        access_token: authParams.accessToken,
        refresh_token: authParams.refreshToken,
      });
      if (error) throw error;
      return {
        handled: true as const,
        type: authParams.type ?? defaultOtpType,
        session: data.session ?? null,
        user: data.user ?? null,
      };
    }

    if (authParams.code) {
      const { data, error } = await supabase.auth.exchangeCodeForSession(authParams.code);
      if (error) throw error;
      return {
        handled: true as const,
        type: authParams.type ?? defaultOtpType,
        session: data.session ?? null,
        user: data.user ?? null,
      };
    }

    if (authParams.tokenHash) {
      const otpTypeRaw = (authParams.type || defaultOtpType).toLowerCase();
      const otpType =
        otpTypeRaw === 'recovery'
          ? 'recovery'
          : otpTypeRaw === 'magiclink'
            ? 'magiclink'
            : otpTypeRaw === 'email_change'
              ? 'email_change'
              : 'email';
      const { data, error } = await supabase.auth.verifyOtp({
        token_hash: authParams.tokenHash,
        type: otpType,
      });
      if (error) throw error;
      return {
        handled: true as const,
        type: otpType,
        session: data.session ?? null,
        user: data.user ?? null,
      };
    }

    return { handled: false as const, session: null, user: null };
  },

  async changePassword(currentPassword: string, newPassword: string) {
    requireSupabase();
    const { data: userData, error: userErr } = await supabase.auth.getUser();
    if (userErr || !userData.user?.email) {
      throw userErr ?? new Error('Session unavailable.');
    }
    const verify = await supabase.auth.signInWithPassword({
      email: userData.user.email,
      password: currentPassword,
    });
    if (verify.error) {
      throw verify.error;
    }
    const { error: updateErr } = await supabase.auth.updateUser({ password: newPassword });
    if (updateErr) throw updateErr;
  },

  async resendVerificationEmail(email: string) {
    requireSupabase();
    const { error } = await supabase.auth.resend({
      type: 'signup',
      email: email.trim().toLowerCase(),
      options: { emailRedirectTo: 'tinyos://verify-email' },
    });
    if (error) throw error;
  },

  async checkEmailVerified(): Promise<boolean> {
    if (!isSupabaseConfigured) return false;
    await supabase.auth.refreshSession().catch(() => {});
    const { data, error } = await supabase.auth.getUser();
    if (error || !data.user) return false;
    return Boolean(data.user.email_confirmed_at);
  },

  async getSessionSnapshot() {
    if (!isSupabaseConfigured) return { session: null, user: null };
    const { data: sessionData, error } = await supabase.auth.getSession();
    if (error || !sessionData.session) {
      return { session: null, user: null };
    }
    let timer: ReturnType<typeof setTimeout> | undefined;
    try {
      const userResult = await Promise.race([
        supabase.auth.getUser(),
        new Promise<null>((resolve) => {
          timer = setTimeout(() => resolve(null), 4500);
        }),
      ]);
      if (!userResult || userResult.error || !userResult.data.user) {
        return { session: null, user: null };
      }
      return { session: sessionData.session, user: userResult.data.user };
    } finally {
      if (timer) clearTimeout(timer);
    }
  },

  async checkAdminMfaRequired(): Promise<{ required: boolean; factorId?: string }> {
    if (!isSupabaseConfigured) return { required: false };
    const { data } = await supabase.auth.mfa.getAuthenticatorAssuranceLevel();
    if (data?.nextLevel === 'aal2' && data.currentLevel !== 'aal2') {
      const factors = await supabase.auth.mfa.listFactors();
      const totp = factors.data?.totp?.[0];
      if (totp) return { required: true, factorId: totp.id };
    }
    return { required: false };
  },

  async verifyTotpCode(factorId: string, code: string) {
    requireSupabase();
    const challenge = await supabase.auth.mfa.challenge({ factorId });
    if (challenge.error) throw challenge.error;
    const verify = await supabase.auth.mfa.verify({
      factorId,
      challengeId: challenge.data.id,
      code,
    });
    if (verify.error) throw verify.error;
    return true;
  },

  async enrollTotp() {
    requireSupabase();
    const { data, error } = await supabase.auth.mfa.enroll({ factorType: 'totp' });
    if (error || !data) throw error ?? new Error('Could not start MFA setup');
    return {
      factorId: data.id,
      secret: data.totp.secret,
      uri: data.totp.uri,
    };
  },

  async saveParentKioskPin(pin: string) {
    requireSupabase();
    const { error } = await supabase.rpc('set_parent_kiosk_pin', { p_pin: pin });
    if (error) throw error;
  },

  async createOrganization(payload: {
    fullName: string;
    centerName: string;
    country: string;
    timezone: string;
    locale: 'en' | 'es';
    firstClassroom?: {
      name: string;
      ageGroup: 'infant' | 'toddler' | 'preschool' | 'after_school';
      capacity: number;
      targetRatioChildren: number;
    };
  }) {
    requireSupabase();
    const { data, error } = await supabase.functions.invoke('org-create', { body: payload });
    if (error) throw error;
    return data;
  },

  async lookupInvite(code: string) {
    requireSupabase();
    const { data, error } = await supabase.functions.invoke('invite-lookup', {
      body: { code },
    });
    if (error) throw error;
    return data;
  },

  async redeemInvite(code: string, childNameConfirmation?: string) {
    requireSupabase();
    const { data, error } = await supabase.functions.invoke('invite-redeem', {
      body: { code, childNameConfirmation },
    });
    if (error) throw error;
    return data;
  },

  async redeemInvitationCode(code: string) {
    requireSupabase();
    const { data, error } = await supabase.rpc('redeem_invitation', { code });
    if (error) throw error;
    return data as { ok: true; role: 'parent' | 'teacher' | 'center_admin'; center_id: string };
  },

  async createInvite(payload: {
    organizationId: string;
    role: 'teacher' | 'parent';
    deliveryChannel: 'email' | 'sms' | 'code';
    email?: string;
    phone?: string;
    classroomId?: string;
    childId?: string;
    expiresInHours: number;
  }) {
    requireSupabase();
    const { data, error } = await supabase.functions.invoke('invite-create', { body: payload });
    if (error) throw error;
    return data;
  },

  async revokeInvite(inviteId: string) {
    requireSupabase();
    const { data, error } = await supabase.functions.invoke('invite-revoke', {
      body: { inviteId },
    });
    if (error) throw error;
    return data;
  },

  async fetchAuthoritativeMemberships(userId: string) {
    if (!isSupabaseConfigured) {
      return null;
    }
    const [profileRes, rolesRes, guardiansRes, userRes] = await Promise.all([
      supabase
        .from('users')
        .select(
          'id, organization_id, email, full_name, phone, locale, biometric_enabled, auto_lock_minutes, quiet_hours_start, quiet_hours_end, notification_preferences, consent_signed_at'
        )
        .eq('id', userId)
        .maybeSingle(),
      supabase
        .from('roles')
        .select('id, organization_id, role, status, is_owner, site_id, classroom_ids, organizations(name)')
        .eq('user_id', userId)
        .eq('status', 'active'),
      supabase
        .from('guardians')
        .select('child_id, consent_signed_at')
        .eq('user_id', userId),
      supabase.auth.getUser(),
    ]);

    if (rolesRes.error) {
      throw new ProfileRoleError(
        'QUERY_ERROR',
        rolesRes.error.message || 'Unable to load role memberships.'
      );
    }
    if (profileRes?.error) {
      throw new ProfileRoleError(
        'QUERY_ERROR',
        profileRes.error.message || 'Unable to load user profile.'
      );
    }

    const authUser = userRes.data?.user;
    const childIds = (guardiansRes.data ?? []).map((g) => g.child_id);
    const consentFromGuardians = (guardiansRes.data ?? []).find((g) => g.consent_signed_at)?.consent_signed_at;
    const consentFromUsers =
      profileRes.data && 'consent_signed_at' in profileRes.data
        ? (profileRes.data.consent_signed_at as string | null)
        : null;
    const consentFromMeta =
      typeof authUser?.user_metadata?.consent_signed_at === 'string'
        ? authUser.user_metadata.consent_signed_at
        : null;

    let rawRoleValue: unknown = null;
    let memberships: Membership[] = (rolesRes.data ?? []).map((r) => {
      if (rawRoleValue === null) {
        rawRoleValue = r.role;
      }
      const normalized = normalizeRole(r.role);
      if (!normalized) {
        throw new ProfileRoleError(
          'UNKNOWN_ROLE',
          `Unknown membership role ${formatRawRole(r.role)}.`,
          r.role === null || r.role === undefined ? 'null' : String(r.role)
        );
      }
      const orgRel = Array.isArray(r.organizations) ? r.organizations[0] : r.organizations;
      return {
        id: r.id,
        organizationId: r.organization_id,
        centerId: r.organization_id,
        organizationName: orgRel?.name ?? 'TinyOs Center',
        role: normalized,
        isOwner: Boolean(r.is_owner),
        siteId: r.site_id ?? undefined,
        classroomIds: Array.isArray(r.classroom_ids) ? r.classroom_ids : [],
        childIds: normalized === 'parent' ? childIds : [],
        status: 'active',
      };
    });

    type PartFProfileRow = {
      id: string;
      center_id: string | null;
      organization_id: string | null;
      role: string | null;
      onboarding_completed: boolean | null;
      consent_signed_at?: string | null;
    };

    type CenterMemberRow = {
      id: string;
      center_id: string;
      role: string;
    };

    let partFData: PartFProfileRow | null = null;

    if (memberships.length === 0) {
      const profilesTable = supabase.from('profiles') as { select?: unknown } | null | undefined;
      const rawProfileRes =
        typeof profilesTable?.select === 'function'
          ? await supabase
              .from('profiles')
              .select('id, center_id, organization_id, role, onboarding_completed, consent_signed_at')
              .eq('id', userId)
              .maybeSingle()
          : { data: null, error: null };
      const typedProfileRes = rawProfileRes as {
        data: PartFProfileRow | null;
        error: { message?: string } | null;
      };
      if (typedProfileRes.error) {
        throw new ProfileRoleError(
          'QUERY_ERROR',
          typedProfileRes.error.message || 'Unable to load profile row.'
        );
      }
      partFData = typedProfileRes.data ?? null;

      const cmTable = supabase.from('center_members') as { select?: unknown } | null | undefined;
      const rawCenterMembersRes =
        typeof cmTable?.select === 'function'
          ? await supabase.from('center_members').select('id, center_id, role').eq('user_id', userId)
          : { data: null, error: null };
      const typedCenterMembersRes = rawCenterMembersRes as {
        data: CenterMemberRow[] | null;
        error: { message?: string } | null;
      };

      if (!typedCenterMembersRes.error && Array.isArray(typedCenterMembersRes.data) && typedCenterMembersRes.data.length > 0) {
        memberships = typedCenterMembersRes.data.map((cm) => {
          if (rawRoleValue === null) {
            rawRoleValue = cm.role;
          }
          const mappedRole = normalizeRole(cm.role);
          if (!mappedRole) {
            throw new ProfileRoleError(
              'UNKNOWN_ROLE',
              `Unknown center membership role ${formatRawRole(cm.role)}.`,
              cm.role === null || cm.role === undefined ? 'null' : String(cm.role)
            );
          }
          return {
            id: cm.id,
            organizationId: cm.center_id,
            centerId: cm.center_id,
            organizationName: 'TinyOs Center',
            role: mappedRole,
            isOwner: mappedRole === 'director',
            classroomIds: [],
            childIds: mappedRole === 'parent' ? childIds : [],
            status: 'active',
          };
        });
      } else {
        const centerId = partFData?.center_id ?? partFData?.organization_id;
        if (partFData) {
          rawRoleValue = partFData.role;
        }
        const mappedRole = partFData ? normalizeRole(partFData.role) : null;
        const canAcceptProfileMembership =
          Boolean(centerId) &&
          (Boolean(partFData?.onboarding_completed) || (mappedRole !== null && mappedRole !== 'parent'));
        if (canAcceptProfileMembership && centerId) {
          if (!mappedRole) {
            throw new ProfileRoleError(
              'UNKNOWN_ROLE',
              `Unknown profile role ${formatRawRole(partFData?.role)}.`,
              partFData?.role === null || partFData?.role === undefined
                ? 'null'
                : String(partFData.role)
            );
          }
          memberships = [
            {
              id: `profile-${partFData!.id}`,
              organizationId: centerId,
              centerId,
              organizationName: 'TinyOs Center',
              role: mappedRole,
              isOwner: mappedRole === 'director',
              classroomIds: [],
              childIds: mappedRole === 'parent' ? childIds : [],
              status: 'active',
            },
          ];
        }
      }
    }

    const consentFromProfiles = partFData?.consent_signed_at ?? null;
    const consentSignedAt =
      consentFromGuardians ??
      consentFromUsers ??
      consentFromProfiles ??
      consentFromMeta ??
      (partFData?.onboarding_completed ? new Date(0).toISOString() : null);

    return {
      profile: profileRes.data,
      hasProfileRow: Boolean(profileRes.data || partFData || memberships.length > 0),
      rawRole:
        rawRoleValue !== null && rawRoleValue !== undefined ? String(rawRoleValue) : null,
      memberships,
      consentSignedAt,
      linkedProviders: extractLinkedProviders(authUser),
      authUser,
    };
  },

  async deleteAccount(options?: { currentPassword?: string; organizationId?: string }) {
    requireSupabase();
    const { data: userData, error: userErr } = await supabase.auth.getUser();
    if (userErr || !userData.user) {
      throw userErr ?? new Error('Not signed in.');
    }

    if (options?.currentPassword && userData.user.email) {
      const reauth = await supabase.auth.signInWithPassword({
        email: userData.user.email,
        password: options.currentPassword,
      });
      if (reauth.error) {
        throw reauth.error;
      }
    }

    const appleAuthorizationCode = (await getSecureValue(APPLE_AUTH_CODE_KEY)) ?? undefined;
    const { data, error } = await supabase.functions.invoke('privacy-export-delete', {
      body: {
        action: 'delete_account',
        organizationId: options?.organizationId,
        appleAuthorizationCode,
      },
    });
    if (error) {
      throw error;
    }

    await this.signOut();
    return data as { ok: true; status: 'deleted'; appleTokenRevoked?: boolean };
  },

  async signOut() {
    await GoogleSignin.signOut().catch(() => {});
    if (isSupabaseConfigured) {
      await supabase.auth.signOut({ scope: 'local' }).catch(() => {});
    }
    await clearSecureSessionTokens();
  },
};
