import { Platform } from 'react-native';

import type { PaymentMethod } from '@/lib/types/domain';

export interface StripeSheetParams {
  paymentIntent: string;
  ephemeralKey: string;
  customer: string;
  publishableKey?: string;
}

type StripeNativeModule = {
  initPaymentSheet: (params: Record<string, unknown>) => Promise<{ error?: { code?: string; message?: string } }>;
  presentPaymentSheet: () => Promise<{ error?: { code?: string; message?: string } }>;
};

function getStripeModule(): StripeNativeModule | null {
  if (Platform.OS === 'web') return null;
  try {
    // eslint-disable-next-line @typescript-eslint/no-require-imports
    const mod = require('@stripe/stripe-react-native');
    if (typeof mod.initPaymentSheet === 'function' && typeof mod.presentPaymentSheet === 'function') {
      return mod as StripeNativeModule;
    }
    return null;
  } catch {
    return null;
  }
}

export const isStripeNativeAvailable = Boolean(getStripeModule());

export async function presentTuitionPaymentSheet(
  params: StripeSheetParams,
  method: PaymentMethod
): Promise<{ status: 'paid' | 'canceled' | 'unavailable' | 'error'; message?: string }> {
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
