import React from 'react';
import { CalendarCheck2, FileSpreadsheet, Landmark, ShieldCheck } from 'lucide-react';

interface AuthGateProps {
  loading: boolean;
  error: string | null;
  onSignIn: () => void;
}

export const AuthGate: React.FC<AuthGateProps> = ({ loading, error, onSignIn }) => {
  return (
    <div className="min-h-screen bg-slate-50 flex flex-col lg:flex-row">
      {/* Left Narrative Column */}
      <div className="flex flex-1 flex-col justify-between bg-slate-900 px-8 py-12 text-white lg:px-16 lg:py-16">
        <div className="flex items-center gap-3">
          <div className="flex items-center justify-center rounded-lg bg-white px-2.5 py-1.5 shadow-sm">
            <img
              src={`${import.meta.env.BASE_URL}assets/aistudio/logo_owen_141586aa.png`}
              alt="OWEN Ltd."
              className="h-8 w-auto object-contain"
            />
          </div>
          <span className="text-lg font-semibold tracking-tight whitespace-nowrap text-white">
            OWEN Ltd.
          </span>
        </div>

        <div className="my-12 max-w-xl">
          <h1
            className="text-3xl font-semibold leading-tight tracking-tight text-white lg:text-4xl"
            style={{ textWrap: 'balance' }}
          >
            Quản lý khách hàng, lịch trình kế toán và nghĩa vụ thuế trên một nền tảng thống nhất.
          </h1>
          <p className="mt-5 text-base leading-relaxed text-slate-300">
            Theo dõi hợp đồng, hóa đơn dịch vụ, tự động tạo hạn chót theo tháng T và T+1, kiểm soát
            cờ Chờ khách và số liệu thuế GTGT, TNCN, TNDN của từng doanh nghiệp.
          </p>

          <div className="mt-10 grid grid-cols-1 gap-6 sm:grid-cols-2 border-t border-slate-800 pt-8">
            <div className="flex items-start gap-3">
              <CalendarCheck2 className="h-5 w-5 text-blue-400 shrink-0 mt-0.5" />
              <div>
                <p className="text-sm font-semibold text-white">7 đầu việc mẫu theo chu kỳ</p>
                <p className="mt-1 text-xs leading-relaxed text-slate-400">
                  Tự tính hạn ngày 28/29 tháng 2 và tắt tờ khai quý ngoài T1, T4, T7, T10.
                </p>
              </div>
            </div>
            <div className="flex items-start gap-3">
              <Landmark className="h-5 w-5 text-blue-400 shrink-0 mt-0.5" />
              <div>
                <p className="text-sm font-semibold text-white">Theo dõi thuế GTGT · TNCN · TNDN</p>
                <p className="mt-1 text-xs leading-relaxed text-slate-400">
                  Đối chiếu số tạm nộp, đã nộp và chênh lệch còn phải nộp theo từng công ty.
                </p>
              </div>
            </div>
            <div className="flex items-start gap-3">
              <FileSpreadsheet className="h-5 w-5 text-blue-400 shrink-0 mt-0.5" />
              <div>
                <p className="text-sm font-semibold text-white">Hợp đồng &amp; Hóa đơn dịch vụ</p>
                <p className="mt-1 text-xs leading-relaxed text-slate-400">
                  Nhắc hạn tái ký, kiểm soát hóa đơn đã thu, chờ thanh toán và quá hạn.
                </p>
              </div>
            </div>
            <div className="flex items-start gap-3">
              <ShieldCheck className="h-5 w-5 text-blue-400 shrink-0 mt-0.5" />
              <div>
                <p className="text-sm font-semibold text-white">Phân quyền dữ liệu an toàn</p>
                <p className="mt-1 text-xs leading-relaxed text-slate-400">
                  Lưu trữ đám mây đồng bộ thời gian thực với phân quyền Quản trị, Kế toán, Xem.
                </p>
              </div>
            </div>
          </div>
        </div>

        <p className="text-xs text-slate-400">
          Không gian làm việc nội bộ dành cho doanh nghiệp dịch vụ kế toán &amp; tư vấn thuế.
        </p>
      </div>

      {/* Right Sign-In Panel */}
      <div className="flex w-full items-center justify-center px-6 py-12 lg:w-[480px] lg:px-12 bg-white border-t lg:border-t-0 lg:border-l border-slate-200">
        <div className="w-full max-w-sm">
          <h2 className="text-2xl font-semibold tracking-tight text-slate-900">
            Đăng nhập hệ thống
          </h2>
          <p className="mt-2 text-sm text-slate-600">
            Sử dụng tài khoản Google công ty để truy cập dữ liệu khách hàng và lịch làm việc.
          </p>

          {error && (
            <div className="mt-5 rounded-lg border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700">
              {error}
            </div>
          )}

          <button
            type="button"
            disabled={loading}
            onClick={onSignIn}
            className="mt-7 flex w-full items-center justify-center gap-3 rounded-lg border border-slate-300 bg-white px-4 py-3 text-sm font-semibold text-slate-900 hover:bg-slate-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-600 disabled:opacity-60 transition-colors cursor-pointer"
          >
            <svg className="h-5 w-5" viewBox="0 0 24 24" aria-hidden="true">
              <path
                fill="#4285F4"
                d="M23.49 12.27c0-.79-.07-1.54-.19-2.27H12v4.51h6.47c-.29 1.48-1.14 2.73-2.4 3.58v3h3.86c2.26-2.09 3.56-5.17 3.56-8.82z"
              />
              <path
                fill="#34A853"
                d="M12 24c3.24 0 5.95-1.08 7.93-2.91l-3.86-3c-1.08.72-2.45 1.16-4.07 1.16-3.13 0-5.78-2.11-6.73-4.96H1.29v3.09C3.26 21.3 7.31 24 12 24z"
              />
              <path
                fill="#FBBC05"
                d="M5.27 14.29c-.25-.72-.38-1.49-.38-2.29s.14-1.57.38-2.29V6.62H1.29C.47 8.24 0 10.06 0 12s.47 3.76 1.29 5.38l3.98-3.09z"
              />
              <path
                fill="#EA4335"
                d="M12 4.75c1.77 0 3.35.61 4.6 1.8l3.42-3.42C17.95 1.19 15.24 0 12 0 7.31 0 3.26 2.7 1.29 6.62l3.98 3.09c.95-2.85 3.6-4.96 6.73-4.96z"
              />
            </svg>
            {loading ? 'Đang xác thực...' : 'Tiếp tục với Google'}
          </button>

          <p className="mt-6 text-xs leading-relaxed text-slate-500">
            Tài khoản mới đăng nhập sẽ mặc định có quyền Xem cho đến khi Quản trị viên cấp quyền
            Kế toán hoặc Quản trị trong mục Tài khoản.
          </p>
        </div>
      </div>
    </div>
  );
};
