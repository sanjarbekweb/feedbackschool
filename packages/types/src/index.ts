/**
 * Shared domain types and contracts for School Psychology Support System.
 * Single source of truth consumed by apps/backend and apps/frontend.
 */

// ==========================================
// Domain Enums
// ==========================================

export const UserRole = {
  STUDENT: 'STUDENT',
  STAFF: 'STAFF',
  ADMIN: 'ADMIN',
} as const;
export type UserRole = (typeof UserRole)[keyof typeof UserRole];

/** Who writes through the bot. Every non-staff account is role STUDENT; this says who they really are. */
export const PersonKind = {
  STUDENT: 'STUDENT',
  PARENT: 'PARENT',
  TEACHER: 'TEACHER',
} as const;
export type PersonKind = (typeof PersonKind)[keyof typeof PersonKind];

export const ConversationStatus = {
  UNANSWERED: 'UNANSWERED',
  IN_PROGRESS: 'IN_PROGRESS',
  ANSWERED: 'ANSWERED',
  CLOSED: 'CLOSED',
} as const;
export type ConversationStatus = (typeof ConversationStatus)[keyof typeof ConversationStatus];

export const SenderType = {
  STUDENT: 'STUDENT',
  STAFF: 'STAFF',
  SYSTEM: 'SYSTEM',
} as const;
export type SenderType = (typeof SenderType)[keyof typeof SenderType];

export const ConversationCategory = {
  GENERAL: 'GENERAL',
  ACADEMIC: 'ACADEMIC',
  PERSONAL: 'PERSONAL',
  SOCIAL: 'SOCIAL',
  URGENT: 'URGENT',
} as const;
export type ConversationCategory = (typeof ConversationCategory)[keyof typeof ConversationCategory];

// ==========================================
// Core Entities
// ==========================================

export interface User {
  id: string;
  telegramId?: string | null;
  email?: string | null;
  role: UserRole;
  staffRoleId?: string | null;
  displayName?: string | null;
  isActive: boolean;
  studentIdentifier?: string | null;
  fullName?: string | null;
  className?: string | null;
  kind?: PersonKind | null;
  childName?: string | null;
  createdAt: Date | string;
  updatedAt: Date | string;
}

export interface Conversation {
  id: string;
  caseId: string; // e.g. '#A81F42'
  studentId: string;
  status: ConversationStatus;
  category: ConversationCategory;
  createdAt: Date | string;
  updatedAt: Date | string;
  lastMessageAt: Date | string;
  // Optional relations
  student?: User | null;
  messages?: Message[];
  _count?: {
    messages: number;
  };
}

export interface Message {
  id: string;
  conversationId: string;
  senderId: string;
  senderType: SenderType;
  content: string;
  createdAt: Date | string;
  readAt?: Date | string | null;
}

export interface AuditLog {
  id: string;
  actorId: string;
  action: string;
  targetType: string;
  targetId: string;
  metadata?: Record<string, unknown> | null;
  createdAt: Date | string;
}

// ==========================================
// Pagination & Common API Types
// ==========================================

export interface PaginationQuery {
  page?: number;
  limit?: number;
}

export interface PaginatedResponse<T> {
  data: T[];
  meta: PaginationMeta;
}

export interface PaginationMeta {
  total: number;
  page: number;
  limit: number;
  totalPages: number;
  hasNextPage: boolean;
  hasPreviousPage: boolean;
}

export interface ApiResponse<T = unknown, TMeta = never> {
  success: boolean;
  data?: T;
  meta?: TMeta;
  error?: {
    code: string;
    message: string;
    details?: unknown;
  };
}

export type PaginatedApiResponse<T> = ApiResponse<T[], PaginationMeta>;

// ==========================================
// Auth DTOs
// ==========================================

export interface StaffLoginDto {
  email: string;
  password: string;
}

export interface CurrentUser {
  id: string;
  telegramId?: string | null;
  email?: string | null;
  role: UserRole;
  staffRoleId?: string | null;
  displayName?: string | null;
  studentIdentifier?: string | null;
  /** Admins only: the staff section (role id) they chose to look at; null = all sections. Staff always see their own role. */
  section?: string | null;
}

/** One dashboard section (a staff role) with its counts, for the admin's section picker. */
export interface SectionSummary {
  id: string;
  name: string;
  unanswered: number;
  total: number;
}

export interface AuthSession {
  user: CurrentUser;
  expiresAt: string;
}

// ==========================================
// Conversation API DTOs
// ==========================================

export interface CreateConversationDto {
  category: ConversationCategory;
  initialMessage: string;
  recipientRoleId?: string;
  studentTelegramId: string;
}

export interface UpdateConversationDto {
  status?: ConversationStatus;
  category?: ConversationCategory;
}

export interface StudentReference {
  studentIdentifier: string | null;
  fullName: string | null;
  className: string | null;
  kind: PersonKind | null;
  childName: string | null;
}

export interface ConversationListItem {
  id: string;
  caseId: string;
  recipientRoleId?: string;
  status: ConversationStatus;
  category: ConversationCategory;
  createdAt: Date | string;
  lastMessageAt: Date | string;
  student: StudentReference;
  _count: {
    messages: number;
  };
  /** Newest message, shortened, for the chat-list preview (staff dashboard only). */
  lastMessage?: { content: string; senderType: SenderType; createdAt: Date | string } | null;
}

export interface ConversationDetail extends ConversationListItem {
  updatedAt: Date | string;
}

export interface ConversationFilterQuery extends PaginationQuery {
  status?: ConversationStatus;
  category?: ConversationCategory;
  search?: string;
  sortBy?: 'newest' | 'oldest' | 'lastMessage';
  date?: string; // YYYY-MM-DD
}

export interface CalendarDateCount {
  date: string; // YYYY-MM-DD
  count: number;
}

export interface CalendarDatesResponse {
  month: string; // YYYY-MM
  dates: Record<string, number>;
}

// ==========================================
// Message API DTOs
// ==========================================

export interface CreateMessageDto {
  content: string;
}

export interface ConversationMessage {
  id: string;
  conversationId: string;
  senderType: SenderType;
  content: string;
  createdAt: Date | string;
  readAt: Date | string | null;
}

export interface StudentDirectoryItem {
  id: string;
  studentIdentifier: string | null;
  fullName: string | null;
  className: string | null;
  kind: PersonKind | null;
  childName: string | null;
  createdAt: Date | string;
  _count: {
    conversations: number;
  };
}

// ==========================================
// Dashboard Statistics DTOs
// ==========================================

export interface DashboardStatistics {
  totalConversations: number;
  totalStudents?: number;
  unansweredCount: number;
  inProgressCount: number;
  answeredCount: number;
  closedCount: number;
  averageResponseTimeMinutes: number | null;
  recentActivityCount: number;
  categoryBreakdown?: Record<string, number>;
  dutyRole?: string;
}

// ==========================================
// Realtime SSE Event Definitions
// ==========================================

export type SseEventType =
  | 'CONVERSATION_CREATED'
  | 'CONVERSATION_UPDATED'
  | 'MESSAGE_CREATED'
  | 'STATS_UPDATED';

export interface BaseSseEvent<T extends SseEventType, P> {
  type: T;
  timestamp: string;
  payload: P;
  recipientRoleId?: string;
}

export type ConversationCreatedSseEvent = BaseSseEvent<
  'CONVERSATION_CREATED',
  {
    conversationId: string;
    caseId: string;
    category: ConversationCategory;
    status: ConversationStatus;
    createdAt: string;
  }
>;

export type ConversationUpdatedSseEvent = BaseSseEvent<
  'CONVERSATION_UPDATED',
  {
    conversationId: string;
    caseId: string;
    status: ConversationStatus;
    category: ConversationCategory;
    updatedAt: string;
  }
>;

export type MessageCreatedSseEvent = BaseSseEvent<
  'MESSAGE_CREATED',
  {
    messageId: string;
    conversationId: string;
    caseId: string;
    senderType: SenderType;
    createdAt: string;
  }
>;

export type StatsUpdatedSseEvent = BaseSseEvent<
  'STATS_UPDATED',
  DashboardStatistics
>;

export type AppSseEvent =
  | ConversationCreatedSseEvent
  | ConversationUpdatedSseEvent
  | MessageCreatedSseEvent
  | StatsUpdatedSseEvent;

export type RealtimeEvent = AppSseEvent;

export interface StaffRoleItem {
  id: string;
  name: string;
  isActive: boolean;
}
export interface StaffAccount {
  id: string;
  displayName: string | null;
  email: string | null;
  role: UserRole;
  staffRoleId: string | null;
  isActive: boolean;
  staffRole: StaffRoleItem | null;
}
