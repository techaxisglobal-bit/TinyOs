import { act, render } from '@testing-library/react-native';
import React from 'react';
import { Text } from 'react-native';

import { GlassCard } from '@/design-system';
import {
  getNotificationPermissionStatus,
  registerForPushNotificationsAsync,
  sendTestNotificationAsync,
} from '@/lib/notifications';
import { presentTuitionPaymentSheet } from '@/lib/stripePayment';
import { useAppStore } from '@/stores/appStore';

describe('iOS Readiness & Accessibility', () => {
  it('supports reducedBlur toggle for older iPhones and Reduce Transparency fallback', async () => {
    await act(async () => {
      useAppStore.getState().setReducedBlur(true);
    });
    expect(useAppStore.getState().reducedBlur).toBe(true);

    const { getByText, unmount } = await render(
      <GlassCard>
        <Text>Reduced Blur Glass</Text>
      </GlassCard>
    );
    expect(getByText('Reduced Blur Glass')).toBeTruthy();

    await act(async () => {
      unmount();
      useAppStore.getState().setReducedBlur(false);
    });
    expect(useAppStore.getState().reducedBlur).toBe(false);
  });

  it('registers notification permission and schedules a test alert cleanly', async () => {
    const status = await getNotificationPermissionStatus();
    expect(status).toBe('granted');

    const reg = await registerForPushNotificationsAsync('usr-test');
    expect(reg.status).toBe('granted');

    const testRes = await sendTestNotificationAsync({ userId: 'usr-test' });
    expect(testRes.ok).toBe(true);
    expect(testRes.mode).toBe('local');
  });

  it('falls back gracefully when Stripe native sheet is not linked in test/Expo Go', async () => {
    const res = await presentTuitionPaymentSheet(
      {
        paymentIntent: 'pi_test_secret',
        ephemeralKey: 'ek_test',
        customer: 'cus_test',
      },
      'card'
    );
    expect(res.status).toBe('unavailable');
  });
});
