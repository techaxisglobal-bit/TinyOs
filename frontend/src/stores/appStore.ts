import { Appearance } from 'react-native';
import { create } from 'zustand';

import { AVATAR_PALETTE_COLORS } from '@/design-system/colors';

import {
  canAccessChild,
  canAccessClassroom,
  canAccessConversation,
  canAccessInvoice,
  evaluateChildAccess,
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
import '@/lib/i18n';
import {
  dispatchPushNotification,
  formatNotificationRelativeTime,
} from '@/lib/notifications';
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
  workspaceLoading: boolean;
  workspaceLoadError: string | null;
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
  hydrateDemoData: () => void;
  resetSessionData: () => void;
  signOut: () => Promise<void>;
  setLocked: (locked: boolean) => void;
  toggleBiometrics: (enabled: boolean) => void;
  signConsent: () => void;
  setThemePreference: (pref: ThemePreference) => void;
  setReducedBlur: (enabled: boolean) => void;
  setOnline: (online: boolean) => void;
  setActiveChildId: (childId: string | null) => void;
  setActiveClassroomId: (classroomId: string | null) => void;
  updateNotificationPrefs: (patch: Partial<AppUser['notificationPreferences']> & { quietHoursStart?: string; quietHoursEnd?: string }) => void;

  // Center Setup
  addClassroom: (input: { name: string; ageGroup: Classroom['ageGroup']; targetRatioChildren: number; capacity: number; colorToken: ClassroomColorToken }) => void;
  addChild: (input: { firstName: string; lastName: string; dob: string; classroomId: string; allergies: string[]; medicalNotes?: string }) => void;
  updateChildProfile: (
    childId: string,
    patch: {
      firstName?: string;
      lastName?: string;
      dob?: string;
      classroomId?: string;
      allergies?: string[];
      medicalNotes?: string | null;
      enrollmentStatus?: Child['enrollmentStatus'];
    }
  ) => Promise<{ ok: boolean; error?: string }>;
  fetchChildById: (childId: string) => Promise<{ child: Child | null; error: string | null }>;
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
    classroomId?: string | null;
    category: CalendarEvent['category'];
    description: string;
  }) => void;
  toggleEventRsvp: (eventId: string) => void;
  appendLocalNotification: (
    notif: Omit<AppNotification, 'id' | 'timeLabel' | 'unread'> & {
      id?: string;
      timeLabel?: string;
      unread?: boolean;
    }
  ) => void;
  upsertRemoteNotifications: (items: AppNotification[]) => void;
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
const UUID_REGEX = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

function isUuid(value: string | null | undefined): value is string {
  return typeof value === 'string' && UUID_REGEX.test(value.trim());
}

function resolveActiveCenterId(state: Pick<AppState, 'currentUser' | 'organization'>): string {
  const fromUser = state.currentUser?.centerId ?? state.currentUser?.organizationId;
  return (fromUser && fromUser.trim()) || state.organization.id;
}

function hasCallableMethod(target: unknown, method: string): boolean {
  return Boolean(
    target &&
      typeof target === 'object' &&
      typeof (target as Record<string, unknown>)[method] === 'function'
  );
}

async function hasActiveSupabaseSession(): Promise<boolean> {
  if (!isSupabaseConfigured || !hasCallableMethod(supabase.auth, 'getSession')) {
    return false;
  }
  try {
    const { data } = await supabase.auth.getSession();
    return Boolean(data?.session?.user);
  } catch {
    return false;
  }
}

type SupabaseChildRow = {
  id: string;
  organization_id: string | null;
  center_id: string | null;
  site_id: string;
  classroom_id: string | null;
  first_name: string | null;
  last_name: string | null;
  name: string | null;
  dob: string | null;
  date_of_birth: string | null;
  allergies: unknown;
  medical_notes: string | null;
  emergency_contacts: unknown;
  enrollment_status: string | null;
};

function mapSupabaseChildRow(
  row: SupabaseChildRow,
  guardianIds: string[],
  colorIndex: number
): Child {
  const effectiveCenterId = (row.center_id ?? row.organization_id ?? '').trim();
  const fullNameParts = (row.name ?? '').trim().split(/\s+/).filter(Boolean);
  const firstName = (row.first_name ?? fullNameParts[0] ?? 'Child').trim();
  const lastName = (row.last_name ?? fullNameParts.slice(1).join(' ')).trim();
  const allergies = Array.isArray(row.allergies)
    ? row.allergies.map((item) => String(item).trim()).filter(Boolean)
    : [];
  const emergencyContacts = Array.isArray(row.emergency_contacts)
    ? row.emergency_contacts
        .filter((c): c is Record<string, unknown> => Boolean(c && typeof c === 'object'))
        .map((c) => ({
          name: String(c.name ?? 'Emergency Contact'),
          phone: String(c.phone ?? ''),
          relation: String(c.relation ?? 'Guardian'),
        }))
    : [];
  const statusRaw = row.enrollment_status;
  const enrollmentStatus: Child['enrollmentStatus'] =
    statusRaw === 'waitlist' || statusRaw === 'withdrawn' || statusRaw === 'graduated'
      ? statusRaw
      : 'enrolled';

  return {
    id: row.id,
    organizationId: effectiveCenterId,
    centerId: effectiveCenterId || null,
    siteId: row.site_id,
    classroomId: row.classroom_id ?? '',
    firstName,
    lastName,
    dob: row.dob ?? row.date_of_birth ?? '2024-01-01',
    avatarColor: AVATAR_COLORS[colorIndex % AVATAR_COLORS.length],
    allergies,
    medicalNotes: row.medical_notes ?? null,
    emergencyContacts,
    enrollmentStatus,
    guardianIds,
    strengths: CHILD_STRENGTHS[row.id] ?? ['Curious Explorer', 'Kind Helper'],
  };
}

function guardRoleAction(user: AppUser | null, action: PrivilegedAction): boolean {
  if (!user) return true;
  return isRoleAuthorized(user, action);
}

export const useAppStore = create<AppState>((set, get) => ({
  currentUser: null,
  isLocked: false,
  isOnline: true,
  workspaceLoading: false,
  workspaceLoadError: null,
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
      workspaceLoading: false,
      workspaceLoadError: null,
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

  updateNotificationPrefs: (patch) => {
    const state = get();
    if (!state.currentUser) return;
    const { quietHoursStart, quietHoursEnd, ...notifPatch } = patch;
    const nextPrefs = {
      ...state.currentUser.notificationPreferences,
      ...notifPatch,
    };
    const nextQuietStart = quietHoursStart ?? state.currentUser.quietHoursStart;
    const nextQuietEnd = quietHoursEnd ?? state.currentUser.quietHoursEnd;
    const userId = state.currentUser.id;
    set({
      currentUser: {
        ...state.currentUser,
        quietHoursStart: nextQuietStart,
        quietHoursEnd: nextQuietEnd,
        notificationPreferences: nextPrefs,
      },
    });
    if (isSupabaseConfigured && isUuid(userId) && !process.env.JEST_WORKER_ID) {
      void hasActiveSupabaseSession().then((active) => {
        if (!active) return;
        void supabase
          .from('users')
          .update({
            quiet_hours_start: nextQuietStart ?? null,
            quiet_hours_end: nextQuietEnd ?? null,
            notification_preferences: {
              ...nextPrefs,
              emergency_bypass: nextPrefs.emergencyBypass,
            },
          })
          .eq('id', userId);
      });
    }
  },

  addClassroom: (input) =>
    set((state) => {
      if (!guardRoleAction(state.currentUser, 'manage_classrooms')) return state;
      const centerId = resolveActiveCenterId(state);
      const next: Classroom = {
        id: `room-${Date.now()}`,
        organizationId: centerId,
        centerId,
        siteId: state.sites[0]?.id ?? 'site-default',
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
            organizationId: centerId,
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

  addChild: (input) => {
    const prevState = get();
    if (!guardRoleAction(prevState.currentUser, 'import_children')) return;
    const centerId = resolveActiveCenterId(prevState);
    const siteId = prevState.sites[0]?.id ?? 'site-default';
    const next: Child = {
      id: `child-${Date.now()}`,
      organizationId: centerId,
      centerId,
      siteId,
      classroomId: input.classroomId,
      firstName: input.firstName.trim(),
      lastName: input.lastName.trim(),
      dob: input.dob,
      avatarColor: AVATAR_COLORS[prevState.children.length % AVATAR_COLORS.length],
      allergies: input.allergies,
      medicalNotes: input.medicalNotes ?? null,
      emergencyContacts: [],
      enrollmentStatus: 'enrolled',
      guardianIds: [],
    };
    set((state) => ({ children: [...state.children, next] }));

    if (
      isSupabaseConfigured &&
      prevState.isOnline &&
      isUuid(centerId) &&
      isUuid(siteId) &&
      hasCallableMethod(supabase.from('children'), 'insert')
    ) {
      void (async () => {
        try {
          if (!(await hasActiveSupabaseSession())) return;
          const { data } = await supabase
            .from('children')
            .insert({
              organization_id: centerId,
              center_id: centerId,
              site_id: siteId,
              classroom_id: isUuid(input.classroomId) ? input.classroomId : null,
              first_name: next.firstName,
              last_name: next.lastName,
              name: `${next.firstName} ${next.lastName}`.trim(),
              dob: next.dob,
              date_of_birth: next.dob,
              allergies: next.allergies,
              medical_notes: next.medicalNotes ?? null,
              enrollment_status: next.enrollmentStatus,
            })
            .select('id')
            .single();
          if (data?.id) {
            set((state) => ({
              children: state.children.map((c) => (c.id === next.id ? { ...c, id: data.id } : c)),
            }));
          }
        } catch {
          // Local enrollment remains in store cleanly if offline/RLS insert isn't ready
        }
      })();
    }
  },

  updateChildProfile: async (childId, patch) => {
    const state = get();
    if (!guardRoleAction(state.currentUser, 'edit_child_profile')) {
      return { ok: false, error: 'Only center admins can edit child profiles.' };
    }
    const target = state.children.find((c) => c.id === childId);
    if (!target) {
      return { ok: false, error: 'Child profile not found.' };
    }
    const decision = evaluateChildAccess(state.currentUser, target);
    if (!decision.allowed) {
      return { ok: false, error: 'This child belongs to a different center.' };
    }

    const updatedFirst = patch.firstName !== undefined ? patch.firstName.trim() : target.firstName;
    const updatedLast = patch.lastName !== undefined ? patch.lastName.trim() : target.lastName;
    if (!updatedFirst) {
      return { ok: false, error: 'First name is required.' };
    }

    const nextChild: Child = {
      ...target,
      firstName: updatedFirst,
      lastName: updatedLast,
      dob: patch.dob !== undefined ? patch.dob.trim() || target.dob : target.dob,
      classroomId: patch.classroomId !== undefined ? patch.classroomId : target.classroomId,
      allergies: patch.allergies !== undefined ? patch.allergies : target.allergies,
      medicalNotes: patch.medicalNotes !== undefined ? patch.medicalNotes : target.medicalNotes,
      enrollmentStatus:
        patch.enrollmentStatus !== undefined ? patch.enrollmentStatus : target.enrollmentStatus,
    };

    if (
      isSupabaseConfigured &&
      state.isOnline &&
      isUuid(childId) &&
      hasCallableMethod(supabase.from('children'), 'update') &&
      (await hasActiveSupabaseSession())
    ) {
      const { error } = await supabase
        .from('children')
        .update({
          first_name: nextChild.firstName,
          last_name: nextChild.lastName,
          name: `${nextChild.firstName} ${nextChild.lastName}`.trim(),
          dob: nextChild.dob,
          date_of_birth: nextChild.dob,
          classroom_id: isUuid(nextChild.classroomId) ? nextChild.classroomId : null,
          allergies: nextChild.allergies,
          medical_notes: nextChild.medicalNotes ?? null,
          enrollment_status: nextChild.enrollmentStatus,
          center_id: target.centerId ?? target.organizationId,
        })
        .eq('id', childId);
      if (error) {
        return { ok: false, error: error.message || 'Unable to save child profile changes.' };
      }
    }

    const centerId = resolveActiveCenterId(state);
    set((curr) => ({
      children: curr.children.map((c) => (c.id === childId ? nextChild : c)),
      auditLogs: [
        {
          id: `aud-${Date.now()}`,
          organizationId: centerId,
          actorName: curr.currentUser?.fullName ?? 'Center Admin',
          action: 'child.updated',
          targetTable: 'children',
          metadata: { childId, name: `${nextChild.firstName} ${nextChild.lastName}`.trim() },
          createdAt: new Date().toISOString(),
        },
        ...curr.auditLogs,
      ],
    }));

    return { ok: true };
  },

  fetchChildById: async (childId) => {
    const cleanId = childId.trim();
    const state = get();
    const localMatch = state.children.find((c) => c.id === cleanId) ?? null;

    if (!isSupabaseConfigured || !state.currentUser || !isUuid(cleanId)) {
      return { child: localMatch, error: null };
    }

    const childrenTable = supabase.from('children');
    if (!hasCallableMethod(childrenTable, 'select') || !(await hasActiveSupabaseSession())) {
      return { child: localMatch, error: null };
    }

    try {
      const childRes = await supabase
        .from('children')
        .select(
          'id, organization_id, center_id, site_id, classroom_id, first_name, last_name, name, dob, date_of_birth, allergies, medical_notes, emergency_contacts, enrollment_status'
        )
        .eq('id', cleanId)
        .maybeSingle();

      if (childRes.error) {
        return {
          child: localMatch,
          error: childRes.error.message || 'Unable to load child profile.',
        };
      }

      if (!childRes.data) {
        return { child: localMatch, error: null };
      }

      const guardianIds = new Set<string>();
      const guardiansTable = supabase.from('guardians');
      if (hasCallableMethod(guardiansTable, 'select')) {
        const gRes = await supabase
          .from('guardians')
          .select('user_id')
          .eq('child_id', cleanId);
        if (!gRes.error && Array.isArray(gRes.data)) {
          gRes.data.forEach((g) => guardianIds.add(g.user_id));
        }
      }

      const childGuardiansTable = supabase.from('child_guardians');
      if (hasCallableMethod(childGuardiansTable, 'select')) {
        const cgRes = await supabase
          .from('child_guardians')
          .select('parent_id')
          .eq('child_id', cleanId);
        if (!cgRes.error && Array.isArray(cgRes.data)) {
          cgRes.data.forEach((cg) => guardianIds.add(cg.parent_id));
        }
      }

      const pickupsTable = supabase.from('authorized_pickups');
      let mappedPickups: AuthorizedPickup[] | null = null;
      if (hasCallableMethod(pickupsTable, 'select')) {
        const pRes = await supabase
          .from('authorized_pickups')
          .select('id, organization_id, child_id, full_name, name, relationship, phone, qr_token, is_active')
          .eq('child_id', cleanId);
        if (!pRes.error && Array.isArray(pRes.data)) {
          mappedPickups = pRes.data.map((p) => ({
            id: p.id,
            organizationId: p.organization_id,
            childId: p.child_id,
            fullName: p.full_name || p.name || 'Authorized Pickup',
            relationship: p.relationship,
            phone: p.phone,
            pinCode: '••••',
            qrToken: p.qr_token,
            isActive: p.is_active,
          }));
        }
      }

      const hydrated = mapSupabaseChildRow(
        childRes.data as SupabaseChildRow,
        Array.from(guardianIds),
        state.children.length
      );

      set((curr) => {
        const exists = curr.children.some((c) => c.id === hydrated.id);
        const nextChildren = exists
          ? curr.children.map((c) => (c.id === hydrated.id ? hydrated : c))
          : [...curr.children, hydrated];
        const nextPickups = mappedPickups
          ? [
              ...curr.pickups.filter((p) => p.childId !== hydrated.id),
              ...mappedPickups,
            ]
          : curr.pickups;
        return {
          children: nextChildren,
          pickups: nextPickups,
          workspaceLoadError: null,
        };
      });

      return { child: hydrated, error: null };
    } catch (err) {
      return {
        child: localMatch,
        error: err instanceof Error ? err.message : 'Unable to load child profile.',
      };
    }
  },

  importChildrenCsv: (csvText, defaultClassroomId) => {
    const state = get();
    if (!guardRoleAction(state.currentUser, 'import_children')) return 0;
    const centerId = resolveActiveCenterId(state);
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
        organizationId: centerId,
        centerId,
        siteId: state.sites[0]?.id ?? 'site-default',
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
            organizationId: centerId,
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
      const centerId = resolveActiveCenterId(state);
      return {
        pickups: [
          ...state.pickups,
          {
            id: `pk-${Date.now()}`,
            organizationId: centerId,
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

  assignStaffToRoom: (classroomId, delta) => {
    const state = get();
    if (!guardRoleAction(state.currentUser, 'manage_classrooms')) return;
    const targetRoom = state.classrooms.find((c) => c.id === classroomId);
    if (!targetRoom) return;
    const prevOver = computeClassroomRatio(targetRoom, state.attendance).isOverRatio;
    const updatedRoom: Classroom = {
      ...targetRoom,
      activeStaffCount: Math.max(1, targetRoom.activeStaffCount + delta),
    };
    const nextRatio = computeClassroomRatio(updatedRoom, state.attendance);
    set({
      classrooms: state.classrooms.map((c) => (c.id === classroomId ? updatedRoom : c)),
    });
    if (!prevOver && nextRatio.isOverRatio) {
      const centerId = resolveActiveCenterId(state);
      const alertTitle = `Ratio Alert · ${updatedRoom.name}`;
      const alertBody = `${nextRatio.presentCount} children present with ${updatedRoom.activeStaffCount} staff (target 1:${updatedRoom.targetRatioChildren}).`;
      get().appendLocalNotification({
        roleTarget: 'director',
        title: alertTitle,
        body: alertBody,
        category: 'alert',
        route: '/(center)/pulse',
      });
      void dispatchPushNotification({
        organizationId: centerId,
        target: { scope: 'directors', includeSender: true },
        title: alertTitle,
        body: alertBody,
        priority: 'emergency',
        eventKey: 'ratio_alert',
        category: 'alert',
        channelId: 'urgent',
        data: { route: '/(center)/pulse', classroomId },
      });
    }
  },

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

    const centerId = resolveActiveCenterId(state);
    void dispatchPushNotification({
      organizationId: centerId,
      target: { scope: 'child_guardians', childId },
      title: `${child.firstName} Checked In`,
      body: `${child.firstName} arrived safely and is checked in.`,
      eventKey: 'attendance',
      category: 'reminder',
      channelId: 'reports',
      data: { route: '/(parent)/today', childId },
    });

    const room = state.classrooms.find((c) => c.id === child.classroomId);
    if (room) {
      const prevOver = computeClassroomRatio(room, state.attendance).isOverRatio;
      const nextRatio = computeClassroomRatio(room, nextAttendance);
      if (!prevOver && nextRatio.isOverRatio) {
        const alertTitle = `Ratio Alert · ${room.name}`;
        const alertBody = `${nextRatio.presentCount} children present with ${room.activeStaffCount} staff (target 1:${room.targetRatioChildren}).`;
        get().appendLocalNotification({
          roleTarget: 'director',
          title: alertTitle,
          body: alertBody,
          category: 'alert',
          route: '/(center)/pulse',
        });
        void dispatchPushNotification({
          organizationId: centerId,
          target: { scope: 'directors', includeSender: true },
          title: alertTitle,
          body: alertBody,
          priority: 'emergency',
          eventKey: 'ratio_alert',
          category: 'alert',
          channelId: 'urgent',
          data: { route: '/(center)/pulse', classroomId: room.id },
        });
      }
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
    void dispatchPushNotification({
      organizationId: resolveActiveCenterId(state),
      target: { scope: 'child_guardians', childId },
      title: `${child.firstName} Checked Out`,
      body: `${child.firstName} has been signed out for the day.`,
      eventKey: 'attendance',
      category: 'reminder',
      channelId: 'reports',
      data: { route: '/(parent)/today', childId },
    });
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
    const room = state.classrooms.find((c) => c.id === child.classroomId);
    const absenceTitle = `Absence Notice · ${child.firstName}`;
    const absenceBody = `${child.firstName} will be absent today${room ? ` (${room.name})` : ''}: ${reason.trim()}`;
    get().appendLocalNotification({
      roleTarget: 'teacher',
      title: absenceTitle,
      body: absenceBody,
      category: 'alert',
      route: '/(teacher)/room',
    });
    void dispatchPushNotification({
      organizationId: resolveActiveCenterId(state),
      target: { scope: 'child_staff', childId },
      title: absenceTitle,
      body: absenceBody,
      eventKey: 'absence',
      category: 'alert',
      channelId: 'reports',
      routeByRole: {
        teacher: '/(teacher)/room',
        director: '/(center)/pulse',
      },
      data: { childId, classroomId: child.classroomId },
    });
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

    if (!isSupabaseConfigured || !state.currentUser || !state.isOnline) {
      return;
    }

    const centerId = resolveActiveCenterId(state);
    if (!isUuid(centerId)) {
      return;
    }

    const childrenTable = supabase.from('children');
    if (!hasCallableMethod(childrenTable, 'select') || !(await hasActiveSupabaseSession())) {
      return;
    }

    set({ workspaceLoading: true, workspaceLoadError: null });
    try {
      const [childrenRes, classroomsRes, sitesRes, guardiansRes, childGuardiansRes, pickupsRes] =
        await Promise.all([
          supabase
            .from('children')
            .select(
              'id, organization_id, center_id, site_id, classroom_id, first_name, last_name, name, dob, date_of_birth, allergies, medical_notes, emergency_contacts, enrollment_status'
            )
            .or(`organization_id.eq.${centerId},center_id.eq.${centerId}`),
          hasCallableMethod(supabase.from('classrooms'), 'select')
            ? supabase
                .from('classrooms')
                .select(
                  'id, organization_id, center_id, site_id, name, age_group, target_ratio_children, target_ratio_staff, capacity, color_token'
                )
                .or(`organization_id.eq.${centerId},center_id.eq.${centerId}`)
            : Promise.resolve({ data: null, error: null }),
          hasCallableMethod(supabase.from('sites'), 'select')
            ? supabase
                .from('sites')
                .select('id, organization_id, name, address, phone, license_number')
                .eq('organization_id', centerId)
            : Promise.resolve({ data: null, error: null }),
          hasCallableMethod(supabase.from('guardians'), 'select')
            ? supabase
                .from('guardians')
                .select('child_id, user_id')
                .eq('organization_id', centerId)
            : Promise.resolve({ data: null, error: null }),
          hasCallableMethod(supabase.from('child_guardians'), 'select')
            ? supabase.from('child_guardians').select('child_id, parent_id')
            : Promise.resolve({ data: null, error: null }),
          hasCallableMethod(supabase.from('authorized_pickups'), 'select')
            ? supabase
                .from('authorized_pickups')
                .select('id, organization_id, child_id, full_name, name, relationship, phone, qr_token, is_active')
                .eq('organization_id', centerId)
            : Promise.resolve({ data: null, error: null }),
        ]);

      if (childrenRes.error) {
        set({
          workspaceLoading: false,
          workspaceLoadError: childrenRes.error.message || 'Unable to load center children.',
        });
        return;
      }

      const guardiansByChild = new Map<string, Set<string>>();
      if (!guardiansRes.error && Array.isArray(guardiansRes.data)) {
        for (const g of guardiansRes.data as { child_id: string; user_id: string }[]) {
          if (!guardiansByChild.has(g.child_id)) guardiansByChild.set(g.child_id, new Set());
          guardiansByChild.get(g.child_id)!.add(g.user_id);
        }
      }
      if (!childGuardiansRes.error && Array.isArray(childGuardiansRes.data)) {
        for (const cg of childGuardiansRes.data as { child_id: string; parent_id: string }[]) {
          if (!guardiansByChild.has(cg.child_id)) guardiansByChild.set(cg.child_id, new Set());
          guardiansByChild.get(cg.child_id)!.add(cg.parent_id);
        }
      }

      const fetchedChildren = Array.isArray(childrenRes.data)
        ? (childrenRes.data as SupabaseChildRow[]).map((row, idx) =>
            mapSupabaseChildRow(
              row,
              Array.from(guardiansByChild.get(row.id) ?? []),
              idx
            )
          )
        : [];

      const fetchedClassrooms: Classroom[] | null =
        !classroomsRes.error && Array.isArray(classroomsRes.data)
          ? (
              classroomsRes.data as {
                id: string;
                organization_id: string | null;
                center_id: string | null;
                site_id: string;
                name: string;
                age_group: string;
                target_ratio_children: number;
                target_ratio_staff: number;
                capacity: number;
                color_token: string;
              }[]
            ).map((room) => {
              const roomCenterId = (room.center_id ?? room.organization_id ?? centerId).trim();
              const ageGroup: Classroom['ageGroup'] =
                room.age_group === 'infant' ||
                room.age_group === 'toddler' ||
                room.age_group === 'preschool' ||
                room.age_group === 'after_school'
                  ? room.age_group
                  : 'preschool';
              const colorToken: Classroom['colorToken'] =
                room.color_token === 'coral' ||
                room.color_token === 'aqua' ||
                room.color_token === 'violet' ||
                room.color_token === 'sun'
                  ? room.color_token
                  : 'violet';
              return {
                id: room.id,
                organizationId: roomCenterId,
                centerId: roomCenterId,
                siteId: room.site_id,
                name: room.name,
                ageGroup,
                targetRatioChildren: room.target_ratio_children,
                targetRatioStaff: room.target_ratio_staff,
                capacity: room.capacity,
                colorToken,
                activeStaffCount: 1,
              };
            })
          : null;

      const fetchedSites: Site[] | null =
        !sitesRes.error && Array.isArray(sitesRes.data)
          ? (sitesRes.data as {
              id: string;
              organization_id: string;
              name: string;
              address: string | null;
              phone: string | null;
              license_number: string | null;
            }[]).map((site) => ({
              id: site.id,
              organizationId: site.organization_id,
              name: site.name,
              address: site.address,
              phone: site.phone,
              licenseNumber: site.license_number,
            }))
          : null;

      const fetchedPickups: AuthorizedPickup[] | null =
        !pickupsRes.error && Array.isArray(pickupsRes.data)
          ? (pickupsRes.data as {
              id: string;
              organization_id: string;
              child_id: string;
              full_name: string | null;
              name: string | null;
              relationship: string;
              phone: string;
              qr_token: string;
              is_active: boolean;
            }[]).map((p) => ({
              id: p.id,
              organizationId: p.organization_id,
              childId: p.child_id,
              fullName: p.full_name || p.name || 'Authorized Pickup',
              relationship: p.relationship,
              phone: p.phone,
              pinCode: '••••',
              qrToken: p.qr_token,
              isActive: p.is_active,
            }))
          : null;

      set((curr) => {
        const fetchedChildIds = new Set(fetchedChildren.map((c) => c.id));
        const localOnlySameCenterChildren = curr.children.filter(
          (c) =>
            !isUuid(c.id) &&
            (c.centerId ?? c.organizationId) === centerId &&
            !fetchedChildIds.has(c.id)
        );
        const mergedChildren = [...fetchedChildren, ...localOnlySameCenterChildren];

        const mergedClassrooms = fetchedClassrooms
          ? [
              ...fetchedClassrooms,
              ...curr.classrooms.filter(
                (r) =>
                  !isUuid(r.id) &&
                  (r.centerId ?? r.organizationId) === centerId &&
                  !fetchedClassrooms.some((fr) => fr.id === r.id)
              ),
            ]
          : curr.classrooms;

        return {
          sites: fetchedSites && fetchedSites.length > 0 ? fetchedSites : curr.sites,
          classrooms: mergedClassrooms,
          children: mergedChildren,
          pickups: fetchedPickups ?? curr.pickups,
          workspaceLoading: false,
          workspaceLoadError: null,
        };
      });

      const currentUserId = get().currentUser?.id;
      if (currentUserId && isUuid(currentUserId) && hasCallableMethod(supabase.from('notifications'), 'select')) {
        const notifRes = await supabase
          .from('notifications')
          .select('id, title, body, type, data, payload, read_at, created_at')
          .eq('user_id', currentUserId)
          .order('created_at', { ascending: false })
          .limit(50);
        if (!notifRes.error && Array.isArray(notifRes.data)) {
          const mapped: AppNotification[] = (
            notifRes.data as {
              id: string;
              title: string;
              body: string;
              type?: string | null;
              data?: Record<string, unknown> | null;
              payload?: Record<string, unknown> | null;
              read_at?: string | null;
              created_at?: string | null;
            }[]
          ).map((row) => {
            const meta = (row.data ?? row.payload ?? {}) as Record<string, unknown>;
            const rawCat = typeof meta.category === 'string' ? meta.category : '';
            const category: AppNotification['category'] =
              rawCat === 'achievement' || rawCat === 'message' || rawCat === 'reminder' || rawCat === 'alert'
                ? rawCat
                : row.type === 'message'
                  ? 'message'
                  : row.type === 'incident' || row.type === 'announcement' || row.type === 'ratio_alert' || row.type === 'absence'
                    ? 'alert'
                    : 'reminder';
            return {
              id: row.id,
              roleTarget: get().currentUser?.role ?? 'all',
              title: row.title,
              body: row.body,
              timeLabel: formatNotificationRelativeTime(row.created_at),
              category,
              unread: !row.read_at,
              route: typeof meta.route === 'string' ? meta.route : undefined,
            };
          });
          get().upsertRemoteNotifications(mapped);
        }
      }
    } catch (err) {
      set({
        workspaceLoading: false,
        workspaceLoadError:
          err instanceof Error ? err.message : 'Unable to load workspace records.',
      });
    }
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

    const centerId = resolveActiveCenterId(state);
    for (const log of newLogs) {
      const child = state.children.find((c) => c.id === log.childId);
      const childName = child?.firstName ?? 'Your child';
      const isIncident = log.type === 'incident';
      void dispatchPushNotification({
        organizationId: centerId,
        target: { scope: 'child_guardians', childId: log.childId },
        title: isIncident ? `Incident Report · ${childName}` : `${log.title} · ${childName}`,
        body: isIncident
          ? `${log.notes ? `${log.notes} — ` : ''}Tap to review and acknowledge.`
          : log.notes?.trim() || `New ${log.type.replace('_', ' ')} update logged for ${childName}.`,
        priority: isIncident ? 'emergency' : 'normal',
        eventKey: isIncident ? 'incident' : 'observation',
        category: isIncident ? 'alert' : 'reminder',
        channelId: isIncident ? 'urgent' : 'reports',
        data: { route: '/(parent)/today', childId: log.childId, logId: log.id },
      });
    }
  },

  acknowledgeIncident: (logId) => {
    const state = get();
    if (!guardRoleAction(state.currentUser, 'acknowledge_incident')) return;
    const targetLog = state.activityLogs.find((l) => l.id === logId);
    if (!targetLog) return;
    const targetChild = state.children.find((c) => c.id === targetLog.childId);
    if (state.currentUser && !canAccessChild(state.currentUser, targetChild)) return;
    set({
      activityLogs: state.activityLogs.map((l) =>
        l.id === logId
          ? {
              ...l,
              acknowledgedBy: state.currentUser?.id ?? 'parent',
              acknowledgedAt: new Date().toISOString(),
            }
          : l
      ),
    });
    const childName = targetChild?.firstName ?? 'Child';
    void dispatchPushNotification({
      organizationId: resolveActiveCenterId(state),
      target: { scope: 'child_staff', childId: targetLog.childId },
      title: `Incident Acknowledged · ${childName}`,
      body: `${state.currentUser?.fullName ?? 'Parent'} acknowledged "${targetLog.title}".`,
      eventKey: 'incident_ack',
      category: 'reminder',
      channelId: 'reports',
      routeByRole: {
        teacher: '/(teacher)/room',
        director: '/(center)/pulse',
      },
      data: { childId: targetLog.childId, logId },
    });
  },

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
    const centerId = resolveActiveCenterId(state);
    for (const summary of summaryLogs) {
      void dispatchPushNotification({
        organizationId: centerId,
        target: { scope: 'child_guardians', childId: summary.childId },
        title: summary.title,
        body: summary.notes ?? 'Your child’s daily report is ready.',
        eventKey: 'eod_report',
        category: 'reminder',
        channelId: 'reports',
        data: { route: '/(parent)/today', childId: summary.childId },
      });
    }
    return summaryLogs.length;
  },

  sendMessage: (conversationId, body) => {
    const state = get();
    const trimmed = body.trim();
    if (!trimmed || !state.currentUser) return;
    const conv = state.conversations.find((c) => c.id === conversationId);
    if (!canAccessConversation(state.currentUser, conv)) return;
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
    set({
      messages: [...state.messages, msg],
      conversations: state.conversations.map((c) =>
        c.id === conversationId
          ? { ...c, lastMessageAt: msg.createdAt, lastMessagePreview: trimmed }
          : c
      ),
    });
    void dispatchPushNotification({
      organizationId: resolveActiveCenterId(state),
      target: { scope: 'conversation', conversationId },
      title: state.currentUser.fullName,
      body: trimmed.length > 140 ? `${trimmed.slice(0, 137)}...` : trimmed,
      eventKey: 'message',
      category: 'message',
      channelId: 'messages',
      data: { route: `/chat/${conversationId}`, conversationId },
    });
  },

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

  postAnnouncement: (input) => {
    const state = get();
    if (!guardRoleAction(state.currentUser, 'post_announcement')) return;
    if (
      state.currentUser?.role === 'teacher' &&
      (!input.classroomId || !canAccessClassroom(state.currentUser, input.classroomId))
    ) {
      return;
    }
    const cleanTitle = input.title.trim();
    const cleanBody = input.body.trim();
    const announcement: Announcement = {
      id: `ann-${Date.now()}`,
      organizationId: state.organization.id,
      classroomId: input.classroomId ?? null,
      authorId: state.currentUser?.id ?? 'director',
      authorName: state.currentUser?.fullName ?? 'Director',
      title: cleanTitle,
      body: cleanBody,
      priority: input.priority,
      publishedAt: new Date().toISOString(),
    };
    set({
      announcements: [announcement, ...state.announcements],
    });
    const roomName = input.classroomId
      ? state.classrooms.find((r) => r.id === input.classroomId)?.name
      : null;
    get().appendLocalNotification({
      roleTarget: 'all',
      title: roomName ? `${roomName} · ${cleanTitle}` : cleanTitle,
      body: cleanBody,
      category: 'alert',
      route: '/notifications',
    });
    void dispatchPushNotification({
      organizationId: resolveActiveCenterId(state),
      target: input.classroomId
        ? { scope: 'classroom', classroomId: input.classroomId }
        : { scope: 'org_all' },
      title: roomName ? `${roomName} Announcement · ${cleanTitle}` : cleanTitle,
      body: cleanBody,
      priority: input.priority,
      eventKey: 'announcement',
      category: 'alert',
      channelId: input.priority === 'emergency' ? 'urgent' : 'meetings',
      routeByRole: {
        parent: '/(parent)/messages',
        teacher: '/(teacher)/messages',
        director: '/director-messages',
      },
      data: { announcementId: announcement.id, classroomId: input.classroomId ?? null },
    });
  },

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

  createInvoice: (input) => {
    const state = get();
    if (!guardRoleAction(state.currentUser, 'create_invoice')) return;
    const plan = state.feePlans.find((f) => f.id === input.feePlanId);
    const child = state.children.find((c) => c.id === input.childId);
    if (!plan || !child) return;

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

    set({
      invoices: [invoice, ...state.invoices],
      ledger: [chargeEntry, ...state.ledger],
    });
    void dispatchPushNotification({
      organizationId: resolveActiveCenterId(state),
      target: { scope: 'child_guardians', childId: child.id },
      title: `New Invoice · ${invNum}`,
      body: `${plan.name} for ${child.firstName} ($${(totalCents / 100).toFixed(2)}) due ${input.dueDate}.`,
      eventKey: 'invoice',
      category: 'reminder',
      channelId: 'default',
      data: { route: '/billing', invoiceId: invoice.id, childId: child.id },
    });
  },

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
    void dispatchPushNotification({
      organizationId: resolveActiveCenterId(state),
      target: { scope: 'directors' },
      title: `Payment Received · ${inv.invoiceNumber}`,
      body: `${state.currentUser?.fullName ?? 'Parent'} paid $${(inv.totalCents / 100).toFixed(2)} via ${method.toUpperCase()}.`,
      eventKey: 'payment',
      category: 'reminder',
      channelId: 'default',
      data: { route: '/director-billing', invoiceId: inv.id },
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

  assignLearningActivity: (activityId, childId) => {
    const state = get();
    if (!guardRoleAction(state.currentUser, 'curriculum_assign')) return;
    const child = state.children.find((c) => c.id === childId);
    if (state.currentUser && !canAccessChild(state.currentUser, child)) return;
    const activity = state.learningActivities.find((a) => a.id === activityId);
    if (!activity || activity.assignedChildIds.includes(childId)) return;
    set({
      learningActivities: state.learningActivities.map((a) =>
        a.id === activityId ? { ...a, assignedChildIds: [...a.assignedChildIds, childId] } : a
      ),
    });
    void dispatchPushNotification({
      organizationId: resolveActiveCenterId(state),
      target: { scope: 'child_guardians', childId },
      title: `New Learning Activity · ${child?.firstName ?? 'Child'}`,
      body: `${activity.title} was assigned by your teaching team.`,
      eventKey: 'learning',
      category: 'achievement',
      channelId: 'reports',
      data: { route: `/activity/${activityId}`, activityId, childId },
    });
  },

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

  addCalendarEvent: (input) => {
    const state = get();
    if (!guardRoleAction(state.currentUser, 'calendar_create')) return;
    const eventTitle = input.title.trim();
    const dateLabel = input.dateLabel.trim() || 'Fri, Dec 18';
    const timeRange = input.timeRange.trim() || '10:00 AM';
    const location = input.location.trim() || 'Main Studio';
    const event: CalendarEvent = {
      id: `cal-${Date.now()}`,
      organizationId: state.organization.id,
      classroomId: input.classroomId ?? null,
      title: eventTitle,
      dateLabel,
      timeRange,
      location,
      category: input.category,
      description: input.description.trim() || eventTitle,
      rsvpAccepted: false,
    };
    set({
      calendarEvents: [event, ...state.calendarEvents],
    });
    const isMeeting = input.category === 'meeting';
    const pushTitle = isMeeting ? `Meeting Scheduled · ${eventTitle}` : `New Event · ${eventTitle}`;
    const pushBody = `${dateLabel} · ${timeRange} · ${location}`;
    get().appendLocalNotification({
      roleTarget: 'all',
      title: pushTitle,
      body: pushBody,
      category: 'reminder',
      route: '/calendar',
    });
    void dispatchPushNotification({
      organizationId: resolveActiveCenterId(state),
      target: input.classroomId
        ? { scope: 'classroom', classroomId: input.classroomId }
        : { scope: 'org_all' },
      title: pushTitle,
      body: pushBody,
      eventKey: isMeeting ? 'meeting' : 'event',
      category: 'reminder',
      channelId: 'meetings',
      data: { route: '/calendar', eventId: event.id, classroomId: input.classroomId ?? null },
    });
  },

  toggleEventRsvp: (eventId) => {
    const state = get();
    if (!guardRoleAction(state.currentUser, 'calendar_rsvp')) return;
    const targetEvent = state.calendarEvents.find((ev) => ev.id === eventId);
    if (!targetEvent) return;
    const nextAccepted = !targetEvent.rsvpAccepted;
    set({
      calendarEvents: state.calendarEvents.map((ev) =>
        ev.id === eventId ? { ...ev, rsvpAccepted: nextAccepted } : ev
      ),
    });
    if (nextAccepted) {
      void dispatchPushNotification({
        organizationId: resolveActiveCenterId(state),
        target: targetEvent.classroomId
          ? { scope: 'classroom', classroomId: targetEvent.classroomId }
          : { scope: 'directors' },
        title: `RSVP Confirmed · ${targetEvent.title}`,
        body: `${state.currentUser?.fullName ?? 'A family'} accepted "${targetEvent.title}".`,
        eventKey: 'meeting_rsvp',
        category: 'reminder',
        channelId: 'meetings',
        data: { route: '/calendar', eventId },
      });
    }
  },

  appendLocalNotification: (notif) =>
    set((state) => {
      const nextId = notif.id ?? `notif-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
      if (state.notifications.some((n) => n.id === nextId)) {
        return state;
      }
      return {
        notifications: [
          {
            id: nextId,
            roleTarget: notif.roleTarget,
            title: notif.title,
            body: notif.body,
            timeLabel: notif.timeLabel ?? 'Just now',
            category: notif.category,
            unread: notif.unread ?? true,
            route: notif.route,
          },
          ...state.notifications,
        ].slice(0, 80),
      };
    }),

  upsertRemoteNotifications: (items) =>
    set((state) => {
      const seen = new Set<string>();
      const merged: AppNotification[] = [];
      for (const item of [...items, ...state.notifications]) {
        if (seen.has(item.id)) continue;
        seen.add(item.id);
        merged.push(item);
      }
      return { notifications: merged.slice(0, 80) };
    }),

  markNotificationRead: (notificationId) => {
    const state = get();
    const visibleIds = new Set(
      filterNotificationsForUser(state.currentUser, state.notifications).map((n) => n.id)
    );
    if (state.currentUser && !visibleIds.has(notificationId)) return;
    set({
      notifications: state.notifications.map((n) =>
        n.id === notificationId ? { ...n, unread: false } : n
      ),
    });
    if (isSupabaseConfigured && isUuid(notificationId) && !process.env.JEST_WORKER_ID) {
      void hasActiveSupabaseSession().then((active) => {
        if (!active) return;
        void supabase
          .from('notifications')
          .update({ read_at: new Date().toISOString() })
          .eq('id', notificationId);
      });
    }
  },

  markAllNotificationsRead: () => {
    const state = get();
    const visibleIds = new Set(
      filterNotificationsForUser(state.currentUser, state.notifications).map((n) => n.id)
    );
    set({
      notifications: state.notifications.map((n) =>
        !state.currentUser || visibleIds.has(n.id) ? { ...n, unread: false } : n
      ),
    });
    const userId = state.currentUser?.id;
    if (isSupabaseConfigured && userId && isUuid(userId) && !process.env.JEST_WORKER_ID) {
      void hasActiveSupabaseSession().then((active) => {
        if (!active) return;
        void supabase
          .from('notifications')
          .update({ read_at: new Date().toISOString() })
          .eq('user_id', userId)
          .is('read_at', null);
      });
    }
  },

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

