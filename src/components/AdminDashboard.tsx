import { useCallback, useEffect, useMemo, useState } from 'react';
import {
  ChevronRight,
  ExternalLink,
  FileText,
  LogOut,
  RefreshCw,
  Search,
  Shield,
  Users,
  X,
} from 'lucide-react';
import {
  fetchAdminOverview,
  type AdminOverviewData,
  type AdminUserRecord,
} from '../services/adminService';
import {
  formatDueDateTime,
  formatFileSize,
  formatShortDate,
} from '../utils/dateAndAlert';

interface AdminDashboardProps {
  adminEmail: string;
  onSignOut: () => Promise<void>;
}

type AdminSort = 'createdDesc' | 'filesDesc' | 'emailAsc';

export function AdminDashboard({ adminEmail, onSignOut }: AdminDashboardProps) {
  const [data, setData] = useState<AdminOverviewData | null>(null);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const [searchQuery, setSearchQuery] = useState('');
  const [sortBy, setSortBy] = useState<AdminSort>('createdDesc');
  const [selectedUid, setSelectedUid] = useState<string | null>(null);

  const loadData = useCallback(async (isRefresh = false) => {
    if (isRefresh) {
      setRefreshing(true);
    } else {
      setLoading(true);
    }
    setError(null);

    try {
      const overview = await fetchAdminOverview();
      setData(overview);
    } catch (err) {
      let message = 'ไม่สามารถโหลดข้อมูลผู้ใช้งานจาก Firestore ได้ กรุณาลองอีกครั้ง';
      if (err instanceof Error) {
        try {
          const parsed = JSON.parse(err.message) as { error?: string };
          if (parsed.error && parsed.error.includes('permission')) {
            message = 'สิทธิ์การเข้าถึงผู้ดูแลระบบยังไม่พร้อม กรุณาตรวจสอบ firestore.rules';
          } else if (parsed.error && parsed.error.includes('index')) {
            message = 'ต้องรอ Firestore สร้างดัชนีหรือตรวจสอบการตั้งค่าคอลเลกชัน attachments';
          }
        } catch {
          // keep default readable message
        }
      }
      setError(message);
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, []);

  useEffect(() => {
    void loadData(false);
  }, [loadData]);

  const visibleUsers = useMemo(() => {
    const list = data?.users ?? [];
    const q = searchQuery.trim().toLowerCase();

    const filtered = q
      ? list.filter(
          (entry) =>
            entry.profile.email.toLowerCase().includes(q) ||
            entry.profile.displayName.toLowerCase().includes(q) ||
            entry.profile.uid.toLowerCase().includes(q)
        )
      : list;

    return [...filtered].sort((a, b) => {
      if (sortBy === 'filesDesc') {
        if (b.fileCount !== a.fileCount) return b.fileCount - a.fileCount;
        return a.profile.email.localeCompare(b.profile.email);
      }
      if (sortBy === 'emailAsc') {
        return a.profile.email.localeCompare(b.profile.email);
      }
      return (
        (b.profile.createdAt?.toMillis?.() ?? 0) -
        (a.profile.createdAt?.toMillis?.() ?? 0)
      );
    });
  }, [data, searchQuery, sortBy]);

  const selectedUser: AdminUserRecord | null = useMemo(() => {
    if (!selectedUid || !data) return null;
    return data.users.find((u) => u.profile.uid === selectedUid) ?? null;
  }, [data, selectedUid]);

  return (
    <div className="min-h-screen bg-[#F8F9FA] flex flex-col">
      {/* Header with explicit Admin badge as requested */}
      <header className="sticky top-0 z-30 bg-white/95 backdrop-blur-sm border-b border-neutral-200">
        <div className="max-w-6xl mx-auto px-4 sm:px-6 lg:px-8 h-16 flex items-center justify-between gap-6">
          <div className="flex items-center gap-3 min-w-0">
            <span className="text-base font-semibold tracking-tight text-neutral-900 whitespace-nowrap shrink-0">
              Homework Alert
            </span>
            <span className="inline-flex items-center gap-1 px-2.5 py-0.5 text-xs font-medium text-[#1D4ED8] bg-[#EFF6FF] border border-[#BFDBFE] rounded-md whitespace-nowrap shrink-0">
              <Shield className="w-3 h-3 shrink-0" />
              <span>Admin</span>
            </span>
          </div>

          <div className="flex items-center gap-2.5 shrink-0">
            <button
              type="button"
              onClick={() => void loadData(true)}
              disabled={refreshing || loading}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium text-white bg-[#2563EB] hover:bg-[#1D4ED8] disabled:bg-[#2563EB]/60 rounded-lg transition-colors cursor-pointer whitespace-nowrap min-h-[38px]"
            >
              <RefreshCw
                className={`w-3.5 h-3.5 ${refreshing ? 'animate-spin' : ''}`}
              />
              <span>{refreshing ? 'กำลังโหลด...' : 'รีเฟรชข้อมูล'}</span>
            </button>
            <button
              type="button"
              onClick={() => void onSignOut()}
              className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium text-neutral-700 bg-white border border-neutral-200 hover:bg-neutral-50 rounded-lg transition-colors cursor-pointer whitespace-nowrap min-h-[38px]"
            >
              <LogOut className="w-3.5 h-3.5" />
              <span className="hidden sm:inline">ออกจากระบบ</span>
            </button>
          </div>
        </div>
      </header>

      <main className="flex-1 max-w-6xl w-full mx-auto px-4 sm:px-6 lg:px-8 py-8 space-y-6">
        {/* Heading */}
        <div>
          <h1 className="text-2xl font-semibold tracking-tight text-neutral-900">
            ผู้ดูแลระบบ
          </h1>
          <p className="text-sm text-neutral-500 mt-1 flex flex-wrap items-center gap-x-2 gap-y-0.5">
            <span>ดูรายชื่อผู้ใช้งานทั้งหมดและไฟล์ที่อัปโหลดในระบบ</span>
            {adminEmail && (
              <>
                <span aria-hidden="true">·</span>
                <span className="font-mono text-xs text-neutral-600">
                  {adminEmail}
                </span>
              </>
            )}
          </p>
        </div>

        {/* Summary KPI strip */}
        <section
          aria-label="สรุปข้อมูลทั้งระบบ"
          className="bg-white border border-neutral-200 rounded-xl grid grid-cols-2 lg:grid-cols-4 divide-y lg:divide-y-0 divide-x-0 sm:divide-x divide-neutral-200"
        >
          <div className="p-5">
            <p className="text-xs text-neutral-500">ผู้ใช้งานทั้งหมด</p>
            <p className="mt-1.5 text-2xl font-semibold text-neutral-900 tabular-nums">
              {loading ? '-' : data?.totalUsers ?? 0}
              <span className="ml-1.5 text-sm font-normal text-neutral-500">
                บัญชี
              </span>
            </p>
          </div>

          <div className="p-5 border-l border-neutral-200 sm:border-l-0">
            <p className="text-xs text-neutral-500">ไฟล์ที่อัปโหลดทั้งหมด</p>
            <p className="mt-1.5 text-2xl font-semibold text-neutral-900 tabular-nums">
              {loading ? '-' : data?.totalFiles ?? 0}
              <span className="ml-1.5 text-sm font-normal text-neutral-500">
                ไฟล์
              </span>
            </p>
          </div>

          <div className="p-5">
            <p className="text-xs text-neutral-500">รายการการบ้านทั้งหมด</p>
            <p className="mt-1.5 text-2xl font-semibold text-neutral-900 tabular-nums">
              {loading ? '-' : data?.totalHomeworks ?? 0}
              <span className="ml-1.5 text-sm font-normal text-neutral-500">
                รายการ
              </span>
            </p>
          </div>

          <div className="p-5 border-l border-neutral-200 sm:border-l-0">
            <p className="text-xs text-neutral-500">ขนาดไฟล์รวม</p>
            <p className="mt-1.5 text-2xl font-semibold text-neutral-900 tabular-nums">
              {loading ? '-' : formatFileSize(data?.totalBytes ?? 0)}
            </p>
          </div>
        </section>

        {/* Search & sort toolbar */}
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="relative flex-1 max-w-md">
            <Search className="w-4 h-4 text-neutral-400 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              type="search"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="ค้นหาอีเมล ชื่อผู้ใช้ หรือ UID..."
              aria-label="ค้นหาผู้ใช้งาน"
              className="w-full pl-10 pr-4 py-2 text-sm bg-white border border-neutral-200 rounded-lg text-neutral-900 placeholder:text-neutral-400 focus:border-[#2563EB] focus:outline-none transition-colors"
            />
          </div>

          <div className="flex items-center gap-2 shrink-0">
            <label
              htmlFor="admin-sort"
              className="text-xs text-neutral-500 whitespace-nowrap"
            >
              เรียงตาม
            </label>
            <select
              id="admin-sort"
              value={sortBy}
              onChange={(e) => setSortBy(e.target.value as AdminSort)}
              className="px-3 py-2 text-xs font-medium bg-white border border-neutral-200 rounded-lg text-neutral-800 focus:border-[#2563EB] focus:outline-none cursor-pointer"
            >
              <option value="createdDesc">วันที่สร้างล่าสุด</option>
              <option value="filesDesc">จำนวนไฟล์มากสุด</option>
              <option value="emailAsc">อีเมล A–Z</option>
            </select>
          </div>
        </div>

        {/* Users table */}
        <section
          aria-label="รายชื่อผู้ใช้งานทั้งหมด"
          className="bg-white border border-neutral-200 rounded-xl overflow-hidden"
        >
          {error ? (
            <div className="p-10 text-center space-y-4">
              <p className="text-sm text-red-600">{error}</p>
              <button
                type="button"
                onClick={() => void loadData(true)}
                className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-medium text-white bg-[#2563EB] hover:bg-[#1D4ED8] rounded-lg transition-colors cursor-pointer"
              >
                <RefreshCw className="w-3.5 h-3.5" />
                <span>ลองใหม่อีกครั้ง</span>
              </button>
            </div>
          ) : loading ? (
            <div className="divide-y divide-neutral-100">
              {[0, 1, 2, 3].map((idx) => (
                <div
                  key={idx}
                  className="px-5 py-4 flex items-center gap-4 animate-pulse"
                >
                  <div className="flex-1 space-y-2">
                    <div className="h-4 w-56 bg-neutral-100 rounded" />
                    <div className="h-3 w-32 bg-neutral-100 rounded" />
                  </div>
                  <div className="hidden sm:block h-4 w-28 bg-neutral-100 rounded" />
                  <div className="hidden sm:block h-4 w-20 bg-neutral-100 rounded" />
                </div>
              ))}
            </div>
          ) : visibleUsers.length === 0 ? (
            <div className="px-6 py-16 text-center">
              <div className="mx-auto w-11 h-11 rounded-full bg-neutral-100 flex items-center justify-center text-neutral-400 mb-4">
                <Users className="w-5 h-5" />
              </div>
              <h2 className="text-base font-semibold text-neutral-900">
                {searchQuery ? 'ไม่พบผู้ใช้งานที่ค้นหา' : 'ยังไม่มีข้อมูลผู้ใช้งาน'}
              </h2>
              <p className="mt-1.5 text-sm text-neutral-500">
                {searchQuery
                  ? 'ลองเปลี่ยนคำค้นหาเป็นอีเมลหรือชื่ออื่น'
                  : 'เมื่อมีผู้ใช้เข้าสู่ระบบ รายชื่อจะแสดงที่นี่โดยอัตโนมัติ'}
              </p>
            </div>
          ) : (
            <>
              <div className="hidden md:grid grid-cols-[minmax(0,1.7fr)_160px_140px_120px_36px] gap-4 px-5 py-3 border-b border-neutral-200 text-xs font-medium text-neutral-500 bg-neutral-50/60">
                <div>ผู้ใช้งาน / อีเมล</div>
                <div>วันที่สร้างบัญชี</div>
                <div className="text-right">ไฟล์ที่อัปโหลด</div>
                <div className="text-right">การบ้าน</div>
                <div aria-hidden="true" />
              </div>

              <ul className="divide-y divide-neutral-100">
                {visibleUsers.map((entry) => {
                  const createdDate = formatShortDate(
                    entry.profile.createdAt?.toDate?.()
                  );
                  return (
                    <li key={entry.profile.uid}>
                      <button
                        type="button"
                        onClick={() => setSelectedUid(entry.profile.uid)}
                        className="w-full px-5 py-4 hover:bg-neutral-50 transition-colors text-left cursor-pointer grid grid-cols-1 md:grid-cols-[minmax(0,1.7fr)_160px_140px_120px_36px] gap-2 md:gap-4 items-start md:items-center"
                      >
                        <div className="min-w-0">
                          <p className="text-sm font-medium text-neutral-900 truncate">
                            {entry.profile.email}
                          </p>
                          <p className="mt-0.5 text-xs text-neutral-500 truncate">
                            {entry.profile.displayName}
                          </p>
                        </div>

                        <div className="text-xs text-neutral-600 tabular-nums">
                          <span className="md:hidden text-neutral-400 mr-1">
                            สร้างเมื่อ:
                          </span>
                          {createdDate}
                        </div>

                        <div className="text-xs md:text-right font-mono text-neutral-900 tabular-nums">
                          <span className="md:hidden font-sans text-neutral-400 mr-1">
                            ไฟล์:
                          </span>
                          {entry.fileCount} ไฟล์
                        </div>

                        <div className="text-xs md:text-right font-mono text-neutral-600 tabular-nums">
                          <span className="md:hidden font-sans text-neutral-400 mr-1">
                            การบ้าน:
                          </span>
                          {entry.homeworkCount} รายการ
                        </div>

                        <div className="hidden md:flex justify-end text-neutral-400">
                          <ChevronRight className="w-4 h-4" />
                        </div>
                      </button>
                    </li>
                  );
                })}
              </ul>
            </>
          )}
        </section>
      </main>

      <footer className="max-w-6xl w-full mx-auto px-4 sm:px-6 lg:px-8 py-6 text-xs text-neutral-400 flex flex-col sm:flex-row sm:items-center justify-between gap-2">
        <span>Homework Alert · Admin</span>
        <span>โหมดอ่านอย่างเดียวสำหรับผู้ดูแลระบบ</span>
      </footer>

      {/* Slide-over drawer showing selected user's uploaded files */}
      {selectedUser && (
        <div
          className="fixed inset-0 z-40 flex justify-end bg-neutral-950/30 backdrop-blur-[1px]"
          role="dialog"
          aria-modal="true"
          aria-label="ไฟล์ของผู้ใช้งาน"
          onClick={(e) => {
            if (e.target === e.currentTarget) setSelectedUid(null);
          }}
        >
          <div className="w-full max-w-xl bg-white h-full border-l border-neutral-200 flex flex-col shadow-xl">
            <div className="px-6 py-4 border-b border-neutral-200 flex items-center justify-between gap-4">
              <p className="text-xs font-medium text-neutral-500">
                รายละเอียดผู้ใช้งานและไฟล์ที่อัปโหลด
              </p>
              <button
                type="button"
                onClick={() => setSelectedUid(null)}
                aria-label="ปิด"
                className="p-1.5 text-neutral-500 hover:text-neutral-900 hover:bg-neutral-100 rounded-lg transition-colors cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="flex-1 overflow-y-auto px-6 py-6 space-y-6">
              <div>
                <h2 className="text-lg font-semibold text-neutral-900 break-all">
                  {selectedUser.profile.email}
                </h2>
                <p className="mt-1 text-sm text-neutral-600">
                  {selectedUser.profile.displayName}
                </p>
                <p className="mt-2 text-xs text-neutral-500 tabular-nums">
                  สร้างบัญชีเมื่อ{' '}
                  {formatShortDate(selectedUser.profile.createdAt?.toDate?.())}
                  {' · '}
                  UID:{' '}
                  <span className="font-mono text-neutral-700 break-all">
                    {selectedUser.profile.uid}
                  </span>
                </p>
              </div>

              <div className="grid grid-cols-3 gap-4 py-4 border-y border-neutral-200 text-sm">
                <div>
                  <p className="text-xs text-neutral-500">ไฟล์ทั้งหมด</p>
                  <p className="mt-1 font-semibold text-neutral-900 tabular-nums">
                    {selectedUser.fileCount} ไฟล์
                  </p>
                </div>
                <div>
                  <p className="text-xs text-neutral-500">ขนาดรวม</p>
                  <p className="mt-1 font-semibold text-neutral-900 tabular-nums">
                    {formatFileSize(selectedUser.totalBytes)}
                  </p>
                </div>
                <div>
                  <p className="text-xs text-neutral-500">การบ้าน</p>
                  <p className="mt-1 font-semibold text-neutral-900 tabular-nums">
                    {selectedUser.homeworkCount} รายการ
                  </p>
                </div>
              </div>

              {/* Uploaded files list */}
              <div>
                <h3 className="text-sm font-semibold text-neutral-900 mb-3">
                  ไฟล์ที่อัปโหลด ({selectedUser.fileCount})
                </h3>
                {selectedUser.files.length === 0 ? (
                  <p className="py-6 text-sm text-neutral-500 border border-dashed border-neutral-200 rounded-lg text-center">
                    ผู้ใช้นี้ยังไม่มีไฟล์ที่อัปโหลด
                  </p>
                ) : (
                  <ul className="divide-y divide-neutral-100 border border-neutral-200 rounded-xl overflow-hidden">
                    {selectedUser.files.map((file) => (
                      <li
                        key={`${file.homeworkId}-${file.id}`}
                        className="px-4 py-3.5 flex items-start justify-between gap-3 hover:bg-neutral-50/70 transition-colors"
                      >
                        <div className="flex items-start gap-3 min-w-0">
                          <FileText className="w-4 h-4 text-neutral-400 mt-0.5 shrink-0" />
                          <div className="min-w-0">
                            <p className="text-sm font-medium text-neutral-900 truncate">
                              {file.fileName}
                            </p>
                            <p className="text-xs text-neutral-500 mt-0.5 truncate">
                              งาน: {file.homeworkTitle}
                            </p>
                            <p className="text-xs text-neutral-400 mt-0.5 tabular-nums">
                              {file.fileType}
                              {file.fileSizeBytes > 0
                                ? ` · ${formatFileSize(file.fileSizeBytes)}`
                                : ''}
                              {' · '}
                              {formatShortDate(file.uploadedAt?.toDate?.())}
                            </p>
                          </div>
                        </div>

                        {file.referenceUrl && (
                          <a
                            href={file.referenceUrl}
                            target="_blank"
                            rel="noopener noreferrer"
                            aria-label={`เปิดไฟล์ ${file.fileName}`}
                            className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-medium text-[#2563EB] hover:bg-[#EFF6FF] rounded-lg transition-colors whitespace-nowrap shrink-0"
                          >
                            <ExternalLink className="w-3.5 h-3.5" />
                            <span>เปิด</span>
                          </a>
                        )}
                      </li>
                    ))}
                  </ul>
                )}
              </div>

              {/* Homework summary */}
              {selectedUser.homeworks.length > 0 && (
                <div>
                  <h3 className="text-sm font-semibold text-neutral-900 mb-3">
                    รายการการบ้าน ({selectedUser.homeworkCount})
                  </h3>
                  <ul className="divide-y divide-neutral-100 border-t border-neutral-200">
                    {selectedUser.homeworks.map((hw) => (
                      <li
                        key={hw.id}
                        className="py-3 flex items-center justify-between gap-3 text-sm"
                      >
                        <div className="min-w-0">
                          <p className="text-neutral-900 truncate">{hw.title}</p>
                          <p className="text-xs text-neutral-500 mt-0.5 tabular-nums">
                            {hw.subject ? `${hw.subject} · ` : ''}
                            ส่ง {formatDueDateTime(hw.dueAt)}
                            {' · '}
                            {hw.completedTaskCount}/{hw.taskCount} งาน
                          </p>
                        </div>
                        <span
                          className={`text-xs whitespace-nowrap shrink-0 ${
                            hw.status === 'done'
                              ? 'text-emerald-700'
                              : 'text-neutral-500'
                          }`}
                        >
                          {hw.status === 'done' ? 'เสร็จแล้ว' : 'ค้างส่ง'}
                        </span>
                      </li>
                    ))}
                  </ul>
                </div>
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
