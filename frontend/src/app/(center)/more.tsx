import { router } from 'expo-router';
import { CreditCard, Palette as PaletteIcon, ShieldCheck, Users } from 'lucide-react-native';
import React, { useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { StyleSheet, Text, View } from 'react-native';

import { KeyboardModal } from '@/components/KeyboardModal';
import { ScreenListShell } from '@/components/ScreenShell';
import {
  CloudBadge,
  EmptyState,
  FontFamilies,
  GlassButton,
  GlassCard,
  GlassInput,
  type GlassInputHandle,
  useTheme,
} from '@/design-system';
import { haptics } from '@/lib/haptics';
import type { AuditLogEntry } from '@/lib/types/domain';
import { useAppStore } from '@/stores/appStore';
import { useToastStore } from '@/stores/toastStore';

export default function OwnerSystemSettingsScreen() {
  const { t } = useTranslation();
  const { colors } = useTheme();

  const organization = useAppStore((s) => s.organization);
  const centerTagline = useAppStore((s) => s.centerTagline);
  const subscriptionPlanName = useAppStore((s) => s.subscriptionPlanName);
  const sites = useAppStore((s) => s.sites);
  const staff = useAppStore((s) => s.staff);
  const auditLogs = useAppStore((s) => s.auditLogs);
  const updateCenterBranding = useAppStore((s) => s.updateCenterBranding);

  const [brandingOpen, setBrandingOpen] = useState(false);
  const [orgName, setOrgName] = useState(organization.name);
  const [tagline, setTagline] = useState(centerTagline);
  const [orgNameError, setOrgNameError] = useState<string | null>(null);
  const orgNameRef = useRef<GlassInputHandle>(null);
  const taglineRef = useRef<GlassInputHandle>(null);

  const saveBranding = () => {
    if (!orgName.trim()) {
      haptics.error();
      setOrgNameError('Enter your center name.');
      orgNameRef.current?.focus();
      return;
    }
    haptics.success();
    updateCenterBranding({ name: orgName.trim(), tagline: tagline.trim() });
    setOrgNameError(null);
    setBrandingOpen(false);
    useToastStore.getState().show({ title: 'Center branding updated', tone: 'violet' });
  };

  const listHeader = (
    <View style={styles.headerBlock}>
      {/* Branding */}
      <GlassCard elevated style={styles.cardGap}>
        <View style={styles.rowBetween}>
          <View style={styles.row}>
            <PaletteIcon size={18} color={colors.brandPrimaryText} />
            <Text style={[styles.sectionTitle, { color: colors.textPrimary }]}>
              Center Branding
            </Text>
          </View>
          <GlassButton label="Edit" variant="secondary" onPress={() => setBrandingOpen(true)} />
        </View>
        <Text style={[styles.title, { color: colors.textPrimary }]}>{organization.name}</Text>
        <Text style={[styles.sub, { color: colors.textSecondary }]}>{centerTagline}</Text>
        <Text style={[styles.sub, { color: colors.textMuted }]}>
          {sites[0]?.address} · License {sites[0]?.licenseNumber}
        </Text>
      </GlassCard>

      {/* Subscriptions & Billing */}
      <GlassCard style={styles.cardGap}>
        <View style={styles.rowBetween}>
          <View style={styles.row}>
            <CreditCard size={18} color={colors.brandPrimaryText} />
            <Text style={[styles.sectionTitle, { color: colors.textPrimary }]}>
              Subscription & Billing
            </Text>
          </View>
          <CloudBadge label="Active" tone="blush" dot />
        </View>
        <Text style={[styles.title, { color: colors.textPrimary }]}>{subscriptionPlanName}</Text>
        <Text style={[styles.sub, { color: colors.textSecondary }]}>
          Unlimited families, offline kiosk sync, and Stripe Connect tuition payouts enabled.
        </Text>
        <GlassButton
          label="Open Center Tuition & Ledger"
          variant="primary"
          onPress={() => router.push('/director-billing')}
        />
      </GlassCard>

      {/* Staff Kiosk PINs & Security */}
      <GlassCard style={styles.cardGap}>
        <View style={styles.rowBetween}>
          <View style={styles.row}>
            <Users size={18} color={colors.brandPrimaryText} />
            <Text style={[styles.sectionTitle, { color: colors.textPrimary }]}>
              Security & Invites
            </Text>
          </View>
          <GlassButton
            label={t('director.createInvite')}
            variant="secondary"
            onPress={() => router.push('/invites')}
          />
        </View>
        {staff.map((s) => (
          <View key={s.id} style={[styles.staffRow, { borderTopColor: colors.divider }]}>
            <Text style={[styles.staffName, { color: colors.textPrimary }]}>{s.fullName}</Text>
            <Text style={[styles.sub, { color: colors.textSecondary }]}>
              {s.title} · Kiosk PIN: {s.kioskPin}
            </Text>
          </View>
        ))}
        <GlassButton
          label="Open Device Security & MFA"
          variant="ghost"
          onPress={() => router.push('/settings')}
        />
      </GlassCard>

      {/* Audit Logs Header */}
      <View style={styles.row}>
        <ShieldCheck size={17} color={colors.brandPrimaryText} />
        <Text style={[styles.sectionTitle, { color: colors.textPrimary }]}>
          Security Audit Log ({auditLogs.length})
        </Text>
      </View>
    </View>
  );

  return (
    <ScreenListShell<AuditLogEntry>
      title="System Settings"
      subtitle="Branding, subscriptions, security & audit logs"
      data={auditLogs.slice(0, 8)}
      keyExtractor={(aud) => aud.id}
      itemGap={10}
      listHeader={listHeader}
      ListEmptyComponent={
        <EmptyState
          variant="empty"
          title="No security audit events yet"
          subtitle="Policy changes, invites, and check-in overrides appear here."
        />
      }
      renderItem={({ item: aud }) => (
        <GlassCard>
          <Text style={[styles.staffName, { color: colors.textPrimary }]}>{aud.action}</Text>
          <Text style={[styles.sub, { color: colors.textMuted }]}>
            {aud.actorName} · {aud.targetTable} · {new Date(aud.createdAt).toLocaleString()}
          </Text>
        </GlassCard>
      )}
      overlayChildren={
        <KeyboardModal
          visible={brandingOpen}
          onClose={() => {
            setOrgNameError(null);
            setBrandingOpen(false);
          }}
        >
          <Text style={[styles.modalTitle, { color: colors.textPrimary }]}>Edit Center Branding</Text>
          <GlassInput
            ref={orgNameRef}
            name="branding-center-name"
            label="Center Name"
            value={orgName}
            onChangeText={(next) => {
              setOrgName(next);
              setOrgNameError(null);
            }}
            autoCapitalize="words"
            autoComplete="organization"
            textContentType="organizationName"
            returnKeyType="next"
            blurOnSubmit={false}
            onSubmitEditing={() => taglineRef.current?.focus()}
            error={orgNameError ?? undefined}
          />
          <GlassInput
            ref={taglineRef}
            name="branding-welcome-tagline"
            label="Welcome Tagline"
            value={tagline}
            onChangeText={setTagline}
            autoCapitalize="sentences"
            returnKeyType="done"
            onSubmitEditing={saveBranding}
          />
          <View style={styles.btnRow}>
            <GlassButton label="Cancel" variant="ghost" style={styles.flexBtn} onPress={() => setBrandingOpen(false)} />
            <GlassButton label="Save Branding" variant="primary" style={styles.flexBtn} onPress={saveBranding} />
          </View>
        </KeyboardModal>
      }
    />
  );
}

const styles = StyleSheet.create({
  headerBlock: { gap: 14 },
  cardGap: { gap: 10 },
  row: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  rowBetween: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', justifyContent: 'space-between', gap: 8 },
  sectionTitle: { fontFamily: FontFamilies.bold, fontSize: 16 },
  title: { fontFamily: FontFamilies.bold, fontSize: 18 },
  sub: { fontFamily: FontFamilies.regular, fontSize: 13, lineHeight: 19 },
  staffRow: { borderTopWidth: 1, paddingTop: 8, gap: 2 },
  staffName: { fontFamily: FontFamilies.bold, fontSize: 14 },
  modalTitle: { fontFamily: FontFamilies.bold, fontSize: 18 },
  btnRow: { flexDirection: 'row', flexWrap: 'wrap', gap: 10 },
  flexBtn: { flexGrow: 1, minWidth: 110 },
});
