import React, { useMemo } from 'react';
import {
  AlertCircle,
  ArrowRight,
  Building2,
  Database,
  RefreshCw,
} from 'lucide-react';
import {
  AccountingTask,
  ClientCompany,
  Contract,
  Invoice,
  Member,
  NavSection,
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
  isTaskOverdue,
  TASK_STATUS_STYLE,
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
  onNavigate,
  onOpenClientModal,
}) => {
  const activeClients = useMemo(
    () => clients.filter((c) => c.status === 'active'),
    [clients]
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
  const waitingCustomerTasks = applicableTasks.filter(
    (t) => t.status === 'Chờ khách' || t.waitingCustomer
  );
  const overdueTasks = applicableTasks.filter((t) => isTaskOverdue(t));

  const periodTax = useMemo(
    () => taxRecords.filter((r) => r.periodKey === periodKey),
    [taxRecords, periodKey]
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
    const paid = invoices.filter((i) => i.status === 'paid');
    return {
      overdueCount: overdue.length,
      unpaidAmount: unpaid.reduce((s, i) => s + i.totalAmount, 0),
      paidAmount: paid.reduce((s, i) => s + i.totalAmount, 0),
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

  if (clients.length === 0) {
    return (
      <div className="mx-auto max-w-4xl py-10">
        <div className="rounded-xl border border-slate-200 bg-white p-8 sm:p-12 text-center">
          <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-xl bg-blue-50 text-blue-700">
            <Building2 className="h-6 w-6" />
          </div>
          <h1 className="mt-5 text-2xl font-semibold tracking-tight text-slate-900">
            Chào mừng đến với Sổ Kế Toán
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

  return (
    <div className="space-y-6">
      {/* Header Row */}
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight text-slate-900">
            Tổng quan điều hành
          </h1>
          <p className="mt-1 text-sm text-slate-500">
            Theo dõi tiến độ {formatPeriodLabel(periodKey)}, tình trạng chứng từ và nghĩa vụ thuế của{' '}
            <span className="font-medium text-slate-700 tabular-nums">{activeClients.length}</span>{' '}
            doanh nghiệp đang hợp tác.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2.5">
          <PeriodSelector periodKey={periodKey} onChange={onChangePeriod} />
          {userRole !== 'viewer' && (
            <button
              type="button"
              onClick={onBulkGeneratePeriod}
              className="inline-flex h-9 items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 text-xs font-semibold text-slate-800 hover:bg-slate-50 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              <RefreshCw className="h-3.5 w-3.5 text-slate-500" />
              Khởi tạo lịch {periodKey.slice(5)}/{periodKey.slice(0, 4)}
            </button>
          )}
        </div>
      </div>

      {/* KPI Row — Single elevation flat cells divided cleanly */}
      <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 rounded-xl border border-slate-200 bg-white divide-y sm:divide-y-0 sm:divide-x divide-slate-200">
        <div className="p-5">
          <p className="text-xs font-medium text-slate-500">Doanh nghiệp hoạt động</p>
          <p className="mt-2 font-mono text-2xl font-semibold text-slate-900 tabular-nums">
            {activeClients.length}
          </p>
          <p className="mt-1 text-xs text-slate-500 tabular-nums">
            {activeClients.filter((c) => c.taxCycle === 'monthly').length} khai tháng ·{' '}
            {activeClients.filter((c) => c.taxCycle === 'quarterly').length} khai quý
          </p>
        </div>

        <div className="p-5">
          <p className="text-xs font-medium text-slate-500">Tiến độ công việc kỳ T</p>
          <p className="mt-2 font-mono text-2xl font-semibold text-slate-900 tabular-nums">
            {completionPct}%
          </p>
          <p className="mt-1 text-xs text-slate-500 tabular-nums">
            {doneCount}/{applicableTasks.length} đầu việc hoàn thành
          </p>
        </div>

        <div className="p-5">
          <p className="text-xs font-medium text-slate-500">Chờ khách &amp; Quá hạn</p>
          <p className="mt-2 font-mono text-2xl font-semibold text-amber-700 tabular-nums">
            {waitingCustomerTasks.length}
            <span className="text-slate-300 font-normal mx-1.5">/</span>
            <span className="text-red-600">{overdueTasks.length}</span>
          </p>
          <p className="mt-1 text-xs text-slate-500">
            Cờ chờ chứng từ · Việc trễ hạn
          </p>
        </div>

        <div className="p-5">
          <p className="text-xs font-medium text-slate-500">Phải thu dịch vụ chưa thanh toán</p>
          <p className="mt-2 font-mono text-2xl font-semibold text-slate-900 tabular-nums">
            {formatVND(invoiceAgg.unpaidAmount)}
          </p>
          <p className="mt-1 text-xs text-slate-500 tabular-nums">
            {invoiceAgg.overdueCount} hóa đơn quá hạn · {expiringContracts.length} HĐ sắp hết hạn
          </p>
        </div>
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
              <p className="text-xs text-slate-500 mt-0.5">
                Mục 8: Thuế GTGT, TNCN và TNDN tạm nộp &amp; đã nộp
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
          <div className="p-5 flex-1 flex flex-col justify-between space-y-5">
            <div className="divide-y divide-slate-100 text-sm">
              {[
                { label: 'Thuế GTGT', est: taxAgg.vatEst, paid: taxAgg.vatPaid },
                { label: 'Thuế TNCN', est: taxAgg.pitEst, paid: taxAgg.pitPaid },
                { label: 'Thuế TNDN', est: taxAgg.citEst, paid: taxAgg.citPaid },
              ].map((row) => {
                const diff = row.est - row.paid;
                return (
                  <div key={row.label} className="py-3 first:pt-0">
                    <div className="flex items-center justify-between">
                      <span className="font-medium text-slate-900">{row.label}</span>
                      <span
                        className={`font-mono text-xs font-semibold tabular-nums ${
                          diff > 0 ? 'text-red-600' : diff < 0 ? 'text-blue-700' : 'text-emerald-700'
                        }`}
                      >
                        {diff > 0 ? `Còn nộp ${formatVND(diff)}` : diff < 0 ? `Nộp dư ${formatVND(Math.abs(diff))}` : 'Đã nộp đủ'}
                      </span>
                    </div>
                    <div className="mt-1 flex items-center justify-between text-xs text-slate-500 tabular-nums">
                      <span>Tạm nộp: {formatVND(row.est)}</span>
                      <span>Đã nộp: {formatVND(row.paid)}</span>
                    </div>
                  </div>
                );
              })}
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
        </section>
      </div>

      {/* Bottom Row: Attention Tasks (Waiting Customer / Overdue) */}
      <section className="rounded-xl border border-slate-200 bg-white overflow-hidden">
        <div className="flex items-center justify-between border-b border-slate-100 px-5 py-4">
          <div className="flex items-center gap-2">
            <AlertCircle className="h-4 w-4 text-amber-600 shrink-0" />
            <h2 className="text-base font-semibold text-slate-900">
              Đầu việc cần ưu tiên xử lý ({waitingCustomerTasks.length + overdueTasks.length > 0 ? 'Chờ khách / Quá hạn' : 'Ổn định'})
            </h2>
          </div>
          <button
            type="button"
            onClick={() => onNavigate('tasks', null)}
            className="text-xs font-semibold text-blue-700 hover:text-blue-800 whitespace-nowrap cursor-pointer"
          >
            Xem tất cả
          </button>
        </div>

        <div className="overflow-x-auto">
          {(() => {
            const attentionIds = new Set<string>();
            const list: AccountingTask[] = [];
            for (const t of [...waitingCustomerTasks, ...overdueTasks]) {
              if (!attentionIds.has(t.id)) {
                attentionIds.add(t.id);
                list.push(t);
              }
            }
            if (list.length === 0) {
              return (
                <p className="px-5 py-8 text-center text-sm text-slate-500">
                  Không có đầu việc quá hạn hoặc đang bị gắn cờ Chờ khách trong {formatPeriodLabel(periodKey)}.
                </p>
              );
            }
            return (
              <table className="w-full text-sm">
                <thead>
                  <tr className="border-b border-slate-100 text-left text-xs font-medium text-slate-500">
                    <th className="py-2.5 pl-5 pr-3">Doanh nghiệp</th>
                    <th className="py-2.5 px-3">Đầu việc</th>
                    <th className="py-2.5 px-3">Phụ trách</th>
                    <th className="py-2.5 px-3 whitespace-nowrap">Hạn chót</th>
                    <th className="py-2.5 pl-3 pr-5 whitespace-nowrap">Trạng thái</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {list.slice(0, 8).map((task) => {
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
                        <td className="py-3 pl-3 pr-5 text-xs font-semibold whitespace-nowrap">
                          <span className={TASK_STATUS_STYLE[task.status]}>{task.status}</span>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            );
          })()}
        </div>
      </section>
    </div>
  );
};
