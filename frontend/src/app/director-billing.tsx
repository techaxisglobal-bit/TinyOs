import { Banknote, BookOpenCheck, Plus } from 'lucide-react-native';
import React, { useMemo, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { StyleSheet, Text, View } from 'react-native';

import { KeyboardModal } from '@/components/KeyboardModal';
import { ScreenSectionShell } from '@/components/ScreenShell';
import {
  EmptyState,
  FontFamilies,
  GlassButton,
  GlassCard,
  GlassInput,
  type GlassInputHandle,
  PaymentRipple,
  useTheme,
} from '@/design-system';
import type { Invoice, LedgerEntry, Payment } from '@/lib/types/domain';
import { useAppStore } from '@/stores/appStore';

type DirectorFinanceItem =
  | { kind: 'invoice'; id: string; invoice: Invoice }
  | { kind: 'ledger'; id: string; entry: LedgerEntry };

type DirectorFinanceSection = {
  kind: 'invoices' | 'ledger';
  title: string;
  data: DirectorFinanceItem[];
};

export default function DirectorBillingScreen() {
  const { t } = useTranslation();
  const { colors } = useTheme();

  const feePlans = useAppStore((s) => s.feePlans);
  const invoices = useAppStore((s) => s.invoices);
  const children = useAppStore((s) => s.children);
  const ledger = useAppStore((s) => s.ledger);
  const payInvoice = useAppStore((s) => s.payInvoice);
  const createInvoice = useAppStore((s) => s.createInvoice);

  const [invModalOpen, setInvModalOpen] = useState(false);
  const [discountDollars, setDiscountDollars] = useState('0');
  const [prorationDollars, setProrationDollars] = useState('0');
  const [lastPayment, setLastPayment] = useState<{ payment: Payment; invoiceNumber: string } | null>(null);
  const discountRef = useRef<GlassInputHandle>(null);
  const prorationRef = useRef<GlassInputHandle>(null);

  const collectedCents = invoices
    .filter((i) => i.status === 'paid')
    .reduce((sum, i) => sum + i.totalCents, 0);
  const outstandingCents = invoices
    .filter((i) => i.status === 'open' || i.status === 'overdue')
    .reduce((sum, i) => sum + i.totalCents, 0);
  const overdueCount = invoices.filter((i) => i.status === 'overdue').length;

  const handleGenerate = () => {
    const child = children[0];
    const plan = feePlans[0];
    if (!child || !plan) return;
    createInvoice({
      childId: child.id,
      feePlanId: plan.id,
      discountCents: Math.max(0, Math.round(Number(discountDollars || 0) * 100)),
      prorationCents: Math.round(Number(prorationDollars || 0) * 100),
      dueDate: '2026-12-20',
    });
    setInvModalOpen(false);
  };

  const sections = useMemo<DirectorFinanceSection[]>(() => {
    const list: DirectorFinanceSection[] = [];
    if (invoices.length > 0) {
      list.push({
        kind: 'invoices',
        title: t('billing.invoices'),
        data: invoices.map((invoice) => ({ kind: 'invoice', id: invoice.id, invoice })),
      });
    }
    if (ledger.length > 0) {
      list.push({
        kind: 'ledger',
        title: t('director.appendOnlyLedger'),
        data: ledger.slice(0, 12).map((entry) => ({ kind: 'ledger', id: entry.id, entry })),
      });
    }
    return list;
  }, [invoices, ledger, t]);

  const listHeader = (
    <View style={styles.headerBlock}>
      {/* KPI Cards */}
      <View style={styles.kpiRow}>
        <GlassCard elevated style={styles.flex}>
          <Text style={[styles.kpiLabel, { color: colors.textSecondary }]}>
            {t('director.collectedMtd')}
          </Text>
          <Text style={[styles.kpiVal, { color: colors.statusSuccess }]}>
            ${(collectedCents / 100).toFixed(0)}
          </Text>
        </GlassCard>
        <GlassCard elevated style={styles.flex}>
          <Text style={[styles.kpiLabel, { color: colors.textSecondary }]}>
            {t('director.outstanding')}
          </Text>
          <Text style={[styles.kpiVal, { color: colors.brandPinkText }]}>
            ${(outstandingCents / 100).toFixed(0)}
          </Text>
          <Text style={[styles.kpiSub, { color: colors.statusDanger }]}>
            {t('director.overdueCount', { count: overdueCount })}
          </Text>
        </GlassCard>
      </View>

      <GlassButton
        label={t('director.generateInvoice')}
        icon={<Plus size={16} color={colors.textOnViolet} />}
        onPress={() => setInvModalOpen(true)}
      />
    </View>
  );

  return (
    <ScreenSectionShell<DirectorFinanceItem, DirectorFinanceSection>
      title={t('director.financeTitle')}
      subtitle="Stripe Connect · Append-Only Ledger"
      showBack
      backFallback="/(center)/pulse"
      sections={sections}
      keyExtractor={(item) => `${item.kind}-${item.id}`}
      listHeader={listHeader}
      ListEmptyComponent={
        <EmptyState
          variant="empty"
          title="No invoices or ledger entries yet"
          subtitle="Create a tuition invoice above to initialize center ledger records."
        />
      }
      renderSectionHeader={({ section }) =>
        section.kind === 'ledger' ? (
          <View style={styles.ledgerHeader}>
            <BookOpenCheck size={16} color={colors.brandPrimaryText} />
            <Text style={[styles.sectionTitle, { color: colors.textPrimary }]}>
              {section.title}
            </Text>
          </View>
        ) : (
          <Text style={[styles.sectionTitle, { color: colors.textPrimary }]}>{section.title}</Text>
        )
      }
      renderItem={({ item }) => {
        if (item.kind === 'invoice') {
          const inv = item.invoice;
          const child = children.find((c) => c.id === inv.childId);
          return (
            <GlassCard>
              <View style={styles.row}>
                <View style={styles.flex}>
                  <Text style={[styles.title, { color: colors.textPrimary }]}>
                    {inv.invoiceNumber} · {child?.firstName} {child?.lastName}
                  </Text>
                  <Text style={[styles.sub, { color: colors.textSecondary }]}>
                    ${(inv.totalCents / 100).toFixed(2)} · {t(`billing.${inv.status}`)} · Due {inv.dueDate}
                  </Text>
                </View>
                {inv.status !== 'paid' ? (
                  <GlassButton
                    label={t('director.recordManualPayment')}
                    variant="aqua"
                    icon={<Banknote size={14} color={colors.textOnViolet} />}
                    onPress={() => {
                      const pmt = payInvoice(inv.id, 'manual_check');
                      if (pmt) setLastPayment({ payment: pmt, invoiceNumber: inv.invoiceNumber });
                    }}
                  />
                ) : null}
              </View>
            </GlassCard>
          );
        }

        const entry = item.entry;
        return (
          <GlassCard>
            <View style={styles.row}>
              <View style={styles.flex}>
                <Text style={[styles.title, { color: colors.textPrimary }]}>{entry.description}</Text>
                <Text style={[styles.sub, { color: colors.textMuted }]}>
                  {entry.entryType.toUpperCase()} · Key: {entry.idempotencyKey}
                </Text>
              </View>
              <Text
                style={[
                  styles.amt,
                  { color: entry.amountCents < 0 ? colors.statusSuccess : colors.textPrimary },
                ]}
              >
                {entry.amountCents < 0 ? '-' : '+'}${(Math.abs(entry.amountCents) / 100).toFixed(2)}
              </Text>
            </View>
          </GlassCard>
        );
      }}
      overlayChildren={
        <>
          <KeyboardModal visible={invModalOpen} onClose={() => setInvModalOpen(false)}>
            <Text style={[styles.title, { color: colors.textPrimary }]}>
              {t('director.generateInvoice')} (Milo Lin)
            </Text>
            <GlassInput
              ref={discountRef}
              name="invoice-discount"
              label="Sibling / Scholarship Discount ($)"
              value={discountDollars}
              onChangeText={setDiscountDollars}
              keyboardType="numeric"
              autoCapitalize="none"
              autoCorrect={false}
              returnKeyType="next"
              blurOnSubmit={false}
              onSubmitEditing={() => prorationRef.current?.focus()}
            />
            <GlassInput
              ref={prorationRef}
              name="invoice-proration"
              label="Proration Adjustment ($)"
              value={prorationDollars}
              onChangeText={setProrationDollars}
              keyboardType="numeric"
              autoCapitalize="none"
              autoCorrect={false}
              returnKeyType="done"
              onSubmitEditing={handleGenerate}
            />
            <View style={styles.modalActions}>
              <GlassButton label={t('common.cancel')} variant="glass" onPress={() => setInvModalOpen(false)} style={styles.modalBtn} />
              <GlassButton label="Create" onPress={handleGenerate} style={styles.modalBtn} />
            </View>
          </KeyboardModal>

          <PaymentRipple
            payment={lastPayment?.payment ?? null}
            invoiceNumber={lastPayment?.invoiceNumber}
            onClose={() => setLastPayment(null)}
          />
        </>
      }
    />
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  headerBlock: { gap: 14 },
  kpiRow: { flexDirection: 'row', flexWrap: 'wrap', gap: 10 },
  kpiLabel: { fontFamily: FontFamilies.semibold, fontSize: 12 },
  kpiVal: { fontFamily: FontFamilies.extrabold, fontSize: 28, fontVariant: ['tabular-nums'], marginTop: 4 },
  kpiSub: { fontFamily: FontFamilies.semibold, fontSize: 11, marginTop: 2 },
  sectionTitle: { fontFamily: FontFamilies.bold, fontSize: 16, marginTop: 4 },
  ledgerHeader: { flexDirection: 'row', alignItems: 'center', gap: 6, marginTop: 6 },
  row: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', justifyContent: 'space-between', gap: 10 },
  title: { fontFamily: FontFamilies.bold, fontSize: 14 },
  sub: { fontFamily: FontFamilies.regular, fontSize: 12, marginTop: 2 },
  amt: { fontFamily: FontFamilies.extrabold, fontSize: 15, fontVariant: ['tabular-nums'] },
  modalActions: { flexDirection: 'row', flexWrap: 'wrap', gap: 10 },
  modalBtn: { flexGrow: 1, minWidth: 110 },
});
