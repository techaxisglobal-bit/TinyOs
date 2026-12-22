import { router, useLocalSearchParams } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import {
  AlertTriangle,
  Calendar,
  HeartPulse,
  Pencil,
  Phone,
  ShieldCheck,
  Sparkles,
  X,
} from 'lucide-react-native';
import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  ActivityIndicator,
  Platform,
  Pressable,
  RefreshControl,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { FormInput, type FormInputHandle } from '@/components/FormInput';
import { KeyboardModal } from '@/components/KeyboardModal';
import { KeyboardScreen } from '@/components/KeyboardScreen';
import {
  CloudAvatar,
  CloudBadge,
  CloudChip,
  EmptyState,
  FontFamilies,
  GlassButton,
  GlassCard,
  Radii,
  getSafeTopInset,
  useTheme,
} from '@/design-system';
import { resolveSafeHome, safeBack } from '@/lib/auth/navigation';
import { evaluateChildAccess, isRoleAuthorized } from '@/lib/auth/rbac';
import { haptics } from '@/lib/haptics';
import { isSupabaseConfigured } from '@/lib/supabase';
import type { Child } from '@/lib/types/domain';
import { useAppStore } from '@/stores/appStore';
import { useToastStore } from '@/stores/toastStore';

const MONTH_DAYS = Array.from({ length: 18 }, (_, i) => ({
  day: i + 1,
  status:
    i === 5 || i === 12
      ? 'weekend'
      : i === 6 || i === 13
        ? 'weekend'
        : i === 9
          ? 'absent'
          : i <= 10
            ? 'present'
            : 'upcoming',
}));

export default function ChildProfileModal() {
  const params = useLocalSearchParams<{ childId: string | string[] }>();
  const rawChildId = params.childId;
  const childId = useMemo(
    () => (Array.isArray(rawChildId) ? (rawChildId[0] ?? '') : (rawChildId ?? '')).trim(),
    [rawChildId]
  );
  const insets = useSafeAreaInsets();
  const { colors } = useTheme();

  const currentUser = useAppStore((s) => s.currentUser);
  const children = useAppStore((s) => s.children);
  const classrooms = useAppStore((s) => s.classrooms);
  const pickups = useAppStore((s) => s.pickups);
  const milestones = useAppStore((s) => s.milestones);
  const workspaceLoading = useAppStore((s) => s.workspaceLoading);
  const workspaceLoadError = useAppStore((s) => s.workspaceLoadError);
  const refreshWorkspaceData = useAppStore((s) => s.refreshWorkspaceData);
  const fetchChildById = useAppStore((s) => s.fetchChildById);
  const updateChildProfile = useAppStore((s) => s.updateChildProfile);

  const [refreshing, setRefreshing] = useState(false);
  const [singleChildError, setSingleChildError] = useState<string | null>(null);
  const [settledLookupId, setSettledLookupId] = useState<string | null>(null);

  const [editOpen, setEditOpen] = useState(false);
  const [editSaving, setEditSaving] = useState(false);
  const [editError, setEditError] = useState<string | null>(null);
  const [editFirstName, setEditFirstName] = useState('');
  const [editLastName, setEditLastName] = useState('');
  const [editDob, setEditDob] = useState('');
  const [editClassroomId, setEditClassroomId] = useState('');
  const [editAllergies, setEditAllergies] = useState('');
  const [editMedicalNotes, setEditMedicalNotes] = useState('');
  const [editStatus, setEditStatus] = useState<Child['enrollmentStatus']>('enrolled');
  const firstNameRef = useRef<FormInputHandle>(null);
  const lastNameRef = useRef<FormInputHandle>(null);
  const dobRef = useRef<FormInputHandle>(null);
  const allergiesRef = useRef<FormInputHandle>(null);
  const notesRef = useRef<FormInputHandle>(null);
  const lastLoggedDecisionKeyRef = useRef<string | null>(null);

  const candidateChild = useMemo(
    () => (childId ? children.find((c) => c.id === childId) : undefined),
    [childId, children]
  );

  useEffect(() => {
    let active = true;
    if (!childId || !currentUser || candidateChild || !isSupabaseConfigured) {
      return;
    }

    void fetchChildById(childId).then((res) => {
      if (!active) return;
      setSingleChildError(res.error);
      setSettledLookupId(childId);
    });

    return () => {
      active = false;
    };
  }, [candidateChild, childId, currentUser, fetchChildById]);

  const handleRefresh = useCallback(async () => {
    setRefreshing(true);
    setSingleChildError(null);
    try {
      await refreshWorkspaceData();
      if (childId && isSupabaseConfigured) {
        const res = await fetchChildById(childId);
        setSingleChildError(res.error);
        setSettledLookupId(childId);
      }
    } catch (err) {
      setSingleChildError(err instanceof Error ? err.message : 'Unable to reload child profile.');
    } finally {
      setRefreshing(false);
    }
  }, [childId, fetchChildById, refreshWorkspaceData]);

  const accessDecision = useMemo(
    () => evaluateChildAccess(currentUser, candidateChild),
    [candidateChild, currentUser]
  );
  const combinedLoadError = singleChildError ?? workspaceLoadError ?? null;
  const isWaitingForInitialLookup =
    isSupabaseConfigured &&
    Boolean(currentUser) &&
    Boolean(childId) &&
    !candidateChild &&
    !combinedLoadError &&
    settledLookupId !== childId;

  const isLoading = !candidateChild && (workspaceLoading || refreshing || isWaitingForInitialLookup);

  const failureKind: 'ready' | 'loading' | 'load_error' | 'not_found' | 'not_permitted' =
    isLoading
      ? 'loading'
      : combinedLoadError && !candidateChild
        ? 'load_error'
        : !childId || !candidateChild
          ? 'not_found'
          : !accessDecision.allowed
            ? 'not_permitted'
            : 'ready';

  useEffect(() => {
    if (!__DEV__) return;
    const logKey = [
      childId,
      failureKind,
      currentUser?.role ?? 'none',
      accessDecision.normalizedRole ?? 'none',
      accessDecision.userCenterId ?? 'null',
      accessDecision.childCenterId ?? 'null',
      accessDecision.reason,
      combinedLoadError ?? '',
    ].join('|');
    if (lastLoggedDecisionKeyRef.current === logKey) return;
    lastLoggedDecisionKeyRef.current = logKey;
    console.log('[TinyOs ChildProfile] permission_decision', {
      childId: childId || null,
      state: failureKind,
      role: currentUser?.role ?? null,
      normalizedRole: accessDecision.normalizedRole,
      centerId: accessDecision.userCenterId,
      childCenterId: accessDecision.childCenterId,
      decision: accessDecision.allowed ? 'allow' : 'deny',
      reason: accessDecision.reason,
      error: combinedLoadError,
    });
  }, [accessDecision, childId, combinedLoadError, currentUser?.role, failureKind]);

  const child = failureKind === 'ready' ? candidateChild : undefined;
  const room = classrooms.find((r) => r.id === child?.classroomId);
  const childPickups = pickups.filter((p) => p.childId === child?.id);
  const childMilestones = milestones.filter((m) => m.childId === child?.id);
  const canEditChild =
    Boolean(child) &&
    isRoleAuthorized(currentUser, 'edit_child_profile') &&
    accessDecision.allowed;

  const centerClassrooms = useMemo(() => {
    const userCenter = accessDecision.userCenterId;
    if (!userCenter) return classrooms;
    const matching = classrooms.filter((r) => (r.centerId ?? r.organizationId) === userCenter);
    return matching.length > 0 ? matching : classrooms;
  }, [accessDecision.userCenterId, classrooms]);

  const handleReturnHome = useCallback(() => {
    router.replace(resolveSafeHome());
  }, []);

  const openEditModal = useCallback(() => {
    if (!child) return;
    haptics.selection();
    setEditFirstName(child.firstName);
    setEditLastName(child.lastName);
    setEditDob(child.dob);
    setEditClassroomId(child.classroomId);
    setEditAllergies(child.allergies.join(', '));
    setEditMedicalNotes(child.medicalNotes ?? '');
    setEditStatus(child.enrollmentStatus);
    setEditError(null);
    setEditOpen(true);
  }, [child]);

  const handleSaveEdit = useCallback(async () => {
    if (!child) return;
    if (!editFirstName.trim()) {
      haptics.error();
      setEditError('First name is required.');
      firstNameRef.current?.focus();
      return;
    }

    setEditSaving(true);
    setEditError(null);
    const parsedAllergies = editAllergies
      .split(',')
      .map((item) => item.trim())
      .filter(Boolean);

    const res = await updateChildProfile(child.id, {
      firstName: editFirstName.trim(),
      lastName: editLastName.trim(),
      dob: editDob.trim() || child.dob,
      classroomId: editClassroomId || child.classroomId,
      allergies: parsedAllergies,
      medicalNotes: editMedicalNotes.trim() || null,
      enrollmentStatus: editStatus,
    });
    setEditSaving(false);

    if (!res.ok) {
      haptics.error();
      setEditError(res.error ?? 'Could not save child profile changes.');
      return;
    }

    haptics.success();
    setEditOpen(false);
    useToastStore.getState().show({ title: 'Child profile updated', tone: 'violet' });
  }, [
    child,
    editAllergies,
    editClassroomId,
    editDob,
    editFirstName,
    editLastName,
    editMedicalNotes,
    editStatus,
    updateChildProfile,
  ]);

  if (!child) {
    const restrictedSubtitle =
      accessDecision.reason === 'missing_user_center_id'
        ? 'Your account does not have an assigned center yet. Refresh your session or contact your administrator.'
        : accessDecision.reason === 'missing_child_center_id'
          ? 'This child record is missing a center assignment. Ask your center administrator to update it.'
          : accessDecision.reason === 'center_mismatch'
            ? 'This child belongs to a different center and cannot be viewed from your current workspace.'
            : accessDecision.reason === 'not_assigned_classroom'
              ? 'This child is enrolled in a classroom outside your current teacher assignments.'
              : accessDecision.reason === 'not_linked_guardian'
                ? 'This child profile is restricted to linked family guardians and authorized center staff.'
                : 'This child profile is outside your account permissions.';

    return (
      <View style={[styles.flex, { backgroundColor: colors.background, paddingTop: getSafeTopInset(insets.top) }]}>
        <StatusBar style="auto" />
        <ScrollView
          style={[styles.flex, { backgroundColor: colors.background }]}
          keyboardShouldPersistTaps="handled"
          bounces={Platform.OS === 'ios'}
          overScrollMode="auto"
          refreshControl={
            <RefreshControl
              refreshing={refreshing}
              onRefresh={handleRefresh}
              tintColor={colors.brandPrimary}
              colors={[colors.brandPrimary]}
            />
          }
          contentContainerStyle={[
            styles.container,
            {
              backgroundColor: colors.background,
              paddingTop: 12,
              paddingBottom: Math.max(insets.bottom, 16) + 28,
              paddingLeft: Math.max(20, insets.left + 12),
              paddingRight: Math.max(20, insets.right + 12),
            },
          ]}
        >
          <View style={styles.innerColumn}>
            <View style={styles.topRow}>
              <Text style={[styles.title, { color: colors.textPrimary }]}>Child Profile</Text>
              <Pressable
                accessibilityRole="button"
                accessibilityLabel="Close profile"
                onPress={() => safeBack()}
                style={[styles.closeBtn, { backgroundColor: colors.chipBg }]}
              >
                <X size={20} color={colors.textPrimary} />
              </Pressable>
            </View>

            {failureKind === 'loading' ? (
              <GlassCard style={styles.statusCard}>
                <ActivityIndicator size="large" color={colors.brandPrimary} />
                <Text style={[styles.section, { color: colors.textPrimary, textAlign: 'center' }]}>
                  Loading child profile…
                </Text>
                <Text style={[styles.meta, { color: colors.textSecondary, textAlign: 'center' }]}>
                  Verifying center permissions and pulling the latest care record.
                </Text>
              </GlassCard>
            ) : failureKind === 'load_error' ? (
              <View style={styles.fallbackActions}>
                <EmptyState
                  variant="error"
                  title="Couldn't load child profile"
                  subtitle={
                    __DEV__ && combinedLoadError
                      ? `${combinedLoadError} Tap Retry to reload.`
                      : 'There was a network or service error while loading this profile. Please try again.'
                  }
                />
                <GlassButton
                  label="Retry"
                  variant="primary"
                  loading={refreshing}
                  onPress={() => void handleRefresh()}
                />
                <GlassButton
                  label="Return to Home"
                  variant="secondary"
                  onPress={handleReturnHome}
                />
              </View>
            ) : failureKind === 'not_found' ? (
              <View style={styles.fallbackActions}>
                <EmptyState
                  variant="empty"
                  title="Child profile not found"
                  subtitle="We could not find this child record in your center directory."
                />
                <GlassButton label="Return to Home" onPress={handleReturnHome} />
              </View>
            ) : (
              <View style={styles.fallbackActions}>
                <EmptyState
                  variant="error"
                  title="Profile unavailable"
                  subtitle={restrictedSubtitle}
                />
                <GlassButton label="Return to Home" onPress={handleReturnHome} />
              </View>
            )}
          </View>
        </ScrollView>
      </View>
    );
  }

  const birthYear = Number(child.dob.slice(0, 4)) || 2023;
  const approxAge = Math.max(1, 2026 - birthYear);

  return (
    <View style={[styles.flex, { backgroundColor: colors.background, paddingTop: getSafeTopInset(insets.top) }]}>
      <StatusBar style="auto" />
      <KeyboardScreen
        modalSheet
        applyTopSafeArea={false}
        extraBottomPadding={28}
        innerStyle={styles.innerColumn}
        refreshControl={
          <RefreshControl
            refreshing={refreshing}
            onRefresh={handleRefresh}
            tintColor={colors.brandPrimary}
            colors={[colors.brandPrimary]}
          />
        }
        contentContainerStyle={[
          styles.container,
          {
            backgroundColor: colors.background,
            paddingTop: 12,
            paddingBottom: Math.max(insets.bottom, 16) + 28,
            paddingLeft: Math.max(20, insets.left + 12),
            paddingRight: Math.max(20, insets.right + 12),
          },
        ]}
      >
        <View style={styles.topRow}>
          <Text style={[styles.title, { color: colors.textPrimary }]}>Child Profile</Text>
          <View style={styles.topActions}>
            {canEditChild ? (
              <GlassButton
                label="Edit"
                variant="secondary"
                icon={<Pencil size={14} color={colors.textPrimary} />}
                onPress={openEditModal}
              />
            ) : null}
            <Pressable
              accessibilityRole="button"
              accessibilityLabel="Close profile"
              onPress={() => safeBack()}
              style={[styles.closeBtn, { backgroundColor: colors.chipBg }]}
            >
              <X size={20} color={colors.textPrimary} />
            </Pressable>
          </View>
        </View>

        {/* Hero Profile Card */}
        <GlassCard elevated style={styles.card}>
          <View style={styles.heroRow}>
            <CloudAvatar
              name={`${child.firstName} ${child.lastName}`}
              size={64}
              backgroundColor={colors.brandPrimary}
              ringColor={colors.brandLavender}
              showOnlineDot
            />
            <View style={styles.flex}>
              <Text style={[styles.childName, { color: colors.textPrimary }]}>
                {child.firstName} {child.lastName}
              </Text>
              <Text style={[styles.meta, { color: colors.textSecondary }]}>
                Age {approxAge} · {room?.name ?? 'Studio'} Class · DOB {child.dob}
              </Text>
              <View style={styles.badgeRow}>
                <CloudBadge label={room?.ageGroup ?? 'preschool'} tone="lavender" />
                <CloudBadge label={child.enrollmentStatus} tone="blush" />
              </View>
            </View>
          </View>

          {child.strengths && child.strengths.length > 0 ? (
            <View style={styles.strengthsWrap}>
              <Text style={[styles.subTitle, { color: colors.textSecondary }]}>
                Strengths & Interests
              </Text>
              <View style={styles.chipsRow}>
                {child.strengths.map((tag) => (
                  <CloudChip key={tag} label={tag} />
                ))}
              </View>
            </View>
          ) : null}
        </GlassCard>

        {/* Health Notes & Allergies */}
        <GlassCard style={styles.card}>
          <View style={styles.row}>
            <HeartPulse size={18} color={colors.brandPinkText} />
            <Text style={[styles.section, { color: colors.textPrimary }]}>Health & Safety Notes</Text>
          </View>
          {child.allergies.length > 0 ? (
            <View style={[styles.allergyBox, { backgroundColor: colors.surfaceTintedBlush }]}>
              <AlertTriangle size={15} color={colors.tintedBlushText} />
              <Text style={[styles.allergyText, { color: colors.tintedBlushText }]}>
                Allergies: {child.allergies.join(', ')}
              </Text>
            </View>
          ) : (
            <Text style={[styles.meta, { color: colors.textSecondary }]}>No listed allergies.</Text>
          )}
          <Text style={[styles.notes, { color: colors.textPrimary }]}>
            {child.medicalNotes || 'Carries a gentle rest routine; hydrated throughout outdoor studio.'}
          </Text>
        </GlassCard>

        {/* Development Milestones Timeline */}
        <GlassCard style={styles.card}>
          <View style={styles.row}>
            <Sparkles size={18} color={colors.brandPrimaryText} />
            <Text style={[styles.section, { color: colors.textPrimary }]}>
              Development Milestones
            </Text>
          </View>
          {childMilestones.length === 0 ? (
            <Text style={[styles.meta, { color: colors.textSecondary }]}>
              Milestones appear as teachers document growth moments.
            </Text>
          ) : (
            childMilestones.map((ms) => (
              <View key={ms.id} style={[styles.milestoneRow, { borderLeftColor: colors.brandPrimary }]}>
                <View style={styles.milestoneHeader}>
                  <CloudBadge label={ms.domain.toUpperCase()} tone="lavender" />
                  <Text style={[styles.meta, { color: colors.textMuted }]}>{ms.achievedAt}</Text>
                </View>
                <Text style={[styles.name, { color: colors.textPrimary }]}>{ms.title}</Text>
                <Text style={[styles.meta, { color: colors.textSecondary }]}>{ms.note}</Text>
              </View>
            ))
          )}
        </GlassCard>

        {/* Attendance Calendar Preview */}
        <GlassCard style={styles.card}>
          <View style={styles.row}>
            <Calendar size={18} color={colors.brandPrimaryText} />
            <Text style={[styles.section, { color: colors.textPrimary }]}>
              December Attendance Calendar
            </Text>
          </View>
          <View style={styles.calendarGrid}>
            {MONTH_DAYS.map((d) => {
              const bg =
                d.status === 'present'
                  ? colors.brandPrimary
                  : d.status === 'absent'
                    ? colors.brandPink
                    : d.status === 'upcoming'
                      ? colors.chipBg
                      : 'transparent';
              const textColor =
                d.status === 'present'
                  ? colors.textOnViolet
                  : d.status === 'absent'
                    ? colors.textOnBrightBlush
                    : colors.textSecondary;
              return (
                <View key={d.day} style={[styles.calCell, { backgroundColor: bg }]}>
                  <Text style={[styles.calDay, { color: textColor }]}>{d.day}</Text>
                </View>
              );
            })}
          </View>
          <View style={styles.legendRow}>
            <CloudBadge label="Present" tone="violet" />
            <CloudBadge label="Family Day" tone="blush" />
            <CloudBadge label="Upcoming" tone="lavender" />
          </View>
        </GlassCard>

        {/* Emergency Contacts */}
        <Text style={[styles.outerHeading, { color: colors.textPrimary }]}>Emergency Contacts</Text>
        {child.emergencyContacts.map((ec, idx) => (
          <GlassCard key={idx}>
            <View style={styles.row}>
              <Phone size={18} color={colors.brandPrimaryText} />
              <View>
                <Text style={[styles.name, { color: colors.textPrimary }]}>
                  {ec.name} ({ec.relation})
                </Text>
                <Text style={[styles.meta, { color: colors.textSecondary }]}>{ec.phone}</Text>
              </View>
            </View>
          </GlassCard>
        ))}

        {/* Authorized Pickups */}
        <Text style={[styles.outerHeading, { color: colors.textPrimary }]}>Authorized Pickups</Text>
        {childPickups.map((pk) => (
          <GlassCard key={pk.id}>
            <View style={styles.row}>
              <ShieldCheck size={18} color={colors.brandPrimaryText} />
              <View>
                <Text style={[styles.name, { color: colors.textPrimary }]}>
                  {pk.fullName} ({pk.relationship})
                </Text>
                <Text style={[styles.meta, { color: colors.textSecondary }]}>
                  PIN: {pk.pinCode} · QR: {pk.qrToken}
                </Text>
              </View>
            </View>
          </GlassCard>
        ))}
      </KeyboardScreen>

      <KeyboardModal
        visible={editOpen}
        onClose={() => {
          if (!editSaving) setEditOpen(false);
        }}
      >
        <Text style={[styles.modalTitle, { color: colors.textPrimary }]}>Edit Child Profile</Text>
        <FormInput
          ref={firstNameRef}
          preset="givenName"
          name="edit-child-first-name"
          label="First Name"
          value={editFirstName}
          onChangeText={(next) => {
            setEditFirstName(next);
            setEditError(null);
          }}
          nextFieldRef={lastNameRef}
        />
        <FormInput
          ref={lastNameRef}
          preset="name"
          textContentType="familyName"
          autoComplete="family-name"
          name="edit-child-last-name"
          label="Last Name"
          value={editLastName}
          onChangeText={setEditLastName}
          nextFieldRef={dobRef}
        />
        <FormInput
          ref={dobRef}
          preset="text"
          name="edit-child-dob"
          label="Date of Birth (YYYY-MM-DD)"
          value={editDob}
          onChangeText={setEditDob}
          autoCapitalize="none"
          autoCorrect={false}
          placeholder="2024-05-22"
          nextFieldRef={allergiesRef}
        />
        {centerClassrooms.length > 0 ? (
          <View style={styles.strengthsWrap}>
            <Text style={[styles.subTitle, { color: colors.textSecondary }]}>Classroom</Text>
            <View style={styles.chipsRow}>
              {centerClassrooms.map((rm) => (
                <CloudChip
                  key={rm.id}
                  label={rm.name}
                  selected={editClassroomId === rm.id}
                  onPress={() => setEditClassroomId(rm.id)}
                />
              ))}
            </View>
          </View>
        ) : null}
        <View style={styles.strengthsWrap}>
          <Text style={[styles.subTitle, { color: colors.textSecondary }]}>Enrollment Status</Text>
          <View style={styles.chipsRow}>
            {(['enrolled', 'waitlist', 'withdrawn', 'graduated'] as Child['enrollmentStatus'][]).map(
              (st) => (
                <CloudChip
                  key={st}
                  label={st}
                  tone="blush"
                  selected={editStatus === st}
                  onPress={() => setEditStatus(st)}
                />
              )
            )}
          </View>
        </View>
        <FormInput
          ref={allergiesRef}
          preset="text"
          name="edit-child-allergies"
          label="Allergies (comma separated)"
          value={editAllergies}
          onChangeText={setEditAllergies}
          placeholder="Peanut, Egg"
          nextFieldRef={notesRef}
        />
        <FormInput
          ref={notesRef}
          preset="multiline"
          name="edit-child-medical-notes"
          label="Medical & Care Notes"
          value={editMedicalNotes}
          onChangeText={setEditMedicalNotes}
          placeholder="Care instructions, inhaler, comfort cues…"
        />
        {editError ? (
          <Text style={[styles.meta, { color: colors.statusDanger }]}>{editError}</Text>
        ) : null}
        <View style={styles.modalBtnRow}>
          <GlassButton
            label="Cancel"
            variant="ghost"
            style={styles.flexBtn}
            onPress={() => setEditOpen(false)}
          />
          <GlassButton
            label="Save Changes"
            variant="primary"
            loading={editSaving}
            style={styles.flexBtn}
            onPress={() => void handleSaveEdit()}
          />
        </View>
      </KeyboardModal>
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flexGrow: 1 },
  innerColumn: { width: '100%', maxWidth: 720, alignSelf: 'center', gap: 14 },
  topRow: { flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'space-between', alignItems: 'center', gap: 10 },
  topActions: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  statusCard: { alignItems: 'center', gap: 12, paddingVertical: 28 },
  fallbackActions: { gap: 10 },
  modalTitle: { fontFamily: FontFamilies.bold, fontSize: 19 },
  modalBtnRow: { flexDirection: 'row', flexWrap: 'wrap', gap: 10 },
  flexBtn: { flexGrow: 1, minWidth: 120 },
  closeBtn: {
    width: 44,
    height: 44,
    borderRadius: 22,
    alignItems: 'center',
    justifyContent: 'center',
  },
  title: { flex: 1, flexShrink: 1, fontFamily: FontFamilies.bold, fontSize: 26 },
  card: { gap: 12 },
  flex: { flex: 1 },
  heroRow: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', gap: 14 },
  childName: { fontFamily: FontFamilies.bold, fontSize: 21 },
  badgeRow: { flexDirection: 'row', flexWrap: 'wrap', gap: 6, marginTop: 6 },
  strengthsWrap: { gap: 8, marginTop: 4 },
  subTitle: { fontFamily: FontFamilies.semibold, fontSize: 13 },
  chipsRow: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  row: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', gap: 10 },
  section: { flex: 1, fontFamily: FontFamilies.bold, fontSize: 16 },
  outerHeading: { fontFamily: FontFamilies.bold, fontSize: 16, marginTop: 4 },
  name: { fontFamily: FontFamilies.bold, fontSize: 15 },
  meta: { fontFamily: FontFamilies.regular, fontSize: 13, lineHeight: 19 },
  notes: { fontFamily: FontFamilies.medium, fontSize: 14, lineHeight: 21 },
  allergyBox: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    alignItems: 'center',
    gap: 8,
    paddingHorizontal: 12,
    paddingVertical: 8,
    borderRadius: Radii.md,
  },
  allergyText: { flex: 1, fontFamily: FontFamilies.bold, fontSize: 13 },
  milestoneRow: {
    borderLeftWidth: 3,
    paddingLeft: 12,
    paddingVertical: 4,
    gap: 4,
  },
  milestoneHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 8,
  },
  calendarGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
  },
  calCell: {
    width: 38,
    height: 38,
    borderRadius: 12,
    alignItems: 'center',
    justifyContent: 'center',
  },
  calDay: {
    fontFamily: FontFamilies.bold,
    fontSize: 13,
  },
  legendRow: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
});
