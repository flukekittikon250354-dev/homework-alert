import { AlertCircle, Bell, Check, X } from 'lucide-react';
import type { Homework } from '../types';
import { formatRelativeCountdown, getDeadlineState } from '../utils/dateAndAlert';

interface AlertBannerProps {
  alerts: Homework[];
  nowMs: number;
  onMarkDone: (item: Homework) => void;
  onDismissAlert: (item: Homework) => void;
  onOpenDetail: (item: Homework) => void;
}

export function AlertBanner({
  alerts,
  nowMs,
  onMarkDone,
  onDismissAlert,
  onOpenDetail,
}: AlertBannerProps) {
  if (alerts.length === 0) return null;

  const visibleAlerts = alerts.slice(0, 3);
  const extraCount = alerts.length - visibleAlerts.length;

  return (
    <section
      aria-label="การแจ้งเตือนกำหนดส่ง"
      className="bg-white border border-amber-200 rounded-xl overflow-hidden"
    >
      <div className="px-5 py-3 bg-amber-50/70 border-b border-amber-200/70 flex items-center justify-between gap-4">
        <div className="flex items-center gap-2 text-sm font-medium text-amber-900">
          <Bell className="w-4 h-4 text-amber-700 shrink-0" />
          <span>ต้องติดตามตอนนี้</span>
          <span className="text-amber-700/80 font-mono text-xs tabular-nums">
            ({alerts.length})
          </span>
        </div>
        {extraCount > 0 && (
          <span className="text-xs text-amber-800 whitespace-nowrap">
            และอีก {extraCount} รายการ
          </span>
        )}
      </div>

      <ul className="divide-y divide-neutral-100">
        {visibleAlerts.map((item) => {
          const state = getDeadlineState(item, nowMs);
          const isOverdue = state === 'overdue';
          const remaining = Math.max(0, item.taskCount - item.completedTaskCount);

          return (
            <li
              key={item.id}
              className="px-5 py-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-3 hover:bg-neutral-50/80 transition-colors"
            >
              <button
                type="button"
                onClick={() => onOpenDetail(item)}
                className="flex items-start sm:items-center gap-3 text-left min-w-0 flex-1 cursor-pointer"
              >
                {isOverdue ? (
                  <AlertCircle className="w-4 h-4 text-red-600 shrink-0 mt-0.5 sm:mt-0" />
                ) : (
                  <Bell className="w-4 h-4 text-amber-600 shrink-0 mt-0.5 sm:mt-0" />
                )}
                <div className="min-w-0">
                  <p className="text-sm font-medium text-neutral-900 truncate">
                    {item.title}
                  </p>
                  <p className="text-xs text-neutral-500 mt-0.5 flex flex-wrap items-center gap-x-2 gap-y-0.5 tabular-nums">
                    <span className={isOverdue ? 'text-red-600 font-medium' : 'text-amber-700 font-medium'}>
                      {formatRelativeCountdown(item.dueAt, nowMs)}
                    </span>
                    <span aria-hidden="true">·</span>
                    <span>เหลือ {remaining} งาน</span>
                    {item.subject && (
                      <>
                        <span aria-hidden="true">·</span>
                        <span className="truncate max-w-[160px]">{item.subject}</span>
                      </>
                    )}
                  </p>
                </div>
              </button>

              <div className="flex items-center gap-2 shrink-0 self-end sm:self-center">
                <button
                  type="button"
                  onClick={() => onMarkDone(item)}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-neutral-700 bg-white border border-neutral-200 hover:bg-neutral-50 hover:text-neutral-900 rounded-lg transition-colors cursor-pointer whitespace-nowrap"
                >
                  <Check className="w-3.5 h-3.5" />
                  <span>เสร็จแล้ว</span>
                </button>
                <button
                  type="button"
                  onClick={() => onDismissAlert(item)}
                  title="รับทราบการแจ้งเตือนนี้"
                  aria-label="รับทราบการแจ้งเตือนนี้"
                  className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs text-neutral-500 hover:text-neutral-800 hover:bg-neutral-100 rounded-lg transition-colors cursor-pointer whitespace-nowrap"
                >
                  <X className="w-3.5 h-3.5" />
                  <span>รับทราบ</span>
                </button>
              </div>
            </li>
          );
        })}
      </ul>
    </section>
  );
}
