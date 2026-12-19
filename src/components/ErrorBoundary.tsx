import { Component, type ErrorInfo, type ReactNode } from 'react';
import { AlertCircle, RotateCcw } from 'lucide-react';

interface Props {
  children: ReactNode;
}

interface State {
  hasError: boolean;
  message: string;
}

export class ErrorBoundary extends Component<Props, State> {
  state: State = {
    hasError: false,
    message: '',
  };

  static getDerivedStateFromError(error: Error): State {
    let readable = 'เกิดข้อผิดพลาดในการเชื่อมต่อระบบ กรุณาลองรีเฟรชหน้าเว็บ';
    try {
      const parsed = JSON.parse(error.message) as { error?: string };
      if (parsed.error && parsed.error.includes('Quota exceeded')) {
        readable = 'ใช้งานเกินโควตาฐานข้อมูลรายวันชั่วคราว กรุณาลองใหม่อีกครั้งในวันถัดไป';
      } else if (parsed.error && parsed.error.includes('permission')) {
        readable = 'ไม่มีสิทธิ์เข้าถึงข้อมูลนี้ กรุณาเข้าสู่ระบบด้วยบัญชีที่เป็นเจ้าของข้อมูล';
      }
    } catch {
      // Non-JSON error message
    }
    return { hasError: true, message: readable };
  }

  componentDidCatch(error: Error, info: ErrorInfo): void {
    console.error('Uncaught application error:', error, info);
  }

  render(): ReactNode {
    if (this.state.hasError) {
      return (
        <div className="min-h-screen bg-[#F8F9FA] flex items-center justify-center p-6">
          <div className="w-full max-w-md bg-white border border-neutral-200 rounded-xl p-8 text-center">
            <div className="mx-auto mb-4 w-11 h-11 rounded-full bg-red-50 flex items-center justify-center text-red-600">
              <AlertCircle className="w-5 h-5" />
            </div>
            <h1 className="text-lg font-semibold text-neutral-900 mb-2">
              ระบบขัดข้องชั่วคราว
            </h1>
            <p className="text-sm text-neutral-600 leading-relaxed mb-6">
              {this.state.message}
            </p>
            <button
              type="button"
              onClick={() => window.location.reload()}
              className="inline-flex items-center justify-center gap-2 px-5 py-2.5 text-sm font-medium text-white bg-[#2563EB] hover:bg-[#1D4ED8] rounded-lg transition-colors cursor-pointer"
            >
              <RotateCcw className="w-4 h-4" />
              <span>โหลดหน้าใหม่</span>
            </button>
          </div>
        </div>
      );
    }

    return this.props.children;
  }
}
