import React, { useEffect, useMemo, useState } from 'react';
import {
  AlertTriangle,
  BarChart3,
  CalendarClock,
  ChevronLeft,
  ChevronRight,
  Download,
  FileDown,
  Flag,
  Landmark,
  Save,
  Send,
  Table2,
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
  TelegramSettings,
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
  getTodayStr,
  INVOICE_STATUS_LABELS,
  isTaskOverdue,
  pad2,
  shiftISOWeek,
  TASK_STATUS_STYLE,
  TASK_STATUSES,
} from '../utils/accounting';
import {
  buildGeneralPlanPdfDoc,
  buildWeeklyPlanPdfHtml,
  downloadWeeklyPlanPdf,
} from '../services/pdfPlanService';
import {
  formatHtml,
  parseAdminChatIds,
  sendWeeklyPlanPdfToTelegram,
} from '../services/telegramService';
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
  telegramSettings?: TelegramSettings;
  onNotify?: (msg: string, kind?: 'ok' | 'err') => void;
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
  telegramSettings,
  onNotify,
}) => {
  const today = getTodayStr();
  const { startStr: weekStart, endStr: weekEnd } = useMemo(
    () => getWeekBounds(weekKey),
    [weekKey]
  );
  const canEdit = currentUser.role === 'admin' || currentUser.role === 'member';

  const [riskFilter, setRiskFilter] = useState<'all' | 'overdue' | 'waiting'>('all');
  const [workloadViewMode, setWorkloadViewMode] = useState<'chart' | 'table'>('chart');
  const [workloadChartMetric, setWorkloadChartMetric] = useState<'open' | 'week'>('open');
  const [hoveredMemberId, setHoveredMemberId] = useState<string | null>(null);
  const [focus, setFocus] = useState('');
  const [goals, setGoals] = useState('');
  const [blockers, setBlockers] = useState('');
  const [saving, setSaving] = useState(false);
  const [savedNotice, setSavedNotice] = useState(false);
  const [exportingPdf, setExportingPdf] = useState(false);
  const [sendingPdfTg, setSendingPdfTg] = useState(false);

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
  const inProgressCount = useMemo(
    () => openTasks.filter((t) => t.status === 'Đang thực hiện').length,
    [openTasks]
  );
  const activeClientsCount = useMemo(
    () => clients.filter((c) => c.status === 'active').length,
    [clients]
  );

  const riskItems = useMemo(() => {
    return openTasks
      .map((t) => {
        const overdue = isTaskOverdue(t, today);
        const waiting = t.status === 'Chờ khách' || t.waitingCustomer;
        return { task: t, overdue, waiting };
      })
      .filter((x) => x.overdue || x.waiting)
      .sort((a, b) => (a.task.dueDate || '9999').localeCompare(b.task.dueDate || '9999'));
  }, [openTasks, today]);

  const overdueCount = riskItems.filter((r) => r.overdue).length;
  const waitingCount = riskItems.filter((r) => r.waiting).length;

  const visibleRisks = useMemo(() => {
    if (riskFilter === 'overdue') return riskItems.filter((r) => r.overdue);
    if (riskFilter === 'waiting') return riskItems.filter((r) => r.waiting);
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
      const mbWaitingOnly = mbOpen.filter(
        (t) => !isTaskOverdue(t, today) && (t.status === 'Chờ khách' || t.waitingCustomer)
      ).length;
      const mbInProgressOnly = mbOpen.filter(
        (t) =>
          !isTaskOverdue(t, today) &&
          !(t.status === 'Chờ khách' || t.waitingCustomer) &&
          t.status === 'Đang thực hiện'
      ).length;
      const mbTodoOnly = Math.max(
        0,
        mbOpen.length - mbOverdue - mbWaitingOnly - mbInProgressOnly
      );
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
        overdueOnly: mbOverdue,
        waitingOnly: mbWaitingOnly,
        inProgressOnly: mbInProgressOnly,
        todoOnly: mbTodoOnly,
        weekDone: mbWeekDone,
        weekTotal: mbWeek.length,
        weekRemaining: Math.max(0, mbWeek.length - mbWeekDone),
        overdue: mbOverdue,
        waiting: mbWaiting,
        pct,
        personalPlan,
      };
    });
  }, [members, clients, applicableTasks, clientMap, weekStart, weekEnd, today, plans, weekKey]);

  const sortedWorkloadRows = useMemo(() => {
    const copy = [...workloadRows];
    if (workloadChartMetric === 'week') {
      copy.sort((a, b) => b.weekTotal - a.weekTotal || b.openCount - a.openCount);
    } else {
      copy.sort((a, b) => b.openCount - a.openCount || b.overdue - a.overdue);
    }
    return copy;
  }, [workloadRows, workloadChartMetric]);

  const workloadChartStats = useMemo(() => {
    const values = sortedWorkloadRows.map((w) =>
      workloadChartMetric === 'week' ? w.weekTotal : w.openCount
    );
    const rawMax = Math.max(0, ...values);
    const step = rawMax <= 8 ? 2 : rawMax <= 20 ? 5 : rawMax <= 40 ? 10 : 20;
    const axisMax = Math.max(step * 4, Math.ceil(rawMax / step) * step);
    const ticks = [0, axisMax * 0.25, axisMax * 0.5, axisMax * 0.75, axisMax];
    const avg =
      values.length > 0
        ? Math.round((values.reduce((s, v) => s + v, 0) / values.length) * 10) / 10
        : 0;
    return { axisMax, ticks, avg };
  }, [sortedWorkloadRows, workloadChartMetric]);

  const activeWorkloadDetail = useMemo(
    () => sortedWorkloadRows.find((w) => w.member.id === hoveredMemberId) || null,
    [sortedWorkloadRows, hoveredMemberId]
  );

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

  const buildCurrentPdfDoc = () =>
    buildGeneralPlanPdfDoc({
      weekKey,
      periodKey,
      generalPlan: {
        id: generalPlan?.id || 'draft',
        scope: 'general',
        weekKey,
        memberId: '',
        ownerEmail: '',
        focus,
        goals,
        blockers,
        updatedBy: currentUser.uid,
        updatedByName: currentUser.name,
        createdAt: '',
        updatedAt: '',
      },
      clients,
      members,
      tasks,
      workloadRows,
      totalTaxRemaining,
      unpaidTaxCount: unpaidTaxes.length,
    });

  const handleExportPdf = () => {
    setExportingPdf(true);
    try {
      const docData = buildCurrentPdfDoc();
      downloadWeeklyPlanPdf(docData, `Ke-hoach-tuan-chung-${weekKey}.pdf`);
      onNotify?.(`Đã tải file PDF kế hoạch tuần ${weekKey}.`);
    } catch (err) {
      onNotify?.(
        err instanceof Error ? err.message : 'Không thể xuất file PDF.',
        'err'
      );
    } finally {
      setExportingPdf(false);
    }
  };

  const canSendPdfTelegram = Boolean(
    telegramSettings?.enabled &&
      /^https:\/\/[^\s]+$/i.test(telegramSettings.webhookUrl.trim())
  );

  const handleSendPdfTelegram = async () => {
    if (!telegramSettings) return;
    const targets = parseAdminChatIds(telegramSettings.adminChatIds);
    if (targets.length === 0) {
      onNotify?.(
        'Chưa có Telegram Chat ID Admin trong mục Tài khoản.',
        'err'
      );
      return;
    }
    setSendingPdfTg(true);
    try {
      const docData = buildCurrentPdfDoc();
      const pdfHtml = buildWeeklyPlanPdfHtml(docData);
      const caption = [
        `📄 <b>[KẾ HOẠCH TUẦN CHUNG ${formatHtml(weekKey)}]</b>`,
        `• Thời gian: ${formatHtml(formatWeekRange(weekKey))}`,
        `• Tiến độ tuần: <b>${weekDone}/${weekTasks.length}</b> (${weekPct}%) · Quá hạn: <b>${overdueCount}</b>`,
        `• Người gửi: ${formatHtml(currentUser.name)}`,
      ].join('\n');
      const { sentTargets } = await sendWeeklyPlanPdfToTelegram({
        settings: telegramSettings,
        targetChatIds: targets,
        pdfHtml,
        filename: `Ke-hoach-tuan-chung-${weekKey}.pdf`,
        caption,
      });
      onNotify?.(`Đã gửi file PDF kế hoạch tuần tới ${sentTargets} Telegram Admin!`);
    } catch (err) {
      onNotify?.(
        err instanceof Error ? err.message : 'Gửi PDF qua Telegram thất bại.',
        'err'
      );
    } finally {
      setSendingPdfTg(false);
    }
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
          <div className="inline-flex h-10 sm:h-9 items-center rounded-lg border border-slate-200 bg-white">
            <button
              type="button"
              onClick={() => onChangeWeek(shiftISOWeek(weekKey, -1))}
              className="flex h-full w-9 sm:w-8 items-center justify-center text-slate-500 hover:bg-slate-50 rounded-l-lg cursor-pointer"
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
              className="flex h-full w-9 sm:w-8 items-center justify-center text-slate-500 hover:bg-slate-50 rounded-r-lg cursor-pointer"
              aria-label="Tuần sau"
            >
              <ChevronRight className="h-4 w-4" />
            </button>
          </div>
          {weekKey !== getCurrentISOWeek() && (
            <button
              type="button"
              onClick={() => onChangeWeek(getCurrentISOWeek())}
              className="h-10 sm:h-9 rounded-lg border border-slate-200 bg-white px-3 text-xs font-medium text-slate-700 hover:bg-slate-50 cursor-pointer whitespace-nowrap"
            >
              Tuần này
            </button>
          )}
          <PeriodSelector periodKey={periodKey} onChange={onChangePeriod} label="Thuế kỳ" />
          <button
            type="button"
            onClick={handleExport}
            className="inline-flex h-10 sm:h-9 items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 text-xs font-semibold text-slate-700 hover:bg-slate-50 cursor-pointer whitespace-nowrap"
          >
            <Download className="h-3.5 w-3.5" />
            Xuất CSV
          </button>
          <button
            type="button"
            disabled={exportingPdf}
            onClick={handleExportPdf}
            className="inline-flex h-10 sm:h-9 items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 text-xs font-semibold text-slate-700 hover:bg-slate-50 disabled:opacity-60 cursor-pointer whitespace-nowrap"
          >
            <FileDown className="h-3.5 w-3.5 text-red-600" />
            {exportingPdf ? 'Đang tạo PDF...' : 'Xuất PDF'}
          </button>
          {canSendPdfTelegram && (
            <button
              type="button"
              disabled={sendingPdfTg}
              onClick={handleSendPdfTelegram}
              className="inline-flex h-10 sm:h-9 items-center gap-1.5 rounded-lg bg-blue-700 px-3 text-xs font-semibold text-white hover:bg-blue-800 disabled:opacity-60 cursor-pointer whitespace-nowrap"
            >
              <Send className="h-3.5 w-3.5" />
              {sendingPdfTg ? 'Đang gửi...' : 'Gửi PDF Telegram'}
            </button>
          )}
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
          <p className="text-xs font-medium text-slate-500">Đầu việc đang mở</p>
          <p className="mt-1.5 font-mono text-2xl font-semibold text-slate-900 tabular-nums">
            {openTasks.length}
          </p>
          <p className="mt-1 text-xs text-slate-500 tabular-nums">
            {inProgressCount} đang thực hiện · {activeClientsCount} DN hoạt động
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
        <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between border-b border-slate-100 px-5 py-3.5">
          <div className="flex items-center gap-2">
            <Users className="h-4 w-4 text-blue-700 shrink-0" />
            <div>
              <h2 className="text-base font-semibold text-slate-900">
                Tải công việc theo nhân sự
              </h2>
              <p className="text-xs text-slate-500">
                {members.length} kế toán viên · Trung bình{' '}
                <span className="font-mono font-semibold text-slate-700 tabular-nums">
                  {workloadChartStats.avg}
                </span>{' '}
                {workloadChartMetric === 'week' ? 'việc tuần/người' : 'việc đang mở/người'}
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {workloadViewMode === 'chart' && (
              <div className="inline-flex rounded-lg bg-slate-100 p-0.5">
                <button
                  type="button"
                  onClick={() => setWorkloadChartMetric('open')}
                  className={`rounded-md px-2.5 py-1 text-[11px] font-medium cursor-pointer whitespace-nowrap transition-colors ${
                    workloadChartMetric === 'open'
                      ? 'bg-white text-slate-900 shadow-sm'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  Việc đang mở
                </button>
                <button
                  type="button"
                  onClick={() => setWorkloadChartMetric('week')}
                  className={`rounded-md px-2.5 py-1 text-[11px] font-medium cursor-pointer whitespace-nowrap transition-colors ${
                    workloadChartMetric === 'week'
                      ? 'bg-white text-slate-900 shadow-sm'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  Tiến độ tuần
                </button>
              </div>
            )}
            <div className="inline-flex rounded-lg bg-slate-100 p-0.5">
              <button
                type="button"
                onClick={() => setWorkloadViewMode('chart')}
                className={`inline-flex items-center gap-1 rounded-md px-2.5 py-1 text-[11px] font-medium cursor-pointer whitespace-nowrap transition-colors ${
                  workloadViewMode === 'chart'
                    ? 'bg-white text-slate-900 shadow-sm'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                <BarChart3 className="h-3.5 w-3.5" />
                Biểu đồ
              </button>
              <button
                type="button"
                onClick={() => setWorkloadViewMode('table')}
                className={`inline-flex items-center gap-1 rounded-md px-2.5 py-1 text-[11px] font-medium cursor-pointer whitespace-nowrap transition-colors ${
                  workloadViewMode === 'table'
                    ? 'bg-white text-slate-900 shadow-sm'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                <Table2 className="h-3.5 w-3.5" />
                Bảng số liệu
              </button>
            </div>
          </div>
        </div>

        {workloadRows.length === 0 ? (
          <p className="px-5 py-8 text-center text-sm text-slate-500">
            Chưa có nhân sự kế toán nào để tổng hợp.
          </p>
        ) : workloadViewMode === 'chart' ? (
          <div className="p-5 space-y-4">
            {/* Legend */}
            <div className="flex flex-wrap items-center justify-between gap-3 text-xs text-slate-600">
              {workloadChartMetric === 'open' ? (
                <div className="flex flex-wrap items-center gap-4">
                  <span className="inline-flex items-center gap-1.5">
                    <span className="h-2.5 w-2.5 rounded-sm bg-red-600 shrink-0" />
                    Quá hạn
                  </span>
                  <span className="inline-flex items-center gap-1.5">
                    <span className="h-2.5 w-2.5 rounded-sm bg-amber-500 shrink-0" />
                    Chờ khách
                  </span>
                  <span className="inline-flex items-center gap-1.5">
                    <span className="h-2.5 w-2.5 rounded-sm bg-blue-600 shrink-0" />
                    Đang thực hiện
                  </span>
                  <span className="inline-flex items-center gap-1.5">
                    <span className="h-2.5 w-2.5 rounded-sm bg-slate-300 shrink-0" />
                    Cần làm
                  </span>
                </div>
              ) : (
                <div className="flex flex-wrap items-center gap-4">
                  <span className="inline-flex items-center gap-1.5">
                    <span className="h-2.5 w-2.5 rounded-sm bg-emerald-600 shrink-0" />
                    Đã hoàn thành trong tuần
                  </span>
                  <span className="inline-flex items-center gap-1.5">
                    <span className="h-2.5 w-2.5 rounded-sm bg-slate-300 shrink-0" />
                    Còn lại trong tuần
                  </span>
                </div>
              )}
              <span className="inline-flex items-center gap-1.5 font-mono text-[11px] text-slate-500 tabular-nums">
                <span className="inline-block h-3 w-0 border-l-2 border-dashed border-slate-400" />
                Mức TB: {workloadChartStats.avg} việc
              </span>
            </div>

            {/* Horizontal Stacked Bar Chart */}
            <div className="relative space-y-2.5">
              {/* Chart axis header */}
              <div className="hidden md:grid md:grid-cols-[200px_1fr_180px] items-center gap-4 text-[10px] font-mono text-slate-400 tabular-nums">
                <span>Kế toán viên</span>
                <div className="relative h-4">
                  {workloadChartStats.ticks.map((tick, idx) => {
                    const leftPct = (tick / workloadChartStats.axisMax) * 100;
                    return (
                      <span
                        key={tick}
                        className={`absolute top-0 ${
                          idx === 0
                            ? 'translate-x-0'
                            : idx === workloadChartStats.ticks.length - 1
                            ? '-translate-x-full'
                            : '-translate-x-1/2'
                        }`}
                        style={{ left: `${leftPct}%` }}
                      >
                        {tick}
                      </span>
                    );
                  })}
                </div>
                <span className="text-right">Tổng hợp nhanh</span>
              </div>

              {/* Rows + Vertical Grid Overlay */}
              <div className="relative space-y-2">
                {sortedWorkloadRows.map((w) => {
                  const totalVal = workloadChartMetric === 'week' ? w.weekTotal : w.openCount;
                  const axisMax = workloadChartStats.axisMax;
                  const avgLeftPct = Math.min(100, (workloadChartStats.avg / axisMax) * 100);
                  const isHovered = hoveredMemberId === w.member.id;

                  const segments =
                    workloadChartMetric === 'open'
                      ? [
                          { key: 'overdue', label: 'Quá hạn', val: w.overdueOnly, cls: 'bg-red-600' },
                          { key: 'waiting', label: 'Chờ khách', val: w.waitingOnly, cls: 'bg-amber-500' },
                          { key: 'progress', label: 'Đang làm', val: w.inProgressOnly, cls: 'bg-blue-600' },
                          { key: 'todo', label: 'Cần làm', val: w.todoOnly, cls: 'bg-slate-300' },
                        ]
                      : [
                          { key: 'done', label: 'Hoàn thành', val: w.weekDone, cls: 'bg-emerald-600' },
                          { key: 'rem', label: 'Còn lại', val: w.weekRemaining, cls: 'bg-slate-300' },
                        ];

                  const totalBarPct = Math.min(100, (totalVal / axisMax) * 100);

                  return (
                    <div
                      key={w.member.id}
                      onMouseEnter={() => setHoveredMemberId(w.member.id)}
                      onMouseLeave={() => setHoveredMemberId((prev) => (prev === w.member.id ? null : prev))}
                      className={`grid grid-cols-1 md:grid-cols-[200px_1fr_180px] items-center gap-2 md:gap-4 rounded-lg px-2.5 py-2 transition-colors ${
                        isHovered ? 'bg-slate-50' : 'hover:bg-slate-50/70'
                      }`}
                    >
                      <div className="min-w-0">
                        <div className="flex items-center justify-between md:block">
                          <p className="truncate text-sm font-semibold text-slate-900">
                            {w.member.name}
                          </p>
                          <span className="md:hidden font-mono text-xs font-semibold text-slate-800 tabular-nums">
                            {totalVal} việc
                          </span>
                        </div>
                        <p className="truncate text-[11px] text-slate-500 tabular-nums">
                          {w.clientCount} DN · {w.member.position}
                        </p>
                      </div>

                      {/* Plot area */}
                      <div className="relative h-8 flex items-center">
                        {/* Vertical grid lines */}
                        <div className="pointer-events-none absolute inset-0">
                          {workloadChartStats.ticks.slice(1).map((tick) => (
                            <div
                              key={tick}
                              className="absolute inset-y-0 border-l border-slate-100"
                              style={{ left: `${(tick / axisMax) * 100}%` }}
                            />
                          ))}
                          {workloadChartStats.avg > 0 && (
                            <div
                              className="absolute inset-y-0 border-l-2 border-dashed border-slate-400/70 z-10"
                              style={{ left: `${avgLeftPct}%` }}
                              title={`Trung bình: ${workloadChartStats.avg} việc`}
                            />
                          )}
                        </div>

                        {/* Stacked bar track */}
                        <div className="relative z-0 flex h-6 w-full items-center">
                          {totalVal > 0 ? (
                            <div
                              className="flex h-full overflow-hidden rounded-md bg-slate-100 transition-all duration-200"
                              style={{ width: `${Math.max(totalBarPct, 3)}%` }}
                            >
                              {segments
                                .filter((seg) => seg.val > 0)
                                .map((seg) => {
                                  const segShare = (seg.val / totalVal) * 100;
                                  return (
                                    <div
                                      key={seg.key}
                                      style={{ width: `${segShare}%` }}
                                      title={`${w.member.name} · ${seg.label}: ${seg.val}`}
                                      className={`flex h-full items-center justify-center text-[10px] font-mono font-semibold text-white tabular-nums transition-opacity ${seg.cls} ${
                                        seg.key === 'todo' || seg.key === 'rem' ? '!text-slate-700' : ''
                                      }`}
                                    >
                                      {segShare >= 14 ? seg.val : ''}
                                    </div>
                                  );
                                })}
                            </div>
                          ) : (
                            <div className="h-1.5 w-8 rounded-full bg-slate-200" />
                          )}
                          <span className="ml-2 font-mono text-xs font-semibold text-slate-800 tabular-nums shrink-0">
                            {totalVal}
                          </span>
                        </div>
                      </div>

                      {/* Right compact breakdown */}
                      <div className="flex items-center justify-between md:justify-end gap-3 text-xs font-mono tabular-nums">
                        {workloadChartMetric === 'open' ? (
                          <>
                            <span className={w.overdue > 0 ? 'font-semibold text-red-600' : 'text-slate-400'}>
                              Trễ {w.overdue}
                            </span>
                            <span className={w.waiting > 0 ? 'font-semibold text-amber-700' : 'text-slate-400'}>
                              Chờ {w.waiting}
                            </span>
                            <span className="text-slate-500">
                              Tuần {w.weekDone}/{w.weekTotal}
                            </span>
                          </>
                        ) : (
                          <>
                            <span className="font-semibold text-emerald-700">
                              {w.pct}%
                            </span>
                            <span className="text-slate-600">
                              {w.weekDone}/{w.weekTotal} việc
                            </span>
                            <span className={w.overdue > 0 ? 'font-semibold text-red-600' : 'text-slate-400'}>
                              Trễ {w.overdue}
                            </span>
                          </>
                        )}
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>

            {/* Active / Hovered detail footer */}
            <div className="border-t border-slate-100 pt-3 flex flex-wrap items-center justify-between gap-2 text-xs text-slate-500 min-h-[32px]">
              {activeWorkloadDetail ? (
                <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-slate-700 tabular-nums">
                  <span className="font-semibold text-slate-900">
                    {activeWorkloadDetail.member.name}:
                  </span>
                  <span>{activeWorkloadDetail.clientCount} doanh nghiệp</span>
                  <span aria-hidden="true">·</span>
                  <span>
                    <strong className="font-mono">{activeWorkloadDetail.openCount}</strong> việc đang mở (
                    <span className="text-red-600 font-medium">{activeWorkloadDetail.overdueOnly} quá hạn</span>,{' '}
                    <span className="text-amber-700 font-medium">{activeWorkloadDetail.waitingOnly} chờ khách</span>,{' '}
                    <span className="text-blue-700 font-medium">{activeWorkloadDetail.inProgressOnly} đang làm</span>,{' '}
                    {activeWorkloadDetail.todoOnly} cần làm)
                  </span>
                  <span aria-hidden="true">·</span>
                  <span>
                    Tuần {weekKey}: <strong className="font-mono">{activeWorkloadDetail.weekDone}/{activeWorkloadDetail.weekTotal}</strong> ({activeWorkloadDetail.pct}%)
                  </span>
                </div>
              ) : (
                <span>
                  Di chuột lên thanh nhân sự để xem cơ cấu chi tiết · Đường nét đứt dọc thể hiện mức tải trung bình toàn phòng.
                </span>
              )}
            </div>
          </div>
        ) : (
          <>
            {/* Mobile Workload Cards (< md) */}
            <div className="md:hidden divide-y divide-slate-100">
              {sortedWorkloadRows.map((w) => (
                <div key={w.member.id} className="p-4 space-y-2.5">
                  <div className="flex items-start justify-between gap-2">
                    <div>
                      <p className="text-[15px] font-semibold text-slate-900">{w.member.name}</p>
                      <p className="text-xs text-slate-500">
                        {w.member.position} · {w.clientCount} DN
                      </p>
                    </div>
                    <span className="font-mono text-sm font-semibold text-slate-900 tabular-nums">
                      {w.openCount} mở
                    </span>
                  </div>
                  <div className="grid grid-cols-3 gap-2 rounded-lg bg-slate-50 p-2.5 text-xs">
                    <div>
                      <p className="text-[11px] text-slate-500">Quá hạn</p>
                      <p className={`font-mono font-semibold tabular-nums ${w.overdue > 0 ? 'text-red-600' : 'text-slate-700'}`}>
                        {w.overdue}
                      </p>
                    </div>
                    <div>
                      <p className="text-[11px] text-slate-500">Chờ khách</p>
                      <p className={`font-mono font-semibold tabular-nums ${w.waiting > 0 ? 'text-amber-700' : 'text-slate-700'}`}>
                        {w.waiting}
                      </p>
                    </div>
                    <div>
                      <p className="text-[11px] text-slate-500">Tuần ({w.pct}%)</p>
                      <p className="font-mono font-semibold text-slate-900 tabular-nums">
                        {w.weekDone}/{w.weekTotal}
                      </p>
                    </div>
                  </div>
                </div>
              ))}
            </div>

            <div className="hidden md:block overflow-x-auto">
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
                {sortedWorkloadRows.map((w) => (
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
            </div>
          </>
        )}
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
              ].map((item) => (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => setRiskFilter(item.id as 'all' | 'overdue' | 'waiting')}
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
          {/* Mobile Risks Cards (< md) */}
          <div className="md:hidden flex-1">
            {visibleRisks.length === 0 ? (
              <p className="px-5 py-8 text-center text-sm text-slate-500">
                Không có nút thắt nào thuộc nhóm đang lọc.
              </p>
            ) : (
              <div className="divide-y divide-slate-100">
                {visibleRisks.slice(0, 12).map(({ task, overdue, waiting }) => {
                  const client = clientMap.get(task.clientId);
                  const member = memberMap.get(task.assigneeId);
                  return (
                    <div key={task.id} className="p-4 space-y-2.5">
                      <div className="flex items-start justify-between gap-2">
                        <div className="min-w-0 flex-1">
                          <button
                            type="button"
                            onClick={() => onEditTask(task)}
                            className="text-left text-[15px] font-semibold text-slate-900 hover:text-blue-700 leading-snug cursor-pointer"
                          >
                            {task.stepOrder}. {task.title}
                          </button>
                          <div className="mt-0.5 flex flex-wrap items-center gap-x-1.5 text-xs text-slate-500">
                            <button
                              type="button"
                              onClick={() => onNavigate('clients', task.clientId)}
                              className="font-medium text-slate-700 hover:text-blue-700 hover:underline cursor-pointer text-left"
                            >
                              {client?.name || 'Doanh nghiệp'}
                            </button>
                            <span aria-hidden="true">·</span>
                            <span>{member?.name || '—'}</span>
                            {waiting && (
                              <span className="inline-flex items-center gap-0.5 text-amber-700 font-medium">
                                · <Flag className="h-3 w-3" /> Chờ khách
                              </span>
                            )}
                          </div>
                        </div>
                        <span
                          className={`font-mono text-xs tabular-nums shrink-0 ${
                            overdue ? 'font-semibold text-red-600' : 'text-slate-600'
                          }`}
                        >
                          {formatDateVN(task.dueDate).slice(0, 5)}
                        </span>
                      </div>
                      {canEdit ? (
                        <select
                          value={task.status}
                          onChange={(e) => onQuickStatusChange(task, e.target.value as TaskStatus)}
                          className={`h-10 w-full rounded-lg border border-slate-200 bg-white px-3 text-sm font-semibold ${TASK_STATUS_STYLE[task.status]}`}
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
                    </div>
                  );
                })}
              </div>
            )}
          </div>

          <div className="hidden md:block overflow-x-auto flex-1">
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
                  {visibleRisks.slice(0, 12).map(({ task, overdue, waiting }) => {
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
          {/* Mobile Unpaid Taxes Cards (< md) */}
          <div className="md:hidden flex-1">
            {unpaidTaxes.length === 0 ? (
              <p className="px-5 py-8 text-center text-sm text-slate-500">
                Không có số thuế còn tồn đọng trong {formatPeriodLabel(periodKey)}.
              </p>
            ) : (
              <div className="divide-y divide-slate-100">
                {unpaidTaxes.slice(0, 8).map(({ record, totals }) => (
                  <div key={record.id} className="p-4 space-y-2">
                    <button
                      type="button"
                      onClick={() => onNavigate('clients', record.clientId)}
                      className="text-left text-[15px] font-semibold text-slate-900 hover:text-blue-700 cursor-pointer"
                    >
                      {clientMap.get(record.clientId)?.name || 'Doanh nghiệp'}
                    </button>
                    <div className="grid grid-cols-3 gap-2 rounded-lg bg-slate-50 p-2.5 text-xs">
                      <div>
                        <p className="text-[11px] text-slate-500">Tạm nộp</p>
                        <p className="font-mono text-slate-800 tabular-nums">
                          {formatVND(totals.totalEstimated)}
                        </p>
                      </div>
                      <div>
                        <p className="text-[11px] text-slate-500">Đã nộp</p>
                        <p className="font-mono text-emerald-700 tabular-nums">
                          {formatVND(totals.totalPaid)}
                        </p>
                      </div>
                      <div>
                        <p className="text-[11px] text-slate-500">Còn nộp</p>
                        <p className="font-mono font-semibold text-red-600 tabular-nums">
                          {formatVND(totals.remaining)}
                        </p>
                      </div>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>

          <div className="hidden md:block overflow-x-auto flex-1">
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
