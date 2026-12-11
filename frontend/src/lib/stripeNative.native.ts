import type React from 'react';

import type { StripeNativeModule, StripeProviderProps } from './stripeNative';

export function getStripeModule(): StripeNativeModule | null {
  try {
    // eslint-disable-next-line @typescript-eslint/no-require-imports
    const mod = require('@stripe/stripe-react-native');
    if (
      typeof mod.initPaymentSheet === 'function' &&
      typeof mod.presentPaymentSheet === 'function'
    ) {
      return mod as StripeNativeModule;
    }
    return null;
  } catch {
    return null;
  }
}

export function getStripeProviderComponent(): React.ComponentType<StripeProviderProps> | null {
  try {
    // eslint-disable-next-line @typescript-eslint/no-require-imports
    return require('@stripe/stripe-react-native').StripeProvider ?? null;
  } catch {
    return null;
  }
}
