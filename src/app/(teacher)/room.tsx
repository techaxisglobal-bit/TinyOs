import { router } from 'expo-router';
import {
  AlertTriangle,
  Check,
  CheckCircle2,
  QrCode,
  ShieldCheck,
  UserCheck,
  UserX,
} from 'lucide-react-native';
import React, { memo, useCallback, useMemo, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { PixelRatio, Pressable, StyleSheet, Text, useWindowDimensions, View, type ListRenderItem } from 'react-native';
import Swipeable, { SwipeDirection } from 'react-native-gesture-handler/ReanimatedSwipeable';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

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
  HoldCheckInBubble,
  HorizontalChipScroller,
  ProgressRing,
  Radii,
  useTheme,
} from '@/design-system';
import { getAccessibleClassrooms } from '@/lib/auth/rbac';
import { haptics } from '@/lib/haptics';
import type { AttendanceRecord, AttendanceStatus, Child, Classroom } from '@/lib/types/domain';
import { computeClassroomRatio, useAppStore } from '@/stores/appStore';
import { useToastStore } from '@/stores/toastStore';

const rosterKeyExtractor = (item: Child) => item.id;
const roomKeyExtractor = (roomItem: Classroom) => roomItem.id;
const ROSTER_ROW_ESTIMATED_HEIGHT = 90;
const ROSTER_ITEM_GAP = 10;

const getRosterItemLayout = (_data: ArrayLike<Child> | null | undefined, index: number) => ({
  length: ROSTER_ROW_ESTIMATED_HEIGHT,
  offset: (ROSTER_ROW_ESTIMATED_HEIGHT + ROSTER_ITEM_GAP) * index,
  index,
});

interface RosterRowCardProps {
  child: Child;
  status: AttendanceStatus | 'not_arrived';
  onOpenProfile: (childId: string) => void;
  onCheckIn: (childId: string) => void;
  onOpenCheckout: (child: Child) => void;
  onMarkAbsent: (child: Child) => void;
}

const RosterRowCard = memo(function RosterRowCard({
  child,
  status,
  onOpenProfile,
  onCheckIn,
  onOpenCheckout,
  onMarkAbsent,
}: RosterRowCardProps) {
  const { colors } = useTheme();
  const isPresent = status === 'checked_in';
  const isAbsent = status === 'absent';

  const toggleTextColor = isPresent
    ? colors.textOnViolet
    : isAbsent
      ? colors.textOnBrightBlush
      : colors.chipText;

  const renderLeftActions = useCallback(
    () => (
      <View style={[styles.swipeAction, { backgroundColor: colors.brandPrimary }]}>
        <UserCheck size={18} color={colors.textOnViolet} />
        <Text style={[styles.swipeLabel, { color: colors.textOnViolet }]}>Present</Text>
      </View>
    ),
    [colors.brandPrimary, colors.textOnViolet]
  );

  const renderRightActions = useCallback(
    () => (
      <View style={[styles.swipeAction, { backgroundColor: colors.brandPink }]}>
        <UserX size={18} color={colors.textOnBrightBlush} />
        <Text style={[styles.swipeLabel, { color: colors.textOnBrightBlush }]}>Absent</Text>
      </View>
    ),
    [colors.brandPink, colors.textOnBrightBlush]
  );

  const handleSwipeOpen = useCallback(
    (direction: SwipeDirection) => {
      if (direction === SwipeDirection.LEFT) {
        onCheckIn(child.id);
      } else {
        onMarkAbsent(child);
      }
    },
    [child, onCheckIn, onMarkAbsent]
  );

  const handleCardPress = useCallback(() => {
    onOpenProfile(child.id);
  }, [child.id, onOpenProfile]);

  const handleTogglePress = useCallback(() => {
    haptics.medium();
    if (isPresent) {
      onOpenCheckout(child);
    } else {
      onCheckIn(child.id);
    }
  }, [child, isPresent, onCheckIn, onOpenCheckout]);

  return (
    <Swipeable
      friction={1.5}
      dragOffsetFromLeft={24}
      dragOffsetFromRight={-24}
      overshootLeft={false}
      overshootRight={false}
      renderLeftActions={renderLeftActions}
      renderRightActions={renderRightActions}
      onSwipeableOpen={handleSwipeOpen}
    >
      <GlassCard onPress={handleCardPress} style={styles.rosterCard}>
        <View style={styles.rosterRow}>
          <View style={styles.rosterIdentity}>
            <CloudAvatar
              name={`${child.firstName} ${child.lastName}`}
              size={44}
              backgroundColor={isPresent ? colors.brandPrimary : colors.brandLavender}
              showOnlineDot={isPresent}
            />
            <View style={styles.rosterInfo}>
              <View style={styles.rosterTitleRow}>
                <Text style={[styles.rosterName, { color: colors.textPrimary }]}>
                  {child.firstName} {child.lastName}
                </Text>
                {child.allergies.length > 0 ? (
                  <CloudBadge label={child.allergies[0]} tone="blush" />
                ) : null}
              </View>
              <Text style={[styles.rosterMeta, { color: colors.textSecondary }]}>
                {isPresent
                  ? 'Present · Tap toggle or swipe'
                  : isAbsent
                    ? 'Absent · Swipe left for Present'
                    : status === 'checked_out'
                      ? 'Picked Up'
                      : 'Expected · Swipe right to check in'}
              </Text>
            </View>
          </View>

          <Pressable
            accessibilityRole="button"
            accessibilityLabel={`Toggle attendance for ${child.firstName}`}
            onPress={handleTogglePress}
            style={({ pressed }) => [
              styles.togglePill,
              {
                backgroundColor: isPresent
                  ? colors.brandPrimary
                  : isAbsent
                    ? colors.brandPink
                    : colors.chipBg,
              },
              pressed && styles.pressedScale,
            ]}
          >
            {isPresent ? (
              <Check size={16} color={colors.textOnViolet} />
            ) : (
              <UserCheck size={16} color={toggleTextColor} />
            )}
            <Text style={[styles.toggleText, { color: toggleTextColor }]}>
              {isPresent ? 'Present' : isAbsent ? 'Absent' : 'Mark In'}
            </Text>
          </Pressable>
        </View>
      </GlassCard>
    </Swipeable>
  );
});

export default function TeacherRoomScreen() {
  const { t } = useTranslation();
  const { colors } = useTheme();

  const currentUser = useAppStore((s) => s.currentUser);
  const classrooms = useAppStore((s) => s.classrooms);
  const children = useAppStore((s) => s.children);
  const attendance = useAppStore((s) => s.attendance);
  const pickups = useAppStore((s) => s.pickups);
  const announcements = useAppStore((s) => s.announcements);
  const activeClassroomId = useAppStore((s) => s.activeClassroomId);
  const setActiveClassroomId = useAppStore((s) => s.setActiveClassroomId);
  const checkInChild = useAppStore((s) => s.checkInChild);
  const checkOutChild = useAppStore((s) => s.checkOutChild);
  const reportParentAbsence = useAppStore((s) => s.reportParentAbsence);

  const { width } = useWindowDimensions();
  const insets = useSafeAreaInsets();
  const fontScale = PixelRatio.getFontScale?.() ?? 1;
  const rawColumns = width >= 900 ? 4 : width >= 600 ? 3 : 2;
  const numColumns = fontScale >= 1.5 && width < 400 ? 1 : rawColumns;
  const gridContainerWidth = Math.min(840, Math.max(240, width - Math.max(36, insets.left + insets.right + 24)));
  const bubbleItemWidth =
    numColumns === 1
      ? gridContainerWidth
      : Math.floor((gridContainerWidth - (numColumns - 1) * 12) / numColumns);

  const [viewMode, setViewMode] = useState<'roster' | 'bubbles'>('roster');
  const [checkoutChild, setCheckoutChild] = useState<Child | null>(null);

  const visibleRooms = useMemo(
    () => getAccessibleClassrooms(currentUser, classrooms),
    [classrooms, currentUser]
  );
  const room = useMemo(
    () => visibleRooms.find((c) => c.id === activeClassroomId) ?? visibleRooms[0],
    [activeClassroomId, visibleRooms]
  );
  const roomChildren = useMemo(
    () => children.filter((c) => c.classroomId === room?.id),
    [children, room?.id]
  );

  const attendanceByChildId = useMemo(() => {
    const map = new Map<string, AttendanceRecord>();
    for (const rec of attendance) {
      map.set(rec.childId, rec);
    }
    return map;
  }, [attendance]);

  const ratio = useMemo(
    () =>
      room
        ? computeClassroomRatio(room, attendance)
        : { presentCount: 0, staffCount: 1, maxAllowed: 4, isOverRatio: false, utilization: 0 },
    [attendance, room]
  );

  const childPickups = useMemo(
    () => pickups.filter((p) => p.childId === checkoutChild?.id),
    [checkoutChild?.id, pickups]
  );
  const attendancePct =
    roomChildren.length > 0 ? ratio.presentCount / roomChildren.length : 0;

  const handleQuickMarkAll = useCallback(() => {
    haptics.success();
    roomChildren.forEach((c) => {
      const rec = attendanceByChildId.get(c.id);
      if (rec?.status !== 'checked_in') {
        checkInChild(c.id, 'tap');
      }
    });
    useToastStore.getState().show({
      title: `Marked ${roomChildren.length} learners present`,
      tone: 'violet',
    });
  }, [attendanceByChildId, checkInChild, roomChildren]);

  const handleOpenProfile = useCallback((childId: string) => {
    router.push({ pathname: '/child/[childId]', params: { childId } });
  }, []);

  const handleSwipeCheckIn = useCallback(
    (childId: string) => {
      haptics.success();
      checkInChild(childId, 'tap');
      const target = roomChildren.find((c) => c.id === childId);
      if (target) {
        useToastStore.getState().show({ title: `${target.firstName} checked in`, tone: 'violet' });
      }
    },
    [checkInChild, roomChildren]
  );

  const handleSwipeMarkAbsent = useCallback(
    (child: Child) => {
      haptics.warning();
      reportParentAbsence(child.id, 'Marked absent in roster');
      useToastStore.getState().show({ title: `${child.firstName} marked absent`, tone: 'blush' });
    },
    [reportParentAbsence]
  );

  const handleBubbleCompleteCheckIn = useCallback(
    (childId: string) => {
      checkInChild(childId, 'hold');
    },
    [checkInChild]
  );

  const handleAssignActivity = useCallback(() => {
    router.push('/(teacher)/activities');
  }, []);

  const handleOpenKiosk = useCallback(() => {
    haptics.light();
    router.push('/kiosk');
  }, []);

  const renderRoomChip = useCallback(
    (c: Classroom) => (
      <CloudChip
        label={c.name}
        selected={c.id === room?.id}
        onPress={() => setActiveClassroomId(c.id)}
      />
    ),
    [room?.id, setActiveClassroomId]
  );

  const activeColumns = viewMode === 'bubbles' ? numColumns : 1;

  const renderItem = useCallback<ListRenderItem<Child>>(
    ({ item }) => {
      const rec = attendanceByChildId.get(item.id);
      if (viewMode === 'roster') {
        return (
          <RosterRowCard
            child={item}
            status={rec?.status ?? 'not_arrived'}
            onOpenProfile={handleOpenProfile}
            onCheckIn={handleSwipeCheckIn}
            onOpenCheckout={setCheckoutChild}
            onMarkAbsent={handleSwipeMarkAbsent}
          />
        );
      }
      return (
        <View style={{ width: bubbleItemWidth }}>
          <HoldCheckInBubble
            child={item}
            status={rec?.status ?? 'not_arrived'}
            pendingSync={rec?.syncStatus === 'pending'}
            onCompleteCheckIn={handleBubbleCompleteCheckIn}
            onTapCheckedIn={setCheckoutChild}
            onOpenProfile={handleOpenProfile}
          />
        </View>
      );
    },
    [
      attendanceByChildId,
      bubbleItemWidth,
      handleBubbleCompleteCheckIn,
      handleOpenProfile,
      handleSwipeCheckIn,
      handleSwipeMarkAbsent,
      viewMode,
    ]
  );

  const listHeader = useMemo(
    () => (
      <View style={styles.headerBlock}>
        {/* Classroom Selector Pills */}
        <HorizontalChipScroller
          testID="saplings-chips-scroller"
          data={visibleRooms}
          keyExtractor={roomKeyExtractor}
          selectedKey={room?.id ?? null}
          style={styles.roomTabsScroller}
          contentContainerStyle={styles.roomTabs}
          renderItem={renderRoomChip}
        />

        {/* Teacher Dashboard Hero: Quick-Mark + Ratio Alert + Pending Tasks */}
        <GlassCard
          elevated
          tintColor={ratio.isOverRatio ? colors.surfaceTintedBlush : undefined}
          style={styles.ratioCard}
        >
          <View style={styles.heroRow}>
            <ProgressRing
              progress={attendancePct}
              size={84}
              caption="Present"
              accentColor={ratio.isOverRatio ? colors.brandPinkText : colors.brandPrimary}
            />
            <View style={styles.flex}>
              <View style={styles.heroBadges}>
                <CloudBadge
                  label={ratio.isOverRatio ? 'Over Ratio Alert' : 'Ratio Healthy'}
                  tone={ratio.isOverRatio ? 'blush' : 'lavender'}
                  dot
                />
                <CloudBadge label={`${announcements.length} Alerts`} tone="lavender" />
              </View>
              <Text
                style={[
                  styles.ratioNum,
                  { color: ratio.isOverRatio ? colors.tintedBlushText : colors.textPrimary },
                ]}
              >
                {ratio.presentCount} / {ratio.maxAllowed} capacity ({room?.targetRatioChildren}:1)
              </Text>
              <Text
                style={[
                  styles.ratioSub,
                  { color: ratio.isOverRatio ? colors.tintedBlushMuted : colors.textSecondary },
                ]}
              >
                Pending: Afternoon observations & 4:45 PM End-of-Day reports
              </Text>
            </View>
            {ratio.isOverRatio ? (
              <AlertTriangle size={22} color={colors.brandPinkText} />
            ) : (
              <ShieldCheck size={22} color={colors.brandPrimaryText} />
            )}
          </View>

          <View style={styles.quickActionRow}>
            <GlassButton
              label="Quick-Mark Present"
              variant="primary"
              icon={<CheckCircle2 size={15} color={colors.textOnViolet} />}
              onPress={handleQuickMarkAll}
              style={styles.quickBtn}
            />
            <GlassButton
              label="Assign Activity"
              variant="secondary"
              onPress={handleAssignActivity}
              style={styles.quickBtn}
            />
          </View>
        </GlassCard>

        <View style={styles.modeWrap}>
          <CloudSegmentedTabs
            items={[
              { key: 'roster', label: 'Swipe Attendance Roster' },
              { key: 'bubbles', label: 'Hold Bubbles' },
            ]}
            value={viewMode}
            onChange={setViewMode}
          />
        </View>
      </View>
    ),
    [
      announcements.length,
      attendancePct,
      colors.brandPinkText,
      colors.brandPrimary,
      colors.brandPrimaryText,
      colors.surfaceTintedBlush,
      colors.textOnViolet,
      colors.textPrimary,
      colors.textSecondary,
      colors.tintedBlushMuted,
      colors.tintedBlushText,
      handleAssignActivity,
      handleQuickMarkAll,
      ratio.isOverRatio,
      ratio.maxAllowed,
      ratio.presentCount,
      renderRoomChip,
      room?.id,
      room?.targetRatioChildren,
      viewMode,
      visibleRooms,
    ]
  );

  return (
    <ScreenListShell<Child>
      listKey={`saplings-${viewMode}-${activeColumns}`}
      title={room?.name ?? 'Teacher Home'}
      subtitle={`Welcome, ${currentUser?.fullName?.split(' ')[0] ?? 'Elena'} · Studio Roster`}
      rightSlot={
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={t('teacher.kioskMode')}
          onPress={handleOpenKiosk}
          style={({ pressed }) => [
            styles.kioskBtn,
            { backgroundColor: colors.cardBg, borderColor: colors.cardBorder },
            pressed && styles.pressedScale,
          ]}
        >
          <QrCode size={16} color={colors.brandPrimaryText} />
        </Pressable>
      }
      data={roomChildren}
      keyExtractor={rosterKeyExtractor}
      numColumns={activeColumns}
      itemGap={viewMode === 'bubbles' ? 12 : ROSTER_ITEM_GAP}
      extraData={attendanceByChildId}
      getItemLayout={viewMode === 'roster' && fontScale <= 1.15 ? getRosterItemLayout : undefined}
      listHeader={listHeader}
      ListEmptyComponent={
        <EmptyState
          variant="empty"
          title="No children in this classroom yet"
          subtitle="Select another room pill above or pull down to sync enrollment."
        />
      }
      renderItem={renderItem}
      overlayChildren={
        <KeyboardModal visible={Boolean(checkoutChild)} onClose={() => setCheckoutChild(null)}>
          <Text style={[styles.modalTitle, { color: colors.textPrimary }]}>
            Update Status · {checkoutChild?.firstName} {checkoutChild?.lastName}
          </Text>
          <Text style={[styles.modalSub, { color: colors.textSecondary }]}>
            Select verified pickup person or mark absent:
          </Text>

          {childPickups.map((pk) => (
            <GlassButton
              key={pk.id}
              variant="secondary"
              label={`${pk.fullName} (${pk.relationship})`}
              onPress={() => {
                if (checkoutChild) {
                  checkOutChild(checkoutChild.id, 'tap', pk.id);
                }
                setCheckoutChild(null);
              }}
            />
          ))}

          <GlassButton
            variant="primary"
            label="Parent / Guardian Direct Pickup"
            onPress={() => {
              if (checkoutChild) {
                checkOutChild(checkoutChild.id, 'tap');
              }
              setCheckoutChild(null);
            }}
          />

          <GlassButton
            variant="blush"
            label="Mark Absent"
            onPress={() => {
              if (checkoutChild) {
                reportParentAbsence(checkoutChild.id, 'Teacher marked absent');
              }
              setCheckoutChild(null);
            }}
          />

          <GlassButton
            variant="ghost"
            label={t('common.cancel')}
            onPress={() => setCheckoutChild(null)}
          />
        </KeyboardModal>
      }
    />
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  headerBlock: { gap: 14 },
  kioskBtn: {
    width: 44,
    height: 44,
    borderRadius: Radii.pill,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  pressedScale: {
    opacity: 0.78,
    transform: [{ scale: 0.96 }],
  },
  roomTabsScroller: {
    flexGrow: 0,
    flexShrink: 0,
    minHeight: 54,
  },
  roomTabs: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    paddingVertical: 5,
    paddingHorizontal: 2,
  },
  ratioCard: {
    gap: 12,
  },
  heroRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    alignItems: 'center',
    gap: 14,
  },
  heroBadges: { flexDirection: 'row', flexWrap: 'wrap', gap: 6, marginBottom: 4 },
  ratioNum: { fontFamily: FontFamilies.bold, fontSize: 17 },
  ratioSub: { fontFamily: FontFamilies.regular, fontSize: 12, lineHeight: 18, marginTop: 2 },
  quickActionRow: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  quickBtn: { flexGrow: 1, minWidth: 145 },
  modeWrap: { marginVertical: 2 },
  rosterList: { gap: 10 },
  rosterCard: { borderRadius: Radii.card },
  rosterRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 10,
  },
  rosterIdentity: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    flexGrow: 1,
    flexShrink: 1,
    minWidth: 170,
  },
  rosterInfo: { flex: 1, minWidth: 0 },
  rosterTitleRow: { flexDirection: 'row', alignItems: 'center', gap: 6, flexWrap: 'wrap' },
  rosterName: { fontFamily: FontFamilies.bold, fontSize: 16, flexShrink: 1 },
  rosterMeta: { fontFamily: FontFamilies.regular, fontSize: 12, marginTop: 2 },
  togglePill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    minHeight: 44,
    paddingHorizontal: 14,
    paddingVertical: 8,
    borderRadius: Radii.pill,
  },
  toggleText: { fontFamily: FontFamilies.bold, fontSize: 13 },
  swipeAction: {
    justifyContent: 'center',
    alignItems: 'center',
    paddingHorizontal: 20,
    borderRadius: Radii.card,
    gap: 4,
    flexDirection: 'row',
  },
  swipeLabel: { fontFamily: FontFamilies.bold, fontSize: 13 },
  bubblesGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 12,
  },
  modalTitle: { fontFamily: FontFamilies.bold, fontSize: 18 },
  modalSub: { fontFamily: FontFamilies.regular, fontSize: 13, marginBottom: 4 },
});
