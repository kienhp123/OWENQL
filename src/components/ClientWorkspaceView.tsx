import React, { useMemo, useState } from 'react';
import {
  ArrowLeft,
  Flag,
  LayoutGrid,
  Pencil,
  Plus,
  RefreshCw,
  Trash2,
} from 'lucide-react';
import {
  AccountingTask,
  ClientCompany,
  Contract,
  Invoice,
  Member,
  TaskStatus,
  TaxRecord,
  UserRole,
} from '../types';
import {
  CLIENT_STATUS_LABELS,
  computeTaxTotals,
  CONTRACT_STATUS_LABELS,
  formatDateVN,
  formatPeriodLabel,
  formatVND,
  getActualVsDueLabel,
  INVOICE_STATUS_LABELS,
  isTaskOverdue,
  TASK_STATUSES,
} from '../utils/accounting';
import { PeriodSelector } from './PeriodSelector';

interface ClientWorkspaceViewProps {
  client: ClientCompany;
  periodKey: string;
  onChangePeriod: (p: string) => void;
  userRole: UserRole;
  members: Member[];
  contracts: Contract[];
  invoices: Invoice[];
  tasks: AccountingTask[];
  taxRecords: TaxRecord[];
  onBack: () => void;
  onEditClient: (client: ClientCompany) => void;
  onDeleteClient: (client: ClientCompany) => void;
  onGenerateTasksForClient: (client: ClientCompany) => void;
  onQuickStatusChange: (task: AccountingTask, status: TaskStatus) => void;
  onUpdateCompletedDate: (task: AccountingTask, completedAt: string) => void;
  onEditTask: (task: AccountingTask) => void;
  onAddContract: (clientId: string) => void;
  onEditContract: (contract: Contract) => void;
  onAddInvoice: (clientId: string) => void;
  onEditInvoice: (invoice: Invoice) => void;
  onAddOrEditTax: (clientId: string, existing?: TaxRecord) => void;
}

type ClientTab = 'schedule' | 'contracts' | 'invoices' | 'taxes';

const CLIENT_KANBAN_THEME: Record<
  TaskStatus,
  {
    column: string;
    columnActive: string;
    header: string;
    card: string;
    badge: string;
    select: string;
    bar: string;
    short: string;
  }
> = {
  'Cần làm': {
    column: 'border-slate-300 bg-slate-100/80',
    columnActive: 'border-slate-600 bg-slate-200/70 ring-2 ring-slate-400/50',
    header: 'bg-slate-700 text-white',
    card: 'border-slate-300/90 hover:border-slate-400',
    badge: 'bg-slate-100 text-slate-700',
    select: 'bg-slate-100 border-slate-300 text-slate-800',
    bar: 'bg-slate-500',
    short: 'Cần làm',
  },
  'Đang thực hiện': {
    column: 'border-blue-300 bg-blue-50/80',
    columnActive: 'border-blue-600 bg-blue-100/75 ring-2 ring-blue-400/50',
    header: 'bg-blue-700 text-white',
    card: 'border-blue-200 hover:border-blue-400',
    badge: 'bg-blue-100 text-blue-800',
    select: 'bg-blue-50 border-blue-300 text-blue-800',
    bar: 'bg-blue-600',
    short: 'Đang làm',
  },
  'Chờ khách': {
    column: 'border-amber-300 bg-amber-50/85',
    columnActive: 'border-amber-600 bg-amber-100/75 ring-2 ring-amber-400/50',
    header: 'bg-amber-600 text-white',
    card: 'border-amber-200 hover:border-amber-400',
    badge: 'bg-amber-100 text-amber-800',
    select: 'bg-amber-50 border-amber-300 text-amber-900',
    bar: 'bg-amber-500',
    short: 'Chờ khách',
  },
  'Hoàn thành': {
    column: 'border-emerald-300 bg-emerald-50/80',
    columnActive: 'border-emerald-600 bg-emerald-100/75 ring-2 ring-emerald-400/50',
    header: 'bg-emerald-700 text-white',
    card: 'border-emerald-200 hover:border-emerald-400',
    badge: 'bg-emerald-100 text-emerald-800',
    select: 'bg-emerald-50 border-emerald-300 text-emerald-800',
    bar: 'bg-emerald-600',
    short: 'Xong',
  },
  'Không áp dụng': {
    column: 'border-zinc-300 bg-zinc-100/70',
    columnActive: 'border-zinc-500 bg-zinc-200/70 ring-2 ring-zinc-400/50',
    header: 'bg-zinc-500 text-white',
    card: 'border-zinc-200 hover:border-zinc-300 opacity-75',
    badge: 'bg-zinc-100 text-zinc-600',
    select: 'bg-zinc-100 border-zinc-200 text-zinc-500',
    bar: 'bg-zinc-400',
    short: 'K.ÁD',
  },
};

export const ClientWorkspaceView: React.FC<ClientWorkspaceViewProps> = ({
  client,
  periodKey,
  onChangePeriod,
  userRole,
  members,
  contracts,
  invoices,
  tasks,
  taxRecords,
  onBack,
  onEditClient,
  onDeleteClient,
  onGenerateTasksForClient,
  onQuickStatusChange,
  onUpdateCompletedDate,
  onEditTask,
  onAddContract,
  onEditContract,
  onAddInvoice,
  onEditInvoice,
  onAddOrEditTax,
}) => {
  const [tab, setTab] = useState<ClientTab>('schedule');
  const [dragTaskId, setDragTaskId] = useState<string | null>(null);
  const [dragOverCol, setDragOverCol] = useState<TaskStatus | null>(null);
  const [mobileKanbanTab, setMobileKanbanTab] = useState<TaskStatus>('Đang thực hiện');
  const canEdit = userRole === 'admin' || (userRole === 'member' && client.status !== 'closed');
  const isAdmin = userRole === 'admin';
  const isMember = userRole === 'member';
  const effectiveTab: ClientTab =
    isMember && (tab === 'contracts' || tab === 'invoices') ? 'schedule' : tab;

  const member = members.find((m) => m.id === client.assigneeId);

  const clientPeriodTasks = useMemo(
    () =>
      tasks
        .filter((t) => t.clientId === client.id && t.periodKey === periodKey)
        .sort((a, b) => a.stepOrder - b.stepOrder),
    [tasks, client.id, periodKey]
  );

  const clientContracts = useMemo(
    () => contracts.filter((c) => c.clientId === client.id),
    [contracts, client.id]
  );

  const clientInvoices = useMemo(
    () => invoices.filter((i) => i.clientId === client.id),
    [invoices, client.id]
  );

  const clientTaxes = useMemo(
    () =>
      taxRecords
        .filter((r) => r.clientId === client.id)
        .sort((a, b) => b.periodKey.localeCompare(a.periodKey)),
    [taxRecords, client.id]
  );

  const currentPeriodTax = clientTaxes.find((t) => t.periodKey === periodKey);

  return (
    <div className="space-y-6">
      {/* Header Card */}
      <div className="rounded-xl border border-slate-200 bg-white p-5 sm:p-6">
        <div className="flex flex-col gap-4 lg:flex-row lg:items-start lg:justify-between">
          <div className="min-w-0">
            <button
              type="button"
              onClick={onBack}
              className="mb-3 inline-flex items-center gap-1.5 text-xs font-medium text-slate-500 hover:text-slate-900 cursor-pointer"
            >
              <ArrowLeft className="h-3.5 w-3.5" />
              Quay lại danh sách
            </button>
            <h1 className="text-xl sm:text-2xl font-semibold tracking-tight text-slate-900">
              {client.name}
            </h1>
            <div className="mt-2 flex flex-wrap items-center gap-x-2 gap-y-1 text-xs text-slate-500">
              <span className="font-mono text-slate-700 tabular-nums">MST: {client.taxCode}</span>
              <span aria-hidden="true">·</span>
              <span>
                Chu kỳ khai: <strong className="font-medium text-slate-700">{client.taxCycle === 'monthly' ? 'Hàng tháng' : 'Theo quý'}</strong>
              </span>
              <span aria-hidden="true">·</span>
              <span>
                Phụ trách: <strong className="font-medium text-slate-700">{member?.name || 'Chưa phân công'}</strong>
              </span>
              <span aria-hidden="true">·</span>
              <span
                className={
                  client.status === 'active'
                    ? 'text-emerald-700 font-medium'
                    : client.status === 'paused'
                    ? 'text-amber-700 font-medium'
                    : 'text-slate-500 font-medium'
                }
              >
                {CLIENT_STATUS_LABELS[client.status]}
              </span>
            </div>
            {(client.contactName || client.contactPhone || client.address) && (
              <p className="mt-2 text-xs text-slate-500">
                {[client.contactName, client.contactPhone, client.contactEmail, client.address]
                  .filter(Boolean)
                  .join(' · ')}
              </p>
            )}
          </div>

          <div className="flex flex-wrap items-center gap-2 shrink-0">
            <PeriodSelector periodKey={periodKey} onChange={onChangePeriod} />
            {canEdit && (
              <button
                type="button"
                onClick={() => onEditClient(client)}
                className="inline-flex h-9 items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 text-xs font-semibold text-slate-700 hover:bg-slate-50 cursor-pointer whitespace-nowrap"
              >
                <Pencil className="h-3.5 w-3.5" />
                Sửa hồ sơ
              </button>
            )}
            {isAdmin && (
              <button
                type="button"
                onClick={() => onDeleteClient(client)}
                className="inline-flex h-9 w-9 items-center justify-center rounded-lg border border-slate-200 bg-white text-slate-500 hover:border-red-200 hover:bg-red-50 hover:text-red-600 cursor-pointer"
                title="Xóa doanh nghiệp"
              >
                <Trash2 className="h-4 w-4" />
              </button>
            )}
          </div>
        </div>

        {/* Tab Strip */}
        <div className="mt-5 flex gap-1.5 overflow-x-auto border-t border-slate-100 pt-4 pb-1">
          {[
            { id: 'schedule', label: `Lịch trình kỳ ${periodKey.slice(5)}/${periodKey.slice(0, 4)}` },
            ...(!isMember
              ? [
                  { id: 'contracts', label: `Hợp đồng (${clientContracts.length})` },
                  { id: 'invoices', label: `Hóa đơn (${clientInvoices.length})` },
                ]
              : []),
            { id: 'taxes', label: `Thuế GTGT · TNCN · TNDN (${clientTaxes.length})` },
          ].map((item) => (
            <button
              key={item.id}
              type="button"
              onClick={() => setTab(item.id as ClientTab)}
              className={`min-h-[40px] sm:min-h-0 shrink-0 rounded-lg px-3.5 py-2 text-sm sm:text-xs font-semibold transition-colors cursor-pointer whitespace-nowrap ${
                effectiveTab === item.id
                  ? 'bg-slate-900 text-white'
                  : 'text-slate-600 hover:bg-slate-100 hover:text-slate-900'
              }`}
            >
              {item.label}
            </button>
          ))}
        </div>
      </div>

      {/* TAB 1: WORKFLOW SCHEDULE + KANBAN */}
      {effectiveTab === 'schedule' && (
        <div className="space-y-5">
          <section className="rounded-xl border border-slate-200 bg-white overflow-hidden">
          <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between border-b border-slate-100 px-5 py-4">
            <div>
              <h2 className="text-base font-semibold text-slate-900">
                Công việc mẫu — {formatPeriodLabel(periodKey)}
              </h2>
              <p className="text-xs text-slate-500 mt-0.5">
                Hạn chót tính theo tháng T và T+1. Bước 7 chỉ bật T1, T4, T7, T10 cho DN khai quý.
              </p>
            </div>
            {canEdit && (
              <button
                type="button"
                onClick={() => onGenerateTasksForClient(client)}
                className="inline-flex h-9 items-center gap-1.5 rounded-lg bg-blue-700 px-3.5 text-xs font-semibold text-white hover:bg-blue-800 cursor-pointer whitespace-nowrap"
              >
                <RefreshCw className="h-3.5 w-3.5" />
                Khởi tạo đủ 7 bước kỳ này
              </button>
            )}
          </div>

          {/* Mobile Task Cards (< md) */}
          <div className="md:hidden">
            {clientPeriodTasks.length === 0 ? (
              <div className="px-5 py-10 text-center">
                <p className="text-sm text-slate-500">
                  Chưa khởi tạo công việc cho {formatPeriodLabel(periodKey)}.
                </p>
              </div>
            ) : (
              <div className="divide-y divide-slate-100">
                {clientPeriodTasks.map((task) => {
                  const overdue = isTaskOverdue(task);
                  const isNa = task.status === 'Không áp dụng';
                  const hint = task.completedAt
                    ? getActualVsDueLabel(task.completedAt, task.dueDate, true)
                    : null;
                  const isLate = Boolean(
                    task.completedAt && task.dueDate && task.completedAt > task.dueDate
                  );
                  return (
                    <div
                      key={task.id}
                      className={`p-4 space-y-3 ${isNa ? 'opacity-65' : ''}`}
                    >
                      <div className="flex items-start justify-between gap-2">
                        <button
                          type="button"
                          onClick={() => onEditTask(task)}
                          className="text-left text-[15px] font-semibold text-slate-900 hover:text-blue-700 leading-snug cursor-pointer"
                        >
                          {task.stepOrder}. {task.title}
                        </button>
                        <span
                          className={`font-mono text-xs tabular-nums shrink-0 ${
                            overdue ? 'font-semibold text-red-600' : 'text-slate-500'
                          }`}
                        >
                          Hạn {formatDateVN(task.dueDate).slice(0, 5)}
                        </span>
                      </div>

                      <div className="text-xs text-slate-500 flex flex-wrap items-center gap-x-2 gap-y-1">
                        <span>{task.cycleLabel}</span>
                        {task.notes && (
                          <>
                            <span aria-hidden="true">·</span>
                            <span className="text-slate-600">{task.notes}</span>
                          </>
                        )}
                      </div>

                      {task.stepOrder === 2 && overdue && task.status !== 'Hoàn thành' && (
                        <p className="inline-flex items-center gap-1 text-xs font-medium text-amber-700">
                          <Flag className="h-3.5 w-3.5 shrink-0" />
                          Nút thắt đầu vào quá hạn — nên gắn cờ Chờ khách
                        </p>
                      )}

                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 pt-1">
                        <div>
                          <label className="block text-[11px] font-medium text-slate-500 mb-1">
                            Ngày hoàn thành thực tế
                          </label>
                          {canEdit ? (
                            <div className="space-y-1">
                              <input
                                type="date"
                                value={task.completedAt || ''}
                                aria-label={`Ngày hoàn thành thực tế: ${task.title}`}
                                onChange={(e) => {
                                  const val = e.target.value;
                                  if (val && !/^\d{4}-\d{2}-\d{2}$/.test(val)) return;
                                  onUpdateCompletedDate(task, val);
                                }}
                                className={`h-10 w-full rounded-lg border bg-white px-3 font-mono text-sm tabular-nums focus:border-blue-600 focus:outline-none ${
                                  isLate
                                    ? 'border-red-200 text-red-700'
                                    : task.completedAt
                                    ? 'border-emerald-200 text-emerald-800'
                                    : 'border-slate-200 text-slate-600'
                                }`}
                              />
                              {hint && (
                                <p className={`text-xs font-medium ${hint.cls}`}>{hint.text}</p>
                              )}
                            </div>
                          ) : (
                            <p className="font-mono text-sm text-slate-700">
                              {task.completedAt ? formatDateVN(task.completedAt) : '—'}
                            </p>
                          )}
                        </div>

                        <div>
                          <label className="block text-[11px] font-medium text-slate-500 mb-1">
                            Trạng thái
                          </label>
                          {canEdit ? (
                            <select
                              value={task.status}
                              onChange={(e) =>
                                onQuickStatusChange(task, e.target.value as TaskStatus)
                              }
                              className={`h-10 w-full rounded-lg border px-3 text-sm font-semibold focus:border-blue-600 focus:outline-none cursor-pointer ${CLIENT_KANBAN_THEME[task.status].select}`}
                            >
                              {TASK_STATUSES.map((st) => (
                                <option key={st} value={st} className="bg-white text-slate-900">
                                  {st}
                                </option>
                              ))}
                            </select>
                          ) : (
                            <span
                              className={`inline-flex items-center rounded-lg border px-3 py-2 text-sm font-semibold ${CLIENT_KANBAN_THEME[task.status].select}`}
                            >
                              {task.status}
                            </span>
                          )}
                        </div>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>

          <div className="hidden md:block overflow-x-auto">
            {clientPeriodTasks.length === 0 ? (
              <div className="px-5 py-10 text-center">
                <p className="text-sm text-slate-500">
                  Chưa khởi tạo công việc cho {formatPeriodLabel(periodKey)}.
                </p>
              </div>
            ) : (
              <table className="w-full text-sm">
                <thead>
                  <tr className="border-b border-slate-100 bg-slate-50/70 text-left text-xs font-medium text-slate-500">
                    <th className="py-2.5 pl-5 pr-3">Đầu việc</th>
                    <th className="py-2.5 px-3 whitespace-nowrap">Chu kỳ</th>
                    <th className="py-2.5 px-3 whitespace-nowrap">Hạn chót</th>
                    <th className="py-2.5 px-3 whitespace-nowrap">Ngày HT thực tế</th>
                    <th className="py-2.5 px-3">Điều kiện / Lưu ý</th>
                    <th className="py-2.5 pl-3 pr-5 whitespace-nowrap">Trạng thái</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {clientPeriodTasks.map((task) => {
                    const overdue = isTaskOverdue(task);
                    const isNa = task.status === 'Không áp dụng';
                    return (
                      <tr
                        key={task.id}
                        className={`hover:bg-slate-50/70 transition-colors ${isNa ? 'opacity-60' : ''}`}
                      >
                        <td className="py-3.5 pl-5 pr-3">
                          <button
                            type="button"
                            onClick={() => onEditTask(task)}
                            className="text-left font-medium text-slate-900 hover:text-blue-700 cursor-pointer"
                          >
                            {task.stepOrder}. {task.title}
                          </button>
                          {task.stepOrder === 2 && overdue && task.status !== 'Hoàn thành' && (
                            <p className="mt-0.5 inline-flex items-center gap-1 text-xs font-medium text-amber-700">
                              <Flag className="h-3 w-3" />
                              Nút thắt đầu vào quá hạn — nên gắn cờ Chờ khách
                            </p>
                          )}
                        </td>
                        <td className="py-3.5 px-3 text-xs text-slate-600 whitespace-nowrap">
                          {task.cycleLabel}
                        </td>
                        <td
                          className={`py-3.5 px-3 font-mono text-xs tabular-nums whitespace-nowrap ${
                            overdue ? 'font-semibold text-red-600' : 'text-slate-700'
                          }`}
                        >
                          {formatDateVN(task.dueDate)}
                        </td>
                        <td className="py-2.5 px-3 whitespace-nowrap">
                          {(() => {
                            const hint = task.completedAt
                              ? getActualVsDueLabel(task.completedAt, task.dueDate, true)
                              : null;
                            const isLate = Boolean(
                              task.completedAt && task.dueDate && task.completedAt > task.dueDate
                            );
                            if (canEdit) {
                              return (
                                <div className="flex flex-col gap-0.5">
                                  <input
                                    type="date"
                                    value={task.completedAt || ''}
                                    aria-label={`Ngày hoàn thành thực tế: ${task.title}`}
                                    onChange={(e) => {
                                      const val = e.target.value;
                                      if (val && !/^\d{4}-\d{2}-\d{2}$/.test(val)) return;
                                      onUpdateCompletedDate(task, val);
                                    }}
                                    className={`h-8 w-[134px] rounded-md border bg-white px-2 font-mono text-xs tabular-nums focus:border-blue-600 focus:outline-none ${
                                      isLate
                                        ? 'border-red-200 text-red-700'
                                        : task.completedAt
                                        ? 'border-emerald-200 text-emerald-800'
                                        : 'border-slate-200 text-slate-600'
                                    }`}
                                  />
                                  {hint && (
                                    <span className={`text-[10px] font-medium ${hint.cls}`}>
                                      {hint.text}
                                    </span>
                                  )}
                                </div>
                              );
                            }
                            return task.completedAt ? (
                              <div className="flex flex-col gap-0.5">
                                <span
                                  className={`font-mono text-xs tabular-nums ${
                                    isLate ? 'font-semibold text-red-600' : 'text-emerald-700'
                                  }`}
                                >
                                  {formatDateVN(task.completedAt)}
                                </span>
                                {hint && (
                                  <span className={`text-[10px] font-medium ${hint.cls}`}>
                                    {hint.text}
                                  </span>
                                )}
                              </div>
                            ) : (
                              <span className="text-xs text-slate-400">—</span>
                            );
                          })()}
                        </td>
                        <td className="py-3.5 px-3 text-xs text-slate-600 max-w-xs">
                          {task.notes || '—'}
                        </td>
                        <td className="py-3.5 pl-3 pr-5 whitespace-nowrap">
                          {canEdit ? (
                            <select
                              value={task.status}
                              onChange={(e) =>
                                onQuickStatusChange(task, e.target.value as TaskStatus)
                              }
                              className={`h-8 rounded-md border px-2 text-xs font-semibold focus:border-blue-600 focus:outline-none cursor-pointer ${CLIENT_KANBAN_THEME[task.status].select}`}
                            >
                              {TASK_STATUSES.map((st) => (
                                <option key={st} value={st} className="bg-white text-slate-900">
                                  {st}
                                </option>
                              ))}
                            </select>
                          ) : (
                            <span
                              className={`inline-flex items-center rounded-md border px-2 py-1 text-xs font-semibold ${CLIENT_KANBAN_THEME[task.status].select}`}
                            >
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
          {/* Step 8 Inline Link */}
          <div className="border-t border-slate-100 bg-slate-50/70 px-5 py-3 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2 text-xs">
            <span className="text-slate-600">
              <strong className="font-semibold text-slate-900">8. Thuế GTGT + TNCN + TNDN tạm nộp và đã nộp</strong>
              {currentPeriodTax
                ? `: Tạm nộp ${formatVND(computeTaxTotals(currentPeriodTax).totalEstimated)} · Đã nộp ${formatVND(computeTaxTotals(currentPeriodTax).totalPaid)}`
                : `: Chưa ghi nhận số liệu thuế cho ${formatPeriodLabel(periodKey)}`}
            </span>
            <button
              type="button"
              onClick={() => setTab('taxes')}
              className="font-semibold text-blue-700 hover:text-blue-800 whitespace-nowrap cursor-pointer text-left sm:text-right"
            >
              Mở bảng thuế →
            </button>
          </div>
        </section>

        {/* KANBAN BOARD FOR THIS CLIENT */}
        {clientPeriodTasks.length > 0 && (
          <section className="rounded-xl border border-slate-200 bg-white p-5 space-y-4">
            <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
              <div>
                <h2 className="inline-flex items-center gap-2 text-base font-semibold text-slate-900">
                  <LayoutGrid className="h-4 w-4 text-blue-700" />
                  Bảng Kanban công việc — {formatPeriodLabel(periodKey)}
                </h2>
                <p className="mt-0.5 text-xs text-slate-500">
                  Kéo thả thẻ sang cột mới để đổi trạng thái · Bấm tiêu đề để mở chi tiết
                </p>
              </div>
              <div className="flex flex-wrap items-center gap-3 text-xs">
                {TASK_STATUSES.map((st) => {
                  const count = clientPeriodTasks.filter((t) => t.status === st).length;
                  return (
                    <span key={st} className="inline-flex items-center gap-1.5 text-slate-600">
                      <span className={`h-2.5 w-2.5 rounded-sm ${CLIENT_KANBAN_THEME[st].bar}`} />
                      <span>{CLIENT_KANBAN_THEME[st].short}:</span>
                      <strong className="font-mono text-slate-900 tabular-nums">{count}</strong>
                    </span>
                  );
                })}
              </div>
            </div>

            {/* Segmented Progress Bar */}
            <div className="flex h-2 w-full overflow-hidden rounded-full bg-slate-100">
              {TASK_STATUSES.map((st) => {
                const count = clientPeriodTasks.filter((t) => t.status === st).length;
                if (count === 0) return null;
                const widthPct = (count / clientPeriodTasks.length) * 100;
                return (
                  <div
                    key={st}
                    style={{ width: `${widthPct}%` }}
                    title={`${st}: ${count} việc`}
                    className={`${CLIENT_KANBAN_THEME[st].bar} transition-all`}
                  />
                );
              })}
            </div>

            {/* Mobile Tabbed Single-Column Kanban (< md) */}
            <div className="md:hidden space-y-3">
              <div className="flex gap-1.5 overflow-x-auto pb-1">
                {TASK_STATUSES.map((st) => {
                  const theme = CLIENT_KANBAN_THEME[st];
                  const count = clientPeriodTasks.filter((t) => t.status === st).length;
                  const active = mobileKanbanTab === st;
                  return (
                    <button
                      key={st}
                      type="button"
                      onClick={() => setMobileKanbanTab(st)}
                      className={`min-h-[40px] shrink-0 rounded-lg border px-3 py-2 text-xs font-semibold transition-colors whitespace-nowrap cursor-pointer ${
                        active
                          ? `${theme.header} border-transparent`
                          : 'border-slate-200 bg-white text-slate-600 hover:bg-slate-50'
                      }`}
                    >
                      {theme.short} ({count})
                    </button>
                  );
                })}
              </div>

              <div className="space-y-2.5">
                {(() => {
                  const theme = CLIENT_KANBAN_THEME[mobileKanbanTab];
                  const colTasks = clientPeriodTasks.filter((t) => t.status === mobileKanbanTab);
                  if (colTasks.length === 0) {
                    return (
                      <div className="rounded-xl border border-slate-200 bg-slate-50/60 px-4 py-8 text-center text-sm text-slate-500">
                        Không có đầu việc ở trạng thái {mobileKanbanTab}.
                      </div>
                    );
                  }
                  return colTasks.map((task) => {
                    const overdue = isTaskOverdue(task);
                    const completedLate = Boolean(
                      task.completedAt && task.dueDate && task.completedAt > task.dueDate
                    );
                    return (
                      <div
                        key={task.id}
                        className={`rounded-xl border bg-white p-4 space-y-2.5 ${
                          overdue ? 'border-red-400 ring-1 ring-red-200' : theme.card
                        }`}
                      >
                        <button
                          type="button"
                          onClick={() => onEditTask(task)}
                          className="text-left w-full cursor-pointer"
                        >
                          <div className="flex items-center justify-between gap-2 mb-1">
                            <span
                              className={`rounded px-2 py-0.5 font-mono text-xs font-semibold ${theme.badge}`}
                            >
                              Bước {task.stepOrder}
                            </span>
                            {overdue && (
                              <span className="text-xs font-semibold text-red-700">Trễ hạn</span>
                            )}
                          </div>
                          <p className="text-[15px] font-semibold text-slate-900 leading-snug">
                            {task.title}
                          </p>
                        </button>

                        {(task.status === 'Chờ khách' || task.waitingCustomer) && (
                          <p className="inline-flex items-center gap-1 text-xs font-medium text-amber-800">
                            <Flag className="h-3.5 w-3.5 shrink-0" />
                            Chờ khách gửi chứng từ
                          </p>
                        )}

                        <div className="flex flex-wrap items-center justify-between gap-2 text-xs pt-1 border-t border-slate-100">
                          <span
                            className={`font-mono tabular-nums ${
                              overdue ? 'font-semibold text-red-600' : 'text-slate-600'
                            }`}
                          >
                            Hạn: {formatDateVN(task.dueDate)}
                          </span>
                          {task.completedAt && (
                            <span
                              className={`font-mono font-semibold tabular-nums ${
                                completedLate ? 'text-red-600' : 'text-emerald-700'
                              }`}
                            >
                              HT: {formatDateVN(task.completedAt)}
                            </span>
                          )}
                        </div>

                        {canEdit && (
                          <select
                            value={task.status}
                            onChange={(e) =>
                              onQuickStatusChange(task, e.target.value as TaskStatus)
                            }
                            className={`h-10 w-full rounded-lg border px-3 text-sm font-semibold focus:outline-none cursor-pointer ${theme.select}`}
                          >
                            {TASK_STATUSES.map((st) => (
                              <option key={st} value={st} className="bg-white text-slate-900">
                                {st}
                              </option>
                            ))}
                          </select>
                        )}
                      </div>
                    );
                  });
                })()}
              </div>
            </div>

            <div className="hidden md:grid grid-cols-1 gap-3.5 md:grid-cols-2 xl:grid-cols-5 items-start">
              {TASK_STATUSES.map((colStatus) => {
                const theme = CLIENT_KANBAN_THEME[colStatus];
                const colTasks = clientPeriodTasks.filter((t) => t.status === colStatus);
                const isOver = dragOverCol === colStatus;
                return (
                  <div
                    key={colStatus}
                    onDragOver={(e) => {
                      if (!canEdit) return;
                      e.preventDefault();
                      e.dataTransfer.dropEffect = 'move';
                      if (dragOverCol !== colStatus) setDragOverCol(colStatus);
                    }}
                    onDragLeave={(e) => {
                      if (!e.currentTarget.contains(e.relatedTarget as Node)) {
                        setDragOverCol((prev) => (prev === colStatus ? null : prev));
                      }
                    }}
                    onDrop={(e) => {
                      e.preventDefault();
                      setDragOverCol(null);
                      if (!canEdit) return;
                      const droppedId = e.dataTransfer.getData('text/plain') || dragTaskId;
                      setDragTaskId(null);
                      if (!droppedId) return;
                      const task = clientPeriodTasks.find((t) => t.id === droppedId);
                      if (task && task.status !== colStatus) {
                        onQuickStatusChange(task, colStatus);
                      }
                    }}
                    className={`rounded-xl border overflow-hidden min-h-[220px] transition-all ${
                      isOver ? theme.columnActive : theme.column
                    }`}
                  >
                    <div
                      className={`flex items-center justify-between px-3 py-2.5 ${theme.header}`}
                    >
                      <span className="text-xs font-semibold tracking-tight">{colStatus}</span>
                      <span className="rounded bg-white/20 px-1.5 py-0.5 font-mono text-[11px] font-semibold tabular-nums text-white">
                        {colTasks.length}
                      </span>
                    </div>

                    <div className="p-2.5 space-y-2.5">
                      {colTasks.map((task) => {
                        const overdue = isTaskOverdue(task);
                        const isDragging = dragTaskId === task.id;
                        const completedLate = Boolean(
                          task.completedAt && task.dueDate && task.completedAt > task.dueDate
                        );
                        return (
                          <div
                            key={task.id}
                            draggable={canEdit}
                            onDragStart={(e) => {
                              if (!canEdit) return;
                              e.dataTransfer.setData('text/plain', task.id);
                              e.dataTransfer.effectAllowed = 'move';
                              setDragTaskId(task.id);
                            }}
                            onDragEnd={() => {
                              setDragTaskId(null);
                              setDragOverCol(null);
                            }}
                            className={`rounded-lg border bg-white p-3 space-y-2 transition-all select-none ${
                              isDragging
                                ? 'border-blue-500 opacity-50 shadow-sm'
                                : overdue
                                ? 'border-red-400 ring-1 ring-red-200'
                                : theme.card
                            } ${canEdit ? 'cursor-grab active:cursor-grabbing' : ''}`}
                          >
                            <button
                              type="button"
                              onClick={() => onEditTask(task)}
                              className="text-left w-full cursor-pointer"
                            >
                              <div className="flex items-center justify-between gap-2 mb-1">
                                <span
                                  className={`rounded px-1.5 py-0.5 font-mono text-[10px] font-semibold ${theme.badge}`}
                                >
                                  Bước {task.stepOrder}
                                </span>
                                {overdue && (
                                  <span className="text-[10px] font-semibold text-red-700">
                                    Trễ hạn
                                  </span>
                                )}
                              </div>
                              <p className="text-xs font-semibold text-slate-900 leading-snug hover:text-blue-700">
                                {task.title}
                              </p>
                            </button>

                            {(task.status === 'Chờ khách' || task.waitingCustomer) && (
                              <p className="inline-flex items-center gap-1 text-[11px] font-medium text-amber-800">
                                <Flag className="h-3 w-3 shrink-0" />
                                Chờ khách gửi chứng từ
                              </p>
                            )}

                            <div className="flex items-center justify-between gap-2 pt-2 border-t border-slate-100">
                              <div className="flex flex-col leading-tight min-w-0">
                                <span
                                  className={`font-mono text-[11px] tabular-nums ${
                                    overdue ? 'font-semibold text-red-600' : 'text-slate-600'
                                  }`}
                                >
                                  Hạn: {formatDateVN(task.dueDate).slice(0, 5)}
                                </span>
                                {task.completedAt && (
                                  <span
                                    className={`font-mono text-[10px] font-semibold tabular-nums ${
                                      completedLate ? 'text-red-600' : 'text-emerald-700'
                                    }`}
                                  >
                                    HT: {formatDateVN(task.completedAt).slice(0, 5)}
                                  </span>
                                )}
                              </div>

                              {canEdit && (
                                <select
                                  value={task.status}
                                  draggable={false}
                                  onMouseDown={(e) => e.stopPropagation()}
                                  onDragStart={(e) => e.preventDefault()}
                                  onChange={(e) =>
                                    onQuickStatusChange(task, e.target.value as TaskStatus)
                                  }
                                  className={`h-6 rounded border px-1.5 text-[11px] font-semibold focus:outline-none cursor-pointer ${theme.select}`}
                                >
                                  {TASK_STATUSES.map((st) => (
                                    <option key={st} value={st} className="bg-white text-slate-900">
                                      {CLIENT_KANBAN_THEME[st].short}
                                    </option>
                                  ))}
                                </select>
                              )}
                            </div>
                          </div>
                        );
                      })}
                      {colTasks.length === 0 && (
                        <p
                          className={`py-8 text-center text-xs ${
                            isOver ? 'font-semibold text-slate-800' : 'text-slate-400'
                          }`}
                        >
                          {isOver ? 'Thả thẻ vào đây' : 'Trống'}
                        </p>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          </section>
        )}
        </div>
      )}

      {/* TAB 2: CONTRACTS */}
      {effectiveTab === 'contracts' && !isMember && (
        <section className="rounded-xl border border-slate-200 bg-white overflow-hidden">
          <div className="flex items-center justify-between border-b border-slate-100 px-5 py-4">
            <h2 className="text-base font-semibold text-slate-900">Hợp đồng dịch vụ</h2>
            {canEdit && (
              <button
                type="button"
                onClick={() => onAddContract(client.id)}
                className="inline-flex h-8 items-center gap-1.5 rounded-lg bg-blue-700 px-3 text-xs font-semibold text-white hover:bg-blue-800 cursor-pointer"
              >
                <Plus className="h-3.5 w-3.5" />
                Thêm hợp đồng
              </button>
            )}
          </div>
          {/* Mobile Contracts Cards (< md) */}
          <div className="md:hidden">
            {clientContracts.length === 0 ? (
              <p className="px-5 py-10 text-center text-sm text-slate-500">
                Doanh nghiệp chưa có hợp đồng dịch vụ nào.
              </p>
            ) : (
              <div className="divide-y divide-slate-100">
                {clientContracts.map((ct) => (
                  <div
                    key={ct.id}
                    onClick={() => canEdit && onEditContract(ct)}
                    className={`p-4 space-y-2 ${canEdit ? 'active:bg-slate-50 cursor-pointer' : ''}`}
                  >
                    <div className="flex items-start justify-between gap-2">
                      <div>
                        <span className="font-mono text-xs font-semibold text-slate-500">
                          {ct.contractNo}
                        </span>
                        <h3 className="text-[15px] font-semibold text-slate-900 mt-0.5">
                          {ct.title}
                        </h3>
                      </div>
                      <span
                        className={`text-xs font-semibold shrink-0 ${
                          ct.status === 'expired'
                            ? 'text-red-600'
                            : ct.status === 'expiring'
                            ? 'text-amber-700'
                            : 'text-emerald-700'
                        }`}
                      >
                        {CONTRACT_STATUS_LABELS[ct.status]}
                      </span>
                    </div>
                    {ct.notes && <p className="text-xs text-slate-500">{ct.notes}</p>}
                    <div className="flex items-center justify-between gap-2 pt-1 text-xs">
                      <span className="font-mono text-slate-500 tabular-nums">
                        {formatDateVN(ct.startDate)} – {formatDateVN(ct.endDate)}
                      </span>
                      <span className="font-mono text-sm font-semibold text-slate-900 tabular-nums">
                        {formatVND(ct.serviceFee)}
                      </span>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>

          <div className="hidden md:block overflow-x-auto">
            {clientContracts.length === 0 ? (
              <p className="px-5 py-10 text-center text-sm text-slate-500">
                Doanh nghiệp chưa có hợp đồng dịch vụ nào.
              </p>
            ) : (
              <table className="w-full text-sm">
                <thead>
                  <tr className="border-b border-slate-100 bg-slate-50/70 text-left text-xs font-medium text-slate-500">
                    <th className="py-2.5 pl-5 pr-3">Số hợp đồng</th>
                    <th className="py-2.5 px-3">Nội dung</th>
                    <th className="py-2.5 px-3 whitespace-nowrap">Thời hạn</th>
                    <th className="py-2.5 px-3 text-right whitespace-nowrap">Phí dịch vụ</th>
                    <th className="py-2.5 pl-3 pr-5 whitespace-nowrap">Trạng thái</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {clientContracts.map((ct) => (
                    <tr
                      key={ct.id}
                      onClick={() => canEdit && onEditContract(ct)}
                      className={canEdit ? 'hover:bg-slate-50 cursor-pointer' : ''}
                    >
                      <td className="py-3.5 pl-5 pr-3 font-mono text-xs font-semibold text-slate-900 whitespace-nowrap">
                        {ct.contractNo}
                      </td>
                      <td className="py-3.5 px-3 text-slate-800">
                        {ct.title}
                        {ct.notes && <p className="text-xs text-slate-500 mt-0.5">{ct.notes}</p>}
                      </td>
                      <td className="py-3.5 px-3 font-mono text-xs text-slate-600 tabular-nums whitespace-nowrap">
                        {formatDateVN(ct.startDate)} – {formatDateVN(ct.endDate)}
                      </td>
                      <td className="py-3.5 px-3 text-right font-mono text-xs font-semibold text-slate-900 tabular-nums whitespace-nowrap">
                        {formatVND(ct.serviceFee)}
                      </td>
                      <td className="py-3.5 pl-3 pr-5 text-xs font-medium whitespace-nowrap">
                        <span
                          className={
                            ct.status === 'expired'
                              ? 'text-red-600'
                              : ct.status === 'expiring'
                              ? 'text-amber-700'
                              : 'text-emerald-700'
                          }
                        >
                          {CONTRACT_STATUS_LABELS[ct.status]}
                        </span>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            )}
          </div>
        </section>
      )}

      {/* TAB 3: INVOICES */}
      {effectiveTab === 'invoices' && !isMember && (
        <section className="rounded-xl border border-slate-200 bg-white overflow-hidden">
          <div className="flex items-center justify-between border-b border-slate-100 px-5 py-4">
            <h2 className="text-base font-semibold text-slate-900">Hóa đơn phí dịch vụ</h2>
            {canEdit && (
              <button
                type="button"
                onClick={() => onAddInvoice(client.id)}
                className="inline-flex h-8 items-center gap-1.5 rounded-lg bg-blue-700 px-3 text-xs font-semibold text-white hover:bg-blue-800 cursor-pointer"
              >
                <Plus className="h-3.5 w-3.5" />
                Tạo hóa đơn
              </button>
            )}
          </div>
          {/* Mobile Invoices Cards (< md) */}
          <div className="md:hidden">
            {clientInvoices.length === 0 ? (
              <p className="px-5 py-10 text-center text-sm text-slate-500">
                Chưa phát hành hóa đơn nào cho doanh nghiệp này.
              </p>
            ) : (
              <div className="divide-y divide-slate-100">
                {clientInvoices.map((inv) => (
                  <div
                    key={inv.id}
                    onClick={() => canEdit && onEditInvoice(inv)}
                    className={`p-4 space-y-2 ${canEdit ? 'active:bg-slate-50 cursor-pointer' : ''}`}
                  >
                    <div className="flex items-start justify-between gap-2">
                      <div>
                        <p className="font-mono text-[15px] font-semibold text-slate-900">
                          {inv.invoiceNo}
                        </p>
                        <p className="text-xs text-slate-500 mt-0.5">
                          Kỳ <span className="font-mono">{inv.periodKey}</span> · Hạn TT{' '}
                          <span className="font-mono tabular-nums">{formatDateVN(inv.dueDate)}</span>
                        </p>
                      </div>
                      <span
                        className={`text-xs font-semibold shrink-0 ${
                          inv.status === 'paid'
                            ? 'text-emerald-700'
                            : inv.status === 'overdue'
                            ? 'text-red-600'
                            : inv.status === 'issued'
                            ? 'text-blue-700'
                            : 'text-slate-500'
                        }`}
                      >
                        {INVOICE_STATUS_LABELS[inv.status]}
                      </span>
                    </div>
                    <p className="font-mono text-sm font-semibold text-slate-900 tabular-nums text-right">
                      {formatVND(inv.totalAmount)}
                    </p>
                  </div>
                ))}
              </div>
            )}
          </div>

          <div className="hidden md:block overflow-x-auto">
            {clientInvoices.length === 0 ? (
              <p className="px-5 py-10 text-center text-sm text-slate-500">
                Chưa phát hành hóa đơn nào cho doanh nghiệp này.
              </p>
            ) : (
              <table className="w-full text-sm">
                <thead>
                  <tr className="border-b border-slate-100 bg-slate-50/70 text-left text-xs font-medium text-slate-500">
                    <th className="py-2.5 pl-5 pr-3">Số HĐ</th>
                    <th className="py-2.5 px-3 whitespace-nowrap">Kỳ</th>
                    <th className="py-2.5 px-3 whitespace-nowrap">Hạn thanh toán</th>
                    <th className="py-2.5 px-3 text-right whitespace-nowrap">Tổng tiền</th>
                    <th className="py-2.5 pl-3 pr-5 whitespace-nowrap">Trạng thái</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {clientInvoices.map((inv) => (
                    <tr
                      key={inv.id}
                      onClick={() => canEdit && onEditInvoice(inv)}
                      className={canEdit ? 'hover:bg-slate-50 cursor-pointer' : ''}
                    >
                      <td className="py-3.5 pl-5 pr-3 font-mono text-xs font-semibold text-slate-900 whitespace-nowrap">
                        {inv.invoiceNo}
                      </td>
                      <td className="py-3.5 px-3 font-mono text-xs text-slate-600 tabular-nums whitespace-nowrap">
                        {inv.periodKey}
                      </td>
                      <td className="py-3.5 px-3 font-mono text-xs text-slate-600 tabular-nums whitespace-nowrap">
                        {formatDateVN(inv.dueDate)}
                      </td>
                      <td className="py-3.5 px-3 text-right font-mono text-xs font-semibold text-slate-900 tabular-nums whitespace-nowrap">
                        {formatVND(inv.totalAmount)}
                      </td>
                      <td className="py-3.5 pl-3 pr-5 text-xs font-semibold whitespace-nowrap">
                        <span
                          className={
                            inv.status === 'paid'
                              ? 'text-emerald-700'
                              : inv.status === 'overdue'
                              ? 'text-red-600'
                              : inv.status === 'issued'
                              ? 'text-blue-700'
                              : 'text-slate-500'
                          }
                        >
                          {INVOICE_STATUS_LABELS[inv.status]}
                        </span>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            )}
          </div>
        </section>
      )}

      {/* TAB 4: TAXES (GTGT / TNCN / TNDN) */}
      {effectiveTab === 'taxes' && (
        <section className="rounded-xl border border-slate-200 bg-white overflow-hidden">
          <div className="flex items-center justify-between border-b border-slate-100 px-5 py-4">
            <div>
              <h2 className="text-base font-semibold text-slate-900">
                Thuế GTGT, TNCN và TNDN tạm nộp / đã nộp
              </h2>
              <p className="text-xs text-slate-500 mt-0.5">
                Theo dõi số tiền thuế tạm tính, đã nộp ngân sách và chênh lệch theo từng kỳ
              </p>
            </div>
            {canEdit && (
              <button
                type="button"
                onClick={() => onAddOrEditTax(client.id, currentPeriodTax)}
                className="inline-flex h-8 items-center gap-1.5 rounded-lg bg-blue-700 px-3 text-xs font-semibold text-white hover:bg-blue-800 cursor-pointer whitespace-nowrap"
              >
                <Plus className="h-3.5 w-3.5" />
                {currentPeriodTax ? `Cập nhật kỳ ${periodKey}` : `Ghi nhận kỳ ${periodKey}`}
              </button>
            )}
          </div>
          {/* Mobile Taxes Cards (< md) */}
          <div className="md:hidden">
            {clientTaxes.length === 0 ? (
              <p className="px-5 py-10 text-center text-sm text-slate-500">
                Chưa có bản ghi thuế GTGT, TNCN, TNDN nào cho doanh nghiệp này.
              </p>
            ) : (
              <div className="divide-y divide-slate-100">
                {clientTaxes.map((tx) => {
                  const { remaining } = computeTaxTotals(tx);
                  return (
                    <div
                      key={tx.id}
                      onClick={() => canEdit && onAddOrEditTax(client.id, tx)}
                      className={`p-4 space-y-2.5 ${canEdit ? 'active:bg-slate-50 cursor-pointer' : ''}`}
                    >
                      <div className="flex items-center justify-between gap-2">
                        <div>
                          <span className="font-mono text-[15px] font-semibold text-slate-900">
                            {tx.periodKey}
                          </span>
                          <span className="ml-2 text-xs text-slate-500">
                            {tx.periodType === 'quarter' ? 'Theo quý' : 'Theo tháng'}
                          </span>
                        </div>
                        <span
                          className={`font-mono text-sm font-semibold tabular-nums ${
                            remaining > 0 ? 'text-red-600' : remaining < 0 ? 'text-blue-700' : 'text-emerald-700'
                          }`}
                        >
                          {remaining > 0 ? `Còn ${formatVND(remaining)}` : remaining < 0 ? `Dư ${formatVND(Math.abs(remaining))}` : 'Đã nộp đủ'}
                        </span>
                      </div>
                      <div className="space-y-1.5 rounded-lg bg-slate-50 p-3 text-xs">
                        <div className="flex items-center justify-between gap-2">
                          <span className="font-medium text-slate-600">GTGT</span>
                          <span className="font-mono tabular-nums text-slate-900">
                            Tạm {formatVND(tx.vatEstimated)} ·{' '}
                            <span className="text-emerald-700">Đã {formatVND(tx.vatPaid)}</span>
                          </span>
                        </div>
                        <div className="flex items-center justify-between gap-2">
                          <span className="font-medium text-slate-600">TNCN</span>
                          <span className="font-mono tabular-nums text-slate-900">
                            Tạm {formatVND(tx.pitEstimated)} ·{' '}
                            <span className="text-emerald-700">Đã {formatVND(tx.pitPaid)}</span>
                          </span>
                        </div>
                        <div className="flex items-center justify-between gap-2">
                          <span className="font-medium text-slate-600">TNDN</span>
                          <span className="font-mono tabular-nums text-slate-900">
                            Tạm {formatVND(tx.citEstimated)} ·{' '}
                            <span className="text-emerald-700">Đã {formatVND(tx.citPaid)}</span>
                          </span>
                        </div>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>

          <div className="hidden md:block overflow-x-auto">
            {clientTaxes.length === 0 ? (
              <p className="px-5 py-10 text-center text-sm text-slate-500">
                Chưa có bản ghi thuế GTGT, TNCN, TNDN nào cho doanh nghiệp này.
              </p>
            ) : (
              <table className="w-full text-sm">
                <thead>
                  <tr className="border-b border-slate-100 bg-slate-50/70 text-left text-xs font-medium text-slate-500">
                    <th className="py-2.5 pl-5 pr-3 whitespace-nowrap">Kỳ</th>
                    <th className="py-2.5 px-3 text-right whitespace-nowrap">GTGT (Tạm / Đã)</th>
                    <th className="py-2.5 px-3 text-right whitespace-nowrap">TNCN (Tạm / Đã)</th>
                    <th className="py-2.5 px-3 text-right whitespace-nowrap">TNDN (Tạm / Đã)</th>
                    <th className="py-2.5 pl-3 pr-5 text-right whitespace-nowrap">Còn phải nộp</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {clientTaxes.map((tx) => {
                    const { remaining } = computeTaxTotals(tx);
                    return (
                      <tr
                        key={tx.id}
                        onClick={() => canEdit && onAddOrEditTax(client.id, tx)}
                        className={canEdit ? 'hover:bg-slate-50 cursor-pointer' : ''}
                      >
                        <td className="py-3.5 pl-5 pr-3 whitespace-nowrap">
                          <div className="font-mono text-xs font-semibold text-slate-900">
                            {tx.periodKey}
                          </div>
                          <div className="text-[11px] text-slate-500">
                            {tx.periodType === 'quarter' ? 'Theo quý' : 'Theo tháng'}
                          </div>
                        </td>
                        <td className="py-3.5 px-3 text-right font-mono text-xs tabular-nums whitespace-nowrap">
                          <div className="text-slate-700">{formatVND(tx.vatEstimated)}</div>
                          <div className="text-emerald-700">
                            {formatVND(tx.vatPaid)}
                            {tx.vatPaidDate ? ` (${formatDateVN(tx.vatPaidDate).slice(0, 5)})` : ''}
                          </div>
                        </td>
                        <td className="py-3.5 px-3 text-right font-mono text-xs tabular-nums whitespace-nowrap">
                          <div className="text-slate-700">{formatVND(tx.pitEstimated)}</div>
                          <div className="text-emerald-700">
                            {formatVND(tx.pitPaid)}
                            {tx.pitPaidDate ? ` (${formatDateVN(tx.pitPaidDate).slice(0, 5)})` : ''}
                          </div>
                        </td>
                        <td className="py-3.5 px-3 text-right font-mono text-xs tabular-nums whitespace-nowrap">
                          <div className="text-slate-700">{formatVND(tx.citEstimated)}</div>
                          <div className="text-emerald-700">
                            {formatVND(tx.citPaid)}
                            {tx.citPaidDate ? ` (${formatDateVN(tx.citPaidDate).slice(0, 5)})` : ''}
                          </div>
                        </td>
                        <td className="py-3.5 pl-3 pr-5 text-right font-mono text-xs font-semibold tabular-nums whitespace-nowrap">
                          <span
                            className={
                              remaining > 0 ? 'text-red-600' : remaining < 0 ? 'text-blue-700' : 'text-emerald-700'
                            }
                          >
                            {remaining > 0 ? formatVND(remaining) : remaining < 0 ? `Dư ${formatVND(Math.abs(remaining))}` : 'Đã nộp đủ'}
                          </span>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            )}
          </div>
        </section>
      )}
    </div>
  );
};
