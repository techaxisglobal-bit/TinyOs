import { zodResolver } from '@hookform/resolvers/zod';
import * as AppleAuthentication from 'expo-apple-authentication';
import { router, useLocalSearchParams } from 'expo-router';
import { Baby, Building2, KeyRound, Send, Users } from 'lucide-react-native';
import React, { useCallback, useEffect, useRef, useState } from 'react';
import { Controller, useForm, useWatch } from 'react-hook-form';
import { useTranslation } from 'react-i18next';
import { Platform, Share, StyleSheet, Text, View } from 'react-native';
import type { z } from 'zod';

import { AuthScaffold } from '@/components/auth/AuthScaffold';
import { PasswordStrengthMeter } from '@/components/auth/PasswordStrengthMeter';
import {
  EmptyState,
  FontFamilies,
  GlassButton,
  GlassCard,
  GlassInput,
  type GlassInputHandle,
  SkeletonShimmer,
  useTheme,
} from '@/design-system';
import { navigatePostAuth, safeBack } from '@/lib/auth/navigation';
import { inviteJoinSchema, normalizeInviteCode } from '@/lib/auth/validation';
import { haptics } from '@/lib/haptics';
import type { InviteLookupResult } from '@/lib/types/domain';
import { useAuthStore } from '@/stores/authStore';

type InviteJoinForm = z.infer<typeof inviteJoinSchema>;

export default function InviteRedeemScreen() {
  const params = useLocalSearchParams<{ code?: string; hint?: string }>();
  const { t } = useTranslation();
  const { colors, isDark } = useTheme();

  const lookupInvite = useAuthStore((s) => s.lookupInvite);
  const redeemInvite = useAuthStore((s) => s.redeemInvite);

  const initialCode = params.code ? normalizeInviteCode(String(params.code)) : '';
  const [codeInput, setCodeInput] = useState(initialCode);
  const [checking, setChecking] = useState(Boolean(initialCode));
  const [submitting, setSubmitting] = useState(false);
  const [preview, setPreview] = useState<InviteLookupResult | null>(null);
  const [joinError, setJoinError] = useState<string | null>(null);

  const codeRef = useRef<GlassInputHandle>(null);
  const fullNameRef = useRef<GlassInputHandle>(null);
  const emailRef = useRef<GlassInputHandle>(null);
  const passwordRef = useRef<GlassInputHandle>(null);
  const confirmPasswordRef = useRef<GlassInputHandle>(null);
  const childConfirmRef = useRef<GlassInputHandle>(null);

  const {
    control,
    handleSubmit,
    getValues,
    formState: { errors },
  } = useForm<InviteJoinForm>({
    resolver: zodResolver(inviteJoinSchema),
    defaultValues: {
      code: initialCode,
      fullName: '',
      email: '',
      password: '',
      confirmPassword: '',
      childNameConfirmation: '',
    },
  });
  const passwordVal = useWatch({ control, name: 'password', defaultValue: '' });

  const verifyCode = useCallback(
    async (raw: string) => {
      const normalized = normalizeInviteCode(raw);
      if (normalized.length < 4) {
        haptics.error();
        setJoinError('Enter the 6-character code or paste the invite link from your center.');
        return;
      }
      setJoinError(null);
      setChecking(true);
      try {
        const res = await lookupInvite(normalized);
        setCodeInput(normalized);
        setPreview(res);
        if (res.valid) {
          haptics.success();
        } else {
          haptics.error();
        }
      } finally {
        setChecking(false);
      }
    },
    [lookupInvite]
  );

  useEffect(() => {
    if (!initialCode) return;
    let active = true;
    lookupInvite(initialCode).then((res) => {
      if (!active) return;
      setCodeInput(initialCode);
      setPreview(res);
      setChecking(false);
      if (res.valid) {
        haptics.success();
      } else {
        haptics.error();
      }
    });
    return () => {
      active = false;
    };
  }, [initialCode, lookupInvite]);

  const askCenterForNewInvite = async () => {
    haptics.light();
    await Share.share({
      message: `Hi! My TinyOs invite code (${codeInput || 'code'}) expired or needs a refresh. Could you send me a new invite link?`,
    }).catch(() => {});
  };

  const onCreateAccount = async (data: InviteJoinForm) => {
    if (!preview?.valid) return;
    if (preview.requiresChildConfirmation && !data.childNameConfirmation?.trim()) {
      haptics.error();
      setJoinError("Please enter your child's first name to confirm this family invite.");
      return;
    }

    setJoinError(null);
    setSubmitting(true);
    try {
      const res = await redeemInvite({
        code: codeInput,
        fullName: data.fullName,
        email: data.email,
        password: data.password,
        childNameConfirmation: data.childNameConfirmation,
      });
      if (!res.ok) {
        haptics.error();
        setJoinError(res.error);
        return;
      }
      haptics.success();
      if (res.needsVerification) {
        router.replace('/(auth)/verify-email');
      } else {
        navigatePostAuth(res.role);
      }
    } finally {
      setSubmitting(false);
    }
  };

  const onOAuthJoin = async (provider: 'apple' | 'google') => {
    if (preview?.valid && preview.requiresChildConfirmation) {
      const childConfirm = getValues('childNameConfirmation')?.trim();
      if (!childConfirm) {
        haptics.error();
        setJoinError("Please enter your child's first name above before continuing.");
        return;
      }
    }
    setJoinError(null);
    setSubmitting(true);
    try {
      const res = await redeemInvite({
        code: codeInput,
        fullName: getValues('fullName')?.trim() || '',
        email: getValues('email')?.trim() || '',
        childNameConfirmation: getValues('childNameConfirmation'),
        provider,
      });
      if (!res.ok) {
        if (res.error.toLowerCase().includes('canceled')) {
          return;
        }
        haptics.error();
        setJoinError(res.error);
        return;
      }
      haptics.success();
      navigatePostAuth(res.role);
    } finally {
      setSubmitting(false);
    }
  };

  const stepNumber = preview?.valid ? 2 : 1;

  return (
    <AuthScaffold
      title={t('authFlow.inviteCodeTitle')}
      subtitle={t('authFlow.inviteCodeSub')}
      step={stepNumber}
      totalSteps={2}
      onBack={() => {
        if (preview) {
          setPreview(null);
          setJoinError(null);
        } else {
          safeBack('/(auth)/welcome');
        }
      }}
    >
      {checking ? (
        <GlassCard elevated style={styles.card}>
          <SkeletonShimmer height={28} />
          <SkeletonShimmer height={52} />
          <SkeletonShimmer height={48} />
        </GlassCard>
      ) : null}

      {/* Step 1: Enter 6-character code or link */}
      {!checking && !preview ? (
        <GlassCard elevated style={styles.card}>
          <View style={styles.iconBadgeRow}>
            <View style={[styles.iconCircle, { backgroundColor: colors.surfaceTintedLavender }]}>
              <KeyRound size={24} color={colors.brandPrimaryText} />
            </View>
            <Text style={[styles.hintText, { color: colors.textSecondary }]}>
              {params.hint === 'teacher'
                ? 'Teachers join with an invite code sent by your director.'
                : params.hint === 'parent'
                  ? 'Parents join using your family code or tinyos://join link.'
                  : 'Paste a tinyos://join link or type your 6-character code.'}
            </Text>
          </View>

          <GlassInput
            ref={codeRef}
            name="invite-code"
            testID="invite-code-input"
            label="Invite Code or Link"
            value={codeInput}
            onChangeText={(text) => {
              setCodeInput(text);
              setJoinError(null);
            }}
            autoCapitalize="characters"
            autoCorrect={false}
            autoComplete="off"
            textContentType="none"
            returnKeyType="go"
            onSubmitEditing={() => {
              void verifyCode(codeInput);
            }}
            placeholder={params.hint === 'teacher' ? 'ST4M9R' : 'SB7K2P'}
            error={joinError ?? undefined}
          />

          <GlassButton
            testID="invite-lookup-btn"
            label="Continue"
            onPress={() => verifyCode(codeInput)}
          />
        </GlassCard>
      ) : null}

      {/* Invalid / Expired / Used / Revoked state */}
      {!checking && preview && !preview.valid ? (
        <GlassCard elevated style={styles.card}>
          <EmptyState
            title={t('authFlow.invalidInviteTitle')}
            subtitle={
              preview.status === 'expired'
                ? 'This invite code has expired. Ask your center director to issue a fresh invite.'
                : preview.status === 'used'
                  ? 'This invite code has already been redeemed. Try signing in if you already joined.'
                  : preview.status === 'revoked'
                    ? 'Your center revoked this invite code.'
                    : t('authFlow.invalidInviteBody')
            }
          />
          <GlassButton
            testID="invite-ask-new-btn"
            label={t('authFlow.askNewInvite')}
            icon={<Send size={16} color={colors.textOnViolet} />}
            onPress={askCenterForNewInvite}
          />
          <GlassButton
            testID="invite-try-another-btn"
            label="Try another code"
            variant="glass"
            onPress={() => {
              setPreview(null);
              setJoinError(null);
            }}
          />
        </GlassCard>
      ) : null}

      {/* Step 2: Valid Invite Preview + Account Creation */}
      {!checking && preview?.valid ? (
        <View style={styles.card}>
          <GlassCard elevated style={styles.offerCard}>
            <View style={styles.offerRow}>
              <View
                style={[
                  styles.iconCircle,
                  {
                    backgroundColor:
                      preview.role === 'teacher'
                        ? colors.surfaceTintedLavender
                        : colors.surfaceTintedBlush,
                  },
                ]}
              >
                {preview.role === 'teacher' ? (
                  <Users size={22} color={colors.brandPrimaryText} />
                ) : (
                  <Baby size={22} color={colors.brandPinkText} />
                )}
              </View>
              <View style={styles.offerInfo}>
                <Text style={[styles.offerPrefix, { color: colors.textSecondary }]}>
                  {t('authFlow.inviteOfferedPrefix')}
                </Text>
                <View style={styles.centerLine}>
                  <Building2 size={15} color={colors.brandPrimaryText} />
                  <Text style={[styles.centerName, { color: colors.textPrimary }]}>
                    {preview.centerName}
                  </Text>
                </View>
                <Text style={[styles.rolePill, { color: colors.brandPrimaryText }]}>
                  {t('authFlow.inviteAsRole', {
                    role: preview.role === 'teacher' ? t('roles.teacher') : t('roles.parent'),
                  })}
                </Text>
              </View>
            </View>
          </GlassCard>

          <GlassCard elevated style={styles.card}>
            <Controller
              control={control}
              name="fullName"
              render={({ field: { onChange, value } }) => (
                <GlassInput
                  ref={fullNameRef}
                  name="invite-fullname"
                  testID="invite-fullname-input"
                  label={t('authFlow.fullNameLabel')}
                  value={value}
                  onChangeText={onChange}
                  autoCapitalize="words"
                  autoComplete="name"
                  textContentType="name"
                  returnKeyType="next"
                  blurOnSubmit={false}
                  onSubmitEditing={() => emailRef.current?.focus()}
                  placeholder="Your full name"
                  error={errors.fullName?.message}
                />
              )}
            />

            <Controller
              control={control}
              name="email"
              render={({ field: { onChange, value } }) => (
                <GlassInput
                  ref={emailRef}
                  name="invite-email"
                  testID="invite-email-input"
                  label={t('auth.emailLabel')}
                  value={value}
                  onChangeText={onChange}
                  keyboardType="email-address"
                  autoCapitalize="none"
                  autoCorrect={false}
                  autoComplete="email"
                  textContentType="emailAddress"
                  returnKeyType="next"
                  blurOnSubmit={false}
                  onSubmitEditing={() => passwordRef.current?.focus()}
                  placeholder="you@example.com"
                  error={errors.email?.message}
                />
              )}
            />

            <Controller
              control={control}
              name="password"
              render={({ field: { onChange, value } }) => (
                <GlassInput
                  ref={passwordRef}
                  name="invite-password"
                  testID="invite-password-input"
                  label={t('auth.passwordLabel')}
                  value={value}
                  onChangeText={onChange}
                  secureTextEntry
                  showPasswordToggle
                  autoCapitalize="none"
                  autoCorrect={false}
                  autoComplete="new-password"
                  textContentType="newPassword"
                  returnKeyType="next"
                  blurOnSubmit={false}
                  onSubmitEditing={() => {
                    confirmPasswordRef.current?.focus();
                  }}
                  placeholder="At least 8 characters with a letter and number"
                  error={errors.password?.message}
                />
              )}
            />

            <PasswordStrengthMeter password={passwordVal ?? ''} />

            <Controller
              control={control}
              name="confirmPassword"
              render={({ field: { onChange, value } }) => (
                <GlassInput
                  ref={confirmPasswordRef}
                  name="invite-confirm-password"
                  testID="invite-confirm-password-input"
                  label={t('auth.confirmPasswordLabel')}
                  value={value ?? ''}
                  onChangeText={onChange}
                  secureTextEntry
                  showPasswordToggle
                  autoCapitalize="none"
                  autoCorrect={false}
                  autoComplete="new-password"
                  textContentType="newPassword"
                  returnKeyType={preview.requiresChildConfirmation ? 'next' : 'done'}
                  blurOnSubmit={!preview.requiresChildConfirmation}
                  onSubmitEditing={() => {
                    if (preview.requiresChildConfirmation) {
                      childConfirmRef.current?.focus();
                    } else {
                      void handleSubmit(onCreateAccount)();
                    }
                  }}
                  placeholder="Re-enter your password"
                  error={errors.confirmPassword?.message}
                />
              )}
            />

            {preview.requiresChildConfirmation ? (
              <Controller
                control={control}
                name="childNameConfirmation"
                render={({ field: { onChange, value } }) => (
                  <GlassInput
                    ref={childConfirmRef}
                    name="invite-child-confirm"
                    testID="invite-child-confirm-input"
                    label={t('authFlow.confirmChildLabel')}
                    value={value}
                    onChangeText={onChange}
                    autoCapitalize="words"
                    autoComplete="given-name"
                    textContentType="givenName"
                    returnKeyType="done"
                    onSubmitEditing={() => {
                      void handleSubmit(onCreateAccount)();
                    }}
                    placeholder={
                      preview.childHintInitial
                        ? `Starts with ${preview.childHintInitial}`
                        : "Enter child's first name"
                    }
                    error={errors.childNameConfirmation?.message}
                  />
                )}
              />
            ) : null}

            {joinError ? (
              <Text style={[styles.errText, { color: colors.statusDanger }]}>{joinError}</Text>
            ) : null}

            <GlassButton
              testID="invite-join-submit-btn"
              label={
                preview.role === 'teacher' ? 'Join Center as Teacher' : 'Join Family Account'
              }
              loading={submitting}
              onPress={handleSubmit(onCreateAccount)}
            />

            {Platform.OS === 'ios' ? (
              <AppleAuthentication.AppleAuthenticationButton
                buttonType={AppleAuthentication.AppleAuthenticationButtonType.CONTINUE}
                buttonStyle={
                  isDark
                    ? AppleAuthentication.AppleAuthenticationButtonStyle.WHITE
                    : AppleAuthentication.AppleAuthenticationButtonStyle.BLACK
                }
                cornerRadius={999}
                style={styles.appleBtn}
                onPress={() => onOAuthJoin('apple')}
              />
            ) : null}

            <GlassButton
              label={t('auth.googleSignIn')}
              variant="glass"
              disabled={submitting}
              onPress={() => onOAuthJoin('google')}
            />
          </GlassCard>
        </View>
      ) : null}
    </AuthScaffold>
  );
}

const styles = StyleSheet.create({
  card: { gap: 14 },
  iconBadgeRow: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  iconCircle: {
    width: 48,
    height: 48,
    borderRadius: 24,
    alignItems: 'center',
    justifyContent: 'center',
  },
  hintText: { flex: 1, fontFamily: FontFamilies.regular, fontSize: 13, lineHeight: 19 },
  offerCard: { gap: 8 },
  offerRow: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  offerInfo: { flex: 1, gap: 3 },
  offerPrefix: { fontFamily: FontFamilies.medium, fontSize: 12 },
  centerLine: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  centerName: { fontFamily: FontFamilies.extrabold, fontSize: 18 },
  rolePill: { fontFamily: FontFamilies.bold, fontSize: 13 },
  errText: { fontFamily: FontFamilies.medium, fontSize: 12 },
  appleBtn: { height: 50, width: '100%' },
});
