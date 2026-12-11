import * as AppleAuthentication from 'expo-apple-authentication';
import * as Crypto from 'expo-linking';
import * as WebBrowser from 'expo-web-browser';
import { Platform } from 'react-native';

import { clearSecureSessionTokens, isSupabaseConfigured, supabase } from '@/lib/supabase';
import type { Membership, UserRole } from '@/lib/types/domain';

/** Non-PII, token-free Auth API wrapper backed by Supabase Auth & Edge Functions. */
export const authService = {
  async signInWithPassword(email: string, password: string) {
    if (!isSupabaseConfigured) {
      return { demo: true as const };
    }
    const { data, error } = await supabase.auth.signInWithPassword({ email, password });
    if (error) throw error;
    return { demo: false as const, session: data.session, user: data.user };
  },

  async signUpWithEmail(email: string, password: string, fullName: string) {
    if (!isSupabaseConfigured) {
      return { demo: true as const, needsEmailVerification: false };
    }
    const redirectTo = Crypto.createURL('/(auth)/verify-email');
    const { data, error } = await supabase.auth.signUp({
      email,
      password,
      options: {
        emailRedirectTo: redirectTo,
        data: { full_name: fullName },
      },
    });
    if (error) throw error;
    return {
      demo: false as const,
      session: data.session,
      user: data.user,
      needsEmailVerification: Boolean(data.user && !data.user.email_confirmed_at),
    };
  },

  async sendMagicLink(email: string) {
    if (!isSupabaseConfigured) {
      return { demo: true as const };
    }
    const emailRedirectTo = Crypto.createURL('/auth/callback');
    const { error } = await supabase.auth.signInWithOtp({
      email,
      options: { emailRedirectTo },
    });
    if (error) throw error;
    return { demo: false as const };
  },

  async signInWithApple() {
    if (!isSupabaseConfigured) {
      return { demo: true as const };
    }
    if (Platform.OS === 'ios') {
      let credential: AppleAuthentication.AppleAuthenticationCredential;
      try {
        credential = await AppleAuthentication.signInAsync({
          requestedScopes: [
            AppleAuthentication.AppleAuthenticationScope.FULL_NAME,
            AppleAuthentication.AppleAuthenticationScope.EMAIL,
          ],
        });
      } catch (err: unknown) {
        if (
          typeof err === 'object' &&
          err !== null &&
          'code' in err &&
          (err as { code?: string }).code === 'ERR_REQUEST_CANCELED'
        ) {
          throw new Error('Apple sign-in was cancelled.');
        }
        throw err;
      }
      if (!credential.identityToken) {
        throw new Error('Apple sign-in did not return an identity token');
      }
      const { data, error } = await supabase.auth.signInWithIdToken({
        provider: 'apple',
        token: credential.identityToken,
      });
      if (error) throw error;

      // Apple only sends fullName on the very first sign-in; persist it to Supabase user metadata.
      const fullName = [credential.fullName?.givenName, credential.fullName?.familyName]
        .filter(Boolean)
        .join(' ')
        .trim();
      if (fullName) {
        await supabase.auth.updateUser({ data: { full_name: fullName } }).catch(() => {});
      }

      return {
        demo: false as const,
        session: data.session,
        user: data.user,
        fullName: fullName || (data.user?.user_metadata?.full_name as string | undefined),
        email: credential.email ?? data.user?.email ?? undefined,
      };
    }

    const redirectTo = Crypto.createURL('/auth/callback');
    const { data, error } = await supabase.auth.signInWithOAuth({
      provider: 'apple',
      options: { redirectTo, skipBrowserRedirect: true },
    });
    if (error) throw error;
    if (data.url) {
      const res = await WebBrowser.openAuthSessionAsync(data.url, redirectTo);
      if (res.type === 'success' && res.url) {
        const codeMatch = res.url.match(/[?&]code=([^&#]+)/);
        if (codeMatch?.[1]) {
          await supabase.auth.exchangeCodeForSession(codeMatch[1]);
        }
      }
    }
    const { data: userRes } = await supabase.auth.getUser().catch(() => ({ data: { user: null } }));
    return {
      demo: false as const,
      user: userRes.user ?? undefined,
      email: userRes.user?.email ?? undefined,
      fullName: (userRes.user?.user_metadata?.full_name as string | undefined) ?? undefined,
    };
  },

  async signInWithGoogle() {
    if (!isSupabaseConfigured) {
      return { demo: true as const };
    }
    const redirectTo = Crypto.createURL('/auth/callback');
    const { data, error } = await supabase.auth.signInWithOAuth({
      provider: 'google',
      options: { redirectTo, skipBrowserRedirect: true },
    });
    if (error) throw error;
    if (data.url) {
      const res = await WebBrowser.openAuthSessionAsync(data.url, redirectTo);
      if (res.type === 'success' && res.url) {
        const codeMatch = res.url.match(/[?&]code=([^&#]+)/);
        if (codeMatch?.[1]) {
          await supabase.auth.exchangeCodeForSession(codeMatch[1]);
        }
      }
    }
    const { data: userRes } = await supabase.auth.getUser().catch(() => ({ data: { user: null } }));
    return {
      demo: false as const,
      user: userRes.user ?? undefined,
      email: userRes.user?.email ?? undefined,
      fullName: (userRes.user?.user_metadata?.full_name as string | undefined) ?? undefined,
    };
  },

  async requestPasswordReset(email: string) {
    if (!isSupabaseConfigured) {
      return { demo: true as const };
    }
    const redirectTo = Crypto.createURL('/(auth)/reset-password');
    const { error } = await supabase.auth.resetPasswordForEmail(email, { redirectTo });
    if (error) throw error;
    return { demo: false as const };
  },

  async updatePassword(newPassword: string) {
    if (!isSupabaseConfigured) {
      return { demo: true as const };
    }
    const { error } = await supabase.auth.updateUser({ password: newPassword });
    if (error) throw error;
    return { demo: false as const };
  },

  async resendVerificationEmail(email: string) {
    if (!isSupabaseConfigured) {
      return { demo: true as const };
    }
    const { error } = await supabase.auth.resend({
      type: 'signup',
      email,
    });
    if (error) throw error;
    return { demo: false as const };
  },

  async checkEmailVerified(): Promise<boolean> {
    if (!isSupabaseConfigured) return false;
    const { data, error } = await supabase.auth.getUser();
    if (error || !data.user) return false;
    return Boolean(data.user.email_confirmed_at);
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
    if (!isSupabaseConfigured) return true;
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
    if (!isSupabaseConfigured) {
      return {
        demo: true as const,
        factorId: 'demo-totp',
        secret: 'JBSWY3DPEHPK3PXP',
        uri: 'otpauth://totp/TinyOs:Admin?secret=JBSWY3DPEHPK3PXP&issuer=TinyOs',
      };
    }
    const { data, error } = await supabase.auth.mfa.enroll({ factorType: 'totp' });
    if (error || !data) throw error ?? new Error('Could not start MFA setup');
    return {
      demo: false as const,
      factorId: data.id,
      secret: data.totp.secret,
      uri: data.totp.uri,
    };
  },

  async saveParentKioskPin(pin: string) {
    if (!isSupabaseConfigured) {
      return { demo: true as const };
    }
    const { error } = await supabase.rpc('set_parent_kiosk_pin', { p_pin: pin });
    if (error) throw error;
    return { demo: false as const };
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
    const { data, error } = await supabase.functions.invoke('org-create', { body: payload });
    if (error) throw error;
    return data;
  },

  async lookupInvite(code: string) {
    const { data, error } = await supabase.functions.invoke('invite-lookup', {
      body: { code },
    });
    if (error) throw error;
    return data;
  },

  async redeemInvite(code: string, childNameConfirmation?: string) {
    const { data, error } = await supabase.functions.invoke('invite-redeem', {
      body: { code, childNameConfirmation },
    });
    if (error) throw error;
    return data;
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
    const { data, error } = await supabase.functions.invoke('invite-create', { body: payload });
    if (error) throw error;
    return data;
  },

  async revokeInvite(inviteId: string) {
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
    const [profileRes, rolesRes, guardiansRes] = await Promise.all([
      supabase
        .from('users')
        .select(
          'id, organization_id, email, full_name, phone, locale, biometric_enabled, auto_lock_minutes, quiet_hours_start, quiet_hours_end, notification_preferences'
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
    ]);

    if (rolesRes.error) {
      throw rolesRes.error;
    }

    const childIds = (guardiansRes.data ?? []).map((g) => g.child_id);
    const consentSignedAt =
      (guardiansRes.data ?? []).find((g) => g.consent_signed_at)?.consent_signed_at ??
      new Date().toISOString();

    const memberships: Membership[] = (rolesRes.data ?? []).map((r) => {
      const orgRel = Array.isArray(r.organizations) ? r.organizations[0] : r.organizations;
      return {
        id: r.id,
        organizationId: r.organization_id,
        organizationName: orgRel?.name ?? 'TinyOs Center',
        role: r.role as UserRole,
        isOwner: Boolean(r.is_owner),
        siteId: r.site_id ?? undefined,
        classroomIds: Array.isArray(r.classroom_ids) ? r.classroom_ids : [],
        childIds: r.role === 'parent' ? childIds : [],
        status: 'active',
      };
    });

    return {
      profile: profileRes.data,
      memberships,
      consentSignedAt,
    };
  },

  async signOut() {
    if (isSupabaseConfigured) {
      await supabase.auth.signOut({ scope: 'local' }).catch(() => {});
    }
    await clearSecureSessionTokens();
  },
};

