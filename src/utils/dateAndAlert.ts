import type { DeadlineState, Homework } from '../types';

const thaiDateTimeFormatter = new Intl.DateTimeFormat('th-TH', {
  day: 'numeric',
  month: 'short',
  year: '2-digit',
  hour: '2-digit',
  minute: '2-digit',
  hour12: false,
});

const thaiDateFormatter = new Intl.DateTimeFormat('th-TH', {
  day: 'numeric',
  month: 'short',
  year: 'numeric',
});

export function formatDueDateTime(iso: string): string {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return 'ไม่ระบุวันที่';
  return `${thaiDateTimeFormatter.format(d)} น.`;
}

export function formatShortDate(date: Date | null | undefined): string {
  if (!date || Number.isNaN(date.getTime())) return '-';
  return thaiDateFormatter.format(date);
}

/**
 * Converts an ISO string to YYYY-MM-DDTHH:mm in the browser's local timezone
 * for <input type="datetime-local">
 */
export function isoToLocalDateTimeInput(iso: string): string {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return defaultDueLocalInput();
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(
    d.getHours()
  )}:${pad(d.getMinutes())}`;
}

export function localDateTimeInputToIso(localValue: string): string {
  const parsed = new Date(localValue);
  if (Number.isNaN(parsed.getTime())) {
    return new Date(Date.now() + 24 * 60 * 60 * 1000).toISOString();
  }
  return parsed.toISOString();
}

export function defaultDueLocalInput(): string {
  const d = new Date();
  d.setDate(d.getDate() + 1);
  d.setHours(23, 59, 0, 0);
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(
    d.getHours()
  )}:${pad(d.getMinutes())}`;
}

export function getDeadlineState(homework: Homework, nowMs: number): DeadlineState {
  if (homework.status === 'done') return 'done';
  const dueMs = new Date(homework.dueAt).getTime();
  if (Number.isNaN(dueMs)) return 'upcoming';

  const diffMs = dueMs - nowMs;
  if (diffMs < 0) return 'overdue';

  const reminderMs = homework.reminderMinutesBefore * 60 * 1000;
  if (reminderMs > 0 && diffMs <= reminderMs) return 'due-soon';

  return 'upcoming';
}

export function formatRelativeCountdown(iso: string, nowMs: number): string {
  const dueMs = new Date(iso).getTime();
  if (Number.isNaN(dueMs)) return '';

  const diffMs = dueMs - nowMs;
  const absMinutes = Math.round(Math.abs(diffMs) / 60000);

  if (absMinutes < 1) {
    return diffMs < 0 ? 'เพิ่งเลยกำหนด' : 'ครบกำหนดตอนนี้';
  }

  const days = Math.floor(absMinutes / 1440);
  const hours = Math.floor((absMinutes % 1440) / 60);
  const minutes = absMinutes % 60;

  let parts = '';
  if (days > 0) {
    parts = hours > 0 ? `${days} วัน ${hours} ชม.` : `${days} วัน`;
  } else if (hours > 0) {
    parts = minutes > 0 ? `${hours} ชม. ${minutes} นาที` : `${hours} ชม.`;
  } else {
    parts = `${minutes} นาที`;
  }

  return diffMs < 0 ? `เลยกำหนด ${parts}` : `อีก ${parts}`;
}

export function formatReminderLabel(minutes: number): string {
  if (minutes <= 0) return 'ไม่แจ้งเตือนล่วงหน้า';
  if (minutes < 60) return `เตือนก่อน ${minutes} นาที`;
  if (minutes < 1440) {
    const h = Math.round((minutes / 60) * 10) / 10;
    return `เตือนก่อน ${h} ชม.`;
  }
  const d = Math.round((minutes / 1440) * 10) / 10;
  return `เตือนก่อน ${d} วัน`;
}

export function formatFileSize(bytes: number): string {
  if (!Number.isFinite(bytes) || bytes <= 0) return '0 B';
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  if (bytes < 1024 * 1024 * 1024) return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
  return `${(bytes / (1024 * 1024 * 1024)).toFixed(2)} GB`;
}

export function isValidHttpsUrlOrEmpty(url: string): boolean {
  const trimmed = url.trim();
  if (trimmed === '') return true;
  if (trimmed.length > 500) return false;
  return /^https:\/\/[^\s]+$/.test(trimmed);
}

export function playAlertChime(): void {
  try {
    const AudioCtx =
      window.AudioContext ||
      (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
    if (!AudioCtx) return;

    const ctx = new AudioCtx();
    const now = ctx.currentTime;

    const notes = [587.33, 880]; // D5 -> A5 calm gentle bell
    notes.forEach((freq, idx) => {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(freq, now + idx * 0.14);

      gain.gain.setValueAtTime(0.0001, now + idx * 0.14);
      gain.gain.exponentialRampToValueAtTime(0.08, now + idx * 0.14 + 0.02);
      gain.gain.exponentialRampToValueAtTime(0.0001, now + idx * 0.14 + 0.45);

      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(now + idx * 0.14);
      osc.stop(now + idx * 0.14 + 0.5);
    });
  } catch {
    // Ignore audio context blocks when not user-initiated
  }
}

export function sendBrowserNotification(title: string, body: string): boolean {
  if (typeof window === 'undefined' || !('Notification' in window)) return false;
  if (Notification.permission !== 'granted') return false;
  try {
    new Notification(title, {
      body,
      tag: `homework-alert-${title}`,
    });
    return true;
  } catch {
    return false;
  }
}
