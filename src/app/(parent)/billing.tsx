import { CreditCard, Landmark, Receipt } from 'lucide-react-native';
import React, { useMemo, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { RefreshControl, SectionList, StyleSheet, Switch, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { ScreenShellHeader } from '@/components/ScreenShell';
import {
  Accents,
  EmptyState,
  FontFamilies,
  GlassButton,
  GlassCard,
  PaymentRipple,
  Radii,
  useTinyTheme,
} from '@/design-system';
import { usePullToRefresh } from '@/lib/hooks/usePullToRefresh';
import {
  getVerticalBounceProps,
  useTabBarClearance,
  VERTICAL_SCROLL_PROPS,
} from '@/lib/scrollDefaults';
import { isSupabaseConfigured, supabase } from '@/lib/supabase';
import type { Invoice, Payment, PaymentMethod } from '@/lib/types/domain';
import { useAppStore } from '@/stores/appStore';

type ParentBillingRow =
  | { kind: 'invoice'; id: string; invoice: Invoice }
  | { kind: 'payment'; id: string; payment: Payment };

interface ParentBillingSection {
  key: 'invoices' | 'receipts';
  title: string;
  data: ParentBillingRow[];
}

export default function ParentBillingScreen() {
  const { t } = useTranslation();
  const { tokens } = useTinyTheme();
  const insets = useSafeAreaInsets();
  const tabClearance = useTabBarClearance();
  const { refreshing, onRefresh } = usePullToRefresh();

  const currentUser = useAppStore((s) => s.currentUser);
  const invoices = useAppStore((s) => s.invoices);
  const children = useAppStore((s) => s.children);
  const payments = useAppStore((s) => s.payments);
  const toggleInvoiceAutopay = useAppStore((s) => s.toggleInvoiceAutopay);
  const payInvoice = useAppStore((s) => s.payInvoice);

  const [lastPayment, setLastPayment] = useState<{ payment: Payment; invoiceNumber: string } | null>(null);
  const [payingId, setPayingId] = useState<string | null>(null);

  const myInvoices = useMemo(
    () =>
      invoices.filter(
        (i) =>
          i.guardianUserId === currentUser?.id ||
          i.guardianUserId === 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaa5'
      ),
    [invoices, currentUser?.id]
  );

  const totalOpenCents = myInvoices
    .filter((i) => i.status === 'open' || i.status === 'overdue')
    .reduce((sum, i) => sum + i.totalCents, 0);

  const sections = useMemo<ParentBillingSection[]>(
    () => [
      {
        key: 'invoices',
        title: t('billing.invoices'),
        data: myInvoices.map((invoice) => ({ kind: 'invoice', id: invoice.id, invoice })),
      },
      {
        key: 'receipts',
        title: 'Recent Receipts',
        data: payments.map((payment) => ({ kind: 'payment', id: payment.id, payment })),
      },
    ],
    [myInvoices, payments, t]
  );

  const handlePay = async (invoiceId: string, invoiceNumber: string, method: PaymentMethod) => {
    setPayingId(invoiceId);
    try {
      if (isSupabaseConfigured) {
        await supabase.functions.invoke('stripe-payment-sheet', {
          body: { invoiceId, method: method === 'ach' ? 'ach' : 'card' },
        });
      }
      const pmt = payInvoice(invoiceId, method);
      if (pmt) {
        setLastPayment({ payment: pmt, invoiceNumber });
      }
    } finally {
      setPayingId(null);
    }
  };

  return (
    <View style={styles.flex}>
      <SectionList<ParentBillingRow, ParentBillingSection>
        {...VERTICAL_SCROLL_PROPS}
        {...getVerticalBounceProps(true)}
        sections={sections}
        keyExtractor={(item) => item.id}
        stickySectionHeadersEnabled={false}
        style={styles.flex}
        refreshControl={
          <RefreshControl
            refreshing={refreshing}
            onRefresh={onRefresh}
            tintColor={Accents.coral}
            colors={[Accents.coral, Accents.aqua]}
          />
        }
        contentContainerStyle={[
          styles.scrollContent,
          {
            paddingTop: insets.top + 8,
            paddingBottom: tabClearance,
          },
        ]}
        ListHeaderComponent={
          <View style={styles.headerBlock}>
            <ScreenShellHeader title={t('tabs.billing')} subtitle="Sunnybrook Tuition" />
            <GlassCard elevated radius={Radii.cardLarge}>
              <Text style={[styles.balanceLabel, { color: tokens.textSecondary }]}>
                {t('billing.balanceDue')}
              </Text>
              <Text
                style={[
                  styles.balanceNumeral,
                  { color: totalOpenCents > 0 ? tokens.textPrimary : Accents.mint },
                ]}
              >
                ${(totalOpenCents / 100).toFixed(2)}
              </Text>
              <Text style={[styles.balanceHint, { color: tokens.textMuted }]}>
                {totalOpenCents > 0
                  ? 'Stripe Connect · Card & ACH protected'
                  : t('billing.allCaughtUp')}
              </Text>
            </GlassCard>
          </View>
        }
        renderSectionHeader={({ section }) => (
          <Text style={[styles.sectionTitle, { color: tokens.textPrimary }]}>{section.title}</Text>
        )}
        renderItem={({ item }) => {
          if (item.kind === 'invoice') {
            const inv = item.invoice;
            const child = children.find((c) => c.id === inv.childId);
            const isPaid = inv.status === 'paid';
            const statusColor = isPaid
              ? Accents.mint
              : inv.status === 'overdue'
                ? Accents.danger
                : Accents.coral;

            return (
              <GlassCard style={styles.invoiceCard}>
                <View style={styles.invHeader}>
                  <View style={styles.flex}>
                    <Text style={[styles.invNum, { color: tokens.textPrimary }]}>
                      {inv.invoiceNumber} · {child?.firstName}
                    </Text>
                    <Text style={[styles.invDue, { color: tokens.textMuted }]}>
                      Due {inv.dueDate}
                    </Text>
                  </View>
                  <View style={[styles.statusBadge, { backgroundColor: `${statusColor}22` }]}>
                    <Text style={[styles.statusText, { color: statusColor }]}>
                      {t(`billing.${inv.status}`)}
                    </Text>
                  </View>
                </View>

                {inv.lineItems.map((line, idx) => (
                  <View key={idx} style={styles.lineRow}>
                    <Text style={[styles.lineLabel, { color: tokens.textSecondary }]}>
                      {line.label}
                    </Text>
                    <Text style={[styles.lineAmt, { color: tokens.textPrimary }]}>
                      {line.amountCents < 0 ? '-' : ''}${(Math.abs(line.amountCents) / 100).toFixed(2)}
                    </Text>
                  </View>
                ))}

                <View style={styles.totalRow}>
                  <Text style={[styles.totalLabel, { color: tokens.textPrimary }]}>Total</Text>
                  <Text style={[styles.totalVal, { color: tokens.textPrimary }]}>
                    ${(inv.totalCents / 100).toFixed(2)}
                  </Text>
                </View>

                <View style={styles.autopayRow}>
                  <View style={styles.flex}>
                    <Text style={[styles.autopayTitle, { color: tokens.textPrimary }]}>
                      {t('billing.autopay')}
                    </Text>
                    <Text style={[styles.autopayDesc, { color: tokens.textMuted }]}>
                      {t('billing.autopayDesc')}
                    </Text>
                  </View>
                  <Switch
                    value={inv.autopayEnabled}
                    onValueChange={() => toggleInvoiceAutopay(inv.id)}
                  />
                </View>

                {!isPaid ? (
                  <View style={styles.payBtnRow}>
                    <GlassButton
                      label={t('billing.payWithCard')}
                      loading={payingId === inv.id}
                      icon={<CreditCard size={15} color="#FFF" />}
                      onPress={() => handlePay(inv.id, inv.invoiceNumber, 'card')}
                      style={styles.flex}
                    />
                    <GlassButton
                      label="ACH"
                      variant="aqua"
                      loading={payingId === inv.id}
                      icon={<Landmark size={15} color="#FFF" />}
                      onPress={() => handlePay(inv.id, inv.invoiceNumber, 'ach')}
                    />
                  </View>
                ) : null}
              </GlassCard>
            );
          }

          const { payment: p } = item;
          return (
            <GlassCard>
              <View style={styles.receiptRow}>
                <Receipt size={18} color={Accents.mint} />
                <View style={styles.flex}>
                  <Text style={[styles.invNum, { color: tokens.textPrimary }]}>{p.receiptNumber}</Text>
                  <Text style={[styles.invDue, { color: tokens.textMuted }]}>
                    {p.method.toUpperCase()} · {new Date(p.createdAt).toLocaleDateString()}
                  </Text>
                </View>
                <Text style={[styles.totalVal, { color: Accents.mint }]}>
                  ${(p.amountCents / 100).toFixed(2)}
                </Text>
              </View>
            </GlassCard>
          );
        }}
        ListEmptyComponent={
          <EmptyState title="No billing records yet" subtitle="Tuition invoices and receipts will show here." />
        }
      />

      <PaymentRipple
        payment={lastPayment?.payment ?? null}
        invoiceNumber={lastPayment?.invoiceNumber}
        onClose={() => setLastPayment(null)}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  scrollContent: { paddingHorizontal: 18, gap: 14 },
  headerBlock: { gap: 14 },
  balanceLabel: {
    fontFamily: FontFamilies.semibold,
    fontSize: 13,
  },
  balanceNumeral: {
    fontFamily: FontFamilies.extrabold,
    fontSize: 40,
    fontVariant: ['tabular-nums'],
    marginTop: 4,
  },
  balanceHint: {
    fontFamily: FontFamilies.medium,
    fontSize: 12,
    marginTop: 4,
  },
  sectionTitle: {
    fontFamily: FontFamilies.bold,
    fontSize: 16,
    marginTop: 4,
  },
  invoiceCard: {
    gap: 10,
  },
  invHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 8,
  },
  invNum: {
    fontFamily: FontFamilies.bold,
    fontSize: 15,
  },
  invDue: {
    fontFamily: FontFamilies.regular,
    fontSize: 12,
  },
  statusBadge: {
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderRadius: Radii.pill,
  },
  statusText: {
    fontFamily: FontFamilies.bold,
    fontSize: 11,
    textTransform: 'uppercase',
  },
  lineRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    gap: 10,
    marginTop: 4,
  },
  lineLabel: {
    flex: 1,
    fontFamily: FontFamilies.regular,
    fontSize: 13,
  },
  lineAmt: {
    fontFamily: FontFamilies.semibold,
    fontSize: 13,
    fontVariant: ['tabular-nums'],
  },
  totalRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    paddingTop: 8,
    marginTop: 4,
    borderTopWidth: 1,
    borderTopColor: 'rgba(148, 163, 184, 0.2)',
  },
  totalLabel: {
    fontFamily: FontFamilies.bold,
    fontSize: 15,
  },
  totalVal: {
    fontFamily: FontFamilies.extrabold,
    fontSize: 16,
    fontVariant: ['tabular-nums'],
  },
  autopayRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    marginTop: 4,
  },
  autopayTitle: {
    fontFamily: FontFamilies.semibold,
    fontSize: 13,
  },
  autopayDesc: {
    fontFamily: FontFamilies.regular,
    fontSize: 12,
  },
  payBtnRow: {
    flexDirection: 'row',
    gap: 10,
    marginTop: 6,
  },
  receiptRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
  },
});
