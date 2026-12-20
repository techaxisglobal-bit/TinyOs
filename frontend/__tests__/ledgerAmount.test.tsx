import { act, render } from '@testing-library/react-native';
import React from 'react';
import { StyleSheet } from 'react-native';
import { SafeAreaProvider } from 'react-native-safe-area-context';

jest.mock('expo-router', () => ({
  router: {
    back: jest.fn(),
    replace: jest.fn(),
    push: jest.fn(),
    canGoBack: jest.fn(() => false),
    canDismiss: jest.fn(() => false),
    dismissAll: jest.fn(),
  },
}));

import OwnerAnalyticsScreen from '@/app/(center)/analytics';
import ParentBillingScreen from '@/app/billing';
import DirectorBillingScreen from '@/app/director-billing';
import { DarkColors, LedgerAmount, LightColors, PaymentRipple } from '@/design-system';
import {
  formatLedgerAccessibilityLabel,
  formatLedgerCurrency,
  getBalanceDirection,
  getEntryDirection,
} from '@/lib/billing/ledger';
import { useAppStore } from '@/stores/appStore';

import { seedTestSession } from './support/testSession';

const INITIAL_METRICS = {
  frame: { x: 0, y: 0, width: 390, height: 844 },
  insets: { top: 47, left: 0, right: 0, bottom: 34 },
};

describe('Financial Ledger Direction Helper, Tokens & Shared LedgerAmount Component', () => {
  afterEach(async () => {
    await act(async () => {
      useAppStore.getState().setThemePreference('system');
      useAppStore.getState().resetSessionData();
    });
  });

  it('maps every documented entry type to debit/credit and falls back to sign for uncovered types', () => {
    const expectedDebits = ['CHARGE', 'FEE', 'LATE_FEE', 'TUITION', 'ADJUSTMENT_UP'];
    const expectedCredits = ['PAYMENT', 'DISCOUNT', 'CREDIT', 'REFUND_TO_BALANCE', 'ADJUSTMENT_DOWN'];

    for (const t of expectedDebits) {
      expect(getEntryDirection(t, -5000)).toBe('debit');
      expect(getEntryDirection(t.toLowerCase(), 5000)).toBe('debit');
    }
    for (const t of expectedCredits) {
      expect(getEntryDirection(t, 5000)).toBe('credit');
      expect(getEntryDirection(t.toLowerCase(), -5000)).toBe('credit');
    }

    // Uncovered / ambiguous DB types fall back to amount sign
    expect(getEntryDirection('refund', -2500)).toBe('credit');
    expect(getEntryDirection('proration', 1500)).toBe('debit');
    expect(getEntryDirection('adjustment', -1000)).toBe('credit');
    expect(getEntryDirection(undefined, -100)).toBe('credit');
    expect(getEntryDirection(undefined, 100)).toBe('debit');

    // Balances: > 0 owed => debit, <= 0 => credit
    expect(getBalanceDirection(165000)).toBe('debit');
    expect(getBalanceDirection(0)).toBe('credit');
    expect(getBalanceDirection(-5000)).toBe('credit');
  });

  it('formats 2-decimal signed amounts and accessible speech labels', () => {
    expect(formatLedgerCurrency(215000, 'debit')).toBe('+$2150.00');
    expect(formatLedgerCurrency(14200, 'credit')).toBe('-$142.00');
    expect(
      formatLedgerAccessibilityLabel({
        amountCents: 215000,
        direction: 'debit',
        entryType: 'charge',
      })
    ).toBe('Charge, 2150 dollars');
    expect(
      formatLedgerAccessibilityLabel({
        amountCents: 127800,
        direction: 'credit',
        entryType: 'payment',
      })
    ).toBe('Payment, 1278 dollars');
    expect(
      formatLedgerAccessibilityLabel({
        amountCents: 1255,
        direction: 'credit',
        entryType: 'discount',
      })
    ).toBe('Discount, 12 dollars and 55 cents');
  });

  it('uses distinct WCAG AA debit/credit tokens across light and dark modes on LedgerAmount', async () => {
    expect(LightColors.debit).not.toBe(DarkColors.debit);
    expect(LightColors.credit).not.toBe(DarkColors.credit);

    await act(async () => {
      useAppStore.getState().setThemePreference('light');
    });
    const lightView = await render(
      <>
        <LedgerAmount testID="debit-el" amountCents={215000} entryType="CHARGE" />
        <LedgerAmount testID="credit-el" amountCents={127800} entryType="PAYMENT" />
      </>
    );
    expect(lightView.getByTestId('debit-el').props.children).toBe('+$2150.00');
    expect(lightView.getByTestId('debit-el').props.accessibilityLabel).toBe('Charge, 2150 dollars');
    expect(StyleSheet.flatten(lightView.getByTestId('debit-el').props.style).color).toBe(
      LightColors.debit
    );
    expect(lightView.getByTestId('credit-el').props.children).toBe('-$1278.00');
    expect(lightView.getByTestId('credit-el').props.accessibilityLabel).toBe('Payment, 1278 dollars');
    expect(StyleSheet.flatten(lightView.getByTestId('credit-el').props.style).color).toBe(
      LightColors.credit
    );
    await lightView.unmount();

    await act(async () => {
      useAppStore.getState().setThemePreference('dark');
    });
    const darkView = await render(
      <>
        <LedgerAmount testID="debit-el" amountCents={215000} entryType="CHARGE" />
        <LedgerAmount testID="credit-el" amountCents={127800} entryType="PAYMENT" />
      </>
    );
    expect(StyleSheet.flatten(darkView.getByTestId('debit-el').props.style).color).toBe(
      DarkColors.debit
    );
    expect(StyleSheet.flatten(darkView.getByTestId('credit-el').props.style).color).toBe(
      DarkColors.credit
    );
    await darkView.unmount();
  });

  it('color-codes ParentBillingScreen and DirectorBillingScreen amounts and running balances in light & dark mode', async () => {
    seedTestSession('parent');
    await act(async () => {
      useAppStore.getState().setThemePreference('dark');
    });
    const parentView = await render(
      <SafeAreaProvider initialMetrics={INITIAL_METRICS}>
        <ParentBillingScreen />
      </SafeAreaProvider>
    );
    const parentBal = parentView.getByTestId('parent-balance-amount');
    expect(parentBal.props.children).toBe('$1650.00');
    expect(StyleSheet.flatten(parentBal.props.style).color).toBe(DarkColors.debit);
    expect(
      StyleSheet.flatten(parentView.getByTestId('parent-invoice-line-inv-2-1').props.style).color
    ).toBe(DarkColors.credit);
    expect(
      StyleSheet.flatten(parentView.getByTestId('parent-receipt-amount-pay-1').props.style).color
    ).toBe(DarkColors.credit);
    await parentView.unmount();

    seedTestSession('director');
    await act(async () => {
      useAppStore.getState().setThemePreference('light');
    });
    const dirView = await render(
      <SafeAreaProvider initialMetrics={INITIAL_METRICS}>
        <DirectorBillingScreen />
      </SafeAreaProvider>
    );
    expect(
      StyleSheet.flatten(dirView.getByTestId('director-collected-amount').props.style).color
    ).toBe(LightColors.credit);
    expect(
      StyleSheet.flatten(dirView.getByTestId('director-outstanding-amount').props.style).color
    ).toBe(LightColors.debit);
    expect(
      StyleSheet.flatten(dirView.getByTestId('director-ledger-amount-led-1').props.style).color
    ).toBe(LightColors.debit);
    expect(
      StyleSheet.flatten(dirView.getByTestId('director-ledger-balance-led-1').props.style).color
    ).toBe(LightColors.debit);
    expect(
      StyleSheet.flatten(dirView.getByTestId('director-ledger-amount-led-4').props.style).color
    ).toBe(LightColors.credit);
    expect(
      StyleSheet.flatten(dirView.getByTestId('director-ledger-balance-led-4').props.style).color
    ).toBe(LightColors.credit);
    await dirView.unmount();

    const analyticsView = await render(
      <SafeAreaProvider initialMetrics={INITIAL_METRICS}>
        <OwnerAnalyticsScreen />
      </SafeAreaProvider>
    );
    expect(
      StyleSheet.flatten(analyticsView.getByTestId('analytics-collected-amount').props.style).color
    ).toBe(LightColors.credit);
    await analyticsView.unmount();

    const rippleView = await render(
      <SafeAreaProvider initialMetrics={INITIAL_METRICS}>
        <PaymentRipple
          payment={{
            id: 'pay-test',
            organizationId: 'org-1',
            invoiceId: 'inv-1',
            payerUserId: 'usr-1',
            method: 'card',
            amountCents: 165000,
            status: 'succeeded',
            receiptNumber: 'RCPT-1001',
            createdAt: new Date().toISOString(),
          }}
          invoiceNumber="INV-1"
          onClose={jest.fn()}
        />
      </SafeAreaProvider>
    );
    expect(
      StyleSheet.flatten(rippleView.getByTestId('payment-ripple-amount').props.style).color
    ).toBe(LightColors.credit);
    await rippleView.unmount();
  });
});
