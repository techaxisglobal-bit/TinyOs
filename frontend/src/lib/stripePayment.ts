import { Platform } from 'react-native';

import { getStripeModule } from '@/lib/stripeNative';
import type { PaymentMethod } from '@/lib/types/domain';

export interface StripeSheetParams {
  paymentIntent: string;
  ephemeralKey: string;
  customer: string;
  publishableKey?: string;
}

export const isStripeNativeAvailable =
  Platform.OS !== 'web' && Boolean(getStripeModule());

export async function presentTuitionPaymentSheet(
  params: StripeSheetParams,
  method: PaymentMethod
): Promise<{ status: 'paid' | 'canceled' | 'unavailable' | 'error'; message?: string }> {
  if (Platform.OS === 'web') {
    return { status: 'unavailable' };
  }
  const stripe = getStripeModule();
  if (!stripe) {
    return { status: 'unavailable' };
  }

  const initRes = await stripe.initPaymentSheet({
    merchantDisplayName: 'TinyOs Childcare Tuition',
    customerId: params.customer,
    customerEphemeralKeySecret: params.ephemeralKey,
    paymentIntentClientSecret: params.paymentIntent,
    allowsDelayedPaymentMethods: method === 'ach',
    returnURL: 'tinyos://stripe-redirect',
    applePay: {
      merchantCountryCode: 'US',
    },
    googlePay: {
      merchantCountryCode: 'US',
      testEnv: __DEV__,
    },
  });

  if (initRes.error) {
    return { status: 'error', message: initRes.error.message ?? 'Could not initialize payment sheet.' };
  }

  const presentRes = await stripe.presentPaymentSheet();
  if (presentRes.error) {
    if (presentRes.error.code === 'Canceled') {
      return { status: 'canceled' };
    }
    return { status: 'error', message: presentRes.error.message ?? 'Payment was not completed.' };
  }

  return { status: 'paid' };
}
