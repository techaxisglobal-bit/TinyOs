/**
 * Shared financial ledger direction, currency formatting, and accessibility helpers.
 * Single source of truth for classifying debit (owed/charged) vs. credit (balance-reducing) amounts.
 */

export type EntryDirection = 'debit' | 'credit';

/**
 * Explicit entry-type -> direction mapping (normalized to uppercase keys).
 *
 * Uncovered database / schema types (`refund`, `proration`, `adjustment`) are deliberately omitted
 * here rather than guessed so `getEntryDirection` falls back cleanly to the signed `amount`.
 */
export const ENTRY_TYPE_DIRECTION: Readonly<Record<string, EntryDirection>> = {
  // Debits (increase family balance owed)
  CHARGE: 'debit',
  FEE: 'debit',
  LATE_FEE: 'debit',
  TUITION: 'debit',
  ADJUSTMENT_UP: 'debit',

  // Credits (reduce family balance owed)
  PAYMENT: 'credit',
  DISCOUNT: 'credit',
  CREDIT: 'credit',
  REFUND_TO_BALANCE: 'credit',
  ADJUSTMENT_DOWN: 'credit',
} as const;

const ENTRY_TYPE_SPOKEN_LABELS: Readonly<Record<string, string>> = {
  CHARGE: 'Charge',
  FEE: 'Fee',
  LATE_FEE: 'Late fee',
  TUITION: 'Tuition',
  ADJUSTMENT_UP: 'Upward adjustment',
  PAYMENT: 'Payment',
  DISCOUNT: 'Discount',
  CREDIT: 'Credit',
  REFUND_TO_BALANCE: 'Refund to balance',
  ADJUSTMENT_DOWN: 'Downward adjustment',
  REFUND: 'Refund',
  PRORATION: 'Proration',
  ADJUSTMENT: 'Adjustment',
};

/**
 * Determines whether a financial entry is a `debit` (red) or `credit` (green).
 * Uses the explicit `ENTRY_TYPE_DIRECTION` table first and falls back to `amount` sign
 * (`amount < 0` => credit, `amount >= 0` => debit) when the type is missing or unknown.
 */
export function getEntryDirection(entryType?: string | null, amount = 0): EntryDirection {
  const normalizedType = entryType?.trim().toUpperCase();
  if (normalizedType && Object.prototype.hasOwnProperty.call(ENTRY_TYPE_DIRECTION, normalizedType)) {
    return ENTRY_TYPE_DIRECTION[normalizedType];
  }
  return amount < 0 ? 'credit' : 'debit';
}

/**
 * Determines direction for a running balance or total owed:
 * positive balance owed (> 0) is `debit` (red); zero or credit balance (<= 0) is `credit` (green).
 */
export function getBalanceDirection(balanceCents: number): EntryDirection {
  return balanceCents > 0 ? 'debit' : 'credit';
}

/** Formats cents with two decimals and +/- prefix aligned with entry direction. */
export function formatLedgerCurrency(
  amountCents: number,
  direction: EntryDirection,
  options?: { showSign?: boolean }
): string {
  const showSign = options?.showSign ?? true;
  const absDollars = (Math.abs(amountCents) / 100).toFixed(2);
  if (!showSign) {
    return amountCents < 0 ? `-$${absDollars}` : `$${absDollars}`;
  }
  const sign = direction === 'credit' ? '-' : '+';
  return `${sign}$${absDollars}`;
}

/** Infers known line-item type for invoice breakdowns when not persisted as a structured column. */
export function inferLineItemEntryType(label: string): string | undefined {
  const lower = label.toLowerCase();
  if (lower.includes('late fee')) return 'LATE_FEE';
  if (lower.includes('fee')) return 'FEE';
  if (lower.includes('discount')) return 'DISCOUNT';
  if (lower.includes('credit')) return 'CREDIT';
  if (lower.includes('refund')) return 'REFUND_TO_BALANCE';
  if (lower.includes('tuition')) return 'TUITION';
  return undefined;
}

/** Formats a clear screen-reader string, e.g. "Charge, 2150 dollars" or "Payment, 1278 dollars". */
export function formatLedgerAccessibilityLabel(params: {
  amountCents: number;
  direction: EntryDirection;
  entryType?: string | null;
  accessibilityPrefix?: string;
}): string {
  const { amountCents, direction, entryType, accessibilityPrefix } = params;
  const normalizedType = entryType?.trim().toUpperCase() ?? '';
  const spokenPrefix =
    accessibilityPrefix?.trim() ||
    (normalizedType ? ENTRY_TYPE_SPOKEN_LABELS[normalizedType] : undefined) ||
    (direction === 'debit' ? 'Charge' : 'Credit');

  const absCents = Math.round(Math.abs(amountCents));
  const dollars = Math.floor(absCents / 100);
  const cents = absCents % 100;
  const dollarUnit = dollars === 1 ? 'dollar' : 'dollars';
  const centUnit = cents === 1 ? 'cent' : 'cents';
  const moneyText =
    cents > 0 ? `${dollars} ${dollarUnit} and ${cents} ${centUnit}` : `${dollars} ${dollarUnit}`;

  return `${spokenPrefix}, ${moneyText}`;
}
