import {
  AccountingTask,
  AuthUser,
  ClientCompany,
  Member,
  PersonalTelegramPrefs,
  Priority,
  TaskStatus,
  TelegramSettings,
  WeeklyPlan,
} from '../types';
import { formatDateVN, getISOWeekStartDate, getTodayStr, pad2 } from '../utils/accounting';
import {
  buildPersonalPlanPdfDoc,
  buildWeeklyPlanPdfHtml,
  slugifyFilenamePart,
} from './pdfPlanService';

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

export function makeDefaultPersonalTelegramPrefs(email = ''): PersonalTelegramPrefs {
  return {
    id: 'telegram',
    email: email.trim().toLowerCase(),
    telegramChatId: '',
    sendWeeklyPlan: false,
    sendWeeklyReport: false,
    includeFirmSummary: true,
    muteSelfActions: false,
    planDay: 1, // Thứ 2
    planHour: 8, // 08:00
    reportDay: 5, // Thứ 6
    reportHour: 17, // 17:00
    updatedAt: '',
  };
}

export const GAS_SAMPLE_CODE = `// Dán toàn bộ mã này vào Google Apps Script (Code.gs)
// Vào Project Settings -> Script Properties, thêm các khóa sau:
//   [Bắt buộc để gửi tin nhắn]
//   1. BOT_TOKEN             = Token bot từ @BotFather (VD: 123456:ABC-DEF...)
//   2. WEBHOOK_SECRET        = Chuỗi bí mật tự đặt (khớp với ô Mã bí mật trong app, có thể bỏ trống)
//   [Thêm 4 khóa sau để bật TỰ ĐỘNG GỬI KẾ HOẠCH TUẦN & BÁO CÁO TUẦN từ Firestore]
//   3. FIREBASE_PROJECT_ID   = sound-mariner-vdrm3
//   4. FIRESTORE_DATABASE_ID = ai-studio-8090d7fa-662c-4be8-8b41-2377bcb460f7
//   5. SA_CLIENT_EMAIL       = client_email trong file JSON của Service Account
//   6. SA_PRIVATE_KEY        = private_key trong file JSON của Service Account (giữ nguyên \\n)
//
// Cài lịch chạy tự động: vào menu Triggers (hình đồng hồ) -> Add Trigger:
//   - Function: runHourlyDigestTrigger
//   - Event source: Time-driven -> Hour timer -> Every hour

function doGet() {
  return jsonOut({ ok: true, service: 'OWEN Telegram Relay & Weekly Digest' });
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
      if (!chatId) continue;
      if (item && (item.type === 'pdf' || item.pdfHtml)) {
        var pdfHtml = String(item.pdfHtml || '').trim();
        var filename = String(item.filename || 'ke-hoach-tuan.pdf').trim();
        var caption = String(item.caption || '').trim();
        var fallback = String(item.fallbackText || caption || item.text || '').trim();
        if (!pdfHtml) continue;
        var okPdf = false;
        try {
          var pdfBlob = htmlToPdfBlob_(pdfHtml, filename);
          okPdf = sendTelegramDocument_(botToken, chatId, pdfBlob, caption);
        } catch (pdfErr) {
          okPdf = false;
        }
        if (okPdf) {
          sent++;
        } else if (fallback && sendTelegramMessage_(botToken, chatId, fallback)) {
          sent++;
        }
        continue;
      }
      var text = String((item && item.text) || '').trim();
      if (!text) continue;
      if (sendTelegramMessage_(botToken, chatId, text)) sent++;
    }

    return jsonOut({ ok: true, sent: sent });
  } catch (err) {
    return jsonOut({ ok: false, error: String(err) });
  }
}

// Chạy mỗi giờ qua Trigger: tự kiểm tra ai đặt lịch gửi Kế hoạch / Báo cáo tuần vào giờ này
function runHourlyDigestTrigger() {
  processScheduledDigests_({ forceMode: null });
}

// Chạy thử bằng tay ngay trong trình soạn thảo Apps Script
function testSendWeeklyPlanNow() {
  processScheduledDigests_({ forceMode: 'plan' });
}

function testSendWeeklyReportNow() {
  processScheduledDigests_({ forceMode: 'report' });
}

function processScheduledDigests_(opts) {
  var props = PropertiesService.getScriptProperties();
  var botToken = (props.getProperty('BOT_TOKEN') || '').trim();
  if (!botToken) throw new Error('Thiếu BOT_TOKEN trong Script Properties');

  var token = getFirestoreAccessToken_(props);
  var projectId = (props.getProperty('FIREBASE_PROJECT_ID') || 'sound-mariner-vdrm3').trim();
  var dbId = (props.getProperty('FIRESTORE_DATABASE_ID') || 'ai-studio-8090d7fa-662c-4be8-8b41-2377bcb460f7').trim();
  var baseUrl = 'https://firestore.googleapis.com/v1/projects/' + encodeURIComponent(projectId) +
    '/databases/' + encodeURIComponent(dbId) + '/documents';

  var vnNow = getVietnamNowInfo_();
  var users = listCollection_(token, baseUrl, 'users');
  var members = listCollection_(token, baseUrl, 'members');
  var clients = listCollection_(token, baseUrl, 'clients');
  var tasks = listCollection_(token, baseUrl, 'tasks');
  var weeklyPlans = listCollection_(token, baseUrl, 'weeklyPlans');

  var memberByEmail = {};
  for (var m = 0; m < members.length; m++) {
    var mb = members[m];
    if (mb.email) memberByEmail[String(mb.email).toLowerCase()] = mb;
  }

  var clientMap = {};
  for (var c = 0; c < clients.length; c++) {
    clientMap[clients[c].__id] = clients[c];
  }

  var forceMode = opts && opts.forceMode ? opts.forceMode : null;

  for (var u = 0; u < users.length; u++) {
    var user = users[u];
    if (!user.active) continue;
    var uid = user.uid || user.__id;
    var prefs = getDocument_(token, baseUrl, 'users/' + uid + '/preferences/telegram');
    if (!prefs) continue;

    var userEmail = String(user.email || prefs.email || '').toLowerCase();
    var linkedMember = memberByEmail[userEmail] || null;
    var chatId = String(prefs.telegramChatId || (linkedMember ? linkedMember.telegramChatId : '') || '').trim();
    if (!/^-?\\d{1,38}$/.test(chatId)) continue;

    var shouldSendPlan = forceMode === 'plan'
      ? Boolean(prefs.sendWeeklyPlan)
      : (!forceMode && Boolean(prefs.sendWeeklyPlan) && Number(prefs.planDay) === vnNow.day && Number(prefs.planHour) === vnNow.hour);

    if (shouldSendPlan) {
      var planFlag = 'digest_' + vnNow.weekKey + '_plan_' + uid;
      if (forceMode || !props.getProperty(planFlag)) {
        var planText = buildWeeklyPlanText_(user, linkedMember, prefs, vnNow, weeklyPlans, tasks, clients, clientMap);
        var planPdfHtml = buildWeeklyPlanPdfHtml_(user, linkedMember, prefs, vnNow, weeklyPlans, tasks, clients, clientMap);
        var sentPlan = false;
        try {
          var planBlob = htmlToPdfBlob_(planPdfHtml, 'Ke-hoach-tuan-' + vnNow.weekKey + '.pdf');
          sentPlan = sendTelegramDocument_(botToken, chatId, planBlob, planText);
        } catch (e1) {
          sentPlan = false;
        }
        if (!sentPlan) sentPlan = sendTelegramMessage_(botToken, chatId, planText);
        if (sentPlan && !forceMode) {
          props.setProperty(planFlag, vnNow.todayStr);
        }
      }
    }

    var shouldSendReport = forceMode === 'report'
      ? Boolean(prefs.sendWeeklyReport)
      : (!forceMode && Boolean(prefs.sendWeeklyReport) && Number(prefs.reportDay) === vnNow.day && Number(prefs.reportHour) === vnNow.hour);

    if (shouldSendReport) {
      var reportFlag = 'digest_' + vnNow.weekKey + '_report_' + uid;
      if (forceMode || !props.getProperty(reportFlag)) {
        var reportText = buildWeeklyReportText_(user, linkedMember, prefs, vnNow, tasks, clients, clientMap, members);
        var reportPdfHtml = buildWeeklyReportPdfHtml_(user, linkedMember, prefs, vnNow, tasks, clients, clientMap, members);
        var sentReport = false;
        try {
          var reportBlob = htmlToPdfBlob_(reportPdfHtml, 'Bao-cao-tuan-' + vnNow.weekKey + '.pdf');
          sentReport = sendTelegramDocument_(botToken, chatId, reportBlob, reportText);
        } catch (e2) {
          sentReport = false;
        }
        if (!sentReport) sentReport = sendTelegramMessage_(botToken, chatId, reportText);
        if (sentReport && !forceMode) {
          props.setProperty(reportFlag, vnNow.todayStr);
        }
      }
    }
  }
}

function buildWeeklyPlanText_(user, member, prefs, vnNow, weeklyPlans, tasks, clients, clientMap) {
  var userEmail = String(user.email || '').toLowerCase();
  var memberId = member ? member.__id : '';
  var generalPlan = null;
  var personalPlan = null;

  for (var i = 0; i < weeklyPlans.length; i++) {
    var p = weeklyPlans[i];
    if (p.weekKey !== vnNow.weekKey) continue;
    if (p.scope === 'general') generalPlan = p;
    if (p.scope === 'member' && ((memberId && p.memberId === memberId) || String(p.ownerEmail || '').toLowerCase() === userEmail)) {
      personalPlan = p;
    }
  }

  var scopedTasks = filterTasksForUser_(user, memberId, tasks, clientMap);
  var overdue = [];
  var dueThisWeek = [];
  for (var t = 0; t < scopedTasks.length; t++) {
    var tk = scopedTasks[t];
    if (tk.status === 'Hoàn thành' || tk.status === 'Không áp dụng') continue;
    if (tk.dueDate && tk.dueDate < vnNow.todayStr) overdue.push(tk);
    else if (tk.dueDate && tk.dueDate >= vnNow.weekStart && tk.dueDate <= vnNow.weekEnd) dueThisWeek.push(tk);
  }

  var lines = [
    '📅 <b>[KẾ HOẠCH TUẦN ' + esc_(vnNow.weekKey) + ']</b>',
    '• Xin chào <b>' + esc_(user.name || userEmail) + '</b> (' + esc_(vnNow.weekRangeLabel) + ')',
  ];

  if (generalPlan && (generalPlan.focus || generalPlan.goals)) {
    lines.push('');
    lines.push('📢 <b>Chỉ đạo chung tuần này:</b>');
    if (generalPlan.focus) lines.push('  • Trọng tâm: ' + esc_(String(generalPlan.focus).slice(0, 260)));
    if (generalPlan.goals) lines.push('  • Mục tiêu: ' + esc_(String(generalPlan.goals).slice(0, 260)));
  }

  if (personalPlan && (personalPlan.focus || personalPlan.goals || personalPlan.blockers)) {
    lines.push('');
    lines.push('📝 <b>Kế hoạch cá nhân bạn đã ghi:</b>');
    if (personalPlan.focus) lines.push('  • Trọng tâm: ' + esc_(String(personalPlan.focus).slice(0, 260)));
    if (personalPlan.goals) lines.push('  • Mục tiêu: ' + esc_(String(personalPlan.goals).slice(0, 260)));
    if (personalPlan.blockers) lines.push('  • Lưu ý/Khó khăn: ' + esc_(String(personalPlan.blockers).slice(0, 220)));
  }

  lines.push('');
  lines.push('📌 <b>Đầu việc cần chú ý:</b> ' + overdue.length + ' quá hạn · ' + dueThisWeek.length + ' đến hạn trong tuần');

  var topList = overdue.concat(dueThisWeek).slice(0, 8);
  for (var j = 0; j < topList.length; j++) {
    var item = topList[j];
    var cName = clientMap[item.clientId] ? clientMap[item.clientId].name : 'DN';
    var tag = item.dueDate < vnNow.todayStr ? '⚠️ Quá hạn' : '🕒 Hạn ' + fmtVN_(item.dueDate);
    lines.push('  - [' + tag + '] <b>' + esc_(cName) + '</b>: B' + item.stepOrder + ' ' + esc_(item.title));
  }

  if (user.role === 'admin' && prefs.includeFirmSummary) {
    lines.push('');
    lines.push('🏢 <b>Tổng quan toàn công ty:</b> ' + clients.filter(function (c) { return c.status === 'active'; }).length + ' DN đang hoạt động.');
  }

  return lines.join('\\n');
}

function buildWeeklyReportText_(user, member, prefs, vnNow, tasks, clients, clientMap, members) {
  var memberId = member ? member.__id : '';
  var scopedTasks = filterTasksForUser_(user, memberId, tasks, clientMap);

  var doneInWeek = 0;
  var dueOpen = 0;
  var overdue = 0;
  var waiting = 0;
  for (var t = 0; t < scopedTasks.length; t++) {
    var tk = scopedTasks[t];
    if (tk.status === 'Không áp dụng') continue;
    if (tk.status === 'Hoàn thành') {
      if (tk.completedAt && tk.completedAt >= vnNow.weekStart && tk.completedAt <= vnNow.weekEnd) doneInWeek++;
      continue;
    }
    if (tk.status === 'Chờ khách' || tk.waitingCustomer) waiting++;
    if (tk.dueDate && tk.dueDate < vnNow.todayStr) overdue++;
    else if (tk.dueDate && tk.dueDate >= vnNow.weekStart && tk.dueDate <= vnNow.weekEnd) dueOpen++;
  }

  var lines = [
    '📊 <b>[BÁO CÁO TUẦN ' + esc_(vnNow.weekKey) + ']</b>',
    '• Tài khoản: <b>' + esc_(user.name || user.email) + '</b> (' + esc_(vnNow.weekRangeLabel) + ')',
    '• Hoàn thành trong tuần: <b>' + doneInWeek + '</b> việc',
    '• Đến hạn tuần chưa xong: <b>' + dueOpen + '</b> việc',
    '• Đang quá hạn: <b>' + overdue + '</b> việc · Chờ khách: <b>' + waiting + '</b> việc',
  ];

  if (user.role === 'admin' && prefs.includeFirmSummary) {
    var memberMap = {};
    for (var m = 0; m < members.length; m++) memberMap[members[m].__id] = members[m].name;

    var overdueByMember = {};
    for (var i = 0; i < tasks.length; i++) {
      var allTk = tasks[i];
      if (allTk.status === 'Hoàn thành' || allTk.status === 'Không áp dụng') continue;
      if (allTk.dueDate && allTk.dueDate < vnNow.todayStr) {
        var ownerName = memberMap[allTk.assigneeId] || 'Chưa phân công';
        overdueByMember[ownerName] = (overdueByMember[ownerName] || 0) + 1;
      }
    }
    var keys = Object.keys(overdueByMember);
    lines.push('');
    lines.push('🏢 <b>Quá hạn theo nhân sự (Toàn công ty):</b>');
    if (keys.length === 0) {
      lines.push('  ✅ Không có đầu việc quá hạn nào.');
    } else {
      for (var k = 0; k < keys.length; k++) {
        lines.push('  • ' + esc_(keys[k]) + ': <b>' + overdueByMember[keys[k]] + '</b> việc quá hạn');
      }
    }
  }

  return lines.join('\\n');
}

function filterTasksForUser_(user, memberId, tasks, clientMap) {
  if (user.role === 'admin') return tasks;
  if (!memberId) return [];
  var out = [];
  for (var i = 0; i < tasks.length; i++) {
    var t = tasks[i];
    var c = clientMap[t.clientId];
    if (t.assigneeId === memberId || (c && c.assigneeId === memberId)) out.push(t);
  }
  return out;
}

function buildWeeklyPlanPdfHtml_(user, member, prefs, vnNow, weeklyPlans, tasks, clients, clientMap) {
  var userEmail = String(user.email || '').toLowerCase();
  var memberId = member ? member.__id : '';
  var generalPlan = null;
  var personalPlan = null;
  for (var i = 0; i < weeklyPlans.length; i++) {
    var p = weeklyPlans[i];
    if (p.weekKey !== vnNow.weekKey) continue;
    if (p.scope === 'general') generalPlan = p;
    if (p.scope === 'member' && ((memberId && p.memberId === memberId) || String(p.ownerEmail || '').toLowerCase() === userEmail)) {
      personalPlan = p;
    }
  }
  var scopedTasks = filterTasksForUser_(user, memberId, tasks, clientMap);
  var rows = [];
  for (var t = 0; t < scopedTasks.length; t++) {
    var tk = scopedTasks[t];
    if (tk.status === 'Hoàn thành' || tk.status === 'Không áp dụng') continue;
    var isOv = Boolean(tk.dueDate && tk.dueDate < vnNow.todayStr);
    var isWk = Boolean(tk.dueDate && tk.dueDate >= vnNow.weekStart && tk.dueDate <= vnNow.weekEnd);
    if (!isOv && !isWk && tk.status !== 'Đang thực hiện') continue;
    rows.push({ task: tk, overdue: isOv });
  }
  rows.sort(function (a, b) {
    return String(a.task.dueDate || '9999').localeCompare(String(b.task.dueDate || '9999'));
  });

  var blocks = '';
  if (generalPlan && (generalPlan.focus || generalPlan.goals)) {
    blocks += '<div style="margin-top:12px;border:1px solid #cbd5e1;border-left:4px solid #1d4ed8;background:#eff6ff;padding:10px 12px;border-radius:6px;">' +
      '<div style="font-size:11px;font-weight:700;color:#1d4ed8;">CHỈ ĐẠO CHUNG TUẦN NÀY</div>' +
      (generalPlan.focus ? '<div style="margin-top:4px;font-size:11.5px;"><b>Trọng tâm:</b> ' + esc_(generalPlan.focus) + '</div>' : '') +
      (generalPlan.goals ? '<div style="margin-top:4px;font-size:11.5px;"><b>Mục tiêu:</b> ' + esc_(generalPlan.goals) + '</div>' : '') +
      '</div>';
  }
  if (personalPlan && (personalPlan.focus || personalPlan.goals || personalPlan.blockers)) {
    blocks += '<div style="margin-top:10px;border:1px solid #cbd5e1;border-left:4px solid #334155;background:#f8fafc;padding:10px 12px;border-radius:6px;">' +
      '<div style="font-size:11px;font-weight:700;color:#334155;">KẾ HOẠCH CÁ NHÂN</div>' +
      (personalPlan.focus ? '<div style="margin-top:4px;font-size:11.5px;"><b>Trọng tâm:</b> ' + esc_(personalPlan.focus) + '</div>' : '') +
      (personalPlan.goals ? '<div style="margin-top:4px;font-size:11.5px;"><b>Mục tiêu:</b> ' + esc_(personalPlan.goals) + '</div>' : '') +
      (personalPlan.blockers ? '<div style="margin-top:4px;font-size:11.5px;"><b>Lưu ý/Vướng mắc:</b> ' + esc_(personalPlan.blockers) + '</div>' : '') +
      '</div>';
  }

  var trs = '';
  var limit = Math.min(rows.length, 35);
  for (var j = 0; j < limit; j++) {
    var r = rows[j];
    var cName = clientMap[r.task.clientId] ? clientMap[r.task.clientId].name : 'DN';
    trs += '<tr style="background:' + (j % 2 === 1 ? '#f8fafc' : '#ffffff') + ';">' +
      '<td style="padding:6px 8px;border-bottom:1px solid #e2e8f0;font-size:11px;">' + esc_(cName) + '</td>' +
      '<td style="padding:6px 8px;border-bottom:1px solid #e2e8f0;font-size:11px;">B' + esc_(r.task.stepOrder) + '. ' + esc_(r.task.title) + '</td>' +
      '<td style="padding:6px 8px;border-bottom:1px solid #e2e8f0;font-size:11px;text-align:center;' + (r.overdue ? 'color:#dc2626;font-weight:700;' : '') + '">' + esc_(fmtVN_(r.task.dueDate)) + (r.overdue ? ' (!)' : '') + '</td>' +
      '<td style="padding:6px 8px;border-bottom:1px solid #e2e8f0;font-size:11px;">' + esc_(r.task.status) + '</td>' +
      '</tr>';
  }
  if (!trs) {
    trs = '<tr><td colspan="4" style="padding:12px;text-align:center;color:#64748b;font-size:11px;">Không có đầu việc ưu tiên nào trong tuần này.</td></tr>';
  }

  return '<!DOCTYPE html><html lang="vi"><head><meta charset="UTF-8"/><style>@page{size:A4;margin:13mm 12mm;}body{font-family:"DejaVu Sans","Liberation Sans",Arial,sans-serif;color:#0f172a;margin:0;}</style></head><body>' +
    '<div style="background:#0f172a;color:#fff;padding:14px 16px;border-radius:6px;">' +
    '<div style="font-size:10px;color:#93c5fd;font-weight:700;">OWEN Ltd. · KẾ HOẠCH TUẦN TỰ ĐỘNG</div>' +
    '<div style="font-size:17px;font-weight:700;margin-top:3px;">KẾ HOẠCH TUẦN ' + esc_(vnNow.weekKey) + '</div>' +
    '<div style="font-size:11.5px;color:#e2e8f0;margin-top:3px;">' + esc_(user.name || userEmail) + ' (' + esc_(vnNow.weekRangeLabel) + ')</div>' +
    '</div>' +
    blocks +
    '<div style="margin-top:14px;font-size:12.5px;font-weight:700;">Danh sách công việc ưu tiên (' + rows.length + ')</div>' +
    '<table style="width:100%;border-collapse:collapse;border:1px solid #cbd5e1;margin-top:6px;">' +
    '<thead><tr style="background:#f1f5f9;">' +
    '<th style="padding:7px 8px;text-align:left;font-size:10.5px;border-bottom:1.5px solid #cbd5e1;">Doanh nghiệp</th>' +
    '<th style="padding:7px 8px;text-align:left;font-size:10.5px;border-bottom:1.5px solid #cbd5e1;">Đầu việc</th>' +
    '<th style="padding:7px 8px;text-align:center;font-size:10.5px;border-bottom:1.5px solid #cbd5e1;">Hạn chót</th>' +
    '<th style="padding:7px 8px;text-align:left;font-size:10.5px;border-bottom:1.5px solid #cbd5e1;">Trạng thái</th>' +
    '</tr></thead><tbody>' + trs + '</tbody></table>' +
    '</body></html>';
}

function buildWeeklyReportPdfHtml_(user, member, prefs, vnNow, tasks, clients, clientMap, members) {
  var memberId = member ? member.__id : '';
  var scopedTasks = filterTasksForUser_(user, memberId, tasks, clientMap);
  var doneInWeek = 0;
  var dueOpen = 0;
  var overdue = 0;
  var waiting = 0;
  var highlightRows = [];
  for (var t = 0; t < scopedTasks.length; t++) {
    var tk = scopedTasks[t];
    if (tk.status === 'Không áp dụng') continue;
    if (tk.status === 'Hoàn thành') {
      if (tk.completedAt && tk.completedAt >= vnNow.weekStart && tk.completedAt <= vnNow.weekEnd) {
        doneInWeek++;
        highlightRows.push(tk);
      }
      continue;
    }
    if (tk.status === 'Chờ khách' || tk.waitingCustomer) waiting++;
    if (tk.dueDate && tk.dueDate < vnNow.todayStr) {
      overdue++;
      highlightRows.push(tk);
    } else if (tk.dueDate && tk.dueDate >= vnNow.weekStart && tk.dueDate <= vnNow.weekEnd) {
      dueOpen++;
    }
  }

  var trs = '';
  var maxRows = Math.min(highlightRows.length, 32);
  for (var i = 0; i < maxRows; i++) {
    var r = highlightRows[i];
    var cName = clientMap[r.clientId] ? clientMap[r.clientId].name : 'DN';
    trs += '<tr style="background:' + (i % 2 === 1 ? '#f8fafc' : '#ffffff') + ';">' +
      '<td style="padding:6px 8px;border-bottom:1px solid #e2e8f0;font-size:11px;">' + esc_(cName) + '</td>' +
      '<td style="padding:6px 8px;border-bottom:1px solid #e2e8f0;font-size:11px;">B' + esc_(r.stepOrder) + '. ' + esc_(r.title) + '</td>' +
      '<td style="padding:6px 8px;border-bottom:1px solid #e2e8f0;font-size:11px;text-align:center;">' + esc_(fmtVN_(r.dueDate)) + '</td>' +
      '<td style="padding:6px 8px;border-bottom:1px solid #e2e8f0;font-size:11px;">' + esc_(r.status) + '</td>' +
      '</tr>';
  }
  if (!trs) {
    trs = '<tr><td colspan="4" style="padding:12px;text-align:center;color:#64748b;font-size:11px;">Chưa có phát sinh hoàn thành hoặc quá hạn trong tuần.</td></tr>';
  }

  var firmRows = '';
  if (user.role === 'admin' && prefs.includeFirmSummary) {
    var memberMap = {};
    for (var m = 0; m < members.length; m++) memberMap[members[m].__id] = members[m].name;
    var overdueByMember = {};
    for (var k = 0; k < tasks.length; k++) {
      var allTk = tasks[k];
      if (allTk.status === 'Hoàn thành' || allTk.status === 'Không áp dụng') continue;
      if (allTk.dueDate && allTk.dueDate < vnNow.todayStr) {
        var nm = memberMap[allTk.assigneeId] || 'Chưa phân công';
        overdueByMember[nm] = (overdueByMember[nm] || 0) + 1;
      }
    }
    var keys = Object.keys(overdueByMember);
    if (keys.length > 0) {
      firmRows = '<div style="margin-top:12px;border:1px solid #cbd5e1;padding:10px 12px;border-radius:6px;background:#fffbeb;">' +
        '<div style="font-size:11px;font-weight:700;color:#b45309;">QUÁ HẠN TOÀN CÔNG TY</div>';
      for (var z = 0; z < keys.length; z++) {
        firmRows += '<div style="font-size:11px;margin-top:3px;">• ' + esc_(keys[z]) + ': <b>' + overdueByMember[keys[z]] + '</b> việc quá hạn</div>';
      }
      firmRows += '</div>';
    }
  }

  return '<!DOCTYPE html><html lang="vi"><head><meta charset="UTF-8"/><style>@page{size:A4;margin:13mm 12mm;}body{font-family:"DejaVu Sans","Liberation Sans",Arial,sans-serif;color:#0f172a;margin:0;}</style></head><body>' +
    '<div style="background:#0f172a;color:#fff;padding:14px 16px;border-radius:6px;">' +
    '<div style="font-size:10px;color:#93c5fd;font-weight:700;">OWEN Ltd. · BÁO CÁO TỔNG KẾT TUẦN</div>' +
    '<div style="font-size:17px;font-weight:700;margin-top:3px;">BÁO CÁO TUẦN ' + esc_(vnNow.weekKey) + '</div>' +
    '<div style="font-size:11.5px;color:#e2e8f0;margin-top:3px;">' + esc_(user.name || user.email) + ' (' + esc_(vnNow.weekRangeLabel) + ')</div>' +
    '</div>' +
    '<table style="width:100%;border-collapse:collapse;margin-top:12px;"><tr>' +
    '<td style="width:25%;padding:10px;border:1px solid #e2e8f0;background:#f8fafc;"><div style="font-size:10px;color:#64748b;">HOÀN THÀNH TUẦN</div><div style="font-size:16px;font-weight:700;margin-top:3px;">' + doneInWeek + '</div></td>' +
    '<td style="width:25%;padding:10px;border:1px solid #e2e8f0;background:#f8fafc;"><div style="font-size:10px;color:#64748b;">HẠN TUẦN CHƯA XONG</div><div style="font-size:16px;font-weight:700;margin-top:3px;">' + dueOpen + '</div></td>' +
    '<td style="width:25%;padding:10px;border:1px solid #e2e8f0;background:#f8fafc;"><div style="font-size:10px;color:#64748b;">ĐANG QUÁ HẠN</div><div style="font-size:16px;font-weight:700;color:#dc2626;margin-top:3px;">' + overdue + '</div></td>' +
    '<td style="width:25%;padding:10px;border:1px solid #e2e8f0;background:#f8fafc;"><div style="font-size:10px;color:#64748b;">CHỜ KHÁCH HÀNG</div><div style="font-size:16px;font-weight:700;color:#b45309;margin-top:3px;">' + waiting + '</div></td>' +
    '</tr></table>' +
    firmRows +
    '<div style="margin-top:14px;font-size:12.5px;font-weight:700;">Chi tiết việc hoàn thành trong tuần &amp; việc quá hạn</div>' +
    '<table style="width:100%;border-collapse:collapse;border:1px solid #cbd5e1;margin-top:6px;">' +
    '<thead><tr style="background:#f1f5f9;">' +
    '<th style="padding:7px 8px;text-align:left;font-size:10.5px;border-bottom:1.5px solid #cbd5e1;">Doanh nghiệp</th>' +
    '<th style="padding:7px 8px;text-align:left;font-size:10.5px;border-bottom:1.5px solid #cbd5e1;">Đầu việc</th>' +
    '<th style="padding:7px 8px;text-align:center;font-size:10.5px;border-bottom:1.5px solid #cbd5e1;">Hạn chót</th>' +
    '<th style="padding:7px 8px;text-align:left;font-size:10.5px;border-bottom:1.5px solid #cbd5e1;">Trạng thái</th>' +
    '</tr></thead><tbody>' + trs + '</tbody></table>' +
    '</body></html>';
}

function htmlToPdfBlob_(html, filename) {
  var htmlBlob = Utilities.newBlob(String(html || ''), 'text/html', 'report.html');
  var pdfBlob = htmlBlob.getAs('application/pdf');
  pdfBlob.setName(filename || 'ke-hoach-tuan.pdf');
  return pdfBlob;
}

function sendTelegramMessage_(botToken, chatId, text) {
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
  return res.getResponseCode() >= 200 && res.getResponseCode() < 300;
}

function sendTelegramDocument_(botToken, chatId, pdfBlob, caption) {
  var url = 'https://api.telegram.org/bot' + encodeURIComponent(botToken) + '/sendDocument';
  var form = {
    chat_id: String(chatId),
    document: pdfBlob,
  };
  if (caption) {
    var cleanCap = String(caption);
    if (cleanCap.length > 1020) {
      form.caption = cleanCap.replace(/<[^>]*>/g, '').slice(0, 1020);
    } else {
      form.caption = cleanCap;
      form.parse_mode = 'HTML';
    }
  }
  var res = UrlFetchApp.fetch(url, {
    method: 'post',
    muteHttpExceptions: true,
    payload: form,
  });
  return res.getResponseCode() >= 200 && res.getResponseCode() < 300;
}

function getFirestoreAccessToken_(props) {
  var cache = CacheService.getScriptCache();
  var cached = cache.get('fs_access_token');
  if (cached) return cached;

  var clientEmail = (props.getProperty('SA_CLIENT_EMAIL') || '').trim();
  var privateKey = (props.getProperty('SA_PRIVATE_KEY') || '').replace(/\\\\n/g, '\\n').trim();
  if (!clientEmail || !privateKey) {
    throw new Error('Thiếu SA_CLIENT_EMAIL hoặc SA_PRIVATE_KEY trong Script Properties');
  }

  var nowSec = Math.floor(Date.now() / 1000);
  var header = b64Url_(JSON.stringify({ alg: 'RS256', typ: 'JWT' }));
  var claim = b64Url_(JSON.stringify({
    iss: clientEmail,
    scope: 'https://www.googleapis.com/auth/datastore',
    aud: 'https://oauth2.googleapis.com/token',
    exp: nowSec + 3600,
    iat: nowSec,
  }));
  var signingInput = header + '.' + claim;
  var sigBytes = Utilities.computeRsaSha256Signature(signingInput, privateKey);
  var jwt = signingInput + '.' + Utilities.base64EncodeWebSafe(sigBytes).replace(/=+$/, '');

  var res = UrlFetchApp.fetch('https://oauth2.googleapis.com/token', {
    method: 'post',
    muteHttpExceptions: true,
    payload: {
      grant_type: 'urn:ietf:params:oauth:grant-type:jwt-bearer',
      assertion: jwt,
    },
  });
  var json = JSON.parse(res.getContentText() || '{}');
  if (!json.access_token) {
    throw new Error('Không lấy được OAuth token: ' + res.getContentText());
  }
  cache.put('fs_access_token', json.access_token, 3000);
  return json.access_token;
}

function listCollection_(token, baseUrl, collectionName) {
  var docs = [];
  var pageToken = '';
  do {
    var url = baseUrl + '/' + collectionName + '?pageSize=300' + (pageToken ? '&pageToken=' + encodeURIComponent(pageToken) : '');
    var res = UrlFetchApp.fetch(url, {
      headers: { Authorization: 'Bearer ' + token },
      muteHttpExceptions: true,
    });
    if (res.getResponseCode() >= 400) break;
    var body = JSON.parse(res.getContentText() || '{}');
    var items = body.documents || [];
    for (var i = 0; i < items.length; i++) docs.push(unwrapFirestoreDoc_(items[i]));
    pageToken = body.nextPageToken || '';
  } while (pageToken);
  return docs;
}

function getDocument_(token, baseUrl, docPath) {
  var res = UrlFetchApp.fetch(baseUrl + '/' + docPath, {
    headers: { Authorization: 'Bearer ' + token },
    muteHttpExceptions: true,
  });
  if (res.getResponseCode() !== 200) return null;
  return unwrapFirestoreDoc_(JSON.parse(res.getContentText()));
}

function unwrapFirestoreDoc_(doc) {
  var parts = String(doc.name || '').split('/');
  var out = { __id: parts[parts.length - 1] };
  var fields = doc.fields || {};
  var keys = Object.keys(fields);
  for (var i = 0; i < keys.length; i++) {
    out[keys[i]] = unwrapVal_(fields[keys[i]]);
  }
  return out;
}

function unwrapVal_(v) {
  if (!v) return null;
  if ('stringValue' in v) return v.stringValue;
  if ('booleanValue' in v) return v.booleanValue;
  if ('integerValue' in v) return Number(v.integerValue);
  if ('doubleValue' in v) return Number(v.doubleValue);
  if ('timestampValue' in v) return v.timestampValue;
  if ('nullValue' in v) return null;
  if ('arrayValue' in v) {
    var arr = (v.arrayValue && v.arrayValue.values) || [];
    var res = [];
    for (var i = 0; i < arr.length; i++) res.push(unwrapVal_(arr[i]));
    return res;
  }
  if ('mapValue' in v) {
    var mf = (v.mapValue && v.mapValue.fields) || {};
    var obj = {};
    var ks = Object.keys(mf);
    for (var j = 0; j < ks.length; j++) obj[ks[j]] = unwrapVal_(mf[ks[j]]);
    return obj;
  }
  return null;
}

function getVietnamNowInfo_() {
  var now = new Date();
  var todayStr = Utilities.formatDate(now, 'Asia/Ho_Chi_Minh', 'yyyy-MM-dd');
  var hour = Number(Utilities.formatDate(now, 'Asia/Ho_Chi_Minh', 'HH'));
  var parts = todayStr.split('-');
  var d = new Date(Date.UTC(Number(parts[0]), Number(parts[1]) - 1, Number(parts[2])));
  var day = d.getUTCDay(); // 0=CN, 1=T2..6=T7

  var isoDate = new Date(d.getTime());
  var dayNum = isoDate.getUTCDay() || 7;
  isoDate.setUTCDate(isoDate.getUTCDate() + 4 - dayNum);
  var yearStart = new Date(Date.UTC(isoDate.getUTCFullYear(), 0, 1));
  var weekNo = Math.ceil((((isoDate - yearStart) / 86400000) + 1) / 7);
  var weekKey = isoDate.getUTCFullYear() + '-W' + (weekNo < 10 ? '0' + weekNo : '' + weekNo);

  var monday = new Date(d.getTime());
  monday.setUTCDate(d.getUTCDate() - ((d.getUTCDay() + 6) % 7));
  var sunday = new Date(monday.getTime());
  sunday.setUTCDate(monday.getUTCDate() + 6);

  var fmt = function (dt) {
    var m = dt.getUTCMonth() + 1;
    var dd = dt.getUTCDate();
    return dt.getUTCFullYear() + '-' + (m < 10 ? '0' + m : m) + '-' + (dd < 10 ? '0' + dd : dd);
  };
  var weekStart = fmt(monday);
  var weekEnd = fmt(sunday);

  return {
    todayStr: todayStr,
    day: day,
    hour: hour,
    weekKey: weekKey,
    weekStart: weekStart,
    weekEnd: weekEnd,
    weekRangeLabel: fmtVN_(weekStart).slice(0, 5) + ' - ' + fmtVN_(weekEnd).slice(0, 5),
  };
}

function fmtVN_(iso) {
  if (!iso || iso.length < 10) return iso || '';
  return iso.slice(8, 10) + '/' + iso.slice(5, 7) + '/' + iso.slice(0, 4);
}

function b64Url_(str) {
  return Utilities.base64EncodeWebSafe(str, Utilities.Charset.UTF_8).replace(/=+$/, '');
}

function esc_(val) {
  return String(val == null ? '' : val)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;');
}

function jsonOut(obj) {
  return ContentService
    .createTextOutput(JSON.stringify(obj))
    .setMimeType(ContentService.MimeType.JSON);
}`;

export interface TelegramMessagePayload {
  chatId: string;
  text?: string;
  type?: 'text' | 'pdf';
  pdfHtml?: string;
  filename?: string;
  caption?: string;
  fallbackText?: string;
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

  const hasPdf = messages.some((m) => m.type === 'pdf' || Boolean(m.pdfHtml));
  const controller = new AbortController();
  const timer = window.setTimeout(() => controller.abort(), hasPdf ? 20000 : 9000);
  try {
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

export async function sendWeeklyPlanPdfToTelegram(params: {
  settings: TelegramSettings;
  targetChatIds: string[];
  pdfHtml: string;
  filename: string;
  caption: string;
  fallbackText?: string;
}): Promise<{ sentTargets: number }> {
  const cleanUrl = params.settings.webhookUrl.trim();
  if (!params.settings.enabled || !/^https:\/\/[^\s]+$/i.test(cleanUrl)) {
    throw new Error(
      'Chưa bật hoặc chưa cấu hình Webhook Telegram hợp lệ trong mục Tài khoản.'
    );
  }
  const validTargets = Array.from(
    new Set(
      params.targetChatIds
        .map((id) => id.trim())
        .filter((id) => /^-?\d{1,38}$/.test(id))
    )
  );
  if (validTargets.length === 0) {
    throw new Error('Không tìm thấy Telegram Chat ID hợp lệ để gửi file PDF.');
  }

  await postToTelegramRelay(
    cleanUrl,
    params.settings.webhookSecret || '',
    validTargets.map((chatId) => ({
      chatId,
      type: 'pdf',
      pdfHtml: params.pdfHtml,
      filename: params.filename,
      caption: params.caption,
      fallbackText: params.fallbackText || params.caption,
    }))
  );

  return { sentTargets: validTargets.length };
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

export async function sendPersonalWeeklyDigestNow(params: {
  kind: 'plan' | 'report';
  settings: TelegramSettings;
  actor: AuthUser;
  targetChatId: string;
  includeFirmSummary: boolean;
  weekKey: string;
  todayStr: string;
  clients: ClientCompany[];
  tasks: AccountingTask[];
  members: Member[];
  plans: WeeklyPlan[];
}): Promise<void> {
  const cleanUrl = params.settings.webhookUrl.trim();
  if (!/^https:\/\/[^\s]+$/i.test(cleanUrl)) {
    throw new Error('Quản trị viên chưa cấu hình Webhook URL hợp lệ trong mục Tài khoản.');
  }
  const cleanChatId = params.targetChatId.trim();
  if (!/^-?\d{1,38}$/.test(cleanChatId)) {
    throw new Error('Vui lòng nhập Telegram Chat ID hợp lệ của bạn (dãy số).');
  }

  const start = getISOWeekStartDate(params.weekKey);
  const end = new Date(start);
  end.setUTCDate(start.getUTCDate() + 6);
  const fmt = (d: Date) =>
    `${d.getUTCFullYear()}-${pad2(d.getUTCMonth() + 1)}-${pad2(d.getUTCDate())}`;
  const weekStart = fmt(start);
  const weekEnd = fmt(end);
  const weekRangeLabel = `${formatDateVN(weekStart).slice(0, 5)} – ${formatDateVN(weekEnd).slice(0, 5)}`;

  const clientMap = new Map(params.clients.map((c) => [c.id, c]));
  const myMember = params.members.find(
    (m) => m.email.toLowerCase() === params.actor.email.toLowerCase()
  );

  const scopedTasks =
    params.actor.role === 'admin'
      ? params.tasks
      : myMember
      ? params.tasks.filter(
          (t) =>
            t.assigneeId === myMember.id ||
            clientMap.get(t.clientId)?.assigneeId === myMember.id
        )
      : [];

  let text = '';

  if (params.kind === 'plan') {
    const generalPlan = params.plans.find(
      (p) => p.scope === 'general' && p.weekKey === params.weekKey
    );
    const personalPlan = params.plans.find(
      (p) =>
        p.scope === 'member' &&
        p.weekKey === params.weekKey &&
        ((myMember && p.memberId === myMember.id) ||
          p.ownerEmail.toLowerCase() === params.actor.email.toLowerCase())
    );

    const open = scopedTasks.filter(
      (t) => t.status !== 'Hoàn thành' && t.status !== 'Không áp dụng'
    );
    const overdue = open.filter((t) => Boolean(t.dueDate) && t.dueDate < params.todayStr);
    const dueThisWeek = open.filter(
      (t) =>
        Boolean(t.dueDate) &&
        t.dueDate >= weekStart &&
        t.dueDate <= weekEnd &&
        t.dueDate >= params.todayStr
    );

    const topLines = overdue
      .concat(dueThisWeek)
      .slice(0, 8)
      .map((t) => {
        const cName = clientMap.get(t.clientId)?.name || 'DN';
        const tag =
          t.dueDate < params.todayStr ? '⚠️ Quá hạn' : `🕒 Hạn ${formatDateVN(t.dueDate)}`;
        return `  - [${tag}] <b>${escapeHtml(cName)}</b>: B${t.stepOrder} ${escapeHtml(t.title)}`;
      });

    text = formatLines([
      `📅 <b>[KẾ HOẠCH TUẦN ${escapeHtml(params.weekKey)}]</b>`,
      `• Tài khoản: <b>${escapeHtml(params.actor.name)}</b> (${escapeHtml(weekRangeLabel)})`,
      generalPlan && (generalPlan.focus || generalPlan.goals)
        ? `\n📢 <b>Chỉ đạo chung:</b>${
            generalPlan.focus ? `\n  • Trọng tâm: ${escapeHtml(generalPlan.focus.slice(0, 220))}` : ''
          }${generalPlan.goals ? `\n  • Mục tiêu: ${escapeHtml(generalPlan.goals.slice(0, 220))}` : ''}`
        : false,
      personalPlan && (personalPlan.focus || personalPlan.goals || personalPlan.blockers)
        ? `\n📝 <b>Kế hoạch cá nhân:</b>${
            personalPlan.focus ? `\n  • Trọng tâm: ${escapeHtml(personalPlan.focus.slice(0, 220))}` : ''
          }${personalPlan.goals ? `\n  • Mục tiêu: ${escapeHtml(personalPlan.goals.slice(0, 220))}` : ''}${
            personalPlan.blockers ? `\n  • Lưu ý: ${escapeHtml(personalPlan.blockers.slice(0, 200))}` : ''
          }`
        : false,
      `\n📌 <b>Việc cần chú ý:</b> ${overdue.length} quá hạn · ${dueThisWeek.length} đến hạn tuần`,
      ...topLines,
    ]);
  } else {
    let doneInWeek = 0;
    let dueOpen = 0;
    let overdue = 0;
    let waiting = 0;

    for (const tk of scopedTasks) {
      if (tk.status === 'Không áp dụng') continue;
      if (tk.status === 'Hoàn thành') {
        if (tk.completedAt && tk.completedAt >= weekStart && tk.completedAt <= weekEnd) {
          doneInWeek++;
        }
        continue;
      }
      if (tk.status === 'Chờ khách' || tk.waitingCustomer) waiting++;
      if (tk.dueDate && tk.dueDate < params.todayStr) overdue++;
      else if (tk.dueDate && tk.dueDate >= weekStart && tk.dueDate <= weekEnd) dueOpen++;
    }

    const firmSummaryLines: string[] = [];
    if (params.actor.role === 'admin' && params.includeFirmSummary) {
      const memberMap = new Map(params.members.map((m) => [m.id, m.name]));
      const overdueByMember = new Map<string, number>();
      for (const t of params.tasks) {
        if (t.status === 'Hoàn thành' || t.status === 'Không áp dụng') continue;
        if (t.dueDate && t.dueDate < params.todayStr) {
          const ownerName = memberMap.get(t.assigneeId) || 'Chưa phân công';
          overdueByMember.set(ownerName, (overdueByMember.get(ownerName) || 0) + 1);
        }
      }
      firmSummaryLines.push('');
      firmSummaryLines.push('🏢 <b>Quá hạn theo nhân sự (Toàn công ty):</b>');
      if (overdueByMember.size === 0) {
        firmSummaryLines.push('  ✅ Không có đầu việc quá hạn nào.');
      } else {
        overdueByMember.forEach((cnt, name) => {
          firmSummaryLines.push(`  • ${escapeHtml(name)}: <b>${cnt}</b> việc quá hạn`);
        });
      }
    }

    text = formatLines([
      `📊 <b>[BÁO CÁO TUẦN ${escapeHtml(params.weekKey)}]</b>`,
      `• Tài khoản: <b>${escapeHtml(params.actor.name)}</b> (${escapeHtml(weekRangeLabel)})`,
      `• Hoàn thành trong tuần: <b>${doneInWeek}</b> việc`,
      `• Đến hạn tuần chưa xong: <b>${dueOpen}</b> việc`,
      `• Đang quá hạn: <b>${overdue}</b> việc · Chờ khách: <b>${waiting}</b> việc`,
      ...firmSummaryLines,
    ]);
  }

  let pdfHtml = '';
  let filename = `Ke-hoach-tuan-${params.weekKey}.pdf`;

  if (params.kind === 'plan') {
    const docData = buildPersonalPlanPdfDoc({
      weekKey: params.weekKey,
      periodKey: params.todayStr.slice(0, 7),
      memberName: params.actor.name,
      memberPosition: myMember?.position,
      memberEmail: params.actor.email,
      generalPlan: params.plans.find(
        (p) => p.scope === 'general' && p.weekKey === params.weekKey
      ),
      personalPlan: params.plans.find(
        (p) =>
          p.scope === 'member' &&
          p.weekKey === params.weekKey &&
          ((myMember && p.memberId === myMember.id) ||
            p.ownerEmail.toLowerCase() === params.actor.email.toLowerCase())
      ),
      clients: params.clients,
      tasks: scopedTasks,
    });
    pdfHtml = buildWeeklyPlanPdfHtml(docData);
    filename = `Ke-hoach-${slugifyFilenamePart(params.actor.name)}-${params.weekKey}.pdf`;
  } else {
    const reportDoc = buildPersonalPlanPdfDoc({
      weekKey: params.weekKey,
      periodKey: params.todayStr.slice(0, 7),
      memberName: params.actor.name,
      memberPosition: myMember?.position,
      memberEmail: params.actor.email,
      generalPlan: null,
      personalPlan: null,
      clients: params.clients,
      tasks: scopedTasks,
    });
    reportDoc.docTitle = `BÁO CÁO TUẦN — ${params.weekKey}`;
    reportDoc.badgeText = `OWEN Ltd. · Báo cáo tổng kết (${params.actor.email})`;
    pdfHtml = buildWeeklyPlanPdfHtml(reportDoc);
    filename = `Bao-cao-${slugifyFilenamePart(params.actor.name)}-${params.weekKey}.pdf`;
  }

  await postToTelegramRelay(cleanUrl, params.settings.webhookSecret || '', [
    {
      chatId: cleanChatId,
      type: 'pdf',
      pdfHtml,
      filename,
      caption: text,
      fallbackText: text,
    },
  ]);
}

function formatLines(lines: Array<string | null | undefined | false>): string {
  return lines.filter((line): line is string => Boolean(line)).join('\n');
}

function resolveAdminRecipients(rawIds: string, muteChatId?: string): string[] {
  const all = parseAdminChatIds(rawIds);
  const mute = (muteChatId || '').trim();
  if (!mute) return all;
  return all.filter((id) => id !== mute);
}

export function dispatchAdminChangeNotification(
  settings: TelegramSettings | null,
  actor: AuthUser,
  options: {
    title: string;
    details?: string[];
    muteChatId?: string;
  }
): void {
  if (!settings || !settings.enabled || !settings.notifyAdminOnAllChanges) return;
  if (!/^https:\/\/[^\s]+$/i.test(settings.webhookUrl.trim())) return;

  const adminIds = resolveAdminRecipients(settings.adminChatIds, options.muteChatId);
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
    muteChatId?: string;
  }
): void {
  if (!settings || !settings.enabled) return;
  if (!/^https:\/\/[^\s]+$/i.test(settings.webhookUrl.trim())) return;

  const messages: TelegramMessagePayload[] = [];
  const adminIds = settings.notifyAdminOnAllChanges
    ? resolveAdminRecipients(settings.adminChatIds, params.muteChatId)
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
    muteChatId?: string;
  }
): void {
  if (!settings || !settings.enabled) return;
  if (!/^https:\/\/[^\s]+$/i.test(settings.webhookUrl.trim())) return;

  const messages: TelegramMessagePayload[] = [];
  const adminIds = settings.notifyAdminOnAllChanges
    ? resolveAdminRecipients(settings.adminChatIds, params.muteChatId)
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
  sourceLabel = 'Khởi tạo đầu việc kỳ',
  muteChatId?: string
): void {
  if (!settings || !settings.enabled || createdTasks.length === 0) return;
  if (!/^https:\/\/[^\s]+$/i.test(settings.webhookUrl.trim())) return;

  const activeTasks = createdTasks.filter((t) => t.status !== 'Không áp dụng');
  const uniqueClientNames = Array.from(new Set(createdTasks.map((t) => t.clientName)));
  const messages: TelegramMessagePayload[] = [];

  if (settings.notifyAdminOnAllChanges) {
    const adminIds = resolveAdminRecipients(settings.adminChatIds, muteChatId);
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

export async function sendTaskReminderToAssignee(params: {
  settings: TelegramSettings | null;
  actor: AuthUser;
  assignee: Member | null;
  clientName: string;
  clientTaxCode?: string;
  periodKey: string;
  stepOrder: number;
  taskTitle: string;
  dueDate?: string;
  status: TaskStatus;
  priority: Priority;
  waitingCustomer?: boolean;
  notes?: string;
}): Promise<void> {
  const cleanUrl = (params.settings?.webhookUrl || '').trim();
  if (!params.settings?.enabled || !/^https:\/\/[^\s]+$/i.test(cleanUrl)) {
    throw new Error(
      'Chưa bật hoặc chưa cấu hình Webhook Telegram hợp lệ trong mục Tài khoản.'
    );
  }
  if (!params.assignee) {
    throw new Error('Công việc này chưa được gán nhân sự phụ trách.');
  }
  const memberChatId = (params.assignee.telegramChatId || '').trim();
  if (!/^-?\d{1,38}$/.test(memberChatId)) {
    throw new Error(
      `Nhân sự "${params.assignee.name}" chưa có Telegram Chat ID hợp lệ (cập nhật tại mục Nhân sự).`
    );
  }

  const today = getTodayStr();
  const isOverdue =
    Boolean(params.dueDate) &&
    params.dueDate! < today &&
    params.status !== 'Hoàn thành' &&
    params.status !== 'Không áp dụng';

  const cleanNotes = (params.notes || '').trim();
  const text = formatLines([
    `⏰ <b>[NHẮC VIỆC] ${escapeHtml(params.clientName)}</b>${
      params.clientTaxCode ? ` (MST: <code>${escapeHtml(params.clientTaxCode)}</code>)` : ''
    }`,
    `• Đầu việc: Bước ${params.stepOrder} — <b>${escapeHtml(params.taskTitle)}</b>`,
    `• Kỳ kế toán: <code>${escapeHtml(params.periodKey)}</code> · Ưu tiên: <b>${escapeHtml(params.priority)}</b>`,
    params.dueDate
      ? `• Hạn chót: <code>${escapeHtml(formatDateVN(params.dueDate))}</code>${
          isOverdue ? ' <b>(⚠️ ĐÃ QUÁ HẠN)</b>' : ''
        }`
      : false,
    `• Trạng thái hiện tại: <b>${escapeHtml(params.status)}</b>${
      params.waitingCustomer && params.status !== 'Chờ khách' ? ' (Đang chờ khách)' : ''
    }`,
    cleanNotes ? `• Ghi chú: ${escapeHtml(cleanNotes.slice(0, 320))}` : false,
    `• Người nhắc: <b>${escapeHtml(params.actor.name)}</b>`,
  ]);

  await postToTelegramRelay(cleanUrl, params.settings.webhookSecret || '', [
    { chatId: memberChatId, text },
  ]);
}

export function formatHtml(text: unknown): string {
  return escapeHtml(text);
}

export function buildTaskActorLabel(task: AccountingTask, clientName: string): string {
  return `${clientName} · Bước ${task.stepOrder} (${task.periodKey})`;
}
