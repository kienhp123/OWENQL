import React, { useMemo, useState } from 'react';
import {
  ArrowLeft,
  Flag,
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
  getMissingDependencies,
  INVOICE_STATUS_LABELS,
  isTaskOverdue,
  TASK_STATUS_STYLE,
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
  onEditTask: (task: AccountingTask) => void;
  onAddContract: (clientId: string) => void;
  onEditContract: (contract: Contract) => void;
  onAddInvoice: (clientId: string) => void;
  onEditInvoice: (invoice: Invoice) => void;
  onAddOrEditTax: (clientId: string, existing?: TaxRecord) => void;
}

type ClientTab = 'schedule' | 'contracts' | 'invoices' | 'taxes';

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
  onEditTask,
  onAddContract,
  onEditContract,
  onAddInvoice,
  onEditInvoice,
  onAddOrEditTax,
}) => {
  const [tab, setTab] = useState<ClientTab>('schedule');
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
        <div className="mt-6 flex flex-wrap gap-1 border-t border-slate-100 pt-4">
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
              className={`rounded-lg px-3.5 py-2 text-xs font-semibold transition-colors cursor-pointer whitespace-nowrap ${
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

      {/* TAB 1: WORKFLOW SCHEDULE */}
      {effectiveTab === 'schedule' && (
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

          <div className="overflow-x-auto">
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
                    <th className="py-2.5 px-3">Điều kiện / Lưu ý</th>
                    <th className="py-2.5 pl-3 pr-5 whitespace-nowrap">Trạng thái</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {clientPeriodTasks.map((task) => {
                    const missing = getMissingDependencies(task, clientPeriodTasks);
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
                          {missing.length > 0 && (
                            <p className="mt-0.5 text-xs text-amber-700">
                              Chờ hoàn thành bước {missing.join(' + ')}
                            </p>
                          )}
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
                              className={`h-8 rounded-md border border-slate-200 bg-white px-2 text-xs font-semibold focus:border-blue-600 focus:outline-none ${TASK_STATUS_STYLE[task.status]}`}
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
                          {task.status === 'Hoàn thành' && task.completedAt && (
                            <div
                              className={`mt-1 font-mono text-[11px] tabular-nums ${
                                task.dueDate && task.completedAt > task.dueDate
                                  ? 'text-red-600 font-medium'
                                  : 'text-emerald-700'
                              }`}
                            >
                              Thực tế: {formatDateVN(task.completedAt)}
                            </div>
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
          <div className="overflow-x-auto">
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
          <div className="overflow-x-auto">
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
          <div className="overflow-x-auto">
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
