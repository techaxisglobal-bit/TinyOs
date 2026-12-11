import { Appearance } from 'react-native';
import { create } from 'zustand';

import { AVATAR_PALETTE_COLORS } from '@/design-system/colors';

import {
  canAccessChild,
  canAccessClassroom,
  canAccessConversation,
  canAccessInvoice,
  filterNotificationsForUser,
  isRoleAuthorized,
  type PrivilegedAction,
} from '@/lib/auth/rbac';
import {
  DEMO_ACTIVITY_LOGS,
  DEMO_ANNOUNCEMENTS,
  DEMO_ATTENDANCE,
  DEMO_AUDIT_LOGS,
  DEMO_CHILDREN,
  DEMO_CLASSROOMS,
  DEMO_CONVERSATIONS,
  DEMO_FEE_PLANS,
  DEMO_INVOICES,
  DEMO_LEDGER,
  DEMO_MESSAGES,
  DEMO_ORG,
  DEMO_PAYMENTS,
  DEMO_PICKUPS,
  DEMO_SITES,
  DEMO_STAFF,
  DEMO_USERS,
} from '@/lib/demoSeed';
import i18n from '@/lib/i18n';
import {
  enqueueOfflineMutation,
  flushOfflineQueue,
  readOfflineQueue,
  resolveOfflineConflict,
  type OfflineMutation,
} from '@/lib/offlineQueue';
import { queryClient } from '@/lib/queryClient';
import { appStorage, clearSessionStorage } from '@/lib/storage';
import { clearSecureSessionTokens, isSupabaseConfigured, supabase } from '@/lib/supabase';
import { fetchWorkspaceSyncSnapshot } from '@/lib/workspaceQuery';
import {
  CHILD_STRENGTHS,
  DEMO_CALENDAR_EVENTS,
  DEMO_LEARNING_ACTIVITIES,
  DEMO_MANAGED_USERS,
  DEMO_MILESTONES,
  DEMO_NOTIFICATIONS,
  DEMO_SKILL_PROGRESS,
} from '@/lib/lavenderSeed';
import type {
  ActivityLog,
  ActivityType,
  Announcement,
  AppNotification,
  AppUser,
  AttendanceRecord,
  AuditLogEntry,
  AuthorizedPickup,
  CalendarEvent,
  ChatMessage,
  Child,
  ChildMilestone,
  Classroom,
  ClassroomColorToken,
  Conversation,
  FeePlan,
  Invoice,
  LearningActivity,
  LedgerEntry,
  ManagedUserRecord,
  Organization,
  Payment,
  PaymentMethod,
  Site,
  SkillDomainProgress,
  StaffMember,
  UserRole,
  VerificationMethod,
} from '@/lib/types/domain';

export type ThemePreference = 'system' | 'light' | 'dark';

export interface RatioStatus {
  presentCount: number;
  staffCount: number;
  maxAllowed: number;
  isOverRatio: boolean;
  utilization: number;
}

export function computeClassroomRatio(
  classroom: Classroom,
  attendance: AttendanceRecord[]
): RatioStatus {
  const presentCount = attendance.filter(
    (a) => a.classroomId === classroom.id && a.status === 'checked_in'
  ).length;
  const staffCount = Math.max(1, classroom.activeStaffCount);
  const maxAllowed = staffCount * classroom.targetRatioChildren;
  const isOverRatio = presentCount > maxAllowed;
  const utilization = Math.min(1.4, presentCount / Math.max(1, maxAllowed));
  return { presentCount, staffCount, maxAllowed, isOverRatio, utilization };
}

interface AppState {
  currentUser: AppUser | null;
  isLocked: boolean;
  isOnline: boolean;
  themePreference: ThemePreference;
  reducedBlur: boolean;
  activeChildId: string | null;
  activeClassroomId: string | null;

  organization: Organization;
  sites: Site[];
  classrooms: Classroom[];
  staff: StaffMember[];
  children: Child[];
  pickups: AuthorizedPickup[];
  attendance: AttendanceRecord[];
  activityLogs: ActivityLog[];
  conversations: Conversation[];
  messages: ChatMessage[];
  announcements: Announcement[];
  feePlans: FeePlan[];
  invoices: Invoice[];
  payments: Payment[];
  ledger: LedgerEntry[];
  auditLogs: AuditLogEntry[];
  offlineQueue: OfflineMutation[];
  learningActivities: LearningActivity[];
  milestones: ChildMilestone[];
  skillProgress: Record<string, SkillDomainProgress>;
  calendarEvents: CalendarEvent[];
  notifications: AppNotification[];
  managedUsers: ManagedUserRecord[];
  centerTagline: string;
  subscriptionPlanName: string;
  parentalPin: string;

  // Auth & Preferences
  signInDemo: (role: UserRole) => void;
  hydrateDemoData: () => void;
  resetSessionData: () => void;
  signOut: () => Promise<void>;
  setLocked: (locked: boolean) => void;
  toggleBiometrics: (enabled: boolean) => void;
  signConsent: () => void;
  setLocale: (locale: 'en' | 'es') => void;
  setThemePreference: (pref: ThemePreference) => void;
  setReducedBlur: (enabled: boolean) => void;
  setOnline: (online: boolean) => void;
  setActiveChildId: (childId: string | null) => void;
  setActiveClassroomId: (classroomId: string | null) => void;
  updateNotificationPrefs: (patch: Partial<AppUser['notificationPreferences']> & { quietHoursStart?: string; quietHoursEnd?: string }) => void;

  // Center Setup
  addClassroom: (input: { name: string; ageGroup: Classroom['ageGroup']; targetRatioChildren: number; capacity: number; colorToken: ClassroomColorToken }) => void;
  addChild: (input: { firstName: string; lastName: string; dob: string; classroomId: string; allergies: string[]; medicalNotes?: string }) => void;
  importChildrenCsv: (csvText: string, defaultClassroomId: string) => number;
  addAuthorizedPickup: (input: { childId: string; fullName: string; relationship: string; phone: string; pinCode: string }) => void;
  assignStaffToRoom: (classroomId: string, delta: number) => void;

  // Attendance & Offline Sync
  checkInChild: (childId: string, method: VerificationMethod) => void;
  checkOutChild: (childId: string, method: VerificationMethod, pickupPersonId?: string) => void;
  reportParentAbsence: (childId: string, reason: string) => void;
  syncOfflineQueue: () => Promise<void>;
  refreshWorkspaceData: () => Promise<void>;
  resolveSyncConflict: (mutationId: string, resolution: 'keep_local' | 'discard_local') => void;

  // Daily Reports
  addActivityLog: (input: {
    childIds: string[];
    type: ActivityType;
    title: string;
    notes?: string;
    payload?: Record<string, string | number | boolean>;
    mediaUri?: string | null;
    requiresParentAck?: boolean;
  }) => void;
  acknowledgeIncident: (logId: string) => void;
  sendEndOfDayReports: (classroomId: string) => number;

  // Messaging
  sendMessage: (conversationId: string, body: string) => void;
  markConversationRead: (conversationId: string) => void;
  postAnnouncement: (input: { title: string; body: string; priority: Announcement['priority']; classroomId?: string | null }) => void;

  // Billing & Append-Only Ledger
  createFeePlan: (input: { name: string; description: string; amountCents: number; cadence: FeePlan['cadence'] }) => void;
  createInvoice: (input: { childId: string; feePlanId: string; discountCents?: number; prorationCents?: number; dueDate: string }) => void;
  toggleInvoiceAutopay: (invoiceId: string) => void;
  payInvoice: (invoiceId: string, method: PaymentMethod) => Payment | null;

  // Lavender Cloud Experiences (Activities, Calendar, Notifications, Admin Management)
  completeLearningActivity: (activityId: string, childId: string) => void;
  assignLearningActivity: (activityId: string, childId: string) => void;
  addLearningActivity: (input: {
    title: string;
    category: LearningActivity['category'];
    difficulty: LearningActivity['difficulty'];
    durationMinutes: number;
    summary: string;
  }) => void;
  addCalendarEvent: (input: {
    title: string;
    dateLabel: string;
    timeRange: string;
    location: string;
    category: CalendarEvent['category'];
    description: string;
  }) => void;
  toggleEventRsvp: (eventId: string) => void;
  markNotificationRead: (notificationId: string) => void;
  markAllNotificationsRead: () => void;
  addManagedUser: (input: {
    fullName: string;
    email: string;
    role: ManagedUserRecord['role'];
    classroomName?: string;
  }) => void;
  toggleManagedUserStatus: (userId: string) => void;
  bulkDeactivateUsers: (userIds: string[]) => void;
  toggleUserPermission: (userId: string, field: 'canApproveCheckIn' | 'canManageBilling') => void;
  updateCenterBranding: (input: { name?: string; tagline?: string; subscriptionPlanName?: string }) => void;
}

const AVATAR_COLORS = AVATAR_PALETTE_COLORS;

function guardRoleAction(user: AppUser | null, action: PrivilegedAction): boolean {
  if (!user) return true;
  return isRoleAuthorized(user, action);
}

export const useAppStore = create<AppState>((set, get) => ({
  currentUser: null,
  isLocked: false,
  isOnline: true,
  themePreference: (appStorage.getString('TINYOS_THEME') as ThemePreference) || 'system',
  reducedBlur: appStorage.getString('TINYOS_REDUCED_BLUR') === '1',
  activeChildId: DEMO_CHILDREN[0].id,
  activeClassroomId: DEMO_CLASSROOMS[0].id,

  organization: DEMO_ORG,
  sites: DEMO_SITES,
  classrooms: DEMO_CLASSROOMS,
  staff: DEMO_STAFF,
  children: DEMO_CHILDREN.map((c) => ({ ...c, strengths: CHILD_STRENGTHS[c.id] ?? ['Curious Explorer', 'Kind Helper'] })),
  pickups: DEMO_PICKUPS,
  attendance: DEMO_ATTENDANCE,
  activityLogs: DEMO_ACTIVITY_LOGS,
  conversations: DEMO_CONVERSATIONS,
  messages: DEMO_MESSAGES,
  announcements: DEMO_ANNOUNCEMENTS,
  feePlans: DEMO_FEE_PLANS,
  invoices: DEMO_INVOICES,
  payments: DEMO_PAYMENTS,
  ledger: DEMO_LEDGER,
  auditLogs: DEMO_AUDIT_LOGS,
  offlineQueue: readOfflineQueue(),
  learningActivities: DEMO_LEARNING_ACTIVITIES,
  milestones: DEMO_MILESTONES,
  skillProgress: DEMO_SKILL_PROGRESS,
  calendarEvents: DEMO_CALENDAR_EVENTS,
  notifications: DEMO_NOTIFICATIONS,
  managedUsers: DEMO_MANAGED_USERS,
  centerTagline: 'Calm early learning woven with daily family trust.',
  subscriptionPlanName: 'Lavender Cloud Studio Pro',
  parentalPin: '2026',

  signInDemo: (role) => {
    const user = { ...DEMO_USERS[role] };
    i18n.changeLanguage(user.locale);
    if (!isSupabaseConfigured) {
      get().hydrateDemoData();
    }
    set({
      currentUser: user,
      isLocked: false,
      activeChildId: user.childIds[0] ?? get().children[0]?.id ?? null,
      activeClassroomId: user.assignedClassroomIds[0] ?? get().classrooms[0]?.id ?? null,
    });
  },

  hydrateDemoData: () => {
    const state = get();
    if (state.children.length > 0 && state.classrooms.length > 0) return;
    set({
      organization: DEMO_ORG,
      sites: DEMO_SITES,
      classrooms: DEMO_CLASSROOMS,
      staff: DEMO_STAFF,
      children: DEMO_CHILDREN.map((c) => ({
        ...c,
        strengths: CHILD_STRENGTHS[c.id] ?? ['Curious Explorer', 'Kind Helper'],
      })),
      pickups: DEMO_PICKUPS,
      attendance: DEMO_ATTENDANCE,
      activityLogs: DEMO_ACTIVITY_LOGS,
      conversations: DEMO_CONVERSATIONS,
      messages: DEMO_MESSAGES,
      announcements: DEMO_ANNOUNCEMENTS,
      feePlans: DEMO_FEE_PLANS,
      invoices: DEMO_INVOICES,
      payments: DEMO_PAYMENTS,
      ledger: DEMO_LEDGER,
      auditLogs: DEMO_AUDIT_LOGS,
      learningActivities: DEMO_LEARNING_ACTIVITIES,
      milestones: DEMO_MILESTONES,
      skillProgress: DEMO_SKILL_PROGRESS,
      calendarEvents: DEMO_CALENDAR_EVENTS,
      notifications: DEMO_NOTIFICATIONS,
      managedUsers: DEMO_MANAGED_USERS,
    });
  },

  resetSessionData: () =>
    set({
      currentUser: null,
      isLocked: false,
      activeChildId: null,
      activeClassroomId: null,
      classrooms: [],
      staff: [],
      children: [],
      pickups: [],
      attendance: [],
      activityLogs: [],
      conversations: [],
      messages: [],
      announcements: [],
      feePlans: [],
      invoices: [],
      payments: [],
      ledger: [],
      auditLogs: [],
      offlineQueue: [],
      learningActivities: [],
      milestones: [],
      skillProgress: {},
      calendarEvents: [],
      notifications: [],
      managedUsers: [],
    }),

  signOut: async () => {
    if (isSupabaseConfigured) {
      await supabase.auth.signOut({ scope: 'local' }).catch(() => {});
    }
    await clearSecureSessionTokens();
    clearSessionStorage();
    queryClient.clear();
    get().resetSessionData();
  },

  setLocked: (locked) => set({ isLocked: locked }),

  toggleBiometrics: (enabled) =>
    set((state) => ({
      currentUser: state.currentUser ? { ...state.currentUser, biometricEnabled: enabled } : null,
    })),

  signConsent: () =>
    set((state) => ({
      currentUser: state.currentUser
        ? { ...state.currentUser, consentSignedAt: new Date().toISOString() }
        : null,
    })),

  setLocale: (locale) => {
    i18n.changeLanguage(locale);
    set((state) => ({
      currentUser: state.currentUser ? { ...state.currentUser, locale } : null,
    }));
  },

  setThemePreference: (pref) => {
    appStorage.set('TINYOS_THEME', pref);
    try {
      Appearance.setColorScheme?.(pref === 'system' ? 'unspecified' : pref);
    } catch {
      // Ignore in environments where Appearance override is unsupported
    }
    set({ themePreference: pref });
  },

  setReducedBlur: (enabled) => {
    appStorage.set('TINYOS_REDUCED_BLUR', enabled ? '1' : '0');
    set({ reducedBlur: enabled });
  },

  setOnline: (online) => {
    set({ isOnline: online });
    if (online) {
      get().syncOfflineQueue();
    }
  },

  setActiveChildId: (childId) => set({ activeChildId: childId }),
  setActiveClassroomId: (classroomId) => set({ activeClassroomId: classroomId }),

  updateNotificationPrefs: (patch) =>
    set((state) => {
      if (!state.currentUser) return state;
      const { quietHoursStart, quietHoursEnd, ...notifPatch } = patch;
      return {
        currentUser: {
          ...state.currentUser,
          quietHoursStart: quietHoursStart ?? state.currentUser.quietHoursStart,
          quietHoursEnd: quietHoursEnd ?? state.currentUser.quietHoursEnd,
          notificationPreferences: {
            ...state.currentUser.notificationPreferences,
            ...notifPatch,
          },
        },
      };
    }),

  addClassroom: (input) =>
    set((state) => {
      if (!guardRoleAction(state.currentUser, 'manage_classrooms')) return state;
      const next: Classroom = {
        id: `room-${Date.now()}`,
        organizationId: state.organization.id,
        siteId: state.sites[0].id,
        name: input.name.trim(),
        ageGroup: input.ageGroup,
        targetRatioChildren: input.targetRatioChildren,
        targetRatioStaff: 1,
        capacity: input.capacity,
        colorToken: input.colorToken,
        activeStaffCount: 1,
      };
      return {
        classrooms: [...state.classrooms, next],
        auditLogs: [
          {
            id: `aud-${Date.now()}`,
            organizationId: state.organization.id,
            actorName: state.currentUser?.fullName ?? 'Director',
            action: 'classroom.created',
            targetTable: 'classrooms',
            metadata: { name: next.name, ratio: `${next.targetRatioChildren}:1` },
            createdAt: new Date().toISOString(),
          },
          ...state.auditLogs,
        ],
      };
    }),

  addChild: (input) =>
    set((state) => {
      if (!guardRoleAction(state.currentUser, 'import_children')) return state;
      const next: Child = {
        id: `child-${Date.now()}`,
        organizationId: state.organization.id,
        siteId: state.sites[0].id,
        classroomId: input.classroomId,
        firstName: input.firstName.trim(),
        lastName: input.lastName.trim(),
        dob: input.dob,
        avatarColor: AVATAR_COLORS[state.children.length % AVATAR_COLORS.length],
        allergies: input.allergies,
        medicalNotes: input.medicalNotes,
        emergencyContacts: [],
        enrollmentStatus: 'enrolled',
        guardianIds: [],
      };
      return { children: [...state.children, next] };
    }),

  importChildrenCsv: (csvText, defaultClassroomId) => {
    const state = get();
    if (!guardRoleAction(state.currentUser, 'import_children')) return 0;
    const lines = csvText
      .split(/\r?\n/)
      .map((l) => l.trim())
      .filter(Boolean);
    if (lines.length === 0) return 0;

    const startIdx = lines[0].toLowerCase().includes('first') ? 1 : 0;
    let added = 0;
    const newChildren: Child[] = [];

    for (let i = startIdx; i < lines.length; i++) {
      const parts = lines[i].split(',').map((p) => p.trim());
      if (parts.length < 2 || !parts[0] || !parts[1]) continue;
      const [firstName, lastName, dob = '2024-01-15', allergiesRaw = ''] = parts;
      newChildren.push({
        id: `csv-child-${Date.now()}-${i}`,
        organizationId: state.organization.id,
        siteId: state.sites[0].id,
        classroomId: defaultClassroomId,
        firstName,
        lastName,
        dob,
        avatarColor: AVATAR_COLORS[(state.children.length + added) % AVATAR_COLORS.length],
        allergies: allergiesRaw ? allergiesRaw.split(';').map((a) => a.trim()).filter(Boolean) : [],
        emergencyContacts: [],
        enrollmentStatus: 'enrolled',
        guardianIds: [],
      });
      added += 1;
    }

    if (added > 0) {
      set({
        children: [...state.children, ...newChildren],
        auditLogs: [
          {
            id: `aud-${Date.now()}`,
            organizationId: state.organization.id,
            actorName: state.currentUser?.fullName ?? 'Director',
            action: 'children.csv_imported',
            targetTable: 'children',
            metadata: { count: added },
            createdAt: new Date().toISOString(),
          },
          ...state.auditLogs,
        ],
      });
    }
    return added;
  },

  addAuthorizedPickup: (input) =>
    set((state) => {
      if (!guardRoleAction(state.currentUser, 'manage_pickups')) return state;
      const targetChild = state.children.find((c) => c.id === input.childId);
      if (state.currentUser && (!targetChild || !canAccessChild(state.currentUser, targetChild))) {
        return state;
      }
      return {
        pickups: [
          ...state.pickups,
          {
            id: `pk-${Date.now()}`,
            organizationId: state.organization.id,
            childId: input.childId,
            fullName: input.fullName.trim(),
            relationship: input.relationship.trim(),
            phone: input.phone.trim(),
            pinCode: input.pinCode.trim(),
            qrToken: `TINYOS-PK-${Math.random().toString(36).slice(2, 8).toUpperCase()}`,
            isActive: true,
          },
        ],
      };
    }),

  assignStaffToRoom: (classroomId, delta) =>
    set((state) => {
      if (!guardRoleAction(state.currentUser, 'manage_classrooms')) return state;
      return {
        classrooms: state.classrooms.map((c) =>
          c.id === classroomId
            ? { ...c, activeStaffCount: Math.max(1, c.activeStaffCount + delta) }
            : c
        ),
      };
    }),

  checkInChild: (childId, method) => {
    const state = get();
    if (!guardRoleAction(state.currentUser, 'attendance_write')) return;
    const child = state.children.find((c) => c.id === childId);
    if (!child) return;
    if (state.currentUser && !canAccessChild(state.currentUser, child)) return;

    const today = new Date().toISOString().slice(0, 10);
    const mutationId = `mut-in-${childId}-${Date.now()}`;
    const record: AttendanceRecord = {
      id: `att-${childId}-${today}`,
      organizationId: state.organization.id,
      siteId: child.siteId,
      classroomId: child.classroomId,
      childId,
      attendanceDate: today,
      status: 'checked_in',
      checkedInAt: new Date().toISOString(),
      checkedInBy: state.currentUser?.id,
      verificationMethod: method,
      clientMutationId: mutationId,
      syncStatus: state.isOnline && isSupabaseConfigured ? 'synced' : 'pending',
    };

    const existingIdx = state.attendance.findIndex(
      (a) => a.childId === childId && a.attendanceDate === today
    );
    const nextAttendance =
      existingIdx >= 0
        ? state.attendance.map((a, i) => (i === existingIdx ? record : a))
        : [record, ...state.attendance];

    enqueueOfflineMutation('attendance_upsert', record);
    set({
      attendance: nextAttendance,
      offlineQueue: readOfflineQueue(),
    });
    if (state.isOnline) {
      get().syncOfflineQueue();
    }
  },

  checkOutChild: (childId, method, pickupPersonId) => {
    const state = get();
    if (!guardRoleAction(state.currentUser, 'attendance_write')) return;
    const child = state.children.find((c) => c.id === childId);
    if (!child) return;
    if (state.currentUser && !canAccessChild(state.currentUser, child)) return;

    const today = new Date().toISOString().slice(0, 10);
    const existing = state.attendance.find(
      (a) => a.childId === childId && a.attendanceDate === today
    );
    const mutationId = `mut-out-${childId}-${Date.now()}`;
    const record: AttendanceRecord = {
      id: existing?.id ?? `att-${childId}-${today}`,
      organizationId: state.organization.id,
      siteId: child.siteId,
      classroomId: child.classroomId,
      childId,
      attendanceDate: today,
      status: 'checked_out',
      checkedInAt: existing?.checkedInAt ?? new Date().toISOString(),
      checkedOutAt: new Date().toISOString(),
      checkedOutBy: state.currentUser?.id,
      pickupPersonId,
      verificationMethod: method,
      clientMutationId: mutationId,
      syncStatus: state.isOnline && isSupabaseConfigured ? 'synced' : 'pending',
    };

    const nextAttendance = existing
      ? state.attendance.map((a) => (a.id === existing.id ? record : a))
      : [record, ...state.attendance];

    enqueueOfflineMutation('attendance_upsert', record);
    set({
      attendance: nextAttendance,
      offlineQueue: readOfflineQueue(),
    });
    if (state.isOnline) {
      get().syncOfflineQueue();
    }
  },

  reportParentAbsence: (childId, reason) => {
    const state = get();
    if (!guardRoleAction(state.currentUser, 'report_absence')) return;
    const child = state.children.find((c) => c.id === childId);
    if (!child) return;
    if (state.currentUser && !canAccessChild(state.currentUser, child)) return;
    const today = new Date().toISOString().slice(0, 10);
    const record: AttendanceRecord = {
      id: `att-${childId}-${today}`,
      organizationId: state.organization.id,
      siteId: child.siteId,
      classroomId: child.classroomId,
      childId,
      attendanceDate: today,
      status: 'absent',
      absenceReason: reason.trim(),
      verificationMethod: 'parent_absence',
      syncStatus: 'synced',
    };
    const nextAttendance = [
      record,
      ...state.attendance.filter((a) => !(a.childId === childId && a.attendanceDate === today)),
    ];
    set({ attendance: nextAttendance });
  },

  syncOfflineQueue: async () => {
    if (isSupabaseConfigured && !get().currentUser) {
      return;
    }
    const result = await flushOfflineQueue((synced) => {
      set((state) => ({
        attendance:
          synced.kind === 'attendance_upsert'
            ? state.attendance.map((a) =>
                a.clientMutationId === synced.id ? { ...a, syncStatus: 'synced' } : a
              )
            : state.attendance,
        activityLogs:
          synced.kind === 'activity_log_insert'
            ? state.activityLogs.map((l) =>
                l.clientMutationId === synced.id ? { ...l, syncStatus: 'synced' } : l
              )
            : state.activityLogs,
      }));
    });
    set({ offlineQueue: result.remaining });
  },

  refreshWorkspaceData: async () => {
    const state = get();
    if (!isSupabaseConfigured && state.currentUser && state.children.length === 0) {
      state.hydrateDemoData();
    }
    await fetchWorkspaceSyncSnapshot({
      userId: state.currentUser?.id,
      role: state.currentUser?.role,
      isOnline: state.isOnline,
      runSync: () => get().syncOfflineQueue(),
    });
  },

  resolveSyncConflict: (mutationId, resolution) => {
    const updated = resolveOfflineConflict(mutationId, resolution);
    set({ offlineQueue: updated });
    if (resolution === 'keep_local' && get().isOnline) {
      get().syncOfflineQueue();
    }
  },

  addActivityLog: (input) => {
    const state = get();
    if (!guardRoleAction(state.currentUser, 'activity_log_write')) return;
    const newLogs: ActivityLog[] = [];
    for (const childId of input.childIds) {
      const child = state.children.find((c) => c.id === childId);
      if (!child) continue;
      if (state.currentUser && !canAccessChild(state.currentUser, child)) continue;
      const mutationId = `mut-log-${childId}-${Date.now()}-${Math.random().toString(36).slice(2, 5)}`;
      const log: ActivityLog = {
        id: `log-${Date.now()}-${childId.slice(-4)}`,
        organizationId: state.organization.id,
        siteId: child.siteId,
        classroomId: child.classroomId,
        childId,
        authorId: state.currentUser?.id ?? 'teacher',
        authorName: state.currentUser?.fullName ?? 'Teacher',
        type: input.type,
        title: input.title,
        notes: input.notes,
        payload: input.payload ?? {},
        occurredAt: new Date().toISOString(),
        mediaUri: input.mediaUri ?? null,
        requiresParentAck: input.type === 'incident' || Boolean(input.requiresParentAck),
        clientMutationId: mutationId,
        syncStatus: state.isOnline ? 'synced' : 'pending',
      };
      newLogs.push(log);
      enqueueOfflineMutation('activity_log_insert', log);
    }

    set({
      activityLogs: [...newLogs, ...state.activityLogs],
      offlineQueue: readOfflineQueue(),
    });
    if (state.isOnline) {
      get().syncOfflineQueue();
    }
  },

  acknowledgeIncident: (logId) =>
    set((state) => {
      if (!guardRoleAction(state.currentUser, 'acknowledge_incident')) return state;
      const targetLog = state.activityLogs.find((l) => l.id === logId);
      if (!targetLog) return state;
      const targetChild = state.children.find((c) => c.id === targetLog.childId);
      if (state.currentUser && !canAccessChild(state.currentUser, targetChild)) return state;
      return {
        activityLogs: state.activityLogs.map((l) =>
          l.id === logId
            ? {
                ...l,
                acknowledgedBy: state.currentUser?.id ?? 'parent',
                acknowledgedAt: new Date().toISOString(),
              }
            : l
        ),
      };
    }),

  sendEndOfDayReports: (classroomId) => {
    const state = get();
    if (!guardRoleAction(state.currentUser, 'activity_log_write')) return 0;
    if (state.currentUser && !canAccessClassroom(state.currentUser, classroomId)) return 0;
    const presentIds = state.attendance
      .filter((a) => a.classroomId === classroomId && a.status === 'checked_in')
      .map((a) => a.childId);
    const roomChildren = state.children.filter(
      (c) => c.classroomId === classroomId && (presentIds.includes(c.id) || presentIds.length === 0)
    );
    const summaryLogs: ActivityLog[] = roomChildren.map((child) => {
      const childToday = state.activityLogs.filter((l) => l.childId === child.id);
      const meals = childToday.filter((l) => l.type === 'meal').length;
      const naps = childToday.filter((l) => l.type === 'nap').length;
      const activities = childToday.filter((l) => l.type === 'activity').length;
      return {
        id: `eod-${child.id}-${Date.now()}`,
        organizationId: state.organization.id,
        siteId: child.siteId,
        classroomId,
        childId: child.id,
        authorId: state.currentUser?.id ?? 'teacher',
        authorName: state.currentUser?.fullName ?? 'Teacher',
        type: 'eod_summary',
        title: `End-of-Day Summary · ${child.firstName}`,
        notes: `${meals} meal(s), ${naps} nap(s), ${activities} creative/play moment(s) logged today. Ready for pickup!`,
        payload: { meals, naps, activities },
        occurredAt: new Date().toISOString(),
        requiresParentAck: false,
        syncStatus: 'synced',
      };
    });

    set({ activityLogs: [...summaryLogs, ...state.activityLogs] });
    return summaryLogs.length;
  },

  sendMessage: (conversationId, body) =>
    set((state) => {
      const trimmed = body.trim();
      if (!trimmed || !state.currentUser) return state;
      const conv = state.conversations.find((c) => c.id === conversationId);
      if (!canAccessConversation(state.currentUser, conv)) return state;
      const msg: ChatMessage = {
        id: `msg-${Date.now()}`,
        organizationId: state.organization.id,
        conversationId,
        senderId: state.currentUser.id,
        senderName: state.currentUser.fullName,
        senderRole: state.currentUser.role,
        body: trimmed,
        readBy: [state.currentUser.id],
        createdAt: new Date().toISOString(),
      };
      return {
        messages: [...state.messages, msg],
        conversations: state.conversations.map((c) =>
          c.id === conversationId
            ? { ...c, lastMessageAt: msg.createdAt, lastMessagePreview: trimmed }
            : c
        ),
      };
    }),

  markConversationRead: (conversationId) =>
    set((state) => {
      const conv = state.conversations.find((c) => c.id === conversationId);
      if (state.currentUser && !canAccessConversation(state.currentUser, conv)) return state;
      return {
        conversations: state.conversations.map((c) =>
          c.id === conversationId ? { ...c, unreadCount: 0 } : c
        ),
        messages: state.messages.map((m) =>
          m.conversationId === conversationId &&
          state.currentUser &&
          !m.readBy.includes(state.currentUser.id)
            ? { ...m, readBy: [...m.readBy, state.currentUser.id] }
            : m
        ),
      };
    }),

  postAnnouncement: (input) =>
    set((state) => {
      if (!guardRoleAction(state.currentUser, 'post_announcement')) return state;
      if (
        state.currentUser?.role === 'teacher' &&
        (!input.classroomId || !canAccessClassroom(state.currentUser, input.classroomId))
      ) {
        return state;
      }
      return {
        announcements: [
          {
            id: `ann-${Date.now()}`,
            organizationId: state.organization.id,
            classroomId: input.classroomId ?? null,
            authorId: state.currentUser?.id ?? 'director',
            authorName: state.currentUser?.fullName ?? 'Director',
            title: input.title.trim(),
            body: input.body.trim(),
            priority: input.priority,
            publishedAt: new Date().toISOString(),
          },
          ...state.announcements,
        ],
      };
    }),

  createFeePlan: (input) =>
    set((state) => {
      if (!guardRoleAction(state.currentUser, 'create_fee_plan')) return state;
      return {
        feePlans: [
          ...state.feePlans,
          {
            id: `fp-${Date.now()}`,
            organizationId: state.organization.id,
            name: input.name.trim(),
            description: input.description.trim(),
            amountCents: input.amountCents,
            cadence: input.cadence,
            isActive: true,
          },
        ],
      };
    }),

  createInvoice: (input) =>
    set((state) => {
      if (!guardRoleAction(state.currentUser, 'create_invoice')) return state;
      const plan = state.feePlans.find((f) => f.id === input.feePlanId);
      const child = state.children.find((c) => c.id === input.childId);
      if (!plan || !child) return state;

      const discount = input.discountCents ?? 0;
      const proration = input.prorationCents ?? 0;
      const totalCents = Math.max(0, plan.amountCents - discount + proration);
      const invNum = `INV-2026-${Math.floor(1300 + Math.random() * 800)}`;

      const invoice: Invoice = {
        id: `inv-${Date.now()}`,
        organizationId: state.organization.id,
        siteId: state.sites[0].id,
        guardianUserId: child.guardianIds[0] ?? DEMO_USERS.parent.id,
        childId: child.id,
        feePlanId: plan.id,
        invoiceNumber: invNum,
        status: 'open',
        subtotalCents: plan.amountCents,
        discountCents: discount,
        prorationCents: proration,
        totalCents,
        autopayEnabled: false,
        dueDate: input.dueDate,
        lineItems: [
          { label: `${plan.name} · ${child.firstName} ${child.lastName}`, amountCents: plan.amountCents },
          ...(discount > 0 ? [{ label: 'Sibling / Scholarship Discount', amountCents: -discount }] : []),
          ...(proration !== 0 ? [{ label: 'Mid-Cycle Proration', amountCents: proration }] : []),
        ],
      };

      const chargeEntry: LedgerEntry = {
        id: `led-${Date.now()}`,
        organizationId: state.organization.id,
        invoiceId: invoice.id,
        entryType: 'charge',
        amountCents: totalCents,
        balanceAfterCents: totalCents,
        description: `${plan.name} (${invNum})`,
        idempotencyKey: `charge-${invoice.id}`,
        createdAt: new Date().toISOString(),
      };

      return {
        invoices: [invoice, ...state.invoices],
        ledger: [chargeEntry, ...state.ledger],
      };
    }),

  toggleInvoiceAutopay: (invoiceId) =>
    set((state) => {
      if (!guardRoleAction(state.currentUser, 'toggle_autopay')) return state;
      const inv = state.invoices.find((i) => i.id === invoiceId);
      if (state.currentUser && !canAccessInvoice(state.currentUser, inv)) return state;
      return {
        invoices: state.invoices.map((item) =>
          item.id === invoiceId ? { ...item, autopayEnabled: !item.autopayEnabled } : item
        ),
      };
    }),

  payInvoice: (invoiceId, method) => {
    const state = get();
    if (!guardRoleAction(state.currentUser, 'pay_invoice')) return null;
    const inv = state.invoices.find((i) => i.id === invoiceId);
    if (!inv || inv.status === 'paid') return null;
    if (state.currentUser && !canAccessInvoice(state.currentUser, inv)) return null;

    const receiptNumber = `RCPT-${new Date().getFullYear()}-${Math.floor(1000 + Math.random() * 8999)}`;
    const payment: Payment = {
      id: `pay-${Date.now()}`,
      organizationId: state.organization.id,
      invoiceId: inv.id,
      payerUserId: state.currentUser?.id ?? inv.guardianUserId,
      method,
      amountCents: inv.totalCents,
      status: 'succeeded',
      receiptNumber,
      createdAt: new Date().toISOString(),
    };

    const ledgerEntry: LedgerEntry = {
      id: `led-${Date.now() + 1}`,
      organizationId: state.organization.id,
      invoiceId: inv.id,
      paymentId: payment.id,
      entryType: 'payment',
      amountCents: -inv.totalCents,
      balanceAfterCents: 0,
      description: `${method.toUpperCase()} Payment (${receiptNumber})`,
      idempotencyKey: `pay-${payment.id}`,
      createdAt: new Date().toISOString(),
    };

    const auditEntry: AuditLogEntry = {
      id: `aud-${Date.now() + 2}`,
      organizationId: state.organization.id,
      actorName: state.currentUser?.fullName ?? 'User',
      action: 'payment.succeeded',
      targetTable: 'invoices',
      metadata: { invoiceNumber: inv.invoiceNumber, method, amountCents: inv.totalCents },
      createdAt: new Date().toISOString(),
    };

    set({
      invoices: state.invoices.map((i) =>
        i.id === invoiceId ? { ...i, status: 'paid', paidAt: new Date().toISOString() } : i
      ),
      payments: [payment, ...state.payments],
      ledger: [ledgerEntry, ...state.ledger],
      auditLogs: [auditEntry, ...state.auditLogs],
    });

    return payment;
  },

  completeLearningActivity: (activityId, childId) =>
    set((state) => {
      if (!guardRoleAction(state.currentUser, 'curriculum_complete')) return state;
      const child = state.children.find((c) => c.id === childId);
      if (state.currentUser && !canAccessChild(state.currentUser, child)) return state;
      const activity = state.learningActivities.find((a) => a.id === activityId);
      const updated = state.learningActivities.map((a) => {
        if (a.id !== activityId) return a;
        if (a.completedByChildIds.includes(childId)) return a;
        return { ...a, completedByChildIds: [...a.completedByChildIds, childId] };
      });
      const existingProgress = state.skillProgress[childId] ?? {
        childId,
        scores: { language: 75, math: 75, creativity: 75, motor: 75, social: 75 },
        weeklyMinutes: [15, 18, 20, 14, 22, 10, 15],
        monthlyAttendancePct: 95,
      };
      const cat = activity?.category ?? 'creativity';
      const bumpedScore = Math.min(100, (existingProgress.scores[cat] ?? 75) + 4);
      const nextMinutes = [...existingProgress.weeklyMinutes];
      nextMinutes[nextMinutes.length - 1] =
        (nextMinutes[nextMinutes.length - 1] ?? 15) + (activity?.durationMinutes ?? 10);

      const newNotif: AppNotification = {
        id: `not-${Date.now()}`,
        roleTarget: 'all',
        title: `${child?.firstName ?? 'Child'} completed "${activity?.title ?? 'Activity'}"`,
        body: 'Celebration badge earned in your Lavender Cloud portfolio!',
        timeLabel: 'Just now',
        category: 'achievement',
        unread: true,
      };

      return {
        learningActivities: updated,
        notifications: [newNotif, ...state.notifications],
        skillProgress: {
          ...state.skillProgress,
          [childId]: {
            ...existingProgress,
            scores: { ...existingProgress.scores, [cat]: bumpedScore },
            weeklyMinutes: nextMinutes,
          },
        },
      };
    }),

  assignLearningActivity: (activityId, childId) =>
    set((state) => {
      if (!guardRoleAction(state.currentUser, 'curriculum_assign')) return state;
      const child = state.children.find((c) => c.id === childId);
      if (state.currentUser && !canAccessChild(state.currentUser, child)) return state;
      return {
        learningActivities: state.learningActivities.map((a) => {
          if (a.id !== activityId || a.assignedChildIds.includes(childId)) return a;
          return { ...a, assignedChildIds: [...a.assignedChildIds, childId] };
        }),
      };
    }),

  addLearningActivity: (input) =>
    set((state) => {
      if (!guardRoleAction(state.currentUser, 'curriculum_create')) return state;
      return {
        learningActivities: [
          {
            id: `act-${Date.now()}`,
            organizationId: state.organization.id,
            title: input.title.trim(),
            category: input.category,
            difficulty: input.difficulty,
            durationMinutes: Math.max(5, input.durationMinutes),
            ageGroup: 'preschool',
            summary: input.summary.trim(),
            materials: ['Classroom basics'],
            steps: [
              { id: 's1', prompt: 'Introduce the calm invitation and materials.', hint: 'Keep instructions warm and unhurried.', completedLabel: 'Started!' },
              { id: 's2', prompt: 'Guide exploration and celebrate curiosity.', hint: 'Ask an open-ended reflection question.', completedLabel: 'Activity finished!' },
            ],
            assignedChildIds: state.children.slice(0, 2).map((c) => c.id),
            completedByChildIds: [],
          },
          ...state.learningActivities,
        ],
      };
    }),

  addCalendarEvent: (input) =>
    set((state) => {
      if (!guardRoleAction(state.currentUser, 'calendar_create')) return state;
      return {
        calendarEvents: [
          {
            id: `cal-${Date.now()}`,
            organizationId: state.organization.id,
            title: input.title.trim(),
            dateLabel: input.dateLabel.trim() || 'Fri, Dec 18',
            timeRange: input.timeRange.trim() || '10:00 AM',
            location: input.location.trim() || 'Main Studio',
            category: input.category,
            description: input.description.trim() || input.title.trim(),
            rsvpAccepted: false,
          },
          ...state.calendarEvents,
        ],
      };
    }),

  toggleEventRsvp: (eventId) =>
    set((state) => {
      if (!guardRoleAction(state.currentUser, 'calendar_rsvp')) return state;
      return {
        calendarEvents: state.calendarEvents.map((ev) =>
          ev.id === eventId ? { ...ev, rsvpAccepted: !ev.rsvpAccepted } : ev
        ),
      };
    }),

  markNotificationRead: (notificationId) =>
    set((state) => {
      const visibleIds = new Set(
        filterNotificationsForUser(state.currentUser, state.notifications).map((n) => n.id)
      );
      if (state.currentUser && !visibleIds.has(notificationId)) return state;
      return {
        notifications: state.notifications.map((n) =>
          n.id === notificationId ? { ...n, unread: false } : n
        ),
      };
    }),

  markAllNotificationsRead: () =>
    set((state) => {
      const visibleIds = new Set(
        filterNotificationsForUser(state.currentUser, state.notifications).map((n) => n.id)
      );
      return {
        notifications: state.notifications.map((n) =>
          !state.currentUser || visibleIds.has(n.id) ? { ...n, unread: false } : n
        ),
      };
    }),

  addManagedUser: (input) =>
    set((state) => {
      if (!guardRoleAction(state.currentUser, 'manage_users')) return state;
      return {
        managedUsers: [
          {
            id: `usr-${Date.now()}`,
            fullName: input.fullName.trim(),
            email: input.email.trim().toLowerCase(),
            role: input.role,
            classroomName: input.classroomName?.trim() || 'Unassigned',
            status: 'invited',
            lastActiveLabel: 'Invited just now',
            canApproveCheckIn: input.role !== 'parent',
            canManageBilling: input.role !== 'teacher',
          },
          ...state.managedUsers,
        ],
        auditLogs: [
          {
            id: `aud-${Date.now()}`,
            organizationId: state.organization.id,
            actorName: state.currentUser?.fullName ?? 'Owner',
            action: 'user.invited',
            targetTable: 'users',
            metadata: { role: input.role, email: input.email.trim().toLowerCase() },
            createdAt: new Date().toISOString(),
          },
          ...state.auditLogs,
        ],
      };
    }),

  toggleManagedUserStatus: (userId) =>
    set((state) => {
      if (!guardRoleAction(state.currentUser, 'manage_users')) return state;
      return {
        managedUsers: state.managedUsers.map((u) =>
          u.id === userId
            ? { ...u, status: u.status === 'inactive' ? 'active' : 'inactive' }
            : u
        ),
      };
    }),

  bulkDeactivateUsers: (userIds) =>
    set((state) => {
      if (!guardRoleAction(state.currentUser, 'manage_users')) return state;
      return {
        managedUsers: state.managedUsers.map((u) =>
          userIds.includes(u.id) ? { ...u, status: 'inactive' } : u
        ),
      };
    }),

  toggleUserPermission: (userId, field) =>
    set((state) => {
      if (!guardRoleAction(state.currentUser, 'manage_users')) return state;
      return {
        managedUsers: state.managedUsers.map((u) =>
          u.id === userId ? { ...u, [field]: !u[field] } : u
        ),
      };
    }),

  updateCenterBranding: (input) =>
    set((state) => {
      if (!guardRoleAction(state.currentUser, 'manage_organization')) return state;
      return {
        organization: {
          ...state.organization,
          name: input.name !== undefined ? input.name : state.organization.name,
        },
        centerTagline: input.tagline !== undefined ? input.tagline : state.centerTagline,
        subscriptionPlanName:
          input.subscriptionPlanName !== undefined
            ? input.subscriptionPlanName
            : state.subscriptionPlanName,
      };
    }),
}));

