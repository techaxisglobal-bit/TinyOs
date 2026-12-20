import React from 'react';
import { StyleSheet, Text, type StyleProp, type TextStyle } from 'react-native';

import {
  formatLedgerAccessibilityLabel,
  formatLedgerCurrency,
  getBalanceDirection,
  getEntryDirection,
} from '@/lib/billing/ledger';

import { useTheme } from '../theme/useTheme';

export interface LedgerAmountProps {
  /** Amount in integer cents (e.g., 215000 = $2150.00). */
  amountCents: number;
  /** Transaction entry type (CHARGE, FEE, LATE_FEE, TUITION, ADJUSTMENT_UP, PAYMENT, DISCOUNT, CREDIT, REFUND_TO_BALANCE, ADJUSTMENT_DOWN). */
  entryType?: string | null;
  /**
   * Controls semantic coloring:
   * - `'entry'`: uses `entryType` first, falling back to amount sign (`+/-` sign shown by default).
   * - `'balance'`: positive balance owed is red (`colors.debit`), zero or credit balance (`<= 0`) is green (`colors.credit`).
   * - `'collected'`: settled/collected totals rendered in green (`colors.credit`).
   */
  kind?: 'entry' | 'balance' | 'collected';
  /** Controls whether `+` is prefixed on debits and `-` on credits (defaults to `true` for `'entry'`, `false` otherwise). */
  showSign?: boolean;
  /** Optional prefix label for screen readers (e.g. `"Balance owed"` or `"Collected MTD"`). */
  accessibilityPrefix?: string;
  style?: StyleProp<TextStyle>;
  testID?: string;
  numberOfLines?: number;
}

/**
 * Shared accessible currency display that consistently colors debits red and credits green
 * using theme tokens (`colors.debit` / `colors.credit`), tabular numerals, signs, and TalkBack/VoiceOver labels.
 */
export function LedgerAmount({
  amountCents,
  entryType,
  kind = 'entry',
  showSign,
  accessibilityPrefix,
  style,
  testID,
  numberOfLines,
}: LedgerAmountProps) {
  const { colors } = useTheme();

  const direction =
    kind === 'balance'
      ? getBalanceDirection(amountCents)
      : kind === 'collected'
        ? 'credit'
        : getEntryDirection(entryType, amountCents);

  const effectiveShowSign = showSign ?? kind === 'entry';
  const formattedText = formatLedgerCurrency(amountCents, direction, {
    showSign: effectiveShowSign,
  });

  const defaultPrefix =
    kind === 'balance'
      ? amountCents > 0
        ? 'Balance owed'
        : amountCents < 0
          ? 'Credit balance'
          : 'Zero balance'
      : kind === 'collected'
        ? 'Collected'
        : undefined;

  const spokenLabel = formatLedgerAccessibilityLabel({
    amountCents,
    direction,
    entryType,
    accessibilityPrefix: accessibilityPrefix ?? defaultPrefix,
  });

  return (
    <Text
      testID={testID}
      numberOfLines={numberOfLines}
      accessibilityLabel={spokenLabel}
      style={[
        styles.base,
        style,
        { color: direction === 'debit' ? colors.debit : colors.credit },
      ]}
    >
      {formattedText}
    </Text>
  );
}

const styles = StyleSheet.create({
  base: {
    fontVariant: ['tabular-nums'],
  },
});
