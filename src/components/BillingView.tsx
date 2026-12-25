import React, { useMemo, useState } from 'react';
import { Download, Plus, Search } from 'lucide-react';
import { ClientCompany, Contract, Invoice, UserRole } from '../types';
import {
  CONTRACT_STATUS_LABELS,
  exportToCsv,
  formatDateVN,
  formatVND,
  INVOICE_STATUS_LABELS,
} from '../utils/accounting';

interface BillingViewProps {
  userRole: UserRole;
  clients: ClientCompany[];
  contracts: Contract[];
  invoices: Invoice[];
  onAddContract: () => void;
  onEditContract: (c: Contract) => void;
  onAddInvoice: () => void;
  onEditInvoice: (i: Invoice) => void;
}

export const BillingView: React.FC<BillingViewProps> = ({
  userRole,
  clients,
  contracts,
  invoices,
  onAddContract,
  onEditContract,
  onAddInvoice,
  onEditInvoice,
}) => {
  const [tab, setTab] = useState<'contracts' | 'invoices'>('contracts');
  const [search, setSearch] = useState('');
  const canEdit = userRole === 'admin' || userRole === 'member';

  const clientMap = useMemo(() => {
    const m = new Map<string, ClientCompany>();
    clients.forEach((c) => m.set(c.id, c));
    return m;
  }, [clients]);

  const filteredContracts = useMemo(() => {
    const q = search.trim().toLowerCase();
    return contracts.filter((ct) => {
      if (!q) return true;
      const c = clientMap.get(ct.clientId);
      return (
        ct.contractNo.toLowerCase().includes(q) ||
        ct.title.toLowerCase().includes(q) ||
        (c?.name || '').toLowerCase().includes(q)
      );
    });
  }, [contracts, search, clientMap]);

  const filteredInvoices = useMemo(() => {
    const q = search.trim().toLowerCase();
    return invoices.filter((inv) => {
      if (!q) return true;
      const c = clientMap.get(inv.clientId);
      return (
        inv.invoiceNo.toLowerCase().includes(q) ||
        inv.periodKey.includes(q) ||
        (c?.name || '').toLowerCase().includes(q)
      );
    });
  }, [invoices, search, clientMap]);

  const totals = useMemo(() => {
    const monthlyValue = contracts
      .filter((c) => c.status === 'active' || c.status === 'expiring')
      .reduce((s, c) => s + c.serviceFee, 0);
    const invoicedTotal = invoices.reduce((s, i) => s + i.totalAmount, 0);
    const paidTotal = invoices
      .filter((i) => i.status === 'paid')
      .reduce((s, i) => s + i.totalAmount, 0);
    const overdueTotal = invoices
      .filter((i) => i.status === 'overdue')
      .reduce((s, i) => s + i.totalAmount, 0);
    return { monthlyValue, invoicedTotal, paidTotal, overdueTotal };
  }, [contracts, invoices]);

  const handleExport = () => {
    if (tab === 'contracts') {
      exportToCsv(
        'hop_dong_ke_toan.csv',
        ['Số HĐ', 'Doanh nghiệp', 'Nội dung', 'Bắt đầu', 'Kết thúc', 'Phí dịch vụ', 'Trạng thái'],
        filteredContracts.map((ct) => [
          ct.contractNo,
          clientMap.get(ct.clientId)?.name || '',
          ct.title,
          ct.startDate,
          ct.endDate,
          ct.serviceFee,
          CONTRACT_STATUS_LABELS[ct.status],
        ])
      );
    } else {
      exportToCsv(
        'hoa_don_dich_vu.csv',
        ['Số HĐ', 'Doanh nghiệp', 'Kỳ', 'Ngày xuất', 'Hạn TT', 'Tiền chưa thuế', 'VAT %', 'Tổng tiền', 'Trạng thái'],
        filteredInvoices.map((inv) => [
          inv.invoiceNo,
          clientMap.get(inv.clientId)?.name || '',
          inv.periodKey,
          inv.issueDate,
          inv.dueDate,
          inv.amount,
          inv.vatRate,
          inv.totalAmount,
          INVOICE_STATUS_LABELS[inv.status],
        ])
      );
    }
  };

  return (
    <div className="space-y-5">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight text-slate-900">
            Hợp đồng &amp; Hóa đơn
          </h1>
          <p className="mt-1 text-sm text-slate-500">
            Theo dõi hợp đồng dịch vụ kế toán, hạn tái ký và công nợ hóa đơn từng doanh nghiệp
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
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
              onClick={tab === 'contracts' ? onAddContract : onAddInvoice}
              className="inline-flex h-9 items-center gap-1.5 rounded-lg bg-blue-700 px-3.5 text-xs font-semibold text-white hover:bg-blue-800 cursor-pointer whitespace-nowrap"
            >
              <Plus className="h-3.5 w-3.5" />
              {tab === 'contracts' ? 'Thêm hợp đồng' : 'Tạo hóa đơn'}
            </button>
          )}
        </div>
      </div>

      {/* KPI Strip */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 rounded-xl border border-slate-200 bg-white divide-y sm:divide-y-0 sm:divide-x divide-slate-200">
        <div className="p-4">
          <p className="text-xs text-slate-500">Giá trị HĐ đang chạy</p>
          <p className="mt-1.5 font-mono text-lg font-semibold text-slate-900 tabular-nums">
            {formatVND(totals.monthlyValue)}
          </p>
        </div>
        <div className="p-4">
          <p className="text-xs text-slate-500">Tổng đã xuất hóa đơn</p>
          <p className="mt-1.5 font-mono text-lg font-semibold text-slate-900 tabular-nums">
            {formatVND(totals.invoicedTotal)}
          </p>
        </div>
        <div className="p-4">
          <p className="text-xs text-slate-500">Đã thu tiền</p>
          <p className="mt-1.5 font-mono text-lg font-semibold text-emerald-700 tabular-nums">
            {formatVND(totals.paidTotal)}
          </p>
        </div>
        <div className="p-4">
          <p className="text-xs text-slate-500">Hóa đơn quá hạn</p>
          <p className="mt-1.5 font-mono text-lg font-semibold text-red-600 tabular-nums">
            {formatVND(totals.overdueTotal)}
          </p>
        </div>
      </div>

      {/* Controls */}
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div className="relative w-full sm:max-w-sm">
          <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder={tab === 'contracts' ? 'Tìm số hợp đồng, công ty...' : 'Tìm số hóa đơn, kỳ, công ty...'}
            className="h-10 sm:h-9 w-full rounded-lg border border-slate-200 bg-white pl-9 pr-3 text-sm focus:border-blue-600 focus:outline-none"
          />
        </div>
        <div className="inline-flex rounded-lg bg-slate-100 p-1 self-start">
          <button
            type="button"
            onClick={() => setTab('contracts')}
            className={`rounded-md px-3.5 py-2 sm:py-1.5 text-sm sm:text-xs font-medium cursor-pointer whitespace-nowrap ${
              tab === 'contracts'
                ? 'bg-white text-slate-900 shadow-sm'
                : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            Hợp đồng ({contracts.length})
          </button>
          <button
            type="button"
            onClick={() => setTab('invoices')}
            className={`rounded-md px-3.5 py-2 sm:py-1.5 text-sm sm:text-xs font-medium cursor-pointer whitespace-nowrap ${
              tab === 'invoices'
                ? 'bg-white text-slate-900 shadow-sm'
                : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            Hóa đơn ({invoices.length})
          </button>
        </div>
      </div>

      {/* Table & Mobile Cards */}
      <div className="rounded-xl border border-slate-200 bg-white overflow-hidden">
        {/* Mobile Cards (< md) */}
        <div className="md:hidden">
          {tab === 'contracts' ? (
            filteredContracts.length === 0 ? (
              <p className="px-5 py-10 text-center text-sm text-slate-500">
                Chưa có hợp đồng phù hợp.
              </p>
            ) : (
              <div className="divide-y divide-slate-100">
                {filteredContracts.map((ct) => (
                  <div
                    key={ct.id}
                    onClick={() => canEdit && onEditContract(ct)}
                    className={`p-4 space-y-2 ${canEdit ? 'active:bg-slate-50 cursor-pointer' : ''}`}
                  >
                    <div className="flex items-start justify-between gap-2">
                      <div className="min-w-0 flex-1">
                        <p className="font-mono text-xs font-semibold text-slate-500">
                          {ct.contractNo}
                        </p>
                        <h3 className="text-[15px] font-semibold text-slate-900 mt-0.5 leading-snug">
                          {clientMap.get(ct.clientId)?.name || '—'}
                        </h3>
                        <p className="text-xs text-slate-600 mt-0.5">{ct.title}</p>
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
            )
          ) : filteredInvoices.length === 0 ? (
            <p className="px-5 py-10 text-center text-sm text-slate-500">
              Chưa có hóa đơn phù hợp.
            </p>
          ) : (
            <div className="divide-y divide-slate-100">
              {filteredInvoices.map((inv) => (
                <div
                  key={inv.id}
                  onClick={() => canEdit && onEditInvoice(inv)}
                  className={`p-4 space-y-2 ${canEdit ? 'active:bg-slate-50 cursor-pointer' : ''}`}
                >
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0 flex-1">
                      <p className="font-mono text-xs font-semibold text-slate-500">
                        {inv.invoiceNo} · Kỳ {inv.periodKey}
                      </p>
                      <h3 className="text-[15px] font-semibold text-slate-900 mt-0.5 leading-snug">
                        {clientMap.get(inv.clientId)?.name || '—'}
                      </h3>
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
                  <div className="flex items-center justify-between gap-2 pt-1 text-xs">
                    <span className="font-mono text-slate-500 tabular-nums">
                      Hạn TT: {formatDateVN(inv.dueDate)}
                    </span>
                    <span className="font-mono text-sm font-semibold text-slate-900 tabular-nums">
                      {formatVND(inv.totalAmount)}
                    </span>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>

        <div className="hidden md:block overflow-x-auto">
          {tab === 'contracts' ? (
            <table className="w-full text-sm">
              <thead>
                <tr className="border-b border-slate-200 bg-slate-50/70 text-left text-xs font-medium text-slate-500">
                  <th className="py-3 pl-5 pr-3 whitespace-nowrap">Số HĐ</th>
                  <th className="py-3 px-3">Doanh nghiệp</th>
                  <th className="py-3 px-3">Nội dung</th>
                  <th className="py-3 px-3 whitespace-nowrap">Hiệu lực</th>
                  <th className="py-3 px-3 text-right whitespace-nowrap">Phí DV</th>
                  <th className="py-3 pl-3 pr-5 whitespace-nowrap">Trạng thái</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {filteredContracts.length === 0 ? (
                  <tr>
                    <td colSpan={6} className="px-5 py-10 text-center text-sm text-slate-500">
                      Chưa có hợp đồng phù hợp.
                    </td>
                  </tr>
                ) : (
                  filteredContracts.map((ct) => (
                    <tr
                      key={ct.id}
                      onClick={() => canEdit && onEditContract(ct)}
                      className={canEdit ? 'hover:bg-slate-50 cursor-pointer' : ''}
                    >
                      <td className="py-3.5 pl-5 pr-3 font-mono text-xs font-semibold text-slate-900 whitespace-nowrap">
                        {ct.contractNo}
                      </td>
                      <td className="py-3.5 px-3 font-medium text-slate-900">
                        {clientMap.get(ct.clientId)?.name || '—'}
                      </td>
                      <td className="py-3.5 px-3 text-slate-600 text-xs">{ct.title}</td>
                      <td className="py-3.5 px-3 font-mono text-xs text-slate-600 tabular-nums whitespace-nowrap">
                        {formatDateVN(ct.startDate)} – {formatDateVN(ct.endDate)}
                      </td>
                      <td className="py-3.5 px-3 text-right font-mono text-xs font-semibold text-slate-900 tabular-nums whitespace-nowrap">
                        {formatVND(ct.serviceFee)}
                      </td>
                      <td className="py-3.5 pl-3 pr-5 text-xs font-semibold whitespace-nowrap">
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
                  ))
                )}
              </tbody>
            </table>
          ) : (
            <table className="w-full text-sm">
              <thead>
                <tr className="border-b border-slate-200 bg-slate-50/70 text-left text-xs font-medium text-slate-500">
                  <th className="py-3 pl-5 pr-3 whitespace-nowrap">Số hóa đơn</th>
                  <th className="py-3 px-3">Doanh nghiệp</th>
                  <th className="py-3 px-3 whitespace-nowrap">Kỳ</th>
                  <th className="py-3 px-3 whitespace-nowrap">Hạn thanh toán</th>
                  <th className="py-3 px-3 text-right whitespace-nowrap">Tổng tiền (gồm VAT)</th>
                  <th className="py-3 pl-3 pr-5 whitespace-nowrap">Trạng thái</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {filteredInvoices.length === 0 ? (
                  <tr>
                    <td colSpan={6} className="px-5 py-10 text-center text-sm text-slate-500">
                      Chưa có hóa đơn phù hợp.
                    </td>
                  </tr>
                ) : (
                  filteredInvoices.map((inv) => (
                    <tr
                      key={inv.id}
                      onClick={() => canEdit && onEditInvoice(inv)}
                      className={canEdit ? 'hover:bg-slate-50 cursor-pointer' : ''}
                    >
                      <td className="py-3.5 pl-5 pr-3 font-mono text-xs font-semibold text-slate-900 whitespace-nowrap">
                        {inv.invoiceNo}
                      </td>
                      <td className="py-3.5 px-3 font-medium text-slate-900">
                        {clientMap.get(inv.clientId)?.name || '—'}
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
                  ))
                )}
              </tbody>
            </table>
          )}
        </div>
      </div>
    </div>
  );
};
