import type { User } from 'firebase/auth';
import {
  collection,
  deleteDoc,
  doc,
  getDoc,
  getDocs,
  getDocsFromServer,
  limit,
  onSnapshot,
  query,
  serverTimestamp,
  setDoc,
  updateDoc,
  where,
  writeBatch,
  type Timestamp,
  type Unsubscribe,
} from 'firebase/firestore';
import {
  deleteObject,
  getDownloadURL,
  ref as storageRef,
  uploadBytesResumable,
} from 'firebase/storage';
import {
  db,
  handleFirestoreError,
  logFirestoreError,
  OperationType,
  storage,
} from '../firebase';
import {
  SCHEMA_LIMITS,
  type AttachmentInput,
  type AttachmentMetadata,
  type Homework,
  type HomeworkInput,
  type UserProfile,
} from '../types';
import { isValidHttpsUrlOrEmpty } from '../utils/dateAndAlert';

function clampNumber(value: number, min: number, max: number): number {
  if (!Number.isFinite(value)) return min;
  return Math.min(max, Math.max(min, Math.round(value)));
}

function sanitizeText(value: string, maxLength: number): string {
  return value.trim().slice(0, maxLength);
}

function sanitizePhotoUrl(url: string | null | undefined): string {
  if (!url) return '';
  const trimmed = url.trim().slice(0, SCHEMA_LIMITS.URL_MAX);
  return isValidHttpsUrlOrEmpty(trimmed) ? trimmed : '';
}

export async function ensureUserProfile(
  user: User,
  preferredDisplayName?: string
): Promise<UserProfile> {
  const path = `users/${user.uid}`;
  const ref = doc(db, 'users', user.uid);

  const displayName =
    sanitizeText(
      preferredDisplayName ||
        user.displayName ||
        user.email?.split('@')[0] ||
        'ผู้ใช้งาน',
      SCHEMA_LIMITS.DISPLAY_NAME_MAX
    ) || 'ผู้ใช้งาน';
  const email = sanitizeText(user.email || '', SCHEMA_LIMITS.EMAIL_MAX);
  const photoURL = sanitizePhotoUrl(user.photoURL);

  try {
    const snap = await getDoc(ref);
    if (snap.exists()) {
      const existingData = snap.data() as UserProfile;
      const updates: Record<string, unknown> = {};
      if (
        (preferredDisplayName && existingData.displayName !== displayName) ||
        (!existingData.displayName && displayName)
      ) {
        updates.displayName = displayName;
      }
      if (existingData.email !== email) {
        updates.email = email;
      }
      if (existingData.photoURL !== photoURL) {
        updates.photoURL = photoURL;
      }
      if (Object.keys(updates).length > 0) {
        updates.updatedAt = serverTimestamp();
        await updateDoc(ref, updates);
        return {
          ...existingData,
          displayName: (updates.displayName as string) ?? existingData.displayName,
          email: (updates.email as string) ?? existingData.email,
          photoURL: (updates.photoURL as string) ?? existingData.photoURL,
        };
      }
      return existingData;
    }

    const newProfile = {
      uid: user.uid,
      displayName,
      email,
      photoURL,
      defaultReminderMinutes: 1440,
      browserNotificationsEnabled: false,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    };
    await setDoc(ref, newProfile);
    return {
      ...newProfile,
      createdAt: null,
      updatedAt: null,
    };
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

export function subscribeUserProfile(
  uid: string,
  onData: (profile: UserProfile | null) => void,
  onError?: (err: unknown) => void
): Unsubscribe {
  const path = `users/${uid}`;
  return onSnapshot(
    doc(db, 'users', uid),
    (snap) => {
      if (!snap.exists()) {
        onData(null);
        return;
      }
      const d = snap.data();
      onData({
        uid: String(d.uid ?? uid),
        displayName: String(d.displayName ?? 'ผู้ใช้งาน'),
        email: String(d.email ?? ''),
        photoURL: String(d.photoURL ?? ''),
        defaultReminderMinutes: Number(d.defaultReminderMinutes ?? 1440),
        browserNotificationsEnabled: Boolean(d.browserNotificationsEnabled),
        createdAt: (d.createdAt as Timestamp) ?? null,
        updatedAt: (d.updatedAt as Timestamp) ?? null,
      });
    },
    (error) => {
      logFirestoreError(error, OperationType.GET, path);
      if (onError) onError(error);
    }
  );
}

export async function updateUserPreferences(
  uid: string,
  prefs: {
    displayName?: string;
    defaultReminderMinutes: number;
    browserNotificationsEnabled: boolean;
  }
): Promise<void> {
  const path = `users/${uid}`;
  const updates: Record<string, unknown> = {
    defaultReminderMinutes: clampNumber(
      prefs.defaultReminderMinutes,
      SCHEMA_LIMITS.REMINDER_MINUTES_MIN,
      SCHEMA_LIMITS.REMINDER_MINUTES_MAX
    ),
    browserNotificationsEnabled: Boolean(prefs.browserNotificationsEnabled),
    updatedAt: serverTimestamp(),
  };

  if (typeof prefs.displayName === 'string') {
    const cleanName = sanitizeText(prefs.displayName, SCHEMA_LIMITS.DISPLAY_NAME_MAX);
    if (cleanName.length >= 1) {
      updates.displayName = cleanName;
    }
  }

  try {
    await updateDoc(doc(db, 'users', uid), updates);
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function fetchHomeworksFromServer(uid: string): Promise<Homework[]> {
  const path = 'homeworks';
  const q = query(
    collection(db, path),
    where('ownerId', '==', uid),
    limit(200)
  );
  try {
    const snapshot = await getDocsFromServer(q);
    return snapshot.docs.map((docSnap) => {
      const d = docSnap.data();
      return {
        id: docSnap.id,
        ownerId: String(d.ownerId ?? ''),
        title: String(d.title ?? ''),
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
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
  }
}

export function subscribeHomeworks(
  uid: string,
  onData: (items: Homework[]) => void,
  onError?: (err: unknown) => void
): Unsubscribe {
  const path = 'homeworks';
  const q = query(
    collection(db, path),
    where('ownerId', '==', uid),
    limit(200)
  );

  return onSnapshot(
    q,
    (snapshot) => {
      const items: Homework[] = snapshot.docs.map((docSnap) => {
        const d = docSnap.data();
        return {
          id: docSnap.id,
          ownerId: String(d.ownerId ?? ''),
          title: String(d.title ?? ''),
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
      });
      onData(items);
    },
    (error) => {
      logFirestoreError(error, OperationType.LIST, path);
      if (onError) {
        onError(error);
      }
    }
  );
}

export async function createHomework(
  uid: string,
  input: HomeworkInput
): Promise<string> {
  const ref = doc(collection(db, 'homeworks'));
  const path = `homeworks/${ref.id}`;

  const taskCount = clampNumber(
    input.taskCount,
    SCHEMA_LIMITS.TASK_COUNT_MIN,
    SCHEMA_LIMITS.TASK_COUNT_MAX
  );
  const completedTaskCount = clampNumber(input.completedTaskCount, 0, taskCount);
  const status = input.status === 'done' || completedTaskCount >= taskCount ? 'done' : 'pending';
  const normalizedCompleted = status === 'done' ? taskCount : completedTaskCount;

  const payload = {
    ownerId: uid,
    title: sanitizeText(input.title, SCHEMA_LIMITS.TITLE_MAX),
    subject: sanitizeText(input.subject, SCHEMA_LIMITS.SUBJECT_MAX),
    notes: sanitizeText(input.notes, SCHEMA_LIMITS.NOTES_MAX),
    dueAt: input.dueAt,
    taskCount,
    completedTaskCount: normalizedCompleted,
    priority: input.priority,
    status,
    reminderMinutesBefore: clampNumber(
      input.reminderMinutesBefore,
      SCHEMA_LIMITS.REMINDER_MINUTES_MIN,
      SCHEMA_LIMITS.REMINDER_MINUTES_MAX
    ),
    alertDismissed: false,
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  };

  try {
    await setDoc(ref, payload);
    return ref.id;
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

export async function updateHomework(
  homeworkId: string,
  existingDueAt: string,
  existingAlertDismissed: boolean,
  input: HomeworkInput
): Promise<void> {
  const path = `homeworks/${homeworkId}`;
  const taskCount = clampNumber(
    input.taskCount,
    SCHEMA_LIMITS.TASK_COUNT_MIN,
    SCHEMA_LIMITS.TASK_COUNT_MAX
  );
  const completedTaskCount = clampNumber(input.completedTaskCount, 0, taskCount);
  const status = input.status === 'done' || completedTaskCount >= taskCount ? 'done' : 'pending';
  const normalizedCompleted = status === 'done' ? taskCount : completedTaskCount;
  // Reset alert dismissal if due date changed
  const alertDismissed = existingDueAt !== input.dueAt ? false : existingAlertDismissed;

  try {
    await updateDoc(doc(db, 'homeworks', homeworkId), {
      title: sanitizeText(input.title, SCHEMA_LIMITS.TITLE_MAX),
      subject: sanitizeText(input.subject, SCHEMA_LIMITS.SUBJECT_MAX),
      notes: sanitizeText(input.notes, SCHEMA_LIMITS.NOTES_MAX),
      dueAt: input.dueAt,
      taskCount,
      completedTaskCount: normalizedCompleted,
      priority: input.priority,
      status,
      reminderMinutesBefore: clampNumber(
        input.reminderMinutesBefore,
        SCHEMA_LIMITS.REMINDER_MINUTES_MIN,
        SCHEMA_LIMITS.REMINDER_MINUTES_MAX
      ),
      alertDismissed,
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function toggleHomeworkStatus(homework: Homework): Promise<void> {
  const path = `homeworks/${homework.id}`;
  const nextStatus = homework.status === 'done' ? 'pending' : 'done';
  const nextCompleted =
    nextStatus === 'done'
      ? homework.taskCount
      : Math.min(homework.completedTaskCount, Math.max(0, homework.taskCount - 1));

  try {
    await updateDoc(doc(db, 'homeworks', homework.id), {
      status: nextStatus,
      completedTaskCount: nextCompleted,
      alertDismissed: nextStatus === 'done' ? true : false,
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function updateCompletedTasks(
  homework: Homework,
  nextCount: number
): Promise<void> {
  const path = `homeworks/${homework.id}`;
  const clamped = clampNumber(nextCount, 0, homework.taskCount);
  const nextStatus = clamped >= homework.taskCount ? 'done' : 'pending';

  try {
    await updateDoc(doc(db, 'homeworks', homework.id), {
      completedTaskCount: clamped,
      status: nextStatus,
      alertDismissed: nextStatus === 'done' ? true : homework.alertDismissed,
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function dismissHomeworkAlert(
  homeworkId: string,
  dismissed: boolean
): Promise<void> {
  const path = `homeworks/${homeworkId}`;
  try {
    await updateDoc(doc(db, 'homeworks', homeworkId), {
      alertDismissed: dismissed,
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function deleteHomeworkWithAttachments(
  homeworkId: string,
  uid: string
): Promise<void> {
  const path = `homeworks/${homeworkId}`;
  try {
    const attQuery = query(
      collection(db, 'homeworks', homeworkId, 'attachments'),
      where('ownerId', '==', uid),
      limit(100)
    );
    const attSnapshot = await getDocs(attQuery);

    // Best-effort cleanup of uploaded Firebase Storage objects
    const storageDeletes: Promise<void>[] = [];
    attSnapshot.docs.forEach((d) => {
      const sp = d.data().storagePath;
      if (typeof sp === 'string' && sp.length > 0) {
        storageDeletes.push(deleteObject(storageRef(storage, sp)));
      }
    });
    if (storageDeletes.length > 0) {
      await Promise.allSettled(storageDeletes);
    }

    const batch = writeBatch(db);
    attSnapshot.docs.forEach((d) => batch.delete(d.ref));
    batch.delete(doc(db, 'homeworks', homeworkId));
    await batch.commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

export function subscribeAttachments(
  homeworkId: string,
  uid: string,
  onData: (items: AttachmentMetadata[]) => void,
  onError?: (err: unknown) => void
): Unsubscribe {
  const path = `homeworks/${homeworkId}/attachments`;
  const q = query(
    collection(db, 'homeworks', homeworkId, 'attachments'),
    where('ownerId', '==', uid),
    limit(50)
  );

  return onSnapshot(
    q,
    (snapshot) => {
      const items: AttachmentMetadata[] = snapshot.docs.map((docSnap) => {
        const d = docSnap.data();
        return {
          id: docSnap.id,
          ownerId: String(d.ownerId ?? ''),
          homeworkId: String(d.homeworkId ?? homeworkId),
          fileName: String(d.fileName ?? ''),
          fileType: String(d.fileType ?? 'ไฟล์ทั่วไป'),
          fileSizeBytes: Number(d.fileSizeBytes ?? 0),
          referenceUrl: String(d.referenceUrl ?? ''),
          storagePath: typeof d.storagePath === 'string' ? d.storagePath : '',
          uploadedAt: (d.uploadedAt as Timestamp) ?? null,
        };
      });
      onData(items);
    },
    (error) => {
      logFirestoreError(error, OperationType.LIST, path);
      if (onError) onError(error);
    }
  );
}

export async function addAttachmentMetadata(
  homeworkId: string,
  uid: string,
  input: AttachmentInput
): Promise<string> {
  const ref = doc(collection(db, 'homeworks', homeworkId, 'attachments'));
  const path = `homeworks/${homeworkId}/attachments/${ref.id}`;
  const cleanUrl = input.referenceUrl.trim().slice(0, SCHEMA_LIMITS.URL_MAX);

  if (!isValidHttpsUrlOrEmpty(cleanUrl)) {
    throw new Error('ลิงก์ต้องขึ้นต้นด้วย https:// เท่านั้น');
  }

  try {
    await setDoc(ref, {
      ownerId: uid,
      homeworkId,
      fileName: sanitizeText(input.fileName, SCHEMA_LIMITS.FILE_NAME_MAX),
      fileType: sanitizeText(input.fileType || 'ไฟล์ทั่วไป', SCHEMA_LIMITS.FILE_TYPE_MAX),
      fileSizeBytes: clampNumber(input.fileSizeBytes, 0, SCHEMA_LIMITS.FILE_SIZE_MAX),
      referenceUrl: cleanUrl,
      storagePath: input.storagePath ? input.storagePath.slice(0, SCHEMA_LIMITS.STORAGE_PATH_MAX) : '',
      uploadedAt: serverTimestamp(),
    });
    return ref.id;
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

export async function uploadAttachmentFile(
  homeworkId: string,
  uid: string,
  file: File,
  onProgress?: (percent: number) => void
): Promise<string> {
  if (file.size <= 0) {
    throw new Error('ไฟล์มีขนาด 0 ไบต์ ไม่สามารถอัปโหลดได้');
  }
  if (file.size > SCHEMA_LIMITS.STORAGE_UPLOAD_MAX_BYTES) {
    throw new Error('ขนาดไฟล์ต้องไม่เกิน 25 MB');
  }

  const attachmentDocRef = doc(collection(db, 'homeworks', homeworkId, 'attachments'));
  const safeName =
    file.name
      .trim()
      .replace(/[^a-zA-Z0-9._-]/g, '_')
      .replace(/_+/g, '_')
      .slice(0, 60) || 'file';
  const objectPath = `users/${uid}/homeworks/${homeworkId}/${attachmentDocRef.id}_${safeName}`;
  const fileRef = storageRef(storage, objectPath);

  const uploadTask = uploadBytesResumable(fileRef, file, {
    contentType: file.type || 'application/octet-stream',
  });

  await new Promise<void>((resolve, reject) => {
    uploadTask.on(
      'state_changed',
      (snapshot) => {
        if (onProgress && snapshot.totalBytes > 0) {
          const pct = Math.round((snapshot.bytesTransferred / snapshot.totalBytes) * 100);
          onProgress(pct);
        }
      },
      (err) => reject(err),
      () => resolve()
    );
  });

  const downloadUrl = await getDownloadURL(uploadTask.snapshot.ref);

  try {
    await setDoc(attachmentDocRef, {
      ownerId: uid,
      homeworkId,
      fileName: sanitizeText(file.name, SCHEMA_LIMITS.FILE_NAME_MAX) || safeName,
      fileType: sanitizeText(file.type || 'ไฟล์ทั่วไป', SCHEMA_LIMITS.FILE_TYPE_MAX),
      fileSizeBytes: clampNumber(file.size, 0, SCHEMA_LIMITS.FILE_SIZE_MAX),
      referenceUrl: downloadUrl.slice(0, SCHEMA_LIMITS.URL_MAX),
      storagePath: objectPath,
      uploadedAt: serverTimestamp(),
    });
    return attachmentDocRef.id;
  } catch (error) {
    // Clean up orphaned uploaded file if Firestore metadata write fails
    await deleteObject(fileRef).catch(() => undefined);
    handleFirestoreError(error, OperationType.CREATE, `homeworks/${homeworkId}/attachments/${attachmentDocRef.id}`);
  }
}

export async function updateAttachmentMetadata(
  homeworkId: string,
  attachmentId: string,
  input: AttachmentInput
): Promise<void> {
  const path = `homeworks/${homeworkId}/attachments/${attachmentId}`;
  const cleanUrl = input.referenceUrl.trim().slice(0, SCHEMA_LIMITS.URL_MAX);

  if (!isValidHttpsUrlOrEmpty(cleanUrl)) {
    throw new Error('ลิงก์ต้องขึ้นต้นด้วย https:// เท่านั้น');
  }

  try {
    await updateDoc(doc(db, 'homeworks', homeworkId, 'attachments', attachmentId), {
      fileName: sanitizeText(input.fileName, SCHEMA_LIMITS.FILE_NAME_MAX),
      fileType: sanitizeText(input.fileType || 'ไฟล์ทั่วไป', SCHEMA_LIMITS.FILE_TYPE_MAX),
      fileSizeBytes: clampNumber(input.fileSizeBytes, 0, SCHEMA_LIMITS.FILE_SIZE_MAX),
      referenceUrl: cleanUrl,
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function deleteAttachmentMetadata(
  homeworkId: string,
  attachmentId: string,
  storagePath?: string
): Promise<void> {
  const path = `homeworks/${homeworkId}/attachments/${attachmentId}`;
  try {
    if (storagePath && storagePath.length > 0) {
      await deleteObject(storageRef(storage, storagePath)).catch((err) => {
        const code =
          err && typeof err === 'object' && 'code' in err
            ? String((err as { code?: unknown }).code)
            : '';
        if (code !== 'storage/object-not-found') {
          console.warn('Could not delete Storage file:', err);
        }
      });
    }
    await deleteDoc(doc(db, 'homeworks', homeworkId, 'attachments', attachmentId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}
