import { zodResolver } from '@hookform/resolvers/zod';
import { KeyRound, ShieldCheck } from 'lucide-react-native';
import React, { useRef, useState } from 'react';
import { Controller, useForm } from 'react-hook-form';
import { useTranslation } from 'react-i18next';
import { StyleSheet, Text, View } from 'react-native';
import type { z } from 'zod';

import { AuthScaffold } from '@/components/auth/AuthScaffold';
import { FontFamilies, GlassButton, GlassCard, GlassInput, type GlassInputHandle, useTheme } from '@/design-system';
import { safeBack } from '@/lib/auth/navigation';
import { kioskPinSchema } from '@/lib/auth/validation';
import { haptics } from '@/lib/haptics';
import { useAuthStore } from '@/stores/authStore';

type PinForm = z.infer<typeof kioskPinSchema>;

export default function ParentKioskPinScreen() {
  const { t } = useTranslation();
  const { colors } = useTheme();
  const saveParentKioskPin = useAuthStore((s) => s.saveParentKioskPin);
  const hasKioskPin = useAuthStore((s) => s.hasKioskPin);

  const [saved, setSaved] = useState(false);
  const [loading, setLoading] = useState(false);
  const pinRef = useRef<GlassInputHandle>(null);
  const confirmPinRef = useRef<GlassInputHandle>(null);

  const {
    control,
    handleSubmit,
    formState: { errors },
  } = useForm<PinForm>({
    resolver: zodResolver(kioskPinSchema),
    defaultValues: { pin: '', confirmPin: '' },
  });

  const onSave = async (data: PinForm) => {
    setLoading(true);
    try {
      await saveParentKioskPin(data.pin);
      haptics.success();
      setSaved(true);
    } finally {
      setLoading(false);
    }
  };

  if (saved) {
    return (
      <AuthScaffold title="Tablet PIN Saved" subtitle="Ready for drop-off and pick-up">
        <GlassCard elevated style={styles.card}>
          <View style={[styles.iconBox, { backgroundColor: colors.surfaceTintedLavender }]}>
            <ShieldCheck size={28} color={colors.brandPrimaryText} />
          </View>
          <Text style={[styles.body, { color: colors.textPrimary }]}>
            Your classroom kiosk PIN is stored separately from your account password.
          </Text>
          <GlassButton label={t('common.done')} onPress={() => safeBack()} />
        </GlassCard>
      </AuthScaffold>
    );
  }

  return (
    <AuthScaffold title={t('authFlow.kioskPinTitle')} subtitle={t('authFlow.kioskPinSub')}>
      <GlassCard elevated style={styles.card}>
        <View style={[styles.iconBox, { backgroundColor: colors.surfaceTintedBlush }]}>
          <KeyRound size={26} color={colors.brandPinkText} />
        </View>
        {hasKioskPin ? (
          <Text style={[styles.hint, { color: colors.brandPrimaryText }]}>
            A tablet PIN is already set. Enter a new PIN below to update it.
          </Text>
        ) : null}

        <Controller
          control={control}
          name="pin"
          render={({ field: { onChange, value } }) => (
            <GlassInput
              ref={pinRef}
              name="kiosk-setup-pin"
              testID="kiosk-pin-input"
              label="4 to 6 Digit Tablet PIN"
              value={value}
              onChangeText={onChange}
              keyboardType="number-pad"
              autoCapitalize="none"
              autoCorrect={false}
              autoComplete="off"
              secureTextEntry
              showPasswordToggle
              maxLength={6}
              returnKeyType="next"
              blurOnSubmit={false}
              onSubmitEditing={() => confirmPinRef.current?.focus()}
              placeholder="••••"
              error={errors.pin?.message}
            />
          )}
        />

        <Controller
          control={control}
          name="confirmPin"
          render={({ field: { onChange, value } }) => (
            <GlassInput
              ref={confirmPinRef}
              name="kiosk-setup-confirm-pin"
              testID="kiosk-pin-confirm-input"
              label="Confirm Tablet PIN"
              value={value}
              onChangeText={onChange}
              keyboardType="number-pad"
              autoCapitalize="none"
              autoCorrect={false}
              autoComplete="off"
              secureTextEntry
              showPasswordToggle
              maxLength={6}
              returnKeyType="done"
              onSubmitEditing={() => {
                void handleSubmit(onSave)();
              }}
              placeholder="••••"
              error={errors.confirmPin?.message}
            />
          )}
        />

        <GlassButton
          testID="kiosk-pin-save-btn"
          label="Save Tablet PIN"
          loading={loading}
          onPress={handleSubmit(onSave)}
        />
      </GlassCard>
    </AuthScaffold>
  );
}

const styles = StyleSheet.create({
  card: { gap: 14 },
  iconBox: {
    width: 54,
    height: 54,
    borderRadius: 27,
    alignItems: 'center',
    justifyContent: 'center',
  },
  body: { fontFamily: FontFamilies.regular, fontSize: 15, lineHeight: 22 },
  hint: { fontFamily: FontFamilies.semibold, fontSize: 13 },
});

