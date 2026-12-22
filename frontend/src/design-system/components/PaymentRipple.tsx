import { StatusBar } from 'expo-status-bar';
import { CheckCircle2 } from 'lucide-react-native';
import React, { useEffect } from 'react';
import { useTranslation } from 'react-i18next';
import { Modal, ScrollView, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import Animated, {
  SlideInDown,
  useAnimatedStyle,
  useSharedValue,
  withDelay,
  withSequence,
  withTiming,
} from 'react-native-reanimated';

import { haptics } from '@/lib/haptics';
import type { Payment } from '@/lib/types/domain';

import { getSafeTopInset } from '../theme/useTabBarSpacing';
import { useTheme } from '../theme/useTheme';
import { FontFamilies } from '../tokens';
import { GlassButton } from './GlassButton';
import { GlassCard } from './GlassCard';
import { LedgerAmount } from './LedgerAmount';

export interface PaymentRippleProps {
  payment: Payment | null;
  invoiceNumber?: string;
  onClose: () => void;
}

export function PaymentRipple({ payment, invoiceNumber, onClose }: PaymentRippleProps) {
  const { t } = useTranslation();
  const insets = useSafeAreaInsets();
  const { colors, reduceMotion } = useTheme();

  const ripple1 = useSharedValue(0.2);
  const ripple1Opacity = useSharedValue(0);
  const ripple2 = useSharedValue(0.2);
  const ripple2Opacity = useSharedValue(0);

  useEffect(() => {
    if (!payment) return;
    haptics.success();
    if (reduceMotion) return;

    ripple1.value = 0.2;
    ripple1Opacity.value = 0.7;
    ripple2.value = 0.2;
    ripple2Opacity.value = 0.55;

    ripple1.value = withTiming(3.2, { duration: 900 });
    ripple1Opacity.value = withTiming(0, { duration: 900 });

    ripple2.value = withDelay(140, withTiming(3.8, { duration: 1000 }));
    ripple2Opacity.value = withDelay(140, withSequence(withTiming(0.5, { duration: 80 }), withTiming(0, { duration: 920 })));
  }, [payment, reduceMotion, ripple1, ripple1Opacity, ripple2, ripple2Opacity]);

  const r1Style = useAnimatedStyle(() => ({
    transform: [{ scale: ripple1.value }],
    opacity: ripple1Opacity.value,
  }));

  const r2Style = useAnimatedStyle(() => ({
    transform: [{ scale: ripple2.value }],
    opacity: ripple2Opacity.value,
  }));

  if (!payment) return null;

  return (
    <Modal
      visible={Boolean(payment)}
      transparent
      animationType="fade"
      statusBarTranslucent
      supportedOrientations={['portrait', 'landscape']}
      onRequestClose={onClose}
    >
      <StatusBar style="auto" />
      <View
        style={[
          styles.backdrop,
          {
            backgroundColor: colors.backdrop,
            paddingTop: Math.max(24, getSafeTopInset(insets.top)),
            paddingBottom: Math.max(24, insets.bottom),
            paddingLeft: Math.max(24, insets.left),
            paddingRight: Math.max(24, insets.right),
          },
        ]}
      >
        {/* Expanding Lavender & Blush liquid ripples */}
        <Animated.View style={[styles.rippleRing, { borderColor: colors.brandLavender }, r1Style]} />
        <Animated.View style={[styles.rippleRing, { borderColor: colors.brandPink }, r2Style]} />

        <ScrollView
          style={styles.scroll}
          contentContainerStyle={styles.scrollContent}
          keyboardShouldPersistTaps="handled"
          bounces={false}
          overScrollMode="never"
          showsVerticalScrollIndicator={false}
        >
          <Animated.View
            entering={reduceMotion ? undefined : SlideInDown.springify().damping(18).stiffness(210)}
            style={styles.sheetWrap}
          >
            <GlassCard elevated style={styles.receiptCard}>
              <View style={[styles.iconWrap, { backgroundColor: colors.surfaceTintedLavender }]}>
                <CheckCircle2 size={44} color={colors.brandPrimaryText} />
              </View>
              <Text style={[styles.title, { color: colors.textPrimary }]}>
                {t('billing.paymentSuccessTitle')}
              </Text>
              <LedgerAmount
                testID="payment-ripple-amount"
                amountCents={payment.amountCents}
                entryType="payment"
                style={styles.amount}
              />
              <Text style={[styles.meta, { color: colors.textSecondary }]}>
                {t('billing.receiptNumber', { number: payment.receiptNumber })}
              </Text>
              {invoiceNumber ? (
                <Text style={[styles.meta, { color: colors.textMuted }]}>
                  {invoiceNumber} · {payment.method.toUpperCase()}
                </Text>
              ) : null}

              <View style={[styles.divider, { backgroundColor: colors.divider }]} />

              <GlassButton label={t('common.done')} variant="primary" onPress={onClose} />
            </GlassCard>
          </Animated.View>
        </ScrollView>
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  backdrop: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    padding: 24,
  },
  rippleRing: {
    position: 'absolute',
    width: 140,
    height: 140,
    borderRadius: 70,
    borderWidth: 3,
  },
  scroll: {
    width: '100%',
    maxHeight: '100%',
  },
  scrollContent: {
    flexGrow: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  sheetWrap: {
    width: '100%',
    maxWidth: 400,
  },
  receiptCard: {
    width: '100%',
  },
  iconWrap: {
    alignSelf: 'center',
    width: 72,
    height: 72,
    borderRadius: 36,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 12,
  },
  title: {
    textAlign: 'center',
    fontFamily: FontFamilies.bold,
    fontSize: 20,
  },
  amount: {
    textAlign: 'center',
    fontFamily: FontFamilies.extrabold,
    fontSize: 36,
    fontVariant: ['tabular-nums'],
    marginTop: 6,
  },
  meta: {
    textAlign: 'center',
    fontFamily: FontFamilies.medium,
    fontSize: 13,
    marginTop: 4,
  },
  divider: {
    height: 1,
    marginVertical: 18,
  },
});

