import { useState } from 'react';
import { X } from 'lucide-react';
import type { Homework } from '../types';

interface DeleteConfirmModalProps {
  item: Homework | null;
  onCancel: () => void;
  onConfirm: (item: Homework) => Promise<void>;
}

export function DeleteConfirmModal({
  item,
  onCancel,
  onConfirm,
}: DeleteConfirmModalProps) {
  const [deleting, setDeleting] = useState(false);

  if (!item) return null;

  const handleDelete = async () => {
    setDeleting(true);
    try {
      await onConfirm(item);
      onCancel();
    } finally {
      setDeleting(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-neutral-950/35 backdrop-blur-[1px] p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="delete-modal-title"
      onClick={(e) => {
        if (e.target === e.currentTarget && !deleting) onCancel();
      }}
    >
      <div className="animate-modal-in w-full max-w-sm bg-white border border-neutral-200 rounded-xl shadow-lg p-6">
        <div className="flex items-start justify-between gap-4">
          <h2 id="delete-modal-title" className="text-base font-semibold text-neutral-900">
            ยืนยันการลบรายการ
          </h2>
          <button
            type="button"
            onClick={onCancel}
            disabled={deleting}
            aria-label="ปิด"
            className="p-1 text-neutral-400 hover:text-neutral-700 rounded transition-colors cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <p className="mt-3 text-sm text-neutral-600 leading-relaxed">
          ต้องการลบ <span className="font-medium text-neutral-900">“{item.title}”</span> พร้อมข้อมูลไฟล์แนบทั้งหมดใช่หรือไม่? การดำเนินการนี้ไม่สามารถย้อนกลับได้
        </p>

        <div className="mt-6 flex items-center justify-end gap-2.5">
          <button
            type="button"
            onClick={onCancel}
            disabled={deleting}
            className="px-4 py-2 text-sm font-medium text-neutral-700 bg-white border border-neutral-200 hover:bg-neutral-50 rounded-lg transition-colors cursor-pointer whitespace-nowrap"
          >
            ยกเลิก
          </button>
          <button
            type="button"
            onClick={() => void handleDelete()}
            disabled={deleting}
            className="px-4 py-2 text-sm font-medium text-white bg-red-600 hover:bg-red-700 disabled:bg-red-600/60 rounded-lg transition-colors cursor-pointer whitespace-nowrap"
          >
            {deleting ? 'กำลังลบ...' : 'ลบรายการ'}
          </button>
        </div>
      </div>
    </div>
  );
}
