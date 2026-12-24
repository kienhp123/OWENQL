import React, { useEffect, useMemo, useState } from 'react';
import {
  AlertTriangle,
  CalendarClock,
  ChevronLeft,
  ChevronRight,
  Download,
  Flag,
  Landmark,
  Save,
  Users,
} from 'lucide-react';
import {
  AccountingTask,
  AuthUser,
  ClientCompany,
  Contract,
  Invoice,
  Member,
  NavSection,
  TaskStatus,
  TaxRecord,
  WeeklyPlan,
  WeeklyPlanScope,
} from '../types';
import {
  computeTaxTotals,
  CONTRACT_STATUS_LABELS,
  daysUntil,
  exportToCsv,
  formatDateVN,
  formatPeriodLabel,
  formatVND,
  formatWeekRange,
  getCurrentISOWeek,
  getISOWeekStartDate,
  getMissingDependencies,
  getTodayStr,
  INVOICE_STATUS_LABELS,
  isTaskOverdue,
  pad2,
  shiftISOWeek,
  TASK_STATUS_STYLE,
  TASK_STATUSES,
} from '../utils/accounting';
import { PeriodSelector } from './PeriodSelector';

interface GeneralPlanViewProps {
  weekKey: string;
  onChangeWeek: (w: string) => void;
  periodKey: string;
  onChangePeriod: (p: string) => void;
  currentUser: AuthUser;
  members: Member[];
  clients: ClientCompany[];
  contracts: Contract[];
  invoices: Invoice[];
  tasks: AccountingTask[];
  taxRecords: TaxRecord[];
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
  onQuickStatusChange: (task: AccountingTask, status: TaskStatus) => void;
  onEditTask: (task: AccountingTask) => void;
  onNavigate: (section: NavSection, clientId?: string | null) => void;
}

function getWeekBounds(weekKey: string): { startStr: string; endStr: string } {
  const start = getISOWeekStartDate(weekKey);
  const end = new Date(start);
  end.setUTCDate(start.getUTCDate() + 6);
  const fmt = (d: Date) =>
    `${d.getUTCFullYear()}-${pad2(d.getUTCMonth() + 1)}-${pad2(d.getUTCDate())}`;
  return { startStr: fmt(start), endStr: fmt(end) };
}

export const GeneralPlanView: React.FC<GeneralPlanViewProps> = ({
  weekKey,
  onChangeWeek,
  periodKey,
  onChangePeriod,
  currentUser,
  members,
  clients,
  contracts,
  invoices,
  tasks,
  taxRecords,
  plans,
  onSavePlan,
  onQuickStatusChange,
  onEditTask,
  onNavigate,
}) => {
  const today = getTodayStr();
  const { startStr: weekStart, endStr: weekEnd } = useMemo(
    () => getWeekBounds(weekKey),
    [weekKey]
  );
  const canEdit = currentUser.role === 'admin' || currentUser.role === 'member';

  const [riskFilter, setRiskFilter] = useState<'all' | 'overdue' | 'waiting' | 'blocked'>('all');
  const [focus, setFocus] = useState('');
  const [goals, setGoals] = useState('');
  const [blockers, setBlockers] = useState('');
  const [saving, setSaving] = useState(false);
  const [savedNotice, setSavedNotice] = useState(false);

  const generalPlan = useMemo(
    () => plans.find((p) => p.scope === 'general' && p.weekKey === weekKey),
    [plans, weekKey]
  );

  useEffect(() => {
    setFocus(generalPlan?.focus || '');
    setGoals(generalPlan?.goals || '');
    setBlockers(generalPlan?.blockers || '');
    setSavedNotice(false);
  }, [generalPlan?.id, weekKey]);

  const clientMap = useMemo(() => {
    const m = new Map<string, ClientCompany>();
    clients.forEach((c) => m.set(c.id, c));
    return m;
  }, [clients]);

  const memberMap = useMemo(() => {
    const m = new Map<string, Member>();
    members.forEach((mb) => m.set(mb.id, mb));
    return m;
  }, [members]);

  const tasksByClientPeriod = useMemo(() => {
    const map = new Map<string, AccountingTask[]>();
    tasks.forEach((t) => {
      const k = `${t.clientId}__${t.periodKey}`;
      const list = map.get(k);
      if (list) list.push(t);
      else map.set(k, [t]);
    });
    return map;
  }, [tasks]);

  const applicableTasks = useMemo(
    () => tasks.filter((t) => t.status !== 'Không áp dụng'),
    [tasks]
  );

  const weekTasks = useMemo(
    () =>
      applicableTasks
        .filter((t) => Boolean(t.dueDate) && t.dueDate >= weekStart && t.dueDate <= weekEnd)
        .sort((a, b) => a.dueDate.localeCompare(b.dueDate) || a.stepOrder - b.stepOrder),
    [applicableTasks, weekStart, weekEnd]
  );

  const weekDone = weekTasks.filter((t) => t.status === 'Hoàn thành').length;
  const weekPct = weekTasks.length > 0 ? Math.round((weekDone / weekTasks.length) * 100) : 0;

  const openTasks = useMemo(
    () => applicableTasks.filter((t) => t.status !== 'Hoàn thành'),
    [applicableTasks]
  );

  const riskItems = useMemo(() => {
    return openTasks
      .map((t) => {
        const siblings = tasksByClientPeriod.get(`${t.clientId}__${t.periodKey}`) || [];
        const missing = getMissingDependencies(t, siblings);
        const overdue = isTaskOverdue(t, today);
        const waiting = t.status === 'Chờ khách' || t.waitingCustomer;
        return { task: t, missing, overdue, waiting, blocked: missing.length > 0 };
      })
      .filter((x) => x.overdue || x.waiting || x.blocked)
      .sort((a, b) => (a.task.dueDate || '9999').localeCompare(b.task.dueDate || '9999'));
  }, [openTasks, tasksByClientPeriod, today]);

  const overdueCount = riskItems.filter((r) => r.overdue).length;
  const waitingCount = riskItems.filter((r) => r.waiting).length;
  const blockedCount = riskItems.filter((r) => r.blocked).length;

  const visibleRisks = useMemo(() => {
    if (riskFilter === 'overdue') return riskItems.filter((r) => r.overdue);
    if (riskFilter === 'waiting') return riskItems.filter((r) => r.waiting);
    if (riskFilter === 'blocked') return riskItems.filter((r) => r.blocked);
    return riskItems;
  }, [riskItems, riskFilter]);

  // Workload by team member
  const workloadRows = useMemo(() => {
    return members.map((mb) => {
      const assignedClients = clients.filter(
        (c) => c.assigneeId === mb.id && c.status !== 'closed'
      );
      const mbTasks = applicableTasks.filter((t) => {
        if (t.assigneeId === mb.id) return true;
        if (!t.assigneeId) return clientMap.get(t.clientId)?.assigneeId === mb.id;
        return false;
      });
      const mbOpen = mbTasks.filter((t) => t.status !== 'Hoàn thành');
      const mbWeek = mbTasks.filter(
        (t) => Boolean(t.dueDate) && t.dueDate >= weekStart && t.dueDate <= weekEnd
      );
      const mbWeekDone = mbWeek.filter((t) => t.status === 'Hoàn thành').length;
      const mbOverdue = mbOpen.filter((t) => isTaskOverdue(t, today)).length;
      const mbWaiting = mbOpen.filter((t) => t.status === 'Chờ khách' || t.waitingCustomer).length;
      const pct = mbWeek.length > 0 ? Math.round((mbWeekDone / mbWeek.length) * 100) : 0;
      const personalPlan = plans.find(
        (p) =>
          p.scope === 'member' &&
          p.weekKey === weekKey &&
          (p.memberId === mb.id || p.ownerEmail.toLowerCase() === mb.email.toLowerCase())
      );
      return {
        member: mb,
        clientCount: assignedClients.length,
        openCount: mbOpen.length,
        weekDone: mbWeekDone,
        weekTotal: mbWeek.length,
        overdue: mbOverdue,
        waiting: mbWaiting,
        pct,
        personalPlan,
      };
    });
  }, [members, clients, applicableTasks, clientMap, weekStart, weekEnd, today, plans, weekKey]);

  // Taxes outstanding for selected periodKey
  const unpaidTaxes = useMemo(() => {
    return taxRecords
      .filter((r) => r.periodKey === periodKey)
      .map((r) => ({ record: r, totals: computeTaxTotals(r) }))
      .filter((x) => x.totals.remaining > 0)
      .sort((a, b) => b.totals.remaining - a.totals.remaining);
  }, [taxRecords, periodKey]);

  const totalTaxRemaining = useMemo(
    () => unpaidTaxes.reduce((s, x) => s + x.totals.remaining, 0),
    [unpaidTaxes]
  );

  // Contracts expiring within 45 days & overdue invoices
  const expiringContracts = useMemo(() => {
    return contracts.filter((c) => {
      if (c.status === 'expiring' || c.status === 'expired') return true;
      const d = daysUntil(c.endDate, today);
      return d !== null && d >= 0 && d <= 45 && c.status === 'active';
    });
  }, [contracts, today]);

  const alertInvoices = useMemo(() => {
    return invoices.filter((i) => i.status === 'overdue' || i.status === 'issued');
  }, [invoices]);

  const handleSaveGeneralPlan = async () => {
    setSaving(true);
    try {
      await onSavePlan({
        scope: 'general',
        weekKey,
        memberId: '',
        ownerEmail: '',
        focus,
        goals,
        blockers,
      });
      setSavedNotice(true);
    } finally {
      setSaving(false);
    }
  };

  const handleExport = () => {
    exportToCsv(
      `bao_cao_tuan_${weekKey}.csv`,
      [
        'Nhân sự',
        'Số DN phụ trách',
        'Việc đang mở',
        'Hoàn thành tuần',
        'Tổng việc tuần',
        'Quá hạn',
        'Chờ khách',
        'Trọng tâm tuần',
        'Vướng mắc',
      ],
      workloadRows.map((w) => [
        w.member.name,
        w.clientCount,
        w.openCount,
        w.weekDone,
        w.weekTotal,
        w.overdue,
        w.waiting,
        w.personalPlan?.focus || '',
        w.personalPlan?.blockers || '',
      ])
    );
  };

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight text-slate-900">
            Kế hoạch chung toàn phòng
          </h1>
          <p className="mt-1 text-sm text-slate-500">
            Điều phối tải nhân sự, nút thắt chứng từ, hạn chót trong tuần và giám sát thuế ·{' '}
            {formatWeekRange(weekKey)}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <div className="inline-flex h-9 items-center rounded-lg border border-slate-200 bg-white">
            <button
              type="button"
              onClick={() => onChangeWeek(shiftISOWeek(weekKey, -1))}
              className="flex h-full w-8 items-center justify-center text-slate-500 hover:bg-slate-50 rounded-l-lg cursor-pointer"
              aria-label="Tuần trước"
            >
              <ChevronLeft className="h-4 w-4" />
            </button>
            <span className="px-3 font-mono text-xs font-semibold text-slate-900 border-x border-slate-100 whitespace-nowrap">
              {weekKey}
            </span>
            <button
              type="button"
              onClick={() => onChangeWeek(shiftISOWeek(weekKey, 1))}
              className="flex h-full w-8 items-center justify-center text-slate-500 hover:bg-slate-50 rounded-r-lg cursor-pointer"
              aria-label="Tuần sau"
            >
              <ChevronRight className="h-4 w-4" />
            </button>
          </div>
          {weekKey !== getCurrentISOWeek() && (
            <button
              type="button"
              onClick={() => onChangeWeek(getCurrentISOWeek())}
              className="h-9 rounded-lg border border-slate-200 bg-white px-3 text-xs font-medium text-slate-700 hover:bg-slate-50 cursor-pointer whitespace-nowrap"
            >
              Tuần này
            </button>
          )}
          <PeriodSelector periodKey={periodKey} onChange={onChangePeriod} label="Thuế kỳ" />
          <button
            type="button"
            onClick={handleExport}
            className="inline-flex h-9 items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 text-xs font-semibold text-slate-700 hover:bg-slate-50 cursor-pointer whitespace-nowrap"
          >
            <Download className="h-3.5 w-3.5" />
            Xuất CSV
          </button>
        </div>
      </div>

      {/* KPI Strip */}
      <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 rounded-xl border border-slate-200 bg-white divide-y sm:divide-y-0 sm:divide-x divide-slate-200">
        <div className="p-4 sm:p-5">
          <p className="text-xs font-medium text-slate-500">Tiến độ việc trong tuần</p>
          <p className="mt-1.5 font-mono text-2xl font-semibold text-slate-900 tabular-nums">
            {weekPct}%
          </p>
          <p className="mt-1 text-xs text-slate-500 tabular-nums">
            {weekDone}/{weekTasks.length} đầu việc hoàn thành
          </p>
        </div>
        <div className="p-4 sm:p-5">
          <p className="text-xs font-medium text-slate-500">Quá hạn / Chờ khách</p>
          <p className="mt-1.5 font-mono text-2xl font-semibold text-red-600 tabular-nums">
            {overdueCount}
            <span className="mx-1.5 font-normal text-slate-300">/</span>
            <span className="text-amber-700">{waitingCount}</span>
          </p>
          <p className="mt-1 text-xs text-slate-500">
            Cần đôn đốc toàn công ty
          </p>
        </div>
        <div className="p-4 sm:p-5">
          <p className="text-xs font-medium text-slate-500">Bị chặn phụ thuộc</p>
          <p className="mt-1.5 font-mono text-2xl font-semibold text-slate-900 tabular-nums">
            {blockedCount}
          </p>
          <p className="mt-1 text-xs text-slate-500">
            Chờ bước 2 (sao kê) hoặc 3+4
          </p>
        </div>
        <div className="p-4 sm:p-5">
          <p className="text-xs font-medium text-slate-500">
            Thuế chưa nộp ({formatPeriodLabel(periodKey)})
          </p>
          <p className="mt-1.5 font-mono text-2xl font-semibold text-slate-900 tabular-nums">
            {formatVND(totalTaxRemaining)}
          </p>
          <p className="mt-1 text-xs text-slate-500 tabular-nums">
            {unpaidTaxes.length} DN còn nộp · {expiringContracts.length} HĐ cần chú ý
          </p>
        </div>
      </div>

      {/* 1. Workload by Team Member */}
      <section className="rounded-xl border border-slate-200 bg-white overflow-hidden">
        <div className="flex items-center justify-between border-b border-slate-100 px-5 py-3.5">
          <div className="flex items-center gap-2">
            <Users className="h-4 w-4 text-blue-700 shrink-0" />
            <h2 className="text-base font-semibold text-slate-900">
              Tải công việc theo nhân sự
            </h2>
          </div>
          <span className="text-xs text-slate-500">
            {members.length} kế toán viên
          </span>
        </div>
        <div className="overflow-x-auto">
          {workloadRows.length === 0 ? (
            <p className="px-5 py-8 text-center text-sm text-slate-500">
              Chưa có nhân sự kế toán nào để tổng hợp.
            </p>
          ) : (
            <table className="w-full text-sm">
              <thead>
                <tr className="border-b border-slate-100 bg-slate-50/70 text-left text-xs font-medium text-slate-500">
                  <th className="py-2.5 pl-5 pr-3">Kế toán viên</th>
                  <th className="py-2.5 px-3 text-right whitespace-nowrap">DN phụ trách</th>
                  <th className="py-2.5 px-3 text-right whitespace-nowrap">Việc đang mở</th>
                  <th className="py-2.5 px-3 text-right whitespace-nowrap">Quá hạn</th>
                  <th className="py-2.5 px-3 text-right whitespace-nowrap">Chờ khách</th>
                  <th className="py-2.5 pl-3 pr-5 text-right whitespace-nowrap">Tiến độ tuần</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {workloadRows.map((w) => (
                  <tr key={w.member.id} className="hover:bg-slate-50/70 transition-colors">
                    <td className="py-3 pl-5 pr-3">
                      <div className="font-semibold text-slate-900">{w.member.name}</div>
                      <div className="text-xs text-slate-500">{w.member.position}</div>
                    </td>
                    <td className="py-3 px-3 text-right font-mono text-xs text-slate-700 tabular-nums">
                      {w.clientCount}
                    </td>
                    <td className="py-3 px-3 text-right font-mono text-xs font-semibold text-slate-900 tabular-nums">
                      {w.openCount}
                    </td>
                    <td className="py-3 px-3 text-right font-mono text-xs tabular-nums">
                      <span className={w.overdue > 0 ? 'font-semibold text-red-600' : 'text-slate-400'}>
                        {w.overdue}
                      </span>
                    </td>
                    <td className="py-3 px-3 text-right font-mono text-xs tabular-nums">
                      <span className={w.waiting > 0 ? 'font-semibold text-amber-700' : 'text-slate-400'}>
                        {w.waiting}
                      </span>
                    </td>
                    <td className="py-3 pl-3 pr-5 w-44">
                      <div className="flex items-center justify-end gap-2">
                        <div className="h-1.5 w-16 rounded-full bg-slate-100 overflow-hidden shrink-0">
                          <div
                            className={`h-full rounded-full ${
                              w.pct === 100
                                ? 'bg-emerald-600'
                                : w.pct > 0
                                ? 'bg-blue-600'
                                : 'bg-slate-200'
                            }`}
                            style={{ width: `${w.pct}%` }}
                          />
                        </div>
                        <span className="font-mono text-xs text-slate-700 tabular-nums whitespace-nowrap">
                          {w.weekDone}/{w.weekTotal}
                        </span>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </div>
      </section>

      {/* 2. Bottlenecks & Risks + 3. Week Deadlines */}
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-12 items-stretch">
        <section className="lg:col-span-7 flex flex-col rounded-xl border border-slate-200 bg-white overflow-hidden">
          <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between border-b border-slate-100 px-5 py-3.5">
            <div className="flex items-center gap-2">
              <AlertTriangle className="h-4 w-4 text-amber-600 shrink-0" />
              <h2 className="text-sm font-semibold text-slate-900">
                Nút thắt &amp; rủi ro ({riskItems.length})
              </h2>
            </div>
            <div className="inline-flex rounded-lg bg-slate-100 p-0.5 self-start">
              {[
                { id: 'all', label: 'Tất cả' },
                { id: 'overdue', label: `Quá hạn (${overdueCount})` },
                { id: 'waiting', label: `Chờ khách (${waitingCount})` },
                { id: 'blocked', label: `Bị chặn (${blockedCount})` },
              ].map((item) => (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => setRiskFilter(item.id as 'all' | 'overdue' | 'waiting' | 'blocked')}
                  className={`rounded-md px-2.5 py-1 text-[11px] font-medium cursor-pointer whitespace-nowrap ${
                    riskFilter === item.id
                      ? 'bg-white text-slate-900 shadow-sm'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  {item.label}
                </button>
              ))}
            </div>
          </div>
          <div className="overflow-x-auto flex-1">
            {visibleRisks.length === 0 ? (
              <p className="px-5 py-8 text-center text-sm text-slate-500">
                Không có nút thắt nào thuộc nhóm đang lọc.
              </p>
            ) : (
              <table className="w-full text-sm">
                <thead>
                  <tr className="border-b border-slate-100 text-left text-xs font-medium text-slate-500">
                    <th className="py-2 pl-4 pr-3">Đầu việc &amp; Doanh nghiệp</th>
                    <th className="py-2 px-3 whitespace-nowrap">Phụ trách</th>
                    <th className="py-2 px-3 whitespace-nowrap">Hạn chót</th>
                    <th className="py-2 pl-3 pr-4 text-right whitespace-nowrap">Trạng thái</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {visibleRisks.slice(0, 12).map(({ task, missing, overdue, waiting }) => {
                    const client = clientMap.get(task.clientId);
                    const member = memberMap.get(task.assigneeId);
                    return (
                      <tr key={task.id} className="hover:bg-slate-50/70">
                        <td className="py-3 pl-4 pr-3">
                          <button
                            type="button"
                            onClick={() => onEditTask(task)}
                            className="text-left font-medium text-slate-900 hover:text-blue-700 cursor-pointer block"
                          >
                            {task.stepOrder}. {task.title}
                          </button>
                          <div className="mt-0.5 flex flex-wrap items-center gap-x-1.5 text-[11px] text-slate-500">
                            <button
                              type="button"
                              onClick={() => onNavigate('clients', task.clientId)}
                              className="hover:text-blue-700 hover:underline cursor-pointer"
                            >
                              {client?.name || 'Doanh nghiệp'}
                            </button>
                            {waiting && (
                              <span className="inline-flex items-center gap-0.5 text-amber-700 font-medium">
                                · <Flag className="h-2.5 w-2.5" /> Chờ khách
                              </span>
                            )}
                            {missing.length > 0 && (
                              <span className="text-amber-700">
                                · Chờ bước {missing.join('+')}
                              </span>
                            )}
                          </div>
                        </td>
                        <td className="py-3 px-3 text-xs text-slate-600 whitespace-nowrap">
                          {member?.name || '—'}
                        </td>
                        <td
                          className={`py-3 px-3 font-mono text-xs tabular-nums whitespace-nowrap ${
                            overdue ? 'font-semibold text-red-600' : 'text-slate-600'
                          }`}
                        >
                          {formatDateVN(task.dueDate)}
                        </td>
                        <td className="py-3 pl-3 pr-4 text-right whitespace-nowrap">
                          {canEdit ? (
                            <select
                              value={task.status}
                              onChange={(e) => onQuickStatusChange(task, e.target.value as TaskStatus)}
                              className={`h-7 rounded-md border border-slate-200 bg-white px-2 text-xs font-semibold ${TASK_STATUS_STYLE[task.status]}`}
                            >
                              {TASK_STATUSES.map((st) => (
                                <option key={st} value={st} className="text-slate-900">
                                  {st}
                                </option>
                              ))}
                            </select>
                          ) : (
                            <span className={`text-xs font-semibold ${TASK_STATUS_STYLE[task.status]}`}>
                              {task.status}
                            </span>
                          )}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            )}
          </div>
        </section>

        <section className="lg:col-span-5 flex flex-col rounded-xl border border-slate-200 bg-white overflow-hidden">
          <div className="flex items-center justify-between border-b border-slate-100 px-5 py-3.5">
            <div className="flex items-center gap-2">
              <CalendarClock className="h-4 w-4 text-blue-700 shrink-0" />
              <h2 className="text-sm font-semibold text-slate-900">
                Mốc hạn chót trong tuần ({weekTasks.length})
              </h2>
            </div>
            <span className="font-mono text-[11px] text-slate-400 tabular-nums">
              {formatDateVN(weekStart).slice(0, 5)} – {formatDateVN(weekEnd).slice(0, 5)}
            </span>
          </div>
          <div className="overflow-x-auto flex-1">
            {weekTasks.length === 0 ? (
              <p className="px-5 py-8 text-center text-sm text-slate-500">
                Không có đầu việc nào đến hạn trong tuần {weekKey}.
              </p>
            ) : (
              <ul className="divide-y divide-slate-100">
                {weekTasks.slice(0, 12).map((task) => {
                  const client = clientMap.get(task.clientId);
                  const member = memberMap.get(task.assigneeId);
                  const overdue = isTaskOverdue(task, today);
                  return (
                    <li key={task.id} className="flex items-center justify-between gap-3 px-4 py-3 hover:bg-slate-50/70">
                      <button
                        type="button"
                        onClick={() => onEditTask(task)}
                        className="min-w-0 text-left cursor-pointer"
                      >
                        <p className="truncate text-xs font-semibold text-slate-900">
                          {task.stepOrder}. {task.title}
                        </p>
                        <p className="mt-0.5 truncate text-[11px] text-slate-500">
                          {client?.name || 'Doanh nghiệp'} · {member?.name || 'Chưa giao'}
                        </p>
                      </button>
                      <div className="text-right shrink-0">
                        <p
                          className={`font-mono text-[11px] tabular-nums ${
                            overdue ? 'font-semibold text-red-600' : 'text-slate-600'
                          }`}
                        >
                          {formatDateVN(task.dueDate).slice(0, 5)}
                        </p>
                        <p className={`text-[11px] font-medium ${TASK_STATUS_STYLE[task.status]}`}>
                          {task.status}
                        </p>
                      </div>
                    </li>
                  );
                })}
              </ul>
            )}
          </div>
        </section>
      </div>

      {/* 4. Tax & Contract/Invoice Supervision */}
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-2 items-stretch">
        <section className="flex flex-col rounded-xl border border-slate-200 bg-white overflow-hidden">
          <div className="flex items-center justify-between border-b border-slate-100 px-5 py-3.5">
            <div className="flex items-center gap-2">
              <Landmark className="h-4 w-4 text-slate-600 shrink-0" />
              <h2 className="text-sm font-semibold text-slate-900">
                Thuế GTGT · TNCN · TNDN còn phải nộp
              </h2>
            </div>
            <button
              type="button"
              onClick={() => onNavigate('taxes', null)}
              className="text-xs font-semibold text-blue-700 hover:text-blue-800 cursor-pointer whitespace-nowrap"
            >
              Mở sổ thuế
            </button>
          </div>
          <div className="overflow-x-auto flex-1">
            {unpaidTaxes.length === 0 ? (
              <p className="px-5 py-8 text-center text-sm text-slate-500">
                Không có số thuế còn tồn đọng trong {formatPeriodLabel(periodKey)}.
              </p>
            ) : (
              <table className="w-full text-sm">
                <thead>
                  <tr className="border-b border-slate-100 text-left text-xs font-medium text-slate-500">
                    <th className="py-2 pl-4 pr-3">Doanh nghiệp</th>
                    <th className="py-2 px-3 text-right whitespace-nowrap">Tạm nộp</th>
                    <th className="py-2 px-3 text-right whitespace-nowrap">Đã nộp</th>
                    <th className="py-2 pl-3 pr-4 text-right whitespace-nowrap">Còn nộp</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {unpaidTaxes.slice(0, 8).map(({ record, totals }) => (
                    <tr key={record.id} className="hover:bg-slate-50/70">
                      <td className="py-2.5 pl-4 pr-3 font-medium text-slate-900">
                        <button
                          type="button"
                          onClick={() => onNavigate('clients', record.clientId)}
                          className="hover:text-blue-700 cursor-pointer text-left"
                        >
                          {clientMap.get(record.clientId)?.name || 'Doanh nghiệp'}
                        </button>
                      </td>
                      <td className="py-2.5 px-3 text-right font-mono text-xs text-slate-600 tabular-nums whitespace-nowrap">
                        {formatVND(totals.totalEstimated)}
                      </td>
                      <td className="py-2.5 px-3 text-right font-mono text-xs text-emerald-700 tabular-nums whitespace-nowrap">
                        {formatVND(totals.totalPaid)}
                      </td>
                      <td className="py-2.5 pl-3 pr-4 text-right font-mono text-xs font-semibold text-red-600 tabular-nums whitespace-nowrap">
                        {formatVND(totals.remaining)}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            )}
          </div>
        </section>

        <section className="flex flex-col rounded-xl border border-slate-200 bg-white overflow-hidden">
          <div className="flex items-center justify-between border-b border-slate-100 px-5 py-3.5">
            <h2 className="text-sm font-semibold text-slate-900">
              Hợp đồng sắp hết hạn &amp; Hóa đơn chưa thu
            </h2>
            <button
              type="button"
              onClick={() => onNavigate('billing', null)}
              className="text-xs font-semibold text-blue-700 hover:text-blue-800 cursor-pointer whitespace-nowrap"
            >
              Mở công nợ
            </button>
          </div>
          <div className="flex-1 divide-y divide-slate-100 text-xs">
            {expiringContracts.length === 0 && alertInvoices.length === 0 ? (
              <p className="px-5 py-8 text-center text-sm text-slate-500">
                Các hợp đồng và hóa đơn hiện đều ổn định.
              </p>
            ) : (
              <>
                {expiringContracts.slice(0, 4).map((ct) => (
                  <div key={ct.id} className="flex items-center justify-between gap-3 px-4 py-3 hover:bg-slate-50/70">
                    <div className="min-w-0">
                      <p className="truncate font-semibold text-slate-900">
                        HĐ {ct.contractNo} · {clientMap.get(ct.clientId)?.name || ''}
                      </p>
                      <p className="text-slate-500 mt-0.5">
                        Hết hạn {formatDateVN(ct.endDate)} ·{' '}
                        <span className={ct.status === 'expired' ? 'text-red-600 font-medium' : 'text-amber-700 font-medium'}>
                          {CONTRACT_STATUS_LABELS[ct.status]}
                        </span>
                      </p>
                    </div>
                    <span className="font-mono font-semibold text-slate-900 tabular-nums shrink-0">
                      {formatVND(ct.serviceFee)}
                    </span>
                  </div>
                ))}
                {alertInvoices.slice(0, 4).map((inv) => (
                  <div key={inv.id} className="flex items-center justify-between gap-3 px-4 py-3 hover:bg-slate-50/70">
                    <div className="min-w-0">
                      <p className="truncate font-semibold text-slate-900">
                        HĐơn {inv.invoiceNo} · {clientMap.get(inv.clientId)?.name || ''}
                      </p>
                      <p className="text-slate-500 mt-0.5">
                        Hạn TT {formatDateVN(inv.dueDate)} ·{' '}
                        <span className={inv.status === 'overdue' ? 'text-red-600 font-medium' : 'text-blue-700 font-medium'}>
                          {INVOICE_STATUS_LABELS[inv.status]}
                        </span>
                      </p>
                    </div>
                    <span className="font-mono font-semibold text-slate-900 tabular-nums shrink-0">
                      {formatVND(inv.totalAmount)}
                    </span>
                  </div>
                ))}
              </>
            )}
          </div>
        </section>
      </div>

      {/* 5. Manager Weekly Directive + Individual Plans Digest */}
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-12 items-start">
        <section className="lg:col-span-6 rounded-xl border border-slate-200 bg-white p-5 space-y-4">
          <div className="flex items-center justify-between">
            <div>
              <h2 className="text-base font-semibold text-slate-900">
                Chỉ đạo tuần của quản lý ({weekKey})
              </h2>
              <p className="text-xs text-slate-500 mt-0.5">
                Định hướng chung cho toàn phòng trong {formatWeekRange(weekKey)}
              </p>
            </div>
            {canEdit && (
              <button
                type="button"
                disabled={saving}
                onClick={handleSaveGeneralPlan}
                className="inline-flex items-center gap-1.5 rounded-lg bg-blue-700 px-3.5 py-2 text-xs font-semibold text-white hover:bg-blue-800 disabled:opacity-60 cursor-pointer whitespace-nowrap"
              >
                <Save className="h-3.5 w-3.5" />
                {saving ? 'Đang lưu...' : 'Lưu chỉ đạo'}
              </button>
            )}
          </div>

          <div className="space-y-3">
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">
                Trọng tâm tuần này
              </label>
              <textarea
                rows={2}
                disabled={!canEdit}
                value={focus}
                onChange={(e) => setFocus(e.target.value)}
                placeholder="Ưu tiên đôn đốc sao kê & chứng từ các doanh nghiệp khai tháng..."
                className="w-full rounded-lg border border-slate-200 px-3 py-2 text-sm focus:border-blue-600 focus:outline-none disabled:bg-slate-50"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">
                Mục tiêu hoàn thành chung
              </label>
              <textarea
                rows={2}
                disabled={!canEdit}
                value={goals}
                onChange={(e) => setGoals(e.target.value)}
                placeholder="100% báo cáo tháng rà soát xong trước ngày 18..."
                className="w-full rounded-lg border border-slate-200 px-3 py-2 text-sm focus:border-blue-600 focus:outline-none disabled:bg-slate-50"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">
                Vướng mắc cần lãnh đạo tháo gỡ
              </label>
              <textarea
                rows={2}
                disabled={!canEdit}
                value={blockers}
                onChange={(e) => setBlockers(e.target.value)}
                placeholder="Ghi chú khách hàng chậm phản hồi, vấn đề thuế phức tạp..."
                className="w-full rounded-lg border border-slate-200 px-3 py-2 text-sm focus:border-blue-600 focus:outline-none disabled:bg-slate-50"
              />
            </div>
          </div>
          {savedNotice && (
            <p className="text-xs font-medium text-emerald-700">
              Đã lưu chỉ đạo kế hoạch chung tuần {weekKey}.
            </p>
          )}
        </section>

        <section className="lg:col-span-6 rounded-xl border border-slate-200 bg-white overflow-hidden">
          <div className="flex items-center justify-between border-b border-slate-100 px-5 py-4">
            <div>
              <h2 className="text-base font-semibold text-slate-900">
                Tổng hợp báo cáo cá nhân ({weekKey})
              </h2>
              <p className="text-xs text-slate-500 mt-0.5">
                Tóm tắt Trọng tâm &amp; Vướng mắc từ từng kế toán viên
              </p>
            </div>
          </div>
          <div className="divide-y divide-slate-100">
            {workloadRows.length === 0 ? (
              <p className="px-5 py-8 text-center text-sm text-slate-500">
                Chưa có nhân sự nào.
              </p>
            ) : (
              workloadRows.map(({ member, personalPlan }) => {
                const hasNote =
                  personalPlan &&
                  (personalPlan.focus || personalPlan.goals || personalPlan.blockers);
                return (
                  <div key={member.id} className="px-5 py-3.5 space-y-1.5">
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-sm font-semibold text-slate-900">{member.name}</span>
                      <span className={`text-[11px] font-medium ${hasNote ? 'text-emerald-700' : 'text-slate-400'}`}>
                        {hasNote ? 'Đã cập nhật' : 'Chưa ghi chú'}
                      </span>
                    </div>
                    {hasNote ? (
                      <div className="space-y-1 text-xs text-slate-600">
                        {personalPlan.focus && (
                          <p>
                            <strong className="font-medium text-slate-800">Trọng tâm:</strong>{' '}
                            {personalPlan.focus}
                          </p>
                        )}
                        {personalPlan.goals && (
                          <p>
                            <strong className="font-medium text-slate-800">Mục tiêu:</strong>{' '}
                            {personalPlan.goals}
                          </p>
                        )}
                        {personalPlan.blockers && (
                          <p className="text-amber-800">
                            <strong className="font-medium">Vướng mắc:</strong>{' '}
                            {personalPlan.blockers}
                          </p>
                        )}
                      </div>
                    ) : (
                      <p className="text-xs text-slate-400">
                        Chưa gửi kế hoạch tuần cá nhân.
                      </p>
                    )}
                  </div>
                );
              })
            )}
          </div>
        </section>
      </div>
    </div>
  );
};
