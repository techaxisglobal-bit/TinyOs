import { z } from 'zod';

const PASSWORD_LETTER_RE = /[A-Za-z]/;
const PASSWORD_NUMBER_RE = /\d/;

export const strongPasswordSchema = z
  .string()
  .min(8, 'Password must be at least 8 characters.')
  .refine((value) => PASSWORD_LETTER_RE.test(value), {
    message: 'Password must include at least one letter.',
  })
  .refine((value) => PASSWORD_NUMBER_RE.test(value), {
    message: 'Password must include at least one number.',
  });

export const emailSchema = z
  .string()
  .trim()
  .min(1, 'Please enter your email address.')
  .email('Please enter a valid email address.');

export const fullNameSchema = z
  .string()
  .trim()
  .min(2, 'Please enter your full name.');

export const signInSchema = z.object({
  email: emailSchema,
  password: z.string().min(1, 'Please enter your password.'),
});

export const signUpSchema = z
  .object({
    fullName: fullNameSchema,
    email: emailSchema,
    password: strongPasswordSchema,
    confirmPassword: z.string().min(1, 'Please confirm your password.'),
    accountType: z.enum(['parent', 'teacher', 'director']),
    inviteCode: z.string().trim().optional(),
    centerName: z.string().trim().optional(),
    acceptTerms: z.boolean().refine((val) => val === true, {
      message: 'Please accept the Terms of Service and Privacy Policy.',
    }),
  })
  .superRefine((data, ctx) => {
    if (data.password !== data.confirmPassword) {
      ctx.addIssue({
        code: 'custom',
        path: ['confirmPassword'],
        message: 'Passwords do not match.',
      });
    }
    if (data.accountType === 'teacher') {
      const normalized = normalizeInviteCode(data.inviteCode ?? '');
      if (normalized.length < 4) {
        ctx.addIssue({
          code: 'custom',
          path: ['inviteCode'],
          message: 'Teachers must join with a valid center invite code.',
        });
      }
    }
    if (data.accountType === 'director') {
      if ((data.centerName ?? '').trim().length < 2) {
        ctx.addIssue({
          code: 'custom',
          path: ['centerName'],
          message: 'Please enter your center or school name.',
        });
      }
    }
  });

export const completeProfileSchema = z
  .object({
    fullName: fullNameSchema,
    accountType: z.enum(['parent', 'teacher', 'director']),
    inviteCode: z.string().trim().optional(),
    centerName: z.string().trim().optional(),
    acceptTerms: z.boolean().refine((val) => val === true, {
      message: 'Please accept the Terms of Service and Privacy Policy.',
    }),
  })
  .superRefine((data, ctx) => {
    if (data.accountType === 'teacher') {
      const normalized = normalizeInviteCode(data.inviteCode ?? '');
      if (normalized.length < 4) {
        ctx.addIssue({
          code: 'custom',
          path: ['inviteCode'],
          message: 'Teachers must enter an invite code from their center.',
        });
      }
    }
    if (data.accountType === 'director' && (data.centerName ?? '').trim().length < 2) {
      ctx.addIssue({
        code: 'custom',
        path: ['centerName'],
        message: 'Please enter your center or school name.',
      });
    }
  });

export const adminSignUpSchema = z
  .object({
    fullName: fullNameSchema,
    centerName: z.string().trim().min(2, 'Enter your daycare or school name.'),
    email: emailSchema,
    password: strongPasswordSchema,
    confirmPassword: z.string().min(1, 'Please confirm your password.'),
    country: z.string().min(2, 'Select a country.'),
    timezone: z.string().min(3, 'Select a time zone.'),
    acceptTerms: z.boolean().refine((val) => val === true, {
      message: 'Please accept the Terms of Service & Privacy Policy.',
    }),
  })
  .refine((data) => data.password === data.confirmPassword, {
    path: ['confirmPassword'],
    message: 'Passwords do not match.',
  });

export const wizardClassroomSchema = z.object({
  classroomName: z.string().trim().min(2, 'Enter a classroom name (e.g. Seedlings).'),
  ageGroup: z.enum(['infant', 'toddler', 'preschool', 'after_school']),
  capacity: z.coerce.number().int().min(2, 'Capacity must be at least 2.').max(60, 'Max 60 per classroom.'),
  targetRatioChildren: z.coerce.number().int().min(1, 'Ratio must be at least 1:1.').max(25, 'Ratio too high.'),
});

export const inviteJoinSchema = z
  .object({
    code: z.string().trim().min(4, 'Enter the 6-character invite code.'),
    fullName: fullNameSchema,
    email: emailSchema,
    password: strongPasswordSchema.optional().or(z.literal('')),
    confirmPassword: z.string().optional().or(z.literal('')),
    childNameConfirmation: z.string().trim().optional(),
  })
  .superRefine((data, ctx) => {
    if (data.password && data.password.length > 0 && data.password !== data.confirmPassword) {
      ctx.addIssue({
        code: 'custom',
        path: ['confirmPassword'],
        message: 'Passwords do not match.',
      });
    }
  });

export const otpCodeSchema = z
  .string()
  .trim()
  .regex(/^\d{6,8}$/, 'Enter the 6 to 8-digit verification code sent to your email.');

export const forgotPasswordSchema = z.object({
  email: emailSchema,
});

export const forgotOtpSchema = z.object({
  otp: otpCodeSchema,
});

export const resetPasswordSchema = z
  .object({
    password: strongPasswordSchema,
    confirmPassword: z.string().min(1, 'Please confirm your password.'),
  })
  .refine((data) => data.password === data.confirmPassword, {
    path: ['confirmPassword'],
    message: 'Passwords do not match.',
  });

export const changePasswordSchema = z
  .object({
    currentPassword: z.string().min(1, 'Enter your current password.'),
    newPassword: strongPasswordSchema,
    confirmNewPassword: z.string().min(1, 'Confirm your new password.'),
  })
  .refine((data) => data.newPassword === data.confirmNewPassword, {
    path: ['confirmNewPassword'],
    message: 'Passwords do not match.',
  });

export const kioskPinSchema = z
  .object({
    pin: z
      .string()
      .regex(/^\d{4,6}$/, 'PIN must be 4 to 6 digits.')
      .refine((v) => !/^(\d)\1+$/.test(v), 'Avoid repeating digits like 1111.'),
    confirmPin: z.string().regex(/^\d{4,6}$/, 'Confirm your 4 to 6 digit PIN.'),
  })
  .refine((d) => d.pin === d.confirmPin, {
    path: ['confirmPin'],
    message: 'PINs do not match.',
  });

export interface PasswordStrength {
  score: 0 | 1 | 2 | 3;
  label: 'Weak' | 'Fair' | 'Good' | 'Strong';
  meetsPolicy: boolean;
}

export interface PasswordEvaluation {
  score: 0 | 1 | 2 | 3 | 4;
  label: 'weak' | 'fair' | 'good' | 'strong';
  meetsPolicy: boolean;
  checks: {
    minLength: boolean;
    upperLower: boolean;
    number: boolean;
    special: boolean;
  };
}

export function evaluatePasswordStrength(password: string): PasswordEvaluation {
  const minLength = password.length >= 8;
  const upperLower = /[A-Z]/.test(password) && /[a-z]/.test(password);
  const number = PASSWORD_NUMBER_RE.test(password);
  const special = /[^A-Za-z0-9]/.test(password);
  const hasLetter = PASSWORD_LETTER_RE.test(password);
  const meetsPolicy = minLength && hasLetter && number;

  const passedCount = [minLength, upperLower, number, special].filter(Boolean).length;
  const score = (password.length === 0 ? 0 : Math.min(4, Math.max(1, passedCount))) as
    | 0
    | 1
    | 2
    | 3
    | 4;
  const label: PasswordEvaluation['label'] = !meetsPolicy
    ? score >= 2
      ? 'fair'
      : 'weak'
    : score >= 4
      ? 'strong'
      : 'good';

  return {
    score,
    label,
    meetsPolicy,
    checks: { minLength, upperLower, number, special },
  };
}

export function getPasswordStrength(password: string): PasswordStrength {
  const hasMinLen = password.length >= 8;
  const hasLetter = PASSWORD_LETTER_RE.test(password);
  const hasNumber = PASSWORD_NUMBER_RE.test(password);
  const hasUpperAndSymbol = /[A-Z]/.test(password) && /[^A-Za-z0-9]/.test(password);
  const meetsPolicy = hasMinLen && hasLetter && hasNumber;

  if (!password) {
    return { score: 0, label: 'Weak', meetsPolicy: false };
  }
  if (!meetsPolicy) {
    return { score: 1, label: 'Fair', meetsPolicy: false };
  }
  if (password.length >= 12 || hasUpperAndSymbol) {
    return { score: 3, label: 'Strong', meetsPolicy: true };
  }
  return { score: 2, label: 'Good', meetsPolicy: true };
}

/** Extracts normalized uppercase invite short codes from raw input or `tinyos://join/CODE` links. */
export function normalizeInviteCode(raw: string): string {
  const trimmed = raw.trim();
  const deepMatch = trimmed.match(/join\/([a-z0-9_-]+)/i);
  const candidate = deepMatch?.[1] ?? trimmed;
  return candidate.replace(/[^a-z0-9]/gi, '').toUpperCase();
}

export interface RawAuthErrorDetails {
  name: string;
  code: string;
  status: string;
  message: string;
}

/** Extracts safe structured metadata (name, code, status, message) from unknown auth/SDK errors. */
export function extractAuthErrorDetails(err: unknown): RawAuthErrorDetails {
  if (typeof err === 'string') {
    return { name: 'Error', code: '', status: '', message: err };
  }
  if (!err || typeof err !== 'object') {
    return {
      name: 'UnknownError',
      code: '',
      status: '',
      message: err == null ? '' : String(err),
    };
  }

  const record = err as Record<string, unknown>;
  const nestedOriginal =
    record.originalError && typeof record.originalError === 'object'
      ? (record.originalError as Record<string, unknown>)
      : null;
  const name =
    typeof record.name === 'string' && record.name.trim()
      ? record.name.trim()
      : err instanceof Error
        ? err.constructor.name || 'Error'
        : 'AuthError';
  const rawCode =
    record.code ??
    record.error_code ??
    record.errorCode ??
    nestedOriginal?.code ??
    nestedOriginal?.error_code ??
    nestedOriginal?.errorCode;
  const code = rawCode != null ? String(rawCode).trim() : '';
  const rawStatus = record.status ?? record.statusCode ?? nestedOriginal?.status ?? nestedOriginal?.statusCode;
  const status = rawStatus != null ? String(rawStatus).trim() : '';
  const rawMessage =
    record.message ??
    record.error_description ??
    record.error ??
    nestedOriginal?.message ??
    nestedOriginal?.error_description;
  const message =
    typeof rawMessage === 'string'
      ? rawMessage.trim()
      : rawMessage != null
        ? String(rawMessage)
        : '';

  return { name, code, status, message };
}

/** Converts Supabase / Google / Apple / network auth errors into friendly English messages without mislabeling provider or config failures. */
export function mapAuthError(err: unknown, isOnline = true): string {
  if (!isOnline) {
    return "You're offline. Check your connection and try again.";
  }
  const details = extractAuthErrorDetails(err);
  const msg = details.message;
  const code = details.code.toLowerCase();
  const lower = `${msg} ${code} ${details.name}`.toLowerCase();

  // Check Supabase provider disabled / unsupported provider BEFORE account-ban checks so "provider is disabled" is never mislabeled as an account ban.
  if (
    lower.includes('unsupported provider') ||
    lower.includes('provider is not enabled') ||
    lower.includes('provider is disabled') ||
    lower.includes('oauth_provider_not_supported')
  ) {
    return 'This sign-in provider is not enabled yet in Supabase Authentication settings.';
  }
  if (
    lower.includes('invalid login credentials') ||
    lower.includes('invalid_credentials') ||
    lower.includes('wrong password')
  ) {
    return 'Incorrect email or password. Please double-check and try again.';
  }
  if (
    lower.includes('email not confirmed') ||
    lower.includes('email_not_confirmed')
  ) {
    return 'Please verify your email address with the verification code sent to your inbox.';
  }
  if (
    lower.includes('user already registered') ||
    lower.includes('email_exists') ||
    lower.includes('already been registered')
  ) {
    return 'An account with this email already exists. Try logging in or resetting your password.';
  }
  if (lower.includes('user not found') || lower.includes('user_not_found')) {
    return 'No TinyOs account was found for that email address.';
  }
  if (
    lower.includes('weak_password') ||
    lower.includes('weak password') ||
    lower.includes('easy to guess') ||
    lower.includes('pwned') ||
    lower.includes('leaked')
  ) {
    return 'Please choose a stronger password that has not appeared in known breaches (at least 8 characters with letters and numbers).';
  }
  if (
    lower.includes('too many otp') ||
    lower.includes('attempts exceeded') ||
    lower.includes('max_attempts') ||
    lower.includes('otp_limit')
  ) {
    return 'Too many incorrect verification attempts. Wait a minute and request a new code.';
  }
  if (
    lower.includes('rate limit') ||
    lower.includes('too many requests') ||
    lower.includes('over_email_send_rate_limit') ||
    lower.includes('over_request_rate_limit')
  ) {
    return 'Too many attempts right now. Please wait a minute and try again.';
  }
  if (
    /\buser_banned\b|\buser is banned\b|\buser banned\b|\bbanned\b|\bsuspended\b|\baccount(?: is| has been)? disabled\b/i.test(
      lower
    )
  ) {
    return 'This account has been disabled. Contact your center administrator or support.';
  }
  if (
    lower.includes('identity_already_exists') ||
    lower.includes('different credential') ||
    lower.includes('manual_linking') ||
    lower.includes('already linked to another')
  ) {
    return 'This email is already linked to another sign-in method. Use your original sign-in method or log in with email.';
  }
  if (
    lower.includes('otp_expired') ||
    lower.includes('token has expired') ||
    lower.includes('verification code has expired') ||
    lower.includes('link is invalid') ||
    lower.includes('has expired') ||
    (lower.includes('otp') && lower.includes('expired'))
  ) {
    return 'This verification code has expired. Request a fresh code to continue.';
  }
  if (
    lower.includes('authsessionmissingerror') ||
    lower.includes('auth session missing') ||
    lower.includes('session missing') ||
    lower.includes('session_not_found') ||
    lower.includes('session not found')
  ) {
    return 'Your reset or verification session is missing or expired. Request a new code and try again.';
  }
  if (
    lower.includes('reauthentication_needed') ||
    lower.includes('reauthentication')
  ) {
    return 'Please verify a fresh recovery code before setting a new password.';
  }
  if (
    lower.includes('session expired') ||
    lower.includes('refresh_token_not_found') ||
    lower.includes('bad_jwt') ||
    lower.includes('invalid jwt') ||
    lower.includes('sub claim')
  ) {
    return 'Your session has expired. Please sign in again.';
  }
  if (
    lower.includes('invalid_otp') ||
    lower.includes('invalid otp') ||
    lower.includes('invalid token') ||
    lower.includes('token not found') ||
    lower.includes('wrong code')
  ) {
    return 'That verification code is incorrect. Please check your email and try again.';
  }
  if (
    lower.includes('url schemes') ||
    lower.includes('url scheme') ||
    lower.includes('cfbundleurlschemes')
  ) {
    return 'Google Sign-In iOS URL scheme is missing or mismatched in this build.';
  }
  if (
    lower.includes('unacceptable audience') ||
    lower.includes('invalid_client') ||
    code === 'invalid_client' ||
    /\boauth.*client_id\b|\bmissing\s+client_id\b|\binvalid\s+client_id\b/i.test(lower)
  ) {
    return 'OAuth client ID mismatch between this app build and Supabase Auth settings.';
  }
  if (
    lower.includes('passed nonce and nonce in id_token') ||
    lower.includes('should either both exist or not')
  ) {
    return 'Sign-in nonce verification failed because Supabase expects the Google "Skip nonce checks" setting to match this app build.';
  }
  if (
    code === 'invalid_nonce' ||
    code === 'nonce_mismatch' ||
    /\bnonces?\s*(?:mismatch|verification\s+failed|invalid|missing)\b|\b(?:invalid|missing|mismatched)\s+nonce\b/i.test(
      lower
    )
  ) {
    return 'Sign-in nonce verification failed. Please try again.';
  }
  if (lower.includes('developer_error')) {
    return 'Google Sign-In configuration mismatch (check Android package SHA-1 / Play App Signing key and Web/iOS client IDs in Google Cloud).';
  }
  if (
    lower.includes('authorizationerror') ||
    lower.includes('asauthorization') ||
    lower.includes('err_request_unknown') ||
    lower.includes('err_request_failed') ||
    lower.includes('err_request_not_handled') ||
    lower.includes('err_invalid_response') ||
    lower.includes('err_not_available') ||
    code === '1000' ||
    (/\b1000\b/.test(lower) && lower.includes('apple'))
  ) {
    return 'Sign in with Apple failed at the iOS system level. Verify Sign in with Apple capability and provisioning profile.';
  }
  if (lower.includes('did not return an identity token')) {
    return msg;
  }
  if (
    lower.includes('network') ||
    lower.includes('failed to fetch') ||
    lower.includes('networkerror') ||
    lower.includes('offline') ||
    /\btimeout\b|\btimed out\b/i.test(lower) ||
    lower.includes('play services')
  ) {
    return 'Unable to reach TinyOs servers. Check your internet connection and try again.';
  }
  if (
    lower.includes('not configured') ||
    lower.includes('google_web_client_id') ||
    lower.includes('google_ios_client_id')
  ) {
    return 'Sign-in configuration is incomplete for this build. Check your environment settings.';
  }
  if (
    lower.includes('same password') ||
    lower.includes('same_password') ||
    lower.includes('different from the old password') ||
    lower.includes('password should be different')
  ) {
    return 'Please choose a new password that is different from your current password.';
  }
  if (lower.includes('child confirmation') || lower.includes('child name')) {
    return "Your child's first name did not match our invite record.";
  }
  return 'Unable to complete authentication right now. Please try again.';
}
