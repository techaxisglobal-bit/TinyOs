import { CheckCircle2 } from 'lucide-react-native';
import React, { useEffect } from 'react';
import { useTranslation } from 'react-i18next';
import { Modal, StyleSheet, Text, View } from 'react-native';
import Animated, {
  SlideInDown,
  useAnimatedStyle,
  useSharedValue,
  withDelay,
  withSequence,
  withTiming,
} from 'react-native-reanimated';

import { ModalScrollContainer } from '@/components/ModalScrollContainer';
import { haptics } from '@/lib/haptics';
import type { Payment } from '@/lib/types/domain';

import { useTinyTheme } from '../theme/useTinyTheme';
import { Accents, FontFamilies } from '../tokens';
import { GlassButton } from './GlassButton';
import { GlassCard } from './GlassCard';

export interface PaymentRippleProps {
  payment: Payment | null;
  invoiceNumber?: string;
  onClose: () => void;
}

export function PaymentRipple({ payment, invoiceNumber, onClose }: PaymentRippleProps) {
  const { t } = useTranslation();
  const { tokens, reduceMotion } = useTinyTheme();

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

  const formattedAmount = `$${(payment.amountCents / 100).toFixed(2)}`;

  return (
    <Modal visible={Boolean(payment)} transparent animationType="fade" onRequestClose={onClose}>
      <View style={styles.backdrop}>
        {/* Expanding liquid ripples */}
        <Animated.View
          pointerEvents="none"
          style={[styles.rippleRing, { borderColor: Accents.aquaBright }, r1Style]}
        />
        <Animated.View
          pointerEvents="none"
          style={[styles.rippleRing, { borderColor: Accents.mint }, r2Style]}
        />

        <ModalScrollContainer backdropStyle={styles.transparentBackdrop}>
          <Animated.View
            entering={reduceMotion ? undefined : SlideInDown.springify().damping(18).stiffness(210)}
            style={styles.sheetWrap}
          >
            <GlassCard elevated style={styles.receiptCard}>
              <View style={styles.iconWrap}>
                <CheckCircle2 size={44} color={Accents.mint} />
              </View>
              <Text style={[styles.title, { color: tokens.textPrimary }]}>
                {t('billing.paymentSuccessTitle')}
              </Text>
              <Text style={[styles.amount, { color: Accents.mint }]}>{formattedAmount}</Text>
              <Text style={[styles.meta, { color: tokens.textSecondary }]}>
                {t('billing.receiptNumber', { number: payment.receiptNumber })}
              </Text>
              {invoiceNumber ? (
                <Text style={[styles.meta, { color: tokens.textMuted }]}>
                  {invoiceNumber} · {payment.method.toUpperCase()}
                </Text>
              ) : null}

              <View style={styles.divider} />

              <GlassButton label={t('common.done')} variant="aqua" onPress={onClose} />
            </GlassCard>
          </Animated.View>
        </ModalScrollContainer>
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  backdrop: {
    flex: 1,
    backgroundColor: 'rgba(15, 23, 42, 0.45)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  transparentBackdrop: {
    backgroundColor: 'transparent',
    width: '100%',
  },
  rippleRing: {
    position: 'absolute',
    width: 140,
    height: 140,
    borderRadius: 70,
    borderWidth: 3,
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
    backgroundColor: Accents.mintSoft,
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
    backgroundColor: 'rgba(148, 163, 184, 0.25)',
    marginVertical: 18,
  },
});

