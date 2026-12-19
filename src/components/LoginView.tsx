import { useState, type FormEvent } from 'react';
import {
  ArrowRight,
  Bell,
  CalendarClock,
  Eye,
  EyeOff,
  Lock,
} from 'lucide-react';

interface LoginViewProps {
  onSignInGoogle: () => Promise<void>;
  onSignInEmail: (email: string, password: string) => Promise<void>;
  onSignUpEmail: (
    displayName: string,
    email: string,
    password: string
  ) => Promise<void>;
  onResetPassword: (email: string) => Promise<void>;
  errorMessage: string | null;
  infoMessage: string | null;
  onClearMessages: () => void;
}

type AuthMode = 'signin' | 'signup';

export function LoginView({
  onSignInGoogle,
  onSignInEmail,
  onSignUpEmail,
  onResetPassword,
  errorMessage,
  infoMessage,
  onClearMessages,
}: LoginViewProps) {
  const [mode, setMode] = useState<AuthMode>('signin');
  const [displayName, setDisplayName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [localError, setLocalError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [googleLoading, setGoogleLoading] = useState(false);
  const [resetting, setResetting] = useState(false);

  const switchMode = (next: AuthMode) => {
    setMode(next);
    setLocalError(null);
    setConfirmPassword('');
    onClearMessages();
  };

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setLocalError(null);
    onClearMessages();

    const cleanEmail = email.trim();
    if (!cleanEmail) {
      setLocalError('กรุณากรอกอีเมล');
      return;
    }
    if (password.length < 6) {
      setLocalError('รหัสผ่านต้องมีอย่างน้อย 6 ตัวอักษร');
      return;
    }

    if (mode === 'signup') {
      if (!displayName.trim()) {
        setLocalError('กรุณากรอกชื่อที่แสดง');
        return;
      }
      if (password !== confirmPassword) {
        setLocalError('รหัสผ่านและยืนยันรหัสผ่านไม่ตรงกัน');
        return;
      }
    }

    setSubmitting(true);
    try {
      if (mode === 'signin') {
        await onSignInEmail(cleanEmail, password);
      } else {
        await onSignUpEmail(displayName.trim(), cleanEmail, password);
      }
    } finally {
      setSubmitting(false);
    }
  };

  const handleGoogleLogin = async () => {
    setLocalError(null);
    onClearMessages();
    setGoogleLoading(true);
    try {
      await onSignInGoogle();
    } finally {
      setGoogleLoading(false);
    }
  };

  const handleForgotPassword = async () => {
    setLocalError(null);
    onClearMessages();
    const cleanEmail = email.trim();
    if (!cleanEmail) {
      setLocalError('กรุณากรอกอีเมลในช่องด้านบนก่อนกดลืมรหัสผ่าน');
      return;
    }
    setResetting(true);
    try {
      await onResetPassword(cleanEmail);
    } finally {
      setResetting(false);
    }
  };

  const activeError = localError || errorMessage;
  const isBusy = submitting || googleLoading || resetting;

  return (
    <div className="min-h-screen bg-[#F8F9FA] flex flex-col lg:flex-row">
      {/* Left: Calm editorial visual panel */}
      <div className="relative lg:w-[50%] xl:w-[54%] min-h-[240px] lg:min-h-screen bg-neutral-200 overflow-hidden flex items-end">
        <img
          src="/src/assets/images/login_study_desk_1797674256655.jpg"
          alt="โต๊ะอ่านหนังสือเรียบง่ายพร้อมสมุดบันทึกและนาฬิกา"
          referrerPolicy="no-referrer"
          className="absolute inset-0 w-full h-full object-cover object-center"
        />
        <div
          className="absolute inset-0 bg-gradient-to-t from-neutral-950/75 via-neutral-950/25 to-neutral-950/10"
          aria-hidden="true"
        />

        <div className="relative z-10 w-full p-8 lg:p-14 xl:p-16 text-white">
          <p className="text-sm text-white/80 tracking-normal mb-3">
            Homework Alert
          </p>
          <h2 className="text-2xl lg:text-4xl font-semibold leading-tight tracking-tight max-w-lg text-balance">
            จัดระเบียบทุกกำหนดส่ง ไม่พลาดงานสำคัญแม้แต่วันเดียว
          </h2>
          <p className="mt-4 text-sm lg:text-base text-white/80 max-w-md leading-relaxed">
            บันทึกชื่องาน จำนวนงานย่อย แนบไฟล์งาน และรับการแจ้งเตือนล่วงหน้าในพื้นที่ส่วนตัวของคุณ
          </p>
        </div>
      </div>

      {/* Right: Clean, airy sign-in / sign-up surface */}
      <div className="flex-1 flex flex-col justify-between px-6 py-8 sm:px-12 lg:px-14 xl:px-20 bg-white lg:border-l border-neutral-200">
        <div className="flex items-center justify-between">
          <span className="text-base font-semibold tracking-tight text-neutral-900 whitespace-nowrap">
            Homework Alert
          </span>
        </div>

        <div className="my-8 lg:my-auto max-w-md w-full mx-auto lg:mx-0">
          {/* Segmented mode switcher */}
          <div className="grid grid-cols-2 gap-1 p-1 bg-neutral-100 rounded-lg mb-7">
            <button
              type="button"
              onClick={() => switchMode('signin')}
              className={`py-2 text-sm font-medium rounded-md transition-colors cursor-pointer whitespace-nowrap ${
                mode === 'signin'
                  ? 'bg-white text-neutral-900 shadow-sm'
                  : 'text-neutral-600 hover:text-neutral-900'
              }`}
            >
              เข้าสู่ระบบ
            </button>
            <button
              type="button"
              onClick={() => switchMode('signup')}
              className={`py-2 text-sm font-medium rounded-md transition-colors cursor-pointer whitespace-nowrap ${
                mode === 'signup'
                  ? 'bg-white text-neutral-900 shadow-sm'
                  : 'text-neutral-600 hover:text-neutral-900'
              }`}
            >
              สมัครสมาชิก
            </button>
          </div>

          <h1 className="text-2xl font-semibold tracking-tight text-neutral-900">
            {mode === 'signin' ? 'ยินดีต้อนรับกลับมา' : 'สร้างบัญชีใหม่'}
          </h1>
          <p className="mt-1.5 text-sm text-neutral-500 leading-relaxed">
            {mode === 'signin'
              ? 'เข้าสู่ระบบด้วยอีเมลและรหัสผ่าน หรือบัญชี Google ของคุณ'
              : 'กรอกข้อมูลด้านล่างเพื่อเริ่มต้นบันทึกการบ้านและไฟล์ส่วนตัว'}
          </p>

          {activeError && (
            <div
              role="alert"
              className="mt-5 rounded-lg border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700"
            >
              {activeError}
            </div>
          )}

          {infoMessage && (
            <div
              role="status"
              className="mt-5 rounded-lg border border-emerald-200 bg-emerald-50 px-4 py-3 text-sm text-emerald-800"
            >
              {infoMessage}
            </div>
          )}

          <form onSubmit={handleSubmit} className="mt-6 space-y-4">
            {mode === 'signup' && (
              <div>
                <label
                  htmlFor="auth-name"
                  className="block text-sm font-medium text-neutral-800 mb-1.5"
                >
                  ชื่อที่แสดง
                </label>
                <input
                  id="auth-name"
                  type="text"
                  autoComplete="name"
                  required
                  maxLength={100}
                  value={displayName}
                  onChange={(e) => setDisplayName(e.target.value)}
                  placeholder="เช่น นัท หรือ มายด์"
                  className="w-full px-3.5 py-2.5 text-sm bg-white border border-neutral-300 rounded-lg text-neutral-900 placeholder:text-neutral-400 focus:border-[#2563EB] focus:ring-2 focus:ring-[#2563EB]/15 focus:outline-none transition-colors"
                />
              </div>
            )}

            <div>
              <label
                htmlFor="auth-email"
                className="block text-sm font-medium text-neutral-800 mb-1.5"
              >
                อีเมล
              </label>
              <input
                id="auth-email"
                type="email"
                autoComplete="email"
                required
                maxLength={200}
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="name@example.com"
                className="w-full px-3.5 py-2.5 text-sm bg-white border border-neutral-300 rounded-lg text-neutral-900 placeholder:text-neutral-400 focus:border-[#2563EB] focus:ring-2 focus:ring-[#2563EB]/15 focus:outline-none transition-colors"
              />
            </div>

            <div>
              <div className="flex items-center justify-between mb-1.5">
                <label
                  htmlFor="auth-password"
                  className="block text-sm font-medium text-neutral-800"
                >
                  รหัสผ่าน
                </label>
                {mode === 'signin' && (
                  <button
                    type="button"
                    onClick={() => void handleForgotPassword()}
                    disabled={isBusy}
                    className="text-xs font-medium text-[#2563EB] hover:text-[#1D4ED8] cursor-pointer disabled:opacity-50"
                  >
                    {resetting ? 'กำลังส่งอีเมล...' : 'ลืมรหัสผ่าน?'}
                  </button>
                )}
              </div>
              <div className="relative">
                <input
                  id="auth-password"
                  type={showPassword ? 'text' : 'password'}
                  autoComplete={mode === 'signin' ? 'current-password' : 'new-password'}
                  required
                  minLength={6}
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder="อย่างน้อย 6 ตัวอักษร"
                  className="w-full pl-3.5 pr-10 py-2.5 text-sm bg-white border border-neutral-300 rounded-lg text-neutral-900 placeholder:text-neutral-400 focus:border-[#2563EB] focus:ring-2 focus:ring-[#2563EB]/15 focus:outline-none transition-colors"
                />
                <button
                  type="button"
                  onClick={() => setShowPassword((prev) => !prev)}
                  aria-label={showPassword ? 'ซ่อนรหัสผ่าน' : 'แสดงรหัสผ่าน'}
                  className="absolute right-2.5 top-1/2 -translate-y-1/2 p-1 text-neutral-400 hover:text-neutral-700 cursor-pointer"
                >
                  {showPassword ? (
                    <EyeOff className="w-4 h-4" />
                  ) : (
                    <Eye className="w-4 h-4" />
                  )}
                </button>
              </div>
            </div>

            {mode === 'signup' && (
              <div>
                <label
                  htmlFor="auth-confirm-password"
                  className="block text-sm font-medium text-neutral-800 mb-1.5"
                >
                  ยืนยันรหัสผ่าน
                </label>
                <input
                  id="auth-confirm-password"
                  type={showPassword ? 'text' : 'password'}
                  autoComplete="new-password"
                  required
                  minLength={6}
                  value={confirmPassword}
                  onChange={(e) => setConfirmPassword(e.target.value)}
                  placeholder="กรอกรหัสผ่านอีกครั้ง"
                  className="w-full px-3.5 py-2.5 text-sm bg-white border border-neutral-300 rounded-lg text-neutral-900 placeholder:text-neutral-400 focus:border-[#2563EB] focus:ring-2 focus:ring-[#2563EB]/15 focus:outline-none transition-colors"
                />
              </div>
            )}

            <button
              type="submit"
              disabled={isBusy}
              className="w-full inline-flex items-center justify-center gap-2 px-6 py-3 text-sm font-medium text-white bg-[#2563EB] hover:bg-[#1D4ED8] disabled:bg-[#2563EB]/60 rounded-lg transition-colors cursor-pointer min-h-[46px] focus-visible:ring-2 focus-visible:ring-[#2563EB] focus-visible:ring-offset-2"
            >
              <span>
                {submitting
                  ? mode === 'signin'
                    ? 'กำลังเข้าสู่ระบบ...'
                    : 'กำลังสร้างบัญชี...'
                  : mode === 'signin'
                  ? 'เข้าสู่ระบบ'
                  : 'สร้างบัญชีใหม่'}
              </span>
              {!submitting && <ArrowRight className="w-4 h-4 shrink-0" />}
            </button>
          </form>

          {/* Divider */}
          <div className="my-5 flex items-center gap-3 text-xs text-neutral-400">
            <span className="h-px flex-1 bg-neutral-200" aria-hidden="true" />
            <span>หรือ</span>
            <span className="h-px flex-1 bg-neutral-200" aria-hidden="true" />
          </div>

          <button
            type="button"
            onClick={() => void handleGoogleLogin()}
            disabled={isBusy}
            className="w-full inline-flex items-center justify-center gap-2.5 px-5 py-2.5 text-sm font-medium text-neutral-800 bg-white border border-neutral-300 hover:bg-neutral-50 disabled:opacity-60 rounded-lg transition-colors cursor-pointer min-h-[44px]"
          >
            <svg
              aria-hidden="true"
              className="w-4 h-4 shrink-0"
              viewBox="0 0 24 24"
            >
              <path
                fill="#4285F4"
                d="M23.745 12.27c0-.7-.06-1.4-.19-2.07H12v4.51h6.6c-.29 1.52-1.14 2.82-2.4 3.68v3.05h3.88c2.27-2.09 3.665-5.17 3.665-9.17z"
              />
              <path
                fill="#34A853"
                d="M12 24c3.3 0 6.08-1.09 8.1-2.96l-3.88-3.05c-1.1.74-2.51 1.18-4.22 1.18-3.24 0-5.99-2.19-6.97-5.13H1.02v3.14C3.05 21.2 7.21 24 12 24z"
              />
              <path
                fill="#FBBC05"
                d="M5.03 14.04A7.2 7.2 0 0 1 4.65 12c0-.71.13-1.4.38-2.04V6.82H1.02A11.98 11.98 0 0 0 0 12c0 1.94.46 3.77 1.02 5.18l4.01-3.14z"
              />
              <path
                fill="#EA4335"
                d="M12 4.83c1.8 0 3.41.62 4.68 1.83l3.51-3.51C18.07 1.19 15.3 0 12 0 7.21 0 3.05 2.8 1.02 6.82l4.01 3.14c.98-2.94 3.73-5.13 6.97-5.13z"
              />
            </svg>
            <span>
              {googleLoading ? 'กำลังเชื่อมต่อ Google...' : 'ดำเนินการต่อด้วย Google'}
            </span>
          </button>

          <div className="mt-8 pt-6 border-t border-neutral-100 grid grid-cols-3 gap-3 text-xs text-neutral-500">
            <div className="flex flex-col gap-1">
              <CalendarClock className="w-4 h-4 text-neutral-400" />
              <span>นับถอยหลังส่ง</span>
            </div>
            <div className="flex flex-col gap-1">
              <Bell className="w-4 h-4 text-neutral-400" />
              <span>แจ้งเตือนล่วงหน้า</span>
            </div>
            <div className="flex flex-col gap-1">
              <Lock className="w-4 h-4 text-neutral-400" />
              <span>แยกข้อมูลส่วนตัว</span>
            </div>
          </div>
        </div>

        <p className="text-xs text-neutral-400">
          ข้อมูลการบ้านและไฟล์แนบของคุณถูกแยกและเข้าถึงได้เฉพาะบัญชีของคุณเท่านั้น
        </p>
      </div>
    </div>
  );
}
