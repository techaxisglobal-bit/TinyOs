import { parseTinyOsUrl } from '@/lib/auth/deepLinks';
import {
  adminSignUpSchema,
  evaluatePasswordStrength,
  forgotPasswordSchema,
  inviteJoinSchema,
  kioskPinSchema,
  mapAuthError,
  normalizeInviteCode,
  resetPasswordSchema,
  signInSchema,
} from '@/lib/auth/validation';

describe('Auth Validation & Deep Links', () => {
  it('evaluates password strength across criteria', () => {
    expect(evaluatePasswordStrength('').score).toBe(0);
    expect(evaluatePasswordStrength('abc').label).toBe('weak');
    expect(evaluatePasswordStrength('abcdefgh1').label).toBe('fair');
    expect(evaluatePasswordStrength('Abcdefgh1').label).toBe('good');
    expect(evaluatePasswordStrength('TinyOs#2026').label).toBe('strong');
  });

  it('validates sign in and admin signup schemas', () => {
    expect(signInSchema.safeParse({ email: 'bad', password: '123' }).success).toBe(false);
    expect(
      signInSchema.safeParse({ email: 'admin@demo.tinyos', password: 'TinyOsDemo123!' }).success
    ).toBe(true);

    expect(
      adminSignUpSchema.safeParse({
        fullName: 'Claire Bennett',
        email: 'claire@sunshine.org',
        password: 'Password123',
        centerName: 'Sunshine Learning',
        country: 'US',
        timezone: 'America/Chicago',
        acceptTerms: true,
      }).success
    ).toBe(true);

    expect(
      adminSignUpSchema.safeParse({
        fullName: 'Claire Bennett',
        email: 'claire@sunshine.org',
        password: 'Password123',
        centerName: 'Sunshine Learning',
        country: 'US',
        timezone: 'America/Chicago',
        acceptTerms: false,
      }).success
    ).toBe(false);
  });

  it('validates forgot/reset password, invite join, and separate kiosk PIN', () => {
    expect(forgotPasswordSchema.safeParse({ email: 'parent@demo.tinyos' }).success).toBe(true);
    expect(
      resetPasswordSchema.safeParse({ password: 'NewPassword1', confirmPassword: 'Mismatch1' }).success
    ).toBe(false);
    expect(
      inviteJoinSchema.safeParse({
        fullName: 'Elena Morales',
        email: 'elena@demo.tinyos',
        password: 'Password123',
      }).success
    ).toBe(true);
    expect(kioskPinSchema.safeParse({ pin: '1234', confirmPin: '1234' }).success).toBe(true);
    expect(kioskPinSchema.safeParse({ pin: '12', confirmPin: '12' }).success).toBe(false);
  });

  it('normalizes invite codes and parses tinyos:// deep links', () => {
    expect(normalizeInviteCode('tinyos://join/sb7k2p')).toBe('SB7K2P');
    expect(normalizeInviteCode(' st4m9r ')).toBe('ST4M9R');

    expect(parseTinyOsUrl('tinyos://join/SB7K2P')).toEqual({ kind: 'join', code: 'SB7K2P' });
    expect(parseTinyOsUrl('tinyos://(auth)/reset-password')).toEqual({
      kind: 'reset-password',
      tokenHash: undefined,
    });
    expect(parseTinyOsUrl('tinyos://(parent)/billing')).toEqual({
      kind: 'protected-route',
      route: '/(parent)/billing',
    });
  });

  it('maps offline and credential errors without account enumeration', () => {
    expect(mapAuthError(new Error('Invalid login credentials'), false)).toContain('offline');
    const generic = mapAuthError(new Error('Invalid login credentials'), true);
    expect(generic).not.toContain('exists');
    expect(generic).toContain('could not verify');
  });
});

