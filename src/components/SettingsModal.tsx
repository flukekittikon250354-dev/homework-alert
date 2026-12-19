import { useEffect, useState } from 'react';
import { Bell, LogOut, Volume2, X } from 'lucide-react';
import { REMINDER_OPTIONS, SCHEMA_LIMITS, type UserProfile } from '../types';
import { playAlertChime, sendBrowserNotification } from '../utils/dateAndAlert';

interface SettingsModalProps {
  isOpen: boolean;
  profile: UserProfile | null;
  emailVerified: boolean;
  onResendVerification: () => Promise<void>;
  onRefreshVerification: () => Promise<void>;
  onClose: () => void;
  onSavePreferences: (prefs: {
    displayName: string;
    defaultReminderMinutes: number;
    browserNotificationsEnabled: boolean;
  }) => Promise<void>;
  onSignOut: () => Promise<void>;
  onNotify: (title: string, tone?: 'success' | 'info' | 'warning' | 'danger') => void;
}

export function SettingsModal({
  isOpen,
  profile,
  emailVerified,
  onResendVerification,
  onRefreshVerification,
  onClose,
  onSavePreferences,
  onSignOut,
  onNotify,
}: SettingsModalProps) {
  const [displayName, setDisplayName] = useState('');
  const [defaultReminder, setDefaultReminder] = useState(1440);
  const [browserNotif, setBrowserNotif] = useState(false);
  const [permissionState, setPermissionState] = useState<NotificationPermission | 'unsupported'>('default');
  const [saving, setSaving] = useState(false);
  const [sendingVerify, setSendingVerify] = useState(false);

  useEffect(() => {
    if (!isOpen || !profile) return;
    setDisplayName(profile.displayName);
    setDefaultReminder(profile.defaultReminderMinutes);
    setBrowserNotif(profile.browserNotificationsEnabled);
    if (typeof window !== 'undefined' && 'Notification' in window) {
      setPermissionState(Notification.permission);
    } else {
      setPermissionState('unsupported');
    }
  }, [isOpen, profile]);

  if (!isOpen || !profile) return null;

  const handleToggleBrowserNotif = async () => {
    if (browserNotif) {
      setBrowserNotif(false);
      return;
    }
    if (typeof window === 'undefined' || !('Notification' in window)) {
      onNotify('เบราว์เซอร์นี้ไม่รองรับการแจ้งเตือนภายนอก', 'warning');
      return;
    }
    if (Notification.permission === 'granted') {
      setPermissionState('granted');
      setBrowserNotif(true);
      return;
    }
    const result = await Notification.requestPermission();
    setPermissionState(result);
    if (result === 'granted') {
      setBrowserNotif(true);
      sendBrowserNotification('Homework Alert', 'เปิดใช้งานการแจ้งเตือนเบราว์เซอร์แล้ว');
    } else {
      setBrowserNotif(false);
      onNotify('กรุณาอนุญาตการแจ้งเตือนในเบราว์เซอร์หากต้องการรับป๊อปอัป', 'warning');
    }
  };

  const handleSave = async () => {
    const cleanName = displayName.trim();
    if (!cleanName) {
      onNotify('กรุณากรอกชื่อที่แสดง', 'warning');
      return;
    }
    setSaving(true);
    try {
      await onSavePreferences({
        displayName: cleanName,
        defaultReminderMinutes: defaultReminder,
        browserNotificationsEnabled: browserNotif,
      });
      onNotify('บันทึกการตั้งค่าลง Firestore แล้ว', 'success');
      onClose();
    } catch {
      onNotify('ไม่สามารถบันทึกการตั้งค่าได้', 'danger');
    } finally {
      setSaving(false);
    }
  };

  const handleTestAlert = () => {
    playAlertChime();
    if (browserNotif) {
      sendBrowserNotification(
        'ทดสอบการแจ้งเตือน Homework Alert',
        'ระบบเสียงและการแจ้งเตือนของคุณพร้อมทำงานแล้ว'
      );
    }
    onNotify('ทดสอบเสียงแจ้งเตือนเรียบร้อยแล้ว', 'info');
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-neutral-950/35 backdrop-blur-[1px] p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="settings-modal-title"
      onClick={(e) => {
        if (e.target === e.currentTarget && !saving) onClose();
      }}
    >
      <div className="animate-modal-in w-full max-w-md bg-white border border-neutral-200 rounded-xl shadow-lg overflow-hidden">
        <div className="px-6 py-4 border-b border-neutral-200 flex items-center justify-between gap-4">
          <h2 id="settings-modal-title" className="text-base font-semibold text-neutral-900">
            บัญชีและการแจ้งเตือน
          </h2>
          <button
            type="button"
            onClick={onClose}
            aria-label="ปิดหน้าต่าง"
            className="p-1.5 text-neutral-500 hover:text-neutral-900 hover:bg-neutral-100 rounded-lg transition-colors cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="px-6 py-5 space-y-6">
          {/* Account info */}
          <div className="pb-5 border-b border-neutral-200 space-y-3">
            <div className="flex items-center gap-3.5">
              {profile.photoURL ? (
                <img
                  src={profile.photoURL}
                  alt={profile.displayName}
                  referrerPolicy="no-referrer"
                  className="w-11 h-11 rounded-full object-cover border border-neutral-200 shrink-0"
                />
              ) : (
                <div className="w-11 h-11 rounded-full bg-neutral-100 border border-neutral-200 flex items-center justify-center text-sm font-semibold text-neutral-700 shrink-0">
                  {profile.displayName.charAt(0).toUpperCase()}
                </div>
              )}
              <div className="min-w-0 flex-1">
                <p className="text-sm font-semibold text-neutral-900 truncate">
                  {profile.displayName}
                </p>
                <p className="text-xs text-neutral-500 truncate">{profile.email}</p>
              </div>
            </div>

            {!emailVerified && (
              <div className="rounded-lg border border-amber-200 bg-amber-50/70 px-3.5 py-2.5 flex flex-col sm:flex-row sm:items-center justify-between gap-2 text-xs">
                <span className="text-amber-900">อีเมลยังไม่ได้รับการยืนยัน</span>
                <div className="flex items-center gap-2 shrink-0">
                  <button
                    type="button"
                    disabled={sendingVerify}
                    onClick={async () => {
                      setSendingVerify(true);
                      try {
                        await onResendVerification();
                      } finally {
                        setSendingVerify(false);
                      }
                    }}
                    className="font-medium text-amber-800 hover:text-amber-950 underline cursor-pointer disabled:opacity-50"
                  >
                    {sendingVerify ? 'กำลังส่ง...' : 'ส่งลิงก์ยืนยัน'}
                  </button>
                  <span aria-hidden="true" className="text-amber-400">·</span>
                  <button
                    type="button"
                    onClick={() => void onRefreshVerification()}
                    className="font-medium text-neutral-700 hover:text-neutral-950 cursor-pointer"
                  >
                    ตรวจสอบแล้ว
                  </button>
                </div>
              </div>
            )}
          </div>

          {/* Editable display name */}
          <div>
            <label
              htmlFor="profile-display-name"
              className="block text-sm font-medium text-neutral-800 mb-1.5"
            >
              ชื่อที่แสดง
            </label>
            <input
              id="profile-display-name"
              type="text"
              maxLength={SCHEMA_LIMITS.DISPLAY_NAME_MAX}
              value={displayName}
              onChange={(e) => setDisplayName(e.target.value)}
              placeholder="กรอกชื่อของคุณ"
              className="w-full px-3.5 py-2.5 text-sm bg-white border border-neutral-300 rounded-lg text-neutral-900 focus:border-[#2563EB] focus:outline-none"
            />
          </div>

          {/* Default reminder */}
          <div>
            <label
              htmlFor="default-reminder"
              className="block text-sm font-medium text-neutral-800 mb-1.5"
            >
              เวลาแจ้งเตือนเริ่มต้นสำหรับงานใหม่
            </label>
            <select
              id="default-reminder"
              value={defaultReminder}
              onChange={(e) => setDefaultReminder(Number(e.target.value))}
              className="w-full px-3.5 py-2.5 text-sm bg-white border border-neutral-300 rounded-lg text-neutral-900 focus:border-[#2563EB] focus:outline-none cursor-pointer"
            >
              {REMINDER_OPTIONS.map((opt) => (
                <option key={opt.value} value={opt.value}>
                  {opt.label}
                </option>
              ))}
            </select>
          </div>

          {/* Browser notification toggle */}
          <div className="flex items-start justify-between gap-4">
            <div className="min-w-0">
              <p className="text-sm font-medium text-neutral-800 flex items-center gap-1.5">
                <Bell className="w-4 h-4 text-neutral-500" />
                <span>การแจ้งเตือนเบราว์เซอร์</span>
              </p>
              <p className="text-xs text-neutral-500 mt-1 leading-relaxed">
                {permissionState === 'unsupported'
                  ? 'เบราว์เซอร์นี้ไม่รองรับการแจ้งเตือนภายนอก (ยังแจ้งเตือนในหน้าเว็บได้ปกติ)'
                  : permissionState === 'denied'
                  ? 'เบราว์เซอร์ปิดกั้นการแจ้งเตือนอยู่ กรุณาเปิดสิทธิ์ในการตั้งค่าเว็บไซต์'
                  : 'แสดงข้อความเตือนเมื่อการบ้านเข้าใกล้กำหนดส่งขณะที่เปิดแอปอยู่'}
              </p>
            </div>
            <button
              type="button"
              role="switch"
              aria-checked={browserNotif}
              onClick={() => void handleToggleBrowserNotif()}
              className={`relative inline-flex h-6 w-11 shrink-0 items-center rounded-full transition-colors cursor-pointer ${
                browserNotif ? 'bg-[#2563EB]' : 'bg-neutral-300'
              }`}
            >
              <span
                className={`inline-block h-4 w-4 transform rounded-full bg-white transition-transform ${
                  browserNotif ? 'translate-x-6' : 'translate-x-1'
                }`}
              />
            </button>
          </div>

          <div>
            <button
              type="button"
              onClick={handleTestAlert}
              className="inline-flex items-center gap-2 px-3.5 py-2 text-xs font-medium text-neutral-700 bg-white border border-neutral-200 hover:bg-neutral-50 rounded-lg transition-colors cursor-pointer"
            >
              <Volume2 className="w-3.5 h-3.5" />
              <span>ทดสอบเสียงและการแจ้งเตือน</span>
            </button>
          </div>
        </div>

        <div className="px-6 py-4 bg-neutral-50 border-t border-neutral-200 flex items-center justify-between gap-3">
          <button
            type="button"
            onClick={() => void onSignOut()}
            className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium text-red-600 hover:bg-red-50 rounded-lg transition-colors cursor-pointer whitespace-nowrap"
          >
            <LogOut className="w-3.5 h-3.5" />
            <span>ออกจากระบบ</span>
          </button>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={onClose}
              className="px-4 py-2 text-xs font-medium text-neutral-700 hover:bg-neutral-200/70 rounded-lg transition-colors cursor-pointer whitespace-nowrap"
            >
              ยกเลิก
            </button>
            <button
              type="button"
              disabled={saving}
              onClick={() => void handleSave()}
              className="px-4 py-2 text-xs font-medium text-white bg-[#2563EB] hover:bg-[#1D4ED8] disabled:bg-[#2563EB]/60 rounded-lg transition-colors cursor-pointer whitespace-nowrap"
            >
              {saving ? 'กำลังบันทึก...' : 'บันทึก'}
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
