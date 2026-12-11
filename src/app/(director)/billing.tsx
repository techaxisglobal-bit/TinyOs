import { Banknote, BookOpenCheck, Plus } from 'lucide-react-native';
import React, { useMemo, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Modal, RefreshControl, SectionList, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { ModalScrollContainer } from '@/components/ModalScrollContainer';
import { ScreenShellHeader } from '@/components/ScreenShell';
import {
  Accents,
  EmptyState,
  FontFamilies,
  GlassButton,
  GlassCard,
  GlassInput,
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
import type { Invoice, LedgerEntry, Payment } from '@/lib/types/domain';
import { useAppStore } from '@/stores/appStore';

type BillingRow =
  | { kind: 'invoice'; id: string; invoice: Invoice }
  | { kind: 'ledger'; id: string; entry: LedgerEntry };

interface BillingSection {
  key: 'invoices' | 'ledger';
  title: string;
  data: BillingRow[];
}

export default function DirectorBillingScreen() {
  const { t } = useTranslation();
  const { tokens } = useTinyTheme();
  const insets = useSafeAreaInsets();
  const tabClearance = useTabBarClearance();
  const { refreshing, onRefresh } = usePullToRefresh();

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

  const collectedCents = invoices
    .filter((i) => i.status === 'paid')
    .reduce((sum, i) => sum + i.totalCents, 0);
  const outstandingCents = invoices
    .filter((i) => i.status === 'open' || i.status === 'overdue')
    .reduce((sum, i) => sum + i.totalCents, 0);
  const overdueCount = invoices.filter((i) => i.status === 'overdue').length;

  const sections = useMemo<BillingSection[]>(
    () => [
      {
        key: 'invoices',
        title: t('billing.invoices'),
        data: invoices.map((invoice) => ({ kind: 'invoice', id: invoice.id, invoice })),
      },
      {
        key: 'ledger',
        title: t('director.appendOnlyLedger'),
        data: ledger.map((entry) => ({ kind: 'ledger', id: entry.id, entry })),
      },
    ],
    [invoices, ledger, t]
  );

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

  return (
    <View style={styles.flex}>
      <SectionList<BillingRow, BillingSection>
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
            <ScreenShellHeader
              title={t('director.financeTitle')}
              subtitle="Stripe Connect · Append-Only Ledger"
            />
            <View style={styles.kpiRow}>
              <GlassCard elevated style={styles.flex}>
                <Text style={[styles.kpiLabel, { color: tokens.textSecondary }]}>
                  {t('director.collectedMtd')}
                </Text>
                <Text style={[styles.kpiVal, { color: Accents.mint }]}>
                  ${(collectedCents / 100).toFixed(0)}
                </Text>
              </GlassCard>
              <GlassCard elevated style={styles.flex}>
                <Text style={[styles.kpiLabel, { color: tokens.textSecondary }]}>
                  {t('director.outstanding')}
                </Text>
                <Text style={[styles.kpiVal, { color: Accents.coral }]}>
                  ${(outstandingCents / 100).toFixed(0)}
                </Text>
                <Text style={[styles.kpiSub, { color: Accents.danger }]}>
                  {t('director.overdueCount', { count: overdueCount })}
                </Text>
              </GlassCard>
            </View>

            <GlassButton
              label={t('director.generateInvoice')}
              icon={<Plus size={16} color="#FFF" />}
              onPress={() => setInvModalOpen(true)}
            />
          </View>
        }
        renderSectionHeader={({ section }) => {
          if (section.key === 'ledger') {
            return (
              <View style={styles.ledgerHeader}>
                <BookOpenCheck size={16} color={Accents.violet} />
                <Text style={[styles.sectionTitle, { color: tokens.textPrimary }]}>
                  {section.title}
                </Text>
              </View>
            );
          }
          return (
            <Text style={[styles.sectionTitle, { color: tokens.textPrimary }]}>
              {section.title}
            </Text>
          );
        }}
        renderItem={({ item }) => {
          if (item.kind === 'invoice') {
            const inv = item.invoice;
            const child = children.find((c) => c.id === inv.childId);
            return (
              <GlassCard>
                <View style={styles.row}>
                  <View style={styles.flex}>
                    <Text style={[styles.title, { color: tokens.textPrimary }]}>
                      {inv.invoiceNumber} · {child?.firstName} {child?.lastName}
                    </Text>
                    <Text style={[styles.sub, { color: tokens.textSecondary }]}>
                      ${(inv.totalCents / 100).toFixed(2)} · {t(`billing.${inv.status}`)} · Due {inv.dueDate}
                    </Text>
                  </View>
                  {inv.status !== 'paid' ? (
                    <GlassButton
                      label={t('director.recordManualPayment')}
                      variant="aqua"
                      icon={<Banknote size={14} color="#FFF" />}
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

          const { entry } = item;
          return (
            <GlassCard>
              <View style={styles.row}>
                <View style={styles.flex}>
                  <Text style={[styles.title, { color: tokens.textPrimary }]}>{entry.description}</Text>
                  <Text style={[styles.sub, { color: tokens.textMuted }]}>
                    {entry.entryType.toUpperCase()} · Key: {entry.idempotencyKey}
                  </Text>
                </View>
                <Text
                  style={[
                    styles.amt,
                    { color: entry.amountCents < 0 ? Accents.mint : tokens.textPrimary },
                  ]}
                >
                  {entry.amountCents < 0 ? '-' : '+'}${(Math.abs(entry.amountCents) / 100).toFixed(2)}
                </Text>
              </View>
            </GlassCard>
          );
        }}
        ListEmptyComponent={
          <EmptyState title="No invoices yet" subtitle="Generate your first tuition invoice above." />
        }
      />

      <Modal visible={invModalOpen} transparent animationType="fade" onRequestClose={() => setInvModalOpen(false)}>
        <ModalScrollContainer>
          <GlassCard elevated style={styles.modalCard}>
            <Text style={[styles.title, { color: tokens.textPrimary }]}>
              {t('director.generateInvoice')} (Milo Lin)
            </Text>
            <GlassInput label="Sibling / Scholarship Discount ($)" value={discountDollars} onChangeText={setDiscountDollars} keyboardType="numeric" />
            <GlassInput label="Proration Adjustment ($)" value={prorationDollars} onChangeText={setProrationDollars} keyboardType="numeric" />
            <View style={styles.row}>
              <GlassButton label={t('common.cancel')} variant="glass" onPress={() => setInvModalOpen(false)} style={styles.flex} />
              <GlassButton label="Create" onPress={handleGenerate} style={styles.flex} />
            </View>
          </GlassCard>
        </ModalScrollContainer>
      </Modal>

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
  kpiRow: { flexDirection: 'row', gap: 10 },
  kpiLabel: { fontFamily: FontFamilies.semibold, fontSize: 12 },
  kpiVal: { fontFamily: FontFamilies.extrabold, fontSize: 28, fontVariant: ['tabular-nums'], marginTop: 4 },
  kpiSub: { fontFamily: FontFamilies.semibold, fontSize: 11, marginTop: 2 },
  sectionTitle: { fontFamily: FontFamilies.bold, fontSize: 16, marginTop: 4 },
  ledgerHeader: { flexDirection: 'row', alignItems: 'center', gap: 6, marginTop: 6 },
  row: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 10 },
  title: { fontFamily: FontFamilies.bold, fontSize: 14 },
  sub: { fontFamily: FontFamilies.regular, fontSize: 12, marginTop: 2 },
  amt: { fontFamily: FontFamilies.extrabold, fontSize: 15, fontVariant: ['tabular-nums'] },
  modalCard: { width: '100%', maxWidth: 400, gap: 12, borderRadius: Radii.card },
});
