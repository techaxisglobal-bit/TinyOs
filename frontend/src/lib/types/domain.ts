export type UserRole = 'parent' | 'teacher' | 'director';
export type AuthProviderId = 'email' | 'google' | 'apple';

export type ClassroomColorToken = 'coral' | 'aqua' | 'violet' | 'sun';

export type AttendanceStatus = 'checked_in' | 'checked_out' | 'absent';
export type VerificationMethod = 'tap' | 'hold' | 'qr' | 'pin' | 'parent_absence';

export type ActivityType =
  | 'meal'
  | 'nap'
  | 'diaper'
  | 'potty'
  | 'mood'
  | 'activity'
  | 'incident'
  | 'medication'
  | 'eod_summary';

export type InvoiceStatus = 'draft' | 'open' | 'paid' | 'overdue' | 'void';
export type PaymentMethod = 'card' | 'ach' | 'manual_cash' | 'manual_check' | 'autopay';

export interface Organization {
  id: string;
  name: string;
  slug: string;
  timezone: string;
  stripeAccountId?: string | null;
  stripeOnboardingComplete: boolean;
}

export interface Site {
  id: string;
  organizationId: string;
  name: string;
  address?: string | null;
  phone?: string | null;
  licenseNumber?: string | null;
}

export interface Classroom {
  id: string;
  organizationId: string;
  centerId?: string | null;
  siteId: string;
  name: string;
  ageGroup: 'infant' | 'toddler' | 'preschool' | 'after_school';
  targetRatioChildren: number;
  targetRatioStaff: number;
  capacity: number;
  colorToken: ClassroomColorToken;
  activeStaffCount: number;
}

export interface EmergencyContact {
  name: string;
  phone: string;
  relation: string;
}

export interface Child {
  id: string;
  organizationId: string;
  centerId?: string | null;
  siteId: string;
  classroomId: string;
  firstName: string;
  lastName: string;
  dob: string;
  avatarColor: string;
  allergies: string[];
  medicalNotes?: string | null;
  emergencyContacts: EmergencyContact[];
  enrollmentStatus: 'enrolled' | 'waitlist' | 'withdrawn' | 'graduated';
  guardianIds: string[];
  strengths?: string[];
}

export interface AuthorizedPickup {
  id: string;
  organizationId: string;
  childId: string;
  fullName: string;
  relationship: string;
  phone: string;
  pinCode: string;
  qrToken: string;
  isActive: boolean;
}

export interface AttendanceRecord {
  id: string;
  organizationId: string;
  siteId: string;
  classroomId: string;
  childId: string;
  attendanceDate: string;
  status: AttendanceStatus;
  checkedInAt?: string | null;
  checkedOutAt?: string | null;
  checkedInBy?: string | null;
  checkedOutBy?: string | null;
  pickupPersonId?: string | null;
  verificationMethod?: VerificationMethod | null;
  absenceReason?: string | null;
  clientMutationId?: string;
  syncStatus?: 'synced' | 'pending' | 'conflict';
}

export interface ActivityLog {
  id: string;
  organizationId: string;
  siteId: string;
  classroomId: string;
  childId: string;
  authorId: string;
  authorName: string;
  type: ActivityType;
  title: string;
  notes?: string | null;
  payload: Record<string, string | number | boolean>;
  occurredAt: string;
  mediaUri?: string | null;
  requiresParentAck: boolean;
  acknowledgedBy?: string | null;
  acknowledgedAt?: string | null;
  clientMutationId?: string;
  syncStatus?: 'synced' | 'pending' | 'conflict';
}

export interface Conversation {
  id: string;
  organizationId: string;
  classroomId?: string | null;
  type: 'direct' | 'group';
  title: string;
  participantIds: string[];
  unreadCount: number;
  lastMessageAt: string;
  lastMessagePreview: string;
}

export interface ChatMessage {
  id: string;
  organizationId: string;
  conversationId: string;
  senderId: string;
  senderName: string;
  senderRole: UserRole;
  body: string;
  mediaUri?: string | null;
  readBy: string[];
  createdAt: string;
}

export interface Announcement {
  id: string;
  organizationId: string;
  classroomId?: string | null;
  authorId: string;
  authorName: string;
  title: string;
  body: string;
  priority: 'normal' | 'urgent' | 'emergency';
  publishedAt: string;
}

export interface FeePlan {
  id: string;
  organizationId: string;
  name: string;
  description: string;
  amountCents: number;
  cadence: 'weekly' | 'biweekly' | 'monthly' | 'one_time';
  ageGroup?: string;
  isActive: boolean;
}

export interface InvoiceLineItem {
  label: string;
  amountCents: number;
}

export interface Invoice {
  id: string;
  organizationId: string;
  siteId: string;
  guardianUserId: string;
  childId: string;
  feePlanId?: string;
  invoiceNumber: string;
  status: InvoiceStatus;
  subtotalCents: number;
  discountCents: number;
  prorationCents: number;
  totalCents: number;
  autopayEnabled: boolean;
  dueDate: string;
  lineItems: InvoiceLineItem[];
  paidAt?: string | null;
}

export interface Payment {
  id: string;
  organizationId: string;
  invoiceId: string;
  payerUserId: string;
  method: PaymentMethod;
  amountCents: number;
  status: 'pending' | 'succeeded' | 'failed' | 'refunded';
  receiptNumber: string;
  createdAt: string;
}

export interface LedgerEntry {
  id: string;
  organizationId: string;
  invoiceId?: string | null;
  paymentId?: string | null;
  entryType: 'charge' | 'payment' | 'refund' | 'discount' | 'proration' | 'adjustment';
  amountCents: number;
  balanceAfterCents: number;
  description: string;
  idempotencyKey: string;
  createdAt: string;
}

export interface AppUser {
  id: string;
  organizationId: string;
  centerId?: string | null;
  email: string;
  fullName: string;
  phone?: string;
  role: UserRole;
  assignedClassroomIds: string[];
  childIds: string[];
  locale: 'en' | 'es';
  authProvider?: AuthProviderId;
  authProviders?: AuthProviderId[];
  biometricEnabled: boolean;
  autoLockMinutes?: number;
  hasKioskPin?: boolean;
  consentSignedAt?: string | null;
  quietHoursStart?: string | null;
  quietHoursEnd?: string | null;
  notificationPreferences: {
    push: boolean;
    email: boolean;
    sms: boolean;
    emergencyBypass: boolean;
    announcements?: boolean;
    messages?: boolean;
    attendance?: boolean;
    reports?: boolean;
    incidents?: boolean;
    meetings?: boolean;
    billing?: boolean;
    ratioAlerts?: boolean;
  };
}

export interface Membership {
  id: string;
  organizationId: string;
  centerId?: string | null;
  organizationName: string;
  role: UserRole;
  isOwner: boolean;
  siteId?: string | null;
  classroomIds: string[];
  childIds: string[];
  status: 'active' | 'invited' | 'suspended';
}

export type InviteStatus = 'valid' | 'expired' | 'used' | 'revoked' | 'invalid';

export interface CenterInvite {
  id: string;
  organizationId: string;
  shortCode: string;
  token: string;
  deepLink: string;
  role: 'teacher' | 'parent';
  email?: string | null;
  phone?: string | null;
  deliveryChannel: 'email' | 'sms' | 'code';
  classroomId?: string | null;
  childId?: string | null;
  childNameHint?: string | null;
  expiresAt: string;
  usedAt?: string | null;
  revokedAt?: string | null;
  createdAt: string;
}

export interface InviteLookupResult {
  valid: boolean;
  status: InviteStatus;
  centerName?: string;
  role?: 'teacher' | 'parent';
  requiresChildConfirmation?: boolean;
  childHintInitial?: string | null;
  expiresAt?: string;
  invite?: CenterInvite;
}

export interface StaffMember {
  id: string;
  userId: string;
  fullName: string;
  email: string;
  title: string;
  classroomIds: string[];
  kioskPin: string;
  isActive: boolean;
}

export interface AuditLogEntry {
  id: string;
  organizationId: string;
  actorName: string;
  action: string;
  targetTable: string;
  metadata: Record<string, unknown>;
  createdAt: string;
}

export type LearningCategory = 'language' | 'math' | 'creativity' | 'motor' | 'social';
export type ActivityDifficulty = 'explorer' | 'builder' | 'star';

export interface LearningStep {
  id: string;
  prompt: string;
  hint: string;
  completedLabel: string;
}

export interface LearningActivity {
  id: string;
  organizationId: string;
  title: string;
  category: LearningCategory;
  difficulty: ActivityDifficulty;
  durationMinutes: number;
  ageGroup: Classroom['ageGroup'];
  summary: string;
  materials: string[];
  steps: LearningStep[];
  assignedChildIds: string[];
  completedByChildIds: string[];
}

export interface ChildMilestone {
  id: string;
  childId: string;
  domain: LearningCategory;
  title: string;
  achievedAt: string;
  note: string;
}

export interface SkillDomainProgress {
  childId: string;
  scores: Record<LearningCategory, number>; // 0-100
  weeklyMinutes: number[]; // Mon-Sun
  monthlyAttendancePct: number;
}

export interface CalendarEvent {
  id: string;
  organizationId: string;
  classroomId?: string | null;
  title: string;
  dateLabel: string;
  timeRange: string;
  location: string;
  category: 'event' | 'meeting' | 'lesson' | 'reminder';
  description: string;
  rsvpAccepted?: boolean;
}

export interface AppNotification {
  id: string;
  roleTarget: UserRole | 'all';
  title: string;
  body: string;
  timeLabel: string;
  category: 'achievement' | 'message' | 'reminder' | 'alert';
  unread: boolean;
  route?: string;
}

export interface ObservationTemplate {
  id: string;
  title: string;
  type: ActivityType;
  category: LearningCategory;
  defaultNotes: string;
}

export interface ManagedUserRecord {
  id: string;
  fullName: string;
  email: string;
  role: 'parent' | 'teacher' | 'director';
  classroomName?: string;
  status: 'active' | 'invited' | 'inactive';
  lastActiveLabel: string;
  canApproveCheckIn: boolean;
  canManageBilling: boolean;
}

