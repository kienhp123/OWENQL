import React, { useMemo, useState } from 'react';
import {
  AlertCircle,
  ArrowRight,
  Database,
  Landmark,
  RefreshCw,
  Users,
} from 'lucide-react';
import {
  AccountingTask,
  ClientCompany,
  Contract,
  Invoice,
  Member,
  NavSection,
  TaskStatus,
  TaskTemplate,
  TaxRecord,
  UserRole,
} from '../types';
import {
  computeTaxTotals,
  daysUntil,
  DEFAULT_ACCOUNTING_TEMPLATES,
  formatDateVN,
  formatPeriodLabel,
  formatVND,
  getCurrentPeriodKey,
  isTaskOverdue,
  shiftPeriodKey,
  TASK_STATUS_STYLE,
  TASK_STATUSES,
} from '../utils/accounting';
import { PeriodSelector } from './PeriodSelector';

interface DashboardViewProps {
  periodKey: string;
  onChangePeriod: (p: string) => void;
  userRole: UserRole;
  clients: ClientCompany[];
  members: Member[];
  contracts: Contract[];
  invoices: Invoice[];
  tasks: AccountingTask[];
  templates: TaskTemplate[];
  taxRecords: TaxRecord[];
  seeding: boolean;
  onSeedDemo: () => void;
  onBulkGeneratePeriod: () => void;
  onQuickStatusChange: (task: AccountingTask, status: TaskStatus) => void;
  onNavigate: (section: NavSection, clientId?: string | null) => void;
  onOpenClientModal: () => void;
}

export const DashboardView: React.FC<DashboardViewProps> = ({
  periodKey,
  onChangePeriod,
  userRole,
  clients,
  members,
  contracts,
  invoices,
  tasks,
  templates,
  taxRecords,
  seeding,
  onSeedDemo,
  onBulkGeneratePeriod,
  onQuickStatusChange,
  onNavigate,
  onOpenClientModal,
}) => {
  const [attentionFilter, setAttentionFilter] = useState<'all' | 'overdue' | 'waiting'>('all');
  const canEdit = userRole === 'admin' || userRole === 'member';
  const isCurrentPeriod = periodKey === getCurrentPeriodKey();

  const activeClients = useMemo(
    () => clients.filter((c) => c.status === 'active'),
    [clients]
  );

  const unassignedClients = useMemo(
    () => activeClients.filter((c) => !c.assigneeId),
    [activeClients]
  );

  const periodTasks = useMemo(
    () => tasks.filter((t) => t.periodKey === periodKey),
    [tasks, periodKey]
  );
  const applicableTasks = useMemo(
    () => periodTasks.filter((t) => t.status !== 'Không áp dụng'),
    [periodTasks]
  );
  const doneCount = applicableTasks.filter((t) => t.status === 'Hoàn thành').length;
  const completionPct =
    applicableTasks.length > 0
      ? Math.round((doneCount / applicableTasks.length) * 100)
      : 0;

  // Previous period comparison (T-1)
  const prevPeriodKey = useMemo(() => shiftPeriodKey(periodKey, -1), [periodKey]);
  const prevPeriodStats = useMemo(() => {
    const prevApp = tasks.filter(
      (t) => t.periodKey === prevPeriodKey && t.status !== 'Không áp dụng'
    );
    if (prevApp.length === 0) return null;
    const prevDone = prevApp.filter((t) => t.status === 'Hoàn thành').length;
    return {
      pct: Math.round((prevDone / prevApp.length) * 100),
      done: prevDone,
      total: prevApp.length,
    };
  }, [tasks, prevPeriodKey]);

  const waitingCustomerTasks = useMemo(
    () => applicableTasks.filter((t) => t.status === 'Chờ khách' || t.waitingCustomer),
    [applicableTasks]
  );
  const overdueTasks = useMemo(
    () => applicableTasks.filter((t) => isTaskOverdue(t)),
    [applicableTasks]
  );

  const attentionList = useMemo(() => {
    const seen = new Set<string>();
    const combined: AccountingTask[] = [];
    for (const t of [...overdueTasks, ...waitingCustomerTasks]) {
      if (!seen.has(t.id)) {
        seen.add(t.id);
        combined.push(t);
      }
    }
    combined.sort((a, b) => (a.dueDate || '9999').localeCompare(b.dueDate || '9999'));
    if (attentionFilter === 'overdue') {
      return combined.filter((t) => isTaskOverdue(t));
    }
    if (attentionFilter === 'waiting') {
      return combined.filter((t) => t.status === 'Chờ khách' || t.waitingCustomer);
    }
    return combined;
  }, [overdueTasks, waitingCustomerTasks, attentionFilter]);

  const periodTax = useMemo(
    () => taxRecords.filter((r) => r.periodKey === periodKey),
    [taxRecords, periodKey]
  );
  const taxClientIds = useMemo(
    () => new Set(periodTax.map((r) => r.clientId)),
    [periodTax]
  );
  const missingTaxClients = useMemo(
    () => activeClients.filter((c) => !taxClientIds.has(c.id)),
    [activeClients, taxClientIds]
  );

  const taxAgg = useMemo(() => {
    return periodTax.reduce(
      (acc, r) => {
        const totals = computeTaxTotals(r);
        acc.vatEst += r.vatEstimated;
        acc.vatPaid += r.vatPaid;
        acc.pitEst += r.pitEstimated;
        acc.pitPaid += r.pitPaid;
        acc.citEst += r.citEstimated;
        acc.citPaid += r.citPaid;
        acc.totalEst += totals.totalEstimated;
        acc.totalPaid += totals.totalPaid;
        acc.remaining += totals.remaining;
        return acc;
      },
      {
        vatEst: 0,
        vatPaid: 0,
        pitEst: 0,
        pitPaid: 0,
        citEst: 0,
        citPaid: 0,
        totalEst: 0,
        totalPaid: 0,
        remaining: 0,
      }
    );
  }, [periodTax]);

  const invoiceAgg = useMemo(() => {
    const overdue = invoices.filter((i) => i.status === 'overdue');
    const unpaid = invoices.filter((i) => i.status === 'issued' || i.status === 'overdue');
    return {
      overdueCount: overdue.length,
      unpaidAmount: unpaid.reduce((s, i) => s + i.totalAmount, 0),
    };
  }, [invoices]);

  const expiringContracts = useMemo(() => {
    return contracts.filter((c) => {
      if (c.status === 'expiring') return true;
      const d = daysUntil(c.endDate);
      return d !== null && d >= 0 && d <= 45 && c.status === 'active';
    });
  }, [contracts]);

  const stepBreakdown = useMemo(() => {
    const source =
      templates.length > 0 ? templates : DEFAULT_ACCOUNTING_TEMPLATES;
    return source
      .slice()
      .sort((a, b) => a.stepOrder - b.stepOrder)
      .map((tpl) => {
        const rows = periodTasks.filter((t) => t.stepOrder === tpl.stepOrder);
        const app = rows.filter((t) => t.status !== 'Không áp dụng');
        const done = app.filter((t) => t.status === 'Hoàn thành').length;
        const waiting = app.filter((t) => t.status === 'Chờ khách' || t.waitingCustomer).length;
        const na = rows.filter((t) => t.status === 'Không áp dụng').length;
        const pct = app.length > 0 ? Math.round((done / app.length) * 100) : 0;
        return { tpl, done, total: app.length, waiting, na, pct };
      });
  }, [periodTasks, templates]);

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

  // Compact monthly staff performance snapshot (distinct from weekly GeneralPlanView)
  const staffSummary = useMemo(() => {
    return members.map((mb) => {
      const assignedClients = activeClients.filter((c) => c.assigneeId === mb.id);
      const mbTasks = applicableTasks.filter((t) => {
        if (t.assigneeId === mb.id) return true;
        if (!t.assigneeId) return clientMap.get(t.clientId)?.assigneeId === mb.id;
        return false;
      });
      const done = mbTasks.filter((t) => t.status === 'Hoàn thành').length;
      const overdue = mbTasks.filter((t) => isTaskOverdue(t)).length;
      const waiting = mbTasks.filter(
        (t) => t.status === 'Chờ khách' || t.waitingCustomer
      ).length;
      const missingTax = assignedClients.filter((c) => !taxClientIds.has(c.id)).length;
      const pct = mbTasks.length > 0 ? Math.round((done / mbTasks.length) * 100) : 0;
      return {
        member: mb,
        clientCount: assignedClients.length,
        done,
        total: mbTasks.length,
        pct,
        overdue,
        waiting,
        missingTax,
      };
    });
  }, [members, activeClients, applicableTasks, clientMap, taxClientIds]);

  if (clients.length === 0) {
    return (
      <div className="mx-auto max-w-4xl py-10">
        <div className="rounded-xl border border-slate-200 bg-white p-8 sm:p-12 text-center">
          <img
            src={`${import.meta.env.BASE_URL}assets/aistudio/logo_owen_141586aa.png`}
            alt="OWEN Ltd."
            className="mx-auto h-12 w-auto object-contain"
          />
          <h1 className="mt-5 text-2xl font-semibold tracking-tight text-slate-900">
            Chào mừng đến với OWEN Ltd.
          </h1>
          <p className="mx-auto mt-2 max-w-lg text-sm leading-relaxed text-slate-600">
            Hệ thống chưa có dữ liệu khách hàng. Bạn có thể tự thêm doanh nghiệp đầu tiên hoặc nạp
            bộ dữ liệu mẫu gồm 4 công ty, hợp đồng, hóa đơn, lịch trình 7 bước chuẩn và sổ thuế
            GTGT/TNCN/TNDN để trải nghiệm ngay.
          </p>
          <div className="mt-7 flex flex-wrap items-center justify-center gap-3">
            {userRole !== 'viewer' && (
              <button
                type="button"
                onClick={onOpenClientModal}
                className="rounded-lg bg-blue-700 px-4 py-2.5 text-sm font-semibold text-white hover:bg-blue-800 transition-colors cursor-pointer"
              >
                Thêm doanh nghiệp đầu tiên
              </button>
            )}
            {userRole === 'admin' && (
              <button
                type="button"
                disabled={seeding}
                onClick={onSeedDemo}
                className="inline-flex items-center gap-2 rounded-lg border border-slate-300 bg-white px-4 py-2.5 text-sm font-semibold text-slate-800 hover:bg-slate-50 disabled:opacity-60 transition-colors cursor-pointer"
              >
                <Database className="h-4 w-4 text-slate-500" />
                {seeding ? 'Đang khởi tạo dữ liệu mẫu...' : 'Nạp dữ liệu mẫu kế toán'}
              </button>
            )}
          </div>
        </div>
      </div>
    );
  }

  const periodDelta = prevPeriodStats ? completionPct - prevPeriodStats.pct : null;

  return (
    <div className="space-y-6">
      {/* Header Row */}
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight text-slate-900">
            Tổng quan điều hành
          </h1>
          <p className="mt-1 text-sm text-slate-500">
            Bức tranh toàn công ty trong {formatPeriodLabel(periodKey)} ·{' '}
            <span className="font-medium text-slate-700 tabular-nums">{activeClients.length}</span>{' '}
            doanh nghiệp đang hợp tác
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2.5">
          <PeriodSelector periodKey={periodKey} onChange={onChangePeriod} />
          {userRole !== 'viewer' && (
            <button
              type="button"
              onClick={onBulkGeneratePeriod}
              title={
                isCurrentPeriod
                  ? 'Kỳ hiện tại tự động khởi tạo khi mở ứng dụng — bấm để bổ sung nếu thiếu'
                  : 'Khởi tạo trước 7 đầu việc chuẩn cho kỳ đang chọn'
              }
              className={`inline-flex h-9 items-center gap-1.5 rounded-lg px-3 text-xs font-medium transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                isCurrentPeriod
                  ? 'text-slate-500 hover:bg-slate-100 hover:text-slate-800'
                  : 'border border-slate-200 bg-white font-semibold text-slate-800 hover:bg-slate-50'
              }`}
            >
              <RefreshCw className="h-3.5 w-3.5" />
              {isCurrentPeriod
                ? 'Bổ sung lịch'
                : `Tạo trước lịch ${periodKey.slice(5)}/${periodKey.slice(0, 4)}`}
            </button>
          )}
        </div>
      </div>

      {/* KPI Row — Clickable drill-down cells */}
      <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 rounded-xl border border-slate-200 bg-white divide-y sm:divide-y-0 sm:divide-x divide-slate-200 overflow-hidden">
        <button
          type="button"
          onClick={() => onNavigate('clients', null)}
          className="p-5 text-left hover:bg-slate-50/80 transition-colors cursor-pointer"
        >
          <p className="text-xs font-medium text-slate-500">Doanh nghiệp hoạt động</p>
          <p className="mt-2 font-mono text-2xl font-semibold text-slate-900 tabular-nums">
            {activeClients.length}
          </p>
          <p className="mt-1 text-xs text-slate-500 tabular-nums">
            {activeClients.filter((c) => c.taxCycle === 'monthly').length} khai tháng ·{' '}
            {activeClients.filter((c) => c.taxCycle === 'quarterly').length} khai quý
          </p>
        </button>

        <button
          type="button"
          onClick={() => onNavigate('tasks', null)}
          className="p-5 text-left hover:bg-slate-50/80 transition-colors cursor-pointer"
        >
          <p className="text-xs font-medium text-slate-500">Tiến độ công việc kỳ T</p>
          <div className="mt-2 flex items-baseline gap-2">
            <p className="font-mono text-2xl font-semibold text-slate-900 tabular-nums">
              {completionPct}%
            </p>
            {periodDelta !== null && (
              <span
                className={`font-mono text-xs font-semibold tabular-nums ${
                  periodDelta > 0
                    ? 'text-emerald-700'
                    : periodDelta < 0
                    ? 'text-red-600'
                    : 'text-slate-400'
                }`}
              >
                {periodDelta > 0 ? `+${periodDelta}%` : `${periodDelta}%`} so với T-1
              </span>
            )}
          </div>
          <p className="mt-1 text-xs text-slate-500 tabular-nums">
            {doneCount}/{applicableTasks.length} đầu việc hoàn thành
          </p>
        </button>

        <button
          type="button"
          onClick={() => onNavigate('tasks', null)}
          className="p-5 text-left hover:bg-slate-50/80 transition-colors cursor-pointer"
        >
          <p className="text-xs font-medium text-slate-500">Quá hạn / Chờ khách</p>
          <p className="mt-2 font-mono text-2xl font-semibold text-red-600 tabular-nums">
            {overdueTasks.length}
            <span className="text-slate-300 font-normal mx-1.5">/</span>
            <span className="text-amber-700">{waitingCustomerTasks.length}</span>
          </p>
          <p className="mt-1 text-xs text-slate-500">
            Việc trễ hạn · Cờ chờ chứng từ
          </p>
        </button>

        <button
          type="button"
          onClick={() => onNavigate('billing', null)}
          className="p-5 text-left hover:bg-slate-50/80 transition-colors cursor-pointer"
        >
          <p className="text-xs font-medium text-slate-500">Phải thu dịch vụ chưa thanh toán</p>
          <p className="mt-2 font-mono text-2xl font-semibold text-slate-900 tabular-nums">
            {formatVND(invoiceAgg.unpaidAmount)}
          </p>
          <p className="mt-1 text-xs text-slate-500 tabular-nums">
            {invoiceAgg.overdueCount} hóa đơn quá hạn · {expiringContracts.length} HĐ sắp hết hạn
          </p>
        </button>
      </div>

      {/* Main Split: 7-step cycle progress + Tax summary */}
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-12 items-stretch">
        {/* 7 Standard Steps Breakdown */}
        <section className="lg:col-span-7 flex flex-col rounded-xl border border-slate-200 bg-white overflow-hidden">
          <div className="flex items-center justify-between border-b border-slate-100 px-5 py-4">
            <div>
              <h2 className="text-base font-semibold text-slate-900">
                Tiến độ 7 bước chuẩn ({formatPeriodLabel(periodKey)})
              </h2>
              <p className="text-xs text-slate-500 mt-0.5">
                Bước 5 chỉ áp dụng DN khai tháng · Bước 7 chỉ bật kỳ T1, T4, T7, T10 cho DN khai quý
              </p>
            </div>
            <button
              type="button"
              onClick={() => onNavigate('tasks', null)}
              className="inline-flex items-center gap-1 text-xs font-semibold text-blue-700 hover:text-blue-800 whitespace-nowrap shrink-0 cursor-pointer"
            >
              Mở ma trận
              <ArrowRight className="h-3.5 w-3.5" />
            </button>
          </div>
          <div className="overflow-x-auto flex-1">
            <table className="w-full text-sm">
              <thead>
                <tr className="border-b border-slate-100 text-left text-xs font-medium text-slate-500">
                  <th className="py-2.5 pl-5 pr-3">Đầu việc mẫu</th>
                  <th className="py-2.5 px-3 text-right whitespace-nowrap">Hoàn thành</th>
                  <th className="py-2.5 px-3 text-right whitespace-nowrap">Chờ khách</th>
                  <th className="py-2.5 pl-3 pr-5 text-right whitespace-nowrap">Tỷ lệ</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {stepBreakdown.map(({ tpl, done, total, waiting, na, pct }) => (
                  <tr key={tpl.stepOrder} className="hover:bg-slate-50/70 transition-colors">
                    <td className="py-3 pl-5 pr-3">
                      <div className="font-medium text-slate-900">
                        {tpl.stepOrder}. {tpl.title}
                      </div>
                      <div className="text-xs text-slate-500">
                        {tpl.dueMonthOffset === 0 ? `Ngày ${tpl.dueDay} tháng T` : `Ngày ${tpl.dueDay} tháng T+1`}
                        {na > 0 ? ` · ${na} DN không áp dụng` : ''}
                      </div>
                    </td>
                    <td className="py-3 px-3 text-right font-mono text-xs text-slate-700 tabular-nums whitespace-nowrap">
                      {done}/{total}
                    </td>
                    <td className="py-3 px-3 text-right font-mono text-xs tabular-nums whitespace-nowrap">
                      <span className={waiting > 0 ? 'font-semibold text-amber-700' : 'text-slate-400'}>
                        {waiting}
                      </span>
                    </td>
                    <td className="py-3 pl-3 pr-5 w-36">
                      <div className="flex items-center justify-end gap-2">
                        <div className="h-1.5 w-16 rounded-full bg-slate-100 overflow-hidden shrink-0">
                          <div
                            className={`h-full rounded-full ${
                              pct === 100
                                ? 'bg-emerald-600'
                                : pct > 0
                                ? 'bg-blue-600'
                                : 'bg-slate-200'
                            }`}
                            style={{ width: `${pct}%` }}
                          />
                        </div>
                        <span className="font-mono text-xs font-medium text-slate-700 tabular-nums w-8 text-right">
                          {pct}%
                        </span>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>

        {/* Tax Summary Card (Item #8) */}
        <section className="lg:col-span-5 flex flex-col rounded-xl border border-slate-200 bg-white overflow-hidden">
          <div className="flex items-center justify-between border-b border-slate-100 px-5 py-4">
            <div>
              <h2 className="text-base font-semibold text-slate-900">
                Tổng hợp thuế kỳ {periodKey.slice(5)}/{periodKey.slice(0, 4)}
              </h2>
              <p className="text-xs text-slate-500 mt-0.5 tabular-nums">
                {missingTaxClients.length > 0 ? (
                  <button
                    type="button"
                    onClick={() => onNavigate('taxes', null)}
                    className="font-medium text-amber-700 hover:underline cursor-pointer"
                  >
                    Còn {missingTaxClients.length}/{activeClients.length} DN chưa nhập thuế kỳ T
                  </button>
                ) : (
                  <span className="text-emerald-700 font-medium">
                    Đã nhập đủ số thuế cho {activeClients.length}/{activeClients.length} DN
                  </span>
                )}
              </p>
            </div>
            <button
              type="button"
              onClick={() => onNavigate('taxes', null)}
              className="inline-flex items-center gap-1 text-xs font-semibold text-blue-700 hover:text-blue-800 whitespace-nowrap shrink-0 cursor-pointer"
            >
              Chi tiết
              <ArrowRight className="h-3.5 w-3.5" />
            </button>
          </div>

          {periodTax.length === 0 ? (
            <div className="flex-1 flex flex-col items-center justify-center px-6 py-12 text-center">
              <div className="flex h-10 w-10 items-center justify-center rounded-lg bg-slate-100 text-slate-500">
                <Landmark className="h-5 w-5" />
              </div>
              <p className="mt-3 text-sm font-medium text-slate-900">
                Chưa có số liệu thuế kỳ {periodKey.slice(5)}/{periodKey.slice(0, 4)}
              </p>
              <p className="mt-1 text-xs text-slate-500 max-w-xs">
                Cập nhật số tạm nộp và đã nộp thuế GTGT, TNCN, TNDN cho từng doanh nghiệp trong Sổ thuế.
              </p>
              <button
                type="button"
                onClick={() => onNavigate('taxes', null)}
                className="mt-4 rounded-lg border border-slate-200 bg-white px-3.5 py-2 text-xs font-semibold text-blue-700 hover:bg-blue-50 cursor-pointer"
              >
                Mở Sổ thuế
              </button>
            </div>
          ) : (
            <div className="p-5 flex-1 flex flex-col justify-between space-y-5">
              <div className="divide-y divide-slate-100 text-sm">
                {(() => {
                  const rows = [
                    { label: 'Thuế GTGT', est: taxAgg.vatEst, paid: taxAgg.vatPaid },
                    { label: 'Thuế TNCN', est: taxAgg.pitEst, paid: taxAgg.pitPaid },
                    { label: 'Thuế TNDN', est: taxAgg.citEst, paid: taxAgg.citPaid },
                  ];
                  const maxVal = Math.max(1, ...rows.flatMap((r) => [r.est, r.paid]));
                  return rows.map((row) => {
                    const diff = row.est - row.paid;
                    const estPct = Math.min(100, Math.round((row.est / maxVal) * 100));
                    const paidPct = Math.min(100, Math.round((row.paid / maxVal) * 100));
                    return (
                      <div key={row.label} className="py-3 first:pt-0 space-y-1.5">
                        <div className="flex items-center justify-between">
                          <span className="font-medium text-slate-900">{row.label}</span>
                          <span
                            className={`font-mono text-xs font-semibold tabular-nums ${
                              diff > 0
                                ? 'text-red-600'
                                : diff < 0
                                ? 'text-blue-700'
                                : 'text-emerald-700'
                            }`}
                          >
                            {diff > 0
                              ? `Còn nộp ${formatVND(diff)}`
                              : diff < 0
                              ? `Nộp dư ${formatVND(Math.abs(diff))}`
                              : 'Đã nộp đủ'}
                          </span>
                        </div>
                        <div className="space-y-1">
                          <div className="h-1.5 w-full rounded-full bg-slate-100 overflow-hidden">
                            <div
                              className="h-full rounded-full bg-slate-300 transition-all"
                              style={{ width: `${estPct}%` }}
                            />
                          </div>
                          <div className="h-1.5 w-full rounded-full bg-slate-100 overflow-hidden">
                            <div
                              className={`h-full rounded-full transition-all ${
                                row.paid >= row.est && row.est > 0
                                  ? 'bg-emerald-600'
                                  : 'bg-blue-600'
                              }`}
                              style={{ width: `${paidPct}%` }}
                            />
                          </div>
                        </div>
                        <div className="flex items-center justify-between text-xs text-slate-500 tabular-nums">
                          <span className="inline-flex items-center gap-1.5">
                            <span className="h-2 w-2 rounded-sm bg-slate-300 shrink-0" />
                            Tạm nộp: {formatVND(row.est)}
                          </span>
                          <span className="inline-flex items-center gap-1.5">
                            <span
                              className={`h-2 w-2 rounded-sm shrink-0 ${
                                row.paid >= row.est && row.est > 0
                                  ? 'bg-emerald-600'
                                  : 'bg-blue-600'
                              }`}
                            />
                            Đã nộp: {formatVND(row.paid)}
                          </span>
                        </div>
                      </div>
                    );
                  });
                })()}
              </div>

              <div className="rounded-lg bg-slate-50 border border-slate-100 p-4 space-y-2 text-sm">
                <div className="flex items-center justify-between">
                  <span className="text-slate-600">Tổng tạm nộp</span>
                  <span className="font-mono font-semibold text-slate-900 tabular-nums">
                    {formatVND(taxAgg.totalEst)}
                  </span>
                </div>
                <div className="flex items-center justify-between">
                  <span className="text-slate-600">Tổng đã nộp</span>
                  <span className="font-mono font-semibold text-emerald-700 tabular-nums">
                    {formatVND(taxAgg.totalPaid)}
                  </span>
                </div>
                <div className="border-t border-slate-200 pt-2 flex items-center justify-between">
                  <span className="font-semibold text-slate-900">Còn phải nộp</span>
                  <span
                    className={`font-mono font-semibold tabular-nums ${
                      taxAgg.remaining > 0 ? 'text-red-600' : 'text-emerald-700'
                    }`}
                  >
                    {formatVND(taxAgg.remaining)}
                  </span>
                </div>
              </div>
            </div>
          )}
        </section>
      </div>

      {/* Compact Monthly Staff Performance Snapshot */}
      <section className="rounded-xl border border-slate-200 bg-white overflow-hidden">
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-100 px-5 py-4">
          <div className="flex items-center gap-2">
            <Users className="h-4 w-4 text-blue-700 shrink-0" />
            <div>
              <h2 className="text-base font-semibold text-slate-900">
                Hiệu suất nhân sự ({formatPeriodLabel(periodKey)})
              </h2>
              <p className="text-xs text-slate-500 mt-0.5">
                Tổng hợp nhanh theo kỳ tháng ·{' '}
                {unassignedClients.length > 0 ? (
                  <button
                    type="button"
                    onClick={() => onNavigate('clients', null)}
                    className="font-medium text-amber-700 hover:underline cursor-pointer"
                  >
                    {unassignedClients.length} DN chưa phân công kế toán
                  </button>
                ) : (
                  <span>Toàn bộ {activeClients.length} DN đã được phân công</span>
                )}
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={() => onNavigate('general-plan', null)}
            className="inline-flex items-center gap-1 text-xs font-semibold text-blue-700 hover:text-blue-800 whitespace-nowrap shrink-0 cursor-pointer"
          >
            Điều phối tuần
            <ArrowRight className="h-3.5 w-3.5" />
          </button>
        </div>

        <div className="overflow-x-auto">
          {staffSummary.length === 0 ? (
            <p className="px-5 py-8 text-center text-sm text-slate-500">
              Chưa có nhân sự kế toán nào. Thêm nhân sự trong mục Nhân sự để phân công khách hàng.
            </p>
          ) : (
            <table className="w-full text-sm">
              <thead>
                <tr className="border-b border-slate-100 bg-slate-50/70 text-left text-xs font-medium text-slate-500">
                  <th className="py-2.5 pl-5 pr-3">Kế toán viên</th>
                  <th className="py-2.5 px-3 text-right whitespace-nowrap">DN phụ trách</th>
                  <th className="py-2.5 px-3 text-right whitespace-nowrap">Tiến độ kỳ T</th>
                  <th className="py-2.5 px-3 text-right whitespace-nowrap">Quá hạn / Chờ</th>
                  <th className="py-2.5 pl-3 pr-5 text-right whitespace-nowrap">Thuế chưa nhập</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {staffSummary.map((s) => (
                  <tr key={s.member.id} className="hover:bg-slate-50/70 transition-colors">
                    <td className="py-3 pl-5 pr-3">
                      <div className="font-semibold text-slate-900">{s.member.name}</div>
                      <div className="text-xs text-slate-500">{s.member.position}</div>
                    </td>
                    <td className="py-3 px-3 text-right font-mono text-xs text-slate-700 tabular-nums whitespace-nowrap">
                      {s.clientCount}
                    </td>
                    <td className="py-3 px-3 w-44">
                      <div className="flex items-center justify-end gap-2">
                        <div className="h-1.5 w-16 rounded-full bg-slate-100 overflow-hidden shrink-0">
                          <div
                            className={`h-full rounded-full ${
                              s.pct === 100 && s.total > 0
                                ? 'bg-emerald-600'
                                : s.pct > 0
                                ? 'bg-blue-600'
                                : 'bg-slate-200'
                            }`}
                            style={{ width: `${s.pct}%` }}
                          />
                        </div>
                        <span className="font-mono text-xs text-slate-700 tabular-nums whitespace-nowrap">
                          {s.total > 0 ? `${s.done}/${s.total}` : '—'}
                        </span>
                      </div>
                    </td>
                    <td className="py-3 px-3 text-right font-mono text-xs tabular-nums whitespace-nowrap">
                      <span className={s.overdue > 0 ? 'font-semibold text-red-600' : 'text-slate-400'}>
                        {s.overdue}
                      </span>
                      <span className="mx-1 text-slate-300">/</span>
                      <span className={s.waiting > 0 ? 'font-semibold text-amber-700' : 'text-slate-400'}>
                        {s.waiting}
                      </span>
                    </td>
                    <td className="py-3 pl-3 pr-5 text-right font-mono text-xs tabular-nums whitespace-nowrap">
                      {s.missingTax > 0 ? (
                        <span className="font-semibold text-amber-700">{s.missingTax} DN</span>
                      ) : (
                        <span className="text-emerald-700 font-medium">Đủ</span>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </div>
      </section>

      {/* Bottom Row: Attention Tasks (Waiting Customer / Overdue) with filter & quick status */}
      <section className="rounded-xl border border-slate-200 bg-white overflow-hidden">
        <div className="flex flex-col gap-2.5 sm:flex-row sm:items-center sm:justify-between border-b border-slate-100 px-5 py-4">
          <div className="flex items-center gap-2">
            <AlertCircle className="h-4 w-4 text-amber-600 shrink-0" />
            <h2 className="text-base font-semibold text-slate-900">
              Đầu việc cần ưu tiên xử lý ({overdueTasks.length + waitingCustomerTasks.length > 0 ? 'Chờ khách / Quá hạn' : 'Ổn định'})
            </h2>
          </div>
          <div className="flex flex-wrap items-center gap-3">
            <div className="inline-flex rounded-lg bg-slate-100 p-0.5">
              {[
                { id: 'all', label: 'Tất cả' },
                { id: 'overdue', label: `Quá hạn (${overdueTasks.length})` },
                { id: 'waiting', label: `Chờ khách (${waitingCustomerTasks.length})` },
              ].map((item) => (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => setAttentionFilter(item.id as 'all' | 'overdue' | 'waiting')}
                  className={`rounded-md px-2.5 py-1 text-[11px] font-medium cursor-pointer whitespace-nowrap ${
                    attentionFilter === item.id
                      ? 'bg-white text-slate-900 shadow-sm'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  {item.label}
                </button>
              ))}
            </div>
            <button
              type="button"
              onClick={() => onNavigate('tasks', null)}
              className="text-xs font-semibold text-blue-700 hover:text-blue-800 whitespace-nowrap cursor-pointer"
            >
              Xem tất cả
            </button>
          </div>
        </div>

        <div className="overflow-x-auto">
          {attentionList.length === 0 ? (
            <p className="px-5 py-8 text-center text-sm text-slate-500">
              Không có đầu việc nào thuộc nhóm đang lọc trong {formatPeriodLabel(periodKey)}.
            </p>
          ) : (
            <table className="w-full text-sm">
              <thead>
                <tr className="border-b border-slate-100 text-left text-xs font-medium text-slate-500">
                  <th className="py-2.5 pl-5 pr-3">Doanh nghiệp</th>
                  <th className="py-2.5 px-3">Đầu việc</th>
                  <th className="py-2.5 px-3">Phụ trách</th>
                  <th className="py-2.5 px-3 whitespace-nowrap">Hạn chót</th>
                  <th className="py-2.5 pl-3 pr-5 text-right whitespace-nowrap">Trạng thái</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {attentionList.slice(0, 8).map((task) => {
                  const client = clientMap.get(task.clientId);
                  const member = memberMap.get(task.assigneeId);
                  const overdue = isTaskOverdue(task);
                  return (
                    <tr key={task.id} className="hover:bg-slate-50/70 transition-colors">
                      <td className="py-3 pl-5 pr-3">
                        <button
                          type="button"
                          onClick={() => onNavigate('clients', task.clientId)}
                          className="font-medium text-slate-900 hover:text-blue-700 text-left cursor-pointer"
                        >
                          {client?.name || 'Doanh nghiệp'}
                        </button>
                      </td>
                      <td className="py-3 px-3 text-slate-700">
                        {task.stepOrder}. {task.title}
                      </td>
                      <td className="py-3 px-3 text-xs text-slate-600">
                        {member?.name || 'Chưa phân công'}
                      </td>
                      <td
                        className={`py-3 px-3 font-mono text-xs tabular-nums whitespace-nowrap ${
                          overdue ? 'font-semibold text-red-600' : 'text-slate-600'
                        }`}
                      >
                        {formatDateVN(task.dueDate)}
                        {overdue ? ' · Trễ hạn' : ''}
                      </td>
                      <td className="py-3 pl-3 pr-5 text-right whitespace-nowrap">
                        {canEdit ? (
                          <select
                            value={task.status}
                            onChange={(e) =>
                              onQuickStatusChange(task, e.target.value as TaskStatus)
                            }
                            className={`h-7 rounded-md border border-slate-200 bg-white px-2 text-xs font-semibold focus:border-blue-600 focus:outline-none ${TASK_STATUS_STYLE[task.status]}`}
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
    </div>
  );
};
