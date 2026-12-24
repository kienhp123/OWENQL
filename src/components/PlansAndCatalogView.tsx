import React, { useEffect, useState } from 'react';
import { ChevronLeft, ChevronRight, Plus, RotateCcw, Save } from 'lucide-react';
import {
  AuthUser,
  Member,
  TaskTemplate,
  WeeklyPlan,
  WeeklyPlanScope,
} from '../types';
import {
  DEFAULT_ACCOUNTING_TEMPLATES,
  formatWeekRange,
  getQuarterlySchedulePreview,
  getTaskRuleHint,
  QUARTERLY_ACTIVE_MONTHS,
  shiftISOWeek,
} from '../utils/accounting';

interface PlansViewProps {
  scope: WeeklyPlanScope;
  weekKey: string;
  onChangeWeek: (w: string) => void;
  currentUser: AuthUser;
  members: Member[];
  plans: WeeklyPlan[];
  onSavePlan: (payload: {
    scope: WeeklyPlanScope;
    weekKey: string;
    memberId: string;
    ownerEmail: string;
    focus: string;
    goals: string;
    blockers: string;
  }) => Promise<void>;
}

export const PlansView: React.FC<PlansViewProps> = ({
  scope,
  weekKey,
  onChangeWeek,
  currentUser,
  members,
  plans,
  onSavePlan,
}) => {
  const myMember = members.find(
    (m) => m.email.toLowerCase() === currentUser.email.toLowerCase()
  );
  const [selectedMemberId, setSelectedMemberId] = useState(
    myMember?.id || members[0]?.id || 'self'
  );
  const [focus, setFocus] = useState('');
  const [goals, setGoals] = useState('');
  const [blockers, setBlockers] = useState('');
  const [saving, setSaving] = useState(false);
  const [savedNotice, setSavedNotice] = useState(false);

  const activeMember = members.find((m) => m.id === selectedMemberId);
  const effectiveOwnerEmail =
    scope === 'general' ? '' : activeMember?.email || currentUser.email;

  const currentPlan = plans.find(
    (p) =>
      p.scope === scope &&
      p.weekKey === weekKey &&
      (scope === 'general' ||
        p.memberId === selectedMemberId ||
        p.ownerEmail.toLowerCase() === currentUser.email.toLowerCase())
  );

  useEffect(() => {
    setFocus(currentPlan?.focus || '');
    setGoals(currentPlan?.goals || '');
    setBlockers(currentPlan?.blockers || '');
    setSavedNotice(false);
  }, [currentPlan?.id, weekKey, scope, selectedMemberId]);

  const canEdit =
    currentUser.role === 'admin' ||
    (currentUser.role === 'member' &&
      (scope === 'general' ||
        effectiveOwnerEmail.toLowerCase() === currentUser.email.toLowerCase()));

  const handleSave = async () => {
    setSaving(true);
    try {
      await onSavePlan({
        scope,
        weekKey,
        memberId: scope === 'general' ? '' : selectedMemberId,
        ownerEmail: effectiveOwnerEmail,
        focus,
        goals,
        blockers,
      });
      setSavedNotice(true);
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="space-y-5 max-w-4xl">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight text-slate-900">
            {scope === 'general' ? 'Kế hoạch chung toàn phòng' : 'Kế hoạch cá nhân'}
          </h1>
          <p className="mt-1 text-sm text-slate-500">
            {formatWeekRange(weekKey)}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {scope === 'member' && currentUser.role === 'admin' && members.length > 0 && (
            <select
              value={selectedMemberId}
              onChange={(e) => setSelectedMemberId(e.target.value)}
              className="h-9 rounded-lg border border-slate-200 bg-white px-3 text-xs font-medium text-slate-700"
            >
              {members.map((m) => (
                <option key={m.id} value={m.id}>
                  {m.name}
                </option>
              ))}
            </select>
          )}
          <div className="inline-flex h-9 items-center rounded-lg border border-slate-200 bg-white">
            <button
              type="button"
              onClick={() => onChangeWeek(shiftISOWeek(weekKey, -1))}
              className="flex h-full w-8 items-center justify-center text-slate-500 hover:bg-slate-50 rounded-l-lg cursor-pointer"
            >
              <ChevronLeft className="h-4 w-4" />
            </button>
            <span className="px-3 font-mono text-xs font-semibold text-slate-900 border-x border-slate-100">
              {weekKey}
            </span>
            <button
              type="button"
              onClick={() => onChangeWeek(shiftISOWeek(weekKey, 1))}
              className="flex h-full w-8 items-center justify-center text-slate-500 hover:bg-slate-50 rounded-r-lg cursor-pointer"
            >
              <ChevronRight className="h-4 w-4" />
            </button>
          </div>
        </div>
      </div>

      <div className="rounded-xl border border-slate-200 bg-white p-6 space-y-5">
        <div>
          <label className="block text-sm font-semibold text-slate-900 mb-1.5">
            Trọng tâm tuần này
          </label>
          <textarea
            rows={3}
            disabled={!canEdit}
            value={focus}
            onChange={(e) => setFocus(e.target.value)}
            placeholder="Ví dụ: Đôn đốc chứng từ các công ty khai tháng, chốt bảng lương và sao kê ngân hàng trước ngày 10..."
            className="w-full rounded-lg border border-slate-200 bg-white px-3.5 py-2.5 text-sm text-slate-900 placeholder:text-slate-400 focus:border-blue-600 focus:outline-none disabled:bg-slate-50"
          />
        </div>

        <div>
          <label className="block text-sm font-semibold text-slate-900 mb-1.5">
            Mục tiêu hoàn thành (KPI tuần)
          </label>
          <textarea
            rows={3}
            disabled={!canEdit}
            value={goals}
            onChange={(e) => setGoals(e.target.value)}
            placeholder="Ví dụ: Hoàn thành nộp báo cáo tháng cho 100% DN khai tháng, gửi số thuế tạm nộp báo giám đốc..."
            className="w-full rounded-lg border border-slate-200 bg-white px-3.5 py-2.5 text-sm text-slate-900 placeholder:text-slate-400 focus:border-blue-600 focus:outline-none disabled:bg-slate-50"
          />
        </div>

        <div>
          <label className="block text-sm font-semibold text-slate-900 mb-1.5">
            Vướng mắc &amp; Đề xuất (Chờ khách / Rủi ro trễ hạn)
          </label>
          <textarea
            rows={3}
            disabled={!canEdit}
            value={blockers}
            onChange={(e) => setBlockers(e.target.value)}
            placeholder="Ghi chú các doanh nghiệp chưa gửi sao kê, thiếu hóa đơn đầu vào, cần kế toán trưởng hỗ trợ..."
            className="w-full rounded-lg border border-slate-200 bg-white px-3.5 py-2.5 text-sm text-slate-900 placeholder:text-slate-400 focus:border-blue-600 focus:outline-none disabled:bg-slate-50"
          />
        </div>

        {canEdit && (
          <div className="flex items-center justify-between pt-2 border-t border-slate-100">
            <span className="text-xs text-emerald-700 font-medium">
              {savedNotice ? 'Đã lưu kế hoạch lên hệ thống.' : ''}
            </span>
            <button
              type="button"
              disabled={saving}
              onClick={handleSave}
              className="inline-flex items-center gap-1.5 rounded-lg bg-blue-700 px-4 py-2 text-xs font-semibold text-white hover:bg-blue-800 disabled:opacity-60 cursor-pointer"
            >
              <Save className="h-3.5 w-3.5" />
              {saving ? 'Đang lưu...' : 'Lưu kế hoạch'}
            </button>
          </div>
        )}
      </div>
    </div>
  );
};

interface CatalogViewProps {
  periodKey: string;
  userRole: AuthUser['role'];
  templates: TaskTemplate[];
  onAddTemplate: () => void;
  onEditTemplate: (tpl: TaskTemplate) => void;
  onResetDefaults: () => void;
}

export const CatalogView: React.FC<CatalogViewProps> = ({
  periodKey,
  userRole,
  templates,
  onAddTemplate,
  onEditTemplate,
  onResetDefaults,
}) => {
  const isAdmin = userRole === 'admin';
  const rows =
    templates.length > 0
      ? templates
      : DEFAULT_ACCOUNTING_TEMPLATES.map((t, idx) => ({
          ...t,
          id: `preview_${idx + 1}`,
          createdBy: '',
          createdAt: '',
          updatedAt: '',
        }));

  return (
    <div className="space-y-5">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight text-slate-900">
            Danh mục mẫu việc chuẩn
          </h1>
          <p className="mt-1 text-sm text-slate-500">
            Cấu hình chu kỳ, hạn chót chuẩn (tháng T / T+1) và phụ thuộc cho mọi doanh nghiệp khách hàng
          </p>
        </div>
        {isAdmin && (
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={onResetDefaults}
              className="inline-flex h-9 items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 text-xs font-semibold text-slate-700 hover:bg-slate-50 cursor-pointer whitespace-nowrap"
            >
              <RotateCcw className="h-3.5 w-3.5" />
              Khôi phục 7 bước chuẩn
            </button>
            <button
              type="button"
              onClick={onAddTemplate}
              className="inline-flex h-9 items-center gap-1.5 rounded-lg bg-blue-700 px-3.5 text-xs font-semibold text-white hover:bg-blue-800 cursor-pointer whitespace-nowrap"
            >
              <Plus className="h-3.5 w-3.5" />
              Thêm mẫu việc
            </button>
          </div>
        )}
      </div>

      <div className="rounded-xl border border-slate-200 bg-white overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-sm">
            <thead>
              <tr className="border-b border-slate-200 bg-slate-50/70 text-left text-xs font-medium text-slate-500">
                <th className="py-3 pl-5 pr-3">Đầu việc</th>
                <th className="py-3 px-3 whitespace-nowrap">Chu kỳ</th>
                <th className="py-3 px-3 whitespace-nowrap">Hạn chót chuẩn (kỳ {periodKey})</th>
                <th className="py-3 pl-3 pr-5">Điều kiện / Lưu ý</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {rows.map((tpl) => (
                <tr
                  key={tpl.id}
                  onClick={() => isAdmin && templates.length > 0 && onEditTemplate(tpl)}
                  className={isAdmin && templates.length > 0 ? 'hover:bg-slate-50 cursor-pointer' : ''}
                >
                  <td className="py-3.5 pl-5 pr-3">
                    <div className="font-semibold text-slate-900">
                      {tpl.stepOrder}. {tpl.title}
                    </div>
                    <div className="mt-0.5 font-mono text-[11px] text-slate-400">
                      {tpl.code}
                      {tpl.dependsOnSteps.length > 0
                        ? ` · Phụ thuộc bước ${tpl.dependsOnSteps.join(' + ')}`
                        : ''}
                    </div>
                  </td>
                  <td className="py-3.5 px-3 text-xs text-slate-700 whitespace-nowrap">
                    {tpl.cycleLabel}
                  </td>
                  <td className="py-3.5 px-3 font-mono text-xs text-slate-700 tabular-nums whitespace-nowrap">
                    <div>{getTaskRuleHint(tpl, periodKey)}</div>
                    {tpl.cycle === 'quarterly_only' && (
                      <div className="mt-0.5 text-[11px] text-slate-400">
                        4 kỳ:{' '}
                        {
                          getQuarterlySchedulePreview(
                            tpl.activeMonths?.length ? tpl.activeMonths : QUARTERLY_ACTIVE_MONTHS,
                            tpl.dueMonthOffset,
                            tpl.dueDay
                          ).dates.join(' · ')
                        }
                      </div>
                    )}
                  </td>
                  <td className="py-3.5 pl-3 pr-5 text-xs text-slate-600 max-w-md">
                    {tpl.notes}
                  </td>
                </tr>
              ))}
              <tr className="bg-slate-50/60">
                <td className="py-3.5 pl-5 pr-3">
                  <div className="font-semibold text-slate-900">
                    8. Thuế GTGT + TNCN + TNDN tạm nộp và đã nộp từng công ty
                  </div>
                  <div className="mt-0.5 font-mono text-[11px] text-blue-700">
                    Phân hệ Sổ Thuế chuyên biệt
                  </div>
                </td>
                <td className="py-3.5 px-3 text-xs text-slate-700 whitespace-nowrap">
                  Theo tháng / quý
                </td>
                <td className="py-3.5 px-3 text-xs text-slate-600 whitespace-nowrap">
                  Sau bước 6 (Lên tờ khai / lỗ lãi)
                </td>
                <td className="py-3.5 pl-3 pr-5 text-xs text-slate-600">
                  Theo dõi số tiền tạm nộp, đã nộp ngân sách và chênh lệch còn phải nộp trực tiếp
                  tại mục <strong>Sổ thuế</strong> và trong từng hồ sơ khách hàng.
                </td>
              </tr>
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
};
