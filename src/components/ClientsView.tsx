import React, { useMemo, useState } from 'react';
import { Download, Search } from 'lucide-react';
import {
  AccountingTask,
  ClientCompany,
  Contract,
  Member,
  TaxRecord,
} from '../types';
import {
  CLIENT_STATUS_LABELS,
  computeTaxTotals,
  CONTRACT_STATUS_LABELS,
  exportToCsv,
  formatPeriodLabel,
  formatVND,
} from '../utils/accounting';
import { PeriodSelector } from './PeriodSelector';

interface ClientsViewProps {
  periodKey: string;
  onChangePeriod: (p: string) => void;
  clients: ClientCompany[];
  members: Member[];
  contracts: Contract[];
  tasks: AccountingTask[];
  taxRecords: TaxRecord[];
  showContracts?: boolean;
  onSelectClient: (clientId: string) => void;
}

export const ClientsView: React.FC<ClientsViewProps> = ({
  periodKey,
  onChangePeriod,
  clients,
  members,
  contracts,
  tasks,
  taxRecords,
  showContracts = true,
  onSelectClient,
}) => {
  const [search, setSearch] = useState('');
  const [cycleFilter, setCycleFilter] = useState<'all' | 'monthly' | 'quarterly'>('all');
  const [statusFilter, setStatusFilter] = useState<'all' | 'active' | 'paused' | 'closed'>('all');

  const memberMap = useMemo(() => {
    const m = new Map<string, Member>();
    members.forEach((mb) => m.set(mb.id, mb));
    return m;
  }, [members]);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return clients.filter((c) => {
      if (cycleFilter !== 'all' && c.taxCycle !== cycleFilter) return false;
      if (statusFilter !== 'all' && c.status !== statusFilter) return false;
      if (!q) return true;
      return (
        c.name.toLowerCase().includes(q) ||
        c.taxCode.toLowerCase().includes(q) ||
        c.code.toLowerCase().includes(q) ||
        c.contactName.toLowerCase().includes(q)
      );
    });
  }, [clients, search, cycleFilter, statusFilter]);

  const handleExport = () => {
    exportToCsv(
      `danh_sach_khach_hang_${periodKey}.csv`,
      [
        'Mã KH',
        'Tên doanh nghiệp',
        'Mã số thuế',
        'Chu kỳ khai thuế',
        'Người phụ trách',
        'Liên hệ',
        'SĐT',
        'Trạng thái',
      ],
      filtered.map((c) => [
        c.code,
        c.name,
        c.taxCode,
        c.taxCycle === 'monthly' ? 'Hàng tháng' : 'Theo quý',
        memberMap.get(c.assigneeId)?.name || '',
        c.contactName,
        c.contactPhone,
        CLIENT_STATUS_LABELS[c.status],
      ])
    );
  };

  return (
    <div className="space-y-5">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight text-slate-900">
            Khách hàng doanh nghiệp
          </h1>
          <p className="mt-1 text-sm text-slate-500">
            {filtered.length} doanh nghiệp · Tiến độ công việc và thuế hiển thị theo{' '}
            {formatPeriodLabel(periodKey)}
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2.5">
          <PeriodSelector periodKey={periodKey} onChange={onChangePeriod} />
          <button
            type="button"
            onClick={handleExport}
            className="inline-flex h-9 items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 text-xs font-semibold text-slate-700 hover:bg-slate-50 transition-colors cursor-pointer whitespace-nowrap"
          >
            <Download className="h-3.5 w-3.5" />
            Xuất CSV
          </button>
        </div>
      </div>

      {/* Filters */}
      <div className="flex flex-col gap-3 md:flex-row md:items-center md:justify-between">
        <div className="relative w-full md:max-w-sm">
          <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Tìm tên công ty, mã số thuế, mã KH..."
            className="h-9 w-full rounded-lg border border-slate-200 bg-white pl-9 pr-3 text-sm text-slate-900 placeholder:text-slate-400 focus:border-blue-600 focus:outline-none focus:ring-1 focus:ring-blue-600"
          />
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <div className="inline-flex rounded-lg bg-slate-100 p-1">
            {[
              { id: 'all', label: 'Tất cả' },
              { id: 'monthly', label: 'Khai tháng' },
              { id: 'quarterly', label: 'Khai quý' },
            ].map((item) => (
              <button
                key={item.id}
                type="button"
                onClick={() => setCycleFilter(item.id as 'all' | 'monthly' | 'quarterly')}
                className={`rounded-md px-3 py-1 text-xs font-medium transition-colors cursor-pointer whitespace-nowrap ${
                  cycleFilter === item.id
                    ? 'bg-white text-slate-900 shadow-sm'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                {item.label}
              </button>
            ))}
          </div>

          <select
            value={statusFilter}
            onChange={(e) => setStatusFilter(e.target.value as 'all' | 'active' | 'paused' | 'closed')}
            className="h-9 rounded-lg border border-slate-200 bg-white px-3 text-xs font-medium text-slate-700 focus:border-blue-600 focus:outline-none"
          >
            <option value="all">Mọi trạng thái</option>
            <option value="active">Đang hợp tác</option>
            <option value="paused">Tạm dừng</option>
            <option value="closed">Đã thanh lý</option>
          </select>
        </div>
      </div>

      {/* List / Table */}
      <div className="rounded-xl border border-slate-200 bg-white overflow-hidden">
        {filtered.length === 0 ? (
          <p className="px-5 py-10 text-center text-sm text-slate-500">
            Không tìm thấy doanh nghiệp phù hợp.
          </p>
        ) : (
          <>
            {/* Mobile Card List */}
            <div className="md:hidden divide-y divide-slate-100">
              {filtered.map((client) => {
                const member = memberMap.get(client.assigneeId);
                const cTasks = tasks.filter(
                  (t) =>
                    t.clientId === client.id &&
                    t.periodKey === periodKey &&
                    t.status !== 'Không áp dụng'
                );
                const done = cTasks.filter((t) => t.status === 'Hoàn thành').length;
                const wait = cTasks.filter(
                  (t) => t.status === 'Chờ khách' || t.waitingCustomer
                ).length;
                const latestContract = contracts.find((ct) => ct.clientId === client.id);
                const taxRec = taxRecords.find(
                  (r) => r.clientId === client.id && r.periodKey === periodKey
                );
                const remainingTax = taxRec ? computeTaxTotals(taxRec).remaining : null;

                return (
                  <button
                    key={client.id}
                    type="button"
                    onClick={() => onSelectClient(client.id)}
                    className="w-full p-4 text-left hover:bg-slate-50 active:bg-slate-100/70 transition-colors cursor-pointer space-y-2.5 block"
                  >
                    <div className="flex items-start justify-between gap-2">
                      <div className="min-w-0">
                        <p className="text-[15px] font-semibold text-slate-900 leading-snug">
                          {client.name}
                        </p>
                        <p className="mt-0.5 text-xs text-slate-500 font-mono tabular-nums">
                          {client.code ? `${client.code} · ` : ''}MST {client.taxCode}
                        </p>
                      </div>
                      <span
                        className={`text-xs font-semibold shrink-0 ${
                          client.status === 'active'
                            ? 'text-emerald-700'
                            : client.status === 'paused'
                            ? 'text-amber-700'
                            : 'text-slate-400'
                        }`}
                      >
                        {CLIENT_STATUS_LABELS[client.status]}
                      </span>
                    </div>

                    <div className="grid grid-cols-2 gap-x-3 gap-y-2 rounded-lg bg-slate-50 p-3 text-xs">
                      <div>
                        <span className="text-slate-500">Khai thuế · Phụ trách</span>
                        <p className="mt-0.5 font-medium text-slate-800 truncate">
                          {client.taxCycle === 'monthly' ? 'Tháng' : 'Quý'} · {member?.name || 'Chưa giao'}
                        </p>
                      </div>
                      <div className="text-right">
                        <span className="text-slate-500">Tiến độ T</span>
                        <p className="mt-0.5 font-mono font-semibold text-slate-900 tabular-nums">
                          {cTasks.length > 0 ? `${done}/${cTasks.length}` : 'Chưa tạo'}
                          {wait > 0 ? ` (${wait} chờ)` : ''}
                        </p>
                      </div>
                      {showContracts && (
                        <div>
                          <span className="text-slate-500">Hợp đồng</span>
                          <p className="mt-0.5 font-mono text-slate-800 truncate">
                            {latestContract
                              ? `${latestContract.contractNo} · ${CONTRACT_STATUS_LABELS[latestContract.status]}`
                              : 'Chưa có HĐ'}
                          </p>
                        </div>
                      )}
                      <div className={showContracts ? 'text-right' : 'col-span-2 flex items-center justify-between'}>
                        <span className="text-slate-500">Thuế còn nộp</span>
                        <p className="mt-0.5 font-mono font-semibold tabular-nums">
                          {remainingTax === null ? (
                            <span className="text-slate-400">—</span>
                          ) : remainingTax > 0 ? (
                            <span className="text-red-600">{formatVND(remainingTax)}</span>
                          ) : (
                            <span className="text-emerald-700">Đã đủ</span>
                          )}
                        </p>
                      </div>
                    </div>
                  </button>
                );
              })}
            </div>

            {/* Desktop Table */}
            <div className="hidden md:block overflow-x-auto">
              <table className="w-full text-sm">
                <thead>
                  <tr className="border-b border-slate-200 bg-slate-50/70 text-left text-xs font-medium text-slate-500">
                    <th className="py-3 pl-5 pr-3">Doanh nghiệp / MST</th>
                    <th className="py-3 px-3 whitespace-nowrap">Kỳ khai thuế</th>
                    <th className="py-3 px-3 whitespace-nowrap">Phụ trách</th>
                    {showContracts && <th className="py-3 px-3 whitespace-nowrap">Hợp đồng</th>}
                    <th className="py-3 px-3 text-right whitespace-nowrap">Tiến độ T</th>
                    <th className="py-3 px-3 text-right whitespace-nowrap">Thuế còn nộp</th>
                    <th className="py-3 pl-3 pr-5 whitespace-nowrap">Trạng thái</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {filtered.map((client) => {
                    const member = memberMap.get(client.assigneeId);
                    const cTasks = tasks.filter(
                      (t) =>
                        t.clientId === client.id &&
                        t.periodKey === periodKey &&
                        t.status !== 'Không áp dụng'
                    );
                    const done = cTasks.filter((t) => t.status === 'Hoàn thành').length;
                    const wait = cTasks.filter((t) => t.status === 'Chờ khách' || t.waitingCustomer).length;
                    const latestContract = contracts.find((ct) => ct.clientId === client.id);
                    const taxRec = taxRecords.find(
                      (r) => r.clientId === client.id && r.periodKey === periodKey
                    );
                    const remainingTax = taxRec ? computeTaxTotals(taxRec).remaining : null;

                    return (
                      <tr
                        key={client.id}
                        onClick={() => onSelectClient(client.id)}
                        className="hover:bg-slate-50 transition-colors cursor-pointer"
                      >
                        <td className="py-3.5 pl-5 pr-3">
                          <div className="font-semibold text-slate-900">{client.name}</div>
                          <div className="mt-0.5 text-xs text-slate-500 font-mono tabular-nums">
                            {client.code ? `${client.code} · ` : ''}MST {client.taxCode}
                          </div>
                        </td>
                        <td className="py-3.5 px-3 text-xs text-slate-700 whitespace-nowrap">
                          {client.taxCycle === 'monthly' ? 'Hàng tháng' : 'Theo quý'}
                        </td>
                        <td className="py-3.5 px-3 text-xs text-slate-700 whitespace-nowrap">
                          {member?.name || '—'}
                        </td>
                        {showContracts && (
                          <td className="py-3.5 px-3 text-xs whitespace-nowrap">
                            {latestContract ? (
                              <div>
                                <span className="font-mono text-slate-700">{latestContract.contractNo}</span>
                                <span className="text-slate-400"> · </span>
                                <span
                                  className={
                                    latestContract.status === 'expired'
                                      ? 'text-red-600 font-medium'
                                      : latestContract.status === 'expiring'
                                      ? 'text-amber-700 font-medium'
                                      : 'text-emerald-700'
                                  }
                                >
                                  {CONTRACT_STATUS_LABELS[latestContract.status]}
                                </span>
                              </div>
                            ) : (
                              <span className="text-slate-400">Chưa có HĐ</span>
                            )}
                          </td>
                        )}
                        <td className="py-3.5 px-3 text-right font-mono text-xs tabular-nums whitespace-nowrap">
                          {cTasks.length > 0 ? (
                            <span className="text-slate-800">
                              {done}/{cTasks.length}
                              {wait > 0 && (
                                <span className="ml-1.5 text-amber-700 font-semibold">
                                  ({wait} chờ)
                                </span>
                              )}
                            </span>
                          ) : (
                            <span className="text-slate-400">Chưa tạo</span>
                          )}
                        </td>
                        <td className="py-3.5 px-3 text-right font-mono text-xs tabular-nums whitespace-nowrap">
                          {remainingTax === null ? (
                            <span className="text-slate-400">—</span>
                          ) : remainingTax > 0 ? (
                            <span className="font-semibold text-red-600">
                              {formatVND(remainingTax)}
                            </span>
                          ) : (
                            <span className="text-emerald-700 font-medium">Đã đủ</span>
                          )}
                        </td>
                        <td className="py-3.5 pl-3 pr-5 text-xs font-medium whitespace-nowrap">
                          <span
                            className={
                              client.status === 'active'
                                ? 'text-emerald-700'
                                : client.status === 'paused'
                                ? 'text-amber-700'
                                : 'text-slate-400'
                            }
                          >
                            {CLIENT_STATUS_LABELS[client.status]}
                          </span>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </>
        )}
      </div>
    </div>
  );
};
