import { create } from 'zustand';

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
import { appStorage } from '@/lib/storage';
import { isSupabaseConfigured, supabase } from '@/lib/supabase';
import type {
  ActivityLog,
  ActivityType,
  Announcement,
  AppUser,
  AttendanceRecord,
  AuditLogEntry,
  AuthorizedPickup,
  ChatMessage,
  Child,
  Classroom,
  ClassroomColorToken,
  Conversation,
  FeePlan,
  Invoice,
  LedgerEntry,
  Organization,
  Payment,
  PaymentMethod,
  Site,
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

  // Auth & Preferences
  signInDemo: (role: UserRole) => void;
  signOut: () => Promise<void>;
  switchRoleDemo: (role: UserRole) => void;
  setLocked: (locked: boolean) => void;
  toggleBiometrics: (enabled: boolean) => void;
  signConsent: () => void;
  setLocale: (locale: 'en' | 'es') => void;
  setThemePreference: (pref: ThemePreference) => void;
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
  refreshData: () => Promise<void>;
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
}

const AVATAR_COLORS = ['#FF8A7A', '#2CC7B5', '#9C7BFF', '#FFB84D', '#3EC6E0', '#FF7096'];

export const useAppStore = create<AppState>((set, get) => ({
  currentUser: null,
  isLocked: false,
  isOnline: true,
  themePreference: (appStorage.getString('TINYOS_THEME') as ThemePreference) || 'system',
  activeChildId: DEMO_CHILDREN[0].id,
  activeClassroomId: DEMO_CLASSROOMS[0].id,

  organization: DEMO_ORG,
  sites: DEMO_SITES,
  classrooms: DEMO_CLASSROOMS,
  staff: DEMO_STAFF,
  children: DEMO_CHILDREN,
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

  signInDemo: (role) => {
    const user = { ...DEMO_USERS[role] };
    i18n.changeLanguage(user.locale);
    set({
      currentUser: user,
      isLocked: false,
      activeChildId: user.childIds[0] ?? get().children[0]?.id ?? null,
      activeClassroomId: user.assignedClassroomIds[0] ?? get().classrooms[0]?.id ?? null,
    });
  },

  signOut: async () => {
    if (isSupabaseConfigured) {
      await supabase.auth.signOut().catch(() => {});
    }
    set({ currentUser: null, isLocked: false });
  },

  switchRoleDemo: (role) => {
    const user = { ...DEMO_USERS[role] };
    set({
      currentUser: user,
      activeChildId: user.childIds[0] ?? get().children[0]?.id ?? null,
      activeClassroomId: user.assignedClassroomIds[0] ?? get().classrooms[0]?.id ?? null,
    });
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
    set({ themePreference: pref });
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
    const lines = csvText
      .split(/\r?\n/)
      .map((l) => l.trim())
      .filter(Boolean);
    if (lines.length === 0) return 0;

    const startIdx = lines[0].toLowerCase().includes('first') ? 1 : 0;
    let added = 0;
    const state = get();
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
    set((state) => ({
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
    })),

  assignStaffToRoom: (classroomId, delta) =>
    set((state) => ({
      classrooms: state.classrooms.map((c) =>
        c.id === classroomId
          ? { ...c, activeStaffCount: Math.max(1, c.activeStaffCount + delta) }
          : c
      ),
    })),

  checkInChild: (childId, method) => {
    const state = get();
    const child = state.children.find((c) => c.id === childId);
    if (!child) return;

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
    const child = state.children.find((c) => c.id === childId);
    if (!child) return;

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
    const child = state.children.find((c) => c.id === childId);
    if (!child) return;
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

  refreshData: async () => {
    const state = get();
    if (state.isOnline) {
      await get().syncOfflineQueue().catch(() => {});
    }
    await queryClient.invalidateQueries().catch(() => {});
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
    const newLogs: ActivityLog[] = [];
    for (const childId of input.childIds) {
      const child = state.children.find((c) => c.id === childId);
      if (!child) continue;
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
    set((state) => ({
      activityLogs: state.activityLogs.map((l) =>
        l.id === logId
          ? {
              ...l,
              acknowledgedBy: state.currentUser?.id ?? 'parent',
              acknowledgedAt: new Date().toISOString(),
            }
          : l
      ),
    })),

  sendEndOfDayReports: (classroomId) => {
    const state = get();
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
    set((state) => ({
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
    })),

  postAnnouncement: (input) =>
    set((state) => ({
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
    })),

  createFeePlan: (input) =>
    set((state) => ({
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
    })),

  createInvoice: (input) =>
    set((state) => {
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
    set((state) => ({
      invoices: state.invoices.map((inv) =>
        inv.id === invoiceId ? { ...inv, autopayEnabled: !inv.autopayEnabled } : inv
      ),
    })),

  payInvoice: (invoiceId, method) => {
    const state = get();
    const inv = state.invoices.find((i) => i.id === invoiceId);
    if (!inv || inv.status === 'paid') return null;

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
}));

