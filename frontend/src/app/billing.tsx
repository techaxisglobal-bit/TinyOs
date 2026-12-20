import { CreditCard, Landmark, Receipt } from 'lucide-react-native';
import React, { useMemo, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Alert, Platform, StyleSheet, Switch, Text, View } from 'react-native';

import { ScreenSectionShell } from '@/components/ScreenShell';
import {
  EmptyState,
  FontFamilies,
  GlassButton,
  GlassCard,
  LedgerAmount,
  PaymentRipple,
  Radii,
  useTheme,
} from '@/design-system';
import { canAccessInvoice } from '@/lib/auth/rbac';
import { inferLineItemEntryType } from '@/lib/billing/ledger';
import { presentTuitionPaymentSheet } from '@/lib/stripePayment';
import { isSupabaseConfigured, supabase } from '@/lib/supabase';
import type { Invoice, Payment, PaymentMethod } from '@/lib/types/domain';
import { useAppStore } from '@/stores/appStore';

type BillingSectionItem =
  | { kind: 'invoice'; id: string; invoice: Invoice }
  | { kind: 'payment'; id: string; payment: Payment };

type BillingSection = {
  title: string;
  data: BillingSectionItem[];
};

export default function ParentBillingScreen() {
  const { t } = useTranslation();
  const { colors } = useTheme();

  const currentUser = useAppStore((s) => s.currentUser);
  const invoices = useAppStore((s) => s.invoices);
  const children = useAppStore((s) => s.children);
  const payments = useAppStore((s) => s.payments);
  const toggleInvoiceAutopay = useAppStore((s) => s.toggleInvoiceAutopay);
  const payInvoice = useAppStore((s) => s.payInvoice);

  const [lastPayment, setLastPayment] = useState<{ payment: Payment; invoiceNumber: string } | null>(null);
  const [payingId, setPayingId] = useState<string | null>(null);

  const myInvoices = useMemo(
    () => invoices.filter((i) => canAccessInvoice(currentUser, i)),
    [invoices, currentUser]
  );

  const myPayments = useMemo(() => {
    const allowedInvoiceIds = new Set(myInvoices.map((i) => i.id));
    return payments.filter(
      (p) => p.payerUserId === currentUser?.id || allowedInvoiceIds.has(p.invoiceId)
    );
  }, [payments, myInvoices, currentUser?.id]);

  const totalOpenCents = myInvoices
    .filter((i) => i.status === 'open' || i.status === 'overdue')
    .reduce((sum, i) => sum + i.totalCents, 0);

  const handlePay = async (invoiceId: string, invoiceNumber: string, method: PaymentMethod) => {
    const target = myInvoices.find((i) => i.id === invoiceId);
    if (!target || !canAccessInvoice(currentUser, target)) {
      Alert.alert('Access Denied', 'This invoice does not belong to your account.');
      return;
    }
    setPayingId(invoiceId);
    try {
      if (isSupabaseConfigured) {
        const { data, error } = await supabase.functions.invoke('stripe-payment-sheet', {
          body: { invoiceId, method: method === 'ach' ? 'ach' : 'card' },
        });
        if (error) {
          Alert.alert('Payment Setup Error', error.message ?? 'Could not reach payment service.');
          return;
        }
        if (data?.paymentIntent && data?.ephemeralKey && data?.customer) {
          const sheetRes = await presentTuitionPaymentSheet(data, method);
          if (sheetRes.status === 'canceled') return;
          if (sheetRes.status === 'error') {
            Alert.alert('Payment Failed', sheetRes.message ?? 'Please try another payment method.');
            return;
          }
        }
      }
      const pmt = payInvoice(invoiceId, method);
      if (pmt) {
        setLastPayment({ payment: pmt, invoiceNumber });
      }
    } finally {
      setPayingId(null);
    }
  };

  const sections = useMemo<BillingSection[]>(() => {
    const result: BillingSection[] = [];
    if (myInvoices.length > 0) {
      result.push({
        title: t('billing.invoices'),
        data: myInvoices.map((invoice) => ({ kind: 'invoice', id: invoice.id, invoice })),
      });
    }
    if (myPayments.length > 0) {
      result.push({
        title: 'Recent Receipts',
        data: myPayments.map((payment) => ({ kind: 'payment', id: payment.id, payment })),
      });
    }
    return result;
  }, [myInvoices, myPayments, t]);

  const listHeader = (
    <GlassCard elevated radius={Radii.cardLarge}>
      <Text style={[styles.balanceLabel, { color: colors.textSecondary }]}>
        {t('billing.balanceDue')}
      </Text>
      <LedgerAmount
        testID="parent-balance-amount"
        amountCents={totalOpenCents}
        kind="balance"
        accessibilityPrefix={totalOpenCents > 0 ? 'Current balance owed' : undefined}
        style={styles.balanceNumeral}
      />
      <Text style={[styles.balanceHint, { color: colors.textMuted }]}>
        {totalOpenCents > 0
          ? Platform.OS === 'ios'
            ? 'Stripe Connect · Apple Pay, Card & ACH for childcare tuition'
            : 'Stripe Connect · Card & ACH protected'
          : t('billing.allCaughtUp')}
      </Text>
    </GlassCard>
  );

  return (
    <ScreenSectionShell<BillingSectionItem, BillingSection>
      title={t('tabs.billing')}
      subtitle="Sunnybrook Tuition"
      showBack
      backFallback="/(parent)/today"
      sections={sections}
      keyExtractor={(item) => `${item.kind}-${item.id}`}
      listHeader={listHeader}
      renderSectionHeader={({ section }) => (
        <Text style={[styles.sectionTitle, { color: colors.textPrimary }]}>{section.title}</Text>
      )}
      ListEmptyComponent={
        <EmptyState
          variant="empty"
          title="No tuition statements yet"
          subtitle="Upcoming invoices and payment receipts appear cleanly here."
        />
      }
      renderItem={({ item }) => {
        if (item.kind === 'payment') {
          const p = item.payment;
          return (
            <GlassCard>
              <View style={styles.receiptRow}>
                <Receipt size={18} color={colors.credit} />
                <View style={styles.flex}>
                  <Text style={[styles.invNum, { color: colors.textPrimary }]}>{p.receiptNumber}</Text>
                  <Text style={[styles.invDue, { color: colors.textMuted }]}>
                    {p.method.toUpperCase()} · {new Date(p.createdAt).toLocaleDateString()}
                  </Text>
                </View>
                <LedgerAmount
                  testID={`parent-receipt-amount-${p.id}`}
                  amountCents={p.amountCents}
                  entryType="payment"
                  style={styles.totalVal}
                />
              </View>
            </GlassCard>
          );
        }

        const inv = item.invoice;
        const child = children.find((c) => c.id === inv.childId);
        const isPaid = inv.status === 'paid';
        const statusBg = isPaid
          ? colors.surfaceSuccess
          : inv.status === 'overdue'
            ? colors.surfaceTintedBlush
            : colors.surfaceWarning;
        const statusColor = isPaid
          ? colors.credit
          : inv.status === 'overdue'
            ? colors.debit
            : colors.statusWarning;

        return (
          <GlassCard style={styles.invoiceCard}>
            <View style={styles.invHeader}>
              <View style={styles.flex}>
                <Text style={[styles.invNum, { color: colors.textPrimary }]}>
                  {inv.invoiceNumber} · {child?.firstName}
                </Text>
                <Text style={[styles.invDue, { color: colors.textMuted }]}>
                  Due {inv.dueDate}
                </Text>
              </View>
              <View style={[styles.statusBadge, { backgroundColor: statusBg }]}>
                <Text style={[styles.statusText, { color: statusColor }]}>
                  {t(`billing.${inv.status}`)}
                </Text>
              </View>
            </View>

            {inv.lineItems.map((line, idx) => (
              <View key={idx} style={styles.lineRow}>
                <Text style={[styles.lineLabel, { color: colors.textSecondary }]}>
                  {line.label}
                </Text>
                <LedgerAmount
                  testID={`parent-invoice-line-${inv.id}-${idx}`}
                  amountCents={line.amountCents}
                  entryType={inferLineItemEntryType(line.label)}
                  style={styles.lineAmt}
                />
              </View>
            ))}

            <View style={[styles.totalRow, { borderTopColor: colors.divider }]}>
              <Text style={[styles.totalLabel, { color: colors.textPrimary }]}>Total</Text>
              <LedgerAmount
                testID={`parent-invoice-total-${inv.id}`}
                amountCents={inv.totalCents}
                kind={isPaid ? 'collected' : 'balance'}
                showSign={false}
                accessibilityPrefix={isPaid ? 'Paid invoice total' : 'Invoice balance owed'}
                style={styles.totalVal}
              />
            </View>

            <View style={styles.autopayRow}>
              <View style={styles.flex}>
                <Text style={[styles.autopayTitle, { color: colors.textPrimary }]}>
                  {t('billing.autopay')}
                </Text>
                <Text style={[styles.autopayDesc, { color: colors.textMuted }]}>
                  {t('billing.autopayDesc')}
                </Text>
              </View>
              <Switch
                value={inv.autopayEnabled}
                trackColor={{ true: colors.switchTrackTrue, false: colors.switchTrackFalse }}
                thumbColor={colors.textOnViolet}
                onValueChange={() => toggleInvoiceAutopay(inv.id)}
              />
            </View>

            {!isPaid ? (
              <View style={styles.payBtnRow}>
                <GlassButton
                  testID="billing-pay-card-btn"
                  label={
                    Platform.OS === 'ios'
                      ? `${t('billing.payWithCard')} / Apple Pay`
                      : t('billing.payWithCard')
                  }
                  loading={payingId === inv.id}
                  icon={<CreditCard size={15} color={colors.textOnViolet} />}
                  onPress={() => handlePay(inv.id, inv.invoiceNumber, 'card')}
                  style={styles.payBtnMain}
                />
                <GlassButton
                  label="ACH"
                  variant="aqua"
                  loading={payingId === inv.id}
                  icon={<Landmark size={15} color={colors.textOnViolet} />}
                  onPress={() => handlePay(inv.id, inv.invoiceNumber, 'ach')}
                  style={styles.payBtnAch}
                />
              </View>
            ) : null}
          </GlassCard>
        );
      }}
      overlayChildren={
        <PaymentRipple
          payment={lastPayment?.payment ?? null}
          invoiceNumber={lastPayment?.invoiceNumber}
          onClose={() => setLastPayment(null)}
        />
      }
    />
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  balanceLabel: { fontFamily: FontFamilies.semibold, fontSize: 13 },
  balanceNumeral: {
    fontFamily: FontFamilies.extrabold,
    fontSize: 40,
    fontVariant: ['tabular-nums'],
    marginTop: 4,
  },
  balanceHint: { fontFamily: FontFamilies.medium, fontSize: 12, marginTop: 4 },
  sectionTitle: { fontFamily: FontFamilies.bold, fontSize: 16, marginTop: 4 },
  invoiceCard: { gap: 10 },
  invHeader: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 8 },
  invNum: { fontFamily: FontFamilies.bold, fontSize: 15 },
  invDue: { fontFamily: FontFamilies.regular, fontSize: 12 },
  statusBadge: { paddingHorizontal: 10, paddingVertical: 4, borderRadius: Radii.pill },
  statusText: { fontFamily: FontFamilies.bold, fontSize: 11, textTransform: 'uppercase' },
  lineRow: { flexDirection: 'row', justifyContent: 'space-between', gap: 10, marginTop: 4 },
  lineLabel: { flex: 1, fontFamily: FontFamilies.regular, fontSize: 13 },
  lineAmt: { fontFamily: FontFamilies.semibold, fontSize: 13, fontVariant: ['tabular-nums'] },
  totalRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    paddingTop: 8,
    marginTop: 4,
    borderTopWidth: 1,
  },
  totalLabel: { fontFamily: FontFamilies.bold, fontSize: 15 },
  totalVal: { fontFamily: FontFamilies.extrabold, fontSize: 16, fontVariant: ['tabular-nums'] },
  autopayRow: { flexDirection: 'row', alignItems: 'center', gap: 10, marginTop: 4 },
  autopayTitle: { fontFamily: FontFamilies.semibold, fontSize: 13 },
  autopayDesc: { fontFamily: FontFamilies.regular, fontSize: 12 },
  payBtnRow: { flexDirection: 'row', flexWrap: 'wrap', gap: 10, marginTop: 6 },
  payBtnMain: { flexGrow: 2, minWidth: 160 },
  payBtnAch: { flexGrow: 1, minWidth: 96 },
  receiptRow: { flexDirection: 'row', alignItems: 'center', gap: 10 },
});
