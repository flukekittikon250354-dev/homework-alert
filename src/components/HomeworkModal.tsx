import { useEffect, useState, type FormEvent } from 'react';
import { X } from 'lucide-react';
import {
  PRIORITY_LABELS,
  REMINDER_OPTIONS,
  SCHEMA_LIMITS,
  type Homework,
  type HomeworkInput,
  type HomeworkPriority,
} from '../types';
import {
  defaultDueLocalInput,
  isoToLocalDateTimeInput,
  localDateTimeInputToIso,
} from '../utils/dateAndAlert';

interface HomeworkModalProps {
  isOpen: boolean;
  editingItem: Homework | null;
  defaultReminderMinutes: number;
  onClose: () => void;
  onSave: (input: HomeworkInput, editingItem: Homework | null) => Promise<void>;
}

export function HomeworkModal({
  isOpen,
  editingItem,
  defaultReminderMinutes,
  onClose,
  onSave,
}: HomeworkModalProps) {
  const [title, setTitle] = useState('');
  const [subject, setSubject] = useState('');
  const [dueLocal, setDueLocal] = useState(defaultDueLocalInput());
  const [taskCount, setTaskCount] = useState(1);
  const [completedTaskCount, setCompletedTaskCount] = useState(0);
  const [priority, setPriority] = useState<HomeworkPriority>('medium');
  const [reminderMinutes, setReminderMinutes] = useState(defaultReminderMinutes);
  const [notes, setNotes] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (!isOpen) return;
    setError(null);
    if (editingItem) {
      setTitle(editingItem.title);
      setSubject(editingItem.subject);
      setDueLocal(isoToLocalDateTimeInput(editingItem.dueAt));
      setTaskCount(editingItem.taskCount);
      setCompletedTaskCount(editingItem.completedTaskCount);
      setPriority(editingItem.priority);
      setReminderMinutes(editingItem.reminderMinutesBefore);
      setNotes(editingItem.notes);
    } else {
      setTitle('');
      setSubject('');
      setDueLocal(defaultDueLocalInput());
      setTaskCount(1);
      setCompletedTaskCount(0);
      setPriority('medium');
      setReminderMinutes(defaultReminderMinutes);
      setNotes('');
    }
  }, [isOpen, editingItem, defaultReminderMinutes]);

  if (!isOpen) return null;

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    const trimmedTitle = title.trim();
    if (!trimmedTitle) {
      setError('กรุณากรอกชื่อการบ้าน');
      return;
    }
    if (!dueLocal) {
      setError('กรุณาระบุวันและเวลากำหนดส่ง');
      return;
    }
    const safeTaskCount = Math.min(
      SCHEMA_LIMITS.TASK_COUNT_MAX,
      Math.max(SCHEMA_LIMITS.TASK_COUNT_MIN, Math.round(Number(taskCount) || 1))
    );
    const safeCompleted = Math.min(
      safeTaskCount,
      Math.max(0, Math.round(Number(completedTaskCount) || 0))
    );

    setSaving(true);
    setError(null);
    try {
      await onSave(
        {
          title: trimmedTitle,
          subject: subject.trim(),
          notes: notes.trim(),
          dueAt: localDateTimeInputToIso(dueLocal),
          taskCount: safeTaskCount,
          completedTaskCount: safeCompleted,
          priority,
          status: safeCompleted >= safeTaskCount ? 'done' : 'pending',
          reminderMinutesBefore: reminderMinutes,
        },
        editingItem
      );
      onClose();
    } catch (err) {
      setError(
        err instanceof Error && err.message.length < 120
          ? err.message
          : 'ไม่สามารถบันทึกข้อมูลได้ กรุณาลองอีกครั้ง'
      );
    } finally {
      setSaving(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-neutral-950/35 backdrop-blur-[1px] p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="homework-modal-title"
      onClick={(e) => {
        if (e.target === e.currentTarget && !saving) onClose();
      }}
    >
      <div className="animate-modal-in w-full max-w-lg bg-white border border-neutral-200 rounded-xl shadow-lg overflow-hidden max-h-[90vh] flex flex-col">
        <div className="px-6 py-4 border-b border-neutral-200 flex items-center justify-between gap-4">
          <h2 id="homework-modal-title" className="text-base font-semibold text-neutral-900">
            {editingItem ? 'แก้ไขรายการการบ้าน' : 'เพิ่มการบ้านใหม่'}
          </h2>
          <button
            type="button"
            onClick={onClose}
            disabled={saving}
            aria-label="ปิดหน้าต่าง"
            className="p-1.5 text-neutral-500 hover:text-neutral-900 hover:bg-neutral-100 rounded-lg transition-colors cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="overflow-y-auto px-6 py-5 space-y-4">
          {error && (
            <div className="rounded-lg border border-red-200 bg-red-50 px-3.5 py-2.5 text-sm text-red-700">
              {error}
            </div>
          )}

          <div>
            <label
              htmlFor="hw-title"
              className="block text-sm font-medium text-neutral-800 mb-1.5"
            >
              ชื่อการบ้าน <span className="text-red-600">*</span>
            </label>
            <input
              id="hw-title"
              type="text"
              required
              maxLength={SCHEMA_LIMITS.TITLE_MAX}
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              placeholder="เช่น แบบฝึกหัดคณิตศาสตร์ บทที่ 4"
              className="w-full px-3.5 py-2.5 text-sm bg-white border border-neutral-300 rounded-lg text-neutral-900 placeholder:text-neutral-400 focus:border-[#2563EB] focus:ring-2 focus:ring-[#2563EB]/15 focus:outline-none transition-colors"
              autoFocus
            />
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label
                htmlFor="hw-subject"
                className="block text-sm font-medium text-neutral-800 mb-1.5"
              >
                วิชา / หมวดหมู่
              </label>
              <input
                id="hw-subject"
                type="text"
                maxLength={SCHEMA_LIMITS.SUBJECT_MAX}
                value={subject}
                onChange={(e) => setSubject(e.target.value)}
                placeholder="เช่น คณิตศาสตร์"
                className="w-full px-3.5 py-2.5 text-sm bg-white border border-neutral-300 rounded-lg text-neutral-900 placeholder:text-neutral-400 focus:border-[#2563EB] focus:ring-2 focus:ring-[#2563EB]/15 focus:outline-none transition-colors"
              />
            </div>

            <div>
              <label
                htmlFor="hw-due"
                className="block text-sm font-medium text-neutral-800 mb-1.5"
              >
                กำหนดส่ง <span className="text-red-600">*</span>
              </label>
              <input
                id="hw-due"
                type="datetime-local"
                required
                value={dueLocal}
                onChange={(e) => setDueLocal(e.target.value)}
                className="w-full px-3.5 py-2.5 text-sm bg-white border border-neutral-300 rounded-lg text-neutral-900 tabular-nums focus:border-[#2563EB] focus:ring-2 focus:ring-[#2563EB]/15 focus:outline-none transition-colors"
              />
            </div>
          </div>

          <div className="grid grid-cols-2 gap-4">
            <div>
              <label
                htmlFor="hw-task-count"
                className="block text-sm font-medium text-neutral-800 mb-1.5"
              >
                จำนวนงานทั้งหมด
              </label>
              <input
                id="hw-task-count"
                type="number"
                min={SCHEMA_LIMITS.TASK_COUNT_MIN}
                max={SCHEMA_LIMITS.TASK_COUNT_MAX}
                value={taskCount}
                onChange={(e) => {
                  const next = Number(e.target.value);
                  setTaskCount(next);
                  if (completedTaskCount > next && next >= 1) {
                    setCompletedTaskCount(next);
                  }
                }}
                className="w-full px-3.5 py-2.5 text-sm bg-white border border-neutral-300 rounded-lg text-neutral-900 tabular-nums focus:border-[#2563EB] focus:ring-2 focus:ring-[#2563EB]/15 focus:outline-none transition-colors"
              />
            </div>

            <div>
              <label
                htmlFor="hw-completed-count"
                className="block text-sm font-medium text-neutral-800 mb-1.5"
              >
                ทำเสร็จแล้ว (งาน)
              </label>
              <input
                id="hw-completed-count"
                type="number"
                min={0}
                max={Math.max(1, taskCount)}
                value={completedTaskCount}
                onChange={(e) => setCompletedTaskCount(Number(e.target.value))}
                className="w-full px-3.5 py-2.5 text-sm bg-white border border-neutral-300 rounded-lg text-neutral-900 tabular-nums focus:border-[#2563EB] focus:ring-2 focus:ring-[#2563EB]/15 focus:outline-none transition-colors"
              />
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label
                htmlFor="hw-reminder"
                className="block text-sm font-medium text-neutral-800 mb-1.5"
              >
                แจ้งเตือนล่วงหน้า
              </label>
              <select
                id="hw-reminder"
                value={reminderMinutes}
                onChange={(e) => setReminderMinutes(Number(e.target.value))}
                className="w-full px-3.5 py-2.5 text-sm bg-white border border-neutral-300 rounded-lg text-neutral-900 focus:border-[#2563EB] focus:ring-2 focus:ring-[#2563EB]/15 focus:outline-none transition-colors cursor-pointer"
              >
                {REMINDER_OPTIONS.map((opt) => (
                  <option key={opt.value} value={opt.value}>
                    {opt.label}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <span className="block text-sm font-medium text-neutral-800 mb-1.5">
                ความสำคัญ
              </span>
              <div className="grid grid-cols-3 gap-1 p-1 bg-neutral-100 rounded-lg">
                {(['low', 'medium', 'high'] as HomeworkPriority[]).map((level) => (
                  <button
                    key={level}
                    type="button"
                    onClick={() => setPriority(level)}
                    className={`px-2 py-1.5 text-xs font-medium rounded-md transition-colors cursor-pointer whitespace-nowrap ${
                      priority === level
                        ? 'bg-white text-neutral-900 shadow-sm'
                        : 'text-neutral-600 hover:text-neutral-900'
                    }`}
                  >
                    {PRIORITY_LABELS[level]}
                  </button>
                ))}
              </div>
            </div>
          </div>

          <div>
            <label
              htmlFor="hw-notes"
              className="block text-sm font-medium text-neutral-800 mb-1.5"
            >
              รายละเอียดเพิ่มเติม
            </label>
            <textarea
              id="hw-notes"
              rows={3}
              maxLength={SCHEMA_LIMITS.NOTES_MAX}
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              placeholder="เช่น ส่งในระบบห้องเรียนออนไลน์ หรือหน้า 42 ข้อ 1–10"
              className="w-full px-3.5 py-2.5 text-sm bg-white border border-neutral-300 rounded-lg text-neutral-900 placeholder:text-neutral-400 focus:border-[#2563EB] focus:ring-2 focus:ring-[#2563EB]/15 focus:outline-none transition-colors resize-none"
            />
          </div>

          <div className="pt-3 border-t border-neutral-200 flex items-center justify-end gap-3">
            <button
              type="button"
              onClick={onClose}
              disabled={saving}
              className="px-4 py-2.5 text-sm font-medium text-neutral-700 bg-white border border-neutral-200 hover:bg-neutral-50 rounded-lg transition-colors cursor-pointer whitespace-nowrap"
            >
              ยกเลิก
            </button>
            <button
              type="submit"
              disabled={saving}
              className="px-5 py-2.5 text-sm font-medium text-white bg-[#2563EB] hover:bg-[#1D4ED8] disabled:bg-[#2563EB]/60 rounded-lg transition-colors cursor-pointer whitespace-nowrap"
            >
              {saving ? 'กำลังบันทึก...' : editingItem ? 'บันทึกการแก้ไข' : 'เพิ่มการบ้าน'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
