import { useAppStore } from '@/stores/appStore';
import { useAuthStore } from '@/stores/authStore';

describe('Auth Store: Roles, Invites, Wizard, Multi-Role, Offline & Lock', () => {
  beforeEach(async () => {
    useAppStore.getState().setOnline(true);
    useAuthStore.getState().resetRateLimitForTest();
    await useAuthStore.getState().signOut('user');
    useAuthStore.getState().clearSignedOutState();
  });

  it('routes demo sign-in emails by role and detects dual-role picker', async () => {
    const adminRes = await useAuthStore.getState().signInWithPassword('admin@demo.tinyos', 'TinyOsDemo123!');
    expect(adminRes).toEqual({ ok: true, next: 'authenticated' });
    expect(useAppStore.getState().currentUser?.role).toBe('director');

    const dualRes = await useAuthStore.getState().signInWithPassword('dual@demo.tinyos', 'TinyOsDemo123!');
    expect(dualRes).toEqual({ ok: true, next: 'role_picker' });
    expect(useAuthStore.getState().memberships.length).toBe(2);

    const teacherMem = useAuthStore.getState().memberships.find((m) => m.role === 'teacher')!;
    useAuthStore.getState().selectMembership(teacherMem.id);
    expect(useAuthStore.getState().status).toBe('authenticated');
    expect(useAppStore.getState().currentUser?.role).toBe('teacher');
  });

  it('blocks sign-in gracefully when offline', async () => {
    useAppStore.getState().setOnline(false);
    const res = await useAuthStore.getState().signInWithPassword('parent@demo.tinyos', 'TinyOsDemo123!');
    expect(res.ok).toBe(false);
    if (!res.ok) {
      expect(res.error.toLowerCase()).toContain('offline');
    }
  });

  it('creates an admin center via signup + 3-step setup wizard', async () => {
    const step1 = await useAuthStore.getState().signUpAdminAccount({
      fullName: 'Jordan Reyes',
      email: 'jordan@oakcare.org',
      password: 'Password123!',
      centerName: 'Oak Tree Learning',
      country: 'US',
      timezone: 'America/Chicago',
    });
    expect(step1).toEqual({ ok: true, needsVerification: false });

    const wizardRes = await useAuthStore.getState().completeAdminWizard({
      classroomName: 'Acorn Room',
      ageGroup: 'preschool',
      capacity: 16,
      targetRatioChildren: 8,
      firstStaffEmail: 'lead@oakcare.org',
    });
    expect(wizardRes.ok).toBe(true);
    expect(wizardRes.inviteCode).toBeTruthy();
    expect(useAppStore.getState().organization.name).toBe('Oak Tree Learning');
    expect(useAppStore.getState().currentUser?.role).toBe('director');
  });

  it('validates active, expired, and used invites and enforces parent child confirmation', async () => {
    const validTeacher = await useAuthStore.getState().lookupInvite('ST4M9R');
    expect(validTeacher.valid).toBe(true);
    expect(validTeacher.role).toBe('teacher');

    const expired = await useAuthStore.getState().lookupInvite('EXP123');
    expect(expired.valid).toBe(false);
    expect(expired.status).toBe('expired');

    const used = await useAuthStore.getState().lookupInvite('USED99');
    expect(used.valid).toBe(false);
    expect(used.status).toBe('used');

    const mismatch = await useAuthStore.getState().redeemInvite({
      code: 'SB7K2P',
      fullName: 'Sam Lin',
      email: 'sam@family.test',
      password: 'Password123',
      childNameConfirmation: 'WrongName',
    });
    expect(mismatch.ok).toBe(false);

    const joined = await useAuthStore.getState().redeemInvite({
      code: 'SB7K2P',
      fullName: 'Sam Lin',
      email: 'sam@family.test',
      password: 'Password123',
      childNameConfirmation: 'Milo',
    });
    expect(joined).toEqual({ ok: true, needsVerification: false, role: 'parent' });
    expect(useAppStore.getState().currentUser?.role).toBe('parent');

    // Single-use guarantee: re-lookup after redemption returns used
    const recheck = await useAuthStore.getState().lookupInvite('SB7K2P');
    expect(recheck.valid).toBe(false);
    expect(recheck.status).toBe('used');
  });

  it('preserves pending deep links, enforces background lock timeout, and creates/revokes invites', async () => {
    useAuthStore.getState().setPendingDeepLink('/(parent)/billing');
    expect(useAuthStore.getState().consumePendingDeepLink()).toBe('/(parent)/billing');
    expect(useAuthStore.getState().consumePendingDeepLink()).toBeNull();

    useAuthStore.getState().signInDemoRole('director');
    const created = await useAuthStore.getState().createInvite({
      role: 'teacher',
      deliveryChannel: 'email',
      email: 'sub@sunnybrook.demo',
      expiresInHours: 48,
    });
    expect(created.shortCode).toHaveLength(6);

    await useAuthStore.getState().revokeInvite(created.id);
    const afterRevoke = await useAuthStore.getState().lookupInvite(created.shortCode);
    expect(afterRevoke.valid).toBe(false);
    expect(afterRevoke.status).toBe('revoked');

    useAppStore.getState().toggleBiometrics(true);
    useAuthStore.getState().setAutoLockMinutes(5);
    useAuthStore.setState({ lastBackgroundAt: Date.now() - 6 * 60_000 });
    useAuthStore.getState().checkInactivityLock();
    expect(useAppStore.getState().isLocked).toBe(true);

    await useAuthStore.getState().signOut('expired');
    expect(useAuthStore.getState().status).toBe('signed_out');
    expect(useAuthStore.getState().signOutReason).toBe('expired');
    expect(useAppStore.getState().currentUser).toBeNull();
  });
});

