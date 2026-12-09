import { zodResolver } from '@hookform/resolvers/zod';
import { router, useLocalSearchParams } from 'expo-router';
import { Baby, Building2, KeyRound, Send, Users } from 'lucide-react-native';
import React, { useCallback, useEffect, useState } from 'react';
import { Controller, useForm } from 'react-hook-form';
import { useTranslation } from 'react-i18next';
import { Share, StyleSheet, Text, View } from 'react-native';
import type { z } from 'zod';

import { AuthScaffold } from '@/components/auth/AuthScaffold';
import { PasswordStrengthMeter } from '@/components/auth/PasswordStrengthMeter';
import {
  Accents,
  EmptyState,
  FontFamilies,
  GlassButton,
  GlassCard,
  GlassInput,
  SkeletonShimmer,
  useTinyTheme,
} from '@/design-system';
import { navigatePostAuth } from '@/lib/auth/navigation';
import { inviteJoinSchema, normalizeInviteCode } from '@/lib/auth/validation';
import { haptics } from '@/lib/haptics';
import type { InviteLookupResult } from '@/lib/types/domain';
import { useAuthStore } from '@/stores/authStore';

type InviteJoinForm = z.infer<typeof inviteJoinSchema>;

export default function InviteRedeemScreen() {
  const params = useLocalSearchParams<{ code?: string; hint?: string }>();
  const { t } = useTranslation();
  const { tokens } = useTinyTheme();

  const lookupInvite = useAuthStore((s) => s.lookupInvite);
  const redeemInvite = useAuthStore((s) => s.redeemInvite);

  const initialCode = params.code ? normalizeInviteCode(String(params.code)) : '';
  const [codeInput, setCodeInput] = useState(initialCode);
  const [checking, setChecking] = useState(Boolean(initialCode));
  const [submitting, setSubmitting] = useState(false);
  const [preview, setPreview] = useState<InviteLookupResult | null>(null);
  const [joinError, setJoinError] = useState<string | null>(null);
  const [passwordVal, setPasswordVal] = useState('');

  const {
    control,
    handleSubmit,
    formState: { errors },
  } = useForm<InviteJoinForm>({
    resolver: zodResolver(inviteJoinSchema),
    defaultValues: {
      fullName: '',
      email: '',
      password: '',
      childNameConfirmation: '',
    },
  });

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
    setJoinError(null);
    setSubmitting(true);
    try {
      const res = await redeemInvite({
        code: codeInput,
        fullName: 'TinyOs Member',
        email: `${provider}@oauth.tinyos`,
        provider,
      });
      if (!res.ok) {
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
          router.back();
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
            <View style={[styles.iconCircle, { backgroundColor: Accents.aquaSoft }]}>
              <KeyRound size={24} color={Accents.aqua} />
            </View>
            <Text style={[styles.hintText, { color: tokens.textSecondary }]}>
              {params.hint === 'teacher'
                ? 'Teachers join with an invite code sent by your director.'
                : params.hint === 'parent'
                  ? 'Parents join using your family code or tinyos://join link.'
                  : 'Paste a tinyos://join link or type your 6-character code.'}
            </Text>
          </View>

          <GlassInput
            testID="invite-code-input"
            label="Invite Code or Link"
            value={codeInput}
            onChangeText={setCodeInput}
            autoCapitalize="characters"
            autoCorrect={false}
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
            icon={<Send size={16} color="#FFF" />}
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
                      preview.role === 'teacher' ? Accents.aquaSoft : Accents.coralSoft,
                  },
                ]}
              >
                {preview.role === 'teacher' ? (
                  <Users size={22} color={Accents.aqua} />
                ) : (
                  <Baby size={22} color={Accents.coral} />
                )}
              </View>
              <View style={styles.offerInfo}>
                <Text style={[styles.offerPrefix, { color: tokens.textSecondary }]}>
                  {t('authFlow.inviteOfferedPrefix')}
                </Text>
                <View style={styles.centerLine}>
                  <Building2 size={15} color={Accents.violet} />
                  <Text style={[styles.centerName, { color: tokens.textPrimary }]}>
                    {preview.centerName}
                  </Text>
                </View>
                <Text style={[styles.rolePill, { color: Accents.aqua }]}>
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
                  testID="invite-fullname-input"
                  label={t('authFlow.fullNameLabel')}
                  value={value}
                  onChangeText={onChange}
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
                  testID="invite-email-input"
                  label={t('auth.emailLabel')}
                  value={value}
                  onChangeText={onChange}
                  keyboardType="email-address"
                  autoCapitalize="none"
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
                  testID="invite-password-input"
                  label={t('auth.passwordLabel')}
                  value={value}
                  onChangeText={(text) => {
                    onChange(text);
                    setPasswordVal(text);
                  }}
                  secureTextEntry
                  showPasswordToggle
                  placeholder="At least 8 characters with a number"
                  error={errors.password?.message}
                />
              )}
            />

            <PasswordStrengthMeter password={passwordVal ?? ''} />

            {preview.requiresChildConfirmation ? (
              <Controller
                control={control}
                name="childNameConfirmation"
                render={({ field: { onChange, value } }) => (
                  <GlassInput
                    testID="invite-child-confirm-input"
                    label={t('authFlow.confirmChildLabel')}
                    value={value}
                    onChangeText={onChange}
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

            {joinError ? <Text style={styles.errText}>{joinError}</Text> : null}

            <GlassButton
              testID="invite-join-submit-btn"
              label={
                preview.role === 'teacher' ? 'Join Center as Teacher' : 'Join Family Account'
              }
              loading={submitting}
              onPress={handleSubmit(onCreateAccount)}
            />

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
  errText: { color: Accents.danger, fontFamily: FontFamilies.medium, fontSize: 12 },
});
