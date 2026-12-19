import type { Timestamp } from 'firebase/firestore';

export type HomeworkPriority = 'low' | 'medium' | 'high';
export type HomeworkStatus = 'pending' | 'done';
export type HomeworkFilter = 'all' | 'pending' | 'alerts' | 'done';
export type HomeworkSort = 'dueAsc' | 'dueDesc' | 'priorityDesc' | 'createdDesc';
export type DeadlineState = 'overdue' | 'due-soon' | 'upcoming' | 'done';

/**
 * Limits synced verbatim with firebase-blueprint.json and firestore.rules
 */
export const SCHEMA_LIMITS = {
  UID_MAX: 128,
  DISPLAY_NAME_MAX: 100,
  EMAIL_MAX: 200,
  URL_MAX: 500,
  TITLE_MAX: 160,
  SUBJECT_MAX: 80,
  NOTES_MAX: 1000,
  TASK_COUNT_MIN: 1,
  TASK_COUNT_MAX: 500,
  REMINDER_MINUTES_MIN: 0,
  REMINDER_MINUTES_MAX: 10080,
  FILE_NAME_MAX: 200,
  FILE_TYPE_MAX: 100,
  FILE_SIZE_MAX: 500000000,
  STORAGE_UPLOAD_MAX_BYTES: 25 * 1024 * 1024,
  STORAGE_PATH_MAX: 500,
} as const;

export interface UserProfile {
  uid: string;
  displayName: string;
  email: string;
  photoURL: string;
  defaultReminderMinutes: number;
  browserNotificationsEnabled: boolean;
  createdAt: Timestamp | null;
  updatedAt: Timestamp | null;
}

export interface Homework {
  id: string;
  ownerId: string;
  title: string;
  subject: string;
  notes: string;
  dueAt: string; // ISO 8601
  taskCount: number;
  completedTaskCount: number;
  priority: HomeworkPriority;
  status: HomeworkStatus;
  reminderMinutesBefore: number;
  alertDismissed: boolean;
  createdAt: Timestamp | null;
  updatedAt: Timestamp | null;
}

export interface HomeworkInput {
  title: string;
  subject: string;
  notes: string;
  dueAt: string; // ISO 8601
  taskCount: number;
  completedTaskCount: number;
  priority: HomeworkPriority;
  status: HomeworkStatus;
  reminderMinutesBefore: number;
}

export interface AttachmentMetadata {
  id: string;
  ownerId: string;
  homeworkId: string;
  fileName: string;
  fileType: string;
  fileSizeBytes: number;
  referenceUrl: string;
  storagePath?: string;
  uploadedAt: Timestamp | null;
}

export interface AttachmentInput {
  fileName: string;
  fileType: string;
  fileSizeBytes: number;
  referenceUrl: string;
  storagePath?: string;
}

export interface ToastMessage {
  id: string;
  title: string;
  description?: string;
  tone: 'info' | 'warning' | 'success' | 'danger';
}

export const REMINDER_OPTIONS: { value: number; label: string }[] = [
  { value: 0, label: 'ไม่แจ้งเตือนล่วงหน้า' },
  { value: 30, label: '30 นาทีก่อนส่ง' },
  { value: 60, label: '1 ชั่วโมงก่อนส่ง' },
  { value: 180, label: '3 ชั่วโมงก่อนส่ง' },
  { value: 720, label: '12 ชั่วโมงก่อนส่ง' },
  { value: 1440, label: '1 วันก่อนส่ง' },
  { value: 2880, label: '2 วันก่อนส่ง' },
  { value: 4320, label: '3 วันก่อนส่ง' },
  { value: 10080, label: '7 วันก่อนส่ง' },
];

export const PRIORITY_LABELS: Record<HomeworkPriority, string> = {
  low: 'ปกติ',
  medium: 'สำคัญ',
  high: 'เร่งด่วน',
};
