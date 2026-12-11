import { router } from 'expo-router';
import { ArrowLeft, Baby, Clock, Plus, Share2, Trash2, Users } from 'lucide-react-native';
import React, { useState } from 'react';
import { useTranslation } from 'react-i18next';
import {
  FlatList,
  KeyboardAvoidingView,
  Platform,
  Pressable,
  RefreshControl,
  Share,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import {
  Accents,
  EmptyState,
  FontFamilies,
  GlassButton,
  GlassCard,
  GlassInput,
  HorizontalChipRow,
  Radii,
  useTinyTheme,
} from '@/design-system';
import { haptics } from '@/lib/haptics';
import { useKeyboardBottomInset } from '@/lib/hooks/useKeyboardBottomInset';
import { usePullToRefresh } from '@/lib/hooks/usePullToRefresh';
import { getVerticalBounceProps, VERTICAL_SCROLL_PROPS } from '@/lib/scrollDefaults';
import type { CenterInvite } from '@/lib/types/domain';
import { useAppStore } from '@/stores/appStore';
import { useAuthStore } from '@/stores/authStore';

const EXPIRY_OPTIONS = [
  { label: '24 hours', hours: 24 },
  { label: '7 days', hours: 168 },
  { label: '30 days', hours: 720 },
];

export default function AdminInvitesScreen() {
  const insets = useSafeAreaInsets();
  const { t } = useTranslation();
  const { tokens } = useTinyTheme();
  const androidKeyboardHeight = useKeyboardBottomInset();
  const { refreshing, onRefresh } = usePullToRefresh();

  const classrooms = useAppStore((s) => s.classrooms);
  const children = useAppStore((s) => s.children);
  const invites = useAuthStore((s) => s.invites);
  const createInvite = useAuthStore((s) => s.createInvite);
  const revokeInvite = useAuthStore((s) => s.revokeInvite);

  const [role, setRole] = useState<'teacher' | 'parent'>('teacher');
  const [channel, setChannel] = useState<'email' | 'sms' | 'code'>('email');
  const [email, setEmail] = useState('');
  const [phone, setPhone] = useState('');
  const [selectedClassroomId, setSelectedClassroomId] = useState<string>(classrooms[0]?.id ?? '');
  const [selectedChildId, setSelectedChildId] = useState<string>(children[0]?.id ?? '');
  const [expiresInHours, setExpiresInHours] = useState(168);
  const [error, setError] = useState<string | null>(null);
  const [creating, setCreating] = useState(false);
  const [latestCreated, setLatestCreated] = useState<CenterInvite | null>(null);
  const [nowMs, setNowMs] = useState(() => Date.now());

  const handleCreate = async () => {
    setError(null);
    if (channel === 'email' && !email.includes('@')) {
      haptics.error();
      setError('Enter a valid recipient email address.');
      return;
    }
    if (channel === 'sms' && phone.trim().length < 7) {
      haptics.error();
      setError('Enter a valid phone number for SMS.');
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
    if (inv.revokedAt) return { label: 'Revoked', color: Accents.danger };
    if (inv.usedAt) return { label: 'Joined', color: Accents.mint };
    if (new Date(inv.expiresAt).getTime() <= nowMs) {
      return { label: 'Expired', color: Accents.amberAlert };
    }
    return { label: 'Active', color: Accents.aqua };
  };

  return (
    <KeyboardAvoidingView
      style={styles.flex}
      behavior={Platform.OS === 'ios' ? 'padding' : undefined}
    >
      <FlatList<CenterInvite>
        {...VERTICAL_SCROLL_PROPS}
        {...getVerticalBounceProps(true)}
        keyboardDismissMode="on-drag"
        data={invites}
        keyExtractor={(inv) => inv.id}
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
          styles.container,
          {
            paddingTop: insets.top + 14,
            paddingBottom: insets.bottom + 36 + androidKeyboardHeight,
          },
        ]}
        ListHeaderComponent={
          <View style={styles.headerStack}>
            <View style={styles.header}>
              <Pressable
                accessibilityRole="button"
                accessibilityLabel="Go back"
                onPress={() => router.back()}
                style={[
                  styles.backBtn,
                  { backgroundColor: tokens.glassFillElevated, borderColor: tokens.specularStart },
                ]}
              >
                <ArrowLeft size={20} color={tokens.textPrimary} />
              </Pressable>
              <View style={styles.headerText}>
                <Text style={[styles.title, { color: tokens.textPrimary }]}>
                  {t('director.createInvite')}
                </Text>
                <Text style={[styles.subtitle, { color: tokens.textSecondary }]}>
                  Create single-use 6-character codes or deep links
                </Text>
              </View>
            </View>

            <GlassCard elevated style={styles.card}>
              <Text style={[styles.sectionLabel, { color: tokens.textSecondary }]}>Invite Role</Text>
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
                          backgroundColor: active ? Accents.coral : tokens.glassFill,
                          borderColor: active ? Accents.coral : tokens.specularStart,
                        },
                      ]}
                    >
                      {r === 'teacher' ? (
                        <Users size={14} color={active ? '#FFF' : tokens.textPrimary} />
                      ) : (
                        <Baby size={14} color={active ? '#FFF' : tokens.textPrimary} />
                      )}
                      <Text style={[styles.pillText, { color: active ? '#FFF' : tokens.textPrimary }]}>
                        {t(`roles.${r}`)}
                      </Text>
                    </Pressable>
                  );
                })}
              </View>

              <Text style={[styles.sectionLabel, { color: tokens.textSecondary }]}>Delivery</Text>
              <View style={styles.pillRow}>
                {(['email', 'sms', 'code'] as const).map((ch) => {
                  const active = channel === ch;
                  return (
                    <Pressable
                      key={ch}
                      accessibilityRole="button"
                      onPress={() => setChannel(ch)}
                      style={[
                        styles.pill,
                        {
                          backgroundColor: active ? Accents.aqua : tokens.glassFill,
                          borderColor: active ? Accents.aqua : tokens.specularStart,
                        },
                      ]}
                    >
                      <Text style={[styles.pillText, { color: active ? '#FFF' : tokens.textPrimary }]}>
                        {ch === 'email' ? 'Email Link' : ch === 'sms' ? 'SMS Link' : 'Code Only'}
                      </Text>
                    </Pressable>
                  );
                })}
              </View>

              {channel === 'email' ? (
                <GlassInput
                  testID="admin-invite-email-input"
                  label="Recipient Email"
                  value={email}
                  onChangeText={setEmail}
                  keyboardType="email-address"
                  autoCapitalize="none"
                  placeholder="name@example.com"
                  error={error ?? undefined}
                />
              ) : null}

              {channel === 'sms' ? (
                <GlassInput
                  testID="admin-invite-phone-input"
                  label="Recipient Phone (SMS)"
                  value={phone}
                  onChangeText={setPhone}
                  keyboardType="phone-pad"
                  placeholder="(512) 555-0142"
                  error={error ?? undefined}
                />
              ) : null}

              {role === 'teacher' && classrooms.length > 0 ? (
                <View style={styles.subGroup}>
                  <Text style={[styles.sectionLabel, { color: tokens.textSecondary }]}>
                    Assigned Classroom
                  </Text>
                  <HorizontalChipRow
                    data={classrooms}
                    keyExtractor={(c) => c.id}
                    selectedKey={selectedClassroomId}
                    accessibilityLabel="Assigned classroom"
                    renderChip={(c) => {
                      const active = selectedClassroomId === c.id;
                      return (
                        <Pressable
                          accessibilityRole="button"
                          onPress={() => {
                            haptics.selection();
                            setSelectedClassroomId(c.id);
                          }}
                          style={[
                            styles.pill,
                            {
                              backgroundColor: active ? Accents.violet : tokens.glassFill,
                              borderColor: active ? Accents.violet : tokens.specularStart,
                            },
                          ]}
                        >
                          <Text style={[styles.pillText, { color: active ? '#FFF' : tokens.textPrimary }]}>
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
                  <Text style={[styles.sectionLabel, { color: tokens.textSecondary }]}>Link Child</Text>
                  <HorizontalChipRow
                    data={children}
                    keyExtractor={(child) => child.id}
                    selectedKey={selectedChildId}
                    accessibilityLabel="Link child selector"
                    renderChip={(child) => {
                      const active = selectedChildId === child.id;
                      return (
                        <Pressable
                          accessibilityRole="button"
                          onPress={() => {
                            haptics.selection();
                            setSelectedChildId(child.id);
                          }}
                          style={[
                            styles.pill,
                            {
                              backgroundColor: active ? Accents.violet : tokens.glassFill,
                              borderColor: active ? Accents.violet : tokens.specularStart,
                            },
                          ]}
                        >
                          <Text style={[styles.pillText, { color: active ? '#FFF' : tokens.textPrimary }]}>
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
                  <Clock size={14} color={tokens.textSecondary} />
                  <Text style={[styles.sectionLabel, { color: tokens.textSecondary }]}>Expires in</Text>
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
                            backgroundColor: active ? Accents.sun : tokens.glassFill,
                            borderColor: active ? Accents.sun : tokens.specularStart,
                          },
                        ]}
                      >
                        <Text style={[styles.pillText, { color: active ? '#111827' : tokens.textPrimary }]}>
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
                icon={<Plus size={16} color="#FFF" />}
                loading={creating}
                onPress={handleCreate}
              />

              {latestCreated ? (
                <View style={styles.createdBox}>
                  <Text style={[styles.createdTitle, { color: Accents.mint }]}>
                    Invite ready to share
                  </Text>
                  <Text selectable style={[styles.createdCode, { color: tokens.textPrimary }]}>
                    {latestCreated.shortCode}
                  </Text>
                  <Text selectable style={[styles.createdLink, { color: tokens.textSecondary }]}>
                    {latestCreated.deepLink}
                  </Text>
                  <GlassButton
                    label="Share Code or Link"
                    variant="aqua"
                    icon={<Share2 size={15} color="#FFF" />}
                    onPress={() => shareInvite(latestCreated)}
                  />
                </View>
              ) : null}
            </GlassCard>

            <Text style={[styles.listTitle, { color: tokens.textPrimary }]}>
              Recent Invites ({invites.length})
            </Text>
          </View>
        }
        renderItem={({ item: inv }) => {
          const st = inviteStatus(inv);
          const active = st.label === 'Active';
          return (
            <GlassCard style={styles.inviteRow}>
              <View style={styles.rowBetween}>
                <View style={styles.rowLeft}>
                  <Text selectable style={[styles.codeText, { color: tokens.textPrimary }]}>
                    {inv.shortCode}
                  </Text>
                  <Text style={[styles.metaText, { color: tokens.textSecondary }]}>
                    {t(`roles.${inv.role}`)} · {inv.email ?? inv.phone ?? inv.deliveryChannel}
                  </Text>
                </View>
                <View style={[styles.statusBadge, { backgroundColor: `${st.color}26` }]}>
                  <Text style={[styles.statusText, { color: st.color }]}>{st.label}</Text>
                </View>
              </View>

              {active ? (
                <View style={styles.actionRow}>
                  <GlassButton
                    label="Share"
                    variant="glass"
                    icon={<Share2 size={14} color={tokens.textPrimary} />}
                    onPress={() => shareInvite(inv)}
                    style={styles.flexBtn}
                  />
                  <GlassButton
                    label="Revoke"
                    variant="danger"
                    icon={<Trash2 size={14} color="#FFF" />}
                    onPress={() => revokeInvite(inv.id)}
                    style={styles.flexBtn}
                  />
                </View>
              ) : null}
            </GlassCard>
          );
        }}
        ListEmptyComponent={
          <EmptyState
            title="No invites yet"
            subtitle="Generate an invite above for teachers or parents."
          />
        }
      />
    </KeyboardAvoidingView>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  container: { paddingHorizontal: 20, gap: 14 },
  headerStack: { gap: 14 },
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
