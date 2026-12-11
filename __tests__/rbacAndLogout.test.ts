import { router } from 'expo-router';
import * as SecureStore from 'expo-secure-store';

import {
  canAccessActivityLog,
  canAccessChild,
  canAccessClassroom,
  canAccessConversation,
  canAccessInvoice,
  canAccessRoute,
  filterNotificationsForUser,
  getAccessibleClassrooms,
} from '@/lib/auth/rbac';
import { queryClient } from '@/lib/queryClient';
import { appStorage } from '@/lib/storage';
import { useAppStore } from '@/stores/appStore';
import { useAuthStore } from '@/stores/authStore';

jest.mock('expo-router', () => ({
  router: {
    back: jest.fn(),
    replace: jest.fn(),
    push: jest.fn(),
    canGoBack: jest.fn(() => false),
    canDismiss: jest.fn(() => false),
    dismissAll: jest.fn(),
  },
}));

describe('Strict Role-Based Access Control (RBAC) & Logout Cleanup', () => {
  beforeEach(async () => {
    jest.clearAllMocks();
    await useAuthStore.getState().signOut('user');
    useAuthStore.getState().clearSignedOutState();
  });

  it('enforces route permissions per role without cross-role leakage', () => {
    // Parent routes
    expect(canAccessRoute('parent', '/(parent)/today')).toBe(true);
    expect(canAccessRoute('parent', '/(parent)/family')).toBe(true);
    expect(canAccessRoute('parent', '/calendar')).toBe(true);
    expect(canAccessRoute('parent', '/gallery')).toBe(true);
    expect(canAccessRoute('parent', '/billing')).toBe(true);
    expect(canAccessRoute('parent', '/(auth)/kiosk-pin')).toBe(true);
    expect(canAccessRoute('parent', '/(teacher)/room')).toBe(false);
    expect(canAccessRoute('parent', '/(center)/pulse')).toBe(false);
    expect(canAccessRoute('parent', '/attendance')).toBe(false);
    expect(canAccessRoute('parent', '/director-billing')).toBe(false);
    expect(canAccessRoute('parent', '/invites')).toBe(false);
    expect(canAccessRoute('parent', '/kiosk')).toBe(false);

    // Teacher routes
    expect(canAccessRoute('teacher', '/(teacher)/room')).toBe(true);
    expect(canAccessRoute('teacher', '/(teacher)/log')).toBe(true);
    expect(canAccessRoute('teacher', '/(teacher)/schedule')).toBe(true);
    expect(canAccessRoute('teacher', '/kiosk')).toBe(true);
    expect(canAccessRoute('teacher', '/(parent)/today')).toBe(false);
    expect(canAccessRoute('teacher', '/calendar')).toBe(false);
    expect(canAccessRoute('teacher', '/gallery')).toBe(false);
    expect(canAccessRoute('teacher', '/billing')).toBe(false);
    expect(canAccessRoute('teacher', '/(auth)/kiosk-pin')).toBe(false);
    expect(canAccessRoute('teacher', '/(center)/pulse')).toBe(false);
    expect(canAccessRoute('teacher', '/attendance')).toBe(false);
    expect(canAccessRoute('teacher', '/director-billing')).toBe(false);
    expect(canAccessRoute('teacher', '/invites')).toBe(false);

    // Center Admin (director) routes
    expect(canAccessRoute('director', '/(center)/pulse')).toBe(true);
    expect(canAccessRoute('director', '/(director)/pulse')).toBe(true);
    expect(canAccessRoute('director', '/attendance')).toBe(true);
    expect(canAccessRoute('director', '/director-billing')).toBe(true);
    expect(canAccessRoute('director', '/director-messages')).toBe(true);
    expect(canAccessRoute('director', '/invites')).toBe(true);
    expect(canAccessRoute('director', '/kiosk')).toBe(true);
    expect(canAccessRoute('director', '/(parent)/today')).toBe(false);
    expect(canAccessRoute('director', '/(teacher)/room')).toBe(false);
    expect(canAccessRoute('director', '/billing')).toBe(false);
    expect(canAccessRoute('director', '/(auth)/kiosk-pin')).toBe(false);
  });

  it('scopes children, classrooms, logs, invoices, conversations, and notifications per user', () => {
    useAppStore.getState().signInDemo('parent');
    const state = useAppStore.getState();
    const parent = state.currentUser!;
    const myChild = state.children.find((c) => parent.childIds.includes(c.id))!;
    const otherChild = state.children.find((c) => !parent.childIds.includes(c.id))!;

    expect(canAccessChild(parent, myChild)).toBe(true);
    expect(canAccessChild(parent, otherChild)).toBe(false);
    expect(getAccessibleClassrooms(parent, state.classrooms)).toEqual([]);

    const parentInvoices = state.invoices.filter((i) => canAccessInvoice(parent, i));
    expect(parentInvoices.every((i) => i.guardianUserId === parent.id || parent.childIds.includes(i.childId))).toBe(true);
    const otherInvoice = state.invoices.find((i) => !canAccessInvoice(parent, i));
    if (otherInvoice) {
      expect(canAccessInvoice(parent, otherInvoice)).toBe(false);
    }

    const parentNotifs = filterNotificationsForUser(parent, state.notifications);
    expect(parentNotifs.some((n) => n.roleTarget === 'director' || n.roleTarget === 'teacher')).toBe(false);

    // Teacher scoped strictly to assigned classrooms; no billing access
    useAppStore.getState().signInDemo('teacher');
    const teacherState = useAppStore.getState();
    const teacher = teacherState.currentUser!;
    const restrictedTeacher = {
      ...teacher,
      assignedClassroomIds: [teacherState.classrooms[0].id],
    };
    expect(canAccessClassroom(restrictedTeacher, teacherState.classrooms[0].id)).toBe(true);
    expect(canAccessClassroom(restrictedTeacher, teacherState.classrooms[1].id)).toBe(false);
    expect(getAccessibleClassrooms(restrictedTeacher, teacherState.classrooms)).toHaveLength(1);
    expect(canAccessInvoice(teacher, teacherState.invoices[0])).toBe(false);

    const otherRoomLog = teacherState.activityLogs.find(
      (l) => l.classroomId !== teacherState.classrooms[0].id
    );
    if (otherRoomLog) {
      expect(canAccessActivityLog(restrictedTeacher, otherRoomLog, teacherState.children)).toBe(false);
    }
    const accessibleConvs = teacherState.conversations.filter((c) =>
      canAccessConversation(teacher, c)
    );
    expect(accessibleConvs.length).toBeGreaterThan(0);
  });

  it('rejects cross-role and unauthorized data mutations in stores', async () => {
    // Parent cannot manage center, take attendance, create invoices, or pay someone else's invoice
    useAppStore.getState().signInDemo('parent');
    const s1 = useAppStore.getState();
    const beforeRooms = s1.classrooms.length;
    const beforePlans = s1.feePlans.length;
    const beforeAnnouncements = s1.announcements.length;
    const beforeManaged = s1.managedUsers.length;

    s1.addClassroom({
      name: 'Unauthorized Room',
      ageGroup: 'toddler',
      targetRatioChildren: 6,
      capacity: 12,
      colorToken: 'violet',
    });
    s1.createFeePlan({
      name: 'Fake Plan',
      description: 'Nope',
      amountCents: 100,
      cadence: 'monthly',
    });
    s1.postAnnouncement({
      title: 'Parent Spoof',
      body: 'Should fail',
      priority: 'emergency',
    });
    s1.addManagedUser({
      fullName: 'Hacker',
      email: 'hacker@test.com',
      role: 'director',
    });

    const otherChild = s1.children.find((c) => !s1.currentUser!.childIds.includes(c.id))!;
    const otherChildBeforeAttendance = s1.attendance.filter((a) => a.childId === otherChild.id).length;
    s1.checkInChild(otherChild.id, 'tap');

    const otherInvoice = s1.invoices.find((i) => !canAccessInvoice(s1.currentUser, i));
    if (otherInvoice) {
      expect(s1.payInvoice(otherInvoice.id, 'card')).toBeNull();
    }

    await expect(
      useAuthStore.getState().createInvite({
        role: 'director' as 'teacher',
        deliveryChannel: 'code',
        expiresInHours: 24,
      })
    ).rejects.toThrow();

    const afterParentAttempt = useAppStore.getState();
    expect(afterParentAttempt.classrooms.length).toBe(beforeRooms);
    expect(afterParentAttempt.feePlans.length).toBe(beforePlans);
    expect(afterParentAttempt.announcements.length).toBe(beforeAnnouncements);
    expect(afterParentAttempt.managedUsers.length).toBe(beforeManaged);
    expect(
      afterParentAttempt.attendance.filter((a) => a.childId === otherChild.id).length
    ).toBe(otherChildBeforeAttendance);

    // Teacher cannot pay invoices, create fee plans, or broadcast center-wide announcements
    useAppStore.getState().signInDemo('teacher');
    const s2 = useAppStore.getState();
    expect(s2.payInvoice(s2.invoices[0].id, 'card')).toBeNull();
    const beforeTeacherAnn = s2.announcements.length;
    s2.postAnnouncement({ title: 'Center-wide', body: 'Denied for teacher', priority: 'normal', classroomId: null });
    expect(useAppStore.getState().announcements.length).toBe(beforeTeacherAnn);
    await expect(
      useAuthStore.getState().createInvite({
        role: 'parent',
        deliveryChannel: 'code',
        expiresInHours: 24,
      })
    ).rejects.toThrow();
  });

  it('wipes navigation role state, tokens, query cache, MMKV keys, and store entities cleanly on signOut', async () => {
    useAuthStore.getState().signInDemoRole('director');
    useAuthStore.getState().setPendingDeepLink('/(center)/pulse');
    useAuthStore.getState().setAutoLockMinutes(15);
    appStorage.set('TINYOS_QUERY_CACHE_V1', '{"cached":true}');
    appStorage.set('TINYOS_OFFLINE_MUTATION_QUEUE_V1', '[{"id":"mut-1"}]');
    appStorage.set('TINYOS_EXPO_PUSH_TOKEN', 'ExponentPushToken[abc]');
    appStorage.set('TINYOS_HAS_KIOSK_PIN', '1');
    queryClient.setQueryData(['director', 'kpis'], { total: 42 });

    expect(useAppStore.getState().currentUser?.role).toBe('director');
    expect(useAppStore.getState().children.length).toBeGreaterThan(0);

    await useAuthStore.getState().signOut('user');

    expect(useAuthStore.getState().status).toBe('signed_out');
    expect(useAuthStore.getState().activeMembership).toBeNull();
    expect(useAuthStore.getState().memberships).toEqual([]);
    expect(useAuthStore.getState().pendingUser).toBeNull();
    expect(useAuthStore.getState().pendingDeepLink).toBeNull();
    expect(useAuthStore.getState().hasKioskPin).toBe(false);

    const clearedApp = useAppStore.getState();
    expect(clearedApp.currentUser).toBeNull();
    expect(clearedApp.activeChildId).toBeNull();
    expect(clearedApp.activeClassroomId).toBeNull();
    expect(clearedApp.children).toEqual([]);
    expect(clearedApp.invoices).toEqual([]);
    expect(clearedApp.conversations).toEqual([]);
    expect(clearedApp.messages).toEqual([]);
    expect(clearedApp.notifications).toEqual([]);
    expect(clearedApp.offlineQueue).toEqual([]);

    expect(queryClient.getQueryData(['director', 'kpis'])).toBeUndefined();
    expect(appStorage.getString('TINYOS_QUERY_CACHE_V1')).toBeUndefined();
    expect(appStorage.getString('TINYOS_OFFLINE_MUTATION_QUEUE_V1')).toBeUndefined();
    expect(appStorage.getString('TINYOS_AUTO_LOCK_MINUTES')).toBeUndefined();
    expect(appStorage.getString('TINYOS_HAS_KIOSK_PIN')).toBeUndefined();
    expect(appStorage.getString('TINYOS_EXPO_PUSH_TOKEN')).toBeUndefined();
    expect(SecureStore.deleteItemAsync).toHaveBeenCalled();

    // Signing in afterward as Parent cleanly rehydrates only demo data for that session
    useAuthStore.getState().signInDemoRole('parent');
    expect(useAppStore.getState().currentUser?.role).toBe('parent');
    expect(useAppStore.getState().children.length).toBeGreaterThan(0);
    expect(router.replace).not.toHaveBeenCalledWith('/(center)/pulse');
  });
});
