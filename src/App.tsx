import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  createUserWithEmailAndPassword,
  onAuthStateChanged,
  sendEmailVerification,
  sendPasswordResetEmail,
  signInWithEmailAndPassword,
  signInWithPopup,
  signOut,
  updateProfile,
  type User,
} from 'firebase/auth';
import {
  AlertCircle,
  Bell,
  CalendarClock,
  Check,
  LogOut,
  Pencil,
  Plus,
  RefreshCw,
  Search,
  Settings,
  Trash2,
} from 'lucide-react';
import { AdminDashboard } from './components/AdminDashboard';
import { AlertBanner } from './components/AlertBanner';
import { DeleteConfirmModal } from './components/DeleteConfirmModal';
import { HomeworkDetailDrawer } from './components/HomeworkDetailDrawer';
import { HomeworkModal } from './components/HomeworkModal';
import { LoginView } from './components/LoginView';
import { SettingsModal } from './components/SettingsModal';
import { ToastStack } from './components/Toast';
import { auth, googleProvider } from './firebase';
import { isAdminUid } from './services/adminService';
import {
  createHomework,
  deleteHomeworkWithAttachments,
  dismissHomeworkAlert,
  ensureUserProfile,
  fetchHomeworksFromServer,
  subscribeHomeworks,
  subscribeUserProfile,
  toggleHomeworkStatus,
  updateCompletedTasks,
  updateHomework,
  updateUserPreferences,
} from './services/firestoreService';
import {
  PRIORITY_LABELS,
  type Homework,
  type HomeworkFilter,
  type HomeworkInput,
  type HomeworkSort,
  type ToastMessage,
  type UserProfile,
} from './types';
import {
  formatDueDateTime,
  formatRelativeCountdown,
  formatReminderLabel,
  getDeadlineState,
  playAlertChime,
  sendBrowserNotification,
} from './utils/dateAndAlert';
import { getAuthErrorMessage } from './utils/authErrors';

const PRIORITY_RANK = {
  high: 3,
  medium: 2,
  low: 1,
};

const FILTER_ITEMS: { key: HomeworkFilter; label: string }[] = [
  { key: 'all', label: 'ทั้งหมด' },
  { key: 'pending', label: 'ค้างส่ง' },
  { key: 'alerts', label: 'ใกล้กำหนด' },
  { key: 'done', label: 'เสร็จแล้ว' },
];

export default function App() {
  const [authReady, setAuthReady] = useState(false);
  const [user, setUser] = useState<User | null>(null);
  const [profile, setProfile] = useState<UserProfile | null>(null);
  const [authError, setAuthError] = useState<string | null>(null);
  const [authInfo, setAuthInfo] = useState<string | null>(null);
  const [emailVerified, setEmailVerified] = useState(true);

  const [homeworks, setHomeworks] = useState<Homework[]>([]);
  const [loadingHomeworks, setLoadingHomeworks] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [dataError, setDataError] = useState<string | null>(null);

  const [filter, setFilter] = useState<HomeworkFilter>('all');
  const [sortBy, setSortBy] = useState<HomeworkSort>('dueAsc');
  const [searchQuery, setSearchQuery] = useState('');
  const [nowMs, setNowMs] = useState(() => Date.now());

  // Modals / Drawers
  const [modalOpen, setModalOpen] = useState(false);
  const [editingItem, setEditingItem] = useState<Homework | null>(null);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [deletingItem, setDeletingItem] = useState<Homework | null>(null);
  const [settingsOpen, setSettingsOpen] = useState(false);

  const [toasts, setToasts] = useState<ToastMessage[]>([]);
  const notifiedKeysRef = useRef<Set<string>>(new Set());
  const pendingDisplayNameRef = useRef<string | undefined>(undefined);
  const lastServerSyncRef = useRef<number>(0);
  const prevUidRef = useRef<string | null>(null);

  const pushToast = useCallback(
    (
      title: string,
      tone: ToastMessage['tone'] = 'info',
      description?: string
    ) => {
      const id = `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
      setToasts((prev) => [...prev.slice(-3), { id, title, description, tone }]);
      window.setTimeout(() => {
        setToasts((prev) => prev.filter((t) => t.id !== id));
      }, 5000);
    },
    []
  );

  const dismissToast = useCallback((id: string) => {
    setToasts((prev) => prev.filter((t) => t.id !== id));
  }, []);

  // Auth listener
  useEffect(() => {
    const unsub = onAuthStateChanged(auth, async (nextUser) => {
      setAuthError(null);
      setAuthInfo(null);
      if (!nextUser) {
        setUser(null);
        setProfile(null);
        setHomeworks([]);
        setSelectedId(null);
        setEditingItem(null);
        setDeletingItem(null);
        setModalOpen(false);
        setSettingsOpen(false);
        setFilter('all');
        setSortBy('dueAsc');
        setSearchQuery('');
        setDataError(null);
        setEmailVerified(true);
        setLoadingHomeworks(false);
        setAuthReady(true);
        notifiedKeysRef.current.clear();
        pendingDisplayNameRef.current = undefined;
        lastServerSyncRef.current = 0;
        prevUidRef.current = null;
        return;
      }

      // Reset account-specific UI state cleanly when switching between users
      if (prevUidRef.current && prevUidRef.current !== nextUser.uid) {
        setHomeworks([]);
        setSelectedId(null);
        setEditingItem(null);
        setDeletingItem(null);
        setFilter('all');
        setSortBy('dueAsc');
        setSearchQuery('');
        notifiedKeysRef.current.clear();
        lastServerSyncRef.current = 0;
      }
      prevUidRef.current = nextUser.uid;
      setUser(nextUser);

      setEmailVerified(nextUser.emailVerified);
      try {
        await nextUser.getIdToken();
        const preferredName = pendingDisplayNameRef.current;
        pendingDisplayNameRef.current = undefined;
        const userProfile = await ensureUserProfile(nextUser, preferredName);
        setProfile(userProfile);
      } catch (err) {
        console.error('Failed to sync profile:', err);
        setAuthError('ไม่สามารถเตรียมข้อมูลบัญชีได้ กรุณาลองใหม่อีกครั้ง');
      } finally {
        setAuthReady(true);
      }
    });
    return () => unsub();
  }, []);

  // Firestore real-time subscriptions + immediate server fetch on login / mobile return
  const uid = user?.uid ?? null;
  const isAdmin = isAdminUid(uid);
  useEffect(() => {
    if (!authReady || !uid || isAdmin) return;
    let active = true;
    setLoadingHomeworks(true);
    setDataError(null);

    const pullLatestFromServer = async () => {
      try {
        if (auth.currentUser && auth.currentUser.uid === uid) {
          await auth.currentUser.getIdToken();
        }
        const serverItems = await fetchHomeworksFromServer(uid);
        if (!active) return;
        lastServerSyncRef.current = Date.now();
        setHomeworks(serverItems);
        setDataError(null);
        setLoadingHomeworks(false);
      } catch {
        if (!active) return;
        setDataError('โหลดรายการการบ้านจาก Firestore ไม่สำเร็จ กรุณาลองใหม่อีกครั้ง');
        setLoadingHomeworks(false);
      }
    };

    void pullLatestFromServer();

    const unsubProfile = subscribeUserProfile(uid, (nextProfile) => {
      if (!active) return;
      if (nextProfile) {
        setProfile(nextProfile);
      }
    });

    const unsubHomeworks = subscribeHomeworks(
      uid,
      (items) => {
        if (!active) return;
        setHomeworks(items);
        setDataError(null);
        setLoadingHomeworks(false);
      },
      () => {
        if (!active) return;
        setDataError('ไม่สามารถเชื่อมต่อการอัปเดตสดจาก Firestore ได้');
        setLoadingHomeworks(false);
      }
    );

    const handleVisibilityChange = () => {
      if (
        document.visibilityState === 'visible' &&
        Date.now() - lastServerSyncRef.current > 15000
      ) {
        void pullLatestFromServer();
      }
    };
    document.addEventListener('visibilitychange', handleVisibilityChange);

    return () => {
      active = false;
      unsubProfile();
      unsubHomeworks();
      document.removeEventListener('visibilitychange', handleVisibilityChange);
    };
  }, [authReady, uid, isAdmin]);

  // Client-side clock tick every 30s for live countdown & alerts (zero DB polling)
  useEffect(() => {
    const timer = window.setInterval(() => {
      setNowMs(Date.now());
    }, 30000);
    return () => window.clearInterval(timer);
  }, []);

  // Derived active alerts (overdue or due-soon and not dismissed)
  const activeAlerts = useMemo(() => {
    return homeworks
      .filter((hw) => {
        if (hw.status === 'done' || hw.alertDismissed) return false;
        const st = getDeadlineState(hw, nowMs);
        return st === 'overdue' || st === 'due-soon';
      })
      .sort(
        (a, b) => new Date(a.dueAt).getTime() - new Date(b.dueAt).getTime()
      );
  }, [homeworks, nowMs]);

  // Fire subtle in-app toast / chime / browser notification once per deadline transition
  useEffect(() => {
    if (!uid || loadingHomeworks || activeAlerts.length === 0) return;

    let shouldChime = false;
    activeAlerts.forEach((hw) => {
      const state = getDeadlineState(hw, nowMs);
      const notifyKey = `${hw.id}:${state}:${hw.dueAt}`;
      if (notifiedKeysRef.current.has(notifyKey)) return;
      notifiedKeysRef.current.add(notifyKey);

      const countdown = formatRelativeCountdown(hw.dueAt, nowMs);
      const remaining = Math.max(0, hw.taskCount - hw.completedTaskCount);
      const headline =
        state === 'overdue'
          ? `เลยกำหนดส่ง: ${hw.title}`
          : `ใกล้กำหนดส่ง: ${hw.title}`;
      const detail = `${countdown} · เหลือ ${remaining} งาน`;

      pushToast(headline, state === 'overdue' ? 'danger' : 'warning', detail);
      if (profile?.browserNotificationsEnabled) {
        sendBrowserNotification(headline, detail);
      }
      shouldChime = true;
    });

    if (shouldChime) {
      playAlertChime();
    }
  }, [
    uid,
    loadingHomeworks,
    activeAlerts,
    nowMs,
    profile?.browserNotificationsEnabled,
    pushToast,
  ]);

  // Summary metrics
  const metrics = useMemo(() => {
    let pendingCount = 0;
    let remainingTasks = 0;
    let dueAlertCount = 0;
    let doneCount = 0;

    homeworks.forEach((hw) => {
      if (hw.status === 'done') {
        doneCount += 1;
      } else {
        pendingCount += 1;
        remainingTasks += Math.max(0, hw.taskCount - hw.completedTaskCount);
        const st = getDeadlineState(hw, nowMs);
        if (st === 'overdue' || st === 'due-soon') {
          dueAlertCount += 1;
        }
      }
    });

    return { pendingCount, remainingTasks, dueAlertCount, doneCount };
  }, [homeworks, nowMs]);

  // Filtered and sorted homeworks
  const visibleHomeworks = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();

    const filtered = homeworks.filter((hw) => {
      if (filter === 'pending' && hw.status !== 'pending') return false;
      if (filter === 'done' && hw.status !== 'done') return false;
      if (filter === 'alerts') {
        if (hw.status === 'done') return false;
        const st = getDeadlineState(hw, nowMs);
        if (st !== 'overdue' && st !== 'due-soon') return false;
      }

      if (q) {
        const hay = `${hw.title} ${hw.subject} ${hw.notes}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });

    return [...filtered].sort((a, b) => {
      if (sortBy === 'dueAsc') {
        // Put pending before done in dueAsc view when viewing all
        if (filter === 'all' && a.status !== b.status) {
          return a.status === 'pending' ? -1 : 1;
        }
        return new Date(a.dueAt).getTime() - new Date(b.dueAt).getTime();
      }
      if (sortBy === 'dueDesc') {
        return new Date(b.dueAt).getTime() - new Date(a.dueAt).getTime();
      }
      if (sortBy === 'priorityDesc') {
        const diff = PRIORITY_RANK[b.priority] - PRIORITY_RANK[a.priority];
        if (diff !== 0) return diff;
        return new Date(a.dueAt).getTime() - new Date(b.dueAt).getTime();
      }
      // createdDesc
      const ta = a.createdAt?.toMillis?.() ?? 0;
      const tb = b.createdAt?.toMillis?.() ?? 0;
      return tb - ta;
    });
  }, [homeworks, filter, searchQuery, sortBy, nowMs]);

  const selectedHomework = useMemo(
    () => homeworks.find((hw) => hw.id === selectedId) ?? null,
    [homeworks, selectedId]
  );

  // Handlers
  const clearAuthMessages = useCallback(() => {
    setAuthError(null);
    setAuthInfo(null);
  }, []);

  const handleSignIn = async () => {
    clearAuthMessages();
    try {
      await signInWithPopup(auth, googleProvider);
    } catch (err) {
      const code =
        err && typeof err === 'object' && 'code' in err
          ? String((err as { code?: unknown }).code)
          : '';
      if (code === 'auth/popup-closed-by-user') {
        return;
      }
      setAuthError(getAuthErrorMessage(err));
    }
  };

  const handleSignInEmail = async (email: string, password: string) => {
    clearAuthMessages();
    try {
      await signInWithEmailAndPassword(auth, email, password);
    } catch (err) {
      setAuthError(getAuthErrorMessage(err));
    }
  };

  const handleSignUpEmail = async (
    displayName: string,
    email: string,
    password: string
  ) => {
    clearAuthMessages();
    pendingDisplayNameRef.current = displayName;
    try {
      const credential = await createUserWithEmailAndPassword(auth, email, password);
      await updateProfile(credential.user, { displayName });
      setEmailVerified(credential.user.emailVerified);
      sendEmailVerification(credential.user).catch(() => undefined);
      pushToast(
        'สร้างบัญชีเรียบร้อยแล้ว',
        'success',
        'ส่งลิงก์ยืนยันอีเมลให้คุณแล้ว (สามารถใช้งานแอปได้ทันที)'
      );
    } catch (err) {
      pendingDisplayNameRef.current = undefined;
      setAuthError(getAuthErrorMessage(err));
    }
  };

  const handleResetPassword = async (email: string) => {
    clearAuthMessages();
    try {
      await sendPasswordResetEmail(auth, email);
      setAuthInfo(`ส่งลิงก์ตั้งรหัสผ่านใหม่ไปยัง ${email} แล้ว กรุณาตรวจสอบกล่องข้อความของคุณ`);
    } catch (err) {
      setAuthError(getAuthErrorMessage(err));
    }
  };

  const handleResendVerification = async () => {
    if (!auth.currentUser) return;
    try {
      await sendEmailVerification(auth.currentUser);
      pushToast('ส่งอีเมลยืนยันเรียบร้อยแล้ว', 'success', 'กรุณาตรวจสอบกล่องข้อความของคุณ');
    } catch (err) {
      pushToast(getAuthErrorMessage(err), 'warning');
    }
  };

  const handleRefreshVerification = async () => {
    if (!auth.currentUser) return;
    try {
      await auth.currentUser.reload();
      const verified = Boolean(auth.currentUser.emailVerified);
      setEmailVerified(verified);
      pushToast(
        verified ? 'ยืนยันอีเมลเรียบร้อยแล้ว' : 'ยังไม่ได้กดลิงก์ยืนยันในอีเมล',
        verified ? 'success' : 'info'
      );
    } catch {
      pushToast('ไม่สามารถตรวจสอบสถานะได้ในขณะนี้', 'danger');
    }
  };

  const handleSignOut = async () => {
    setSettingsOpen(false);
    await signOut(auth);
  };

  const openAddModal = () => {
    setEditingItem(null);
    setModalOpen(true);
  };

  const openEditModal = (item: Homework) => {
    setEditingItem(item);
    setModalOpen(true);
  };

  const handleSaveHomework = async (
    input: HomeworkInput,
    target: Homework | null
  ) => {
    if (!uid) return;
    if (target) {
      await updateHomework(target.id, target.dueAt, target.alertDismissed, input);
      pushToast('แก้ไขรายการการบ้านแล้ว', 'success');
    } else {
      await createHomework(uid, input);
      pushToast('เพิ่มการบ้านใหม่แล้ว', 'success', input.title);
    }
  };

  const handleToggleStatus = async (item: Homework) => {
    try {
      await toggleHomeworkStatus(item);
      pushToast(
        item.status === 'done'
          ? 'เปลี่ยนสถานะเป็นยังไม่เสร็จ'
          : 'ทำเสร็จแล้ว เยี่ยมมาก!',
        item.status === 'done' ? 'info' : 'success',
        item.title
      );
    } catch {
      pushToast('อัปเดตสถานะไม่สำเร็จ', 'danger');
    }
  };

  const handleUpdateTaskProgress = async (item: Homework, nextCount: number) => {
    try {
      await updateCompletedTasks(item, nextCount);
    } catch {
      pushToast('อัปเดตจำนวนงานไม่สำเร็จ', 'danger');
    }
  };

  const handleDismissAlert = async (item: Homework) => {
    try {
      await dismissHomeworkAlert(item.id, true);
      pushToast('รับทราบการแจ้งเตือนแล้ว', 'info');
    } catch {
      pushToast('ไม่สามารถอัปเดตการแจ้งเตือนได้', 'danger');
    }
  };

  const handleToggleAlertDismissed = async (
    item: Homework,
    dismissed: boolean
  ) => {
    try {
      await dismissHomeworkAlert(item.id, dismissed);
      pushToast(
        dismissed ? 'ปิดแจ้งเตือนสำหรับงานนี้แล้ว' : 'เปิดแจ้งเตือนสำหรับงานนี้แล้ว',
        'info'
      );
    } catch {
      pushToast('ไม่สามารถอัปเดตการแจ้งเตือนได้', 'danger');
    }
  };

  const handleConfirmDelete = async (item: Homework) => {
    if (!uid) return;
    try {
      await deleteHomeworkWithAttachments(item.id, uid);
      if (selectedId === item.id) {
        setSelectedId(null);
      }
      pushToast('ลบรายการการบ้านเรียบร้อยแล้ว', 'info');
    } catch {
      pushToast('ไม่สามารถลบรายการได้ กรุณาลองอีกครั้ง', 'danger');
    }
  };

  const handleSavePreferences = async (prefs: {
    displayName: string;
    defaultReminderMinutes: number;
    browserNotificationsEnabled: boolean;
  }) => {
    if (!uid) return;
    await updateUserPreferences(uid, prefs);
    setProfile((prev) =>
      prev
        ? {
            ...prev,
            displayName: prefs.displayName,
            defaultReminderMinutes: prefs.defaultReminderMinutes,
            browserNotificationsEnabled: prefs.browserNotificationsEnabled,
          }
        : prev
    );
  };

  const handleRefreshFromFirestore = async () => {
    if (!uid || refreshing) return;
    setRefreshing(true);
    setDataError(null);
    try {
      const fresh = await fetchHomeworksFromServer(uid);
      setHomeworks(fresh);
      setNowMs(Date.now());
      pushToast('ดึงข้อมูลล่าสุดจาก Firestore แล้ว', 'success', `พบทั้งหมด ${fresh.length} รายการ`);
    } catch {
      pushToast('ดึงข้อมูลจาก Firestore ไม่สำเร็จ', 'danger');
    } finally {
      setRefreshing(false);
    }
  };

  // Initial auth loading screen
  if (!authReady) {
    return (
      <div className="min-h-screen bg-[#F8F9FA] flex items-center justify-center p-6">
        <div className="flex flex-col items-center gap-3 text-neutral-500">
          <div className="w-6 h-6 border-2 border-neutral-300 border-t-[#2563EB] rounded-full animate-spin" />
          <span className="text-sm">กำลังเตรียมพื้นที่ของคุณ...</span>
        </div>
      </div>
    );
  }

  // Unauthenticated view
  if (!user) {
    return (
      <LoginView
        onSignInGoogle={handleSignIn}
        onSignInEmail={handleSignInEmail}
        onSignUpEmail={handleSignUpEmail}
        onResetPassword={handleResetPassword}
        errorMessage={authError}
        infoMessage={authInfo}
        onClearMessages={clearAuthMessages}
      />
    );
  }

  // Dedicated Admin dashboard for the configured admin user ID
  if (isAdmin) {
    return (
      <AdminDashboard
        adminEmail={user.email || ''}
        onSignOut={handleSignOut}
      />
    );
  }

  return (
    <div className="min-h-screen bg-[#F8F9FA] flex flex-col">
      {/* Strict 3-zone Top Bar Contract */}
      <header className="sticky top-0 z-30 bg-white/95 backdrop-blur-sm border-b border-neutral-200">
        <div className="max-w-6xl mx-auto px-4 sm:px-6 lg:px-8 h-16 flex items-center justify-between gap-8">
          <a
            href="#top"
            onClick={(e) => {
              e.preventDefault();
              setFilter('all');
            }}
            className="text-base font-semibold tracking-tight text-neutral-900 whitespace-nowrap shrink-0"
          >
            Homework Alert
          </a>

          <nav
            aria-label="ตัวกรองหลัก"
            className="hidden md:flex items-center gap-7 text-sm font-medium"
          >
            {FILTER_ITEMS.map((item) => {
              const active = filter === item.key;
              return (
                <button
                  key={item.key}
                  type="button"
                  onClick={() => setFilter(item.key)}
                  className={`relative py-5 transition-colors cursor-pointer whitespace-nowrap shrink-0 ${
                    active
                      ? 'text-neutral-900'
                      : 'text-neutral-500 hover:text-neutral-900'
                  }`}
                >
                  {item.label}
                  {active && (
                    <span className="absolute inset-x-0 bottom-0 h-0.5 bg-[#2563EB] rounded-t" />
                  )}
                </button>
              );
            })}
          </nav>

          <button
            type="button"
            onClick={openAddModal}
            className="inline-flex items-center gap-1.5 px-4 py-2 text-sm font-medium text-white bg-[#2563EB] hover:bg-[#1D4ED8] rounded-lg transition-colors cursor-pointer whitespace-nowrap shrink-0 min-h-[40px]"
          >
            <Plus className="w-4 h-4 shrink-0" />
            <span>เพิ่มการบ้าน</span>
          </button>
        </div>
      </header>

      <main id="top" className="flex-1 max-w-6xl w-full mx-auto px-4 sm:px-6 lg:px-8 py-8 space-y-6">
        {/* Quiet greeting & account utility row */}
        <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
          <div>
            <h1 className="text-2xl font-semibold tracking-tight text-neutral-900">
              สวัสดี, {profile?.displayName || user.displayName || 'ผู้ใช้งาน'}
            </h1>
            <p className="text-sm text-neutral-500 mt-1 flex flex-wrap items-center gap-x-2 gap-y-0.5">
              <span>ติดตามกำหนดส่งและจำนวนงานที่ต้องทำ</span>
              {user.email && (
                <>
                  <span aria-hidden="true">·</span>
                  <span className="font-mono text-xs text-neutral-600">{user.email}</span>
                </>
              )}
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2 self-start sm:self-auto">
            <button
              type="button"
              onClick={() => void handleRefreshFromFirestore()}
              disabled={refreshing}
              className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium text-neutral-700 bg-white border border-neutral-200 hover:bg-neutral-50 disabled:opacity-60 rounded-lg transition-colors cursor-pointer whitespace-nowrap"
            >
              <RefreshCw className={`w-3.5 h-3.5 ${refreshing ? 'animate-spin' : ''}`} />
              <span>{refreshing ? 'กำลังดึงข้อมูล...' : 'ดึงข้อมูลล่าสุด'}</span>
            </button>
            <button
              type="button"
              onClick={() => setSettingsOpen(true)}
              className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium text-neutral-700 bg-white border border-neutral-200 hover:bg-neutral-50 rounded-lg transition-colors cursor-pointer whitespace-nowrap"
            >
              <Settings className="w-3.5 h-3.5" />
              <span>บัญชีและการแจ้งเตือน</span>
            </button>
            <button
              type="button"
              onClick={() => void handleSignOut()}
              className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium text-neutral-600 hover:text-neutral-900 hover:bg-neutral-200/60 rounded-lg transition-colors cursor-pointer whitespace-nowrap"
            >
              <LogOut className="w-3.5 h-3.5" />
              <span>ออกจากระบบ</span>
            </button>
          </div>
        </div>

        {/* Single-elevation hairline summary strip */}
        <section
          aria-label="สรุปภาพรวมการบ้าน"
          className="bg-white border border-neutral-200 rounded-xl grid grid-cols-2 lg:grid-cols-4 divide-y lg:divide-y-0 divide-x-0 sm:divide-x divide-neutral-200"
        >
          <div className="p-5">
            <p className="text-xs text-neutral-500">การบ้านค้างส่ง</p>
            <p className="mt-1.5 text-2xl font-semibold text-neutral-900 tabular-nums">
              {metrics.pendingCount}
              <span className="ml-1.5 text-sm font-normal text-neutral-500">รายการ</span>
            </p>
          </div>

          <div className="p-5 border-l border-neutral-200 sm:border-l-0">
            <p className="text-xs text-neutral-500">จำนวนงานย่อยที่เหลือ</p>
            <p className="mt-1.5 text-2xl font-semibold text-neutral-900 tabular-nums">
              {metrics.remainingTasks}
              <span className="ml-1.5 text-sm font-normal text-neutral-500">งาน</span>
            </p>
          </div>

          <div className="p-5">
            <p className="text-xs text-neutral-500">ใกล้กำหนด / เลยกำหนด</p>
            <p
              className={`mt-1.5 text-2xl font-semibold tabular-nums ${
                metrics.dueAlertCount > 0 ? 'text-amber-700' : 'text-neutral-900'
              }`}
            >
              {metrics.dueAlertCount}
              <span className="ml-1.5 text-sm font-normal text-neutral-500">รายการ</span>
            </p>
          </div>

          <div className="p-5 border-l border-neutral-200 sm:border-l-0">
            <p className="text-xs text-neutral-500">ทำเสร็จแล้ว</p>
            <p className="mt-1.5 text-2xl font-semibold text-neutral-900 tabular-nums">
              {metrics.doneCount}
              <span className="ml-1.5 text-sm font-normal text-neutral-500">รายการ</span>
            </p>
          </div>
        </section>

        {/* Alert banner for approaching or overdue deadlines */}
        <AlertBanner
          alerts={activeAlerts}
          nowMs={nowMs}
          onMarkDone={(hw) => void handleToggleStatus(hw)}
          onDismissAlert={(hw) => void handleDismissAlert(hw)}
          onOpenDetail={(hw) => setSelectedId(hw.id)}
        />

        {/* Workspace toolbar: mobile filter tabs + search + sort */}
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-3">
          {/* Mobile filter segmented control */}
          <div className="flex md:hidden items-center gap-1 p-1 bg-neutral-200/60 rounded-lg overflow-x-auto">
            {FILTER_ITEMS.map((item) => (
              <button
                key={item.key}
                type="button"
                onClick={() => setFilter(item.key)}
                className={`flex-1 px-3 py-1.5 text-xs font-medium rounded-md transition-colors cursor-pointer whitespace-nowrap ${
                  filter === item.key
                    ? 'bg-white text-neutral-900 shadow-sm'
                    : 'text-neutral-600'
                }`}
              >
                {item.label}
              </button>
            ))}
          </div>

          <div className="relative flex-1 max-w-md">
            <Search className="w-4 h-4 text-neutral-400 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              type="search"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="ค้นหาชื่อการบ้านหรือวิชา..."
              aria-label="ค้นหาการบ้าน"
              className="w-full pl-10 pr-4 py-2 text-sm bg-white border border-neutral-200 rounded-lg text-neutral-900 placeholder:text-neutral-400 focus:border-[#2563EB] focus:outline-none transition-colors"
            />
          </div>

          <div className="flex items-center gap-2 shrink-0">
            <label htmlFor="sort-select" className="text-xs text-neutral-500 whitespace-nowrap">
              เรียงตาม
            </label>
            <select
              id="sort-select"
              value={sortBy}
              onChange={(e) => setSortBy(e.target.value as HomeworkSort)}
              className="px-3 py-2 text-xs font-medium bg-white border border-neutral-200 rounded-lg text-neutral-800 focus:border-[#2563EB] focus:outline-none cursor-pointer"
            >
              <option value="dueAsc">กำหนดส่งใกล้สุดก่อน</option>
              <option value="dueDesc">กำหนดส่งไกลสุดก่อน</option>
              <option value="priorityDesc">ความสำคัญสูงก่อน</option>
              <option value="createdDesc">เพิ่มล่าสุดก่อน</option>
            </select>
          </div>
        </div>

        {/* Homework list / table */}
        <section
          aria-label="รายการการบ้าน"
          className="bg-white border border-neutral-200 rounded-xl overflow-hidden"
        >
          {dataError ? (
            <div className="p-10 text-center space-y-4">
              <p className="text-sm text-red-600">{dataError}</p>
              <button
                type="button"
                disabled={refreshing}
                onClick={() => void handleRefreshFromFirestore()}
                className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-medium text-white bg-[#2563EB] hover:bg-[#1D4ED8] disabled:bg-[#2563EB]/60 rounded-lg transition-colors cursor-pointer"
              >
                <RefreshCw className={`w-3.5 h-3.5 ${refreshing ? 'animate-spin' : ''}`} />
                <span>ลองดึงข้อมูลใหม่</span>
              </button>
            </div>
          ) : loadingHomeworks ? (
            <div className="divide-y divide-neutral-100">
              {[0, 1, 2, 3].map((idx) => (
                <div key={idx} className="px-5 py-4 flex items-center gap-4 animate-pulse">
                  <div className="w-5 h-5 rounded border border-neutral-200 bg-neutral-100 shrink-0" />
                  <div className="flex-1 space-y-2">
                    <div className="h-4 w-52 bg-neutral-100 rounded" />
                    <div className="h-3 w-36 bg-neutral-100 rounded" />
                  </div>
                  <div className="hidden sm:block h-4 w-28 bg-neutral-100 rounded" />
                  <div className="hidden sm:block h-4 w-20 bg-neutral-100 rounded" />
                </div>
              ))}
            </div>
          ) : visibleHomeworks.length === 0 ? (
            <div className="px-6 py-16 text-center">
              <div className="mx-auto w-11 h-11 rounded-full bg-neutral-100 flex items-center justify-center text-neutral-400 mb-4">
                <CalendarClock className="w-5 h-5" />
              </div>
              {homeworks.length === 0 ? (
                <>
                  <h2 className="text-base font-semibold text-neutral-900">
                    ยังไม่มีรายการการบ้าน
                  </h2>
                  <p className="mt-1.5 text-sm text-neutral-500 max-w-sm mx-auto leading-relaxed">
                    เริ่มเพิ่มการบ้านชิ้นแรกของคุณพร้อมวันกำหนดส่ง จำนวนงาน และเวลาแจ้งเตือนได้เลย
                  </p>
                  <button
                    type="button"
                    onClick={openAddModal}
                    className="mt-6 inline-flex items-center gap-2 px-5 py-2.5 text-sm font-medium text-white bg-[#2563EB] hover:bg-[#1D4ED8] rounded-lg transition-colors cursor-pointer"
                  >
                    <Plus className="w-4 h-4" />
                    <span>เพิ่มการบ้านชิ้นแรก</span>
                  </button>
                </>
              ) : (
                <>
                  <h2 className="text-base font-semibold text-neutral-900">
                    ไม่พบรายการที่ตรงกับตัวกรอง
                  </h2>
                  <p className="mt-1.5 text-sm text-neutral-500">
                    ลองเปลี่ยนคำค้นหาหรือเลือกดูรายการทั้งหมด
                  </p>
                  <button
                    type="button"
                    onClick={() => {
                      setSearchQuery('');
                      setFilter('all');
                    }}
                    className="mt-5 px-4 py-2 text-xs font-medium text-neutral-700 bg-white border border-neutral-200 hover:bg-neutral-50 rounded-lg transition-colors cursor-pointer"
                  >
                    ล้างตัวกรอง
                  </button>
                </>
              )}
            </div>
          ) : (
            <>
              {/* Desktop column header */}
              <div className="hidden md:grid grid-cols-[minmax(0,1.7fr)_200px_140px_96px] gap-4 px-5 py-3 border-b border-neutral-200 text-xs font-medium text-neutral-500 bg-neutral-50/60">
                <div className="pl-9">ชื่อการบ้าน / รายละเอียด</div>
                <div>กำหนดส่ง</div>
                <div>ความคืบหน้า</div>
                <div className="text-right">จัดการ</div>
              </div>

              <ul className="divide-y divide-neutral-100">
                {visibleHomeworks.map((item) => {
                  const st = getDeadlineState(item, nowMs);
                  const isDone = item.status === 'done';
                  const isOverdue = st === 'overdue';
                  const isDueSoon = st === 'due-soon';
                  const progressPct =
                    item.taskCount > 0
                      ? Math.min(100, Math.round((item.completedTaskCount / item.taskCount) * 100))
                      : 0;

                  return (
                    <li
                      key={item.id}
                      className="group px-5 py-4 hover:bg-neutral-50/80 transition-colors"
                    >
                      <div className="grid grid-cols-1 md:grid-cols-[minmax(0,1.7fr)_200px_140px_96px] gap-3 md:gap-4 items-start md:items-center">
                        {/* Title + toggle */}
                        <div className="flex items-start gap-3.5 min-w-0">
                          <button
                            type="button"
                            onClick={() => void handleToggleStatus(item)}
                            aria-label={isDone ? 'ทำเครื่องหมายว่ายังไม่เสร็จ' : 'ทำเครื่องหมายว่าเสร็จแล้ว'}
                            className={`mt-0.5 w-5 h-5 rounded-md border flex items-center justify-center shrink-0 transition-colors cursor-pointer ${
                              isDone
                                ? 'bg-emerald-600 border-emerald-600 text-white'
                                : 'bg-white border-neutral-300 hover:border-[#2563EB]'
                            }`}
                          >
                            {isDone && <Check className="w-3.5 h-3.5 stroke-[2.5]" />}
                          </button>

                          <button
                            type="button"
                            onClick={() => setSelectedId(item.id)}
                            className="text-left min-w-0 flex-1 cursor-pointer"
                          >
                            <p
                              className={`text-sm font-medium truncate ${
                                isDone
                                  ? 'text-neutral-400 line-through'
                                  : 'text-neutral-900 group-hover:text-[#2563EB] transition-colors'
                              }`}
                            >
                              {item.title}
                            </p>
                            <p className="mt-1 text-xs text-neutral-500 flex flex-wrap items-center gap-x-2 gap-y-0.5">
                              {item.subject && (
                                <>
                                  <span className="truncate max-w-[160px]">{item.subject}</span>
                                  <span aria-hidden="true">·</span>
                                </>
                              )}
                              <span>{PRIORITY_LABELS[item.priority]}</span>
                              <span aria-hidden="true">·</span>
                              <span>{formatReminderLabel(item.reminderMinutesBefore)}</span>
                            </p>
                          </button>
                        </div>

                        {/* Due date & status */}
                        <div className="pl-8.5 md:pl-0 text-xs tabular-nums">
                          <p className={isDone ? 'text-neutral-400' : 'text-neutral-800'}>
                            {formatDueDateTime(item.dueAt)}
                          </p>
                          <p
                            className={`mt-1 inline-flex items-center gap-1 ${
                              isDone
                                ? 'text-emerald-700'
                                : isOverdue
                                ? 'text-red-600 font-medium'
                                : isDueSoon
                                ? 'text-amber-700 font-medium'
                                : 'text-neutral-500'
                            }`}
                          >
                            {isOverdue && <AlertCircle className="w-3.5 h-3.5 shrink-0" />}
                            {isDueSoon && <Bell className="w-3.5 h-3.5 shrink-0" />}
                            <span>
                              {isDone
                                ? 'ส่ง/เสร็จเรียบร้อย'
                                : formatRelativeCountdown(item.dueAt, nowMs)}
                            </span>
                          </p>
                        </div>

                        {/* Task count progress */}
                        <button
                          type="button"
                          onClick={() => setSelectedId(item.id)}
                          className="pl-8.5 md:pl-0 text-left cursor-pointer w-full max-w-[180px]"
                        >
                          <div className="flex items-center justify-between text-xs mb-1.5 tabular-nums">
                            <span className="font-mono text-neutral-800">
                              {item.completedTaskCount}/{item.taskCount} งาน
                            </span>
                            <span className="text-neutral-400">{progressPct}%</span>
                          </div>
                          <div className="w-full h-1.5 bg-neutral-100 rounded-full overflow-hidden">
                            <div
                              className={`h-full rounded-full transition-all duration-200 ${
                                isDone ? 'bg-emerald-600' : 'bg-[#2563EB]'
                              }`}
                              style={{ width: `${progressPct}%` }}
                            />
                          </div>
                        </button>

                        {/* Actions */}
                        <div className="pl-8.5 md:pl-0 flex items-center md:justify-end gap-1">
                          <button
                            type="button"
                            onClick={() => openEditModal(item)}
                            aria-label={`แก้ไข ${item.title}`}
                            title="แก้ไข"
                            className="p-2 text-neutral-400 hover:text-neutral-900 hover:bg-neutral-100 rounded-lg transition-colors cursor-pointer"
                          >
                            <Pencil className="w-4 h-4" />
                          </button>
                          <button
                            type="button"
                            onClick={() => setDeletingItem(item)}
                            aria-label={`ลบ ${item.title}`}
                            title="ลบ"
                            className="p-2 text-neutral-400 hover:text-red-600 hover:bg-red-50 rounded-lg transition-colors cursor-pointer"
                          >
                            <Trash2 className="w-4 h-4" />
                          </button>
                        </div>
                      </div>
                    </li>
                  );
                })}
              </ul>
            </>
          )}
        </section>
      </main>

      <footer className="max-w-6xl w-full mx-auto px-4 sm:px-6 lg:px-8 py-6 text-xs text-neutral-400 flex flex-col sm:flex-row sm:items-center justify-between gap-2">
        <span>Homework Alert</span>
        <span>ข้อมูลการบ้านและไฟล์แนบของคุณถูกแยกและเข้าถึงได้เฉพาะบัญชีของคุณเท่านั้น</span>
      </footer>

      {/* Modals & Drawers */}
      <HomeworkModal
        isOpen={modalOpen}
        editingItem={editingItem}
        defaultReminderMinutes={profile?.defaultReminderMinutes ?? 1440}
        onClose={() => {
          setModalOpen(false);
          setEditingItem(null);
        }}
        onSave={handleSaveHomework}
      />

      <HomeworkDetailDrawer
        homework={selectedHomework}
        uid={user.uid}
        nowMs={nowMs}
        onClose={() => setSelectedId(null)}
        onEdit={(item) => {
          openEditModal(item);
        }}
        onDelete={(item) => {
          setDeletingItem(item);
        }}
        onToggleStatus={handleToggleStatus}
        onUpdateTaskProgress={handleUpdateTaskProgress}
        onToggleAlertDismissed={handleToggleAlertDismissed}
        onNotify={(title, tone) => pushToast(title, tone)}
      />

      <SettingsModal
        isOpen={settingsOpen}
        profile={profile}
        emailVerified={emailVerified}
        onResendVerification={handleResendVerification}
        onRefreshVerification={handleRefreshVerification}
        onClose={() => setSettingsOpen(false)}
        onSavePreferences={handleSavePreferences}
        onSignOut={handleSignOut}
        onNotify={(title, tone) => pushToast(title, tone)}
      />

      <DeleteConfirmModal
        item={deletingItem}
        onCancel={() => setDeletingItem(null)}
        onConfirm={handleConfirmDelete}
      />

      <ToastStack toasts={toasts} onDismiss={dismissToast} />
    </div>
  );
}
