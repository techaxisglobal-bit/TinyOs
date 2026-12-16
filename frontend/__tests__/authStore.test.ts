import * as SecureStore from 'expo-secure-store';

jest.mock('@/lib/supabase', () => {
  const actual = jest.requireActual('@/lib/supabase');
  return {
    ...actual,
    isSupabaseConfigured: true,
  };
});

import { APPLE_AUTH_CODE_KEY, supabase } from '@/lib/supabase';
import { useAppStore } from '@/stores/appStore';
import { useAuthStore } from '@/stores/authStore';

function mockEdgeInvoke(
  impl: (fnName: string, options?: { body?: unknown }) => Promise<{ data: unknown; error: unknown }>
) {
  const invoke = jest.fn(impl);
  jest.spyOn(supabase, 'functions', 'get').mockReturnValue({ invoke } as never);
  return invoke;
}

function mockAuthoritativeDb(params: {
  userId: string;
  email: string;
  fullName: string;
  roles: {
    id: string;
    organization_id: string;
    role: 'parent' | 'teacher' | 'director';
    status: string;
    is_owner: boolean;
    site_id?: string | null;
    classroom_ids?: string[];
    organizations?: { name: string };
  }[];
  childIds?: string[];
  consentSignedAt?: string | null;
}) {
  jest.spyOn(supabase, 'from').mockImplementation((table: string) => {
    if (table === 'users') {
      return {
        select: () => ({
          eq: () => ({
            maybeSingle: async () => ({
              data: {
                id: params.userId,
                organization_id: params.roles[0]?.organization_id ?? null,
                email: params.email,
                full_name: params.fullName,
                phone: null,
                locale: 'en',
                biometric_enabled: false,
                auto_lock_minutes: 5,
                quiet_hours_start: '21:00',
                quiet_hours_end: '07:00',
                notification_preferences: { push: true, email: true, sms: false, emergency_bypass: true },
              },
              error: null,
            }),
          }),
        }),
      } as never;
    }
    if (table === 'roles') {
      return {
        select: () => ({
          eq: () => ({
            eq: async () => ({
              data: params.roles,
              error: null,
            }),
          }),
        }),
      } as never;
    }
    if (table === 'guardians') {
      return {
        select: () => ({
          eq: async () => ({
            data: (params.childIds ?? []).map((id) => ({
              child_id: id,
              consent_signed_at: params.consentSignedAt ?? '2026-12-01T00:00:00Z',
            })),
            error: null,
          }),
        }),
      } as never;
    }
    return {} as never;
  });
}

describe('Real Auth Store: Email, Roles, Lockout, Cold-Start, Invites, Password & Delete', () => {
  beforeEach(async () => {
    jest.restoreAllMocks();
    useAppStore.getState().setOnline(true);
    useAuthStore.getState().resetRateLimitForTest();
    useAppStore.getState().resetSessionData();
    useAuthStore.setState({
      initialized: true,
      loading: false,
      status: 'unauthenticated',
      signOutReason: null,
      pendingVerificationEmail: null,
      pendingRegistration: null,
      pendingWizard: null,
      pendingUser: null,
      linkedProviders: [],
      memberships: [],
      activeMembership: null,
      invites: [],
    });
  });

  it('authenticates real password users by authoritative DB roles and detects dual-role picker', async () => {
    const mockAdmin = {
      id: 'user-dir-1',
      email: 'director@sunnybrook.org',
      email_confirmed_at: '2026-12-01T10:00:00Z',
      app_metadata: { provider: 'email', providers: ['email'] },
      user_metadata: { full_name: 'Elena Vance', consent_signed_at: '2026-12-01T10:00:00Z' },
      identities: [{ provider: 'email' }],
    };

    jest.spyOn(supabase.auth, 'signInWithPassword').mockResolvedValue({
      data: { user: mockAdmin as never, session: { access_token: 'tok-dir' } as never },
      error: null,
    });
    jest.spyOn(supabase.auth, 'getUser').mockResolvedValue({
      data: { user: mockAdmin as never },
      error: null,
    });
    jest.spyOn(supabase.auth.mfa, 'getAuthenticatorAssuranceLevel').mockResolvedValue({
      data: { currentLevel: 'aal1', nextLevel: 'aal1', currentAuthenticationMethods: [] },
      error: null,
    });

    mockAuthoritativeDb({
      userId: 'user-dir-1',
      email: 'director@sunnybrook.org',
      fullName: 'Elena Vance',
      roles: [
        {
          id: 'mem-dir',
          organization_id: 'org-1',
          role: 'director',
          status: 'active',
          is_owner: true,
          classroom_ids: ['room-1'],
          organizations: { name: 'Sunnybrook' },
        },
      ],
    });

    const dirRes = await useAuthStore.getState().signInWithPassword('director@sunnybrook.org', 'TinyOs123!');
    expect(dirRes).toEqual({ ok: true, next: 'authenticated' });
    expect(useAppStore.getState().currentUser?.role).toBe('director');

    // Dual-role user enters role_picker and can select Teacher
    const mockDual = {
      ...mockAdmin,
      id: 'user-dual-1',
      email: 'dual@sunnybrook.org',
    };
    jest.spyOn(supabase.auth, 'signInWithPassword').mockResolvedValue({
      data: { user: mockDual as never, session: { access_token: 'tok-dual' } as never },
      error: null,
    });
    jest.spyOn(supabase.auth, 'getUser').mockResolvedValue({
      data: { user: mockDual as never },
      error: null,
    });
    mockAuthoritativeDb({
      userId: 'user-dual-1',
      email: 'dual@sunnybrook.org',
      fullName: 'Jordan Kim',
      roles: [
        {
          id: 'mem-parent',
          organization_id: 'org-1',
          role: 'parent',
          status: 'active',
          is_owner: false,
          classroom_ids: [],
          organizations: { name: 'Sunnybrook' },
        },
        {
          id: 'mem-teacher',
          organization_id: 'org-1',
          role: 'teacher',
          status: 'active',
          is_owner: false,
          classroom_ids: ['room-1'],
          organizations: { name: 'Sunnybrook' },
        },
      ],
    });

    const dualRes = await useAuthStore.getState().signInWithPassword('dual@sunnybrook.org', 'TinyOs123!');
    expect(dualRes).toEqual({ ok: true, next: 'role_picker' });
    expect(useAuthStore.getState().memberships).toHaveLength(2);

    useAuthStore.getState().selectMembership('mem-teacher');
    expect(useAuthStore.getState().status).toBe('authenticated');
    expect(useAppStore.getState().currentUser?.role).toBe('teacher');
  });

  it('blocks sign-in cleanly when offline and locks out after 5 consecutive failures', async () => {
    useAppStore.getState().setOnline(false);
    const offlineRes = await useAuthStore.getState().signInWithPassword('parent@test.com', 'Password1!');
    expect(offlineRes.ok).toBe(false);
    if (!offlineRes.ok) {
      expect(offlineRes.error.toLowerCase()).toContain('offline');
    }

    useAppStore.getState().setOnline(true);
    jest.spyOn(supabase.auth, 'signInWithPassword').mockResolvedValue({
      data: { user: null, session: null },
      error: { message: 'Invalid login credentials' } as never,
    });

    for (let i = 0; i < 4; i += 1) {
      const fail = await useAuthStore.getState().signInWithPassword('parent@test.com', 'Wrong123!');
      expect(fail.ok).toBe(false);
    }
    const fifth = await useAuthStore.getState().signInWithPassword('parent@test.com', 'Wrong123!');
    expect(fifth.ok).toBe(false);
    if (!fifth.ok) {
      expect(fifth.error).toContain('60 seconds');
    }

    const duringLock = await useAuthStore.getState().signInWithPassword('parent@test.com', 'Password1!');
    expect(duringLock.ok).toBe(false);
    if (!duringLock.ok) {
      expect(duringLock.error).toContain('Too many sign-in attempts');
    }
  });

  it('registers Parent via email -> verify_email -> server-side parent-register Edge Function', async () => {
    const parentUser = {
      id: 'parent-user-1',
      email: 'maya@family.com',
      email_confirmed_at: null as string | null,
      app_metadata: { provider: 'email', providers: ['email'] },
      user_metadata: { full_name: 'Maya Patel', consent_signed_at: '2026-12-11T00:00:00Z' },
      identities: [{ provider: 'email', id: 'id-1' }],
    };

    jest.spyOn(supabase.auth, 'signUp').mockResolvedValue({
      data: { user: parentUser as never, session: null },
      error: null,
    });

    const signUpRes = await useAuthStore.getState().signUpWithEmail({
      fullName: 'Maya Patel',
      email: 'maya@family.com',
      password: 'Password1!',
      accountType: 'parent',
      acceptTerms: true,
    });

    expect(signUpRes).toEqual({
      ok: true,
      needsVerification: true,
      next: 'verify_email',
      role: 'parent',
    });
    expect(useAuthStore.getState().status).toBe('verify_email');

    // Resend verification triggers Supabase resend
    const resendSpy = jest.spyOn(supabase.auth, 'resend').mockResolvedValue({
      data: { user: null, session: null },
      error: null,
    });
    const resendOk = await useAuthStore.getState().resendVerificationEmail();
    expect(resendOk).toEqual({ ok: true });
    expect(resendSpy).toHaveBeenCalledWith(
      expect.objectContaining({ type: 'signup', email: 'maya@family.com' })
    );

    // Confirm email -> checkAndAdvanceVerification invokes server-side parent-register
    const confirmedUser = { ...parentUser, email_confirmed_at: '2026-12-11T00:05:00Z' };
    jest.spyOn(supabase.auth, 'refreshSession').mockResolvedValue({
      data: { user: confirmedUser as never, session: { access_token: 'tok-p' } as never },
      error: null,
    });
    jest.spyOn(supabase.auth, 'getSession').mockResolvedValue({
      data: { session: { access_token: 'tok-p', user: confirmedUser } as never },
      error: null,
    });
    jest.spyOn(supabase.auth, 'getUser').mockResolvedValue({
      data: { user: confirmedUser as never },
      error: null,
    });
    const invokeSpy = mockEdgeInvoke(async () => ({
      data: { ok: true, organizationId: 'org-fam-1', role: 'parent' },
      error: null,
    }));
    mockAuthoritativeDb({
      userId: 'parent-user-1',
      email: 'maya@family.com',
      fullName: 'Maya Patel',
      roles: [
        {
          id: 'mem-p-1',
          organization_id: 'org-fam-1',
          role: 'parent',
          status: 'active',
          is_owner: false,
          classroom_ids: [],
          organizations: { name: "Maya Patel's Family" },
        },
      ],
    });

    const verified = await useAuthStore.getState().checkAndAdvanceVerification();
    expect(verified).toBe(true);
    expect(invokeSpy).toHaveBeenCalledWith('parent-register', {
      body: expect.objectContaining({ fullName: 'Maya Patel', acceptTerms: true }),
    });
    expect(useAuthStore.getState().status).toBe('authenticated');
    expect(useAppStore.getState().currentUser?.role).toBe('parent');
  });

  it('rejects teacher self-signup without a valid teacher invite code', async () => {
    const signUpSpy = jest.spyOn(supabase.auth, 'signUp');
    mockEdgeInvoke(async () => ({
      data: { valid: false, status: 'invalid' },
      error: null,
    }));

    const res = await useAuthStore.getState().signUpWithEmail({
      fullName: 'Teacher Attempt',
      email: 't@school.org',
      password: 'Password1!',
      accountType: 'teacher',
      inviteCode: 'BAD999',
      acceptTerms: true,
    });

    expect(res.ok).toBe(false);
    expect(signUpSpy).not.toHaveBeenCalled();
  });

  it('restores persisted session on cold start without login flash', async () => {
    const teacherUser = {
      id: 'teacher-1',
      email: 'ms.clara@sunnybrook.org',
      email_confirmed_at: '2026-12-01T08:00:00Z',
      app_metadata: { provider: 'email', providers: ['email'] },
      user_metadata: { full_name: 'Clara Diaz', consent_signed_at: '2026-12-01T08:00:00Z' },
      identities: [{ provider: 'email' }],
    };

    jest.spyOn(supabase.auth, 'getSession').mockResolvedValue({
      data: { session: { access_token: 'persisted-tok', user: teacherUser } as never },
      error: null,
    });
    jest.spyOn(supabase.auth, 'getUser').mockResolvedValue({
      data: { user: teacherUser as never },
      error: null,
    });
    jest.spyOn(supabase.auth.mfa, 'getAuthenticatorAssuranceLevel').mockResolvedValue({
      data: { currentLevel: 'aal1', nextLevel: 'aal1', currentAuthenticationMethods: [] },
      error: null,
    });
    mockAuthoritativeDb({
      userId: 'teacher-1',
      email: 'ms.clara@sunnybrook.org',
      fullName: 'Clara Diaz',
      roles: [
        {
          id: 'mem-t-1',
          organization_id: 'org-1',
          role: 'teacher',
          status: 'active',
          is_owner: false,
          classroom_ids: ['room-saplings'],
          organizations: { name: 'Sunnybrook' },
        },
      ],
    });

    await useAuthStore.getState().bootstrapSession();

    expect(useAuthStore.getState().initialized).toBe(true);
    expect(useAuthStore.getState().status).toBe('authenticated');
    expect(useAppStore.getState().currentUser?.role).toBe('teacher');
  });

  it('changes password after re-auth and deletes account including Apple code & token cleanup', async () => {
    const authUser = {
      id: 'user-del-1',
      email: 'parent@tinyos.app',
      app_metadata: { provider: 'email', providers: ['email', 'apple'] },
      user_metadata: { full_name: 'Pat Guardian' },
    };

    useAppStore.setState({
      currentUser: {
        id: 'user-del-1',
        organizationId: 'org-1',
        email: 'parent@tinyos.app',
        fullName: 'Pat Guardian',
        role: 'parent',
        assignedClassroomIds: [],
        childIds: ['child-1'],
        locale: 'en',
        authProviders: ['email', 'apple'],
        biometricEnabled: false,
        consentSignedAt: '2026-12-01T00:00:00Z',
        notificationPreferences: { push: true, email: true, sms: false, emergencyBypass: true },
      },
    });

    jest.spyOn(supabase.auth, 'getUser').mockResolvedValue({
      data: { user: authUser as never },
      error: null,
    });
    const reauthSpy = jest.spyOn(supabase.auth, 'signInWithPassword').mockResolvedValue({
      data: { user: authUser as never, session: { access_token: 'ok' } as never },
      error: null,
    });
    const updatePwdSpy = jest.spyOn(supabase.auth, 'updateUser').mockResolvedValue({
      data: { user: authUser as never },
      error: null,
    });

    const pwdRes = await useAuthStore.getState().changePassword('OldPassword1!', 'NewPassword2!');
    expect(pwdRes).toEqual({ ok: true });
    expect(reauthSpy).toHaveBeenCalledWith({
      email: 'parent@tinyos.app',
      password: 'OldPassword1!',
    });
    expect(updatePwdSpy).toHaveBeenCalledWith({ password: 'NewPassword2!' });

    (SecureStore.getItemAsync as jest.Mock).mockImplementation(async (key: string) =>
      key === APPLE_AUTH_CODE_KEY ? 'stored-apple-auth-code' : null
    );
    const invokeSpy = mockEdgeInvoke(async () => ({
      data: { ok: true, status: 'deleted', appleTokenRevoked: true },
      error: null,
    }));
    const signOutSpy = jest.spyOn(supabase.auth, 'signOut').mockResolvedValue({ error: null });

    const delRes = await useAuthStore.getState().deleteAccount('NewPassword2!');
    expect(delRes).toEqual({ ok: true });
    expect(invokeSpy).toHaveBeenCalledWith('privacy-export-delete', {
      body: expect.objectContaining({
        action: 'delete_account',
        appleAuthorizationCode: 'stored-apple-auth-code',
      }),
    });
    expect(signOutSpy).toHaveBeenCalled();
    expect(useAppStore.getState().currentUser).toBeNull();
    expect(useAuthStore.getState().status).toBe('unauthenticated');
  });

  it('verifies 6-to-8-digit email OTP, auto-resends on unconfirmed login, and completes recovery OTP flow', async () => {
    const confirmedUser = {
      id: 'otp-user-1',
      email: 'family@tinyos.app',
      email_confirmed_at: '2026-12-11T00:00:00Z',
      app_metadata: { provider: 'email', providers: ['email'] },
      user_metadata: { full_name: 'Maya Family' },
    };

    useAuthStore.setState({
      status: 'verify_email',
      pendingVerificationEmail: 'family@tinyos.app',
      pendingRegistration: {
        accountType: 'parent',
        fullName: 'Maya Family',
        acceptTerms: true,
      },
    });

    const verifyOtpSpy = jest.spyOn(supabase.auth, 'verifyOtp').mockResolvedValue({
      data: { user: confirmedUser as never, session: { access_token: 'otp-sess-1' } as never },
      error: null,
    });
    jest.spyOn(supabase.auth, 'getUser').mockResolvedValue({
      data: { user: confirmedUser as never },
      error: null,
    });
    mockEdgeInvoke(async (fn) => {
      if (fn === 'parent-register') {
        return { data: { ok: true, organizationId: 'fam-org-1', role: 'parent' }, error: null };
      }
      return { data: { ok: true }, error: null };
    });
    mockAuthoritativeDb({
      userId: 'otp-user-1',
      email: 'family@tinyos.app',
      fullName: 'Maya Family',
      roles: [
        {
          id: 'mem-otp-parent',
          organization_id: 'fam-org-1',
          role: 'parent',
          status: 'active',
          is_owner: false,
          organizations: { name: 'Maya Family Workspace' },
        },
      ],
    });

    const badOtp = await useAuthStore.getState().verifyEmailOtp('123');
    expect(badOtp.ok).toBe(false);

    const okSixOtp = await useAuthStore.getState().verifyEmailOtp('123456');
    expect(verifyOtpSpy).toHaveBeenCalledWith({
      email: 'family@tinyos.app',
      token: '123456',
      type: 'email',
    });
    expect(okSixOtp).toEqual({ ok: true, next: 'authenticated', role: 'parent' });

    useAuthStore.setState({ status: 'verify_email', pendingVerificationEmail: 'family@tinyos.app' });
    const okOtp = await useAuthStore.getState().verifyEmailOtp('12345678');
    expect(verifyOtpSpy).toHaveBeenCalledWith({
      email: 'family@tinyos.app',
      token: '12345678',
      type: 'email',
    });
    expect(okOtp).toEqual({ ok: true, next: 'authenticated', role: 'parent' });
    expect(useAuthStore.getState().session?.access_token).toBe('otp-sess-1');

    // Login on unverified account automatically resends verification OTP and transitions to verify_email
    jest.spyOn(supabase.auth, 'signInWithPassword').mockRejectedValueOnce({
      code: 'email_not_confirmed',
      message: 'Email not confirmed',
    });
    const resendSpy = jest.spyOn(supabase.auth, 'resend').mockResolvedValue({
      data: { user: null, session: null },
      error: null,
    });
    const unconfirmedLogin = await useAuthStore
      .getState()
      .signInWithPassword('unverified@tinyos.app', 'Password1!');
    expect(unconfirmedLogin).toEqual({ ok: true, next: 'verify_email' });
    expect(resendSpy).toHaveBeenCalledWith(
      expect.objectContaining({ type: 'signup', email: 'unverified@tinyos.app' })
    );

    // Recovery OTP -> Update Password -> clean sign-out of recovery session
    const resetReqSpy = jest
      .spyOn(supabase.auth, 'resetPasswordForEmail')
      .mockResolvedValue({ data: {}, error: null });
    const reqRes = await useAuthStore.getState().requestPasswordReset('family@tinyos.app');
    expect(reqRes).toEqual({ ok: true });
    expect(resetReqSpy).toHaveBeenCalledWith(
      'family@tinyos.app',
      expect.objectContaining({ redirectTo: 'tinyos://reset-password' })
    );

    verifyOtpSpy.mockResolvedValueOnce({
      data: { user: confirmedUser as never, session: { access_token: 'rec-sess-1' } as never },
      error: null,
    });
    const recRes = await useAuthStore.getState().verifyRecoveryOtp('family@tinyos.app', '87654321');
    expect(recRes).toEqual({ ok: true });
    expect(verifyOtpSpy).toHaveBeenLastCalledWith({
      email: 'family@tinyos.app',
      token: '87654321',
      type: 'recovery',
    });

    const updSpy = jest.spyOn(supabase.auth, 'updateUser').mockResolvedValue({
      data: { user: confirmedUser as never },
      error: null,
    });
    const signOutSpy = jest.spyOn(supabase.auth, 'signOut').mockResolvedValue({ error: null });
    const updRes = await useAuthStore.getState().updatePassword('NewStrongPass1!');
    expect(updRes).toEqual({ ok: true });
    expect(updSpy).toHaveBeenCalledWith({ password: 'NewStrongPass1!' });
    expect(signOutSpy).toHaveBeenCalled();
    expect(useAuthStore.getState().session).toBeNull();

    // Deep-link recovery URL establishes Supabase session from hash tokens and PKCE codes
    const setSessionSpy = jest.spyOn(supabase.auth, 'setSession').mockResolvedValueOnce({
      data: { user: confirmedUser as never, session: { access_token: 'dl-hash-sess' } as never },
      error: null,
    });
    const dlHash = await useAuthStore
      .getState()
      .hydrateAuthDeepLink(
        'tinyos://reset-password#access_token=acc-1&refresh_token=ref-1&type=recovery',
        'recovery'
      );
    expect(dlHash).toEqual({ ok: true, handled: true, type: 'recovery' });
    expect(setSessionSpy).toHaveBeenCalledWith({
      access_token: 'acc-1',
      refresh_token: 'ref-1',
    });
    expect(useAuthStore.getState().session?.access_token).toBe('dl-hash-sess');

    const exchangeSpy = jest.spyOn(supabase.auth, 'exchangeCodeForSession').mockResolvedValueOnce({
      data: { user: confirmedUser as never, session: { access_token: 'dl-pkce-sess' } as never },
      error: null,
    });
    const dlPkce = await useAuthStore
      .getState()
      .hydrateAuthDeepLink('tinyos://reset-password?code=pkce-xyz', 'recovery');
    expect(dlPkce).toEqual({ ok: true, handled: true, type: 'recovery' });
    expect(exchangeSpy).toHaveBeenCalledWith('pkce-xyz');

    const dlExpired = await useAuthStore
      .getState()
      .hydrateAuthDeepLink(
        'tinyos://reset-password#error=access_denied&error_code=otp_expired&error_description=Email+link+is+invalid+or+has+expired',
        'recovery'
      );
    expect(dlExpired.ok).toBe(false);
    expect(useAuthStore.getState().authDeepLinkError).toContain('expired');
  });
});
