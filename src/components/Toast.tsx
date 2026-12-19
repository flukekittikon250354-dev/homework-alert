import { AlertTriangle, Bell, CheckCircle2, Info, X } from 'lucide-react';
import type { ToastMessage } from '../types';

interface ToastStackProps {
  toasts: ToastMessage[];
  onDismiss: (id: string) => void;
}

export function ToastStack({ toasts, onDismiss }: ToastStackProps) {
  if (toasts.length === 0) return null;

  return (
    <div
      className="fixed bottom-5 right-5 z-50 flex flex-col gap-2.5 w-[calc(100vw-2.5rem)] max-w-sm pointer-events-none"
      aria-live="polite"
    >
      {toasts.map((toast) => {
        const iconMap = {
          success: <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0 mt-0.5" />,
          warning: <Bell className="w-4 h-4 text-amber-600 shrink-0 mt-0.5" />,
          danger: <AlertTriangle className="w-4 h-4 text-red-600 shrink-0 mt-0.5" />,
          info: <Info className="w-4 h-4 text-[#2563EB] shrink-0 mt-0.5" />,
        };
        const borderMap = {
          success: 'border-neutral-200',
          warning: 'border-amber-200',
          danger: 'border-red-200',
          info: 'border-neutral-200',
        };

        return (
          <div
            key={toast.id}
            className={`pointer-events-auto animate-slide-up bg-white border ${borderMap[toast.tone]} rounded-xl px-4 py-3 shadow-sm flex items-start gap-3`}
          >
            {iconMap[toast.tone]}
            <div className="min-w-0 flex-1">
              <p className="text-sm font-medium text-neutral-900">{toast.title}</p>
              {toast.description && (
                <p className="text-xs text-neutral-600 mt-0.5 leading-relaxed">
                  {toast.description}
                </p>
              )}
            </div>
            <button
              type="button"
              onClick={() => onDismiss(toast.id)}
              aria-label="ปิดการแจ้งเตือน"
              className="p-1 text-neutral-400 hover:text-neutral-700 rounded transition-colors cursor-pointer shrink-0"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          </div>
        );
      })}
    </div>
  );
}
