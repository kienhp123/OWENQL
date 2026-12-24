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
    dueMonthOffset: 0,
    dueDay: 25,
    activeMonths: [1, 4, 7, 10],
    dependsOnSteps: [],
    notes:
      'Đặt sớm hơn hạn luật định cuối tháng đầu quý sau (30/31 T1, T4, T7, T10) 5 ngày. Chỉ bật ở kỳ T1, T4, T7, T10 đối với DN khai quý; các tháng còn lại tự chuyển Không áp dụng.',
  },
];

export interface WorkflowStepSeed {
  order: number;
  phase: string;
  title: string;
  roleLabel: string;
  timing: string;
  description: string;
  checklist: string[];
  referenceUrl: string;
  notes: string;
}

export const WORKFLOW_PHASES = [
  'Đầu kỳ',
  'Xử lý chứng từ',
  'Kê khai & Báo cáo',
  'Nộp thuế & Lưu trữ',
  'Tiếp nhận KH mới',
  'Khác',
];

export const DEFAULT_WORKFLOW_STEPS: WorkflowStepSeed[] = [
  {
    order: 1,
    phase: 'Đầu kỳ',
    title: 'Đôn đốc khách nộp bảo hiểm xã hội & rà soát nhân sự',
    roleLabel: 'Kế toán viên phụ trách',
    timing: 'Trước ngày 29 tháng T',
    description:
      'Liên hệ bộ phận nhân sự/chủ doanh nghiệp để nhắc nộp tiền BHXH đúng hạn, đồng thời chốt biến động tăng/giảm lao động trong kỳ để tính lương chính xác.',
    checklist: [
      'Gửi thông báo số tiền BHXH dự kiến và hạn nộp cho khách hàng',
      'Xác nhận danh sách nhân sự tăng mới, nghỉ việc, nghỉ thai sản',
      'Lưu ủy nhiệm chi hoặc biên lai đóng BHXH vào thư mục tháng T',
    ],
    referenceUrl: '',
    notes: 'Tháng 2 lấy hạn ngày 28 (hoặc 29 năm nhuận) để tránh phát sinh lãi chậm nộp.',
  },
  {
    order: 2,
    phase: 'Đầu kỳ',
    title: 'Tiếp nhận & kiểm tra sơ bộ chứng từ gốc',
    roleLabel: 'Kế toán viên phụ trách',
    timing: 'Ngày 01 – 05 tháng T+1',
    description:
      'Thu thập đầy đủ hóa đơn mua vào/bán ra, bảng chấm công, sao kê ngân hàng, phiếu nhập xuất kho và hợp đồng mới phát sinh. Gắn cờ "Chờ khách" ngay nếu quá ngày 05 chưa đủ hồ sơ.',
    checklist: [
      'Đồng bộ hóa đơn điện tử đầu vào – đầu ra trên cổng thuế',
      'Nhận sao kê ngân hàng đầy đủ các tài khoản công ty (PDF/Excel)',
      'Nhận bảng chấm công, tạm ứng, hợp đồng mới và chứng từ thanh toán tiền mặt',
      'Đối chiếu nhanh tính hợp lệ MST, tên công ty, chữ ký số trên hóa đơn',
    ],
    referenceUrl: '',
    notes: 'Đây là nút thắt đầu vào quan trọng nhất — phải ghi rõ chứng từ còn thiếu khi nhắc khách.',
  },
  {
    order: 3,
    phase: 'Xử lý chứng từ',
    title: 'Tính lương, khấu trừ thuế TNCN & hạch toán chi phí nhân sự',
    roleLabel: 'Kế toán viên phụ trách',
    timing: 'Ngày 03 – 05 tháng T+1',
    description:
      'Lập bảng lương tháng, trích BHXH/BHYT/BHTN/KPCĐ và tính thuế TNCN phải khấu trừ theo biểu lũy tiến hoặc 10% cho lao động thời vụ, gửi khách xác nhận trước khi chi trả.',
    checklist: [
      'Đối chiếu bảng chấm công, tăng ca, thưởng phạt và phụ cấp',
      'Kiểm tra đăng ký người phụ thuộc và MST cá nhân cho nhân viên mới',
      'Gửi bảng lương nháp cho doanh nghiệp duyệt',
      'Hạch toán bút toán lương, bảo hiểm và thuế TNCN vào phần mềm kế toán',
    ],
    referenceUrl: '',
    notes: 'Lưu ý kiểm tra cam kết mẫu 08/CK-TNCN với hợp đồng dưới 3 tháng hoặc vãng lai.',
  },
  {
    order: 4,
    phase: 'Xử lý chứng từ',
    title: 'Đối chiếu & hoàn tất hạch toán ngân hàng, công nợ, kho',
    roleLabel: 'Kế toán viên phụ trách',
    timing: 'Ngày 06 – 10 tháng T+1',
    description:
      'Hạch toán toàn bộ giao dịch ngân hàng theo sao kê, khớp số dư cuối kỳ, đối chiếu công nợ khách hàng/nhà cung cấp và kiểm tra giá trị tồn kho (nếu có sản xuất/thương mại).',
    checklist: [
      'Khớp số dư đầu kỳ và cuối kỳ tất cả tài khoản ngân hàng',
      'Phân loại rõ khoản vay, hoàn ứng, nộp thuế, phí chuyển tiền',
      'Rà soát hóa đơn trên 5–20 triệu thanh toán không dùng tiền mặt',
      'Cập nhật nhập – xuất – tồn kho và tính giá xuất kho (nếu áp dụng)',
    ],
    referenceUrl: '',
    notes: 'Chỉ chuyển sang bước 6 sau khi đã hoàn tất cả bước 3 và bước 4.',
  },
  {
    order: 5,
    phase: 'Kê khai & Báo cáo',
    title: 'Lập & nộp báo cáo thuế tháng (DN khai theo tháng)',
    roleLabel: 'Kế toán viên & Kế toán trưởng duyệt',
    timing: 'Trước ngày 18 tháng T+1',
    description:
      'Dành cho doanh nghiệp khai thuế GTGT/TNCN theo tháng. Tổng hợp bảng kê hóa đơn, kiểm tra chênh lệch tờ khai và sổ cái, trình duyệt trước khi ký nộp điện tử sớm 2 ngày so với hạn luật định.',
    checklist: [
      'Đối chiếu tổng doanh thu và thuế GTGT đầu ra giữa tờ khai và phần mềm',
      'Kiểm tra số thuế GTGT còn được khấu trừ chuyển kỳ sau',
      'Gửi Quản trị viên / Kế toán trưởng rà soát chéo trước khi nộp',
      'Nộp tờ khai và tải thông báo chấp nhận (bước 2) của cơ quan thuế',
    ],
    referenceUrl: '',
    notes: 'Đặt hạn nội bộ ngày 18 (trước hạn luật định ngày 20) để có thời gian xử lý lỗi ký số hoặc tờ khai.',
  },
  {
    order: 6,
    phase: 'Kê khai & Báo cáo',
    title: 'Lên tờ khai, báo cáo lỗ lãi & tạm tính số thuế',
    roleLabel: 'Kế toán viên phụ trách',
    timing: 'Trước ngày 20 tháng T+1',
    description:
      'Lập bảng cân đối phát sinh, kết quả kinh doanh tạm tính và xác định số thuế GTGT, TNCN, TNDN tạm nộp. Cập nhật đầy đủ vào mục Sổ thuế và gửi tóm tắt cho doanh nghiệp.',
    checklist: [
      'Kiểm tra không còn tài khoản treo, âm kho hoặc âm quỹ tiền mặt',
      'Ước tính chi phí hợp lý và số thuế GTGT, TNCN, TNDN tạm nộp',
      'Nhập số liệu tạm nộp vào phân hệ Sổ thuế của doanh nghiệp',
      'Gửi báo cáo nhanh doanh thu – chi phí – lợi nhuận dự kiến cho giám đốc',
    ],
    referenceUrl: '',
    notes: 'Cần hoàn thành bước 3 (lương) và bước 4 (ngân hàng) trước khi chốt lỗ lãi.',
  },
  {
    order: 7,
    phase: 'Kê khai & Báo cáo',
    title: 'Lập & nộp tờ khai GTGT/TNCN quý (T1, T4, T7, T10)',
    roleLabel: 'Kế toán viên & Kế toán trưởng duyệt',
    timing: 'Trước ngày 25 các tháng T1, T4, T7, T10 (đầu quý sau)',
    description:
      'Tổng hợp số liệu cả 3 tháng trong quý đối với doanh nghiệp khai thuế theo quý. Rà soát hóa đơn điều chỉnh/thay thế, trình duyệt nội bộ và nộp điện tử trước hạn luật định.',
    checklist: [
      'Gom đủ hóa đơn đầu vào – đầu ra và kiểm tra tờ khai điều chỉnh trong quý',
      'Khớp số liệu khấu trừ TNCN theo 3 bảng lương của quý',
      'Trình duyệt nội bộ và ký nộp điện tử lên hệ thống Thuế',
      'Lưu tờ khai XML/PDF và thông báo chấp nhận từ cơ quan thuế',
    ],
    referenceUrl: '',
    notes: 'Hạn nội bộ ngày 25 (trước hạn luật định 30/31) để kịp đối chiếu và nộp tiền thuế.',
  },
  {
    order: 8,
    phase: 'Nộp thuế & Lưu trữ',
    title: 'Theo dõi nộp ngân sách, chốt Sổ thuế & lưu trữ hồ sơ kỳ',
    roleLabel: 'Kế toán viên phụ trách',
    timing: 'Trước ngày cuối tháng T+1',
    description:
      'Lập giấy nộp tiền thuế (hoặc hướng dẫn khách tự nộp), xác nhận chứng từ nộp tiền thành công, cập nhật mục "Đã nộp" trong Sổ thuế và khóa sổ lưu trữ chứng từ điện tử.',
    checklist: [
      'Gửi giấy nộp tiền / mã nộp ngân sách cho đúng tiểu mục thuế',
      'Xác nhận tiền đã vào ngân sách và lưu giấy nộp tiền PDF',
      'Cập nhật số tiền và ngày nộp thực tế vào phân hệ Sổ thuế',
      'Đặt tên chuẩn và lưu trữ trọn bộ hồ sơ kỳ (sao kê, bảng lương, tờ khai, thông báo)',
    ],
    referenceUrl: '',
    notes: 'Đảm bảo mục Còn phải nộp trong Sổ thuế về 0 đồng trước khi đóng kỳ.',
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

export function computeTemplateDueDate(
  template: Pick<TaskTemplate, 'cycle' | 'dueMonthOffset' | 'dueDay' | 'activeMonths'>,
  periodKey: string
): string {
  if (template.cycle !== 'quarterly_only') {
    return computeDueDate(periodKey, template.dueMonthOffset, template.dueDay);
  }
  const { year, month } = parsePeriodKey(periodKey);
  const months = (
    template.activeMonths && template.activeMonths.length > 0
      ? template.activeMonths
      : QUARTERLY_ACTIVE_MONTHS
  )
    .slice()
    .sort((a, b) => a - b);

  if (months.includes(month)) {
    return computeDueDate(periodKey, template.dueMonthOffset, template.dueDay);
  }

  const nextInYear = months.find((m) => m > month);
  const targetPeriod =
    nextInYear !== undefined
      ? `${year}-${pad2(nextInYear)}`
      : `${year + 1}-${pad2(months[0] ?? 1)}`;
  return computeDueDate(targetPeriod, template.dueMonthOffset, template.dueDay);
}

export function getQuarterlySchedulePreview(
  activeMonths: number[],
  dueMonthOffset: number,
  dueDay: number,
  year = new Date().getFullYear()
): { dates: string[]; targetMonths: number[] } {
  const months = (activeMonths.length > 0 ? activeMonths : QUARTERLY_ACTIVE_MONTHS)
    .slice()
    .sort((a, b) => a - b);
  const dates: string[] = [];
  const targetMonths: number[] = [];
  for (const m of months) {
    const due = computeDueDate(`${year}-${pad2(m)}`, dueMonthOffset, dueDay);
    const [, mm, dd] = due.split('-');
    dates.push(`${dd}/${mm}`);
    targetMonths.push(Number(mm));
  }
  return { dates, targetMonths };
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
  const due = computeTemplateDueDate(template, periodKey);
  const [y, m, d] = due.split('-');
  if (template.cycle === 'quarterly_only') {
    const { month } = parsePeriodKey(periodKey);
    const months = (
      template.activeMonths?.length ? template.activeMonths : QUARTERLY_ACTIVE_MONTHS
    )
      .slice()
      .sort((a, b) => a - b);
    const isActive = months.includes(month);
    return isActive
      ? `${d}/${m}/${y} (theo quý · bật kỳ T${month})`
      : `K.ÁD kỳ T${month} · Hạn quý tới: ${d}/${m}/${y}`;
  }
  const offsetTag = template.dueMonthOffset === 0 ? 'tháng T' : 'tháng T+1';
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

export function getActualVsDueLabel(
  actualDate: string,
  dueDate: string,
  compact = false
): { text: string; cls: string } | null {
  if (!actualDate || !dueDate) return null;
  const actualMs = new Date(`${actualDate}T00:00:00`).getTime();
  const dueMs = new Date(`${dueDate}T00:00:00`).getTime();
  if (Number.isNaN(actualMs) || Number.isNaN(dueMs)) return null;
  const diffDays = Math.round((actualMs - dueMs) / (1000 * 60 * 60 * 24));
  if (diffDays < 0) {
    return {
      text: compact ? `Sớm ${Math.abs(diffDays)}n` : `Sớm ${Math.abs(diffDays)} ngày so với hạn`,
      cls: 'text-emerald-700',
    };
  }
  if (diffDays === 0) {
    return {
      text: compact ? 'Đúng hạn' : 'Hoàn thành đúng hạn',
      cls: 'text-emerald-700',
    };
  }
  return {
    text: compact ? `Trễ ${diffDays}n` : `Trễ ${diffDays} ngày so với hạn`,
    cls: 'text-red-600',
  };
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
