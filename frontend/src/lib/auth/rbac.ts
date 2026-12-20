import { canonicalizeRoute } from '@/lib/auth/deepLinks';
import {
  getAllowedGroupForRole,
  normalizeRole,
  ROLE_HOME_ROUTE,
  ROLE_TO_GROUP,
  type RouteGroupName,
} from '@/lib/auth/roles';
import type {
  ActivityLog,
  AppNotification,
  AppUser,
  Child,
  Classroom,
  Conversation,
  Invoice,
  UserRole,
} from '@/lib/types/domain';

export { ROLE_HOME_ROUTE, ROLE_TO_GROUP, getAllowedGroupForRole, normalizeRole };
export type { RouteGroupName };

export const ROLE_ROUTE_MATRIX: {
  pattern: string;
  roles: UserRole[];
  description: string;
}[] = [
  { pattern: '/(parent)/*', roles: ['parent'], description: 'Parent tabs (Home, Learn, Progress, Messages, Family)' },
  { pattern: '/calendar', roles: ['parent'], description: 'Family calendar & conference RSVPs' },
  { pattern: '/gallery', roles: ['parent'], description: 'Family classroom & artwork gallery' },
  { pattern: '/billing', roles: ['parent'], description: 'Family tuition invoices & Stripe payments' },
  { pattern: '/(auth)/kiosk-pin', roles: ['parent'], description: 'Parent tablet check-in PIN setup' },
  { pattern: '/(teacher)/*', roles: ['teacher'], description: 'Teacher tabs (Roster, Learn, Observe, Messages, Planner)' },
  { pattern: '/kiosk', roles: ['teacher', 'director'], description: 'Classroom check-in / pickup kiosk' },
  { pattern: '/(center)/*', roles: ['director'], description: 'Center Admin tabs (Overview, Users, Classes, Analytics, System)' },
  { pattern: '/attendance', roles: ['director'], description: 'Center-wide attendance & CSV enrollment import' },
  { pattern: '/director-billing', roles: ['director'], description: 'Center tuition ledger, fee plans & invoice creation' },
  { pattern: '/director-messages', roles: ['director'], description: 'Center-wide announcements & threads' },
  { pattern: '/invites', roles: ['director'], description: 'Staff & parent invitation management' },
  { pattern: '/child/[childId]', roles: ['parent', 'teacher', 'director'], description: 'Scoped child profile (own child / assigned room / center)' },
  { pattern: '/activity/[activityId]', roles: ['parent', 'teacher', 'director'], description: 'Interactive learning activity card' },
  { pattern: '/media/[mediaId]', roles: ['parent', 'teacher', 'director'], description: 'Scoped classroom photo viewer' },
  { pattern: '/chat/[conversationId]', roles: ['parent', 'teacher', 'director'], description: 'Participant-scoped conversation thread' },
  { pattern: '/notifications', roles: ['parent', 'teacher', 'director'], description: 'Role-filtered notification center' },
  { pattern: '/settings', roles: ['parent', 'teacher', 'director'], description: 'Profile, appearance & role-scoped security' },
];

const PARENT_ONLY_ROOTS = new Set(['(parent)', 'calendar', 'gallery', 'billing']);
const TEACHER_ONLY_ROOTS = new Set(['(teacher)']);
const CENTER_ONLY_ROOTS = new Set(['(center)', '(director)', 'attendance', 'director-billing', 'director-messages', 'invites']);
const STAFF_ONLY_ROOTS = new Set(['kiosk']);
const SHARED_PROTECTED_ROOTS = new Set(['child', 'activity', 'media', 'chat', 'notifications', 'settings']);
export const ROLE_GROUP_SEGMENTS = new Set<string>(['(parent)', '(teacher)', '(center)', '(director)']);

/** All protected top-level Expo Router segments requiring an authenticated session. */
export const ALL_PROTECTED_SEGMENTS = new Set<string>([
  ...PARENT_ONLY_ROOTS,
  ...TEACHER_ONLY_ROOTS,
  ...CENTER_ONLY_ROOTS,
  ...STAFF_ONLY_ROOTS,
  ...SHARED_PROTECTED_ROOTS,
]);

/**
 * Checks whether `rawRole` is permitted to occupy top-level Expo Router segment `firstSegment`.
 * Uses `useSegments()` values directly (preserving `(parent)`, `(teacher)`, `(center)`) rather than
 * group-stripped `pathname` strings.
 */
export function canRoleAccessSegment(
  rawRole: unknown,
  firstSegment: string,
  secondSegment = ''
): boolean {
  const role = normalizeRole(rawRole);
  if (!role || !firstSegment) return false;

  if (firstSegment === '(auth)') {
    if (secondSegment === 'kiosk-pin') {
      return role === 'parent';
    }
    return true;
  }
  if (firstSegment === 'join') {
    return true;
  }
  if (ROLE_GROUP_SEGMENTS.has(firstSegment)) {
    return firstSegment === ROLE_TO_GROUP[role];
  }
  if (PARENT_ONLY_ROOTS.has(firstSegment)) {
    return role === 'parent';
  }
  if (TEACHER_ONLY_ROOTS.has(firstSegment)) {
    return role === 'teacher';
  }
  if (CENTER_ONLY_ROOTS.has(firstSegment)) {
    return role === 'director';
  }
  if (STAFF_ONLY_ROOTS.has(firstSegment)) {
    return role === 'teacher' || role === 'director';
  }
  if (SHARED_PROTECTED_ROOTS.has(firstSegment)) {
    return true;
  }
  return false;
}

/** Checks whether `role` is permitted to open `rawPath` (after canonicalization). */
export function canAccessRoute(role: UserRole, rawPath: string): boolean {
  const normalizedRole = normalizeRole(role);
  if (!normalizedRole) return false;

  const canonical = canonicalizeRoute(rawPath).split('?')[0].split('#')[0];
  if (!canonical || canonical === '/') return false;

  const parts = canonical.replace(/^\/+/, '').split('/');
  const firstSegment = parts[0] ?? '';
  const secondSegment = parts[1] ?? '';
  return canRoleAccessSegment(normalizedRole, firstSegment, secondSegment);
}

/** Validates whether a pending deep link target is valid and allowed for `role` after login. */
export function canAccessPendingDeepLink(role: UserRole, rawPath: string | null | undefined): boolean {
  if (!rawPath) return false;
  const canonical = canonicalizeRoute(rawPath).split('?')[0].split('#')[0];
  if (!canonical || canonical === '/' || (canonical.startsWith('/(auth)') && canonical !== '/(auth)/kiosk-pin')) {
    return false;
  }
  return canAccessRoute(role, canonical);
}

/** Scopes classrooms visible to staff; parents cannot view classroom management lists. */
export function getAccessibleClassrooms(user: AppUser | null, classrooms: Classroom[]): Classroom[] {
  if (!user) return [];
  if (user.role === 'director') {
    return classrooms.filter((c) => c.organizationId === user.organizationId);
  }
  if (user.role === 'teacher') {
    return classrooms.filter(
      (c) => c.organizationId === user.organizationId && user.assignedClassroomIds.includes(c.id)
    );
  }
  return [];
}

export type ChildAccessDecisionReason =
  | 'allowed'
  | 'unauthenticated'
  | 'unknown_role'
  | 'child_missing'
  | 'missing_user_center_id'
  | 'missing_child_center_id'
  | 'center_mismatch'
  | 'not_assigned_classroom'
  | 'not_linked_guardian';

export interface ChildAccessDecision {
  allowed: boolean;
  reason: ChildAccessDecisionReason;
  normalizedRole: UserRole | null;
  userCenterId: string | null;
  childCenterId: string | null;
}

function normalizeCenterId(value: string | null | undefined): string | null {
  if (typeof value !== 'string') return null;
  const trimmed = value.trim();
  return trimmed.length > 0 ? trimmed : null;
}

/**
 * Evaluates child access permission with explicit denial reasons and single role normalization.
 * Strictly enforces tenant isolation:
 *  - center_admin / director: any child whose center/org matches the admin's non-empty centerId
 *  - teacher: only children in their assigned classrooms within their center
 *  - parent: only their own linked children within their center
 */
export function evaluateChildAccess(
  user: (Pick<AppUser, 'id' | 'organizationId' | 'assignedClassroomIds' | 'childIds'> & {
    role: UserRole | string;
    centerId?: string | null;
  }) | null | undefined,
  child: (Pick<Child, 'id' | 'organizationId' | 'classroomId' | 'guardianIds'> & {
    centerId?: string | null;
  }) | null | undefined
): ChildAccessDecision {
  if (!user) {
    return {
      allowed: false,
      reason: 'unauthenticated',
      normalizedRole: null,
      userCenterId: null,
      childCenterId: normalizeCenterId(child?.centerId ?? child?.organizationId),
    };
  }

  const normalizedRole = normalizeRole(user.role);
  const userCenterId = normalizeCenterId(user.centerId ?? user.organizationId);
  const childCenterId = normalizeCenterId(child?.centerId ?? child?.organizationId);

  if (!normalizedRole) {
    return {
      allowed: false,
      reason: 'unknown_role',
      normalizedRole: null,
      userCenterId,
      childCenterId,
    };
  }

  if (!child) {
    return {
      allowed: false,
      reason: 'child_missing',
      normalizedRole,
      userCenterId,
      childCenterId: null,
    };
  }

  if (!userCenterId) {
    return {
      allowed: false,
      reason: 'missing_user_center_id',
      normalizedRole,
      userCenterId: null,
      childCenterId,
    };
  }

  if (!childCenterId) {
    return {
      allowed: false,
      reason: 'missing_child_center_id',
      normalizedRole,
      userCenterId,
      childCenterId: null,
    };
  }

  if (childCenterId !== userCenterId) {
    return {
      allowed: false,
      reason: 'center_mismatch',
      normalizedRole,
      userCenterId,
      childCenterId,
    };
  }

  if (normalizedRole === 'director') {
    return {
      allowed: true,
      reason: 'allowed',
      normalizedRole,
      userCenterId,
      childCenterId,
    };
  }

  if (normalizedRole === 'teacher') {
    const allowed = Array.isArray(user.assignedClassroomIds)
      ? user.assignedClassroomIds.includes(child.classroomId)
      : false;
    return {
      allowed,
      reason: allowed ? 'allowed' : 'not_assigned_classroom',
      normalizedRole,
      userCenterId,
      childCenterId,
    };
  }

  const isGuardian =
    (Array.isArray(user.childIds) && user.childIds.includes(child.id)) ||
    (Array.isArray(child.guardianIds) && child.guardianIds.includes(user.id));

  return {
    allowed: isGuardian,
    reason: isGuardian ? 'allowed' : 'not_linked_guardian',
    normalizedRole,
    userCenterId,
    childCenterId,
  };
}

/** Checks if `user` can access a specific classroom by role & org/assignment scope. */
export function canAccessClassroom(user: AppUser | null, classroomId: string | null | undefined): boolean {
  if (!user || !classroomId) return false;
  const normalizedRole = normalizeRole(user.role);
  if (normalizedRole === 'director') return true;
  if (normalizedRole === 'teacher') {
    return Array.isArray(user.assignedClassroomIds) && user.assignedClassroomIds.includes(classroomId);
  }
  return false;
}

/** Checks if `user` can read a child's record & care logs. */
export function canAccessChild(
  user: (Pick<AppUser, 'id' | 'organizationId' | 'assignedClassroomIds' | 'childIds'> & {
    role: UserRole | string;
    centerId?: string | null;
  }) | null,
  child: (Pick<Child, 'id' | 'organizationId' | 'classroomId' | 'guardianIds'> & {
    centerId?: string | null;
  }) | null | undefined
): boolean {
  return evaluateChildAccess(user, child).allowed;
}

/** Checks if `user` can view a classroom daily log / photo media item. */
export function canAccessActivityLog(
  user: AppUser | null,
  log: Pick<ActivityLog, 'organizationId' | 'classroomId' | 'childId'> | null | undefined,
  children: Child[]
): boolean {
  if (!user || !log || log.organizationId !== user.organizationId) return false;
  if (user.role === 'director') return true;
  if (user.role === 'teacher') {
    return user.assignedClassroomIds.includes(log.classroomId);
  }
  return (
    user.childIds.includes(log.childId) ||
    children.some((c) => c.id === log.childId && c.guardianIds.includes(user.id))
  );
}

/** Checks if `user` can read/send messages in a conversation thread. */
export function canAccessConversation(
  user: AppUser | null,
  conversation: Pick<Conversation, 'organizationId' | 'classroomId' | 'participantIds'> | null | undefined
): boolean {
  if (!user || !conversation || conversation.organizationId !== user.organizationId) return false;
  if (user.role === 'director') return true;
  if (conversation.participantIds.includes(user.id)) return true;
  if (user.role === 'teacher' && conversation.classroomId) {
    return user.assignedClassroomIds.includes(conversation.classroomId);
  }
  return false;
}

/** Checks if `user` can view or pay an invoice (teachers are strictly denied billing access). */
export function canAccessInvoice(
  user: AppUser | null,
  invoice: Pick<Invoice, 'organizationId' | 'guardianUserId' | 'childId'> | null | undefined
): boolean {
  if (!user || !invoice || invoice.organizationId !== user.organizationId) return false;
  if (user.role === 'director') return true;
  if (user.role === 'teacher') return false;
  return invoice.guardianUserId === user.id || user.childIds.includes(invoice.childId);
}

/** Filters inbox notifications so no role receives alerts or links intended for another role. */
export function filterNotificationsForUser(
  user: AppUser | null,
  notifications: AppNotification[]
): AppNotification[] {
  if (!user) return [];
  return notifications.filter((item) => {
    const matchesTarget = item.roleTarget === 'all' || item.roleTarget === user.role;
    if (!matchesTarget) return false;
    if (item.route) {
      return canAccessRoute(user.role, item.route);
    }
    return true;
  });
}

export type PrivilegedAction =
  | 'manage_organization'
  | 'manage_invites'
  | 'manage_users'
  | 'manage_classrooms'
  | 'import_children'
  | 'edit_child_profile'
  | 'create_fee_plan'
  | 'create_invoice'
  | 'pay_invoice'
  | 'toggle_autopay'
  | 'attendance_write'
  | 'report_absence'
  | 'activity_log_write'
  | 'acknowledge_incident'
  | 'post_announcement'
  | 'manage_pickups'
  | 'send_message'
  | 'curriculum_create'
  | 'curriculum_assign'
  | 'curriculum_complete'
  | 'calendar_create'
  | 'calendar_rsvp';

const ACTION_ROLES: Record<PrivilegedAction, readonly UserRole[]> = {
  manage_organization: ['director'],
  manage_invites: ['director'],
  manage_users: ['director'],
  manage_classrooms: ['director'],
  import_children: ['director'],
  edit_child_profile: ['director'],
  create_fee_plan: ['director'],
  create_invoice: ['director'],
  pay_invoice: ['parent', 'director'],
  toggle_autopay: ['parent', 'director'],
  attendance_write: ['teacher', 'director'],
  report_absence: ['parent', 'teacher', 'director'],
  activity_log_write: ['teacher', 'director'],
  acknowledge_incident: ['parent'],
  post_announcement: ['teacher', 'director'],
  manage_pickups: ['parent', 'director'],
  send_message: ['parent', 'teacher', 'director'],
  curriculum_create: ['teacher', 'director'],
  curriculum_assign: ['teacher', 'director'],
  curriculum_complete: ['parent', 'teacher', 'director'],
  calendar_create: ['teacher', 'director'],
  calendar_rsvp: ['parent', 'teacher', 'director'],
};

/** Central action-level authorization predicate used by UI handlers & store mutations. */
export function isRoleAuthorized(
  user: AppUser | null | undefined,
  action: PrivilegedAction
): boolean {
  if (!user) return false;
  const normalizedRole = normalizeRole(user.role);
  if (!normalizedRole) return false;
  return ACTION_ROLES[action].includes(normalizedRole);
}
