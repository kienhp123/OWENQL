import React, { useMemo, useState } from 'react';
import {
  Download,
  Flag,
  LayoutGrid,
  RefreshCw,
  Search,
  Table2,
} from 'lucide-react';
import {
  AccountingTask,
  ClientCompany,
  Member,
  TaskStatus,
  TaskTemplate,
  UserRole,
} from '../types';
import {
  DEFAULT_ACCOUNTING_TEMPLATES,
  exportToCsv,
  formatDateVN,
  formatPeriodLabel,
  isTaskOverdue,
  TASK_STATUS_BG,
  TASK_STATUS_STYLE,
  TASK_STATUSES,
} from '../utils/accounting';
import { PeriodSelector } from './PeriodSelector';

interface TasksWorkspaceProps {
  periodKey: string;
  onChangePeriod: (p: string) => void;
  userRole: UserRole;
  clients: ClientCompany[];
  members: Member[];
  tasks: AccountingTask[];
  templates: TaskTemplate[];
  onBulkGeneratePeriod: () => void;
  onQuickStatusChange: (task: AccountingTask, status: TaskStatus) => void;
  onEditTask: (task: AccountingTask) => void;
  onSelectClient: (clientId: string) => void;
}

const MATRIX_SHORT_CODE: Record<TaskStatus, string> = {
  'Cần làm': 'Chưa làm',
  'Đang thực hiện': 'Đang làm',
  'Chờ khách': 'Chờ khách',
  'Hoàn thành': 'Xong',
  'Không áp dụng': 'K.ÁD',
};

export const TasksWorkspace: React.FC<TasksWorkspaceProps> = ({
  periodKey,
  onChangePeriod,
  userRole,
  clients,
  members,
  tasks,
  templates,
  onBulkGeneratePeriod,
  onQuickStatusChange,
  onEditTask,
  onSelectClient,
}) => {
  const [viewMode, setViewMode] = useState<'matrix' | 'kanban'>('matrix');
  const [search, setSearch] = useState('');
  const [assigneeFilter, setAssigneeFilter] = useState('all');
  const [statusFilter, setStatusFilter] = useState<'all' | TaskStatus>('all');
  const [dragTaskId, setDragTaskId] = useState<string | null>(null);
  const [dragOverCol, setDragOverCol] = useState<TaskStatus | null>(null);
  const [mobileKanbanTab, setMobileKanbanTab] = useState<TaskStatus>('Đang thực hiện');
  const [expandedClientIds, setExpandedClientIds] = useState<Record<string, boolean>>({});
  const canEdit = userRole === 'admin' || userRole === 'member';

  const toggleClientExpand = (clientId: string) => {
    setExpandedClientIds((prev) => ({ ...prev, [clientId]: !prev[clientId] }));
  };

  const stepHeaders = useMemo(() => {
    const src = templates.length > 0 ? templates : DEFAULT_ACCOUNTING_TEMPLATES;
    return src.slice().sort((a, b) => a.stepOrder - b.stepOrder);
  }, [templates]);

  const memberMap = useMemo(() => {
    const m = new Map<string, Member>();
    members.forEach((mb) => m.set(mb.id, mb));
    return m;
  }, [members]);

  const clientMap = useMemo(() => {
    const m = new Map<string, ClientCompany>();
    clients.forEach((c) => m.set(c.id, c));
    return m;
  }, [clients]);

  const periodTasks = useMemo(
    () => tasks.filter((t) => t.periodKey === periodKey),
    [tasks, periodKey]
  );

  const visibleClients = useMemo(() => {
    const q = search.trim().toLowerCase();
    return clients.filter((c) => {
      if (c.status === 'closed') return false;
      if (assigneeFilter !== 'all' && c.assigneeId !== assigneeFilter) return false;
      if (!q) return true;
      return c.name.toLowerCase().includes(q) || c.taxCode.toLowerCase().includes(q);
    });
  }, [clients, search, assigneeFilter]);

  const filteredTasks = useMemo(() => {
    const visibleClientIds = new Set(visibleClients.map((c) => c.id));
    return periodTasks.filter((t) => {
      if (!visibleClientIds.has(t.clientId)) return false;
      if (statusFilter !== 'all' && t.status !== statusFilter) return false;
      return true;
    });
  }, [periodTasks, visibleClients, statusFilter]);

  const splitClientTasks = (cTasks: AccountingTask[]) => {
    const matchedIds = new Set<string>();
    const byStep = new Map<number, AccountingTask>();
    for (const tpl of stepHeaders) {
      const candidates = cTasks.filter((t) => t.stepOrder === tpl.stepOrder);
      if (candidates.length > 0) {
        const preferred =
          candidates.find((t) => !t.id.includes('_m_')) || candidates[0];
        byStep.set(tpl.stepOrder, preferred);
        matchedIds.add(preferred.id);
      }
    }
    const extraTasks = cTasks
      .filter((t) => !matchedIds.has(t.id))
      .sort((a, b) => a.stepOrder - b.stepOrder || (a.dueDate || '').localeCompare(b.dueDate || ''));
    return { byStep, extraTasks };
  };

  const hasAnyExtraTasks = useMemo(() => {
    return visibleClients.some((c) => {
      const cTasks = periodTasks.filter((t) => t.clientId === c.id);
      return splitClientTasks(cTasks).extraTasks.length > 0;
    });
  }, [visibleClients, periodTasks, stepHeaders]);

  const handleExport = () => {
    const headers = [
      'Doanh nghiệp',
      'MST',
      'Chu kỳ',
      'Phụ trách',
      ...stepHeaders.map((s) => `${s.stepOrder}. ${s.title}`),
    ];
    const rows = visibleClients.map((client) => {
      const cTasks = periodTasks.filter((t) => t.clientId === client.id);
      return [
        client.name,
        client.taxCode,
        client.taxCycle === 'monthly' ? 'Tháng' : 'Quý',
        memberMap.get(client.assigneeId)?.name || '',
        ...stepHeaders.map((s) => {
          const found = cTasks.find((t) => t.stepOrder === s.stepOrder);
          if (!found) return 'Chưa tạo';
          const actualPart = found.completedAt
            ? ` | HT thực tế ${formatDateVN(found.completedAt)}`
            : '';
          return `${found.status} (Hạn ${formatDateVN(found.dueDate)}${actualPart})`;
        }),
      ];
    });
    exportToCsv(`ma_tran_cong_viec_${periodKey}.csv`, headers, rows);
  };

  return (
    <div className="space-y-5">
      {/* Header */}
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight text-slate-900">
            Lịch việc &amp; Tiến độ
          </h1>
          <p className="mt-1 text-sm text-slate-500">
            Quản lý 7 bước nghiệp vụ chuẩn kỳ {formatPeriodLabel(periodKey)} · Tự tắt bước 7 ngoài T1, T4, T7, T10
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <PeriodSelector periodKey={periodKey} onChange={onChangePeriod} />
          {canEdit && (
            <button
              type="button"
              onClick={onBulkGeneratePeriod}
              className="inline-flex h-9 items-center gap-1.5 rounded-lg bg-slate-900 px-3 text-xs font-semibold text-white hover:bg-slate-800 cursor-pointer whitespace-nowrap"
            >
              <RefreshCw className="h-3.5 w-3.5" />
              Khởi tạo cả kỳ
            </button>
          )}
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

      {/* Controls Bar */}
      <div className="flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
        <div className="flex flex-wrap items-center gap-2.5 flex-1">
          <div className="relative w-full sm:w-64">
            <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Tìm doanh nghiệp, MST..."
              className="h-10 sm:h-9 w-full rounded-lg border border-slate-200 bg-white pl-9 pr-3 text-sm focus:border-blue-600 focus:outline-none"
            />
          </div>
          <select
            value={assigneeFilter}
            onChange={(e) => setAssigneeFilter(e.target.value)}
            className="h-10 sm:h-9 flex-1 sm:flex-none rounded-lg border border-slate-200 bg-white px-3 text-sm sm:text-xs font-medium text-slate-700 focus:border-blue-600 focus:outline-none"
          >
            <option value="all">Mọi kế toán</option>
            {members.map((m) => (
              <option key={m.id} value={m.id}>
                {m.name}
              </option>
            ))}
          </select>
          {viewMode === 'kanban' && (
            <select
              value={statusFilter}
              onChange={(e) => setStatusFilter(e.target.value as 'all' | TaskStatus)}
              className="hidden md:block h-9 rounded-lg border border-slate-200 bg-white px-3 text-xs font-medium text-slate-700 focus:border-blue-600 focus:outline-none"
            >
              <option value="all">Mọi trạng thái</option>
              {TASK_STATUSES.map((st) => (
                <option key={st} value={st}>
                  {st}
                </option>
              ))}
            </select>
          )}
        </div>

        <div className="inline-flex rounded-lg bg-slate-100 p-1 shrink-0 self-start">
          <button
            type="button"
            onClick={() => setViewMode('matrix')}
            className={`inline-flex items-center gap-1.5 rounded-md px-3.5 py-2 sm:py-1.5 text-sm sm:text-xs font-medium transition-colors cursor-pointer whitespace-nowrap ${
              viewMode === 'matrix'
                ? 'bg-white text-slate-900 shadow-sm'
                : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            <Table2 className="h-3.5 w-3.5" />
            Ma trận
          </button>
          <button
            type="button"
            onClick={() => setViewMode('kanban')}
            className={`inline-flex items-center gap-1.5 rounded-md px-3.5 py-2 sm:py-1.5 text-sm sm:text-xs font-medium transition-colors cursor-pointer whitespace-nowrap ${
              viewMode === 'kanban'
                ? 'bg-white text-slate-900 shadow-sm'
                : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            <LayoutGrid className="h-3.5 w-3.5" />
            Kanban
          </button>
        </div>
      </div>

      {/* MATRIX VIEW */}
      {viewMode === 'matrix' ? (
        <div className="rounded-xl border border-slate-200 bg-white overflow-hidden">
          {/* Mobile Card Matrix (< md) */}
          <div className="md:hidden divide-y divide-slate-100">
            {visibleClients.length === 0 ? (
              <p className="px-5 py-10 text-center text-sm text-slate-500">
                Không có doanh nghiệp nào khớp bộ lọc.
              </p>
            ) : (
              visibleClients.map((client) => {
                const cTasks = periodTasks.filter((t) => t.clientId === client.id);
                const { byStep, extraTasks } = splitClientTasks(cTasks);
                const applicable = cTasks.filter((t) => t.status !== 'Không áp dụng');
                const doneCount = applicable.filter((t) => t.status === 'Hoàn thành').length;
                const overdueCount = applicable.filter((t) => isTaskOverdue(t)).length;
                const isExpanded = Boolean(expandedClientIds[client.id]);

                return (
                  <div key={client.id} className="p-4 space-y-3">
                    <div className="flex items-start justify-between gap-3">
                      <div className="min-w-0 flex-1">
                        <button
                          type="button"
                          onClick={() => onSelectClient(client.id)}
                          className="text-left text-[15px] font-semibold text-slate-900 hover:text-blue-700 leading-snug cursor-pointer"
                        >
                          {client.name}
                        </button>
                        <p className="mt-0.5 text-xs text-slate-500">
                          {client.taxCycle === 'monthly' ? 'Khai tháng' : 'Khai quý'} ·{' '}
                          {memberMap.get(client.assigneeId)?.name || 'Chưa giao'}
                        </p>
                      </div>
                      <div className="text-right shrink-0">
                        <span className="font-mono text-sm font-semibold text-slate-900 tabular-nums">
                          {applicable.length > 0 ? `${doneCount}/${applicable.length}` : '0/0'}
                        </span>
                        {overdueCount > 0 && (
                          <p className="text-xs font-semibold text-red-600 tabular-nums">
                            {overdueCount} quá hạn
                          </p>
                        )}
                      </div>
                    </div>

                    {/* Quick step Grid */}
                    <div className="grid grid-cols-4 gap-1.5">
                      {stepHeaders.map((tpl) => {
                        const task = byStep.get(tpl.stepOrder);
                        if (!task) {
                          return (
                            <div
                              key={tpl.stepOrder}
                              className="rounded-lg border border-slate-100 bg-slate-50 px-2 py-1.5 text-center"
                            >
                              <div className="text-[11px] font-semibold text-slate-400">
                                B{tpl.stepOrder}
                              </div>
                              <div className="text-[11px] text-slate-300">—</div>
                            </div>
                          );
                        }
                        const overdue = isTaskOverdue(task);
                        return (
                          <button
                            key={tpl.stepOrder}
                            type="button"
                            onClick={() => onEditTask(task)}
                            className={`rounded-lg px-2 py-1.5 text-center transition-colors cursor-pointer ${
                              TASK_STATUS_BG[task.status]
                            } ${overdue ? 'ring-1 ring-red-400' : ''}`}
                          >
                            <div className="text-[11px] font-bold">B{tpl.stepOrder}</div>
                            <div className="text-[11px] font-medium truncate">
                              {MATRIX_SHORT_CODE[task.status]}
                            </div>
                          </button>
                        );
                      })}
                      <button
                        type="button"
                        onClick={() => toggleClientExpand(client.id)}
                        className="rounded-lg border border-slate-200 bg-white px-2 py-1.5 text-center text-xs font-semibold text-blue-700 hover:bg-slate-50 cursor-pointer"
                      >
                        {isExpanded
                          ? 'Thu gọn'
                          : extraTasks.length > 0
                          ? `Chi tiết (+${extraTasks.length})`
                          : 'Chi tiết'}
                      </button>
                    </div>

                    {isExpanded && cTasks.length > 0 && (
                      <div className="space-y-2 pt-2 border-t border-slate-100">
                        {stepHeaders
                          .map((tpl) => byStep.get(tpl.stepOrder))
                          .filter((t): t is AccountingTask => Boolean(t))
                          .concat(extraTasks)
                          .map((task) => {
                            const overdue = isTaskOverdue(task);
                            return (
                              <div
                                key={task.id}
                                className="rounded-lg border border-slate-200 bg-slate-50/50 p-3 space-y-2"
                              >
                                <div className="flex items-start justify-between gap-2">
                                  <button
                                    type="button"
                                    onClick={() => onEditTask(task)}
                                    className="text-left text-sm font-semibold text-slate-900 hover:text-blue-700 cursor-pointer"
                                  >
                                    {task.stepOrder}. {task.title}
                                  </button>
                                  <span
                                    className={`font-mono text-xs tabular-nums shrink-0 ${
                                      overdue ? 'font-semibold text-red-600' : 'text-slate-500'
                                    }`}
                                  >
                                    {formatDateVN(task.dueDate).slice(0, 5)}
                                  </span>
                                </div>
                                {canEdit ? (
                                  <select
                                    value={task.status}
                                    onChange={(e) =>
                                      onQuickStatusChange(task, e.target.value as TaskStatus)
                                    }
                                    className={`h-10 w-full rounded-lg border border-slate-200 bg-white px-3 text-sm font-semibold focus:border-blue-600 focus:outline-none ${TASK_STATUS_STYLE[task.status]}`}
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
                );
              })
            )}
          </div>

          <div className="hidden md:block overflow-x-auto">
            <table className="w-full text-xs border-collapse">
              <thead>
                <tr className="border-b border-slate-200 bg-slate-50/80 text-left text-slate-600">
                  <th className="sticky left-0 z-10 bg-slate-50 py-3 pl-4 pr-3 font-semibold min-w-[210px] border-r border-slate-200">
                    Doanh nghiệp
                  </th>
                  {stepHeaders.map((tpl) => (
                    <th
                      key={tpl.stepOrder}
                      className="py-3 px-2.5 text-center font-semibold min-w-[116px]"
                    >
                      <div className="text-slate-900 whitespace-nowrap">
                        {tpl.stepOrder}. {tpl.title}
                      </div>
                      <div className="mt-0.5 font-normal text-[10px] text-slate-400">
                        {tpl.dueMonthOffset === 0 ? `Ngày ${tpl.dueDay} (T)` : `Ngày ${tpl.dueDay} (T+1)`}
                      </div>
                    </th>
                  ))}
                  {hasAnyExtraTasks && (
                    <th className="py-3 px-2.5 text-center font-semibold min-w-[150px] border-l border-slate-200">
                      <div className="text-slate-900 whitespace-nowrap">Phát sinh / Bổ sung</div>
                      <div className="mt-0.5 font-normal text-[10px] text-slate-400">
                        Ngoài đầu việc mẫu
                      </div>
                    </th>
                  )}
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {visibleClients.length === 0 ? (
                  <tr>
                    <td
                      colSpan={stepHeaders.length + 1 + (hasAnyExtraTasks ? 1 : 0)}
                      className="px-5 py-10 text-center text-sm text-slate-500"
                    >
                      Không có doanh nghiệp nào khớp bộ lọc.
                    </td>
                  </tr>
                ) : (
                  visibleClients.map((client) => {
                    const cTasks = periodTasks.filter((t) => t.clientId === client.id);
                    const { byStep, extraTasks } = splitClientTasks(cTasks);
                    return (
                      <tr key={client.id} className="hover:bg-slate-50/60 transition-colors">
                        <td className="sticky left-0 z-10 bg-white py-3 pl-4 pr-3 border-r border-slate-100">
                          <button
                            type="button"
                            onClick={() => onSelectClient(client.id)}
                            className="text-left font-semibold text-slate-900 hover:text-blue-700 cursor-pointer block truncate max-w-[200px]"
                          >
                            {client.name}
                          </button>
                          <div className="mt-0.5 text-[11px] text-slate-500">
                            {client.taxCycle === 'monthly' ? 'Khai tháng' : 'Khai quý'} ·{' '}
                            {memberMap.get(client.assigneeId)?.name || 'Chưa giao'}
                          </div>
                        </td>
                        {stepHeaders.map((tpl) => {
                          const task = byStep.get(tpl.stepOrder);
                          if (!task) {
                            return (
                              <td key={tpl.stepOrder} className="py-2.5 px-2 text-center">
                                <span className="text-[11px] text-slate-300">—</span>
                              </td>
                            );
                          }
                          const overdue = isTaskOverdue(task);
                          return (
                            <td key={tpl.stepOrder} className="py-2.5 px-2 text-center align-middle">
                              <button
                                type="button"
                                onClick={() => onEditTask(task)}
                                className={`w-full rounded-md px-2 py-1.5 text-center transition-colors cursor-pointer ${TASK_STATUS_BG[task.status]} hover:ring-1 hover:ring-slate-300`}
                                title={`${task.title} · Hạn ${formatDateVN(task.dueDate)}${
                                  task.status === 'Hoàn thành' && task.completedAt
                                    ? ` · Thực tế ${formatDateVN(task.completedAt)}`
                                    : ''
                                }`}
                              >
                                <div className="font-semibold whitespace-nowrap flex items-center justify-center gap-1">
                                  {task.status === 'Chờ khách' && (
                                    <Flag className="h-3 w-3 shrink-0" />
                                  )}
                                  <span>{MATRIX_SHORT_CODE[task.status]}</span>
                                </div>
                                <div
                                  className={`mt-0.5 font-mono text-[10px] tabular-nums ${
                                    overdue
                                      ? 'font-bold text-red-600'
                                      : task.status === 'Hoàn thành' &&
                                        task.completedAt &&
                                        task.dueDate &&
                                        task.completedAt > task.dueDate
                                      ? 'font-semibold text-red-600'
                                      : 'opacity-75'
                                  }`}
                                >
                                  {task.status === 'Hoàn thành' && task.completedAt
                                    ? `✓ ${task.completedAt.slice(8, 10)}/${task.completedAt.slice(5, 7)}`
                                    : task.dueDate
                                    ? `${task.dueDate.slice(8, 10)}/${task.dueDate.slice(5, 7)}`
                                    : '—'}
                                  {overdue ? ' !' : ''}
                                </div>
                              </button>
                            </td>
                          );
                        })}
                        {hasAnyExtraTasks && (
                          <td className="py-2.5 px-2 align-middle border-l border-slate-100">
                            {extraTasks.length === 0 ? (
                              <div className="text-center text-[11px] text-slate-300">—</div>
                            ) : (
                              <div className="space-y-1">
                                {extraTasks.map((et) => {
                                  const overdue = isTaskOverdue(et);
                                  return (
                                    <button
                                      key={et.id}
                                      type="button"
                                      onClick={() => onEditTask(et)}
                                      className={`w-full rounded-md px-2 py-1 text-left transition-colors cursor-pointer ${TASK_STATUS_BG[et.status]} hover:ring-1 hover:ring-slate-300`}
                                      title={`${et.title} · Hạn ${formatDateVN(et.dueDate)}`}
                                    >
                                      <div className="truncate font-semibold max-w-[145px]">
                                        {et.title}
                                      </div>
                                      <div className="flex items-center justify-between gap-1 text-[10px] opacity-80 font-mono">
                                        <span>{MATRIX_SHORT_CODE[et.status]}</span>
                                        <span className={overdue ? 'font-bold text-red-600' : ''}>
                                          {et.dueDate ? `${et.dueDate.slice(8, 10)}/${et.dueDate.slice(5, 7)}` : '—'}
                                        </span>
                                      </div>
                                    </button>
                                  );
                                })}
                              </div>
                            )}
                          </td>
                        )}
                      </tr>
                    );
                  })
                )}
              </tbody>
            </table>
          </div>
        </div>
      ) : (
        /* KANBAN VIEW */
        <>
          {/* Mobile Tabbed Single-Column Kanban (< md) */}
          <div className="md:hidden space-y-3">
            <div className="flex gap-1.5 overflow-x-auto pb-1">
              {TASK_STATUSES.map((st) => {
                const count = periodTasks.filter(
                  (t) =>
                    visibleClients.some((c) => c.id === t.clientId) && t.status === st
                ).length;
                const active = mobileKanbanTab === st;
                return (
                  <button
                    key={st}
                    type="button"
                    onClick={() => setMobileKanbanTab(st)}
                    className={`min-h-[40px] shrink-0 rounded-lg border px-3 py-2 text-xs font-semibold transition-colors whitespace-nowrap cursor-pointer ${
                      active
                        ? 'border-slate-900 bg-slate-900 text-white'
                        : 'border-slate-200 bg-white text-slate-600 hover:bg-slate-50'
                    }`}
                  >
                    {MATRIX_SHORT_CODE[st]} ({count})
                  </button>
                );
              })}
            </div>

            <div className="space-y-2.5">
              {(() => {
                const visibleSet = new Set(visibleClients.map((c) => c.id));
                const mobileItems = periodTasks.filter(
                  (t) => visibleSet.has(t.clientId) && t.status === mobileKanbanTab
                );
                if (mobileItems.length === 0) {
                  return (
                    <div className="rounded-xl border border-slate-200 bg-white px-5 py-10 text-center text-sm text-slate-500">
                      Không có công việc nào ở trạng thái {mobileKanbanTab}.
                    </div>
                  );
                }
                return mobileItems.map((task) => {
                  const client = clientMap.get(task.clientId);
                  const overdue = isTaskOverdue(task);
                  return (
                    <div
                      key={task.id}
                      className="rounded-xl border border-slate-200 bg-white p-4 space-y-3"
                    >
                      <button
                        type="button"
                        onClick={() => onEditTask(task)}
                        className="text-left w-full cursor-pointer"
                      >
                        <p className="text-xs font-medium text-slate-500 truncate">
                          {client?.name || 'Doanh nghiệp'}
                        </p>
                        <p className="mt-0.5 text-[15px] font-semibold text-slate-900 leading-snug">
                          {task.stepOrder}. {task.title}
                        </p>
                      </button>
                      <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                        <span
                          className={`font-mono tabular-nums ${
                            overdue ? 'font-semibold text-red-600' : 'text-slate-600'
                          }`}
                        >
                          Hạn: {formatDateVN(task.dueDate)}
                        </span>
                        {task.completedAt && (
                          <span
                            className={`font-mono font-medium tabular-nums ${
                              task.dueDate && task.completedAt > task.dueDate
                                ? 'text-red-600'
                                : 'text-emerald-700'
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
                          className={`h-10 w-full rounded-lg border border-slate-200 bg-white px-3 text-sm font-semibold focus:border-blue-600 focus:outline-none ${TASK_STATUS_STYLE[task.status]}`}
                        >
                          {TASK_STATUSES.map((st) => (
                            <option key={st} value={st} className="text-slate-900">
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

          <div className="hidden md:grid grid-cols-1 gap-4 md:grid-cols-2 xl:grid-cols-5 items-start">
          {TASK_STATUSES.map((colStatus) => {
            const items = filteredTasks.filter((t) => t.status === colStatus);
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
                  const task = filteredTasks.find((t) => t.id === droppedId);
                  if (task && task.status !== colStatus) {
                    onQuickStatusChange(task, colStatus);
                  }
                }}
                className={`rounded-xl border p-3 min-h-[260px] transition-colors ${
                  isOver
                    ? 'border-blue-500 bg-blue-50/60 ring-1 ring-blue-300'
                    : 'border-slate-200 bg-slate-50/70'
                }`}
              >
                <div className="mb-3 flex items-center justify-between px-1">
                  <span className={`text-xs font-semibold ${TASK_STATUS_STYLE[colStatus]}`}>
                    {colStatus}
                  </span>
                  <span className="font-mono text-xs text-slate-400 tabular-nums">
                    {items.length}
                  </span>
                </div>
                <div className="space-y-2.5">
                  {items.map((task) => {
                    const client = clientMap.get(task.clientId);
                    const overdue = isTaskOverdue(task);
                    const isDragging = dragTaskId === task.id;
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
                            ? 'border-blue-400 opacity-50 shadow-sm'
                            : 'border-slate-200'
                        } ${
                          canEdit
                            ? 'cursor-grab active:cursor-grabbing hover:border-slate-300'
                            : 'hover:border-slate-300'
                        }`}
                      >
                        <button
                          type="button"
                          onClick={() => onEditTask(task)}
                          className="text-left w-full cursor-pointer"
                        >
                          <p className="text-[11px] text-slate-500 truncate">
                            {client?.name || 'Doanh nghiệp'}
                          </p>
                          <p className="mt-0.5 text-xs font-semibold text-slate-900 leading-snug">
                            {task.stepOrder}. {task.title}
                          </p>
                        </button>
                        <div className="flex items-center justify-between gap-2 pt-1 border-t border-slate-100">
                          <div className="flex flex-col leading-tight min-w-0">
                            <span
                              className={`font-mono text-[11px] tabular-nums ${
                                overdue ? 'font-semibold text-red-600' : 'text-slate-500'
                              }`}
                            >
                              Hạn: {formatDateVN(task.dueDate)}
                            </span>
                            {task.completedAt && (
                              <span
                                className={`font-mono text-[10px] font-medium tabular-nums ${
                                  task.dueDate && task.completedAt > task.dueDate
                                    ? 'text-red-600'
                                    : 'text-emerald-700'
                                }`}
                              >
                                HT: {formatDateVN(task.completedAt)}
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
                              className="h-6 rounded border border-slate-200 bg-white px-1.5 text-[11px] text-slate-700 focus:outline-none cursor-pointer"
                            >
                              {TASK_STATUSES.map((st) => (
                                <option key={st} value={st}>
                                  {MATRIX_SHORT_CODE[st]}
                                </option>
                              ))}
                            </select>
                          )}
                        </div>
                      </div>
                    );
                  })}
                  {items.length === 0 && (
                    <p
                      className={`py-6 text-center text-xs ${
                        isOver ? 'font-medium text-blue-700' : 'text-slate-400'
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
        </>
      )}
    </div>
  );
};
