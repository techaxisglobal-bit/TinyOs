import { router } from 'expo-router';
import { Check, Plus, Search, Shield, Upload, UserMinus, UserPlus } from 'lucide-react-native';
import React, { memo, useCallback, useMemo, useRef, useState } from 'react';
import { Keyboard, Pressable, StyleSheet, Switch, Text, View, type ListRenderItem } from 'react-native';

import { FormInput, type FormInputHandle } from '@/components/FormInput';
import { KeyboardModal } from '@/components/KeyboardModal';
import { ScreenListShell } from '@/components/ScreenShell';
import {
  CloudAvatar,
  CloudBadge,
  CloudChip,
  CloudSegmentedTabs,
  EmptyState,
  FontFamilies,
  GlassButton,
  GlassCard,
  HorizontalChipScroller,
  useTheme,
} from '@/design-system';
import { useDebouncedValue } from '@/hooks/useDebouncedValue';
import { canAccessChild } from '@/lib/auth/rbac';
import { haptics } from '@/lib/haptics';
import type { Child, ManagedUserRecord } from '@/lib/types/domain';
import { useAppStore } from '@/stores/appStore';
import { useToastStore } from '@/stores/toastStore';

type DirectoryListItem =
  | { kind: 'child'; id: string; child: Child }
  | { kind: 'user'; id: string; user: ManagedUserRecord };

const DIRECTORY_STATUS_FILTERS = ['all', 'active', 'invited', 'inactive'] as const;
const directoryKeyExtractor = (item: DirectoryListItem) => `${item.kind}-${item.id}`;
const statusKeyExtractor = (st: (typeof DIRECTORY_STATUS_FILTERS)[number]) => st;

const DirectoryChildCard = memo(function DirectoryChildCard({
  child,
  roomName,
  onOpenProfile,
}: {
  child: Child;
  roomName?: string;
  onOpenProfile: (childId: string) => void;
}) {
  const { colors } = useTheme();
  const handlePress = useCallback(() => {
    onOpenProfile(child.id);
  }, [child.id, onOpenProfile]);

  return (
    <GlassCard onPress={handlePress}>
      <View style={styles.userRow}>
        <CloudAvatar
          name={`${child.firstName} ${child.lastName}`}
          size={44}
          backgroundColor={colors.brandLavender}
        />
        <View style={styles.flex}>
          <Text style={[styles.userName, { color: colors.textPrimary }]}>
            {child.firstName} {child.lastName}
          </Text>
          <Text style={[styles.userMeta, { color: colors.textSecondary }]}>
            {roomName ?? 'Room'} · DOB {child.dob}
          </Text>
        </View>
        <CloudBadge label={child.enrollmentStatus} tone="lavender" />
      </View>
    </GlassCard>
  );
});

const DirectoryUserCard = memo(function DirectoryUserCard({
  user,
  isSelected,
  onToggleSelect,
  onTogglePermission,
  onToggleStatus,
  onOpenInvites,
}: {
  user: ManagedUserRecord;
  isSelected: boolean;
  onToggleSelect: (id: string) => void;
  onTogglePermission: (id: string, key: 'canApproveCheckIn' | 'canManageBilling') => void;
  onToggleStatus: (user: ManagedUserRecord) => void;
  onOpenInvites: () => void;
}) {
  const { colors } = useTheme();

  const handleSelect = useCallback(() => {
    onToggleSelect(user.id);
  }, [onToggleSelect, user.id]);

  const handleCheckInPerm = useCallback(() => {
    onTogglePermission(user.id, 'canApproveCheckIn');
  }, [onTogglePermission, user.id]);

  const handleBillingPerm = useCallback(() => {
    onTogglePermission(user.id, 'canManageBilling');
  }, [onTogglePermission, user.id]);

  const handleToggleStatus = useCallback(() => {
    onToggleStatus(user);
  }, [onToggleStatus, user]);

  return (
    <GlassCard style={styles.userCard}>
      <View style={styles.userRow}>
        <Pressable
          accessibilityRole="checkbox"
          accessibilityState={{ checked: isSelected }}
          onPress={handleSelect}
          style={({ pressed }) => [
            styles.checkbox,
            {
              backgroundColor: isSelected ? colors.brandPrimary : colors.chipBg,
              borderColor: isSelected ? colors.brandPrimary : colors.cardBorder,
            },
            pressed && styles.pressedScale,
          ]}
        >
          {isSelected ? <Check size={14} color={colors.textOnViolet} /> : null}
        </Pressable>

        <CloudAvatar
          name={user.fullName}
          size={44}
          backgroundColor={user.status === 'active' ? colors.brandPrimary : colors.brandLavender}
          showOnlineDot={user.status === 'active'}
        />

        <View style={styles.flex}>
          <View style={styles.rowBetween}>
            <Text style={[styles.userName, { color: colors.textPrimary }]}>{user.fullName}</Text>
            <CloudBadge
              label={user.status}
              tone={
                user.status === 'active'
                  ? 'lavender'
                  : user.status === 'invited'
                    ? 'blush'
                    : 'navy'
              }
            />
          </View>
          <Text style={[styles.userMeta, { color: colors.textSecondary }]}>
            {user.email} · {user.classroomName ?? 'Center'}
          </Text>
        </View>
      </View>

      <View style={[styles.permBox, { borderTopColor: colors.divider }]}>
        <View style={styles.rowBetween}>
          <View style={styles.permLabelRow}>
            <Shield size={14} color={colors.brandPrimaryText} />
            <Text style={[styles.permText, { color: colors.textPrimary }]}>
              Approve Check-In
            </Text>
          </View>
          <Switch
            value={user.canApproveCheckIn}
            trackColor={{ true: colors.switchTrackTrue, false: colors.switchTrackFalse }}
            thumbColor={colors.textOnViolet}
            onValueChange={handleCheckInPerm}
          />
        </View>

        <View style={styles.rowBetween}>
          <Text style={[styles.permText, { color: colors.textPrimary }]}>
            Manage Billing & Receipts
          </Text>
          <Switch
            value={user.canManageBilling}
            trackColor={{ true: colors.switchTrackTrue, false: colors.switchTrackFalse }}
            thumbColor={colors.textOnViolet}
            onValueChange={handleBillingPerm}
          />
        </View>

        <View style={styles.actionsRow}>
          <GlassButton
            label={user.status === 'inactive' ? 'Reactivate' : 'Deactivate'}
            variant={user.status === 'inactive' ? 'secondary' : 'ghost'}
            onPress={handleToggleStatus}
            style={styles.smallBtn}
          />
          <GlassButton
            label="Invites Console"
            variant="secondary"
            onPress={onOpenInvites}
            style={styles.smallBtn}
          />
        </View>
      </View>
    </GlassCard>
  );
});

export default function OwnerUsersScreen() {
  const { colors } = useTheme();

  const currentUser = useAppStore((s) => s.currentUser);
  const managedUsers = useAppStore((s) => s.managedUsers);
  const children = useAppStore((s) => s.children);
  const classrooms = useAppStore((s) => s.classrooms);
  const addManagedUser = useAppStore((s) => s.addManagedUser);
  const addChild = useAppStore((s) => s.addChild);
  const toggleManagedUserStatus = useAppStore((s) => s.toggleManagedUserStatus);
  const bulkDeactivateUsers = useAppStore((s) => s.bulkDeactivateUsers);
  const toggleUserPermission = useAppStore((s) => s.toggleUserPermission);

  const [segment, setSegment] = useState<'parents' | 'teachers' | 'children'>('parents');
  const [search, setSearch] = useState('');
  const debouncedSearch = useDebouncedValue(search, 160);
  const [statusFilter, setStatusFilter] = useState<'all' | 'active' | 'invited' | 'inactive'>('all');
  const [selectedIds, setSelectedIds] = useState<string[]>([]);
  const [addOpen, setAddOpen] = useState(false);

  const [newName, setNewName] = useState('');
  const [newEmail, setNewEmail] = useState('');
  const [newRole, setNewRole] = useState<ManagedUserRecord['role']>('parent');
  const [newRoom, setNewRoom] = useState('Saplings');
  const [nameError, setNameError] = useState<string | null>(null);
  const searchRef = useRef<FormInputHandle>(null);
  const nameRef = useRef<FormInputHandle>(null);
  const emailRef = useRef<FormInputHandle>(null);
  const roomRef = useRef<FormInputHandle>(null);

  const q = useMemo(() => debouncedSearch.trim().toLowerCase(), [debouncedSearch]);

  const classroomNameById = useMemo(
    () => new Map(classrooms.map((c) => [c.id, c.name])),
    [classrooms]
  );

  const selectedIdSet = useMemo(() => new Set(selectedIds), [selectedIds]);

  const filteredUsers = useMemo(() => {
    const roleMatch = segment === 'parents' ? 'parent' : 'teacher';
    return managedUsers.filter((u) => {
      if (u.role !== roleMatch && !(segment === 'teachers' && u.role === 'director')) {
        return false;
      }
      if (statusFilter !== 'all' && u.status !== statusFilter) return false;
      if (q && !u.fullName.toLowerCase().includes(q) && !u.email.toLowerCase().includes(q)) {
        return false;
      }
      return true;
    });
  }, [managedUsers, q, segment, statusFilter]);

  const accessibleChildren = useMemo(
    () =>
      children.filter((c) => (currentUser ? canAccessChild(currentUser, c) : true)),
    [children, currentUser]
  );

  const filteredChildren = useMemo(() => {
    return accessibleChildren.filter((c) => {
      const name = `${c.firstName} ${c.lastName}`.toLowerCase();
      return !q || name.includes(q);
    });
  }, [accessibleChildren, q]);

  const toggleSelect = useCallback((id: string) => {
    haptics.selection();
    setSelectedIds((prev) => (prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id]));
  }, []);

  const handleOpenProfile = useCallback((childId: string) => {
    router.push({ pathname: '/child/[childId]', params: { childId } });
  }, []);

  const handleToggleUserStatus = useCallback(
    (user: ManagedUserRecord) => {
      toggleManagedUserStatus(user.id);
      useToastStore.getState().show({
        title: `${user.fullName} ${user.status === 'inactive' ? 'reactivated' : 'deactivated'}`,
        tone: 'lavender',
      });
    },
    [toggleManagedUserStatus]
  );

  const handleOpenInvites = useCallback(() => {
    router.push('/invites');
  }, []);

  const handleAddUser = useCallback(() => {
    if (!newName.trim()) {
      haptics.error();
      setNameError('Enter a full name before saving.');
      nameRef.current?.focus();
      return;
    }
    haptics.success();
    if (segment === 'children') {
      const parts = newName.trim().split(/\s+/);
      addChild({
        firstName: parts[0] ?? 'Child',
        lastName: parts.slice(1).join(' ') || 'Learner',
        dob: '2023-06-15',
        classroomId: classrooms[0]?.id ?? '',
        allergies: [],
      });
    } else {
      addManagedUser({
        fullName: newName.trim(),
        email: newEmail.trim() || `${newName.trim().toLowerCase().replace(/\s+/g, '.')}@sunnybrook.demo`,
        role: newRole,
        classroomName: newRoom.trim(),
      });
    }
    setNewName('');
    setNewEmail('');
    setNameError(null);
    setAddOpen(false);
    useToastStore.getState().show({ title: 'Directory updated cleanly', tone: 'violet' });
  }, [addChild, addManagedUser, classrooms, newEmail, newName, newRole, newRoom, segment]);

  const listData = useMemo<DirectoryListItem[]>(
    () =>
      segment === 'children'
        ? filteredChildren.map((child) => ({ kind: 'child', id: child.id, child }))
        : filteredUsers.map((user) => ({ kind: 'user', id: user.id, user })),
    [filteredChildren, filteredUsers, segment]
  );

  const renderStatusChip = useCallback(
    (st: (typeof DIRECTORY_STATUS_FILTERS)[number]) => (
      <CloudChip
        label={st.charAt(0).toUpperCase() + st.slice(1)}
        selected={statusFilter === st}
        onPress={() => setStatusFilter(st)}
      />
    ),
    [statusFilter]
  );

  const handleSegmentChange = useCallback((next: 'parents' | 'teachers' | 'children') => {
    setSegment(next);
    setSelectedIds([]);
  }, []);

  const handleBulkDeactivate = useCallback(() => {
    bulkDeactivateUsers(selectedIds);
    setSelectedIds([]);
    useToastStore.getState().show({ title: 'Selected users deactivated', tone: 'blush' });
  }, [bulkDeactivateUsers, selectedIds]);

  const listHeader = useMemo(
    () => (
      <View style={styles.headerBlock}>
        <CloudSegmentedTabs
          items={[
            { key: 'parents', label: 'Parents' },
            { key: 'teachers', label: 'Teachers' },
            { key: 'children', label: `Children (${accessibleChildren.length})` },
          ]}
          value={segment}
          onChange={handleSegmentChange}
        />

        <FormInput
          ref={searchRef}
          preset="text"
          name="directory-search"
          label="Search directory"
          value={search}
          onChangeText={setSearch}
          autoCapitalize="none"
          autoCorrect={false}
          returnKeyType="search"
          clearButtonMode="while-editing"
          onSubmitEditing={Keyboard.dismiss}
          placeholder="Search by name, email, or room…"
          rightAccessory={<Search size={16} color={colors.textMuted} />}
        />

        {segment !== 'children' ? (
          <HorizontalChipScroller
            data={DIRECTORY_STATUS_FILTERS}
            keyExtractor={statusKeyExtractor}
            selectedKey={statusFilter}
            style={styles.horizontalScroll}
            contentContainerStyle={styles.filterHorizontalRow}
            renderItem={renderStatusChip}
          />
        ) : null}

        {selectedIds.length > 0 ? (
          <GlassCard tintColor={colors.surfaceTintedBlush}>
            <View style={styles.bulkRow}>
              <Text style={[styles.bulkText, { color: colors.tintedBlushText }]}>
                {selectedIds.length} user(s) selected
              </Text>
              <GlassButton
                label="Bulk Deactivate"
                variant="danger"
                icon={<UserMinus size={14} color={colors.textOnViolet} />}
                onPress={handleBulkDeactivate}
              />
            </View>
          </GlassCard>
        ) : null}

        {segment === 'children' ? (
          <View style={styles.rowBetween}>
            <Text style={[styles.sectionTitle, { color: colors.textPrimary }]}>
              Enrolled Learners ({filteredChildren.length})
            </Text>
            <GlassButton
              label="CSV / Roster"
              variant="secondary"
              icon={<Upload size={14} color={colors.textPrimary} />}
              onPress={() => router.push('/attendance')}
            />
          </View>
        ) : null}
      </View>
    ),
    [
      accessibleChildren.length,
      colors.surfaceTintedBlush,
      colors.textMuted,
      colors.textOnViolet,
      colors.textPrimary,
      colors.tintedBlushText,
      filteredChildren.length,
      handleBulkDeactivate,
      handleSegmentChange,
      renderStatusChip,
      search,
      segment,
      selectedIds.length,
      statusFilter,
    ]
  );

  const renderItem = useCallback<ListRenderItem<DirectoryListItem>>(
    ({ item }) => {
      if (item.kind === 'child') {
        return (
          <DirectoryChildCard
            child={item.child}
            roomName={classroomNameById.get(item.child.classroomId)}
            onOpenProfile={handleOpenProfile}
          />
        );
      }
      return (
        <DirectoryUserCard
          user={item.user}
          isSelected={selectedIdSet.has(item.user.id)}
          onToggleSelect={toggleSelect}
          onTogglePermission={toggleUserPermission}
          onToggleStatus={handleToggleUserStatus}
          onOpenInvites={handleOpenInvites}
        />
      );
    },
    [
      classroomNameById,
      handleOpenInvites,
      handleOpenProfile,
      handleToggleUserStatus,
      selectedIdSet,
      toggleSelect,
      toggleUserPermission,
    ]
  );

  return (
    <ScreenListShell<DirectoryListItem>
      title="User Management"
      subtitle="Parents, educators, children & role permissions"
      rightSlot={
        <GlassButton
          label={segment === 'children' ? 'Add Child' : 'Add User'}
          variant="primary"
          icon={<UserPlus size={15} color={colors.textOnViolet} />}
          onPress={() => {
            setNewRole(segment === 'teachers' ? 'teacher' : 'parent');
            setNameError(null);
            setAddOpen(true);
          }}
        />
      }
      data={listData}
      keyExtractor={directoryKeyExtractor}
      extraData={selectedIds}
      listHeader={listHeader}
      ListEmptyComponent={
        <EmptyState
          variant="empty"
          title={segment === 'children' ? 'No matching learners' : 'No matching accounts'}
          subtitle="Clear filters or invite a new teacher or family member."
        />
      }
      renderItem={renderItem}
      overlayChildren={
        <KeyboardModal
          visible={addOpen}
          onClose={() => {
            setNameError(null);
            setAddOpen(false);
          }}
        >
          <Text style={[styles.modalTitle, { color: colors.textPrimary }]}>
            {segment === 'children' ? 'Add Child Enrollment' : 'Invite / Add User'}
          </Text>
          <FormInput
            ref={nameRef}
            preset="name"
            name="directory-add-fullname"
            label="Full Name"
            value={newName}
            onChangeText={(next) => {
              setNewName(next);
              setNameError(null);
            }}
            placeholder={segment === 'children' ? 'Nora Kim' : 'Samira Patel'}
            nextFieldRef={segment === 'children' ? undefined : emailRef}
            returnKeyType={segment === 'children' ? 'done' : 'next'}
            blurOnSubmit={segment === 'children'}
            onSubmitEditing={() => {
              if (segment === 'children') {
                handleAddUser();
              }
            }}
            error={nameError ?? undefined}
          />
          {segment !== 'children' ? (
            <>
              <FormInput
                ref={emailRef}
                preset="email"
                name="directory-add-email"
                label="Email"
                value={newEmail}
                onChangeText={setNewEmail}
                placeholder="samira@sunnybrook.demo"
                nextFieldRef={roomRef}
              />
              <View style={styles.filterRow}>
                {(['parent', 'teacher', 'director'] as const).map((r) => (
                  <CloudChip
                    key={r}
                    label={r === 'director' ? 'Owner' : r}
                    selected={newRole === r}
                    onPress={() => setNewRole(r)}
                  />
                ))}
              </View>
              <FormInput
                ref={roomRef}
                preset="text"
                autoCapitalize="words"
                name="directory-add-room"
                label="Assigned Classroom"
                value={newRoom}
                onChangeText={setNewRoom}
                returnKeyType="done"
                onSubmitEditing={handleAddUser}
              />
            </>
          ) : null}
          <View style={styles.actionsRow}>
            <GlassButton label="Cancel" variant="ghost" style={styles.smallBtn} onPress={() => setAddOpen(false)} />
            <GlassButton label="Save" variant="primary" icon={<Plus size={15} color={colors.textOnViolet} />} style={styles.smallBtn} onPress={handleAddUser} />
          </View>
        </KeyboardModal>
      }
    />
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1, minWidth: 0 },
  headerBlock: { gap: 12 },
  horizontalScroll: { flexGrow: 0, flexShrink: 0 },
  filterHorizontalRow: { flexDirection: 'row', alignItems: 'center', gap: 8, paddingVertical: 4, paddingHorizontal: 2 },
  filterRow: { flexDirection: 'row', alignItems: 'center', flexWrap: 'wrap', gap: 8, paddingVertical: 4 },
  bulkRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: 10 },
  bulkText: { fontFamily: FontFamilies.bold, fontSize: 14 },
  rowBetween: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: 8 },
  sectionTitle: { fontFamily: FontFamilies.bold, fontSize: 16 },
  userCard: { gap: 10 },
  userRow: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  checkbox: {
    width: 24,
    height: 24,
    borderRadius: 8,
    borderWidth: 1.5,
    alignItems: 'center',
    justifyContent: 'center',
  },
  pressedScale: {
    opacity: 0.78,
    transform: [{ scale: 0.94 }],
  },
  userName: { fontFamily: FontFamilies.bold, fontSize: 15 },
  userMeta: { fontFamily: FontFamilies.regular, fontSize: 12, marginTop: 2 },
  permBox: { borderTopWidth: 1, paddingTop: 10, gap: 8 },
  permLabelRow: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  permText: { fontFamily: FontFamilies.semibold, fontSize: 13 },
  actionsRow: { flexDirection: 'row', flexWrap: 'wrap', gap: 8, marginTop: 4 },
  smallBtn: { flexGrow: 1, minWidth: 110 },
  modalTitle: { fontFamily: FontFamilies.bold, fontSize: 18 },
});
