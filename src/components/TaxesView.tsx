import React, { useMemo, useState } from 'react';
import { Download, Plus, Search } from 'lucide-react';
import { ClientCompany, TaxRecord, UserRole } from '../types';
import {
  computeTaxTotals,
  exportToCsv,
  formatDateVN,
  formatPeriodLabel,
  formatVND,
} from '../utils/accounting';
import { PeriodSelector } from './PeriodSelector';

interface TaxesViewProps {
  periodKey: string;
  onChangePeriod: (p: string) => void;
  userRole: UserRole;
  clients: ClientCompany[];
  taxRecords: TaxRecord[];
  onAddTax: (clientId?: string) => void;
  onEditTax: (record: TaxRecord) => void;
}

export const TaxesView: React.FC<TaxesViewProps> = ({
  periodKey,
  onChangePeriod,
  userRole,
  clients,
  taxRecords,
  onAddTax,
  onEditTax,
}) => {
  const [scope, setScope] = useState<'period' | 'all'>('period');
  const [search, setSearch] = useState('');
  const canEdit = userRole === 'admin' || userRole === 'member';

  const clientMap = useMemo(() => {
    const m = new Map<string, ClientCompany>();
    clients.forEach((c) => m.set(c.id, c));
    return m;
  }, [clients]);

  const rows = useMemo(() => {
    const q = search.trim().toLowerCase();
    return taxRecords.filter((r) => {
      if (scope === 'period' && r.periodKey !== periodKey) return false;
      if (!q) return true;
      const c = clientMap.get(r.clientId);
      return (
        (c?.name || '').toLowerCase().includes(q) ||
        (c?.taxCode || '').toLowerCase().includes(q) ||
        r.periodKey.includes(q)
      );
    });
  }, [taxRecords, scope, periodKey, search, clientMap]);

  const summary = useMemo(() => {
    return rows.reduce(
      (acc, r) => {
        acc.vatEst += r.vatEstimated;
        acc.vatPaid += r.vatPaid;
        acc.pitEst += r.pitEstimated;
        acc.pitPaid += r.pitPaid;
        acc.citEst += r.citEstimated;
        acc.citPaid += r.citPaid;
        const { totalEstimated, totalPaid, remaining } = computeTaxTotals(r);
        acc.totalEst += totalEstimated;
        acc.totalPaid += totalPaid;
        acc.remaining += remaining;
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
  }, [rows]);

  const handleExport = () => {
    exportToCsv(
      `so_thue_${scope === 'period' ? periodKey : 'tat_ca'}.csv`,
      [
        'Doanh nghiệp',
        'MST',
        'Kỳ',
        'Loại kỳ',
        'GTGT tạm nộp',
        'GTGT đã nộp',
        'Ngày nộp GTGT',
        'TNCN tạm nộp',
        'TNCN đã nộp',
        'Ngày nộp TNCN',
        'TNDN tạm nộp',
        'TNDN đã nộp',
        'Ngày nộp TNDN',
        'Tổng tạm nộp',
        'Tổng đã nộp',
        'Còn phải nộp',
        'Ghi chú',
      ],
      rows.map((r) => {
        const c = clientMap.get(r.clientId);
        const { totalEstimated, totalPaid, remaining } = computeTaxTotals(r);
        return [
          c?.name || '',
          c?.taxCode || '',
          r.periodKey,
          r.periodType === 'quarter' ? 'Quý' : 'Tháng',
          r.vatEstimated,
          r.vatPaid,
          r.vatPaidDate,
          r.pitEstimated,
          r.pitPaid,
          r.pitPaidDate,
          r.citEstimated,
          r.citPaid,
          r.citPaidDate,
          totalEstimated,
          totalPaid,
          remaining,
          r.notes,
        ];
      })
    );
  };

  return (
    <div className="space-y-5">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight text-slate-900">
            Sổ thuế GTGT · TNCN · TNDN
          </h1>
          <p className="mt-1 text-sm text-slate-500">
            Theo dõi số thuế tạm nộp, đã nộp và chênh lệch còn phải nộp của từng công ty
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          {scope === 'period' && (
            <PeriodSelector periodKey={periodKey} onChange={onChangePeriod} />
          )}
          <button
            type="button"
            onClick={handleExport}
            className="inline-flex h-9 items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 text-xs font-semibold text-slate-700 hover:bg-slate-50 cursor-pointer whitespace-nowrap"
          >
            <Download className="h-3.5 w-3.5" />
            Xuất CSV
          </button>
          {canEdit && (
            <button
              type="button"
              onClick={() => onAddTax()}
              className="inline-flex h-9 items-center gap-1.5 rounded-lg bg-blue-700 px-3.5 text-xs font-semibold text-white hover:bg-blue-800 cursor-pointer whitespace-nowrap"
            >
              <Plus className="h-3.5 w-3.5" />
              Ghi nhận thuế
            </button>
          )}
        </div>
      </div>

      {/* KPI Summary Strip */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 rounded-xl border border-slate-200 bg-white divide-y sm:divide-y-0 sm:divide-x divide-slate-200">
        <div className="p-4">
          <p className="text-xs text-slate-500">Thuế GTGT (Tạm / Đã)</p>
          <p className="mt-1.5 font-mono text-sm font-semibold text-slate-900 tabular-nums">
            {formatVND(summary.vatEst)}
          </p>
          <p className="font-mono text-xs text-emerald-700 tabular-nums">
            Đã nộp: {formatVND(summary.vatPaid)}
          </p>
        </div>
        <div className="p-4">
          <p className="text-xs text-slate-500">Thuế TNCN (Tạm / Đã)</p>
          <p className="mt-1.5 font-mono text-sm font-semibold text-slate-900 tabular-nums">
            {formatVND(summary.pitEst)}
          </p>
          <p className="font-mono text-xs text-emerald-700 tabular-nums">
            Đã nộp: {formatVND(summary.pitPaid)}
          </p>
        </div>
        <div className="p-4">
          <p className="text-xs text-slate-500">Thuế TNDN (Tạm / Đã)</p>
          <p className="mt-1.5 font-mono text-sm font-semibold text-slate-900 tabular-nums">
            {formatVND(summary.citEst)}
          </p>
          <p className="font-mono text-xs text-emerald-700 tabular-nums">
            Đã nộp: {formatVND(summary.citPaid)}
          </p>
        </div>
        <div className="p-4 bg-slate-50/60">
          <p className="text-xs font-medium text-slate-600">Tổng còn phải nộp</p>
          <p
            className={`mt-1.5 font-mono text-lg font-semibold tabular-nums ${
              summary.remaining > 0 ? 'text-red-600' : 'text-emerald-700'
            }`}
          >
            {formatVND(summary.remaining)}
          </p>
          <p className="text-[11px] text-slate-500 tabular-nums">
            {scope === 'period' ? formatPeriodLabel(periodKey) : `${rows.length} bản ghi`}
          </p>
        </div>
      </div>

      {/* Filters */}
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div className="relative w-full sm:max-w-sm">
          <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Tìm doanh nghiệp, mã số thuế, kỳ..."
            className="h-10 sm:h-9 w-full rounded-lg border border-slate-200 bg-white pl-9 pr-3 text-sm focus:border-blue-600 focus:outline-none"
          />
        </div>
        <div className="inline-flex rounded-lg bg-slate-100 p-1 self-start">
          <button
            type="button"
            onClick={() => setScope('period')}
            className={`rounded-md px-3.5 py-2 sm:py-1.5 text-sm sm:text-xs font-medium cursor-pointer whitespace-nowrap ${
              scope === 'period'
                ? 'bg-white text-slate-900 shadow-sm'
                : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            Theo kỳ đang chọn
          </button>
          <button
            type="button"
            onClick={() => setScope('all')}
            className={`rounded-md px-3.5 py-2 sm:py-1.5 text-sm sm:text-xs font-medium cursor-pointer whitespace-nowrap ${
              scope === 'all'
                ? 'bg-white text-slate-900 shadow-sm'
                : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            Tất cả các kỳ
          </button>
        </div>
      </div>

      {/* Ledger Table & Mobile Cards */}
      <div className="rounded-xl border border-slate-200 bg-white overflow-hidden">
        <div className="md:hidden">
          {rows.length === 0 ? (
            <p className="px-5 py-10 text-center text-sm text-slate-500">
              Chưa có số liệu thuế trong phạm vi đang xem.
            </p>
          ) : (
            <div className="divide-y divide-slate-100">
              {rows.map((r) => {
                const client = clientMap.get(r.clientId);
                const { remaining } = computeTaxTotals(r);
                return (
                  <div
                    key={r.id}
                    onClick={() => canEdit && onEditTax(r)}
                    className={`p-4 space-y-3 ${canEdit ? 'active:bg-slate-50 cursor-pointer' : ''}`}
                  >
                    <div className="flex items-start justify-between gap-2">
                      <div className="min-w-0 flex-1">
                        <h3 className="text-[15px] font-semibold text-slate-900 leading-snug">
                          {client?.name || 'Doanh nghiệp'}
                        </h3>
                        <p className="mt-0.5 text-xs text-slate-500 font-mono">
                          MST {client?.taxCode || '—'} · {r.periodKey} ({r.periodType === 'quarter' ? 'Quý' : 'Tháng'})
                        </p>
                      </div>
                      <div className="text-right shrink-0">
                        <p className="text-[11px] text-slate-400">Còn nộp</p>
                        <p
                          className={`font-mono text-sm font-semibold tabular-nums ${
                            remaining > 0 ? 'text-red-600' : remaining < 0 ? 'text-blue-700' : 'text-emerald-700'
                          }`}
                        >
                          {remaining > 0
                            ? formatVND(remaining)
                            : remaining < 0
                            ? `Dư ${formatVND(Math.abs(remaining))}`
                            : 'Đã nộp đủ'}
                        </p>
                      </div>
                    </div>

                    <div className="space-y-1.5 rounded-lg bg-slate-50 p-3 text-xs">
                      <div className="flex items-center justify-between gap-2">
                        <span className="font-medium text-slate-600">GTGT</span>
                        <span className="font-mono tabular-nums text-slate-900">
                          {formatVND(r.vatEstimated)} ·{' '}
                          <span className="text-emerald-700">
                            Đã {formatVND(r.vatPaid)}
                            {r.vatPaidDate ? ` (${formatDateVN(r.vatPaidDate).slice(0, 5)})` : ''}
                          </span>
                        </span>
                      </div>
                      <div className="flex items-center justify-between gap-2">
                        <span className="font-medium text-slate-600">TNCN</span>
                        <span className="font-mono tabular-nums text-slate-900">
                          {formatVND(r.pitEstimated)} ·{' '}
                          <span className="text-emerald-700">
                            Đã {formatVND(r.pitPaid)}
                            {r.pitPaidDate ? ` (${formatDateVN(r.pitPaidDate).slice(0, 5)})` : ''}
                          </span>
                        </span>
                      </div>
                      <div className="flex items-center justify-between gap-2">
                        <span className="font-medium text-slate-600">TNDN</span>
                        <span className="font-mono tabular-nums text-slate-900">
                          {formatVND(r.citEstimated)} ·{' '}
                          <span className="text-emerald-700">
                            Đã {formatVND(r.citPaid)}
                            {r.citPaidDate ? ` (${formatDateVN(r.citPaidDate).slice(0, 5)})` : ''}
                          </span>
                        </span>
                      </div>
                    </div>
                    {r.notes && <p className="text-xs text-slate-500">{r.notes}</p>}
                  </div>
                );
              })}
            </div>
          )}
        </div>

        <div className="hidden md:block overflow-x-auto">
          <table className="w-full text-sm">
            <thead>
              <tr className="border-b border-slate-200 bg-slate-50/70 text-left text-xs font-medium text-slate-500">
                <th className="py-3 pl-5 pr-3">Doanh nghiệp</th>
                <th className="py-3 px-3 whitespace-nowrap">Kỳ</th>
                <th className="py-3 px-3 text-right whitespace-nowrap">GTGT (Tạm / Đã · Ngày)</th>
                <th className="py-3 px-3 text-right whitespace-nowrap">TNCN (Tạm / Đã · Ngày)</th>
                <th className="py-3 px-3 text-right whitespace-nowrap">TNDN (Tạm / Đã · Ngày)</th>
                <th className="py-3 pl-3 pr-5 text-right whitespace-nowrap">Còn phải nộp</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {rows.length === 0 ? (
                <tr>
                  <td colSpan={6} className="px-5 py-10 text-center text-sm text-slate-500">
                    Chưa có số liệu thuế trong phạm vi đang xem.
                  </td>
                </tr>
              ) : (
                rows.map((r) => {
                  const client = clientMap.get(r.clientId);
                  const { remaining } = computeTaxTotals(r);
                  return (
                    <tr
                      key={r.id}
                      onClick={() => canEdit && onEditTax(r)}
                      className={canEdit ? 'hover:bg-slate-50 cursor-pointer' : ''}
                    >
                      <td className="py-3.5 pl-5 pr-3">
                        <div className="font-semibold text-slate-900">
                          {client?.name || 'Doanh nghiệp'}
                        </div>
                        <div className="mt-0.5 text-xs text-slate-500 font-mono">
                          MST {client?.taxCode || '—'}
                          {r.notes ? ` · ${r.notes.slice(0, 48)}` : ''}
                        </div>
                      </td>
                      <td className="py-3.5 px-3 whitespace-nowrap">
                        <div className="font-mono text-xs font-semibold text-slate-800">
                          {r.periodKey}
                        </div>
                        <div className="text-[11px] text-slate-500">
                          {r.periodType === 'quarter' ? 'Quý' : 'Tháng'}
                        </div>
                      </td>
                      <td className="py-3.5 px-3 text-right font-mono text-xs tabular-nums whitespace-nowrap">
                        <div className="text-slate-800">{formatVND(r.vatEstimated)}</div>
                        <div className="text-emerald-700">
                          {formatVND(r.vatPaid)}
                          {r.vatPaidDate ? ` (${formatDateVN(r.vatPaidDate).slice(0, 5)})` : ''}
                        </div>
                      </td>
                      <td className="py-3.5 px-3 text-right font-mono text-xs tabular-nums whitespace-nowrap">
                        <div className="text-slate-800">{formatVND(r.pitEstimated)}</div>
                        <div className="text-emerald-700">
                          {formatVND(r.pitPaid)}
                          {r.pitPaidDate ? ` (${formatDateVN(r.pitPaidDate).slice(0, 5)})` : ''}
                        </div>
                      </td>
                      <td className="py-3.5 px-3 text-right font-mono text-xs tabular-nums whitespace-nowrap">
                        <div className="text-slate-800">{formatVND(r.citEstimated)}</div>
                        <div className="text-emerald-700">
                          {formatVND(r.citPaid)}
                          {r.citPaidDate ? ` (${formatDateVN(r.citPaidDate).slice(0, 5)})` : ''}
                        </div>
                      </td>
                      <td className="py-3.5 pl-3 pr-5 text-right font-mono text-xs font-semibold tabular-nums whitespace-nowrap">
                        <span
                          className={
                            remaining > 0 ? 'text-red-600' : remaining < 0 ? 'text-blue-700' : 'text-emerald-700'
                          }
                        >
                          {remaining > 0
                            ? formatVND(remaining)
                            : remaining < 0
                            ? `Dư ${formatVND(Math.abs(remaining))}`
                            : 'Đã nộp đủ'}
                        </span>
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
};
