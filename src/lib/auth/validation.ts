import { z } from 'zod';

export type PasswordStrengthLabel = 'weak' | 'fair' | 'good' | 'strong';

export interface PasswordStrengthResult {
  score: 0 | 1 | 2 | 3 | 4;
  label: PasswordStrengthLabel;
  checks: {
    minLength: boolean;
    upperLower: boolean;
    number: boolean;
    special: boolean;
  };
}

/** Evaluates password strength across length, mixed case, digits, and symbols. */
export function evaluatePasswordStrength(password: string): PasswordStrengthResult {
  const checks = {
    minLength: password.length >= 8,
    upperLower: /[a-z]/.test(password) && /[A-Z]/.test(password),
    number: /\d/.test(password),
    special: /[^A-Za-z0-9]/.test(password),
  };

  const passed = Object.values(checks).filter(Boolean).length;
  let score: 0 | 1 | 2 | 3 | 4 = 0;
  if (password.length > 0) {
    score = Math.min(4, Math.max(1, passed)) as 1 | 2 | 3 | 4;
  }

  const labelMap: Record<0 | 1 | 2 | 3 | 4, PasswordStrengthLabel> = {
    0: 'weak',
    1: 'weak',
    2: 'fair',
    3: 'good',
    4: 'strong',
  };

  return { score, label: labelMap[score], checks };
}

export const signInSchema = z.object({
  email: z.string().trim().email('Enter a valid email address'),
  password: z.string().min(6, 'Password must be at least 6 characters'),
});

export const magicLinkSchema = z.object({
  email: z.string().trim().email('Enter a valid email address'),
});

export const adminSignUpSchema = z.object({
  fullName: z.string().trim().min(2, 'Enter your full name'),
  email: z.string().trim().email('Enter a valid email address'),
  password: z
    .string()
    .min(8, 'Use at least 8 characters')
    .regex(/[A-Za-z]/, 'Include at least one letter')
    .regex(/\d/, 'Include at least one number'),
  centerName: z.string().trim().min(2, 'Enter your center name'),
  country: z.string().trim().length(2, 'Select a country'),
  timezone: z.string().trim().min(3, 'Select a time zone'),
  acceptTerms: z.literal(true, {
    message: 'Please accept the Terms and Privacy Policy',
  }),
});

export const wizardClassroomSchema = z.object({
  classroomName: z.string().trim().min(2, 'Enter a classroom name'),
  ageGroup: z.enum(['infant', 'toddler', 'preschool', 'after_school']),
  capacity: z.coerce.number().int().min(1, 'Minimum 1 child').max(60, 'Maximum 60 children'),
  targetRatioChildren: z.coerce.number().int().min(1, 'Minimum 1 child per staff').max(20, 'Maximum 20:1 ratio'),
});

export const inviteCodeSchema = z.object({
  code: z
    .string()
    .trim()
    .min(4, 'Enter the invite code from your center')
    .max(64, 'Invite code is too long'),
});

export const inviteJoinSchema = z.object({
  fullName: z.string().trim().min(2, 'Enter your full name'),
  email: z.string().trim().email('Enter a valid email address'),
  password: z
    .string()
    .min(8, 'Use at least 8 characters')
    .regex(/\d/, 'Include at least one number'),
  childNameConfirmation: z.string().trim().optional(),
});

export const forgotPasswordSchema = z.object({
  email: z.string().trim().email('Enter a valid email address'),
});

export const resetPasswordSchema = z
  .object({
    password: z
      .string()
      .min(8, 'Use at least 8 characters')
      .regex(/\d/, 'Include at least one number'),
    confirmPassword: z.string().min(8, 'Confirm your new password'),
  })
  .refine((data) => data.password === data.confirmPassword, {
    message: 'Passwords do not match',
    path: ['confirmPassword'],
  });

export const kioskPinSchema = z.object({
  pin: z.string().regex(/^\d{4,6}$/, 'Enter a 4 to 6 digit numeric PIN'),
  confirmPin: z.string().regex(/^\d{4,6}$/, 'Confirm your 4 to 6 digit PIN'),
}).refine((d) => d.pin === d.confirmPin, {
  message: 'PINs do not match',
  path: ['confirmPin'],
});

export const createInviteSchema = z.object({
  role: z.enum(['teacher', 'parent']),
  deliveryChannel: z.enum(['email', 'sms', 'code']),
  email: z.string().trim().email('Enter a valid email address').optional().or(z.literal('')),
  phone: z.string().trim().min(7, 'Enter a valid phone number').optional().or(z.literal('')),
  classroomId: z.string().optional(),
  childId: z.string().optional(),
  expiresInHours: z.coerce.number().int().min(1).max(720),
});

/** Extracts a clean invite code or token from raw text or a `tinyos://join/CODE` link. */
export function normalizeInviteCode(input: string): string {
  const trimmed = input.trim();
  const deepLinkMatch = trimmed.match(/tinyos:\/\/join\/([^/?#\s]+)/i);
  if (deepLinkMatch?.[1]) {
    return decodeURIComponent(deepLinkMatch[1]).toUpperCase();
  }
  const pathMatch = trimmed.match(/\/join\/([^/?#\s]+)/i);
  if (pathMatch?.[1]) {
    return decodeURIComponent(pathMatch[1]).toUpperCase();
  }
  return trimmed.replace(/\s+/g, '').toUpperCase();
}

/** Maps auth errors to calm, non-enumerating messages without leaking account existence or secrets. */
export function mapAuthError(error: unknown, isOnline: boolean): string {
  if (!isOnline) {
    return "You're offline. Reconnect to sign in or finish setup.";
  }

  const raw = error instanceof Error ? error.message : typeof error === 'string' ? error : '';
  const lower = raw.toLowerCase();

  if (lower.includes('network') || lower.includes('fetch') || lower.includes('timeout')) {
    return "You're offline. Reconnect to continue.";
  }
  if (lower.includes('rate') || lower.includes('too many') || lower.includes('429')) {
    return 'Too many attempts. Please wait a moment and try again.';
  }
  if (
    lower.includes('invalid login') ||
    lower.includes('invalid credentials') ||
    lower.includes('user not found') ||
    lower.includes('wrong password')
  ) {
    return 'We could not verify that email and password combination. Check your details or reset your password.';
  }
  if (lower.includes('email not confirmed')) {
    return 'Please verify your email address before continuing.';
  }
  if (lower.includes('already registered') || lower.includes('already exists')) {
    return 'If an account already uses this email, try signing in or resetting your password.';
  }
  if (lower.includes('mfa') || lower.includes('totp')) {
    return 'Enter the 6-digit verification code from your authenticator app.';
  }

  return raw || 'Something went wrong. Please try again.';
}

