import React, { useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Pressable, StyleSheet, Text, View } from 'react-native';

import { AuthScaffold } from '@/components/auth/AuthScaffold';
import { FontFamilies, GlassButton, GlassCard, GlassInput, type GlassInputHandle, Radii, useTheme } from '@/design-system';
import { navigatePostAuth } from '@/lib/auth/navigation';
import { wizardClassroomSchema } from '@/lib/auth/validation';
import { haptics } from '@/lib/haptics';
import type { Classroom } from '@/lib/types/domain';
import { useAuthStore } from '@/stores/authStore';

const AGE_GROUPS: { key: Classroom['ageGroup']; label: string; defaultRatio: string; defaultCap: string }[] = [
  { key: 'infant', label: 'Infant', defaultRatio: '4', defaultCap: '8' },
  { key: 'toddler', label: 'Toddler', defaultRatio: '6', defaultCap: '12' },
  { key: 'preschool', label: 'Preschool', defaultRatio: '10', defaultCap: '20' },
  { key: 'after_school', label: 'After School', defaultRatio: '15', defaultCap: '30' },
];

export default function AdminWizardScreen() {
  const { t } = useTranslation();
  const { colors } = useTheme();
  const completeAdminWizard = useAuthStore((s) => s.completeAdminWizard);

  const [step, setStep] = useState<1 | 2 | 3>(1);
  const [classroomName, setClassroomName] = useState('Seedlings');
  const [ageGroup, setAgeGroup] = useState<Classroom['ageGroup']>('toddler');
  const [capacity, setCapacity] = useState('12');
  const [ratio, setRatio] = useState('6');
  const [staffEmail, setStaffEmail] = useState('');
  const [classroomNameError, setClassroomNameError] = useState<string | null>(null);
  const [capacityError, setCapacityError] = useState<string | null>(null);
  const [ratioError, setRatioError] = useState<string | null>(null);
  const [staffEmailError, setStaffEmailError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);

  const classroomNameRef = useRef<GlassInputHandle>(null);
  const capacityRef = useRef<GlassInputHandle>(null);
  const ratioRef = useRef<GlassInputHandle>(null);
  const staffEmailRef = useRef<GlassInputHandle>(null);

  const handleBack = () => {
    setClassroomNameError(null);
    setCapacityError(null);
    setRatioError(null);
    setStaffEmailError(null);
    if (step > 1) {
      setStep((prev) => (prev - 1) as 1 | 2 | 3);
      return;
    }
  };

  const nextFromStep1 = () => {
    setClassroomNameError(null);
    if (classroomName.trim().length < 2) {
      haptics.error();
      setClassroomNameError('Enter a friendly classroom name (e.g. Seedlings).');
      return;
    }
    haptics.light();
    setStep(2);
  };

  const nextFromStep2 = () => {
    setCapacityError(null);
    setRatioError(null);
    const parsed = wizardClassroomSchema.safeParse({
      classroomName,
      ageGroup,
      capacity,
      targetRatioChildren: ratio,
    });
    if (!parsed.success) {
      haptics.error();
      const firstIssue = parsed.error.issues[0];
      const msg = firstIssue?.message ?? 'Check capacity and ratio values.';
      if (firstIssue?.path[0] === 'capacity') {
        setCapacityError(msg);
      } else {
        setRatioError(msg);
      }
      return;
    }
    haptics.light();
    setStep(3);
  };

  const finishWizard = async (skipStaff = false) => {
    setStaffEmailError(null);
    setLoading(true);
    try {
      const res = await completeAdminWizard({
        classroomName: classroomName.trim(),
        ageGroup,
        capacity: Math.max(1, Number(capacity || 12)),
        targetRatioChildren: Math.max(1, Number(ratio || 6)),
        firstStaffEmail: skipStaff ? undefined : staffEmail.trim() || undefined,
      });
      if (!res.ok) {
        haptics.error();
        setStaffEmailError(res.error ?? 'Could not finish center setup');
        return;
      }
      haptics.success();
      navigatePostAuth('director');
    } finally {
      setLoading(false);
    }
  };

  return (
    <AuthScaffold
      title={t('authFlow.wizardTitle')}
      subtitle={
        step === 1
          ? 'Add your first classroom so teachers and families feel right at home.'
          : step === 2
            ? 'Set comfortable room capacity and child-to-staff ratio.'
            : 'Invite your first teacher (you can also do this later).'
      }
      step={step}
      totalSteps={3}
      onBack={step > 1 ? handleBack : undefined}
    >
      {step === 1 ? (
        <GlassCard elevated style={styles.card}>
          <GlassInput
            ref={classroomNameRef}
            name="wizard-room-name"
            testID="wizard-room-name-input"
            label="First Classroom Name"
            value={classroomName}
            onChangeText={(next) => {
              setClassroomName(next);
              setClassroomNameError(null);
            }}
            autoCapitalize="words"
            autoComplete="off"
            returnKeyType="next"
            onSubmitEditing={nextFromStep1}
            placeholder="Seedlings, Sprouts, Sunbeam Room…"
            error={classroomNameError ?? undefined}
          />
          <Text style={[styles.label, { color: colors.textSecondary }]}>Age Group</Text>
          <View style={styles.pillRow}>
            {AGE_GROUPS.map((g) => {
              const active = ageGroup === g.key;
              return (
                <Pressable
                  key={g.key}
                  accessibilityRole="button"
                  onPress={() => {
                    haptics.selection();
                    setAgeGroup(g.key);
                    setRatio(g.defaultRatio);
                    setCapacity(g.defaultCap);
                  }}
                  style={[
                    styles.pill,
                    {
                      backgroundColor: active ? colors.brandPrimary : colors.chipBg,
                      borderColor: active ? colors.brandPrimary : colors.chipBorder,
                    },
                  ]}
                >
                  <Text
                    style={[
                      styles.pillText,
                      { color: active ? colors.textOnViolet : colors.textPrimary },
                    ]}
                  >
                    {g.label}
                  </Text>
                </Pressable>
              );
            })}
          </View>
          <GlassButton testID="wizard-next-1" label="Continue" onPress={nextFromStep1} />
        </GlassCard>
      ) : null}

      {step === 2 ? (
        <GlassCard elevated style={styles.card}>
          <GlassInput
            ref={capacityRef}
            name="wizard-capacity"
            testID="wizard-capacity-input"
            label="Maximum Room Capacity"
            value={capacity}
            onChangeText={(next) => {
              setCapacity(next);
              setCapacityError(null);
            }}
            keyboardType="number-pad"
            returnKeyType="next"
            blurOnSubmit={false}
            onSubmitEditing={() => ratioRef.current?.focus()}
            placeholder="12"
            error={capacityError ?? undefined}
          />
          <GlassInput
            ref={ratioRef}
            name="wizard-ratio"
            testID="wizard-ratio-input"
            label="Children per Staff Member (Ratio)"
            value={ratio}
            onChangeText={(next) => {
              setRatio(next);
              setRatioError(null);
            }}
            keyboardType="number-pad"
            returnKeyType="done"
            onSubmitEditing={nextFromStep2}
            placeholder="6"
            helperText={`Live ratio alert triggers above ${ratio || '6'}:1 in ${classroomName}`}
            error={ratioError ?? undefined}
          />
          <GlassButton testID="wizard-next-2" label="Continue" onPress={nextFromStep2} />
        </GlassCard>
      ) : null}

      {step === 3 ? (
        <GlassCard elevated style={styles.card}>
          <GlassInput
            ref={staffEmailRef}
            name="wizard-staff-email"
            testID="wizard-staff-email-input"
            label="Lead Teacher Email (Optional)"
            value={staffEmail}
            onChangeText={(next) => {
              setStaffEmail(next);
              setStaffEmailError(null);
            }}
            keyboardType="email-address"
            autoCapitalize="none"
            autoCorrect={false}
            autoComplete="email"
            textContentType="emailAddress"
            returnKeyType="done"
            onSubmitEditing={() => {
              void finishWizard(false);
            }}
            placeholder="elena@yourcenter.org"
            error={staffEmailError ?? undefined}
          />
          <GlassButton
            testID="wizard-finish-btn"
            label={staffEmail.trim() ? 'Send Invite & Open Center' : 'Open Center'}
            loading={loading}
            onPress={() => finishWizard(false)}
          />
          <GlassButton
            testID="wizard-skip-btn"
            label={t('authFlow.skipForNow')}
            variant="glass"
            disabled={loading}
            onPress={() => finishWizard(true)}
          />
        </GlassCard>
      ) : null}
    </AuthScaffold>
  );
}

const styles = StyleSheet.create({
  card: { gap: 14 },
  label: { fontFamily: FontFamilies.medium, fontSize: 13, paddingHorizontal: 4 },
  pillRow: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  pill: {
    minHeight: 44,
    paddingHorizontal: 14,
    borderRadius: Radii.pill,
    borderWidth: 1,
    justifyContent: 'center',
  },
  pillText: { fontFamily: FontFamilies.bold, fontSize: 13 },
});

