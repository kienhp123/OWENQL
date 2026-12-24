import {
  AccountingTask,
  ClientStatus,
  ContractStatus,
  InvoiceStatus,
  TaskStatus,
  TaskTemplate,
  TaxCycle,
  TaxRecord,
} from '../types';

export interface StandardTemplateSeed {
  stepOrder: number;
  code: string;
  title: string;
  cycle: 'monthly' | 'monthly_only' | 'quarterly_only';
  cycleLabel: string;
  dueMonthOffset: number;
  dueDay: number;
  activeMonths: number[];
  dependsOnSteps: number[];
  notes: string;
}

/**
 * 7 đầu việc mẫu chuẩn theo chu kỳ tháng/quý (mục 8 — thuế GTGT, TNCN, TNDN tạm nộp & đã nộp
 * được theo dõi số liệu chi tiết tại phân hệ Sổ Thuế cho từng doanh nghiệp).
 */
export const DEFAULT_ACCOUNTING_TEMPLATES: StandardTemplateSeed[] = [
  {
    stepOrder: 1,
    code: 'KT-01',
    title: 'Giục khách nộp BH',
    cycle: 'monthly',
    cycleLabel: 'Hàng tháng',
    dueMonthOffset: 0,
    dueDay: 29,
    activeMonths: [],
    dependsOnSteps: [],
    notes:
      'Trước ngày 29 hàng tháng (tháng 2 dùng ngày 28 hoặc 29 năm nhuận). Nằm trong tháng T.',
  },
  {
    stepOrder: 2,
    code: 'KT-02',
    title: 'Nhận chứng từ',
    cycle: 'monthly',
    cycleLabel: 'Hàng tháng',
    dueMonthOffset: 1,
    dueDay: 5,
    activeMonths: [],
    dependsOnSteps: [],
    notes:
      'Nút thắt đầu vào; nếu quá hạn ngày 05 tháng T+1 cần gắn cờ Chờ khách.',
  },
  {
    stepOrder: 3,
    code: 'KT-03',
    title: 'Lên lương cho khách',
    cycle: 'monthly',
    cycleLabel: 'Hàng tháng',
    dueMonthOffset: 1,
    dueDay: 5,
    activeMonths: [],
    dependsOnSteps: [],
    notes:
      'Thực tế thường xong sau hoặc song song với nhận chấm công / chứng từ.',
  },
  {
    stepOrder: 4,
    code: 'KT-04',
    title: 'Xong ngân hàng',
    cycle: 'monthly',
    cycleLabel: 'Hàng tháng',
    dueMonthOffset: 1,
    dueDay: 10,
    activeMonths: [],
    dependsOnSteps: [2],
    notes: 'Phụ thuộc bước 2 (cần sao kê ngân hàng từ khách hàng).',
  },
  {
    stepOrder: 5,
    code: 'KT-05',
    title: 'Nộp báo cáo tháng',
    cycle: 'monthly_only',
    cycleLabel: 'Hàng tháng (chỉ DN khai tháng)',
    dueMonthOffset: 1,
    dueDay: 18,
    activeMonths: [],
    dependsOnSteps: [],
    notes:
      'Đặt trước hạn luật định (ngày 20) 2 ngày để có thời gian rà soát và sửa lỗi.',
  },
  {
    stepOrder: 6,
    code: 'KT-06',
    title: 'Lên tờ khai / lỗ lãi',
    cycle: 'monthly',
    cycleLabel: 'Hàng tháng',
    dueMonthOffset: 1,
    dueDay: 20,
    activeMonths: [],
    dependsOnSteps: [3, 4],
    notes:
      'Phụ thuộc bước 3 + 4; hoàn thành bước này mới ra số thuế tạm nộp báo khách (mục 8: GTGT, TNCN, TNDN).',
  },
  {
    stepOrder: 7,
    code: 'KT-07',
    title: 'Nộp tờ khai GTGT quý',
    cycle: 'quarterly_only',
    cycleLabel: 'Theo quý (T1, T4, T7, T10)',
    dueMonthOffset: 1,
    dueDay: 25,
    activeMonths: [1, 4, 7, 10],
    dependsOnSteps: [],
    notes:
      'Đặt sớm hơn hạn luật định (ngày 30/31) 5 ngày. Chỉ bật ở kỳ T1, T4, T7, T10 đối với DN khai quý; các tháng còn lại tự chuyển Không áp dụng.',
  },
];

export const QUARTERLY_ACTIVE_MONTHS = [1, 4, 7, 10];

export function isLeapYear(year: number): boolean {
  return (year % 4 === 0 && year % 100 !== 0) || year % 400 === 0;
}

export function getLastDayOfMonth(year: number, month1To12: number): number {
  return new Date(year, month1To12, 0).getDate();
}

export function pad2(n: number): string {
  return String(n).padStart(2, '0');
}

export function parsePeriodKey(periodKey: string): { year: number; month: number } {
  const [yStr, mStr] = periodKey.split('-');
  const year = Number(yStr) || new Date().getFullYear();
  const month = Math.min(12, Math.max(1, Number(mStr) || new Date().getMonth() + 1));
  return { year, month };
}

export function formatPeriodLabel(periodKey: string): string {
  const { year, month } = parsePeriodKey(periodKey);
  return `Tháng ${pad2(month)}/${year}`;
}

export function shiftPeriodKey(periodKey: string, deltaMonths: number): string {
  const { year, month } = parsePeriodKey(periodKey);
  const d = new Date(year, month - 1 + deltaMonths, 1);
  return `${d.getFullYear()}-${pad2(d.getMonth() + 1)}`;
}

export function getCurrentPeriodKey(): string {
  const now = new Date();
  return `${now.getFullYear()}-${pad2(now.getMonth() + 1)}`;
}

export function getTodayStr(): string {
  const now = new Date();
  return `${now.getFullYear()}-${pad2(now.getMonth() + 1)}-${pad2(now.getDate())}`;
}

/**
 * Calculates deadline date YYYY-MM-DD from periodKey (month T), dueMonthOffset (0 = T, 1 = T+1), and dueDay.
 * Handles February 28/29 leap years and shorter months automatically.
 */
export function computeDueDate(
  periodKey: string,
  dueMonthOffset: number,
  dueDay: number
): string {
  const { year, month } = parsePeriodKey(periodKey);
  const target = new Date(year, month - 1 + dueMonthOffset, 1);
  const targetYear = target.getFullYear();
  const targetMonth = target.getMonth() + 1;
  const maxDay = getLastDayOfMonth(targetYear, targetMonth);
  const effectiveDay = Math.min(Math.max(1, Math.round(dueDay)), maxDay);
  return `${targetYear}-${pad2(targetMonth)}-${pad2(effectiveDay)}`;
}

export function isTemplateActiveForClient(
  template: Pick<TaskTemplate, 'cycle' | 'activeMonths'>,
  taxCycle: TaxCycle,
  periodKey: string
): boolean {
  const { month } = parsePeriodKey(periodKey);
  if (template.cycle === 'monthly_only' && taxCycle !== 'monthly') {
    return false;
  }
  if (template.cycle === 'quarterly_only') {
    if (taxCycle !== 'quarterly') return false;
    const months =
      template.activeMonths && template.activeMonths.length > 0
        ? template.activeMonths
        : QUARTERLY_ACTIVE_MONTHS;
    return months.includes(month);
  }
  if (template.activeMonths && template.activeMonths.length > 0) {
    return template.activeMonths.includes(month);
  }
  return true;
}

export function getTaskRuleHint(
  template: Pick<TaskTemplate, 'dueMonthOffset' | 'dueDay' | 'cycle' | 'activeMonths'>,
  periodKey: string
): string {
  const due = computeDueDate(periodKey, template.dueMonthOffset, template.dueDay);
  const [y, m, d] = due.split('-');
  const offsetTag = template.dueMonthOffset === 0 ? 'tháng T' : 'tháng T+1';
  if (template.cycle === 'quarterly_only') {
    const months = (template.activeMonths?.length ? template.activeMonths : QUARTERLY_ACTIVE_MONTHS)
      .map((x) => `T${x}`)
      .join(', ');
    return `${d}/${m}/${y} (${offsetTag} · bật ${months})`;
  }
  return `${d}/${m}/${y} (${offsetTag})`;
}

export function isTaskOverdue(task: AccountingTask, today = getTodayStr()): boolean {
  if (task.status === 'Hoàn thành' || task.status === 'Không áp dụng') return false;
  if (!task.dueDate) return false;
  return task.dueDate < today;
}

export function isTaskDueSoon(task: AccountingTask, today = getTodayStr()): boolean {
  if (task.status === 'Hoàn thành' || task.status === 'Không áp dụng') return false;
  if (!task.dueDate || task.dueDate < today) return false;
  const nowMs = new Date(`${today}T00:00:00`).getTime();
  const dueMs = new Date(`${task.dueDate}T00:00:00`).getTime();
  const diffDays = Math.ceil((dueMs - nowMs) / (1000 * 60 * 60 * 24));
  return diffDays >= 0 && diffDays <= 3;
}

export function getMissingDependencies(
  task: AccountingTask,
  clientPeriodTasks: AccountingTask[]
): number[] {
  if (!task.dependsOnSteps || task.dependsOnSteps.length === 0) return [];
  if (task.status === 'Không áp dụng' || task.status === 'Hoàn thành') return [];
  return task.dependsOnSteps.filter((depStep) => {
    const dep = clientPeriodTasks.find((t) => t.stepOrder === depStep);
    return dep && dep.status !== 'Hoàn thành' && dep.status !== 'Không áp dụng';
  });
}

export function formatDateVN(dateStr: string): string {
  if (!dateStr) return '—';
  const parts = dateStr.split('-');
  if (parts.length !== 3) return dateStr;
  return `${parts[2]}/${parts[1]}/${parts[0]}`;
}

export function formatVND(amount: number): string {
  const safe = Number.isFinite(amount) ? Math.round(amount) : 0;
  return new Intl.NumberFormat('vi-VN').format(safe) + ' ₫';
}

export function formatVNDCompact(amount: number): string {
  const safe = Number.isFinite(amount) ? amount : 0;
  if (Math.abs(safe) >= 1_000_000_000) {
    return `${(safe / 1_000_000_000).toFixed(2).replace('.', ',')} tỷ`;
  }
  if (Math.abs(safe) >= 1_000_000) {
    return `${(safe / 1_000_000).toFixed(1).replace('.', ',')} tr`;
  }
  return new Intl.NumberFormat('vi-VN').format(Math.round(safe));
}

export function computeTaxTotals(record: Pick<
  TaxRecord,
  'vatEstimated' | 'vatPaid' | 'pitEstimated' | 'pitPaid' | 'citEstimated' | 'citPaid'
>) {
  const totalEstimated =
    (record.vatEstimated || 0) + (record.pitEstimated || 0) + (record.citEstimated || 0);
  const totalPaid =
    (record.vatPaid || 0) + (record.pitPaid || 0) + (record.citPaid || 0);
  const remaining = totalEstimated - totalPaid;
  return { totalEstimated, totalPaid, remaining };
}

export function getQuarterFromPeriod(periodKey: string): string {
  const { year, month } = parsePeriodKey(periodKey);
  const q = Math.ceil(month / 3);
  return `Q${q}/${year}`;
}

// ISO Week Helpers (YYYY-Www)
export function getCurrentISOWeek(date = new Date()): string {
  const target = new Date(Date.UTC(date.getFullYear(), date.getMonth(), date.getDate()));
  const dayNr = (target.getUTCDay() + 6) % 7;
  target.setUTCDate(target.getUTCDate() - dayNr + 3);
  const firstThursday = target.getTime();
  target.setUTCMonth(0, 1);
  if (target.getUTCDay() !== 4) {
    target.setUTCMonth(0, 1 + ((4 - target.getUTCDay() + 7) % 7));
  }
  const weekNum = 1 + Math.ceil((firstThursday - target.getTime()) / 604800000);
  const isoYear = new Date(firstThursday).getUTCFullYear();
  return `${isoYear}-W${pad2(weekNum)}`;
}

export function shiftISOWeek(weekKey: string, deltaWeeks: number): string {
  const start = getISOWeekStartDate(weekKey);
  start.setUTCDate(start.getUTCDate() + deltaWeeks * 7);
  return getCurrentISOWeek(new Date(start.getUTCFullYear(), start.getUTCMonth(), start.getUTCDate()));
}

export function getISOWeekStartDate(weekKey: string): Date {
  const [yStr, wStr] = weekKey.split('-W');
  const year = Number(yStr) || new Date().getFullYear();
  const week = Number(wStr) || 1;
  const simple = new Date(Date.UTC(year, 0, 1 + (week - 1) * 7));
  const dow = simple.getUTCDay();
  const isoStart = new Date(simple);
  if (dow <= 4) isoStart.setUTCDate(simple.getUTCDate() - dow + 1);
  else isoStart.setUTCDate(simple.getUTCDate() + 8 - dow);
  return isoStart;
}

export function formatWeekRange(weekKey: string): string {
  const start = getISOWeekStartDate(weekKey);
  const end = new Date(start);
  end.setUTCDate(start.getUTCDate() + 6);
  const fmt = (d: Date) => `${pad2(d.getUTCDate())}/${pad2(d.getUTCMonth() + 1)}`;
  return `Tuần ${weekKey.split('-W')[1]} (${fmt(start)} – ${fmt(end)}/${end.getUTCFullYear()})`;
}

// Label & color maps (semantic colors paired with explicit text labels)
export const CLIENT_STATUS_LABELS: Record<ClientStatus, string> = {
  active: 'Đang hợp tác',
  paused: 'Tạm dừng',
  closed: 'Đã thanh lý',
};

export const CONTRACT_STATUS_LABELS: Record<ContractStatus, string> = {
  draft: 'Bản nháp',
  active: 'Hiệu lực',
  expiring: 'Sắp hết hạn',
  expired: 'Hết hạn',
};

export const INVOICE_STATUS_LABELS: Record<InvoiceStatus, string> = {
  draft: 'Chưa xuất',
  issued: 'Đã xuất',
  paid: 'Đã thu',
  overdue: 'Quá hạn',
};

export const TASK_STATUSES: TaskStatus[] = [
  'Cần làm',
  'Đang thực hiện',
  'Chờ khách',
  'Hoàn thành',
  'Không áp dụng',
];

export const TASK_STATUS_STYLE: Record<TaskStatus, string> = {
  'Cần làm': 'text-slate-700',
  'Đang thực hiện': 'text-blue-700',
  'Chờ khách': 'text-amber-700',
  'Hoàn thành': 'text-emerald-700',
  'Không áp dụng': 'text-slate-400',
};

export const TASK_STATUS_BG: Record<TaskStatus, string> = {
  'Cần làm': 'bg-slate-100 text-slate-700',
  'Đang thực hiện': 'bg-blue-50 text-blue-700',
  'Chờ khách': 'bg-amber-50 text-amber-800',
  'Hoàn thành': 'bg-emerald-50 text-emerald-700',
  'Không áp dụng': 'bg-slate-50 text-slate-400',
};

export function daysUntil(dateStr: string, today = getTodayStr()): number | null {
  if (!dateStr) return null;
  const targetMs = new Date(`${dateStr}T00:00:00`).getTime();
  const todayMs = new Date(`${today}T00:00:00`).getTime();
  if (Number.isNaN(targetMs)) return null;
  return Math.ceil((targetMs - todayMs) / (1000 * 60 * 60 * 24));
}

export function makeSafeDocId(prefix: string, raw?: string): string {
  const cleaned = (raw || '')
    .toLowerCase()
    .replace(/[^a-z0-9_-]/g, '_')
    .replace(/_+/g, '_')
    .slice(0, 60);
  const rand = Math.random().toString(36).slice(2, 8);
  return `${prefix}_${cleaned || 'id'}_${rand}`.slice(0, 120);
}

export function exportToCsv(filename: string, headers: string[], rows: (string | number)[][]) {
  const escapeCell = (val: string | number) => {
    const str = String(val ?? '');
    if (/[",\n\r]/.test(str)) {
      return `"${str.replace(/"/g, '""')}"`;
    }
    return str;
  };
  const csvContent =
    '\uFEFF' +
    [headers.map(escapeCell).join(','), ...rows.map((r) => r.map(escapeCell).join(','))].join(
      '\r\n'
    );
  const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.setAttribute('download', filename);
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  URL.revokeObjectURL(url);
}
