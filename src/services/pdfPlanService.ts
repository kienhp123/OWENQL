import { jsPDF } from 'jspdf';
import {
  AccountingTask,
  ClientCompany,
  Member,
  WeeklyPlan,
} from '../types';
import {
  formatDateVN,
  formatPeriodLabel,
  formatVND,
  formatWeekRange,
  getISOWeekStartDate,
  getTodayStr,
  isTaskOverdue,
  pad2,
} from '../utils/accounting';

export interface PdfKpiItem {
  label: string;
  value: string;
  sub?: string;
}

export interface PdfTextBlock {
  heading: string;
  accent?: 'blue' | 'slate' | 'amber';
  items: Array<{ label: string; text: string }>;
}

export interface PdfTableSection {
  heading: string;
  columns: Array<{ header: string; widthRatio: number; align?: 'left' | 'right' | 'center' }>;
  rows: string[][];
  emptyText?: string;
}

export interface WeeklyPlanPdfDocument {
  docTitle: string;
  subtitle: string;
  badgeText: string;
  generatedAtText: string;
  kpis: PdfKpiItem[];
  blocks: PdfTextBlock[];
  tables: PdfTableSection[];
}

function escapePdfHtml(value: unknown): string {
  return String(value ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

export function getWeekDateBounds(weekKey: string): { weekStart: string; weekEnd: string } {
  const start = getISOWeekStartDate(weekKey);
  const end = new Date(start);
  end.setUTCDate(start.getUTCDate() + 6);
  const fmt = (d: Date) =>
    `${d.getUTCFullYear()}-${pad2(d.getUTCMonth() + 1)}-${pad2(d.getUTCDate())}`;
  return { weekStart: fmt(start), weekEnd: fmt(end) };
}

export function slugifyFilenamePart(input: string): string {
  return input
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[đĐ]/g, 'd')
    .replace(/[^a-zA-Z0-9_-]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 40) || 'nhan-su';
}

export function buildGeneralPlanPdfDoc(params: {
  weekKey: string;
  periodKey: string;
  generalPlan?: WeeklyPlan | null;
  clients: ClientCompany[];
  members: Member[];
  tasks: AccountingTask[];
  workloadRows: Array<{
    member: Member;
    clientCount: number;
    openCount: number;
    weekDone: number;
    weekTotal: number;
    overdue: number;
    waiting: number;
    pct: number;
    personalPlan?: WeeklyPlan;
  }>;
  totalTaxRemaining: number;
  unpaidTaxCount: number;
}): WeeklyPlanPdfDocument {
  const today = getTodayStr();
  const { weekStart, weekEnd } = getWeekDateBounds(params.weekKey);
  const clientMap = new Map(params.clients.map((c) => [c.id, c]));
  const memberMap = new Map(params.members.map((m) => [m.id, m]));

  const applicable = params.tasks.filter((t) => t.status !== 'Không áp dụng');
  const weekTasks = applicable
    .filter((t) => Boolean(t.dueDate) && t.dueDate >= weekStart && t.dueDate <= weekEnd)
    .sort((a, b) => a.dueDate.localeCompare(b.dueDate) || a.stepOrder - b.stepOrder);
  const weekDone = weekTasks.filter((t) => t.status === 'Hoàn thành').length;
  const weekPct = weekTasks.length > 0 ? Math.round((weekDone / weekTasks.length) * 100) : 0;

  const openTasks = applicable.filter((t) => t.status !== 'Hoàn thành');
  const overdueTasks = openTasks
    .filter((t) => isTaskOverdue(t, today))
    .sort((a, b) => (a.dueDate || '9999').localeCompare(b.dueDate || '9999'));
  const waitingTasks = openTasks.filter(
    (t) => !isTaskOverdue(t, today) && (t.status === 'Chờ khách' || t.waitingCustomer)
  );

  const blocks: PdfTextBlock[] = [];
  if (
    params.generalPlan &&
    (params.generalPlan.focus?.trim() ||
      params.generalPlan.goals?.trim() ||
      params.generalPlan.blockers?.trim())
  ) {
    const items: Array<{ label: string; text: string }> = [];
    if (params.generalPlan.focus?.trim()) {
      items.push({ label: 'Trọng tâm điều phối', text: params.generalPlan.focus.trim() });
    }
    if (params.generalPlan.goals?.trim()) {
      items.push({ label: 'Mục tiêu tuần', text: params.generalPlan.goals.trim() });
    }
    if (params.generalPlan.blockers?.trim()) {
      items.push({ label: 'Rủi ro & lưu ý chung', text: params.generalPlan.blockers.trim() });
    }
    blocks.push({
      heading: 'CHỈ ĐẠO KẾ HOẠCH TUẦN CHUNG',
      accent: 'blue',
      items,
    });
  }

  const tables: PdfTableSection[] = [
    {
      heading: '1. Tải công việc & tiến độ theo nhân sự',
      columns: [
        { header: 'Nhân sự', widthRatio: 0.24 },
        { header: 'Số DN', widthRatio: 0.09, align: 'center' },
        { header: 'Đang mở', widthRatio: 0.1, align: 'center' },
        { header: 'Tiến độ tuần', widthRatio: 0.13, align: 'center' },
        { header: 'Quá hạn / Chờ', widthRatio: 0.13, align: 'center' },
        { header: 'Trọng tâm / Ghi chú tuần', widthRatio: 0.31 },
      ],
      rows: params.workloadRows.map((w) => [
        w.member.name,
        String(w.clientCount),
        String(w.openCount),
        `${w.weekDone}/${w.weekTotal} (${w.pct}%)`,
        `${w.overdue} QH / ${w.waiting} CK`,
        w.personalPlan?.focus?.trim() || w.personalPlan?.blockers?.trim() || '—',
      ]),
      emptyText: 'Chưa có nhân sự kế toán nào.',
    },
    {
      heading: `2. Đầu việc đến hạn trong tuần (${weekTasks.length})`,
      columns: [
        { header: 'Hạn chót', widthRatio: 0.13 },
        { header: 'Doanh nghiệp', widthRatio: 0.26 },
        { header: 'Đầu việc', widthRatio: 0.29 },
        { header: 'Phụ trách', widthRatio: 0.16 },
        { header: 'Trạng thái', widthRatio: 0.16 },
      ],
      rows: weekTasks.slice(0, 28).map((t) => [
        formatDateVN(t.dueDate),
        clientMap.get(t.clientId)?.name || 'Doanh nghiệp',
        `B${t.stepOrder}. ${t.title}`,
        memberMap.get(t.assigneeId)?.name || 'Chưa giao',
        t.status,
      ]),
      emptyText: 'Không có đầu việc nào có hạn trong tuần này.',
    },
    {
      heading: `3. Rủi ro cần đôn đốc (${overdueTasks.length} quá hạn · ${waitingTasks.length} chờ khách)`,
      columns: [
        { header: 'Loại', widthRatio: 0.12 },
        { header: 'Doanh nghiệp', widthRatio: 0.27 },
        { header: 'Đầu việc', widthRatio: 0.29 },
        { header: 'Phụ trách', widthRatio: 0.17 },
        { header: 'Hạn chót', widthRatio: 0.15 },
      ],
      rows: overdueTasks
        .concat(waitingTasks)
        .slice(0, 25)
        .map((t) => [
          isTaskOverdue(t, today) ? 'Quá hạn' : 'Chờ khách',
          clientMap.get(t.clientId)?.name || 'Doanh nghiệp',
          `B${t.stepOrder}. ${t.title}`,
          memberMap.get(t.assigneeId)?.name || 'Chưa giao',
          formatDateVN(t.dueDate),
        ]),
      emptyText: 'Không có đầu việc quá hạn hoặc chờ khách.',
    },
  ];

  return {
    docTitle: `KẾ HOẠCH TUẦN CHUNG — ${params.weekKey}`,
    subtitle: `${formatWeekRange(params.weekKey)} · Thuế ${formatPeriodLabel(params.periodKey)}`,
    badgeText: 'OWEN Ltd. · Điều hành toàn phòng',
    generatedAtText: `Xuất lúc ${new Date().toLocaleString('vi-VN')}`,
    kpis: [
      { label: 'Tiến độ việc tuần', value: `${weekPct}%`, sub: `${weekDone}/${weekTasks.length} việc xong` },
      { label: 'Đầu việc đang mở', value: String(openTasks.length), sub: `${params.clients.filter((c) => c.status === 'active').length} DN hoạt động` },
      { label: 'Quá hạn / Chờ khách', value: `${overdueTasks.length} / ${waitingTasks.length}`, sub: 'Cần đôn đốc xử lý' },
      { label: `Thuế chưa nộp (${params.periodKey})`, value: formatVND(params.totalTaxRemaining), sub: `${params.unpaidTaxCount} DN còn nộp` },
    ],
    blocks,
    tables,
  };
}

export function buildPersonalPlanPdfDoc(params: {
  weekKey: string;
  periodKey: string;
  memberName: string;
  memberPosition?: string;
  memberEmail: string;
  generalPlan?: WeeklyPlan | null;
  personalPlan?: WeeklyPlan | null;
  clients: ClientCompany[];
  tasks: AccountingTask[];
}): WeeklyPlanPdfDocument {
  const today = getTodayStr();
  const { weekStart, weekEnd } = getWeekDateBounds(params.weekKey);
  const clientMap = new Map(params.clients.map((c) => [c.id, c]));

  const applicable = params.tasks.filter((t) => t.status !== 'Không áp dụng');
  const open = applicable.filter((t) => t.status !== 'Hoàn thành');
  const overdue = open
    .filter((t) => isTaskOverdue(t, today))
    .sort((a, b) => (a.dueDate || '9999').localeCompare(b.dueDate || '9999'));
  const weekTasks = applicable
    .filter((t) => Boolean(t.dueDate) && t.dueDate >= weekStart && t.dueDate <= weekEnd)
    .sort((a, b) => a.dueDate.localeCompare(b.dueDate) || a.stepOrder - b.stepOrder);
  const weekDone = weekTasks.filter((t) => t.status === 'Hoàn thành').length;
  const doneInWeekCount = applicable.filter(
    (t) =>
      t.status === 'Hoàn thành' &&
      Boolean(t.completedAt) &&
      t.completedAt >= weekStart &&
      t.completedAt <= weekEnd
  ).length;
  const waitingCount = open.filter(
    (t) => t.status === 'Chờ khách' || t.waitingCustomer
  ).length;

  const focusQueue = overdue
    .concat(
      open.filter(
        (t) =>
          !isTaskOverdue(t, today) &&
          ((Boolean(t.dueDate) && t.dueDate >= weekStart && t.dueDate <= weekEnd) ||
            t.status === 'Đang thực hiện')
      )
    )
    .filter((t, idx, arr) => arr.findIndex((x) => x.id === t.id) === idx);

  const blocks: PdfTextBlock[] = [];
  if (
    params.generalPlan &&
    (params.generalPlan.focus?.trim() ||
      params.generalPlan.goals?.trim() ||
      params.generalPlan.blockers?.trim())
  ) {
    const items: Array<{ label: string; text: string }> = [];
    if (params.generalPlan.focus?.trim()) {
      items.push({ label: 'Trọng tâm chung', text: params.generalPlan.focus.trim() });
    }
    if (params.generalPlan.goals?.trim()) {
      items.push({ label: 'Mục tiêu chung', text: params.generalPlan.goals.trim() });
    }
    if (params.generalPlan.blockers?.trim()) {
      items.push({ label: 'Lưu ý từ quản lý', text: params.generalPlan.blockers.trim() });
    }
    blocks.push({ heading: 'CHỈ ĐẠO CHUNG TUẦN NÀY', accent: 'blue', items });
  }

  if (
    params.personalPlan &&
    (params.personalPlan.focus?.trim() ||
      params.personalPlan.goals?.trim() ||
      params.personalPlan.blockers?.trim())
  ) {
    const items: Array<{ label: string; text: string }> = [];
    if (params.personalPlan.focus?.trim()) {
      items.push({ label: 'Trọng tâm tuần cá nhân', text: params.personalPlan.focus.trim() });
    }
    if (params.personalPlan.goals?.trim()) {
      items.push({ label: 'Mục tiêu cam kết hoàn thành', text: params.personalPlan.goals.trim() });
    }
    if (params.personalPlan.blockers?.trim()) {
      items.push({ label: 'Vướng mắc / cần hỗ trợ', text: params.personalPlan.blockers.trim() });
    }
    blocks.push({ heading: 'KẾ HOẠCH TUẦN CÁ NHÂN', accent: 'slate', items });
  } else {
    blocks.push({
      heading: 'KẾ HOẠCH TUẦN CÁ NHÂN',
      accent: 'slate',
      items: [{ label: 'Ghi chú', text: 'Chưa ghi trọng tâm/mục tiêu cho tuần này.' }],
    });
  }

  const tables: PdfTableSection[] = [
    {
      heading: `1. Danh sách công việc ưu tiên tuần (${focusQueue.length})`,
      columns: [
        { header: 'Doanh nghiệp', widthRatio: 0.28 },
        { header: 'Đầu việc', widthRatio: 0.34 },
        { header: 'Kỳ', widthRatio: 0.1, align: 'center' },
        { header: 'Hạn chót', widthRatio: 0.13, align: 'center' },
        { header: 'Trạng thái', widthRatio: 0.15 },
      ],
      rows: focusQueue.slice(0, 32).map((t) => [
        clientMap.get(t.clientId)?.name || 'Doanh nghiệp',
        `B${t.stepOrder}. ${t.title}`,
        t.periodKey,
        isTaskOverdue(t, today) ? `${formatDateVN(t.dueDate)} (!)` : formatDateVN(t.dueDate),
        t.status,
      ]),
      emptyText: 'Không có đầu việc quá hạn hoặc đến hạn trong tuần này.',
    },
    {
      heading: `2. Việc đến hạn trong tuần (${weekTasks.length})`,
      columns: [
        { header: 'Hạn chót', widthRatio: 0.14, align: 'center' },
        { header: 'Doanh nghiệp', widthRatio: 0.28 },
        { header: 'Đầu việc', widthRatio: 0.32 },
        { header: 'HT thực tế', widthRatio: 0.12, align: 'center' },
        { header: 'Trạng thái', widthRatio: 0.14 },
      ],
      rows: weekTasks.slice(0, 25).map((t) => [
        formatDateVN(t.dueDate),
        clientMap.get(t.clientId)?.name || 'Doanh nghiệp',
        `B${t.stepOrder}. ${t.title}`,
        t.completedAt ? formatDateVN(t.completedAt) : '—',
        t.status,
      ]),
      emptyText: 'Không có công việc nào có hạn trong tuần này.',
    },
  ];

  return {
    docTitle: `KẾ HOẠCH TUẦN CÁ NHÂN — ${params.weekKey}`,
    subtitle: `${params.memberName}${params.memberPosition ? ` · ${params.memberPosition}` : ''} · ${formatWeekRange(params.weekKey)}`,
    badgeText: `OWEN Ltd. · ${params.memberEmail}`,
    generatedAtText: `Kỳ ${formatPeriodLabel(params.periodKey)} · Xuất lúc ${new Date().toLocaleString('vi-VN')}`,
    kpis: [
      { label: 'Quá hạn cần xử lý', value: String(overdue.length), sub: 'Ưu tiên cao nhất' },
      { label: 'Hạn trong tuần', value: `${weekDone}/${weekTasks.length}`, sub: 'Xong / Tổng tuần' },
      { label: 'Xong trong tuần', value: String(doneInWeekCount), sub: 'Theo ngày HT thực tế' },
      { label: 'Tổng việc đang mở', value: String(open.length), sub: `${waitingCount} đang chờ khách` },
    ],
    blocks,
    tables,
  };
}

export function buildWeeklyPlanPdfHtml(docData: WeeklyPlanPdfDocument): string {
  const kpiCells = docData.kpis
    .map(
      (k) => `
      <td style="width:${Math.floor(100 / Math.max(1, docData.kpis.length))}%;padding:10px 12px;border:1px solid #e2e8f0;background:#f8fafc;vertical-align:top;">
        <div style="font-size:10px;color:#64748b;font-weight:600;text-transform:uppercase;">${escapePdfHtml(k.label)}</div>
        <div style="font-size:16px;font-weight:700;color:#0f172a;margin-top:4px;">${escapePdfHtml(k.value)}</div>
        ${k.sub ? `<div style="font-size:10px;color:#64748b;margin-top:2px;">${escapePdfHtml(k.sub)}</div>` : ''}
      </td>`
    )
    .join('');

  const blocksHtml = docData.blocks
    .map((b) => {
      const borderColor = b.accent === 'blue' ? '#1d4ed8' : b.accent === 'amber' ? '#b45309' : '#334155';
      const bg = b.accent === 'blue' ? '#eff6ff' : b.accent === 'amber' ? '#fffbeb' : '#f8fafc';
      const rows = b.items
        .map(
          (it) =>
            `<div style="margin-top:5px;font-size:11.5px;line-height:1.45;color:#1e293b;"><strong>${escapePdfHtml(it.label)}:</strong> ${escapePdfHtml(it.text).replace(/\n/g, '<br/>')}</div>`
        )
        .join('');
      return `
        <div style="margin-top:14px;border:1px solid #cbd5e1;border-left:4px solid ${borderColor};background:${bg};border-radius:6px;padding:10px 12px;page-break-inside:avoid;">
          <div style="font-size:11px;font-weight:700;color:${borderColor};letter-spacing:0.3px;">${escapePdfHtml(b.heading)}</div>
          ${rows}
        </div>`;
    })
    .join('');

  const tablesHtml = docData.tables
    .map((tbl) => {
      const ths = tbl.columns
        .map(
          (c) =>
            `<th style="width:${Math.round(c.widthRatio * 100)}%;text-align:${c.align || 'left'};padding:7px 8px;background:#f1f5f9;border-bottom:1.5px solid #cbd5e1;font-size:10.5px;color:#334155;font-weight:700;">${escapePdfHtml(c.header)}</th>`
        )
        .join('');
      const bodyRows =
        tbl.rows.length === 0
          ? `<tr><td colspan="${tbl.columns.length}" style="padding:12px 8px;text-align:center;font-size:11px;color:#64748b;border-bottom:1px solid #e2e8f0;">${escapePdfHtml(tbl.emptyText || 'Không có dữ liệu.')}</td></tr>`
          : tbl.rows
              .map(
                (r, rIdx) =>
                  `<tr style="background:${rIdx % 2 === 1 ? '#f8fafc' : '#ffffff'};page-break-inside:avoid;">${r
                    .map((cell, cIdx) => {
                      const align = tbl.columns[cIdx]?.align || 'left';
                      return `<td style="text-align:${align};padding:6px 8px;border-bottom:1px solid #e2e8f0;font-size:10.8px;color:#0f172a;vertical-align:top;">${escapePdfHtml(cell)}</td>`;
                    })
                    .join('')}</tr>`
              )
              .join('');
      return `
        <div style="margin-top:16px;">
          <div style="font-size:12.5px;font-weight:700;color:#0f172a;margin-bottom:6px;">${escapePdfHtml(tbl.heading)}</div>
          <table style="width:100%;border-collapse:collapse;border:1px solid #cbd5e1;">
            <thead><tr>${ths}</tr></thead>
            <tbody>${bodyRows}</tbody>
          </table>
        </div>`;
    })
    .join('');

  return `<!DOCTYPE html>
<html lang="vi">
<head>
  <meta charset="UTF-8" />
  <style>
    @page { size: A4; margin: 13mm 12mm; }
    body { font-family: 'DejaVu Sans', 'Liberation Sans', Arial, sans-serif; color: #0f172a; margin: 0; padding: 0; font-size: 11.5px; }
  </style>
</head>
<body>
  <div style="background:#0f172a;color:#ffffff;padding:14px 16px;border-radius:6px;">
    <div style="font-size:10px;color:#93c5fd;font-weight:600;letter-spacing:0.4px;">${escapePdfHtml(docData.badgeText)}</div>
    <div style="font-size:17px;font-weight:700;margin-top:3px;">${escapePdfHtml(docData.docTitle)}</div>
    <div style="font-size:11.5px;color:#e2e8f0;margin-top:3px;">${escapePdfHtml(docData.subtitle)}</div>
    <div style="font-size:9.5px;color:#94a3b8;margin-top:4px;">${escapePdfHtml(docData.generatedAtText)}</div>
  </div>
  <table style="width:100%;border-collapse:collapse;margin-top:12px;">
    <tr>${kpiCells}</tr>
  </table>
  ${blocksHtml}
  ${tablesHtml}
</body>
</html>`;
}

// ---------------------------------------------------------------------------
// Client-side Multi-page A4 Canvas -> jsPDF Renderer (100% Vietnamese Unicode)
// ---------------------------------------------------------------------------
const PAGE_W = 1240; // ~150 DPI A4 width (210mm)
const PAGE_H = 1754; // ~150 DPI A4 height (297mm)
const MARGIN_X = 64;
const MARGIN_TOP = 56;
const MARGIN_BOTTOM = 68;
const CONTENT_W = PAGE_W - MARGIN_X * 2;
const FONT_FAMILY =
  '"Inter", "Segoe UI", "Roboto", -apple-system, BlinkMacSystemFont, Arial, sans-serif';

function wrapText(
  ctx: CanvasRenderingContext2D,
  text: string,
  maxWidth: number
): string[] {
  const clean = String(text ?? '').trim();
  if (!clean) return [''];
  const paragraphs = clean.split(/\r?\n/);
  const lines: string[] = [];

  for (const para of paragraphs) {
    if (!para.trim()) {
      lines.push('');
      continue;
    }
    const words = para.split(/\s+/);
    let current = '';
    for (const word of words) {
      const candidate = current ? `${current} ${word}` : word;
      if (ctx.measureText(candidate).width <= maxWidth) {
        current = candidate;
      } else {
        if (current) lines.push(current);
        // Break overly long single token if needed
        if (ctx.measureText(word).width > maxWidth) {
          let chunk = '';
          for (const ch of word) {
            if (ctx.measureText(chunk + ch).width > maxWidth && chunk) {
              lines.push(chunk);
              chunk = ch;
            } else {
              chunk += ch;
            }
          }
          current = chunk;
        } else {
          current = word;
        }
      }
    }
    if (current) lines.push(current);
  }
  return lines.length > 0 ? lines : [''];
}

export function downloadWeeklyPlanPdf(
  docData: WeeklyPlanPdfDocument,
  filename: string
): void {
  const canvases: HTMLCanvasElement[] = [];

  const createPage = () => {
    const canvas = document.createElement('canvas');
    canvas.width = PAGE_W;
    canvas.height = PAGE_H;
    const ctx = canvas.getContext('2d');
    if (!ctx) throw new Error('Trình duyệt không hỗ trợ tạo file PDF.');
    ctx.fillStyle = '#ffffff';
    ctx.fillRect(0, 0, PAGE_W, PAGE_H);
    canvases.push(canvas);
    return ctx;
  };

  let ctx = createPage();
  let y = MARGIN_TOP;

  const ensureSpace = (neededHeight: number) => {
    if (y + neededHeight > PAGE_H - MARGIN_BOTTOM) {
      ctx = createPage();
      y = MARGIN_TOP;
      return true;
    }
    return false;
  };

  // Header Banner
  const bannerH = 148;
  ctx.fillStyle = '#0f172a';
  ctx.fillRect(MARGIN_X, y, CONTENT_W, bannerH);

  ctx.fillStyle = '#93c5fd';
  ctx.font = `600 18px ${FONT_FAMILY}`;
  ctx.fillText(docData.badgeText, MARGIN_X + 24, y + 34);

  ctx.fillStyle = '#ffffff';
  ctx.font = `700 30px ${FONT_FAMILY}`;
  ctx.fillText(docData.docTitle, MARGIN_X + 24, y + 72);

  ctx.fillStyle = '#e2e8f0';
  ctx.font = `400 19px ${FONT_FAMILY}`;
  ctx.fillText(docData.subtitle, MARGIN_X + 24, y + 104);

  ctx.fillStyle = '#94a3b8';
  ctx.font = `400 15px ${FONT_FAMILY}`;
  ctx.fillText(docData.generatedAtText, MARGIN_X + 24, y + 130);

  y += bannerH + 22;

  // KPI Strip
  if (docData.kpis.length > 0) {
    const kpiCount = docData.kpis.length;
    const gap = 12;
    const cardW = (CONTENT_W - gap * (kpiCount - 1)) / kpiCount;
    const cardH = 98;
    ensureSpace(cardH + 20);

    docData.kpis.forEach((kpi, idx) => {
      const kx = MARGIN_X + idx * (cardW + gap);
      ctx.fillStyle = '#f8fafc';
      ctx.fillRect(kx, y, cardW, cardH);
      ctx.strokeStyle = '#cbd5e1';
      ctx.lineWidth = 1.5;
      ctx.strokeRect(kx, y, cardW, cardH);

      ctx.fillStyle = '#64748b';
      ctx.font = `600 15px ${FONT_FAMILY}`;
      ctx.fillText(wrapText(ctx, kpi.label, cardW - 24)[0], kx + 12, y + 26);

      ctx.fillStyle = '#0f172a';
      ctx.font = `700 26px ${FONT_FAMILY}`;
      ctx.fillText(wrapText(ctx, kpi.value, cardW - 24)[0], kx + 12, y + 60);

      if (kpi.sub) {
        ctx.fillStyle = '#64748b';
        ctx.font = `400 14px ${FONT_FAMILY}`;
        ctx.fillText(wrapText(ctx, kpi.sub, cardW - 24)[0], kx + 12, y + 84);
      }
    });

    y += cardH + 24;
  }

  // Callout Text Blocks
  for (const block of docData.blocks) {
    ctx.font = `400 18px ${FONT_FAMILY}`;
    const wrappedItems = block.items.map((it) => ({
      label: `${it.label}: `,
      lines: wrapText(ctx, `${it.label}: ${it.text}`, CONTENT_W - 44),
    }));
    const totalLines = wrappedItems.reduce((sum, it) => sum + it.lines.length, 0);
    const boxH = 52 + totalLines * 26 + wrappedItems.length * 6;
    ensureSpace(boxH + 18);

    const accent =
      block.accent === 'blue' ? '#1d4ed8' : block.accent === 'amber' ? '#b45309' : '#334155';
    const bg =
      block.accent === 'blue' ? '#eff6ff' : block.accent === 'amber' ? '#fffbeb' : '#f8fafc';

    ctx.fillStyle = bg;
    ctx.fillRect(MARGIN_X, y, CONTENT_W, boxH);
    ctx.strokeStyle = '#cbd5e1';
    ctx.lineWidth = 1.5;
    ctx.strokeRect(MARGIN_X, y, CONTENT_W, boxH);
    ctx.fillStyle = accent;
    ctx.fillRect(MARGIN_X, y, 6, boxH);

    ctx.fillStyle = accent;
    ctx.font = `700 17px ${FONT_FAMILY}`;
    ctx.fillText(block.heading, MARGIN_X + 20, y + 30);

    let ly = y + 58;
    ctx.fillStyle = '#1e293b';
    ctx.font = `400 18px ${FONT_FAMILY}`;
    for (const item of wrappedItems) {
      for (const line of item.lines) {
        ctx.fillText(line, MARGIN_X + 20, ly);
        ly += 26;
      }
      ly += 6;
    }

    y += boxH + 22;
  }

  // Tables
  for (const tbl of docData.tables) {
    const colWidths = tbl.columns.map((c) => c.widthRatio * CONTENT_W);
    const drawTableHeader = () => {
      const hdrH = 40;
      ctx.fillStyle = '#f1f5f9';
      ctx.fillRect(MARGIN_X, y, CONTENT_W, hdrH);
      ctx.strokeStyle = '#cbd5e1';
      ctx.lineWidth = 1.5;
      ctx.strokeRect(MARGIN_X, y, CONTENT_W, hdrH);

      ctx.fillStyle = '#334155';
      ctx.font = `700 16px ${FONT_FAMILY}`;
      let cx = MARGIN_X;
      tbl.columns.forEach((col, i) => {
        const cw = colWidths[i];
        const pad = 10;
        const label = wrapText(ctx, col.header, cw - pad * 2)[0];
        if (col.align === 'center') {
          const tw = ctx.measureText(label).width;
          ctx.fillText(label, cx + Math.max(pad, (cw - tw) / 2), y + 26);
        } else if (col.align === 'right') {
          const tw = ctx.measureText(label).width;
          ctx.fillText(label, cx + cw - pad - tw, y + 26);
        } else {
          ctx.fillText(label, cx + pad, y + 26);
        }
        cx += cw;
      });
      y += hdrH;
    };

    ensureSpace(100);
    ctx.fillStyle = '#0f172a';
    ctx.font = `700 20px ${FONT_FAMILY}`;
    ctx.fillText(tbl.heading, MARGIN_X, y + 22);
    y += 34;

    drawTableHeader();

    if (tbl.rows.length === 0) {
      const emptyH = 46;
      ensureSpace(emptyH);
      ctx.fillStyle = '#ffffff';
      ctx.fillRect(MARGIN_X, y, CONTENT_W, emptyH);
      ctx.strokeStyle = '#e2e8f0';
      ctx.strokeRect(MARGIN_X, y, CONTENT_W, emptyH);
      ctx.fillStyle = '#64748b';
      ctx.font = `400 17px ${FONT_FAMILY}`;
      ctx.fillText(tbl.emptyText || 'Không có dữ liệu.', MARGIN_X + 14, y + 29);
      y += emptyH + 24;
      continue;
    }

    tbl.rows.forEach((row, rIdx) => {
      ctx.font = `400 16px ${FONT_FAMILY}`;
      const cellWrapped = row.map((cell, cIdx) =>
        wrapText(ctx, cell, Math.max(40, colWidths[cIdx] - 20))
      );
      const maxLines = Math.max(1, ...cellWrapped.map((l) => l.length));
      const rowH = 18 + maxLines * 22;

      if (ensureSpace(rowH)) {
        drawTableHeader();
      }

      ctx.fillStyle = rIdx % 2 === 1 ? '#f8fafc' : '#ffffff';
      ctx.fillRect(MARGIN_X, y, CONTENT_W, rowH);
      ctx.strokeStyle = '#e2e8f0';
      ctx.lineWidth = 1;
      ctx.strokeRect(MARGIN_X, y, CONTENT_W, rowH);

      let cx = MARGIN_X;
      ctx.fillStyle = '#0f172a';
      ctx.font = `400 16px ${FONT_FAMILY}`;
      cellWrapped.forEach((lines, cIdx) => {
        const cw = colWidths[cIdx];
        const align = tbl.columns[cIdx]?.align || 'left';
        const pad = 10;
        lines.forEach((ln, lIdx) => {
          const ly = y + 24 + lIdx * 22;
          if (align === 'center') {
            const tw = ctx.measureText(ln).width;
            ctx.fillText(ln, cx + Math.max(pad, (cw - tw) / 2), ly);
          } else if (align === 'right') {
            const tw = ctx.measureText(ln).width;
            ctx.fillText(ln, cx + cw - pad - tw, ly);
          } else {
            ctx.fillText(ln, cx + pad, ly);
          }
        });
        cx += cw;
      });

      y += rowH;
    });

    y += 26;
  }

  // Footer with page numbering
  const totalPages = canvases.length;
  canvases.forEach((canvas, idx) => {
    const fCtx = canvas.getContext('2d');
    if (!fCtx) return;
    fCtx.fillStyle = '#94a3b8';
    fCtx.font = `400 15px ${FONT_FAMILY}`;
    fCtx.fillText(
      'OWEN Ltd. · Quản lý Khách hàng & Thuế',
      MARGIN_X,
      PAGE_H - 28
    );
    const pgLabel = `Trang ${idx + 1}/${totalPages}`;
    const pgW = fCtx.measureText(pgLabel).width;
    fCtx.fillText(pgLabel, PAGE_W - MARGIN_X - pgW, PAGE_H - 28);
  });

  const pdf = new jsPDF({
    orientation: 'portrait',
    unit: 'mm',
    format: 'a4',
    compress: true,
  });

  canvases.forEach((canvas, idx) => {
    if (idx > 0) pdf.addPage();
    const imgData = canvas.toDataURL('image/jpeg', 0.92);
    pdf.addImage(imgData, 'JPEG', 0, 0, 210, 297, undefined, 'FAST');
  });

  const safeName = filename.toLowerCase().endsWith('.pdf') ? filename : `${filename}.pdf`;
  pdf.save(safeName);
}
