import { CheckCircle2, QrCode, ShieldCheck, X } from 'lucide-react-native';
import React, { useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Keyboard, Pressable, StyleSheet, Text, View } from 'react-native';

import { KeyboardAwareScreen } from '@/components/KeyboardAwareScreen';
import {
  FontFamilies,
  GlassButton,
  GlassCard,
  GlassInput,
  type GlassInputHandle,
  useTheme,
} from '@/design-system';
import { safeBack } from '@/lib/auth/navigation';
import { haptics } from '@/lib/haptics';
import { useAppStore } from '@/stores/appStore';

export default function KioskScreen() {
  const { t } = useTranslation();
  const { colors } = useTheme();

  const pickups = useAppStore((s) => s.pickups);
  const children = useAppStore((s) => s.children);
  const attendance = useAppStore((s) => s.attendance);
  const checkInChild = useAppStore((s) => s.checkInChild);
  const checkOutChild = useAppStore((s) => s.checkOutChild);

  const [pin, setPin] = useState('');
  const [statusMessage, setStatusMessage] = useState<string | null>(null);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const pinRef = useRef<GlassInputHandle>(null);

  const verifyCode = (codeOrQr: string, method: 'pin' | 'qr') => {
    setErrorMessage(null);
    const match = pickups.find(
      (p) => p.isActive && (p.pinCode === codeOrQr.trim() || p.qrToken === codeOrQr.trim())
    );
    if (!match) {
      haptics.warning();
      setStatusMessage(null);
      setErrorMessage(t('kiosk.invalidPin'));
      return;
    }

    const child = children.find((c) => c.id === match.childId);
    if (!child) return;

    const current = attendance.find((a) => a.childId === child.id);
    haptics.success();
    if (current?.status === 'checked_in') {
      checkOutChild(child.id, method, match.id);
      setStatusMessage(
        t('kiosk.verifiedSuccess', {
          person: `${match.fullName} (${match.relationship})`,
          child: `${child.firstName} ${child.lastName}`,
        })
      );
    } else {
      checkInChild(child.id, method);
      setStatusMessage(`Verified: ${match.fullName} checked in ${child.firstName} ${child.lastName}`);
    }
    setPin('');
  };

  return (
    <KeyboardAwareScreen maxWidth={560} transparentSurface>
      <View style={styles.header}>
        <View style={styles.flex}>
          <Text style={[styles.title, { color: colors.textPrimary }]}>{t('kiosk.title')}</Text>
          <Text style={[styles.sub, { color: colors.textSecondary }]}>{t('kiosk.subtitle')}</Text>
        </View>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel="Exit kiosk mode"
          onPress={() => safeBack()}
          style={styles.closeBtn}
        >
          <X size={24} color={colors.textPrimary} />
        </Pressable>
      </View>

      <GlassCard elevated style={styles.card}>
        <ShieldCheck size={32} color={colors.brandPrimaryText} />
        <GlassInput
          ref={pinRef}
          name="kiosk-checkin-pin"
          label={t('kiosk.pinPlaceholder')}
          value={pin}
          onChangeText={(next) => {
            setPin(next);
            setErrorMessage(null);
          }}
          keyboardType="number-pad"
          autoCapitalize="none"
          autoCorrect={false}
          autoComplete="off"
          returnKeyType="done"
          onSubmitEditing={() => {
            Keyboard.dismiss();
            verifyCode(pin, 'pin');
          }}
          maxLength={4}
          placeholder="Try 4411 (Maya) or 8822 (Kenji)"
          error={errorMessage ?? undefined}
        />

        <View style={styles.btnRow}>
          <GlassButton
            label={t('kiosk.verifyPickup')}
            variant="aqua"
            onPress={() => {
              Keyboard.dismiss();
              verifyCode(pin, 'pin');
            }}
            style={styles.actionBtn}
          />
          <GlassButton
            label={t('kiosk.scanQr')}
            variant="glass"
            icon={<QrCode size={16} color={colors.textPrimary} />}
            onPress={() => {
              Keyboard.dismiss();
              verifyCode('TINYOS-PK-KENJI-01', 'qr');
            }}
            style={styles.actionBtn}
          />
        </View>

        {statusMessage ? (
          <View style={[styles.successBanner, { backgroundColor: colors.surfaceSuccess }]}>
            <CheckCircle2 size={18} color={colors.statusSuccess} />
            <Text style={[styles.successText, { color: colors.textPrimary }]}>
              {statusMessage}
            </Text>
          </View>
        ) : null}
      </GlassCard>
    </KeyboardAwareScreen>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  header: { flexDirection: 'row', alignItems: 'flex-start', gap: 12 },
  closeBtn: { width: 44, height: 44, alignItems: 'center', justifyContent: 'center' },
  title: { fontFamily: FontFamilies.extrabold, fontSize: 26 },
  sub: { fontFamily: FontFamilies.regular, fontSize: 14, marginTop: 4 },
  card: { gap: 14 },
  btnRow: { flexDirection: 'row', flexWrap: 'wrap', gap: 10 },
  actionBtn: { flexGrow: 1, minWidth: 140 },
  successBanner: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    padding: 12,
    borderRadius: 16,
  },
  successText: { flex: 1, fontFamily: FontFamilies.bold, fontSize: 13 },
});

