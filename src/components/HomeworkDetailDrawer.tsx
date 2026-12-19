import { useEffect, useRef, useState, type ChangeEvent, type FormEvent } from 'react';
import {
  Bell,
  Check,
  ExternalLink,
  FileText,
  Minus,
  Pencil,
  Plus,
  Trash2,
  Upload,
  X,
} from 'lucide-react';
import {
  addAttachmentMetadata,
  deleteAttachmentMetadata,
  subscribeAttachments,
  updateAttachmentMetadata,
  uploadAttachmentFile,
} from '../services/firestoreService';
import { getStorageErrorMessage } from '../utils/authErrors';
import {
  PRIORITY_LABELS,
  SCHEMA_LIMITS,
  type AttachmentMetadata,
  type Homework,
} from '../types';
import {
  formatDueDateTime,
  formatFileSize,
  formatRelativeCountdown,
  formatReminderLabel,
  formatShortDate,
  getDeadlineState,
  isValidHttpsUrlOrEmpty,
} from '../utils/dateAndAlert';

interface HomeworkDetailDrawerProps {
  homework: Homework | null;
  uid: string;
  nowMs: number;
  onClose: () => void;
  onEdit: (item: Homework) => void;
  onDelete: (item: Homework) => void;
  onToggleStatus: (item: Homework) => Promise<void>;
  onUpdateTaskProgress: (item: Homework, nextCount: number) => Promise<void>;
  onToggleAlertDismissed: (item: Homework, dismissed: boolean) => Promise<void>;
  onNotify: (title: string, tone?: 'success' | 'info' | 'danger' | 'warning') => void;
}

export function HomeworkDetailDrawer({
  homework,
  uid,
  nowMs,
  onClose,
  onEdit,
  onDelete,
  onToggleStatus,
  onUpdateTaskProgress,
  onToggleAlertDismissed,
  onNotify,
}: HomeworkDetailDrawerProps) {
  const [attachments, setAttachments] = useState<AttachmentMetadata[]>([]);
  const [loadingFiles, setLoadingFiles] = useState(false);
  const [fileName, setFileName] = useState('');
  const [fileType, setFileType] = useState('เอกสาร');
  const [fileSizeBytes, setFileSizeBytes] = useState(0);
  const [referenceUrl, setReferenceUrl] = useState('');
  const [fileError, setFileError] = useState<string | null>(null);
  const [addingFile, setAddingFile] = useState(false);
  const [uploadingFile, setUploadingFile] = useState(false);
  const [uploadProgress, setUploadProgress] = useState(0);
  const [uploadingName, setUploadingName] = useState('');
  const [editingAttId, setEditingAttId] = useState<string | null>(null);
  const [editFileName, setEditFileName] = useState('');
  const [editRefUrl, setEditRefUrl] = useState('');
  const [savingAttEdit, setSavingAttEdit] = useState(false);
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  const hwId = homework?.id ?? null;

  useEffect(() => {
    if (!hwId || !uid) {
      setAttachments([]);
      return;
    }
    setLoadingFiles(true);
    const unsub = subscribeAttachments(
      hwId,
      uid,
      (items) => {
        const sorted = [...items].sort((a, b) => {
          const ta = a.uploadedAt?.toMillis?.() ?? 0;
          const tb = b.uploadedAt?.toMillis?.() ?? 0;
          return tb - ta;
        });
        setAttachments(sorted);
        setLoadingFiles(false);
      },
      () => {
        setLoadingFiles(false);
      }
    );
    return () => unsub();
  }, [hwId, uid]);

  if (!homework) return null;

  const deadlineState = getDeadlineState(homework, nowMs);
  const isOverdue = deadlineState === 'overdue';
  const isDueSoon = deadlineState === 'due-soon';
  const progressPct =
    homework.taskCount > 0
      ? Math.min(100, Math.round((homework.completedTaskCount / homework.taskCount) * 100))
      : 0;

  const handleLocalFilePick = async (e: ChangeEvent<HTMLInputElement>) => {
    const picked = e.target.files?.[0];
    e.target.value = '';
    if (!picked) return;

    if (picked.size > SCHEMA_LIMITS.STORAGE_UPLOAD_MAX_BYTES) {
      setFileError('ขนาดไฟล์ต้องไม่เกิน 25 MB');
      return;
    }

    setUploadingFile(true);
    setUploadingName(picked.name);
    setUploadProgress(0);
    setFileError(null);

    try {
      await uploadAttachmentFile(homework.id, uid, picked, (pct) => {
        setUploadProgress(pct);
      });
      onNotify('อัปโหลดไฟล์ไปยัง Firebase Storage แล้ว', 'success');
    } catch (err) {
      setFileError(getStorageErrorMessage(err));
    } finally {
      setUploadingFile(false);
      setUploadingName('');
      setUploadProgress(0);
    }
  };

  const handleAddAttachment = async (e: FormEvent) => {
    e.preventDefault();
    const cleanName = fileName.trim();
    if (!cleanName) {
      setFileError('กรุณากรอกชื่อไฟล์หรือเอกสารอ้างอิง');
      return;
    }
    if (!isValidHttpsUrlOrEmpty(referenceUrl)) {
      setFileError('ลิงก์ต้องขึ้นต้นด้วย https:// เท่านั้น');
      return;
    }
    setAddingFile(true);
    setFileError(null);
    try {
      await addAttachmentMetadata(homework.id, uid, {
        fileName: cleanName,
        fileType: fileType.trim() || 'ลิงก์อ้างอิง',
        fileSizeBytes,
        referenceUrl: referenceUrl.trim(),
        storagePath: '',
      });
      setFileName('');
      setFileType('เอกสาร');
      setFileSizeBytes(0);
      setReferenceUrl('');
      onNotify('บันทึกลิงก์อ้างอิงแล้ว', 'success');
    } catch (err) {
      setFileError(
        err instanceof Error && err.message.length < 120
          ? err.message
          : 'ไม่สามารถบันทึกข้อมูลได้'
      );
    } finally {
      setAddingFile(false);
    }
  };

  const handleDeleteAttachment = async (att: AttachmentMetadata) => {
    try {
      await deleteAttachmentMetadata(homework.id, att.id, att.storagePath);
      if (editingAttId === att.id) {
        setEditingAttId(null);
      }
      onNotify('ลบไฟล์และข้อมูลแนบแล้ว', 'info');
    } catch {
      onNotify('ไม่สามารถลบไฟล์แนบได้', 'danger');
    }
  };

  const startEditAttachment = (att: AttachmentMetadata) => {
    setEditingAttId(att.id);
    setEditFileName(att.fileName);
    setEditRefUrl(att.referenceUrl);
    setFileError(null);
  };

  const handleSaveAttachmentEdit = async (att: AttachmentMetadata) => {
    const cleanName = editFileName.trim();
    if (!cleanName) {
      setFileError('กรุณากรอกชื่อไฟล์');
      return;
    }
    if (!isValidHttpsUrlOrEmpty(editRefUrl)) {
      setFileError('ลิงก์ต้องขึ้นต้นด้วย https:// เท่านั้น');
      return;
    }
    setSavingAttEdit(true);
    setFileError(null);
    try {
      await updateAttachmentMetadata(homework.id, att.id, {
        fileName: cleanName,
        fileType: att.fileType,
        fileSizeBytes: att.fileSizeBytes,
        referenceUrl: editRefUrl.trim(),
      });
      setEditingAttId(null);
      onNotify('แก้ไขข้อมูลไฟล์แนบแล้ว', 'success');
    } catch (err) {
      setFileError(
        err instanceof Error && err.message.length < 120
          ? err.message
          : 'ไม่สามารถแก้ไขข้อมูลไฟล์ได้'
      );
    } finally {
      setSavingAttEdit(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-40 flex justify-end bg-neutral-950/30 backdrop-blur-[1px]"
      role="dialog"
      aria-modal="true"
      aria-label="รายละเอียดการบ้าน"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className="w-full max-w-lg bg-white h-full border-l border-neutral-200 flex flex-col shadow-xl">
        {/* Drawer header */}
        <div className="px-6 py-4 border-b border-neutral-200 flex items-center justify-between gap-4">
          <p className="text-xs font-medium text-neutral-500">รายละเอียดการบ้าน</p>
          <div className="flex items-center gap-1.5">
            <button
              type="button"
              onClick={() => onEdit(homework)}
              aria-label="แก้ไข"
              className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-neutral-700 hover:text-neutral-900 hover:bg-neutral-100 rounded-lg transition-colors cursor-pointer"
            >
              <Pencil className="w-3.5 h-3.5" />
              <span>แก้ไข</span>
            </button>
            <button
              type="button"
              onClick={() => onDelete(homework)}
              aria-label="ลบ"
              className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-red-600 hover:bg-red-50 rounded-lg transition-colors cursor-pointer"
            >
              <Trash2 className="w-3.5 h-3.5" />
              <span>ลบ</span>
            </button>
            <button
              type="button"
              onClick={onClose}
              aria-label="ปิด"
              className="p-1.5 text-neutral-500 hover:text-neutral-900 hover:bg-neutral-100 rounded-lg transition-colors cursor-pointer ml-1"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>

        <div className="flex-1 overflow-y-auto px-6 py-6 space-y-7">
          {/* Primary header */}
          <div>
            <div className="flex flex-wrap items-center gap-x-2 gap-y-1 text-xs text-neutral-500 mb-2">
              {homework.subject && <span>{homework.subject}</span>}
              {homework.subject && <span aria-hidden="true">·</span>}
              <span>ระดับ: {PRIORITY_LABELS[homework.priority]}</span>
              <span aria-hidden="true">·</span>
              <span
                className={
                  homework.status === 'done'
                    ? 'text-emerald-700 font-medium'
                    : isOverdue
                    ? 'text-red-600 font-medium'
                    : isDueSoon
                    ? 'text-amber-700 font-medium'
                    : 'text-neutral-600'
                }
              >
                {homework.status === 'done'
                  ? 'เสร็จแล้ว'
                  : formatRelativeCountdown(homework.dueAt, nowMs)}
              </span>
            </div>

            <h2
              className={`text-xl font-semibold tracking-tight leading-snug ${
                homework.status === 'done'
                  ? 'text-neutral-400 line-through'
                  : 'text-neutral-900'
              }`}
            >
              {homework.title}
            </h2>

            <div className="mt-5 flex flex-wrap items-center gap-3">
              <button
                type="button"
                onClick={() => void onToggleStatus(homework)}
                className={`inline-flex items-center gap-2 px-4 py-2 text-sm font-medium rounded-lg transition-colors cursor-pointer whitespace-nowrap ${
                  homework.status === 'done'
                    ? 'bg-neutral-100 text-neutral-700 hover:bg-neutral-200'
                    : 'bg-[#2563EB] text-white hover:bg-[#1D4ED8]'
                }`}
              >
                <Check className="w-4 h-4" />
                <span>
                  {homework.status === 'done' ? 'ทำเสร็จแล้ว (คลิกเพื่อเปิดใหม่)' : 'ทำเสร็จแล้ว'}
                </span>
              </button>

              {homework.status === 'pending' && (
                <button
                  type="button"
                  onClick={() =>
                    void onToggleAlertDismissed(homework, !homework.alertDismissed)
                  }
                  className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium text-neutral-700 bg-white border border-neutral-200 hover:bg-neutral-50 rounded-lg transition-colors cursor-pointer whitespace-nowrap"
                >
                  <Bell className="w-3.5 h-3.5" />
                  <span>
                    {homework.alertDismissed ? 'เปิดแจ้งเตือนอีกครั้ง' : 'ปิดเสียงเตือนงานนี้'}
                  </span>
                </button>
              )}
            </div>
          </div>

          {/* Schedule & reminder facts */}
          <div className="grid grid-cols-2 gap-4 py-5 border-y border-neutral-200 text-sm">
            <div>
              <p className="text-xs text-neutral-500 mb-1">กำหนดส่ง</p>
              <p className="font-medium text-neutral-900 tabular-nums">
                {formatDueDateTime(homework.dueAt)}
              </p>
            </div>
            <div>
              <p className="text-xs text-neutral-500 mb-1">การแจ้งเตือน</p>
              <p className="font-medium text-neutral-900">
                {formatReminderLabel(homework.reminderMinutesBefore)}
              </p>
            </div>
          </div>

          {/* Task progress counter */}
          <div>
            <div className="flex items-center justify-between mb-2.5">
              <p className="text-sm font-medium text-neutral-900">ความคืบหน้าจำนวนงาน</p>
              <span className="font-mono text-sm text-neutral-700 tabular-nums">
                {homework.completedTaskCount} / {homework.taskCount} งาน ({progressPct}%)
              </span>
            </div>

            <div className="w-full h-2 bg-neutral-100 rounded-full overflow-hidden mb-3.5">
              <div
                className={`h-full transition-all duration-200 rounded-full ${
                  homework.status === 'done' ? 'bg-emerald-600' : 'bg-[#2563EB]'
                }`}
                style={{ width: `${progressPct}%` }}
              />
            </div>

            <div className="flex items-center gap-2">
              <button
                type="button"
                disabled={homework.completedTaskCount <= 0}
                onClick={() =>
                  void onUpdateTaskProgress(homework, homework.completedTaskCount - 1)
                }
                aria-label="ลดจำนวนงานที่เสร็จแล้ว"
                className="inline-flex items-center justify-center w-9 h-9 border border-neutral-200 rounded-lg text-neutral-700 hover:bg-neutral-50 disabled:opacity-40 disabled:cursor-not-allowed transition-colors cursor-pointer"
              >
                <Minus className="w-4 h-4" />
              </button>
              <span className="text-xs text-neutral-500 flex-1 text-center tabular-nums">
                เหลืออีก {Math.max(0, homework.taskCount - homework.completedTaskCount)} งานย่อย
              </span>
              <button
                type="button"
                disabled={homework.completedTaskCount >= homework.taskCount}
                onClick={() =>
                  void onUpdateTaskProgress(homework, homework.completedTaskCount + 1)
                }
                aria-label="เพิ่มจำนวนงานที่เสร็จแล้ว"
                className="inline-flex items-center justify-center w-9 h-9 border border-neutral-200 rounded-lg text-neutral-700 hover:bg-neutral-50 disabled:opacity-40 disabled:cursor-not-allowed transition-colors cursor-pointer"
              >
                <Plus className="w-4 h-4" />
              </button>
            </div>
          </div>

          {/* Notes */}
          {homework.notes && (
            <div>
              <p className="text-sm font-medium text-neutral-900 mb-2">รายละเอียดเพิ่มเติม</p>
              <p className="text-sm text-neutral-600 leading-relaxed whitespace-pre-wrap">
                {homework.notes}
              </p>
            </div>
          )}

          {/* File upload (Firebase Storage) & reference links section */}
          <div className="pt-5 border-t border-neutral-200">
            <div className="flex items-center justify-between mb-3 gap-3">
              <div>
                <p className="text-sm font-medium text-neutral-900">
                  ไฟล์แนบและลิงก์อ้างอิง
                </p>
                <p className="text-xs text-neutral-500 mt-0.5">
                  อัปโหลดไฟล์เก็บไว้ใน Firebase Storage (สูงสุด 25 MB/ไฟล์) หรือเพิ่มลิงก์อ้างอิง
                </p>
              </div>
              <input
                ref={fileInputRef}
                type="file"
                className="hidden"
                onChange={(e) => void handleLocalFilePick(e)}
              />
              <button
                type="button"
                disabled={uploadingFile}
                onClick={() => fileInputRef.current?.click()}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium text-white bg-[#2563EB] hover:bg-[#1D4ED8] disabled:bg-[#2563EB]/60 rounded-lg transition-colors cursor-pointer whitespace-nowrap shrink-0"
              >
                <Upload className="w-3.5 h-3.5" />
                <span>{uploadingFile ? `กำลังอัปโหลด ${uploadProgress}%` : 'อัปโหลดไฟล์'}</span>
              </button>
            </div>

            {uploadingFile && (
              <div className="mb-4 p-3 rounded-lg bg-neutral-50 border border-neutral-200">
                <div className="flex items-center justify-between text-xs mb-1.5">
                  <span className="text-neutral-700 truncate pr-2">{uploadingName}</span>
                  <span className="font-mono text-neutral-600 tabular-nums shrink-0">
                    {uploadProgress}%
                  </span>
                </div>
                <div className="w-full h-1.5 bg-neutral-200 rounded-full overflow-hidden">
                  <div
                    className="h-full bg-[#2563EB] transition-all duration-150 rounded-full"
                    style={{ width: `${uploadProgress}%` }}
                  />
                </div>
              </div>
            )}

            <form onSubmit={handleAddAttachment} className="space-y-2.5 mb-5">
              {fileError && (
                <p className="text-xs text-red-600 rounded-lg bg-red-50 border border-red-200 px-3 py-2">
                  {fileError}
                </p>
              )}
              <input
                type="text"
                maxLength={SCHEMA_LIMITS.FILE_NAME_MAX}
                value={fileName}
                onChange={(e) => setFileName(e.target.value)}
                placeholder="เพิ่มลิงก์อ้างอิง: ชื่อเอกสาร เช่น สไลด์บทที่ 4"
                className="w-full px-3 py-2 text-sm bg-white border border-neutral-300 rounded-lg text-neutral-900 placeholder:text-neutral-400 focus:border-[#2563EB] focus:outline-none"
              />
              <div className="flex flex-col sm:flex-row gap-2">
                <input
                  type="url"
                  maxLength={SCHEMA_LIMITS.URL_MAX}
                  value={referenceUrl}
                  onChange={(e) => setReferenceUrl(e.target.value)}
                  placeholder="https://..."
                  className="flex-1 px-3 py-2 text-sm bg-white border border-neutral-300 rounded-lg text-neutral-900 placeholder:text-neutral-400 focus:border-[#2563EB] focus:outline-none"
                />
                <button
                  type="submit"
                  disabled={addingFile || uploadingFile}
                  className="px-4 py-2 text-xs font-medium text-neutral-700 bg-white border border-neutral-200 hover:bg-neutral-50 disabled:opacity-60 rounded-lg transition-colors cursor-pointer whitespace-nowrap shrink-0"
                >
                  {addingFile ? 'กำลังบันทึก...' : 'เพิ่มลิงก์'}
                </button>
              </div>
            </form>

            {loadingFiles ? (
              <div className="py-4 text-xs text-neutral-400">กำลังโหลดรายการไฟล์...</div>
            ) : attachments.length === 0 ? (
              <p className="py-3 text-xs text-neutral-500">
                ยังไม่มีข้อมูลไฟล์แนบสำหรับงานนี้
              </p>
            ) : (
              <ul className="divide-y divide-neutral-100 border-t border-neutral-100">
                {attachments.map((att) => (
                  <li key={att.id} className="py-3">
                    {editingAttId === att.id ? (
                      <div className="space-y-2">
                        <input
                          type="text"
                          maxLength={SCHEMA_LIMITS.FILE_NAME_MAX}
                          value={editFileName}
                          onChange={(e) => setEditFileName(e.target.value)}
                          placeholder="ชื่อไฟล์"
                          className="w-full px-3 py-1.5 text-sm bg-white border border-neutral-300 rounded-lg text-neutral-900 focus:border-[#2563EB] focus:outline-none"
                        />
                        <input
                          type="url"
                          maxLength={SCHEMA_LIMITS.URL_MAX}
                          value={editRefUrl}
                          onChange={(e) => setEditRefUrl(e.target.value)}
                          placeholder="ลิงก์อ้างอิง (https://...)"
                          className="w-full px-3 py-1.5 text-sm bg-white border border-neutral-300 rounded-lg text-neutral-900 focus:border-[#2563EB] focus:outline-none"
                        />
                        <div className="flex items-center justify-end gap-2">
                          <button
                            type="button"
                            onClick={() => setEditingAttId(null)}
                            disabled={savingAttEdit}
                            className="px-2.5 py-1 text-xs text-neutral-600 hover:bg-neutral-100 rounded-md cursor-pointer"
                          >
                            ยกเลิก
                          </button>
                          <button
                            type="button"
                            disabled={savingAttEdit}
                            onClick={() => void handleSaveAttachmentEdit(att)}
                            className="px-3 py-1 text-xs font-medium text-white bg-[#2563EB] hover:bg-[#1D4ED8] disabled:bg-[#2563EB]/60 rounded-md cursor-pointer"
                          >
                            {savingAttEdit ? 'กำลังบันทึก...' : 'บันทึก'}
                          </button>
                        </div>
                      </div>
                    ) : (
                      <div className="flex items-center justify-between gap-3">
                        <div className="flex items-start gap-2.5 min-w-0">
                          <FileText className="w-4 h-4 text-neutral-400 mt-0.5 shrink-0" />
                          <div className="min-w-0">
                            <p className="text-sm text-neutral-900 truncate">
                              {att.fileName}
                            </p>
                            <p className="text-xs text-neutral-500 mt-0.5 tabular-nums">
                              {att.fileType}
                              {att.fileSizeBytes > 0 ? ` · ${formatFileSize(att.fileSizeBytes)}` : ''}
                              {' · '}
                              บันทึกเมื่อ {formatShortDate(att.uploadedAt?.toDate?.())}
                            </p>
                          </div>
                        </div>
                        <div className="flex items-center gap-0.5 shrink-0">
                          {att.referenceUrl && (
                            <a
                              href={att.referenceUrl}
                              target="_blank"
                              rel="noopener noreferrer"
                              aria-label="เปิดลิงก์อ้างอิง"
                              className="p-1.5 text-neutral-500 hover:text-[#2563EB] rounded-lg transition-colors"
                            >
                              <ExternalLink className="w-4 h-4" />
                            </a>
                          )}
                          <button
                            type="button"
                            onClick={() => startEditAttachment(att)}
                            aria-label="แก้ไขข้อมูลไฟล์"
                            className="p-1.5 text-neutral-400 hover:text-neutral-900 rounded-lg transition-colors cursor-pointer"
                          >
                            <Pencil className="w-3.5 h-3.5" />
                          </button>
                          <button
                            type="button"
                            onClick={() => void handleDeleteAttachment(att)}
                            aria-label="ลบข้อมูลไฟล์"
                            className="p-1.5 text-neutral-400 hover:text-red-600 rounded-lg transition-colors cursor-pointer"
                          >
                            <Trash2 className="w-4 h-4" />
                          </button>
                        </div>
                      </div>
                    )}
                  </li>
                ))}
              </ul>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
