import type React from 'react';

export type StripeNativeModule = {
  initPaymentSheet: (
    params: Record<string, unknown>
  ) => Promise<{ error?: { code?: string; message?: string } }>;
  presentPaymentSheet: () => Promise<{ error?: { code?: string; message?: string } }>;
};

export type StripeProviderProps = {
  publishableKey: string;
  merchantIdentifier?: string;
  urlScheme?: string;
  children: React.ReactElement | React.ReactElement[];
};

/** Web / SSR fallback: Stripe native SDK is unavailable in browser bundles. */
export function getStripeModule(): StripeNativeModule | null {
  return null;
}

/** Web / SSR fallback: avoids importing `@stripe/stripe-react-native` on web. */
export function getStripeProviderComponent(): React.ComponentType<StripeProviderProps> | null {
  return null;
}
