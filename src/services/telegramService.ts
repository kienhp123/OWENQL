import {
  AccountingTask,
  AuthUser,
  ClientCompany,
  Member,
  TaskStatus,
  TelegramSettings,
} from '../types';

export const DEFAULT_TELEGRAM_SETTINGS: TelegramSettings = {
  id: 'telegram',
  enabled: false,
  webhookUrl: '',
  adminChatIds: '',
  webhookSecret: '',
  notifyAdminOnAllChanges: true,
  notifyMemberOnAssign: true,
  updatedBy: '',
  updatedByName: '',
  updatedAt: '',
};

export const GAS_SAMPLE_CODE = `// Dán toàn bộ mã này vào Google Apps Script (Code.gs)
// Vào Cài đặt dự án (Project Settings) -> Thuộc tính tập lệnh (Script Properties), thêm:
//   1. BOT_TOKEN       = Token bot từ @BotFather (VD: 123456:ABC-DEF...)
//   2. WEBHOOK_SECRET  = Chuỗi bí mật tự đặt (khớp với ô Mã bí mật trong app, có thể bỏ trống)

function doGet() {
  return ContentService
    .createTextOutput(JSON.stringify({ ok: true, service: 'OWEN Telegram Relay' }))
    .setMimeType(ContentService.MimeType.JSON);
}

function doPost(e) {
  try {
    var props = PropertiesService.getScriptProperties();
    var botToken = (props.getProperty('BOT_TOKEN') || '').trim();
    var expectedSecret = (props.getProperty('WEBHOOK_SECRET') || '').trim();

    if (!botToken) {
      return jsonOut({ ok: false, error: 'Missing BOT_TOKEN in Script Properties' });
    }

    var raw = (e && e.postData && e.postData.contents) ? e.postData.contents : '{}';
    var payload = JSON.parse(raw);

    if (expectedSecret && String(payload.secret || '').trim() !== expectedSecret) {
      return jsonOut({ ok: false, error: 'Invalid webhook secret' });
    }

    var messages = Array.isArray(payload.messages) ? payload.messages : [];
    var sent = 0;

    for (var i = 0; i < messages.length; i++) {
      var item = messages[i];
      var chatId = String((item && item.chatId) || '').trim();
      var text = String((item && item.text) || '').trim();
      if (!chatId || !text) continue;

      var url = 'https://api.telegram.org/bot' + encodeURIComponent(botToken) + '/sendMessage';
      var res = UrlFetchApp.fetch(url, {
        method: 'post',
        contentType: 'application/json',
        muteHttpExceptions: true,
        payload: JSON.stringify({
          chat_id: chatId,
          text: text,
          parse_mode: 'HTML',
          disable_web_page_preview: true,
        }),
      });

      if (res.getResponseCode() >= 200 && res.getResponseCode() < 300) {
        sent++;
      }
    }

    return jsonOut({ ok: true, sent: sent });
  } catch (err) {
    return jsonOut({ ok: false, error: String(err) });
  }
}

function jsonOut(obj) {
  return ContentService
    .createTextOutput(JSON.stringify(obj))
    .setMimeType(ContentService.MimeType.JSON);
}`;

export interface TelegramMessagePayload {
  chatId: string;
  text: string;
}

function escapeHtml(value: unknown): string {
  return String(value ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

export function parseAdminChatIds(raw: string): string[] {
  const parts = String(raw || '')
    .split(/[\s,;]+/)
    .map((s) => s.trim())
    .filter((s) => /^-?\d{1,38}$/.test(s));
  return Array.from(new Set(parts));
}

export function isValidTelegramChatIdInput(raw: string): boolean {
  const trimmed = raw.trim();
  return trimmed === '' || /^-?\d{1,38}$/.test(trimmed);
}

export async function postToTelegramRelay(
  webhookUrl: string,
  webhookSecret: string,
  messages: TelegramMessagePayload[]
): Promise<void> {
  const cleanUrl = webhookUrl.trim();
  if (!/^https:\/\/[^\s]+$/i.test(cleanUrl) || messages.length === 0) return;

  const controller = new AbortController();
  const timer = window.setTimeout(() => controller.abort(), 9000);
  try {
    // Use text/plain + no-cors so Google Apps Script Web App accepts browser POSTs
    // from GitHub Pages without failing CORS OPTIONS preflight.
    await fetch(cleanUrl, {
      method: 'POST',
      mode: 'no-cors',
      headers: {
        'Content-Type': 'text/plain;charset=utf-8',
      },
      body: JSON.stringify({
        secret: webhookSecret.trim(),
        messages: messages.slice(0, 30),
      }),
      signal: controller.signal,
    });
  } finally {
    window.clearTimeout(timer);
  }
}

export async function sendTelegramTest(
  settings: Pick<TelegramSettings, 'webhookUrl' | 'adminChatIds' | 'webhookSecret'>,
  actor: AuthUser
): Promise<{ sentTargets: number }> {
  const cleanUrl = settings.webhookUrl.trim();
  if (!/^https:\/\/[^\s]+$/i.test(cleanUrl)) {
    throw new Error('Webhook URL phải bắt đầu bằng https://');
  }
  const chatIds = parseAdminChatIds(settings.adminChatIds);
  if (chatIds.length === 0) {
    throw new Error('Vui lòng nhập ít nhất 1 Telegram Chat ID hợp lệ cho Admin (dãy số).');
  }
  const text = [
    `🔔 <b>[KIỂM TRA KẾT NỐI TELEGRAM]</b>`,
    `• Hệ thống: <b>OWEN Ltd. — Quản lý Khách hàng &amp; Thuế</b>`,
    `• Người gửi thử: ${escapeHtml(actor.name)} (${escapeHtml(actor.email)})`,
    `• Thời gian: ${escapeHtml(new Date().toLocaleString('vi-VN'))}`,
    `✅ Kết nối Google Apps Script → Telegram hoạt động bình thường.`,
  ].join('\n');

  await postToTelegramRelay(
    cleanUrl,
    settings.webhookSecret || '',
    chatIds.map((chatId) => ({ chatId, text }))
  );

  return { sentTargets: chatIds.length };
}

function formatLines(lines: Array<string | null | undefined | false>): string {
  return lines.filter((line): line is string => Boolean(line)).join('\n');
}

export function dispatchAdminChangeNotification(
  settings: TelegramSettings | null,
  actor: AuthUser,
  options: {
    title: string;
    details?: string[];
  }
): void {
  if (!settings || !settings.enabled || !settings.notifyAdminOnAllChanges) return;
  if (!/^https:\/\/[^\s]+$/i.test(settings.webhookUrl.trim())) return;

  const adminIds = parseAdminChatIds(settings.adminChatIds);
  if (adminIds.length === 0) return;

  const text = formatLines([
    `📌 <b>${escapeHtml(options.title)}</b>`,
    ...(options.details || []),
    `• Người thao tác: <b>${escapeHtml(actor.name)}</b>`,
  ]);

  void postToTelegramRelay(
    settings.webhookUrl,
    settings.webhookSecret,
    adminIds.map((chatId) => ({ chatId, text }))
  ).catch(() => {
    // Non-blocking fire-and-forget notification
  });
}

export function dispatchTaskEventNotifications(
  settings: TelegramSettings | null,
  actor: AuthUser,
  params: {
    kind: 'created' | 'updated' | 'status' | 'completed_date' | 'deleted';
    clientName: string;
    periodKey: string;
    stepOrder: number;
    taskTitle: string;
    status: TaskStatus;
    dueDate?: string;
    completedAt?: string;
    assignee?: Member | null;
    previousAssigneeId?: string;
    newAssigneeId?: string;
  }
): void {
  if (!settings || !settings.enabled) return;
  if (!/^https:\/\/[^\s]+$/i.test(settings.webhookUrl.trim())) return;

  const messages: TelegramMessagePayload[] = [];
  const adminIds = settings.notifyAdminOnAllChanges
    ? parseAdminChatIds(settings.adminChatIds)
    : [];

  let adminHeadline = 'Cập nhật công việc';
  if (params.kind === 'created') adminHeadline = 'Thêm công việc mới';
  else if (params.kind === 'deleted') adminHeadline = 'Xóa công việc';
  else if (params.kind === 'status') adminHeadline = `Đổi trạng thái → ${params.status}`;
  else if (params.kind === 'completed_date') adminHeadline = 'Cập nhật ngày hoàn thành thực tế';

  const adminText = formatLines([
    `📌 <b>${escapeHtml(adminHeadline)}</b>`,
    `• Doanh nghiệp: <b>${escapeHtml(params.clientName)}</b>`,
    `• Đầu việc: Bước ${params.stepOrder} — ${escapeHtml(params.taskTitle)}`,
    `• Kỳ: <code>${escapeHtml(params.periodKey)}</code> · Trạng thái: <b>${escapeHtml(params.status)}</b>`,
    params.dueDate ? `• Hạn chót: <code>${escapeHtml(params.dueDate)}</code>` : false,
    params.completedAt ? `• HT thực tế: <code>${escapeHtml(params.completedAt)}</code>` : false,
    params.assignee ? `• Phụ trách: ${escapeHtml(params.assignee.name)}` : false,
    `• Người thao tác: <b>${escapeHtml(actor.name)}</b>`,
  ]);

  for (const chatId of adminIds) {
    messages.push({ chatId, text: adminText });
  }

  const isNewlyAssigned =
    params.kind === 'created' ||
    (params.kind === 'updated' &&
      Boolean(params.newAssigneeId) &&
      params.newAssigneeId !== params.previousAssigneeId);

  const memberChatId = (params.assignee?.telegramChatId || '').trim();
  if (
    settings.notifyMemberOnAssign &&
    isNewlyAssigned &&
    /^-?\d{1,38}$/.test(memberChatId)
  ) {
    const memberText = formatLines([
      `📋 <b>[VIỆC ĐƯỢC GIAO] ${escapeHtml(params.clientName)}</b>`,
      `• Đầu việc: Bước ${params.stepOrder} — <b>${escapeHtml(params.taskTitle)}</b>`,
      `• Kỳ: <code>${escapeHtml(params.periodKey)}</code>`,
      params.dueDate ? `• Hạn chót: <code>${escapeHtml(params.dueDate)}</code>` : false,
      `• Trạng thái: ${escapeHtml(params.status)}`,
      `• Người giao: ${escapeHtml(actor.name)}`,
    ]);
    messages.push({ chatId: memberChatId, text: memberText });
  }

  if (messages.length > 0) {
    void postToTelegramRelay(settings.webhookUrl, settings.webhookSecret, messages).catch(() => {});
  }
}

export function dispatchClientEventNotifications(
  settings: TelegramSettings | null,
  actor: AuthUser,
  params: {
    kind: 'created' | 'updated' | 'deleted';
    client: Pick<ClientCompany, 'name' | 'taxCode' | 'taxCycle' | 'status' | 'assigneeId'>;
    assignee?: Member | null;
    previousAssigneeId?: string;
    autoCreatedTasksCount?: number;
  }
): void {
  if (!settings || !settings.enabled) return;
  if (!/^https:\/\/[^\s]+$/i.test(settings.webhookUrl.trim())) return;

  const messages: TelegramMessagePayload[] = [];
  const adminIds = settings.notifyAdminOnAllChanges
    ? parseAdminChatIds(settings.adminChatIds)
    : [];

  const headline =
    params.kind === 'created'
      ? 'Thêm doanh nghiệp khách hàng mới'
      : params.kind === 'deleted'
      ? 'Xóa doanh nghiệp khách hàng'
      : 'Cập nhật hồ sơ doanh nghiệp';

  const adminText = formatLines([
    `🏢 <b>${escapeHtml(headline)}</b>`,
    `• Tên DN: <b>${escapeHtml(params.client.name)}</b> (MST: <code>${escapeHtml(params.client.taxCode)}</code>)`,
    `• Chu kỳ khai: ${params.client.taxCycle === 'monthly' ? 'Theo tháng' : 'Theo quý'}`,
    params.assignee ? `• Kế toán phụ trách: ${escapeHtml(params.assignee.name)}` : false,
    params.autoCreatedTasksCount
      ? `• Tự động tạo: ${params.autoCreatedTasksCount} đầu việc chuẩn`
      : false,
    `• Người thao tác: <b>${escapeHtml(actor.name)}</b>`,
  ]);

  for (const chatId of adminIds) {
    messages.push({ chatId, text: adminText });
  }

  const isNewlyAssigned =
    params.kind === 'created' ||
    (params.kind === 'updated' &&
      Boolean(params.client.assigneeId) &&
      params.client.assigneeId !== params.previousAssigneeId);

  const memberChatId = (params.assignee?.telegramChatId || '').trim();
  if (
    settings.notifyMemberOnAssign &&
    isNewlyAssigned &&
    /^-?\d{1,38}$/.test(memberChatId)
  ) {
    const memberText = formatLines([
      `🏢 <b>[PHÂN CÔNG DOANH NGHIỆP MỚI]</b>`,
      `• Doanh nghiệp: <b>${escapeHtml(params.client.name)}</b>`,
      `• Mã số thuế: <code>${escapeHtml(params.client.taxCode)}</code>`,
      `• Chu kỳ: ${params.client.taxCycle === 'monthly' ? 'Theo tháng' : 'Theo quý'}`,
      params.autoCreatedTasksCount
        ? `• Đã khởi tạo sẵn: ${params.autoCreatedTasksCount} đầu việc chuẩn cho bạn`
        : false,
      `• Người phân công: ${escapeHtml(actor.name)}`,
    ]);
    messages.push({ chatId: memberChatId, text: memberText });
  }

  if (messages.length > 0) {
    void postToTelegramRelay(settings.webhookUrl, settings.webhookSecret, messages).catch(() => {});
  }
}

export interface BulkGeneratedTaskSummaryItem {
  clientId: string;
  clientName: string;
  assigneeId: string;
  periodKey: string;
  stepOrder: number;
  title: string;
  dueDate: string;
  status: TaskStatus;
}

export function dispatchBulkPeriodTasksNotification(
  settings: TelegramSettings | null,
  actor: AuthUser,
  periodKey: string,
  createdTasks: BulkGeneratedTaskSummaryItem[],
  members: Member[],
  sourceLabel = 'Khởi tạo đầu việc kỳ'
): void {
  if (!settings || !settings.enabled || createdTasks.length === 0) return;
  if (!/^https:\/\/[^\s]+$/i.test(settings.webhookUrl.trim())) return;

  const activeTasks = createdTasks.filter((t) => t.status !== 'Không áp dụng');
  const uniqueClientNames = Array.from(new Set(createdTasks.map((t) => t.clientName)));
  const messages: TelegramMessagePayload[] = [];

  if (settings.notifyAdminOnAllChanges) {
    const adminIds = parseAdminChatIds(settings.adminChatIds);
    const adminText = formatLines([
      `🗓️ <b>${escapeHtml(sourceLabel)} (${escapeHtml(periodKey)})</b>`,
      `• Tổng số đầu việc mới: <b>${createdTasks.length}</b> (${activeTasks.length} việc áp dụng)`,
      `• Số doanh nghiệp: ${uniqueClientNames.length} (${escapeHtml(uniqueClientNames.slice(0, 5).join(', '))}${uniqueClientNames.length > 5 ? '...' : ''})`,
      `• Người thực hiện: <b>${escapeHtml(actor.name)}</b>`,
    ]);
    for (const chatId of adminIds) {
      messages.push({ chatId, text: adminText });
    }
  }

  if (settings.notifyMemberOnAssign) {
    const memberMap = new Map(members.map((m) => [m.id, m]));
    const byAssignee = new Map<string, BulkGeneratedTaskSummaryItem[]>();
    for (const item of activeTasks) {
      if (!item.assigneeId) continue;
      const list = byAssignee.get(item.assigneeId) || [];
      list.push(item);
      byAssignee.set(item.assigneeId, list);
    }

    byAssignee.forEach((items, assigneeId) => {
      const mb = memberMap.get(assigneeId);
      const chatId = (mb?.telegramChatId || '').trim();
      if (!/^-?\d{1,38}$/.test(chatId)) return;

      const byClient = new Map<string, number>();
      items.forEach((it) => {
        byClient.set(it.clientName, (byClient.get(it.clientName) || 0) + 1);
      });
      const clientLines = Array.from(byClient.entries())
        .slice(0, 6)
        .map(([cName, cnt]) => `  - ${escapeHtml(cName)}: ${cnt} việc`);
      if (byClient.size > 6) {
        clientLines.push(`  - ... và ${byClient.size - 6} doanh nghiệp khác`);
      }

      const memberText = formatLines([
        `📋 <b>[GIAO VIỆC KỲ ${escapeHtml(periodKey)}]</b>`,
        `• Bạn có <b>${items.length}</b> đầu việc mới được phân công:`,
        ...clientLines,
        `• Người thực hiện: ${escapeHtml(actor.name)}`,
      ]);
      messages.push({ chatId, text: memberText });
    });
  }

  if (messages.length > 0) {
    void postToTelegramRelay(settings.webhookUrl, settings.webhookSecret, messages).catch(() => {});
  }
}

export function formatHtml(text: unknown): string {
  return escapeHtml(text);
}

export function buildTaskActorLabel(task: AccountingTask, clientName: string): string {
  return `${clientName} · Bước ${task.stepOrder} (${task.periodKey})`;
}
