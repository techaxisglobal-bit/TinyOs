import { router } from 'expo-router';
import { CheckCircle2, QrCode, ShieldCheck, X } from 'lucide-react-native';
import React, { useState } from 'react';
import { useTranslation } from 'react-i18next';
import {
  KeyboardAvoidingView,
  Platform,
  Pressable,
  RefreshControl,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import {
  Accents,
  FontFamilies,
  GlassButton,
  GlassCard,
  GlassInput,
  useTinyTheme,
} from '@/design-system';
import { haptics } from '@/lib/haptics';
import { useKeyboardBottomInset } from '@/lib/hooks/useKeyboardBottomInset';
import { usePullToRefresh } from '@/lib/hooks/usePullToRefresh';
import { getVerticalBounceProps, VERTICAL_SCROLL_PROPS } from '@/lib/scrollDefaults';
import { useAppStore } from '@/stores/appStore';

export default function KioskScreen() {
  const insets = useSafeAreaInsets();
  const { t } = useTranslation();
  const { tokens } = useTinyTheme();
  const androidKeyboardHeight = useKeyboardBottomInset();
  const { refreshing, onRefresh } = usePullToRefresh();

  const pickups = useAppStore((s) => s.pickups);
  const children = useAppStore((s) => s.children);
  const attendance = useAppStore((s) => s.attendance);
  const checkInChild = useAppStore((s) => s.checkInChild);
  const checkOutChild = useAppStore((s) => s.checkOutChild);

  const [pin, setPin] = useState('');
  const [statusMessage, setStatusMessage] = useState<string | null>(null);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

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
    <KeyboardAvoidingView
      style={styles.flex}
      behavior={Platform.OS === 'ios' ? 'padding' : undefined}
    >
      <ScrollView
        {...VERTICAL_SCROLL_PROPS}
        {...getVerticalBounceProps(true)}
        keyboardDismissMode="on-drag"
        style={styles.flex}
        refreshControl={
          <RefreshControl
            refreshing={refreshing}
            onRefresh={onRefresh}
            tintColor={Accents.aqua}
            colors={[Accents.aqua, Accents.coral]}
          />
        }
        contentContainerStyle={[
          styles.container,
          {
            paddingTop: insets.top + 16,
            paddingBottom: insets.bottom + 32 + androidKeyboardHeight,
          },
        ]}
      >
        <View style={styles.header}>
          <View style={styles.flex}>
            <Text style={[styles.title, { color: tokens.textPrimary }]}>{t('kiosk.title')}</Text>
            <Text style={[styles.sub, { color: tokens.textSecondary }]}>{t('kiosk.subtitle')}</Text>
          </View>
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="Exit kiosk mode"
            onPress={() => router.back()}
            style={styles.closeBtn}
          >
            <X size={24} color={tokens.textPrimary} />
          </Pressable>
        </View>

        <GlassCard elevated style={styles.card}>
          <ShieldCheck size={32} color={Accents.aqua} />
          <GlassInput
            label={t('kiosk.pinPlaceholder')}
            value={pin}
            onChangeText={setPin}
            keyboardType="number-pad"
            maxLength={4}
            placeholder="Try 4411 (Maya) or 8822 (Kenji)"
            error={errorMessage ?? undefined}
          />

          <View style={styles.btnRow}>
            <GlassButton
              label={t('kiosk.verifyPickup')}
              variant="aqua"
              onPress={() => verifyCode(pin, 'pin')}
              style={styles.flex}
            />
            <GlassButton
              label={t('kiosk.scanQr')}
              variant="glass"
              icon={<QrCode size={16} color={tokens.textPrimary} />}
              onPress={() => verifyCode('TINYOS-PK-KENJI-01', 'qr')}
            />
          </View>

          {statusMessage ? (
            <View style={styles.successBanner}>
              <CheckCircle2 size={18} color={Accents.mint} />
              <Text style={[styles.successText, { color: tokens.textPrimary }]}>
                {statusMessage}
              </Text>
            </View>
          ) : null}
        </GlassCard>
      </ScrollView>
    </KeyboardAvoidingView>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  container: { flexGrow: 1, paddingHorizontal: 20, gap: 18 },
  header: { flexDirection: 'row', alignItems: 'flex-start', gap: 12 },
  closeBtn: { width: 44, height: 44, alignItems: 'center', justifyContent: 'center' },
  title: { fontFamily: FontFamilies.extrabold, fontSize: 26 },
  sub: { fontFamily: FontFamilies.regular, fontSize: 14, marginTop: 4 },
  card: { gap: 14 },
  btnRow: { flexDirection: 'row', gap: 10 },
  successBanner: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    padding: 12,
    borderRadius: 16,
    backgroundColor: 'rgba(16, 185, 129, 0.16)',
  },
  successText: { flex: 1, fontFamily: FontFamilies.bold, fontSize: 13 },
});
