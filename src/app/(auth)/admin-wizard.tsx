import React, { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Pressable, StyleSheet, Text } from 'react-native';

import { AuthScaffold } from '@/components/auth/AuthScaffold';
import { Accents, FontFamilies, GlassButton, GlassCard, GlassInput, HorizontalChipRow, Radii, useTinyTheme } from '@/design-system';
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
  const { tokens } = useTinyTheme();
  const completeAdminWizard = useAuthStore((s) => s.completeAdminWizard);

  const [step, setStep] = useState<1 | 2 | 3>(1);
  const [classroomName, setClassroomName] = useState('Seedlings');
  const [ageGroup, setAgeGroup] = useState<Classroom['ageGroup']>('toddler');
  const [capacity, setCapacity] = useState('12');
  const [ratio, setRatio] = useState('6');
  const [staffEmail, setStaffEmail] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);

  const handleBack = () => {
    setError(null);
    if (step > 1) {
      setStep((prev) => (prev - 1) as 1 | 2 | 3);
      return;
    }
  };

  const nextFromStep1 = () => {
    setError(null);
    if (classroomName.trim().length < 2) {
      haptics.error();
      setError('Enter a friendly classroom name (e.g. Seedlings).');
      return;
    }
    haptics.light();
    setStep(2);
  };

  const nextFromStep2 = () => {
    setError(null);
    const parsed = wizardClassroomSchema.safeParse({
      classroomName,
      ageGroup,
      capacity,
      targetRatioChildren: ratio,
    });
    if (!parsed.success) {
      haptics.error();
      setError(parsed.error.issues[0]?.message ?? 'Check capacity and ratio values.');
      return;
    }
    haptics.light();
    setStep(3);
  };

  const finishWizard = async (skipStaff = false) => {
    setError(null);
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
        setError(res.error ?? 'Could not finish center setup');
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
            testID="wizard-room-name-input"
            label="First Classroom Name"
            value={classroomName}
            onChangeText={setClassroomName}
            placeholder="Seedlings, Sprouts, Sunbeam Room…"
            error={error ?? undefined}
          />
          <Text style={[styles.label, { color: tokens.textSecondary }]}>Age Group</Text>
          <HorizontalChipRow
            data={AGE_GROUPS}
            keyExtractor={(g) => g.key}
            selectedKey={ageGroup}
            accessibilityLabel="Age group"
            renderChip={(g) => {
              const active = ageGroup === g.key;
              return (
                <Pressable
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
                      backgroundColor: active ? Accents.coral : tokens.glassFill,
                      borderColor: active ? Accents.coral : tokens.specularStart,
                    },
                  ]}
                >
                  <Text style={[styles.pillText, { color: active ? '#FFF' : tokens.textPrimary }]}>
                    {g.label}
                  </Text>
                </Pressable>
              );
            }}
          />
          <GlassButton testID="wizard-next-1" label="Continue" onPress={nextFromStep1} />
        </GlassCard>
      ) : null}

      {step === 2 ? (
        <GlassCard elevated style={styles.card}>
          <GlassInput
            testID="wizard-capacity-input"
            label="Maximum Room Capacity"
            value={capacity}
            onChangeText={setCapacity}
            keyboardType="number-pad"
            placeholder="12"
          />
          <GlassInput
            testID="wizard-ratio-input"
            label="Children per Staff Member (Ratio)"
            value={ratio}
            onChangeText={setRatio}
            keyboardType="number-pad"
            placeholder="6"
            helperText={`Live ratio alert triggers above ${ratio || '6'}:1 in ${classroomName}`}
            error={error ?? undefined}
          />
          <GlassButton testID="wizard-next-2" label="Continue" onPress={nextFromStep2} />
        </GlassCard>
      ) : null}

      {step === 3 ? (
        <GlassCard elevated style={styles.card}>
          <GlassInput
            testID="wizard-staff-email-input"
            label="Lead Teacher Email (Optional)"
            value={staffEmail}
            onChangeText={setStaffEmail}
            keyboardType="email-address"
            autoCapitalize="none"
            placeholder="elena@yourcenter.org"
            error={error ?? undefined}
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
  pill: {
    minHeight: 44,
    paddingHorizontal: 14,
    borderRadius: Radii.pill,
    borderWidth: 1,
    justifyContent: 'center',
  },
  pillText: { fontFamily: FontFamilies.bold, fontSize: 13 },
});

