import { zodResolver } from '@hookform/resolvers/zod';
import { router } from 'expo-router';
import { ShieldCheck } from 'lucide-react-native';
import React, { useRef, useState } from 'react';
import { Controller, useForm, useWatch } from 'react-hook-form';
import { useTranslation } from 'react-i18next';
import { StyleSheet, Switch, Text, View } from 'react-native';
import type { z } from 'zod';

import { AuthScaffold } from '@/components/auth/AuthScaffold';
import { LegalLinksRow } from '@/components/auth/LegalLinksRow';
import {
  CloudChip,
  FontFamilies,
  GlassButton,
  GlassCard,
  GlassInput,
  type GlassInputHandle,
  useTheme,
} from '@/design-system';
import { navigatePostAuth } from '@/lib/auth/navigation';
import { completeProfileSchema } from '@/lib/auth/validation';
import { haptics } from '@/lib/haptics';
import type { UserRole } from '@/lib/types/domain';
import { useAppStore } from '@/stores/appStore';
import { useAuthStore } from '@/stores/authStore';

type CompleteProfileForm = z.infer<typeof completeProfileSchema>;

const ROLE_CHOICES: { key: UserRole; label: string; hint: string }[] = [
  { key: 'parent', label: 'Parent', hint: 'Self-register your family profile' },
  { key: 'teacher', label: 'Teacher', hint: 'Requires center invite code' },
  { key: 'director', label: 'Center / Admin', hint: 'Set up a new school or center' },
];

export default function CompleteProfileScreen() {
  const { t } = useTranslation();
  const { colors } = useTheme();
  const isOnline = useAppStore((s) => s.isOnline);
  const pendingUser = useAuthStore((s) => s.pendingUser);
  const completeProfile = useAuthStore((s) => s.completeProfile);
  const signOut = useAuthStore((s) => s.signOut);

  const [submitting, setSubmitting] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);

  const fullNameRef = useRef<GlassInputHandle>(null);
  const extraRef = useRef<GlassInputHandle>(null);

  const {
    control,
    handleSubmit,
    setValue,
    formState: { errors },
  } = useForm<CompleteProfileForm>({
    resolver: zodResolver(completeProfileSchema),
    defaultValues: {
      fullName: pendingUser?.fullName ?? '',
      accountType: 'parent',
      inviteCode: '',
      centerName: '',
      acceptTerms: false,
    },
  });

  const accountType = useWatch({ control, name: 'accountType', defaultValue: 'parent' });
  const isPrivateRelay = Boolean(
    pendingUser?.email?.toLowerCase().endsWith('@privaterelay.appleid.com')
  );

  const onSubmit = async (data: CompleteProfileForm) => {
    if (submitting) return;
    setFormError(null);
    setSubmitting(true);
    try {
      const res = await completeProfile({
        fullName: data.fullName,
        accountType: data.accountType,
        inviteCode: data.inviteCode,
        centerName: data.centerName,
        acceptTerms: data.acceptTerms,
      });

      if (!res.ok) {
        haptics.error();
        setFormError(res.error);
        return;
      }

      haptics.success();
      navigatePostAuth(res.role);
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <AuthScaffold
      showBack={false}
      title={t('authFlow.completeProfileTitle')}
      subtitle={t('authFlow.completeProfileSub')}
    >
      <GlassCard elevated style={styles.card}>
        {isPrivateRelay ? (
          <View style={[styles.relayBanner, { backgroundColor: colors.surfaceTintedLavender }]}>
            <ShieldCheck size={18} color={colors.brandPrimaryText} />
            <Text style={[styles.relayText, { color: colors.textPrimary }]}>
              Apple Hide My Email is active. Add your display name below so teachers and families recognize you.
            </Text>
          </View>
        ) : null}

        <View style={styles.fieldGroup}>
          <Text style={[styles.label, { color: colors.textSecondary }]}>How will you use TinyOs?</Text>
          <View style={styles.chipRow}>
            {ROLE_CHOICES.map((option) => (
              <View key={option.key} testID={`complete-role-${option.key}`}>
                <CloudChip
                  label={option.label}
                  selected={accountType === option.key}
                  onPress={() => {
                    haptics.selection();
                    setValue('accountType', option.key, { shouldValidate: false });
                    setFormError(null);
                  }}
                />
              </View>
            ))}
          </View>
          <Text style={[styles.hintText, { color: colors.textMuted }]}>
            {ROLE_CHOICES.find((opt) => opt.key === accountType)?.hint}
          </Text>
        </View>

        <Controller
          control={control}
          name="fullName"
          render={({ field: { onChange, value } }) => (
            <GlassInput
              ref={fullNameRef}
              name="complete-fullname"
              testID="complete-fullname-input"
              label={t('authFlow.fullNameLabel')}
              value={value}
              onChangeText={onChange}
              autoCapitalize="words"
              autoComplete="name"
              textContentType="name"
              returnKeyType={accountType === 'parent' ? 'done' : 'next'}
              blurOnSubmit={accountType === 'parent'}
              onSubmitEditing={() => {
                if (accountType === 'parent') {
                  void handleSubmit(onSubmit)();
                } else {
                  extraRef.current?.focus();
                }
              }}
              placeholder="Your full name"
              error={errors.fullName?.message}
            />
          )}
        />

        {accountType === 'teacher' ? (
          <Controller
            control={control}
            name="inviteCode"
            render={({ field: { onChange, value } }) => (
              <GlassInput
                ref={extraRef}
                name="complete-invite-code"
                testID="complete-invite-input"
                label="Center Invite Code"
                value={value ?? ''}
                onChangeText={onChange}
                autoCapitalize="characters"
                autoCorrect={false}
                autoComplete="off"
                returnKeyType="done"
                onSubmitEditing={() => {
                  void handleSubmit(onSubmit)();
                }}
                placeholder="e.g. ST4M9R"
                error={errors.inviteCode?.message}
              />
            )}
          />
        ) : null}

        {accountType === 'director' ? (
          <Controller
            control={control}
            name="centerName"
            render={({ field: { onChange, value } }) => (
              <GlassInput
                ref={extraRef}
                name="complete-center-name"
                testID="complete-center-input"
                label={t('authFlow.centerNameLabel')}
                value={value ?? ''}
                onChangeText={onChange}
                autoCapitalize="words"
                autoComplete="organization"
                textContentType="organizationName"
                returnKeyType="done"
                onSubmitEditing={() => {
                  void handleSubmit(onSubmit)();
                }}
                placeholder="Sunnybrook Early Learning"
                error={errors.centerName?.message}
              />
            )}
          />
        ) : null}

        <Controller
          control={control}
          name="acceptTerms"
          render={({ field: { onChange, value } }) => (
            <View style={styles.termsBlock}>
              <View style={styles.switchRow}>
                <Text style={[styles.termsText, { color: colors.textPrimary }]}>
                  {t('authFlow.termsAccept')}
                </Text>
                <Switch
                  testID="complete-terms-switch"
                  accessibilityLabel="Accept Terms of Service and Privacy Policy"
                  value={Boolean(value)}
                  trackColor={{ true: colors.switchTrackTrue, false: colors.switchTrackFalse }}
                  thumbColor={colors.textOnViolet}
                  onValueChange={(next) => onChange(next)}
                />
              </View>
              <LegalLinksRow />
              {errors.acceptTerms?.message ? (
                <Text style={[styles.errText, { color: colors.statusDanger }]}>
                  {errors.acceptTerms.message}
                </Text>
              ) : null}
            </View>
          )}
        />

        {formError ? (
          <Text accessibilityLiveRegion="polite" style={[styles.errText, { color: colors.statusDanger }]}>
            {formError}
          </Text>
        ) : null}

        <GlassButton
          testID="complete-submit-btn"
          label="Finish Setup"
          loading={submitting}
          disabled={submitting || !isOnline}
          onPress={handleSubmit(onSubmit)}
        />

        <GlassButton
          testID="complete-signout-btn"
          label="Use a Different Account"
          variant="ghost"
          onPress={async () => {
            await signOut('user');
            router.replace('/(auth)/welcome');
          }}
        />
      </GlassCard>
    </AuthScaffold>
  );
}

const styles = StyleSheet.create({
  card: {
    gap: 14,
  },
  relayBanner: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    padding: 12,
    borderRadius: 16,
  },
  relayText: {
    flex: 1,
    fontFamily: FontFamilies.medium,
    fontSize: 13,
    lineHeight: 18,
  },
  fieldGroup: {
    gap: 8,
  },
  label: {
    fontFamily: FontFamilies.semibold,
    fontSize: 13,
    paddingHorizontal: 4,
  },
  chipRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
  },
  hintText: {
    fontFamily: FontFamilies.regular,
    fontSize: 12,
    paddingHorizontal: 4,
  },
  termsBlock: {
    gap: 6,
  },
  switchRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 12,
  },
  termsText: {
    flex: 1,
    fontFamily: FontFamilies.medium,
    fontSize: 13,
    lineHeight: 18,
  },
  errText: {
    fontFamily: FontFamilies.medium,
    fontSize: 13,
    lineHeight: 19,
  },
});
