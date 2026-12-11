import { ArrowLeft, Baby, Clock, Plus, Share2, Trash2, Users } from 'lucide-react-native';
import React, { useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import {
  Pressable,
  RefreshControl,
  Share,
  StyleSheet,
  Text,
  View,
} from 'react-native';

import { KeyboardAwareScreen } from '@/components/KeyboardAwareScreen';

import {
  EmptyState,
  FontFamilies,
  GlassButton,
  GlassCard,
  GlassInput,
  type GlassInputHandle,
  HorizontalChipScroller,
  Radii,
  useTheme,
} from '@/design-system';
import { safeBack } from '@/lib/auth/navigation';
import { haptics } from '@/lib/haptics';
import type { CenterInvite } from '@/lib/types/domain';
import { useAppStore } from '@/stores/appStore';
import { useAuthStore } from '@/stores/authStore';

const EXPIRY_OPTIONS = [
  { label: '24 hours', hours: 24 },
  { label: '7 days', hours: 168 },
  { label: '30 days', hours: 720 },
];

export default function AdminInvitesScreen() {
  const { t } = useTranslation();
  const { colors } = useTheme();

  const classrooms = useAppStore((s) => s.classrooms);
  const children = useAppStore((s) => s.children);
  const invites = useAuthStore((s) => s.invites);
  const createInvite = useAuthStore((s) => s.createInvite);
  const revokeInvite = useAuthStore((s) => s.revokeInvite);
  const refreshWorkspaceData = useAppStore((s) => s.refreshWorkspaceData);
  const [refreshing, setRefreshing] = useState(false);

  const handleRefresh = async () => {
    setRefreshing(true);
    haptics.light();
    try {
      await refreshWorkspaceData();
    } finally {
      setRefreshing(false);
    }
  };

  const [role, setRole] = useState<'teacher' | 'parent'>('teacher');
  const [channel, setChannel] = useState<'email' | 'sms' | 'code'>('email');
  const [email, setEmail] = useState('');
  const [phone, setPhone] = useState('');
  const [selectedClassroomId, setSelectedClassroomId] = useState<string>(classrooms[0]?.id ?? '');
  const [selectedChildId, setSelectedChildId] = useState<string>(children[0]?.id ?? '');
  const [expiresInHours, setExpiresInHours] = useState(168);
  const [emailError, setEmailError] = useState<string | null>(null);
  const [phoneError, setPhoneError] = useState<string | null>(null);
  const [creating, setCreating] = useState(false);
  const [latestCreated, setLatestCreated] = useState<CenterInvite | null>(null);
  const [nowMs, setNowMs] = useState(() => Date.now());
  const emailRef = useRef<GlassInputHandle>(null);
  const phoneRef = useRef<GlassInputHandle>(null);

  const handleCreate = async () => {
    setEmailError(null);
    setPhoneError(null);
    if (channel === 'email' && !email.includes('@')) {
      haptics.error();
      setEmailError('Enter a valid recipient email address.');
      return;
    }
    if (channel === 'sms' && phone.trim().length < 7) {
      haptics.error();
      setPhoneError('Enter a valid phone number for SMS.');
      return;
    }

    setCreating(true);
    try {
      const created = await createInvite({
        role,
        deliveryChannel: channel,
        email: channel === 'email' ? email.trim() : undefined,
        phone: channel === 'sms' ? phone.trim() : undefined,
        classroomId: role === 'teacher' ? selectedClassroomId : undefined,
        childId: role === 'parent' ? selectedChildId : undefined,
        expiresInHours,
      });
      haptics.success();
      setLatestCreated(created);
      setNowMs(Date.now());
      setEmail('');
      setPhone('');
    } finally {
      setCreating(false);
    }
  };

  const shareInvite = async (inv: CenterInvite) => {
    haptics.light();
    await Share.share({
      message: `Join our center on TinyOs (${inv.role}) using code ${inv.shortCode} or open ${inv.deepLink}`,
    }).catch(() => {});
  };

  const inviteStatus = (inv: CenterInvite) => {
    if (inv.revokedAt) {
      return { label: 'Revoked', color: colors.statusDanger, bg: colors.surfaceTintedBlush };
    }
    if (inv.usedAt) {
      return { label: 'Joined', color: colors.statusSuccess, bg: colors.surfaceSuccess };
    }
    if (new Date(inv.expiresAt).getTime() <= nowMs) {
      return { label: 'Expired', color: colors.statusWarning, bg: colors.surfaceWarning };
    }
    return { label: 'Active', color: colors.brandPrimaryText, bg: colors.surfaceTintedLavender };
  };

  return (
    <KeyboardAwareScreen
      maxWidth={680}
      extraBottomPadding={36}
      transparentSurface
      refreshControl={
        <RefreshControl
          refreshing={refreshing}
          onRefresh={handleRefresh}
          tintColor={colors.brandPrimary}
          colors={[colors.brandPrimary]}
        />
      }
    >
        <View style={styles.header}>
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="Go back"
            onPress={() => safeBack('/(center)/pulse')}
            style={[
              styles.backBtn,
              { backgroundColor: colors.cardBg, borderColor: colors.cardBorder },
            ]}
          >
            <ArrowLeft size={20} color={colors.textPrimary} />
          </Pressable>
          <View style={styles.headerText}>
            <Text style={[styles.title, { color: colors.textPrimary }]}>
              {t('director.createInvite')}
            </Text>
            <Text style={[styles.subtitle, { color: colors.textSecondary }]}>
              Create single-use 6-character codes or deep links
            </Text>
          </View>
        </View>

        <GlassCard elevated style={styles.card}>
          <Text style={[styles.sectionLabel, { color: colors.textSecondary }]}>Invite Role</Text>
          <View style={styles.pillRow}>
            {(['teacher', 'parent'] as const).map((r) => {
              const active = role === r;
              return (
                <Pressable
                  key={r}
                  accessibilityRole="button"
                  onPress={() => setRole(r)}
                  style={[
                    styles.pill,
                    {
                      backgroundColor: active ? colors.brandPrimary : colors.chipBg,
                      borderColor: active ? colors.brandPrimary : colors.chipBorder,
                    },
                  ]}
                >
                  {r === 'teacher' ? (
                    <Users size={14} color={active ? colors.textOnViolet : colors.textPrimary} />
                  ) : (
                    <Baby size={14} color={active ? colors.textOnViolet : colors.textPrimary} />
                  )}
                  <Text style={[styles.pillText, { color: active ? colors.textOnViolet : colors.textPrimary }]}>
                    {t(`roles.${r}`)}
                  </Text>
                </Pressable>
              );
            })}
          </View>

          <Text style={[styles.sectionLabel, { color: colors.textSecondary }]}>Delivery</Text>
          <View style={styles.pillRow}>
            {(['email', 'sms', 'code'] as const).map((ch) => {
              const active = channel === ch;
              return (
                <Pressable
                  key={ch}
                  accessibilityRole="button"
                  onPress={() => {
                    setChannel(ch);
                    setEmailError(null);
                    setPhoneError(null);
                  }}
                  style={[
                    styles.pill,
                    {
                      backgroundColor: active ? colors.brandPrimary : colors.chipBg,
                      borderColor: active ? colors.brandPrimary : colors.chipBorder,
                    },
                  ]}
                >
                  <Text style={[styles.pillText, { color: active ? colors.textOnViolet : colors.textPrimary }]}>
                    {ch === 'email' ? 'Email Link' : ch === 'sms' ? 'SMS Link' : 'Code Only'}
                  </Text>
                </Pressable>
              );
            })}
          </View>

          {channel === 'email' ? (
            <GlassInput
              ref={emailRef}
              name="invite-recipient-email"
              testID="admin-invite-email-input"
              label="Recipient Email"
              value={email}
              onChangeText={(next) => {
                setEmail(next);
                setEmailError(null);
              }}
              keyboardType="email-address"
              autoCapitalize="none"
              autoCorrect={false}
              autoComplete="email"
              textContentType="emailAddress"
              returnKeyType="done"
              onSubmitEditing={() => {
                void handleCreate();
              }}
              placeholder="name@example.com"
              error={emailError ?? undefined}
            />
          ) : null}

          {channel === 'sms' ? (
            <GlassInput
              ref={phoneRef}
              name="invite-recipient-phone"
              testID="admin-invite-phone-input"
              label="Recipient Phone (SMS)"
              value={phone}
              onChangeText={(next) => {
                setPhone(next);
                setPhoneError(null);
              }}
              keyboardType="phone-pad"
              autoComplete="tel"
              textContentType="telephoneNumber"
              returnKeyType="done"
              onSubmitEditing={() => {
                void handleCreate();
              }}
              placeholder="(512) 555-0142"
              error={phoneError ?? undefined}
            />
          ) : null}

          {role === 'teacher' && classrooms.length > 0 ? (
            <View style={styles.subGroup}>
              <Text style={[styles.sectionLabel, { color: colors.textSecondary }]}>
                Assigned Classroom
              </Text>
              <HorizontalChipScroller
                data={classrooms}
                keyExtractor={(c) => c.id}
                selectedKey={selectedClassroomId}
                renderItem={(c) => {
                  const active = selectedClassroomId === c.id;
                  return (
                    <Pressable
                      accessibilityRole="button"
                      onPress={() => setSelectedClassroomId(c.id)}
                      style={[
                        styles.pill,
                        {
                          backgroundColor: active ? colors.brandPrimary : colors.chipBg,
                          borderColor: active ? colors.brandPrimary : colors.chipBorder,
                        },
                      ]}
                    >
                      <Text style={[styles.pillText, { color: active ? colors.textOnViolet : colors.textPrimary }]}>
                        {c.name}
                      </Text>
                    </Pressable>
                  );
                }}
              />
            </View>
          ) : null}

          {role === 'parent' && children.length > 0 ? (
            <View style={styles.subGroup}>
              <Text style={[styles.sectionLabel, { color: colors.textSecondary }]}>Link Child</Text>
              <HorizontalChipScroller
                data={children}
                keyExtractor={(child) => child.id}
                selectedKey={selectedChildId}
                renderItem={(child) => {
                  const active = selectedChildId === child.id;
                  return (
                    <Pressable
                      accessibilityRole="button"
                      onPress={() => setSelectedChildId(child.id)}
                      style={[
                        styles.pill,
                        {
                          backgroundColor: active ? colors.brandPrimary : colors.chipBg,
                          borderColor: active ? colors.brandPrimary : colors.chipBorder,
                        },
                      ]}
                    >
                      <Text style={[styles.pillText, { color: active ? colors.textOnViolet : colors.textPrimary }]}>
                        {child.firstName} {child.lastName[0]}.
                      </Text>
                    </Pressable>
                  );
                }}
              />
            </View>
          ) : null}

          <View style={styles.subGroup}>
            <View style={styles.inlineIcon}>
              <Clock size={14} color={colors.textSecondary} />
              <Text style={[styles.sectionLabel, { color: colors.textSecondary }]}>Expires in</Text>
            </View>
            <View style={styles.pillRow}>
              {EXPIRY_OPTIONS.map((opt) => {
                const active = expiresInHours === opt.hours;
                return (
                  <Pressable
                    key={opt.hours}
                    accessibilityRole="button"
                    onPress={() => setExpiresInHours(opt.hours)}
                    style={[
                      styles.pill,
                      {
                        backgroundColor: active ? colors.brandPrimary : colors.chipBg,
                        borderColor: active ? colors.brandPrimary : colors.chipBorder,
                      },
                    ]}
                  >
                    <Text style={[styles.pillText, { color: active ? colors.textOnViolet : colors.textPrimary }]}>
                      {opt.label}
                    </Text>
                  </Pressable>
                );
              })}
            </View>
          </View>

          <GlassButton
            testID="admin-create-invite-btn"
            label="Generate Invite"
            icon={<Plus size={16} color={colors.textOnViolet} />}
            loading={creating}
            onPress={handleCreate}
          />

          {latestCreated ? (
            <View style={styles.createdBox}>
              <Text style={[styles.createdTitle, { color: colors.statusSuccess }]}>
                Invite ready to share
              </Text>
              <Text selectable style={[styles.createdCode, { color: colors.textPrimary }]}>
                {latestCreated.shortCode}
              </Text>
              <Text selectable style={[styles.createdLink, { color: colors.textSecondary }]}>
                {latestCreated.deepLink}
              </Text>
              <GlassButton
                label="Share Code or Link"
                variant="aqua"
                icon={<Share2 size={15} color={colors.textOnViolet} />}
                onPress={() => shareInvite(latestCreated)}
              />
            </View>
          ) : null}
        </GlassCard>

        <Text style={[styles.listTitle, { color: colors.textPrimary }]}>
          Recent Invites ({invites.length})
        </Text>

        {invites.length === 0 ? (
          <EmptyState
            title="No invites yet"
            subtitle="Generate an invite above for teachers or parents."
          />
        ) : (
          invites.map((inv) => {
            const st = inviteStatus(inv);
            const active = st.label === 'Active';
            return (
              <GlassCard key={inv.id} style={styles.inviteRow}>
                <View style={styles.rowBetween}>
                  <View style={styles.rowLeft}>
                    <Text selectable style={[styles.codeText, { color: colors.textPrimary }]}>
                      {inv.shortCode}
                    </Text>
                    <Text style={[styles.metaText, { color: colors.textSecondary }]}>
                      {t(`roles.${inv.role}`)} · {inv.email ?? inv.phone ?? inv.deliveryChannel}
                    </Text>
                  </View>
                  <View style={[styles.statusBadge, { backgroundColor: st.bg }]}>
                    <Text style={[styles.statusText, { color: st.color }]}>{st.label}</Text>
                  </View>
                </View>

                {active ? (
                  <View style={styles.actionRow}>
                    <GlassButton
                      label="Share"
                      variant="glass"
                      icon={<Share2 size={14} color={colors.textPrimary} />}
                      onPress={() => shareInvite(inv)}
                      style={styles.flexBtn}
                    />
                    <GlassButton
                      label="Revoke"
                      variant="danger"
                      icon={<Trash2 size={14} color={colors.textOnViolet} />}
                      onPress={() => revokeInvite(inv.id)}
                      style={styles.flexBtn}
                    />
                  </View>
                ) : null}
              </GlassCard>
            );
          })
        )}
    </KeyboardAwareScreen>
  );
}

const styles = StyleSheet.create({
  header: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  backBtn: {
    width: 44,
    height: 44,
    borderRadius: 22,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  headerText: { flex: 1, gap: 2 },
  title: { fontFamily: FontFamilies.extrabold, fontSize: 24 },
  subtitle: { fontFamily: FontFamilies.regular, fontSize: 13 },
  card: { gap: 12 },
  subGroup: { gap: 8 },
  inlineIcon: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  sectionLabel: { fontFamily: FontFamilies.medium, fontSize: 13, paddingHorizontal: 2 },
  pillRow: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  pill: {
    minHeight: 44,
    paddingHorizontal: 14,
    borderRadius: Radii.pill,
    borderWidth: 1,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  pillText: { fontFamily: FontFamilies.bold, fontSize: 13 },
  createdBox: { gap: 6, paddingTop: 6 },
  createdTitle: { fontFamily: FontFamilies.bold, fontSize: 14 },
  createdCode: { fontFamily: FontFamilies.extrabold, fontSize: 26, letterSpacing: 2 },
  createdLink: { fontFamily: FontFamilies.medium, fontSize: 13 },
  listTitle: { fontFamily: FontFamilies.bold, fontSize: 18, marginTop: 4 },
  inviteRow: { gap: 10 },
  rowBetween: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', gap: 10 },
  rowLeft: { flex: 1, gap: 2 },
  codeText: { fontFamily: FontFamilies.extrabold, fontSize: 18, letterSpacing: 1.5 },
  metaText: { fontFamily: FontFamilies.regular, fontSize: 13 },
  statusBadge: { paddingHorizontal: 10, paddingVertical: 5, borderRadius: Radii.pill },
  statusText: { fontFamily: FontFamilies.bold, fontSize: 12 },
  actionRow: { flexDirection: 'row', gap: 10 },
  flexBtn: { flex: 1 },
});

