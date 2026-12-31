import React, { useEffect, useState } from 'react';
import { Send, Trash2, X } from 'lucide-react';
import {
  AccountingTask,
  BillingCycle,
  ClientCompany,
  ClientStatus,
  Contract,
  ContractStatus,
  Invoice,
  InvoiceStatus,
  Member,
  PeriodType,
  Priority,
  TaskStatus,
  TaskTemplate,
  TaxCycle,
  TaxRecord,
  TemplateCycle,
  WorkflowStep,
} from '../types';
import {
  computeTaxTotals,
  formatDateVN,
  formatVND,
  getActualVsDueLabel,
  getQuarterlySchedulePreview,
  getTodayStr,
  QUARTERLY_ACTIVE_MONTHS,
  TASK_STATUSES,
  WORKFLOW_PHASES,
} from '../utils/accounting';

interface ModalShellProps {
  title: string;
  onClose: () => void;
  children: React.ReactNode;
  maxWidth?: string;
}

const ModalShell: React.FC<ModalShellProps> = ({
  title,
  onClose,
  children,
  maxWidth = 'max-w-xl',
}) => {
  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
      <div
        className="fixed inset-0 bg-slate-900/45 backdrop-blur-[1px]"
        onClick={onClose}
        aria-hidden="true"
      />
      <div
        className={`relative z-10 w-full ${maxWidth} max-h-[90vh] flex flex-col rounded-xl border border-slate-200 bg-white shadow-xl overflow-hidden`}
      >
        <div className="flex items-center justify-between border-b border-slate-100 px-5 py-4 shrink-0">
          <h2 className="text-base font-semibold text-slate-900">{title}</h2>
          <button
            type="button"
            onClick={onClose}
            className="rounded-md p-1.5 text-slate-500 hover:bg-slate-100 hover:text-slate-900 cursor-pointer"
            aria-label="Đóng"
          >
            <X className="h-4 w-4" />
          </button>
        </div>
        <div className="overflow-y-auto px-5 py-4 flex-1">{children}</div>
      </div>
    </div>
  );
};

const inputCls =
  'h-9 w-full rounded-lg border border-slate-200 bg-white px-3 text-sm text-slate-900 focus:border-blue-600 focus:outline-none focus:ring-1 focus:ring-blue-600';
const labelCls = 'block text-xs font-medium text-slate-700 mb-1';

// ---------------------------------------------------------------------------
// Client Modal
// ---------------------------------------------------------------------------
export const ClientModal: React.FC<{
  initial?: ClientCompany | null;
  members: Member[];
  isAdmin?: boolean;
  onClose: () => void;
  onSave: (data: Omit<ClientCompany, 'id' | 'createdBy' | 'createdByName' | 'createdAt' | 'updatedAt'>) => Promise<void>;
}> = ({ initial, members, isAdmin = true, onClose, onSave }) => {
  const [code, setCode] = useState(initial?.code || '');
  const [name, setName] = useState(initial?.name || '');
  const [taxCode, setTaxCode] = useState(initial?.taxCode || '');
  const [taxCycle, setTaxCycle] = useState<TaxCycle>(initial?.taxCycle || 'quarterly');
  const [contactName, setContactName] = useState(initial?.contactName || '');
  const [contactPhone, setContactPhone] = useState(initial?.contactPhone || '');
  const [contactEmail, setContactEmail] = useState(initial?.contactEmail || '');
  const [address, setAddress] = useState(initial?.address || '');
  const [industry, setIndustry] = useState(initial?.industry || '');
  const [assigneeId, setAssigneeId] = useState(initial?.assigneeId || members[0]?.id || '');
  const [status, setStatus] = useState<ClientStatus>(initial?.status || 'active');
  const [notes, setNotes] = useState(initial?.notes || '');
  const [saving, setSaving] = useState(false);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!name.trim() || !taxCode.trim()) return;
    setSaving(true);
    try {
      await onSave({
        code,
        name,
        taxCode,
        taxCycle,
        contactName,
        contactPhone,
        contactEmail,
        address,
        industry,
        assigneeId,
        status,
        notes,
      });
      onClose();
    } finally {
      setSaving(false);
    }
  };

  return (
    <ModalShell title={initial ? 'Cập nhật doanh nghiệp' : 'Thêm doanh nghiệp khách hàng'} onClose={onClose}>
      <form onSubmit={handleSubmit} className="space-y-4">
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
          <div>
            <label className={labelCls}>Mã KH</label>
            <input className={inputCls} value={code} onChange={(e) => setCode(e.target.value)} placeholder="KH-005" maxLength={30} />
          </div>
          <div className="sm:col-span-2">
            <label className={labelCls}>Tên doanh nghiệp *</label>
            <input className={inputCls} required value={name} onChange={(e) => setName(e.target.value)} maxLength={200} />
          </div>
        </div>
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
          <div>
            <label className={labelCls}>Mã số thuế *</label>
            <input className={`${inputCls} font-mono`} required value={taxCode} onChange={(e) => setTaxCode(e.target.value)} maxLength={30} />
          </div>
          <div>
            <label className={labelCls}>Chu kỳ khai thuế</label>
            <select className={inputCls} value={taxCycle} onChange={(e) => setTaxCycle(e.target.value as TaxCycle)}>
              <option value="monthly">Hàng tháng</option>
              <option value="quarterly">Theo quý</option>
            </select>
          </div>
          <div>
            <label className={labelCls}>Trạng thái</label>
            <select className={inputCls} value={status} onChange={(e) => setStatus(e.target.value as ClientStatus)}>
              <option value="active">Đang hợp tác</option>
              <option value="paused">Tạm dừng</option>
              <option value="closed">Đã thanh lý</option>
            </select>
          </div>
        </div>
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          <div>
            <label className={labelCls}>Kế toán phụ trách</label>
            <select className={inputCls} disabled={!isAdmin} value={assigneeId} onChange={(e) => setAssigneeId(e.target.value)}>
              <option value="">Chưa phân công</option>
              {members.map((m) => (
                <option key={m.id} value={m.id}>{m.name}</option>
              ))}
            </select>
          </div>
          <div>
            <label className={labelCls}>Ngành nghề</label>
            <input className={inputCls} value={industry} onChange={(e) => setIndustry(e.target.value)} maxLength={120} />
          </div>
        </div>
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
          <div>
            <label className={labelCls}>Người liên hệ</label>
            <input className={inputCls} value={contactName} onChange={(e) => setContactName(e.target.value)} maxLength={120} />
          </div>
          <div>
            <label className={labelCls}>Số điện thoại</label>
            <input className={inputCls} value={contactPhone} onChange={(e) => setContactPhone(e.target.value)} maxLength={30} />
          </div>
          <div>
            <label className={labelCls}>Email</label>
            <input type="email" className={inputCls} value={contactEmail} onChange={(e) => setContactEmail(e.target.value)} maxLength={160} />
          </div>
        </div>
        <div>
          <label className={labelCls}>Địa chỉ trụ sở</label>
          <input className={inputCls} value={address} onChange={(e) => setAddress(e.target.value)} maxLength={300} />
        </div>
        <div>
          <label className={labelCls}>Ghi chú nghiệp vụ</label>
          <textarea rows={2} className="w-full rounded-lg border border-slate-200 px-3 py-2 text-sm focus:border-blue-600 focus:outline-none" value={notes} onChange={(e) => setNotes(e.target.value)} maxLength={2000} />
        </div>
        <div className="flex justify-end gap-2 pt-3 border-t border-slate-100">
          <button type="button" onClick={onClose} className="rounded-lg border border-slate-200 px-4 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50 cursor-pointer">Hủy</button>
          <button type="submit" disabled={saving} className="rounded-lg bg-blue-700 px-4 py-2 text-xs font-semibold text-white hover:bg-blue-800 disabled:opacity-60 cursor-pointer">
            {saving ? 'Đang lưu...' : 'Lưu doanh nghiệp'}
          </button>
        </div>
      </form>
    </ModalShell>
  );
};

// ---------------------------------------------------------------------------
// Contract Modal
// ---------------------------------------------------------------------------
export const ContractModal: React.FC<{
  initial?: Contract | null;
  defaultClientId?: string;
  clients: ClientCompany[];
  isAdmin: boolean;
  onClose: () => void;
  onSave: (data: Omit<Contract, 'id' | 'createdBy' | 'createdByName' | 'createdAt' | 'updatedAt'>) => Promise<void>;
  onDelete?: (id: string) => Promise<void>;
}> = ({ initial, defaultClientId, clients, isAdmin, onClose, onSave, onDelete }) => {
  const [clientId, setClientId] = useState(initial?.clientId || defaultClientId || clients[0]?.id || '');
  const [contractNo, setContractNo] = useState(initial?.contractNo || '');
  const [title, setTitle] = useState(initial?.title || 'Dịch vụ kế toán thuế trọn gói');
  const [signedDate, setSignedDate] = useState(initial?.signedDate || getTodayStr());
  const [startDate, setStartDate] = useState(initial?.startDate || getTodayStr());
  const [endDate, setEndDate] = useState(initial?.endDate || '');
  const [serviceFee, setServiceFee] = useState(String(initial?.serviceFee ?? 5000000));
  const [billingCycle, setBillingCycle] = useState<BillingCycle>(initial?.billingCycle || 'monthly');
  const [status, setStatus] = useState<ContractStatus>(initial?.status || 'active');
  const [notes, setNotes] = useState(initial?.notes || '');
  const [saving, setSaving] = useState(false);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!clientId || !contractNo.trim() || !title.trim()) return;
    setSaving(true);
    try {
      await onSave({
        clientId,
        contractNo,
        title,
        signedDate,
        startDate,
        endDate,
        serviceFee: Number(serviceFee) || 0,
        billingCycle,
        status,
        notes,
      });
      onClose();
    } finally {
      setSaving(false);
    }
  };

  return (
    <ModalShell title={initial ? 'Cập nhật hợp đồng' : 'Thêm hợp đồng dịch vụ'} onClose={onClose}>
      <form onSubmit={handleSubmit} className="space-y-4">
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          <div>
            <label className={labelCls}>Doanh nghiệp *</label>
            <select className={inputCls} disabled={Boolean(initial)} value={clientId} onChange={(e) => setClientId(e.target.value)} required>
              {clients.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
            </select>
          </div>
          <div>
            <label className={labelCls}>Số hợp đồng *</label>
            <input className={`${inputCls} font-mono`} required value={contractNo} onChange={(e) => setContractNo(e.target.value)} placeholder="01/2026/HĐKT" maxLength={60} />
          </div>
        </div>
        <div>
          <label className={labelCls}>Tên / Nội dung hợp đồng *</label>
          <input className={inputCls} required value={title} onChange={(e) => setTitle(e.target.value)} maxLength={200} />
        </div>
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
          <div>
            <label className={labelCls}>Ngày ký</label>
            <input type="date" className={inputCls} value={signedDate} onChange={(e) => setSignedDate(e.target.value)} />
          </div>
          <div>
            <label className={labelCls}>Ngày bắt đầu</label>
            <input type="date" className={inputCls} value={startDate} onChange={(e) => setStartDate(e.target.value)} />
          </div>
          <div>
            <label className={labelCls}>Ngày hết hạn</label>
            <input type="date" className={inputCls} value={endDate} onChange={(e) => setEndDate(e.target.value)} />
          </div>
        </div>
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
          <div>
            <label className={labelCls}>Phí dịch vụ (VNĐ)</label>
            <input type="number" min={0} className={`${inputCls} font-mono`} value={serviceFee} onChange={(e) => setServiceFee(e.target.value)} />
          </div>
          <div>
            <label className={labelCls}>Chu kỳ thanh toán</label>
            <select className={inputCls} value={billingCycle} onChange={(e) => setBillingCycle(e.target.value as BillingCycle)}>
              <option value="monthly">Hàng tháng</option>
              <option value="quarterly">Theo quý</option>
              <option value="yearly">Theo năm</option>
            </select>
          </div>
          <div>
            <label className={labelCls}>Trạng thái</label>
            <select className={inputCls} value={status} onChange={(e) => setStatus(e.target.value as ContractStatus)}>
              <option value="draft">Bản nháp</option>
              <option value="active">Hiệu lực</option>
              <option value="expiring">Sắp hết hạn</option>
              <option value="expired">Hết hạn</option>
            </select>
          </div>
        </div>
        <div>
          <label className={labelCls}>Ghi chú</label>
          <textarea rows={2} className="w-full rounded-lg border border-slate-200 px-3 py-2 text-sm focus:border-blue-600 focus:outline-none" value={notes} onChange={(e) => setNotes(e.target.value)} maxLength={2000} />
        </div>
        <div className="flex items-center justify-between pt-3 border-t border-slate-100">
          {initial && isAdmin && onDelete ? (
            <button type="button" onClick={async () => { await onDelete(initial.id); onClose(); }} className="inline-flex items-center gap-1 text-xs font-semibold text-red-600 hover:text-red-700 cursor-pointer">
              <Trash2 className="h-3.5 w-3.5" /> Xóa HĐ
            </button>
          ) : <span />}
          <div className="flex gap-2">
            <button type="button" onClick={onClose} className="rounded-lg border border-slate-200 px-4 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50 cursor-pointer">Hủy</button>
            <button type="submit" disabled={saving} className="rounded-lg bg-blue-700 px-4 py-2 text-xs font-semibold text-white hover:bg-blue-800 disabled:opacity-60 cursor-pointer">
              {saving ? 'Đang lưu...' : 'Lưu hợp đồng'}
            </button>
          </div>
        </div>
      </form>
    </ModalShell>
  );
};

// ---------------------------------------------------------------------------
// Invoice Modal
// ---------------------------------------------------------------------------
export const InvoiceModal: React.FC<{
  initial?: Invoice | null;
  defaultClientId?: string;
  defaultPeriodKey: string;
  clients: ClientCompany[];
  contracts: Contract[];
  isAdmin: boolean;
  onClose: () => void;
  onSave: (data: Omit<Invoice, 'id' | 'createdBy' | 'createdByName' | 'createdAt' | 'updatedAt'>) => Promise<void>;
  onDelete?: (id: string) => Promise<void>;
}> = ({ initial, defaultClientId, defaultPeriodKey, clients, contracts, isAdmin, onClose, onSave, onDelete }) => {
  const [clientId, setClientId] = useState(initial?.clientId || defaultClientId || clients[0]?.id || '');
  const [contractId, setContractId] = useState(initial?.contractId || '');
  const [invoiceNo, setInvoiceNo] = useState(initial?.invoiceNo || '');
  const [periodKey, setPeriodKey] = useState(initial?.periodKey || defaultPeriodKey);
  const [issueDate, setIssueDate] = useState(initial?.issueDate || getTodayStr());
  const [dueDate, setDueDate] = useState(initial?.dueDate || getTodayStr());
  const [amount, setAmount] = useState(String(initial?.amount ?? 5000000));
  const [vatRate, setVatRate] = useState(String(initial?.vatRate ?? 8));
  const [status, setStatus] = useState<InvoiceStatus>(initial?.status || 'issued');
  const [paidDate, setPaidDate] = useState(initial?.paidDate || '');
  const [notes, setNotes] = useState(initial?.notes || '');
  const [saving, setSaving] = useState(false);

  const clientContracts = contracts.filter((c) => c.clientId === clientId);
  const totalAmount = Math.round((Number(amount) || 0) * (1 + (Number(vatRate) || 0) / 100));

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!clientId || !invoiceNo.trim()) return;
    setSaving(true);
    try {
      await onSave({
        clientId,
        contractId,
        invoiceNo,
        periodKey,
        issueDate,
        dueDate,
        amount: Number(amount) || 0,
        vatRate: Number(vatRate) || 0,
        totalAmount,
        status,
        paidDate: status === 'paid' ? paidDate || getTodayStr() : '',
        notes,
      });
      onClose();
    } finally {
      setSaving(false);
    }
  };

  return (
    <ModalShell title={initial ? 'Cập nhật hóa đơn' : 'Tạo hóa đơn dịch vụ'} onClose={onClose}>
      <form onSubmit={handleSubmit} className="space-y-4">
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          <div>
            <label className={labelCls}>Doanh nghiệp *</label>
            <select className={inputCls} disabled={Boolean(initial)} value={clientId} onChange={(e) => setClientId(e.target.value)} required>
              {clients.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
            </select>
          </div>
          <div>
            <label className={labelCls}>Hợp đồng liên kết</label>
            <select className={inputCls} value={contractId} onChange={(e) => setContractId(e.target.value)}>
              <option value="">Không chọn</option>
              {clientContracts.map((ct) => <option key={ct.id} value={ct.id}>{ct.contractNo} — {ct.title}</option>)}
            </select>
          </div>
        </div>
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
          <div>
            <label className={labelCls}>Số hóa đơn *</label>
            <input className={`${inputCls} font-mono`} required value={invoiceNo} onChange={(e) => setInvoiceNo(e.target.value)} placeholder="HĐ-00127" maxLength={60} />
          </div>
          <div>
            <label className={labelCls}>Kỳ dịch vụ (YYYY-MM)</label>
            <input className={`${inputCls} font-mono`} required pattern="^\d{4}-(0[1-9]|1[0-2])$" value={periodKey} onChange={(e) => setPeriodKey(e.target.value)} />
          </div>
          <div>
            <label className={labelCls}>Trạng thái</label>
            <select className={inputCls} value={status} onChange={(e) => setStatus(e.target.value as InvoiceStatus)}>
              <option value="draft">Chưa xuất</option>
              <option value="issued">Đã xuất</option>
              <option value="paid">Đã thu</option>
              <option value="overdue">Quá hạn</option>
            </select>
          </div>
        </div>
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
          <div>
            <label className={labelCls}>Tiền trước thuế (VNĐ)</label>
            <input type="number" min={0} className={`${inputCls} font-mono`} value={amount} onChange={(e) => setAmount(e.target.value)} />
          </div>
          <div>
            <label className={labelCls}>Thuế suất GTGT (%)</label>
            <input type="number" min={0} max={100} className={`${inputCls} font-mono`} value={vatRate} onChange={(e) => setVatRate(e.target.value)} />
          </div>
          <div>
            <label className={labelCls}>Tổng thanh toán</label>
            <div className="h-9 flex items-center rounded-lg bg-slate-50 border border-slate-200 px-3 font-mono text-xs font-semibold text-slate-900 tabular-nums">
              {formatVND(totalAmount)}
            </div>
          </div>
        </div>
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
          <div>
            <label className={labelCls}>Ngày xuất</label>
            <input type="date" className={inputCls} value={issueDate} onChange={(e) => setIssueDate(e.target.value)} />
          </div>
          <div>
            <label className={labelCls}>Hạn thanh toán</label>
            <input type="date" className={inputCls} value={dueDate} onChange={(e) => setDueDate(e.target.value)} />
          </div>
          <div>
            <label className={labelCls}>Ngày đã thu</label>
            <input type="date" className={inputCls} value={paidDate} onChange={(e) => setPaidDate(e.target.value)} />
          </div>
        </div>
        <div>
          <label className={labelCls}>Ghi chú</label>
          <textarea rows={2} className="w-full rounded-lg border border-slate-200 px-3 py-2 text-sm focus:border-blue-600 focus:outline-none" value={notes} onChange={(e) => setNotes(e.target.value)} maxLength={2000} />
        </div>
        <div className="flex items-center justify-between pt-3 border-t border-slate-100">
          {initial && isAdmin && onDelete ? (
            <button type="button" onClick={async () => { await onDelete(initial.id); onClose(); }} className="inline-flex items-center gap-1 text-xs font-semibold text-red-600 hover:text-red-700 cursor-pointer">
              <Trash2 className="h-3.5 w-3.5" /> Xóa hóa đơn
            </button>
          ) : <span />}
          <div className="flex gap-2">
            <button type="button" onClick={onClose} className="rounded-lg border border-slate-200 px-4 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50 cursor-pointer">Hủy</button>
            <button type="submit" disabled={saving} className="rounded-lg bg-blue-700 px-4 py-2 text-xs font-semibold text-white hover:bg-blue-800 disabled:opacity-60 cursor-pointer">
              {saving ? 'Đang lưu...' : 'Lưu hóa đơn'}
            </button>
          </div>
        </div>
      </form>
    </ModalShell>
  );
};

// ---------------------------------------------------------------------------
// Task Modal
// ---------------------------------------------------------------------------
export const TaskModal: React.FC<{
  initial?: AccountingTask | null;
  defaultPeriodKey: string;
  defaultClientId?: string;
  defaultStepOrder?: number;
  clients: ClientCompany[];
  members: Member[];
  isAdmin: boolean;
  onClose: () => void;
  onSave: (data: Omit<AccountingTask, 'id' | 'createdBy' | 'createdByName' | 'createdAt' | 'updatedAt'>) => Promise<void>;
  onDelete?: (id: string) => Promise<void>;
  onRemindTelegram?: (payload: {
    taskId: string;
    clientId: string;
    periodKey: string;
    stepOrder: number;
    title: string;
    dueDate: string;
    status: TaskStatus;
    priority: Priority;
    waitingCustomer: boolean;
    assigneeId: string;
    notes: string;
  }) => Promise<void>;
}> = ({
  initial,
  defaultPeriodKey,
  defaultClientId,
  defaultStepOrder = 8,
  clients,
  members,
  isAdmin,
  onClose,
  onSave,
  onDelete,
  onRemindTelegram,
}) => {
  const initialClientId = initial?.clientId || defaultClientId || clients[0]?.id || '';
  const initialClientAssignee =
    clients.find((c) => c.id === initialClientId)?.assigneeId || members[0]?.id || '';

  const [clientId, setClientId] = useState(initialClientId);
  const [periodKey, setPeriodKey] = useState(initial?.periodKey || defaultPeriodKey);
  const [stepOrder, setStepOrder] = useState(
    String(initial?.stepOrder ?? Math.min(50, Math.max(1, defaultStepOrder)))
  );
  const [taskCode, setTaskCode] = useState(initial?.taskCode || 'BS-01');
  const [title, setTitle] = useState(initial?.title || '');
  const [cycleLabel, setCycleLabel] = useState(initial?.cycleLabel || 'Phát sinh');
  const [dueDate, setDueDate] = useState(initial?.dueDate || getTodayStr());
  const [assigneeId, setAssigneeId] = useState(initial?.assigneeId || initialClientAssignee);
  const [assigneeTouched, setAssigneeTouched] = useState(Boolean(initial));
  const [priority, setPriority] = useState<Priority>(initial?.priority || 'Cao');
  const [status, setStatus] = useState<TaskStatus>(initial?.status || 'Cần làm');
  const [completedAt, setCompletedAt] = useState(
    initial?.completedAt || (initial?.status === 'Hoàn thành' ? getTodayStr() : '')
  );
  const [waitingCustomer, setWaitingCustomer] = useState(Boolean(initial?.waitingCustomer));
  const [dependsStr, setDependsStr] = useState((initial?.dependsOnSteps || []).join(', '));
  const [notes, setNotes] = useState(initial?.notes || '');
  const [saving, setSaving] = useState(false);
  const [reminding, setReminding] = useState(false);
  const [remindNotice, setRemindNotice] = useState<string | null>(null);
  const [reminderCount, setReminderCount] = useState<number>(initial?.reminderCount || 0);
  const [lastRemindedAt, setLastRemindedAt] = useState<string>(initial?.lastRemindedAt || '');
  const [lastRemindedByName, setLastRemindedByName] = useState<string>(
    initial?.lastRemindedByName || ''
  );
  const [error, setError] = useState<string | null>(null);

  const selectedAssignee = members.find((m) => m.id === assigneeId) || null;
  const assigneeHasChatId = Boolean(
    selectedAssignee && /^-?\d{1,38}$/.test((selectedAssignee.telegramChatId || '').trim())
  );

  useEffect(() => {
    setReminderCount(initial?.reminderCount || 0);
    setLastRemindedAt(initial?.lastRemindedAt || '');
    setLastRemindedByName(initial?.lastRemindedByName || '');
  }, [initial?.id, initial?.reminderCount, initial?.lastRemindedAt, initial?.lastRemindedByName]);

  useEffect(() => {
    if (status === 'Chờ khách') setWaitingCustomer(true);
    if (status === 'Hoàn thành' && !completedAt) setCompletedAt(getTodayStr());
  }, [status]);

  const actualHint = completedAt ? getActualVsDueLabel(completedAt, dueDate) : null;

  const handleRemindTelegram = async () => {
    if (!initial || !onRemindTelegram) return;
    setError(null);
    setRemindNotice(null);
    if (!title.trim()) {
      setError('Vui lòng nhập tên đầu việc trước khi gửi nhắc việc.');
      return;
    }
    if (!selectedAssignee) {
      setError('Vui lòng chọn nhân sự phụ trách để gửi nhắc việc Telegram.');
      return;
    }
    if (!assigneeHasChatId) {
      setError(
        `Nhân sự "${selectedAssignee.name}" chưa có Telegram Chat ID (cập nhật tại mục Nhân sự).`
      );
      return;
    }
    setReminding(true);
    try {
      await onRemindTelegram({
        taskId: initial.id,
        clientId,
        periodKey: periodKey.trim() || defaultPeriodKey,
        stepOrder: Math.min(50, Math.max(1, Number(stepOrder) || defaultStepOrder || 8)),
        title: title.trim(),
        dueDate,
        status,
        priority,
        waitingCustomer,
        assigneeId,
        notes,
      });
      setReminderCount((prev) => prev + 1);
      setLastRemindedAt(new Date().toISOString());
      setRemindNotice(`Đã gửi nhắc việc Telegram tới ${selectedAssignee.name}.`);
    } catch (err) {
      setError(
        err instanceof Error ? err.message : 'Không thể gửi nhắc việc Telegram.'
      );
    } finally {
      setReminding(false);
    }
  };

  const parseDependsSteps = (raw: string) =>
    Array.from(
      new Set(
        raw
          .split(',')
          .map((x) => Number(x.trim()))
          .filter((n) => Number.isInteger(n) && n >= 1 && n <= 50)
      )
    ).slice(0, 5);

  const handleClientChange = (nextClientId: string) => {
    setClientId(nextClientId);
    if (!initial && !assigneeTouched) {
      const nextAssignee = clients.find((c) => c.id === nextClientId)?.assigneeId || '';
      if (nextAssignee) setAssigneeId(nextAssignee);
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!clientId) {
      setError('Vui lòng chọn doanh nghiệp khách hàng trước khi lưu công việc.');
      return;
    }
    const cleanTitle = title.trim();
    if (!cleanTitle) {
      setError('Vui lòng nhập tên đầu việc.');
      return;
    }
    const cleanPeriod = periodKey.trim();
    if (!/^\d{4}-(0[1-9]|1[0-2])$/.test(cleanPeriod)) {
      setError('Kỳ kế toán phải đúng định dạng YYYY-MM (VD: 2026-12).');
      return;
    }
    setError(null);
    setSaving(true);
    try {
      await onSave({
        clientId,
        periodKey: cleanPeriod,
        stepOrder: Math.min(50, Math.max(1, Number(stepOrder) || defaultStepOrder || 8)),
        taskCode: taskCode.trim() || 'BS-01',
        title: cleanTitle,
        cycleLabel: cycleLabel.trim() || 'Phát sinh',
        dueDate,
        assigneeId,
        priority,
        status,
        waitingCustomer,
        dependsOnSteps: parseDependsSteps(dependsStr),
        notes,
        completedAt: status === 'Hoàn thành' ? completedAt || getTodayStr() : completedAt,
      });
      onClose();
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : 'Không thể lưu công việc. Vui lòng kiểm tra quyền truy cập hoặc thử lại.'
      );
    } finally {
      setSaving(false);
    }
  };

  return (
    <ModalShell title={initial ? 'Cập nhật đầu việc' : 'Tạo đầu việc kế toán'} onClose={onClose}>
      <form onSubmit={handleSubmit} className="space-y-4">
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          <div>
            <label className={labelCls}>Doanh nghiệp *</label>
            <select
              className={inputCls}
              disabled={Boolean(initial)}
              value={clientId}
              onChange={(e) => handleClientChange(e.target.value)}
              required
            >
              {clients.length === 0 ? (
                <option value="">Chưa có doanh nghiệp</option>
              ) : (
                clients.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)
              )}
            </select>
          </div>
          <div>
            <label className={labelCls}>Kỳ (YYYY-MM)</label>
            <input className={`${inputCls} font-mono`} value={periodKey} onChange={(e) => setPeriodKey(e.target.value)} required pattern="^\d{4}-(0[1-9]|1[0-2])$" />
          </div>
        </div>
        <div className="grid grid-cols-1 sm:grid-cols-6 gap-3">
          <div>
            <label className={labelCls}>Bước số</label>
            <input type="number" min={1} max={50} className={`${inputCls} font-mono`} value={stepOrder} onChange={(e) => setStepOrder(e.target.value)} />
          </div>
          <div>
            <label className={labelCls}>Mã bước</label>
            <input className={`${inputCls} font-mono`} value={taskCode} onChange={(e) => setTaskCode(e.target.value)} maxLength={40} placeholder="BS-01" />
          </div>
          <div className="sm:col-span-4">
            <label className={labelCls}>Tên đầu việc *</label>
            <input className={inputCls} required value={title} onChange={(e) => setTitle(e.target.value)} maxLength={240} placeholder="VD: Bổ sung hồ sơ hoàn thuế / giải trình..." />
          </div>
        </div>
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
          <div>
            <label className={labelCls}>Hạn chót</label>
            <input type="date" className={inputCls} value={dueDate} onChange={(e) => setDueDate(e.target.value)} />
          </div>
          <div>
            <label className={labelCls}>Trạng thái</label>
            <select className={inputCls} value={status} onChange={(e) => setStatus(e.target.value as TaskStatus)}>
              {TASK_STATUSES.map((st) => <option key={st} value={st}>{st}</option>)}
            </select>
          </div>
          <div>
            <label className={labelCls}>Ưu tiên</label>
            <select className={inputCls} value={priority} onChange={(e) => setPriority(e.target.value as Priority)}>
              <option value="Cao">Cao</option>
              <option value="Trung bình">Trung bình</option>
              <option value="Thấp">Thấp</option>
            </select>
          </div>
        </div>
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 items-center">
          <div>
            <label className={labelCls}>Phụ trách</label>
            <select
              className={inputCls}
              disabled={Boolean(initial) && !isAdmin}
              value={assigneeId}
              onChange={(e) => {
                setAssigneeId(e.target.value);
                setAssigneeTouched(true);
              }}
            >
              <option value="">Chưa phân công</option>
              {members.map((m) => <option key={m.id} value={m.id}>{m.name}</option>)}
            </select>
          </div>
          <label className="mt-5 inline-flex items-center gap-2 text-xs font-medium text-amber-800 cursor-pointer">
            <input
              type="checkbox"
              checked={waitingCustomer}
              onChange={(e) => {
                setWaitingCustomer(e.target.checked);
                if (e.target.checked && status === 'Cần làm') setStatus('Chờ khách');
              }}
              className="rounded border-slate-300 text-amber-600 focus:ring-amber-500"
            />
            Gắn cờ Chờ khách hàng (thiếu chứng từ/sao kê)
          </label>
        </div>
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          <div>
            <label className={labelCls}>Chu kỳ</label>
            <input className={inputCls} value={cycleLabel} onChange={(e) => setCycleLabel(e.target.value)} maxLength={80} placeholder="Phát sinh" />
          </div>
          <div>
            <div className="flex items-center justify-between mb-1">
              <label className="block text-xs font-medium text-slate-600">Phụ thuộc các bước (tùy chọn)</label>
              {dependsStr.trim() && (
                <button
                  type="button"
                  onClick={() => setDependsStr('')}
                  className="text-[11px] font-medium text-blue-700 hover:text-blue-800 cursor-pointer"
                >
                  Bỏ phụ thuộc
                </button>
              )}
            </div>
            <input
              className={`${inputCls} font-mono`}
              value={dependsStr}
              onChange={(e) => setDependsStr(e.target.value)}
              placeholder="VD: 1, 2 (để trống nếu không phụ thuộc)"
            />
          </div>
        </div>
        <div
          className={`rounded-lg border p-3.5 ${
            status === 'Hoàn thành' || completedAt
              ? 'border-emerald-200 bg-emerald-50/50'
              : 'border-slate-200 bg-slate-50/60'
          }`}
        >
          <div className="flex flex-col gap-2 sm:flex-row sm:items-end sm:justify-between">
            <div className="flex-1 max-w-[240px]">
              <label
                className={`block text-xs font-semibold mb-1 ${
                  status === 'Hoàn thành' ? 'text-emerald-900' : 'text-slate-700'
                }`}
              >
                Ngày hoàn thành thực tế{status === 'Hoàn thành' ? ' *' : ''}
              </label>
              <input
                type="date"
                required={status === 'Hoàn thành'}
                className={inputCls}
                value={completedAt}
                onChange={(e) => setCompletedAt(e.target.value)}
              />
            </div>
            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={() => setCompletedAt(getTodayStr())}
                className="h-9 rounded-lg border border-slate-200 bg-white px-3 text-xs font-medium text-slate-700 hover:bg-slate-50 cursor-pointer"
              >
                Hôm nay
              </button>
              {completedAt && status !== 'Hoàn thành' && (
                <button
                  type="button"
                  onClick={() => {
                    setStatus('Hoàn thành');
                    setWaitingCustomer(false);
                  }}
                  className="h-9 rounded-lg bg-emerald-700 px-3 text-xs font-semibold text-white hover:bg-emerald-800 cursor-pointer"
                >
                  Đánh dấu Hoàn thành
                </button>
              )}
              {completedAt && status !== 'Hoàn thành' && (
                <button
                  type="button"
                  onClick={() => setCompletedAt('')}
                  className="h-9 rounded-lg border border-slate-200 bg-white px-3 text-xs font-medium text-slate-500 hover:text-slate-800 hover:bg-slate-50 cursor-pointer"
                >
                  Xóa
                </button>
              )}
            </div>
          </div>
          {actualHint ? (
            <p className={`mt-1.5 text-xs font-medium ${actualHint.cls}`}>
              {actualHint.text} (hạn {formatDateVN(dueDate)})
            </p>
          ) : (
            <p className="mt-1.5 text-[11px] text-slate-500">
              Ghi nhận ngày thực tế hoàn tất đầu việc để đối chiếu với hạn chót.
            </p>
          )}
        </div>
        <div>
          <label className={labelCls}>Ghi chú / Điều kiện phụ thuộc</label>
          <textarea rows={3} className="w-full rounded-lg border border-slate-200 px-3 py-2 text-sm focus:border-blue-600 focus:outline-none" value={notes} onChange={(e) => setNotes(e.target.value)} maxLength={2000} />
        </div>
        {initial && (
          <div className="rounded-lg border border-blue-200 bg-blue-50/70 px-3.5 py-2.5 flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
            <div className="min-w-0">
              <div className="flex flex-wrap items-center gap-2">
                <p className="text-xs font-semibold text-blue-950">
                  Nhắc việc qua Telegram
                </p>
                {reminderCount > 0 ? (
                  <span className="inline-flex items-center rounded-md border border-emerald-200 bg-emerald-50 px-2 py-0.5 text-[11px] font-semibold text-emerald-700 tabular-nums">
                    Đã nhắc · {reminderCount} lần
                  </span>
                ) : (
                  <span className="inline-flex items-center rounded-md border border-slate-200 bg-white px-2 py-0.5 text-[11px] font-medium text-slate-600 tabular-nums">
                    Chưa nhắc · 0 lần
                  </span>
                )}
              </div>
              <p className="text-[11px] text-slate-600 mt-1">
                {!selectedAssignee ? (
                  'Chưa chọn nhân sự phụ trách.'
                ) : assigneeHasChatId ? (
                  <>
                    Người nhận: <span className="font-semibold text-slate-800">{selectedAssignee.name}</span>
                  </>
                ) : (
                  <span className="text-amber-700 font-medium">
                    {selectedAssignee.name} chưa có Telegram Chat ID (cập nhật tại mục Nhân sự)
                  </span>
                )}
              </p>
              {reminderCount > 0 && lastRemindedAt && (
                <p className="text-[11px] text-slate-500 mt-0.5">
                  Lần gần nhất: {new Date(lastRemindedAt).toLocaleString('vi-VN')}
                  {lastRemindedByName ? ` · Bởi ${lastRemindedByName}` : ''}
                </p>
              )}
            </div>
            {onRemindTelegram && (
              <button
                type="button"
                onClick={handleRemindTelegram}
                disabled={saving || reminding || !selectedAssignee || !assigneeHasChatId}
                className="inline-flex shrink-0 items-center justify-center gap-1.5 rounded-lg border border-blue-300 bg-white px-3 py-1.5 text-xs font-semibold text-blue-800 hover:bg-blue-100/70 disabled:opacity-50 cursor-pointer"
              >
                <Send className="h-3.5 w-3.5" />
                {reminding
                  ? 'Đang gửi...'
                  : reminderCount > 0
                  ? 'Nhắc lại Telegram'
                  : 'Nhắc việc Telegram'}
              </button>
            )}
          </div>
        )}
        {remindNotice && (
          <p className="rounded-lg border border-emerald-200 bg-emerald-50 px-3 py-2 text-xs font-medium text-emerald-700">
            {remindNotice}
          </p>
        )}
        {error && (
          <p className="rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-xs font-medium text-red-700">
            {error}
          </p>
        )}
        <div className="flex items-center justify-between pt-3 border-t border-slate-100">
          {initial && isAdmin && onDelete ? (
            <button
              type="button"
              disabled={saving}
              onClick={async () => {
                setError(null);
                setSaving(true);
                try {
                  await onDelete(initial.id);
                  onClose();
                } catch (err) {
                  setError(
                    err instanceof Error ? err.message : 'Không thể xóa đầu việc.'
                  );
                } finally {
                  setSaving(false);
                }
              }}
              className="inline-flex items-center gap-1 text-xs font-semibold text-red-600 hover:text-red-700 disabled:opacity-60 cursor-pointer"
            >
              <Trash2 className="h-3.5 w-3.5" /> Xóa đầu việc
            </button>
          ) : <span />}
          <div className="flex gap-2">
            <button type="button" onClick={onClose} className="rounded-lg border border-slate-200 px-4 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50 cursor-pointer">Hủy</button>
            <button type="submit" disabled={saving || clients.length === 0} className="rounded-lg bg-blue-700 px-4 py-2 text-xs font-semibold text-white hover:bg-blue-800 disabled:opacity-60 cursor-pointer">
              {saving ? 'Đang lưu...' : 'Lưu công việc'}
            </button>
          </div>
        </div>
      </form>
    </ModalShell>
  );
};

// ---------------------------------------------------------------------------
// Tax Record Modal (GTGT + TNCN + TNDN)
// ---------------------------------------------------------------------------
export const TaxModal: React.FC<{
  initial?: TaxRecord | null;
  defaultClientId?: string;
  defaultPeriodKey: string;
  clients: ClientCompany[];
  isAdmin: boolean;
  onClose: () => void;
  onSave: (data: Omit<TaxRecord, 'id' | 'createdBy' | 'createdByName' | 'createdAt' | 'updatedAt'>) => Promise<void>;
  onDelete?: (id: string) => Promise<void>;
}> = ({ initial, defaultClientId, defaultPeriodKey, clients, isAdmin, onClose, onSave, onDelete }) => {
  const [clientId, setClientId] = useState(initial?.clientId || defaultClientId || clients[0]?.id || '');
  const [periodKey, setPeriodKey] = useState(initial?.periodKey || defaultPeriodKey);
  const [periodType, setPeriodType] = useState<PeriodType>(initial?.periodType || 'month');
  const [vatEstimated, setVatEstimated] = useState(String(initial?.vatEstimated ?? 0));
  const [vatPaid, setVatPaid] = useState(String(initial?.vatPaid ?? 0));
  const [vatPaidDate, setVatPaidDate] = useState(initial?.vatPaidDate || '');
  const [pitEstimated, setPitEstimated] = useState(String(initial?.pitEstimated ?? 0));
  const [pitPaid, setPitPaid] = useState(String(initial?.pitPaid ?? 0));
  const [pitPaidDate, setPitPaidDate] = useState(initial?.pitPaidDate || '');
  const [citEstimated, setCitEstimated] = useState(String(initial?.citEstimated ?? 0));
  const [citPaid, setCitPaid] = useState(String(initial?.citPaid ?? 0));
  const [citPaidDate, setCitPaidDate] = useState(initial?.citPaidDate || '');
  const [notes, setNotes] = useState(initial?.notes || '');
  const [saving, setSaving] = useState(false);

  const previewTotals = computeTaxTotals({
    vatEstimated: Number(vatEstimated) || 0,
    vatPaid: Number(vatPaid) || 0,
    pitEstimated: Number(pitEstimated) || 0,
    pitPaid: Number(pitPaid) || 0,
    citEstimated: Number(citEstimated) || 0,
    citPaid: Number(citPaid) || 0,
  });

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!clientId) return;
    setSaving(true);
    try {
      await onSave({
        clientId,
        periodKey,
        periodType,
        vatEstimated: Number(vatEstimated) || 0,
        vatPaid: Number(vatPaid) || 0,
        vatPaidDate,
        pitEstimated: Number(pitEstimated) || 0,
        pitPaid: Number(pitPaid) || 0,
        pitPaidDate,
        citEstimated: Number(citEstimated) || 0,
        citPaid: Number(citPaid) || 0,
        citPaidDate,
        notes,
      });
      onClose();
    } finally {
      setSaving(false);
    }
  };

  return (
    <ModalShell title="Ghi nhận thuế GTGT · TNCN · TNDN" onClose={onClose} maxWidth="max-w-2xl">
      <form onSubmit={handleSubmit} className="space-y-4">
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
          <div className="sm:col-span-2">
            <label className={labelCls}>Doanh nghiệp *</label>
            <select className={inputCls} disabled={Boolean(initial)} value={clientId} onChange={(e) => setClientId(e.target.value)} required>
              {clients.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
            </select>
          </div>
          <div>
            <label className={labelCls}>Kỳ (YYYY-MM)</label>
            <input className={`${inputCls} font-mono`} disabled={Boolean(initial)} value={periodKey} onChange={(e) => setPeriodKey(e.target.value)} required pattern="^\d{4}-(0[1-9]|1[0-2])$" />
          </div>
        </div>
        <div>
          <label className={labelCls}>Loại kỳ</label>
          <select className={`${inputCls} max-w-[180px]`} value={periodType} onChange={(e) => setPeriodType(e.target.value as PeriodType)}>
            <option value="month">Theo tháng</option>
            <option value="quarter">Theo quý</option>
          </select>
        </div>

        <div className="divide-y divide-slate-100 rounded-lg border border-slate-200 overflow-hidden">
          {[
            { name: 'Thuế GTGT', est: vatEstimated, setEst: setVatEstimated, paid: vatPaid, setPaid: setVatPaid, date: vatPaidDate, setDate: setVatPaidDate },
            { name: 'Thuế TNCN', est: pitEstimated, setEst: setPitEstimated, paid: pitPaid, setPaid: setPitPaid, date: pitPaidDate, setDate: setPitPaidDate },
            { name: 'Thuế TNDN', est: citEstimated, setEst: setCitEstimated, paid: citPaid, setPaid: setCitPaid, date: citPaidDate, setDate: setCitPaidDate },
          ].map((row) => {
            const paidNum = Number(row.paid) || 0;
            const missingDate = paidNum > 0 && !row.date;
            return (
              <div key={row.name} className="p-3.5 space-y-2">
                <div className="grid grid-cols-1 sm:grid-cols-4 gap-3 items-end">
                  <div className="text-sm font-semibold text-slate-900 pb-1.5">{row.name}</div>
                  <div>
                    <label className={labelCls}>Tạm nộp (VNĐ)</label>
                    <input
                      type="number"
                      min={0}
                      className={`${inputCls} font-mono text-xs`}
                      value={row.est}
                      onChange={(e) => row.setEst(e.target.value)}
                    />
                  </div>
                  <div>
                    <label className={labelCls}>Đã nộp (VNĐ)</label>
                    <input
                      type="number"
                      min={0}
                      className={`${inputCls} font-mono text-xs`}
                      value={row.paid}
                      onChange={(e) => {
                        const val = e.target.value;
                        const prevNum = Number(row.paid) || 0;
                        const nextNum = Number(val) || 0;
                        row.setPaid(val);
                        if (prevNum <= 0 && nextNum > 0 && !row.date) {
                          row.setDate(getTodayStr());
                        }
                      }}
                    />
                  </div>
                  <div>
                    <div className="flex items-center justify-between mb-1">
                      <label className="block text-xs font-medium text-slate-700">
                        Ngày nộp thực tế
                      </label>
                      {!row.date && (
                        <button
                          type="button"
                          onClick={() => row.setDate(getTodayStr())}
                          className="text-[11px] font-semibold text-blue-700 hover:text-blue-800 cursor-pointer"
                        >
                          Hôm nay
                        </button>
                      )}
                    </div>
                    <input
                      type="date"
                      className={`${inputCls} text-xs ${missingDate ? 'border-amber-400 bg-amber-50/40' : ''}`}
                      value={row.date}
                      onChange={(e) => row.setDate(e.target.value)}
                    />
                  </div>
                </div>
                {missingDate && (
                  <p className="text-[11px] font-medium text-amber-700 sm:text-right">
                    Đã ghi nhận số tiền nộp — vui lòng chọn ngày nộp thực tế.
                  </p>
                )}
              </div>
            );
          })}
        </div>

        <div className="flex flex-wrap items-center justify-between gap-2 rounded-lg bg-slate-50 border border-slate-200 px-4 py-2.5 text-xs">
          <span>Tạm nộp: <strong className="font-mono">{formatVND(previewTotals.totalEstimated)}</strong></span>
          <span>Đã nộp: <strong className="font-mono text-emerald-700">{formatVND(previewTotals.totalPaid)}</strong></span>
          <span>
            Chênh lệch:{' '}
            <strong className={`font-mono ${previewTotals.remaining > 0 ? 'text-red-600' : 'text-emerald-700'}`}>
              {formatVND(previewTotals.remaining)}
            </strong>
          </span>
        </div>

        <div>
          <label className={labelCls}>Ghi chú</label>
          <textarea rows={2} className="w-full rounded-lg border border-slate-200 px-3 py-2 text-sm focus:border-blue-600 focus:outline-none" value={notes} onChange={(e) => setNotes(e.target.value)} maxLength={2000} />
        </div>
        <div className="flex items-center justify-between pt-3 border-t border-slate-100">
          {initial && isAdmin && onDelete ? (
            <button type="button" onClick={async () => { await onDelete(initial.id); onClose(); }} className="inline-flex items-center gap-1 text-xs font-semibold text-red-600 hover:text-red-700 cursor-pointer">
              <Trash2 className="h-3.5 w-3.5" /> Xóa bản ghi
            </button>
          ) : <span />}
          <div className="flex gap-2">
            <button type="button" onClick={onClose} className="rounded-lg border border-slate-200 px-4 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50 cursor-pointer">Hủy</button>
            <button type="submit" disabled={saving} className="rounded-lg bg-blue-700 px-4 py-2 text-xs font-semibold text-white hover:bg-blue-800 disabled:opacity-60 cursor-pointer">
              {saving ? 'Đang lưu...' : 'Lưu sổ thuế'}
            </button>
          </div>
        </div>
      </form>
    </ModalShell>
  );
};

// ---------------------------------------------------------------------------
// Member Modal & Template Modal
// ---------------------------------------------------------------------------
export const MemberModal: React.FC<{
  initial?: Member | null;
  onClose: () => void;
  onSave: (data: Omit<Member, 'id' | 'createdBy' | 'createdAt' | 'updatedAt'>) => Promise<void>;
}> = ({ initial, onClose, onSave }) => {
  const [name, setName] = useState(initial?.name || '');
  const [position, setPosition] = useState(initial?.position || 'Kế toán viên');
  const [email, setEmail] = useState(initial?.email || '');
  const [phone, setPhone] = useState(initial?.phone || '');
  const [color, setColor] = useState(initial?.color || '#1d4ed8');
  const [telegramChatId, setTelegramChatId] = useState(initial?.telegramChatId || '');
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const cleanName = name.trim();
    const cleanPos = position.trim();
    const cleanEmail = email.trim().toLowerCase();
    const cleanChatId = telegramChatId.replace(/\s+/g, '');
    if (!cleanName || !cleanPos || !cleanEmail) {
      setError('Vui lòng nhập đầy đủ họ tên, chức danh và email.');
      return;
    }
    if (cleanChatId && !/^-?\d{1,38}$/.test(cleanChatId)) {
      setError('Telegram Chat ID chỉ được chứa chữ số (có thể bắt đầu bằng dấu - nếu là nhóm).');
      return;
    }
    setSaving(true);
    setError(null);
    try {
      await onSave({
        name: cleanName,
        position: cleanPos,
        email: cleanEmail,
        phone: phone.trim(),
        color,
        telegramChatId: cleanChatId,
      });
      onClose();
    } catch (err) {
      let msg = 'Không thể lưu nhân sự vào cơ sở dữ liệu.';
      if (err instanceof Error) {
        try {
          const parsed = JSON.parse(err.message);
          msg = parsed?.error || err.message;
        } catch {
          msg = err.message;
        }
      }
      setError(msg);
    } finally {
      setSaving(false);
    }
  };

  return (
    <ModalShell title={initial ? 'Cập nhật nhân sự' : 'Thêm nhân sự kế toán'} onClose={onClose} maxWidth="max-w-md">
      <form onSubmit={handleSubmit} className="space-y-4">
        {error && (
          <div className="rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-xs text-red-700 break-words">
            {error}
          </div>
        )}
        <div>
          <label className={labelCls}>Họ và tên *</label>
          <input className={inputCls} required value={name} onChange={(e) => setName(e.target.value)} maxLength={120} />
        </div>
        <div>
          <label className={labelCls}>Chức danh *</label>
          <input className={inputCls} required value={position} onChange={(e) => setPosition(e.target.value)} maxLength={120} />
        </div>
        <div>
          <label className={labelCls}>Email *</label>
          <input type="email" className={inputCls} required value={email} onChange={(e) => setEmail(e.target.value)} maxLength={160} />
        </div>
        <div className="grid grid-cols-2 gap-3">
          <div>
            <label className={labelCls}>Số điện thoại</label>
            <input className={inputCls} value={phone} onChange={(e) => setPhone(e.target.value)} maxLength={30} />
          </div>
          <div>
            <label className={labelCls}>Màu nhận diện</label>
            <input type="color" className="h-10 sm:h-9 w-full rounded-lg border border-slate-200 p-1 cursor-pointer" value={color} onChange={(e) => setColor(e.target.value)} />
          </div>
        </div>
        <div>
          <label className={labelCls}>Telegram Chat ID (nhận tin giao việc)</label>
          <input
            className={`${inputCls} font-mono`}
            value={telegramChatId}
            onChange={(e) => setTelegramChatId(e.target.value)}
            placeholder="VD: 123456789"
            maxLength={40}
          />
          <p className="mt-1 text-[11px] text-slate-500">
            Nhân viên nhắn <span className="font-mono">/start</span> cho bot công ty hoặc dùng <span className="font-mono">@userinfobot</span> để lấy dãy số Chat ID.
          </p>
        </div>
        <div className="flex justify-end gap-2 pt-3 border-t border-slate-100">
          <button type="button" onClick={onClose} className="rounded-lg border border-slate-200 px-4 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50 cursor-pointer">Hủy</button>
          <button type="submit" disabled={saving} className="rounded-lg bg-blue-700 px-4 py-2 text-xs font-semibold text-white hover:bg-blue-800 disabled:opacity-60 cursor-pointer">
            {saving ? 'Đang lưu...' : 'Lưu nhân sự'}
          </button>
        </div>
      </form>
    </ModalShell>
  );
};

export const TemplateModal: React.FC<{
  initial?: TaskTemplate | null;
  onClose: () => void;
  onSave: (data: Omit<TaskTemplate, 'id' | 'createdBy' | 'createdAt' | 'updatedAt'>) => Promise<void>;
  onDelete?: (id: string) => Promise<void>;
}> = ({ initial, onClose, onSave, onDelete }) => {
  const [stepOrder, setStepOrder] = useState(String(initial?.stepOrder ?? 8));
  const [code, setCode] = useState(initial?.code || 'KT-08');
  const [title, setTitle] = useState(initial?.title || '');
  const [cycle, setCycle] = useState<TemplateCycle>(initial?.cycle || 'monthly');
  const [cycleLabel, setCycleLabel] = useState(initial?.cycleLabel || 'Hàng tháng');
  const [dueMonthOffset, setDueMonthOffset] = useState(String(initial?.dueMonthOffset ?? 1));
  const [dueDay, setDueDay] = useState(String(initial?.dueDay ?? 20));
  const [activeMonthsStr, setActiveMonthsStr] = useState((initial?.activeMonths || []).join(','));
  const [dependsStr, setDependsStr] = useState((initial?.dependsOnSteps || []).join(','));
  const [notes, setNotes] = useState(initial?.notes || '');
  const [saving, setSaving] = useState(false);

  const parseNums = (s: string) =>
    s
      .split(',')
      .map((x) => Number(x.trim()))
      .filter((n) => Number.isFinite(n) && n >= 1);

  const handleCycleChange = (nextCycle: TemplateCycle) => {
    setCycle(nextCycle);
    if (nextCycle === 'quarterly_only') {
      if (!activeMonthsStr.trim()) setActiveMonthsStr('1,4,7,10');
      if (dueMonthOffset === '1' && !activeMonthsStr.includes('3')) {
        setDueMonthOffset('0');
      }
      if (
        !cycleLabel.trim() ||
        cycleLabel === 'Hàng tháng' ||
        cycleLabel === 'Hàng tháng (chỉ DN khai tháng)'
      ) {
        setCycleLabel('Theo quý (T1, T4, T7, T10)');
      }
      if (!initial && dueDay === '20') setDueDay('25');
    } else if (nextCycle === 'monthly_only') {
      if (cycleLabel.startsWith('Theo quý') || cycleLabel === 'Hàng tháng') {
        setCycleLabel('Hàng tháng (chỉ DN khai tháng)');
      }
    } else {
      if (cycleLabel.startsWith('Theo quý') || cycleLabel.includes('chỉ DN khai tháng')) {
        setCycleLabel('Hàng tháng');
      }
    }
  };

  const parsedActiveMonths = parseNums(activeMonthsStr).filter((m) => m <= 12);
  const effectiveQuarterlyMonths =
    parsedActiveMonths.length > 0 ? parsedActiveMonths : QUARTERLY_ACTIVE_MONTHS;
  const quarterlyOffsetNum = dueMonthOffset === '0' ? 0 : 1;
  const quarterlyDueDayNum = Math.min(31, Math.max(1, Number(dueDay) || 25));
  const quarterlyPreview =
    cycle === 'quarterly_only'
      ? getQuarterlySchedulePreview(
          effectiveQuarterlyMonths,
          quarterlyOffsetNum,
          quarterlyDueDayNum
        )
      : null;
  const quarterlyMismatch =
    cycle === 'quarterly_only' &&
    quarterlyPreview !== null &&
    !quarterlyPreview.targetMonths.every((m) => [1, 4, 7, 10].includes(m));

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!title.trim() || !code.trim()) return;
    setSaving(true);
    try {
      const savedActiveMonths =
        cycle === 'quarterly_only' && parsedActiveMonths.length === 0
          ? QUARTERLY_ACTIVE_MONTHS
          : parsedActiveMonths;
      await onSave({
        stepOrder: Number(stepOrder) || 1,
        code,
        title,
        cycle,
        cycleLabel,
        dueMonthOffset: dueMonthOffset === '0' ? 0 : 1,
        dueDay: Math.min(31, Math.max(1, Number(dueDay) || 5)),
        activeMonths: savedActiveMonths,
        dependsOnSteps: parseNums(dependsStr).slice(0, 5),
        notes,
      });
      onClose();
    } finally {
      setSaving(false);
    }
  };

  return (
    <ModalShell title={initial ? 'Chỉnh sửa mẫu việc' : 'Thêm mẫu việc chuẩn'} onClose={onClose}>
      <form onSubmit={handleSubmit} className="space-y-4">
        <div className="grid grid-cols-3 gap-3">
          <div>
            <label className={labelCls}>Bước số</label>
            <input type="number" min={1} max={50} className={`${inputCls} font-mono`} value={stepOrder} onChange={(e) => setStepOrder(e.target.value)} />
          </div>
          <div>
            <label className={labelCls}>Mã mẫu *</label>
            <input className={`${inputCls} font-mono`} required value={code} onChange={(e) => setCode(e.target.value)} maxLength={40} />
          </div>
          <div>
            <label className={labelCls}>Áp dụng cho</label>
            <select className={inputCls} value={cycle} onChange={(e) => handleCycleChange(e.target.value as TemplateCycle)}>
              <option value="monthly">Mọi DN (hàng tháng)</option>
              <option value="monthly_only">Chỉ DN khai tháng</option>
              <option value="quarterly_only">Chỉ DN khai quý</option>
            </select>
          </div>
        </div>
        <div>
          <label className={labelCls}>Tên đầu việc *</label>
          <input className={inputCls} required value={title} onChange={(e) => setTitle(e.target.value)} maxLength={240} />
        </div>
        <div className="grid grid-cols-3 gap-3">
          <div>
            <label className={labelCls}>Nhãn chu kỳ</label>
            <input className={inputCls} value={cycleLabel} onChange={(e) => setCycleLabel(e.target.value)} maxLength={80} />
          </div>
          <div>
            <label className={labelCls}>Tháng hạn chót</label>
            <select className={inputCls} value={dueMonthOffset} onChange={(e) => setDueMonthOffset(e.target.value)}>
              {cycle === 'quarterly_only' ? (
                <>
                  <option value="0">Đúng tháng bật (vd T1,4,7,10)</option>
                  <option value="1">Tháng kế tiếp sau kỳ bật</option>
                </>
              ) : (
                <>
                  <option value="0">Trong tháng T</option>
                  <option value="1">Tháng T+1</option>
                </>
              )}
            </select>
          </div>
          <div>
            <label className={labelCls}>Ngày hạn chót</label>
            <input type="number" min={1} max={31} className={`${inputCls} font-mono`} value={dueDay} onChange={(e) => setDueDay(e.target.value)} />
          </div>
        </div>
        {cycle === 'quarterly_only' && (
          <div className={`rounded-lg border p-3 space-y-2 text-xs ${quarterlyMismatch ? 'border-amber-200 bg-amber-50/70' : 'border-blue-200 bg-blue-50/50'}`}>
            <div className="flex flex-wrap items-center justify-between gap-2">
              <span className="font-semibold text-slate-800">Chuẩn theo quý:</span>
              <div className="flex flex-wrap gap-1.5">
                <button
                  type="button"
                  onClick={() => {
                    setActiveMonthsStr('1,4,7,10');
                    setDueMonthOffset('0');
                    setCycleLabel('Theo quý (T1, T4, T7, T10)');
                  }}
                  className="rounded-md border border-slate-200 bg-white px-2 py-1 text-[11px] font-medium text-slate-700 hover:bg-slate-50 cursor-pointer"
                >
                  Đầu quý sau (1,4,7,10)
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setActiveMonthsStr('3,6,9,12');
                    setDueMonthOffset('1');
                    setCycleLabel('Theo quý (T3, T6, T9, T12)');
                  }}
                  className="rounded-md border border-slate-200 bg-white px-2 py-1 text-[11px] font-medium text-slate-700 hover:bg-slate-50 cursor-pointer"
                >
                  Cuối quý (3,6,9,12 · T+1)
                </button>
              </div>
            </div>
            {quarterlyPreview && (
              <p className="font-mono text-[11px] text-slate-700">
                Hạn chót 4 quý dự kiến: <strong>{quarterlyPreview.dates.join(' · ')}</strong>
              </p>
            )}
            {quarterlyMismatch && (
              <p className="text-[11px] font-medium text-amber-800">
                Lưu ý: Hạn nộp thuế quý chuẩn thường rơi vào T1, T4, T7, T10. Nếu bật T1,4,7,10 hãy chọn &quot;Đúng tháng bật&quot;.
              </p>
            )}
          </div>
        )}
        <div className="grid grid-cols-2 gap-3">
          <div>
            <label className={labelCls}>
              {cycle === 'quarterly_only' ? 'Tháng bật theo quý (vd: 1,4,7,10)' : 'Tháng bật (vd: 1,4,7,10)'}
            </label>
            <input className={`${inputCls} font-mono`} value={activeMonthsStr} onChange={(e) => setActiveMonthsStr(e.target.value)} placeholder={cycle === 'quarterly_only' ? 'Mặc định: 1,4,7,10' : 'Để trống = cả năm'} />
          </div>
          <div>
            <label className={labelCls}>Phụ thuộc bước (vd: 3,4)</label>
            <input className={`${inputCls} font-mono`} value={dependsStr} onChange={(e) => setDependsStr(e.target.value)} placeholder="Để trống = không" />
          </div>
        </div>
        <div>
          <label className={labelCls}>Điều kiện / Lưu ý</label>
          <textarea rows={2} className="w-full rounded-lg border border-slate-200 px-3 py-2 text-sm focus:border-blue-600 focus:outline-none" value={notes} onChange={(e) => setNotes(e.target.value)} maxLength={2000} />
        </div>
        <div className="flex items-center justify-between pt-3 border-t border-slate-100">
          {initial && onDelete ? (
            <button type="button" onClick={async () => { await onDelete(initial.id); onClose(); }} className="inline-flex items-center gap-1 text-xs font-semibold text-red-600 hover:text-red-700 cursor-pointer">
              <Trash2 className="h-3.5 w-3.5" /> Xóa mẫu
            </button>
          ) : <span />}
          <div className="flex gap-2">
            <button type="button" onClick={onClose} className="rounded-lg border border-slate-200 px-4 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50 cursor-pointer">Hủy</button>
            <button type="submit" disabled={saving} className="rounded-lg bg-blue-700 px-4 py-2 text-xs font-semibold text-white hover:bg-blue-800 disabled:opacity-60 cursor-pointer">
              {saving ? 'Đang lưu...' : 'Lưu mẫu việc'}
            </button>
          </div>
        </div>
      </form>
    </ModalShell>
  );
};

// ---------------------------------------------------------------------------
// Workflow Step Modal (Admin Only)
// ---------------------------------------------------------------------------
export const WorkflowStepModal: React.FC<{
  initial?: WorkflowStep | null;
  nextOrder: number;
  onClose: () => void;
  onSave: (
    data: Omit<WorkflowStep, 'id' | 'updatedBy' | 'updatedByName' | 'createdAt' | 'updatedAt'>
  ) => Promise<void>;
  onDelete?: (id: string) => Promise<void>;
}> = ({ initial, nextOrder, onClose, onSave, onDelete }) => {
  const [order, setOrder] = useState(String(initial?.order ?? nextOrder));
  const [phase, setPhase] = useState(initial?.phase || WORKFLOW_PHASES[0]);
  const [title, setTitle] = useState(initial?.title || '');
  const [roleLabel, setRoleLabel] = useState(initial?.roleLabel || 'Kế toán viên phụ trách');
  const [timing, setTiming] = useState(initial?.timing || '');
  const [description, setDescription] = useState(initial?.description || '');
  const [checklistText, setChecklistText] = useState((initial?.checklist || []).join('\n'));
  const [referenceUrl, setReferenceUrl] = useState(initial?.referenceUrl || '');
  const [notes, setNotes] = useState(initial?.notes || '');
  const [formError, setFormError] = useState('');
  const [saving, setSaving] = useState(false);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!title.trim()) return;
    const trimmedUrl = referenceUrl.trim();
    if (trimmedUrl && !/^https?:\/\/[^\s]+$/i.test(trimmedUrl)) {
      setFormError('Đường dẫn tài liệu phải bắt đầu bằng http:// hoặc https://');
      return;
    }
    setFormError('');
    setSaving(true);
    try {
      const checklist = checklistText
        .split('\n')
        .map((line) => line.trim())
        .filter(Boolean)
        .slice(0, 20);
      await onSave({
        order: Math.min(100, Math.max(1, Number(order) || 1)),
        phase: phase.trim() || 'Khác',
        title: title.trim(),
        roleLabel: roleLabel.trim(),
        timing: timing.trim(),
        description: description.trim(),
        checklist,
        referenceUrl: trimmedUrl,
        notes: notes.trim(),
      });
      onClose();
    } catch (err) {
      setFormError(err instanceof Error ? err.message : 'Không thể lưu bước quy trình.');
    } finally {
      setSaving(false);
    }
  };

  return (
    <ModalShell
      title={initial ? 'Chỉnh sửa bước quy trình' : 'Thêm bước quy trình làm việc'}
      onClose={onClose}
      maxWidth="max-w-2xl"
    >
      <form onSubmit={handleSubmit} className="space-y-4">
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
          <div>
            <label className={labelCls}>Thứ tự bước</label>
            <input
              type="number"
              min={1}
              max={100}
              className={`${inputCls} font-mono`}
              value={order}
              onChange={(e) => setOrder(e.target.value)}
            />
          </div>
          <div className="sm:col-span-2">
            <label className={labelCls}>Giai đoạn *</label>
            <select
              className={inputCls}
              value={WORKFLOW_PHASES.includes(phase) ? phase : 'Khác'}
              onChange={(e) => setPhase(e.target.value)}
            >
              {WORKFLOW_PHASES.map((p) => (
                <option key={p} value={p}>
                  {p}
                </option>
              ))}
            </select>
          </div>
        </div>

        <div>
          <label className={labelCls}>Tên bước quy trình *</label>
          <input
            className={inputCls}
            required
            value={title}
            onChange={(e) => setTitle(e.target.value)}
            maxLength={200}
            placeholder="Ví dụ: Tiếp nhận & kiểm tra sơ bộ chứng từ gốc"
          />
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          <div>
            <label className={labelCls}>Vai trò thực hiện</label>
            <input
              className={inputCls}
              value={roleLabel}
              onChange={(e) => setRoleLabel(e.target.value)}
              maxLength={120}
              placeholder="Kế toán viên phụ trách"
            />
          </div>
          <div>
            <label className={labelCls}>Thời điểm / Hạn chuẩn</label>
            <input
              className={inputCls}
              value={timing}
              onChange={(e) => setTiming(e.target.value)}
              maxLength={120}
              placeholder="Ngày 01 – 05 tháng T+1"
            />
          </div>
        </div>

        <div>
          <label className={labelCls}>Hướng dẫn chi tiết</label>
          <textarea
            rows={4}
            className="w-full rounded-lg border border-slate-200 px-3 py-2 text-sm focus:border-blue-600 focus:outline-none"
            value={description}
            onChange={(e) => setDescription(e.target.value)}
            maxLength={3000}
            placeholder="Mô tả rõ cách thực hiện, tiêu chuẩn kiểm tra và bước bàn giao..."
          />
        </div>

        <div>
          <label className={labelCls}>
            Danh mục kiểm tra / hồ sơ cần có (mỗi dòng 1 mục, tối đa 20 mục)
          </label>
          <textarea
            rows={4}
            className="w-full rounded-lg border border-slate-200 px-3 py-2 text-sm focus:border-blue-600 focus:outline-none"
            value={checklistText}
            onChange={(e) => setChecklistText(e.target.value)}
            placeholder={'Nhận sao kê ngân hàng đầy đủ các tài khoản\nKiểm tra tính hợp lệ hóa đơn điện tử\n...'}
          />
        </div>

        <div>
          <label className={labelCls}>Liên kết biểu mẫu / tài liệu hướng dẫn (tùy chọn)</label>
          <input
            type="url"
            className={inputCls}
            value={referenceUrl}
            onChange={(e) => setReferenceUrl(e.target.value)}
            maxLength={500}
            placeholder="https://drive.google.com/..."
          />
        </div>

        <div>
          <label className={labelCls}>Lưu ý rủi ro / lỗi thường gặp</label>
          <textarea
            rows={2}
            className="w-full rounded-lg border border-slate-200 px-3 py-2 text-sm focus:border-blue-600 focus:outline-none"
            value={notes}
            onChange={(e) => setNotes(e.target.value)}
            maxLength={1500}
          />
        </div>

        {formError && (
          <p className="rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-xs font-medium text-red-700">
            {formError}
          </p>
        )}

        <div className="flex items-center justify-between pt-3 border-t border-slate-100">
          {initial && onDelete ? (
            <button
              type="button"
              onClick={async () => {
                await onDelete(initial.id);
                onClose();
              }}
              className="inline-flex items-center gap-1 text-xs font-semibold text-red-600 hover:text-red-700 cursor-pointer"
            >
              <Trash2 className="h-3.5 w-3.5" /> Xóa bước
            </button>
          ) : (
            <span />
          )}
          <div className="flex gap-2">
            <button
              type="button"
              onClick={onClose}
              className="rounded-lg border border-slate-200 px-4 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50 cursor-pointer"
            >
              Hủy
            </button>
            <button
              type="submit"
              disabled={saving}
              className="rounded-lg bg-blue-700 px-4 py-2 text-xs font-semibold text-white hover:bg-blue-800 disabled:opacity-60 cursor-pointer"
            >
              {saving ? 'Đang lưu...' : 'Lưu bước quy trình'}
            </button>
          </div>
        </div>
      </form>
    </ModalShell>
  );
};

// ---------------------------------------------------------------------------
// Task Completion Date Prompt Modal (when quick-changing status to Hoàn thành)
// ---------------------------------------------------------------------------
export const TaskCompletionDateModal: React.FC<{
  task: AccountingTask;
  clientName?: string;
  onClose: () => void;
  onConfirm: (completedAt: string) => Promise<void>;
}> = ({ task, clientName, onClose, onConfirm }) => {
  const [completedAt, setCompletedAt] = useState(task.completedAt || getTodayStr());
  const [saving, setSaving] = useState(false);

  const hint = getActualVsDueLabel(completedAt, task.dueDate);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!completedAt) return;
    setSaving(true);
    try {
      await onConfirm(completedAt);
      onClose();
    } finally {
      setSaving(false);
    }
  };

  return (
    <ModalShell
      title="Xác nhận ngày hoàn thành thực tế"
      onClose={onClose}
      maxWidth="max-w-md"
    >
      <form onSubmit={handleSubmit} className="space-y-4">
        <div className="rounded-lg border border-slate-200 bg-slate-50/70 px-3.5 py-2.5 text-xs">
          <p className="font-semibold text-slate-900">
            {task.stepOrder}. {task.title}
          </p>
          <p className="mt-0.5 text-slate-500">
            {clientName ? `${clientName} · ` : ''}Hạn chót:{' '}
            <span className="font-mono font-medium text-slate-700 tabular-nums">
              {formatDateVN(task.dueDate)}
            </span>
          </p>
        </div>

        <div>
          <div className="flex items-center justify-between mb-1">
            <label className="block text-xs font-semibold text-slate-700">
              Ngày hoàn thành thực tế *
            </label>
            <button
              type="button"
              onClick={() => setCompletedAt(getTodayStr())}
              className="text-xs font-semibold text-blue-700 hover:text-blue-800 cursor-pointer"
            >
              Hôm nay
            </button>
          </div>
          <input
            type="date"
            required
            autoFocus
            className={inputCls}
            value={completedAt}
            onChange={(e) => setCompletedAt(e.target.value)}
          />
          {hint && (
            <p className={`mt-1.5 text-xs font-medium ${hint.cls}`}>{hint.text}</p>
          )}
        </div>

        <div className="flex justify-end gap-2 pt-3 border-t border-slate-100">
          <button
            type="button"
            onClick={onClose}
            className="rounded-lg border border-slate-200 px-4 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50 cursor-pointer"
          >
            Hủy
          </button>
          <button
            type="submit"
            disabled={saving || !completedAt}
            className="rounded-lg bg-emerald-700 px-4 py-2 text-xs font-semibold text-white hover:bg-emerald-800 disabled:opacity-60 cursor-pointer"
          >
            {saving ? 'Đang lưu...' : 'Xác nhận hoàn thành'}
          </button>
        </div>
      </form>
    </ModalShell>
  );
};
