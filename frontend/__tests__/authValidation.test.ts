import {
  adminSignUpSchema,
  changePasswordSchema,
  completeProfileSchema,
  evaluatePasswordStrength,
  extractAuthErrorDetails,
  kioskPinSchema,
  mapAuthError,
  normalizeInviteCode,
  otpCodeSchema,
  resetPasswordSchema,
  signInSchema,
  signUpSchema,
} from '@/lib/auth/validation';

describe('Auth Validation, Invite Normalization & Friendly Error Mapping', () => {
  it('normalizes raw codes and tinyos://join links to uppercase short codes', () => {
    expect(normalizeInviteCode('tinyos://join/sb7k2p')).toBe('SB7K2P');
    expect(normalizeInviteCode('https://tinyos.app/join/st4m-9r?ref=sms')).toBe('ST4M9R');
    expect(normalizeInviteCode('  ab 12 cd  ')).toBe('AB12CD');
  });

  it('enforces >= 8 chars with at least one letter and one number on signup & reset schemas', () => {
    expect(evaluatePasswordStrength('abc123').meetsPolicy).toBe(false);
    expect(evaluatePasswordStrength('12345678').meetsPolicy).toBe(false);
    expect(evaluatePasswordStrength('abcdefgh').meetsPolicy).toBe(false);
    expect(evaluatePasswordStrength('TinyOs26').meetsPolicy).toBe(true);
    expect(evaluatePasswordStrength('CalmCloud#2026').label).toBe('strong');

    expect(
      signInSchema.safeParse({ email: 'bad-email', password: 'pw' }).success
    ).toBe(false);
    expect(
      signInSchema.safeParse({ email: 'parent@example.com', password: 'anypassword' }).success
    ).toBe(true);

    expect(
      resetPasswordSchema.safeParse({ password: 'Password1', confirmPassword: 'Password2' }).success
    ).toBe(false);
    expect(
      resetPasswordSchema.safeParse({ password: 'Password1', confirmPassword: 'Password1' }).success
    ).toBe(true);
  });

  it('validates signUpSchema & completeProfileSchema role requirements cleanly', () => {
    const parentValid = signUpSchema.safeParse({
      fullName: 'Maya Patel',
      email: 'maya@family.com',
      password: 'Password1',
      confirmPassword: 'Password1',
      accountType: 'parent',
      acceptTerms: true,
    });
    expect(parentValid.success).toBe(true);

    const teacherWithoutCode = signUpSchema.safeParse({
      fullName: 'Ms. Rivera',
      email: 'rivera@school.com',
      password: 'Password1',
      confirmPassword: 'Password1',
      accountType: 'teacher',
      inviteCode: '',
      acceptTerms: true,
    });
    expect(teacherWithoutCode.success).toBe(false);

    const teacherWithCode = signUpSchema.safeParse({
      fullName: 'Ms. Rivera',
      email: 'rivera@school.com',
      password: 'Password1',
      confirmPassword: 'Password1',
      accountType: 'teacher',
      inviteCode: 'ST4M9R',
      acceptTerms: true,
    });
    expect(teacherWithCode.success).toBe(true);

    const adminMissingCenter = completeProfileSchema.safeParse({
      fullName: 'Jordan Lee',
      accountType: 'director',
      centerName: '',
      acceptTerms: true,
    });
    expect(adminMissingCenter.success).toBe(false);

    const pwdMismatch = changePasswordSchema.safeParse({
      currentPassword: 'OldPassword1',
      newPassword: 'NewPassword2',
      confirmNewPassword: 'NewPassword3',
    });
    expect(pwdMismatch.success).toBe(false);

    const adminValid = adminSignUpSchema.safeParse({
      fullName: 'Jordan Lee',
      centerName: 'Sunnybrook Center',
      email: 'jordan@center.org',
      password: 'Password1',
      confirmPassword: 'Password1',
      country: 'US',
      timezone: 'America/Chicago',
      acceptTerms: true,
    });
    expect(adminValid.success).toBe(true);
  });

  it('requires 4 to 6 distinct digits for parent kiosk PIN and mismatch rejection', () => {
    expect(kioskPinSchema.safeParse({ pin: '2468', confirmPin: '2468' }).success).toBe(true);
    expect(kioskPinSchema.safeParse({ pin: '1111', confirmPin: '1111' }).success).toBe(false);
    expect(kioskPinSchema.safeParse({ pin: '12', confirmPin: '12' }).success).toBe(false);
  });

  it('maps auth errors to friendly English messages without leaking raw backend codes', () => {
    expect(mapAuthError(new Error('Invalid login credentials'), false).toLowerCase()).toContain('offline');
    expect(mapAuthError({ message: 'Invalid login credentials' }, true)).toContain('Incorrect email or password');
    expect(mapAuthError({ code: 'email_exists', message: 'User already registered' })).toContain('already exists');
    expect(mapAuthError({ code: 'user_not_found' })).toContain('No TinyOs account');
    expect(mapAuthError({ code: 'weak_password' })).toContain('stronger password');
    expect(mapAuthError({ code: 'over_request_rate_limit' })).toContain('Too many attempts');
    expect(mapAuthError({ message: 'User banned due to policy' })).toContain('disabled');
    expect(mapAuthError({ code: 'identity_already_exists' })).toContain('another sign-in method');
    expect(mapAuthError({ code: 'otp_expired' })).toContain('expired');
    expect(mapAuthError({ code: 'invalid_otp' })).toContain('incorrect');
    expect(mapAuthError({ message: 'Too many OTP attempts exceeded' })).toContain('Too many');
    expect(mapAuthError({ code: 'email_not_confirmed' })).toContain('verification code');
    expect(mapAuthError({ code: 'developer_error' })).toContain('Play App Signing');
    expect(
      mapAuthError({ name: 'AuthSessionMissingError', message: 'Auth session missing!' })
    ).toContain('session is missing or expired');
    expect(mapAuthError({ code: 'reauthentication_needed' })).toContain('fresh recovery code');
    expect(
      mapAuthError({ message: 'New password should be different from the old password.' })
    ).toContain('different from your current password');
    expect(mapAuthError({ message: 'Network request failed' })).toContain('internet connection');

    expect(otpCodeSchema.safeParse('123456').success).toBe(true);
    expect(otpCodeSchema.safeParse('12345678').success).toBe(true);
    expect(otpCodeSchema.safeParse('12345').success).toBe(false);
    expect(otpCodeSchema.safeParse('123456789').success).toBe(false);
    expect(otpCodeSchema.safeParse('12ab56').success).toBe(false);

    // Never leaks raw internal database / stack messages
    const rawInternal = 'PGRST116: relation auth.users does not match internal_secret_col';
    const mapped = mapAuthError(new Error(rawInternal));
    expect(mapped).not.toContain('PGRST116');
    expect(mapped).not.toContain('internal_secret_col');

    // Never mislabels Supabase provider disabled or OAuth config failures as account-disabled or identity-conflict
    const unsupported = mapAuthError({
      code: 'validation_failed',
      message: 'Unsupported provider: provider is not enabled',
    });
    expect(unsupported.toLowerCase()).toContain('provider is not enabled');
    expect(unsupported.toLowerCase()).not.toContain('account has been disabled');
    expect(unsupported.toLowerCase()).not.toContain('another sign-in method');

    const disabledProvider = mapAuthError({
      message: 'Apple OAuth provider is disabled in Supabase',
    });
    expect(disabledProvider.toLowerCase()).toContain('not enabled');
    expect(disabledProvider.toLowerCase()).not.toContain('account has been disabled');

    expect(
      mapAuthError({ message: 'Your app is missing support for the following URL schemes: com.googleusercontent.apps.123' })
        .toLowerCase()
    ).toContain('url scheme');

    expect(mapAuthError({ message: 'Unacceptable audience in id_token' }).toLowerCase()).toContain(
      'client id mismatch'
    );

    expect(
      mapAuthError({ message: 'Apple sign-in did not return an identity token.' }).toLowerCase()
    ).toContain('did not return an identity token');

    // Nonce errors match real OIDC nonce failures cleanly, and unrelated errors are never mislabeled
    expect(
      mapAuthError({
        name: 'AuthApiError',
        status: 400,
        message: 'Passed nonce and nonce in id_token should either both exist or not',
      })
    ).toContain('Skip nonce checks');
    expect(mapAuthError({ message: 'Nonces mismatch' })).toContain(
      'Sign-in nonce verification failed'
    );
    expect(
      mapAuthError({ message: 'Unexpected helper error in debug_nonce_flag handler' })
    ).toBe('Unable to complete authentication right now. Please try again.');
    expect(mapAuthError({ message: 'Query returned limit 1000 rows' })).toBe(
      'Unable to complete authentication right now. Please try again.'
    );
    expect(mapAuthError({ message: 'Failed to refetch role metadata from edge' })).toBe(
      'Unable to complete authentication right now. Please try again.'
    );

    const extracted = extractAuthErrorDetails({
      name: 'AuthApiError',
      code: 'validation_failed',
      status: 400,
      message: 'Unsupported provider: provider is not enabled',
    });
    expect(extracted).toEqual({
      name: 'AuthApiError',
      code: 'validation_failed',
      status: '400',
      message: 'Unsupported provider: provider is not enabled',
    });
  });
});
