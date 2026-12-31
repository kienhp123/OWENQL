import React, { useEffect, useState } from 'react';
import { Bell, CalendarClock, Send, X } from 'lucide-react';
import {
  AccountingTask,
  AuthUser,
  ClientCompany,
  Member,
  PersonalTelegramPrefs,
  TelegramSettings,
  WeeklyPlan,
} from '../types';
import {
  isValidTelegramChatIdInput,
  sendPersonalWeeklyDigestNow,
} from '../services/telegramService';
import { getTodayStr } from '../utils/accounting';

interface PersonalSettingsModalProps {
  currentUser: AuthUser;
  member: Member | null;
  prefs: PersonalTelegramPrefs;
  telegramSettings: TelegramSettings;
  weekKey: string;
  clients: ClientCompany[];
  tasks: AccountingTask[];
  members: Member[];
  plans: WeeklyPlan[];
  onClose: () => void;
  onSave: (
    payload: Omit<PersonalTelegramPrefs, 'id' | 'email' | 'updatedAt'>
  ) => Promise<void>;
}

const WEEKDAY_OPTIONS = [
  { value: 1, label: 'Thứ 2' },
  { value: 2, label: 'Thứ 3' },
  { value: 3, label: 'Thứ 4' },
  { value: 4, label: 'Thứ 5' },
  { value: 5, label: 'Thứ 6' },
  { value: 6, label: 'Thứ 7' },
  { value: 0, label: 'Chủ nhật' },
];

const HOUR_OPTIONS = Array.from({ length: 17 }, (_, i) => i + 6); // 06:00 -> 22:00

export const PersonalSettingsModal: React.FC<PersonalSettingsModalProps> = ({
  currentUser,
  member,
  prefs,
  telegramSettings,
  weekKey,
  clients,
  tasks,
  members,
  plans,
  onClose,
  onSave,
}) => {
  const [chatId, setChatId] = useState(prefs.telegramChatId || member?.telegramChatId || '');
  const [sendWeeklyPlan, setSendWeeklyPlan] = useState(prefs.sendWeeklyPlan);
  const [sendWeeklyReport, setSendWeeklyReport] = useState(prefs.sendWeeklyReport);
  const [includeFirmSummary, setIncludeFirmSummary] = useState(prefs.includeFirmSummary);
  const [muteSelfActions, setMuteSelfActions] = useState(prefs.muteSelfActions);
  const [planDay, setPlanDay] = useState(prefs.planDay);
  const [planHour, setPlanHour] = useState(prefs.planHour);
  const [reportDay, setReportDay] = useState(prefs.reportDay);
  const [reportHour, setReportHour] = useState(prefs.reportHour);

  const [saving, setSaving] = useState(false);
  const [sendingKind, setSendingKind] = useState<'plan' | 'report' | null>(null);
  const [notice, setNotice] = useState<{ msg: string; kind: 'ok' | 'err' } | null>(null);

  useEffect(() => {
    setChatId(prefs.telegramChatId || member?.telegramChatId || '');
    setSendWeeklyPlan(prefs.sendWeeklyPlan);
    setSendWeeklyReport(prefs.sendWeeklyReport);
    setIncludeFirmSummary(prefs.includeFirmSummary);
    setMuteSelfActions(prefs.muteSelfActions);
    setPlanDay(prefs.planDay);
    setPlanHour(prefs.planHour);
    setReportDay(prefs.reportDay);
    setReportHour(prefs.reportHour);
  }, [prefs, member?.telegramChatId]);

  const isAdmin = currentUser.role === 'admin';
  const relayConfigured = Boolean(
    telegramSettings.enabled && /^https:\/\/[^\s]+$/i.test(telegramSettings.webhookUrl.trim())
  );

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const cleanChatId = chatId.replace(/\s+/g, '');
    if (!isValidTelegramChatIdInput(cleanChatId)) {
      setNotice({
        msg: 'Telegram Chat ID chỉ được chứa chữ số (có thể bắt đầu bằng dấu - nếu là nhóm).',
        kind: 'err',
      });
      return;
    }
    if ((sendWeeklyPlan || sendWeeklyReport) && !cleanChatId) {
      setNotice({
        msg: 'Vui lòng nhập Telegram Chat ID của bạn trước khi bật gửi tự động hàng tuần.',
        kind: 'err',
      });
      return;
    }
    setNotice(null);
    setSaving(true);
    try {
      await onSave({
        telegramChatId: cleanChatId,
        sendWeeklyPlan,
        sendWeeklyReport,
        includeFirmSummary,
        muteSelfActions,
        planDay,
        planHour,
        reportDay,
        reportHour,
      });
      setNotice({ msg: 'Đã lưu cài đặt cá nhân & lịch gửi Telegram.', kind: 'ok' });
    } catch (err) {
      setNotice({
        msg: err instanceof Error ? err.message : 'Không thể lưu cài đặt cá nhân.',
        kind: 'err',
      });
    } finally {
      setSaving(false);
    }
  };

  const handleSendPreview = async (kind: 'plan' | 'report') => {
    setNotice(null);
    setSendingKind(kind);
    try {
      await sendPersonalWeeklyDigestNow({
        kind,
        settings: telegramSettings,
        actor: currentUser,
        targetChatId: chatId.replace(/\s+/g, ''),
        includeFirmSummary,
        weekKey,
        todayStr: getTodayStr(),
        clients,
        tasks,
        members,
        plans,
      });
      setNotice({
        msg:
          kind === 'plan'
            ? `Đã gửi Kế hoạch tuần ${weekKey} tới Telegram của bạn!`
            : `Đã gửi Báo cáo tuần ${weekKey} tới Telegram của bạn!`,
        kind: 'ok',
      });
    } catch (err) {
      setNotice({
        msg: err instanceof Error ? err.message : 'Không thể gửi tin nhắn Telegram.',
        kind: 'err',
      });
    } finally {
      setSendingKind(null);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-3 sm:p-4 backdrop-blur-[1px]">
      <div className="w-full max-w-xl rounded-2xl border border-slate-200 bg-white shadow-xl overflow-hidden max-h-[92vh] flex flex-col">
        <div className="flex items-center justify-between border-b border-slate-100 px-5 py-4 shrink-0">
          <div className="flex items-center gap-2.5 min-w-0">
            <CalendarClock className="h-4.5 w-4.5 text-blue-700 shrink-0" />
            <div className="min-w-0">
              <h2 className="text-base font-semibold text-slate-900 truncate">
                Cài đặt tài khoản cá nhân &amp; Báo cáo tuần
              </h2>
              <p className="text-xs text-slate-500 truncate">
                {currentUser.name} · {currentUser.email}
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-100 hover:text-slate-700 cursor-pointer"
            aria-label="Đóng"
          >
            <X className="h-4.5 w-4.5" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="overflow-y-auto p-5 space-y-5">
          {!relayConfigured && (
            <div className="rounded-lg border border-amber-200 bg-amber-50 px-3.5 py-2.5 text-xs text-amber-900">
              Hệ thống chưa bật Webhook Telegram (Quản trị viên cấu hình tại mục <strong>Tài khoản</strong>). Bạn vẫn có thể lưu sẵn Chat ID và lịch gửi tại đây.
            </div>
          )}

          {/* Telegram Chat ID */}
          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1">
              Telegram Chat ID cá nhân của bạn
            </label>
            <input
              type="text"
              value={chatId}
              onChange={(e) => setChatId(e.target.value)}
              placeholder="VD: 123456789"
              maxLength={40}
              className="h-10 sm:h-9 w-full rounded-lg border border-slate-200 px-3 font-mono text-sm text-slate-900 focus:border-blue-600 focus:outline-none"
            />
            <p className="mt-1 text-[11px] text-slate-500">
              Nhắn <span className="font-mono">/start</span> cho bot công ty, sau đó dùng{' '}
              <span className="font-mono">@userinfobot</span> để lấy dãy số Chat ID.
            </p>
          </div>

          {/* Weekly Plan Schedule */}
          <div className="rounded-xl border border-slate-200 bg-slate-50/50 p-4 space-y-3">
            <label className="flex items-start gap-2.5 cursor-pointer">
              <input
                type="checkbox"
                checked={sendWeeklyPlan}
                onChange={(e) => setSendWeeklyPlan(e.target.checked)}
                className="mt-0.5 h-4 w-4 rounded border-slate-300 text-blue-700 focus:ring-blue-600"
              />
              <div>
                <p className="text-sm font-semibold text-slate-900">
                  Tự động gửi Kế hoạch tuần (đầu tuần)
                </p>
                <p className="text-xs text-slate-500">
                  Gồm chỉ đạo chung, kế hoạch tuần cá nhân và danh sách việc quá hạn / đến hạn trong tuần.
                </p>
              </div>
            </label>
            {sendWeeklyPlan && (
              <div className="grid grid-cols-2 gap-3 pl-6">
                <div>
                  <label className="block text-[11px] font-medium text-slate-600 mb-1">
                    Ngày gửi (giờ VN)
                  </label>
                  <select
                    value={planDay}
                    onChange={(e) => setPlanDay(Number(e.target.value))}
                    className="h-10 sm:h-9 w-full rounded-lg border border-slate-200 bg-white px-2.5 text-xs font-medium text-slate-800"
                  >
                    {WEEKDAY_OPTIONS.map((d) => (
                      <option key={d.value} value={d.value}>
                        {d.label}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block text-[11px] font-medium text-slate-600 mb-1">
                    Khung giờ gửi
                  </label>
                  <select
                    value={planHour}
                    onChange={(e) => setPlanHour(Number(e.target.value))}
                    className="h-10 sm:h-9 w-full rounded-lg border border-slate-200 bg-white px-2.5 font-mono text-xs font-medium text-slate-800"
                  >
                    {HOUR_OPTIONS.map((h) => (
                      <option key={h} value={h}>
                        {String(h).padStart(2, '0')}:00
                      </option>
                    ))}
                  </select>
                </div>
              </div>
            )}
          </div>

          {/* Weekly Report Schedule */}
          <div className="rounded-xl border border-slate-200 bg-slate-50/50 p-4 space-y-3">
            <label className="flex items-start gap-2.5 cursor-pointer">
              <input
                type="checkbox"
                checked={sendWeeklyReport}
                onChange={(e) => setSendWeeklyReport(e.target.checked)}
                className="mt-0.5 h-4 w-4 rounded border-slate-300 text-blue-700 focus:ring-blue-600"
              />
              <div>
                <p className="text-sm font-semibold text-slate-900">
                  Tự động gửi Báo cáo tổng kết tuần (cuối tuần)
                </p>
                <p className="text-xs text-slate-500">
                  Tổng hợp số việc đã hoàn thành trong tuần, việc còn tồn / quá hạn / chờ khách hàng.
                </p>
              </div>
            </label>
            {sendWeeklyReport && (
              <div className="grid grid-cols-2 gap-3 pl-6">
                <div>
                  <label className="block text-[11px] font-medium text-slate-600 mb-1">
                    Ngày gửi (giờ VN)
                  </label>
                  <select
                    value={reportDay}
                    onChange={(e) => setReportDay(Number(e.target.value))}
                    className="h-10 sm:h-9 w-full rounded-lg border border-slate-200 bg-white px-2.5 text-xs font-medium text-slate-800"
                  >
                    {WEEKDAY_OPTIONS.map((d) => (
                      <option key={d.value} value={d.value}>
                        {d.label}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block text-[11px] font-medium text-slate-600 mb-1">
                    Khung giờ gửi
                  </label>
                  <select
                    value={reportHour}
                    onChange={(e) => setReportHour(Number(e.target.value))}
                    className="h-10 sm:h-9 w-full rounded-lg border border-slate-200 bg-white px-2.5 font-mono text-xs font-medium text-slate-800"
                  >
                    {HOUR_OPTIONS.map((h) => (
                      <option key={h} value={h}>
                        {String(h).padStart(2, '0')}:00
                      </option>
                    ))}
                  </select>
                </div>
              </div>
            )}
          </div>

          {/* Admin-only extra options */}
          {isAdmin && (
            <div className="rounded-xl border border-slate-200 p-4 space-y-2.5">
              <div className="flex items-center gap-2 text-xs font-semibold text-slate-800">
                <Bell className="h-3.5 w-3.5 text-blue-700" />
                Tùy chọn nâng cao (Quản trị viên)
              </div>
              <label className="flex items-center gap-2 text-xs text-slate-700 cursor-pointer">
                <input
                  type="checkbox"
                  checked={includeFirmSummary}
                  onChange={(e) => setIncludeFirmSummary(e.target.checked)}
                  className="h-4 w-4 rounded border-slate-300 text-blue-700 focus:ring-blue-600"
                />
                Kèm tổng hợp toàn công ty &amp; quá hạn theo từng nhân sự trong báo cáo tuần
              </label>
              <label className="flex items-center gap-2 text-xs text-slate-700 cursor-pointer">
                <input
                  type="checkbox"
                  checked={muteSelfActions}
                  onChange={(e) => setMuteSelfActions(e.target.checked)}
                  className="h-4 w-4 rounded border-slate-300 text-blue-700 focus:ring-blue-600"
                />
                Không gửi tin nhắn về Chat ID này khi chính tôi thực hiện thay đổi (vẫn báo Admin khác)
              </label>
            </div>
          )}

          {notice && (
            <p
              className={`rounded-lg border px-3 py-2 text-xs font-medium ${
                notice.kind === 'err'
                  ? 'border-red-200 bg-red-50 text-red-700'
                  : 'border-emerald-200 bg-emerald-50 text-emerald-700'
              }`}
            >
              {notice.msg}
            </p>
          )}

          {/* Instant Send Preview + Save */}
          <div className="flex flex-col gap-2.5 border-t border-slate-100 pt-4">
            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                disabled={!relayConfigured || sendingKind !== null}
                onClick={() => handleSendPreview('plan')}
                className="inline-flex h-9 items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 text-xs font-semibold text-slate-700 hover:bg-slate-50 disabled:opacity-50 cursor-pointer"
              >
                <Send className="h-3.5 w-3.5" />
                {sendingKind === 'plan' ? 'Đang gửi...' : 'Gửi kế hoạch tuần ngay'}
              </button>
              <button
                type="button"
                disabled={!relayConfigured || sendingKind !== null}
                onClick={() => handleSendPreview('report')}
                className="inline-flex h-9 items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 text-xs font-semibold text-slate-700 hover:bg-slate-50 disabled:opacity-50 cursor-pointer"
              >
                <Send className="h-3.5 w-3.5" />
                {sendingKind === 'report' ? 'Đang gửi...' : 'Gửi báo cáo tuần ngay'}
              </button>
            </div>

            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={onClose}
                className="h-10 sm:h-9 rounded-lg border border-slate-200 px-4 text-xs font-semibold text-slate-700 hover:bg-slate-50 cursor-pointer"
              >
                Đóng
              </button>
              <button
                type="submit"
                disabled={saving}
                className="h-10 sm:h-9 rounded-lg bg-blue-700 px-4 text-xs font-semibold text-white hover:bg-blue-800 disabled:opacity-60 cursor-pointer"
              >
                {saving ? 'Đang lưu...' : 'Lưu cài đặt cá nhân'}
              </button>
            </div>
          </div>
        </form>
      </div>
    </div>
  );
};
