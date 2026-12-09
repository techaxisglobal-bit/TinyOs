import { router } from 'expo-router';
import { AlertTriangle, QrCode, ShieldCheck } from 'lucide-react-native';
import React, { useMemo, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { FlatList, Modal, Pressable, StyleSheet, Text, View } from 'react-native';

import { ScreenShell } from '@/components/ScreenShell';
import {
  Accents,
  FontFamilies,
  GlassButton,
  GlassCard,
  HoldCheckInBubble,
  Radii,
  useTinyTheme,
} from '@/design-system';
import { haptics } from '@/lib/haptics';
import type { Child } from '@/lib/types/domain';
import { computeClassroomRatio, useAppStore } from '@/stores/appStore';

export default function TeacherRoomScreen() {
  const { t } = useTranslation();
  const { tokens } = useTinyTheme();

  const classrooms = useAppStore((s) => s.classrooms);
  const children = useAppStore((s) => s.children);
  const attendance = useAppStore((s) => s.attendance);
  const pickups = useAppStore((s) => s.pickups);
  const activeClassroomId = useAppStore((s) => s.activeClassroomId);
  const setActiveClassroomId = useAppStore((s) => s.setActiveClassroomId);
  const checkInChild = useAppStore((s) => s.checkInChild);
  const checkOutChild = useAppStore((s) => s.checkOutChild);

  const [checkoutChild, setCheckoutChild] = useState<Child | null>(null);

  const room = classrooms.find((c) => c.id === activeClassroomId) ?? classrooms[0];
  const roomChildren = useMemo(
    () => children.filter((c) => c.classroomId === room?.id),
    [children, room?.id]
  );

  const ratio = room
    ? computeClassroomRatio(room, attendance)
    : { presentCount: 0, staffCount: 1, maxAllowed: 4, isOverRatio: false, utilization: 0 };

  const childPickups = pickups.filter((p) => p.childId === checkoutChild?.id);

  return (
    <ScreenShell
      title={room?.name ?? t('tabs.room')}
      subtitle="Hold bubble to check in · Tap present to check out"
      scrollable={false}
      rightSlot={
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={t('teacher.kioskMode')}
          onPress={() => {
            haptics.light();
            router.push('/kiosk');
          }}
          style={[
            styles.kioskBtn,
            { backgroundColor: tokens.glassFillElevated, borderColor: tokens.specularStart },
          ]}
        >
          <QrCode size={16} color={Accents.aqua} />
        </Pressable>
      }
    >
      {/* Classroom Selector Pills */}
      <View style={styles.roomTabs}>
        {classrooms.map((c) => {
          const active = c.id === room?.id;
          return (
            <Pressable
              key={c.id}
              accessibilityRole="tab"
              accessibilityState={{ selected: active }}
              onPress={() => {
                haptics.selection();
                setActiveClassroomId(c.id);
              }}
              style={[
                styles.roomPill,
                {
                  backgroundColor: active ? Accents.aqua : tokens.glassFillElevated,
                  borderColor: active ? Accents.aqua : tokens.specularStart,
                },
              ]}
            >
              <Text style={[styles.roomPillText, { color: active ? '#FFF' : tokens.textPrimary }]}>
                {c.name}
              </Text>
            </Pressable>
          );
        })}
      </View>

      {/* Ratio Bar */}
      <GlassCard
        style={styles.ratioCard}
        tintColor={ratio.isOverRatio ? 'rgba(245, 158, 11, 0.22)' : undefined}
      >
        <View style={styles.ratioRow}>
          <View style={styles.flex}>
            <Text style={[styles.ratioNum, { color: tokens.textPrimary }]}>
              {ratio.presentCount} / {ratio.maxAllowed}{' '}
              <Text style={[styles.ratioSub, { color: tokens.textSecondary }]}>
                children ({room?.targetRatioChildren}:1)
              </Text>
            </Text>
            <Text
              style={[
                styles.ratioStatus,
                { color: ratio.isOverRatio ? Accents.amberAlert : Accents.mint },
              ]}
            >
              {ratio.isOverRatio
                ? t('teacher.ratioAlert', {
                    children: ratio.presentCount,
                    max: ratio.maxAllowed,
                  })
                : t('teacher.ratioHealthy', {
                    children: ratio.presentCount,
                    target: ratio.maxAllowed,
                  })}
            </Text>
          </View>
          {ratio.isOverRatio ? (
            <AlertTriangle size={22} color={Accents.amberAlert} />
          ) : (
            <ShieldCheck size={22} color={Accents.mint} />
          )}
        </View>
      </GlassCard>

      {/* Virtualized Child Bubble Grid */}
      <FlatList
        data={roomChildren}
        keyExtractor={(item) => item.id}
        numColumns={2}
        columnWrapperStyle={styles.gridRow}
        contentContainerStyle={styles.gridContent}
        showsVerticalScrollIndicator={false}
        renderItem={({ item }) => {
          const rec = attendance.find((a) => a.childId === item.id);
          return (
            <HoldCheckInBubble
              child={item}
              status={rec?.status ?? 'not_arrived'}
              pendingSync={rec?.syncStatus === 'pending'}
              onCompleteCheckIn={() => checkInChild(item.id, 'hold')}
              onTapCheckedIn={() => setCheckoutChild(item)}
              onOpenProfile={() =>
                router.push({ pathname: '/child/[childId]', params: { childId: item.id } })
              }
            />
          );
        }}
      />

      {/* Check-out + Authorized Pickup Verification Modal */}
      <Modal
        visible={Boolean(checkoutChild)}
        transparent
        animationType="fade"
        onRequestClose={() => setCheckoutChild(null)}
      >
        <View style={styles.modalBackdrop}>
          <GlassCard elevated style={styles.modalCard}>
            <Text style={[styles.modalTitle, { color: tokens.textPrimary }]}>
              Check Out {checkoutChild?.firstName} {checkoutChild?.lastName}
            </Text>
            <Text style={[styles.modalSub, { color: tokens.textSecondary }]}>
              Select verified authorized pickup person:
            </Text>

            {childPickups.map((pk) => (
              <GlassButton
                key={pk.id}
                variant="aqua"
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
              variant="glass"
              label={t('common.cancel')}
              onPress={() => setCheckoutChild(null)}
            />
          </GlassCard>
        </View>
      </Modal>
    </ScreenShell>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  kioskBtn: {
    width: 44,
    height: 44,
    borderRadius: Radii.pill,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  roomTabs: {
    flexDirection: 'row',
    gap: 8,
    marginBottom: 10,
  },
  roomPill: {
    minHeight: 44,
    paddingHorizontal: 16,
    borderRadius: Radii.pill,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  roomPillText: {
    fontFamily: FontFamilies.bold,
    fontSize: 13,
  },
  ratioCard: {
    marginBottom: 12,
  },
  ratioRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
  },
  ratioNum: {
    fontFamily: FontFamilies.extrabold,
    fontSize: 22,
    fontVariant: ['tabular-nums'],
  },
  ratioSub: {
    fontFamily: FontFamilies.medium,
    fontSize: 13,
  },
  ratioStatus: {
    fontFamily: FontFamilies.semibold,
    fontSize: 12,
    marginTop: 2,
  },
  gridRow: {
    gap: 12,
    marginBottom: 12,
  },
  gridContent: {
    paddingBottom: 24,
  },
  modalBackdrop: {
    flex: 1,
    backgroundColor: 'rgba(15, 23, 42, 0.48)',
    alignItems: 'center',
    justifyContent: 'center',
    padding: 20,
  },
  modalCard: {
    width: '100%',
    maxWidth: 400,
    gap: 10,
  },
  modalTitle: {
    fontFamily: FontFamilies.bold,
    fontSize: 18,
  },
  modalSub: {
    fontFamily: FontFamilies.regular,
    fontSize: 13,
    marginBottom: 4,
  },
});

