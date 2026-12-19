import {
  collection,
  collectionGroup,
  getDocsFromServer,
  limit,
  query,
  type Timestamp,
} from 'firebase/firestore';
import { db, handleFirestoreError, OperationType } from '../firebase';
import type { AttachmentMetadata, Homework, UserProfile } from '../types';

export const ADMIN_UID = '43HbZmMizpOkxTBo0cYUTZ2h6Fk2';

export function isAdminUid(uid: string | null | undefined): boolean {
  return uid === ADMIN_UID;
}

export interface AdminAttachmentRecord extends AttachmentMetadata {
  homeworkTitle: string;
}

export interface AdminUserRecord {
  profile: UserProfile;
  homeworks: Homework[];
  files: AdminAttachmentRecord[];
  fileCount: number;
  homeworkCount: number;
  totalBytes: number;
}

export interface AdminOverviewData {
  users: AdminUserRecord[];
  totalUsers: number;
  totalFiles: number;
  totalHomeworks: number;
  totalBytes: number;
}

export async function fetchAdminOverview(): Promise<AdminOverviewData> {
  let usersSnap;
  let homeworksSnap;
  let attachmentsSnap;

  try {
    [usersSnap, homeworksSnap, attachmentsSnap] = await Promise.all([
      getDocsFromServer(query(collection(db, 'users'), limit(500))),
      getDocsFromServer(query(collection(db, 'homeworks'), limit(1000))),
      getDocsFromServer(query(collectionGroup(db, 'attachments'), limit(1000))),
    ]);
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, 'admin/overview');
  }

  const userMap = new Map<string, AdminUserRecord>();
  const homeworkTitleMap = new Map<string, string>();

  usersSnap.docs.forEach((docSnap) => {
    const d = docSnap.data();
    const uid = String(d.uid ?? docSnap.id);
    const profile: UserProfile = {
      uid,
      displayName: String(d.displayName ?? d.email?.split?.('@')?.[0] ?? 'ผู้ใช้งาน'),
      email: String(d.email ?? '-'),
      photoURL: String(d.photoURL ?? ''),
      defaultReminderMinutes: Number(d.defaultReminderMinutes ?? 1440),
      browserNotificationsEnabled: Boolean(d.browserNotificationsEnabled),
      createdAt: (d.createdAt as Timestamp) ?? null,
      updatedAt: (d.updatedAt as Timestamp) ?? null,
    };

    userMap.set(uid, {
      profile,
      homeworks: [],
      files: [],
      fileCount: 0,
      homeworkCount: 0,
      totalBytes: 0,
    });
  });

  let totalHomeworks = 0;
  homeworksSnap.docs.forEach((docSnap) => {
    const d = docSnap.data();
    const ownerId = String(d.ownerId ?? '');
    const hw: Homework = {
      id: docSnap.id,
      ownerId,
      title: String(d.title ?? 'ไม่มีชื่อรายการ'),
      subject: String(d.subject ?? ''),
      notes: String(d.notes ?? ''),
      dueAt: String(d.dueAt ?? ''),
      taskCount: Number(d.taskCount ?? 1),
      completedTaskCount: Number(d.completedTaskCount ?? 0),
      priority:
        d.priority === 'high' || d.priority === 'medium' || d.priority === 'low'
          ? d.priority
          : 'medium',
      status: d.status === 'done' ? 'done' : 'pending',
      reminderMinutesBefore: Number(d.reminderMinutesBefore ?? 1440),
      alertDismissed: Boolean(d.alertDismissed),
      createdAt: (d.createdAt as Timestamp) ?? null,
      updatedAt: (d.updatedAt as Timestamp) ?? null,
    };

    homeworkTitleMap.set(hw.id, hw.title);
    totalHomeworks += 1;

    const bucket = userMap.get(ownerId);
    if (bucket) {
      bucket.homeworks.push(hw);
      bucket.homeworkCount += 1;
    }
  });

  let totalFiles = 0;
  let totalBytes = 0;
  attachmentsSnap.docs.forEach((docSnap) => {
    const d = docSnap.data();
    const ownerId = String(d.ownerId ?? '');
    const homeworkId = String(d.homeworkId ?? '');
    const fileSizeBytes = Number(d.fileSizeBytes ?? 0);

    const record: AdminAttachmentRecord = {
      id: docSnap.id,
      ownerId,
      homeworkId,
      fileName: String(d.fileName ?? 'ไม่ระบุชื่อไฟล์'),
      fileType: String(d.fileType ?? 'ไฟล์ทั่วไป'),
      fileSizeBytes,
      referenceUrl: String(d.referenceUrl ?? ''),
      storagePath: typeof d.storagePath === 'string' ? d.storagePath : '',
      uploadedAt: (d.uploadedAt as Timestamp) ?? null,
      homeworkTitle: homeworkTitleMap.get(homeworkId) ?? 'รายการการบ้าน',
    };

    totalFiles += 1;
    totalBytes += fileSizeBytes;

    const bucket = userMap.get(ownerId);
    if (bucket) {
      bucket.files.push(record);
      bucket.fileCount += 1;
      bucket.totalBytes += fileSizeBytes;
    }
  });

  const users = Array.from(userMap.values()).map((entry) => ({
    ...entry,
    files: [...entry.files].sort(
      (a, b) => (b.uploadedAt?.toMillis?.() ?? 0) - (a.uploadedAt?.toMillis?.() ?? 0)
    ),
    homeworks: [...entry.homeworks].sort(
      (a, b) => new Date(a.dueAt).getTime() - new Date(b.dueAt).getTime()
    ),
  }));

  users.sort(
    (a, b) =>
      (b.profile.createdAt?.toMillis?.() ?? 0) -
      (a.profile.createdAt?.toMillis?.() ?? 0)
  );

  return {
    users,
    totalUsers: users.length,
    totalFiles,
    totalHomeworks,
    totalBytes,
  };
}
