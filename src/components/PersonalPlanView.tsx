import React, { useEffect, useMemo, useState } from 'react';
import {
  AlertCircle,
  Building2,
  CalendarClock,
  CalendarDays,
  ChevronLeft,
  ChevronRight,
  FileDown,
  Flag,
  Landmark,
  Megaphone,
  Phone,
  Save,
  Send,
} from 'lucide-react';
import {
  AccountingTask,
  AuthUser,
  ClientCompany,
  Member,
  TaskStatus,
  TaskTemplate,
  TaxRecord,
  TelegramSettings,
  WeeklyPlan,
  WeeklyPlanScope,
} from '../types';
import {
  computeDueDate,
  computeTaxTotals,
  computeTemplateDueDate,
  daysUntil,
  DEFAULT_ACCOUNTING_TEMPLATES,
  formatDateVN,
  formatPeriodLabel,
  formatVNDCompact,
  formatWeekRange,
  getActualVsDueLabel,
  getCurrentISOWeek,
  getISOWeekStartDate,
  getTodayStr,
  isTaskOverdue,
  pad2,
  shiftISOWeek,
  TASK_STATUS_STYLE,
  TASK_STATUSES,
} from '../utils/accounting';
import {
  buildPersonalPlanPdfDoc,
  buildWeeklyPlanPdfHtml,
  downloadWeeklyPlanPdf,
  slugifyFilenamePart,
} from '../services/pdfPlanService';
import {
  formatHtml,
  sendWeeklyPlanPdfToTelegram,
} from '../services/telegramService';
import { PeriodSelector } from './PeriodSelector';

interface PersonalPlanViewProps {
  weekKey: string;
  onChangeWeek: (w: string) => void;
  periodKey: string;
  onChangePeriod: (p: string) => void;
  currentUser: AuthUser;
  members: Member[];
  clients: ClientCompany[];
  tasks: AccountingTask[];
  templates: TaskTemplate[];
  taxRecords: TaxRecord[];
  plans: WeeklyPlan[];
  onSavePlan: (payload: {
    scope: WeeklyPlanScope;
    weekKey: string;
    memberId: string;
    ownerEmail: string;
    focus: string;
    goals: string;
    blockers: string;
  }) => Promise<void>;
  onQuickStatusChange: (task: AccountingTask, status: TaskStatus) => void;
  onUpdateCompletedDate: (task: AccountingTask, completedAt: string) => void;
  onEditTask: (task: AccountingTask) => void;
  onSelectClient: (clientId: string) => void;
  onAddOrEditTax: (clientId: string, existing?: TaxRecord) => void;
  onOpenPersonalSettings?: () => void;
  telegramSettings?: TelegramSettings;
  personalChatId?: string;
  onNotify?: (msg: string, kind?: 'ok' | 'err') => void;
}

const KANBAN_SHORT: Record<TaskStatus, string> = {
  'Cần làm': 'Cần làm',
  'Đang thực hiện': 'Đang làm',
  'Chờ khách': 'Chờ khách',
  'Hoàn thành': 'Hoàn thành',
  'Không áp dụng': 'K.ÁD',
};

const MATRIX_SHORT: Record<TaskStatus, string> = {
  'Cần làm': 'Chưa',
  'Đang thực hiện': 'Đ.Làm',
  'Chờ khách': 'Chờ',
  'Hoàn thành': 'Xong',
  'Không áp dụng': '—',
};

const MATRIX_CELL_BG: Record<TaskStatus, string> = {
  'Cần làm': 'bg-slate-50 border-slate-200 text-slate-700',
  'Đang thực hiện': 'bg-blue-50 border-blue-200 text-blue-700',
  'Chờ khách': 'bg-amber-50 border-amber-200 text-amber-800',
  'Hoàn thành': 'bg-emerald-50 border-emerald-200 text-emerald-700',
  'Không áp dụng': 'bg-slate-50 border-slate-100 text-slate-400',
};

function getWeekBounds(weekKey: string): { startStr: string; endStr: string } {
  const start = getISOWeekStartDate(weekKey);
  const end = new Date(start);
  end.setUTCDate(start.getUTCDate() + 6);
  const fmt = (d: Date) =>
    `${d.getUTCFullYear()}-${pad2(d.getUTCMonth() + 1)}-${pad2(d.getUTCDate())}`;
  return { startStr: fmt(start), endStr: fmt(end) };
}

interface TimelineMilestone {
  key: string;
  label: string;
  steps: number[];
  dueDate: string;
  dueLabel: string;
  total: number;
  done: number;
  overdue: number;
  waiting: number;
}

export const PersonalPlanView: React.FC<PersonalPlanViewProps> = ({
  weekKey,
  onChangeWeek,
  periodKey,
  onChangePeriod,
  currentUser,
  members,
  clients,
  tasks,
  templates,
  taxRecords,
  plans,
  onSavePlan,
  onQuickStatusChange,
  onUpdateCompletedDate,
  onEditTask,
  onSelectClient,
  onAddOrEditTax,
  onOpenPersonalSettings,
  telegramSettings,
  personalChatId,
  onNotify,
}) => {
  const myMember = useMemo(
    () =>
      members.find(
        (m) => m.email.toLowerCase() === currentUser.email.toLowerCase()
      ),
    [members, currentUser.email]
  );

  const [selectedMemberId, setSelectedMemberId] = useState<string>(
    myMember?.id || (currentUser.role === 'admin' ? members[0]?.id || '' : '')
  );
  const [clientFilter, setClientFilter] = useState<string>('all');

  // Sync default selection once members load from Firestore
  useEffect(() => {
    if (!selectedMemberId && (myMember?.id || members.length > 0)) {
      setSelectedMemberId(myMember?.id || members[0]?.id || '');
    }
  }, [myMember?.id, members, selectedMemberId]);

  // Reset company filter when switching member
  useEffect(() => {
    setClientFilter('all');
  }, [selectedMemberId]);

  const activeMember = useMemo(
    () => members.find((m) => m.id === selectedMemberId) || myMember || null,
    [members, selectedMemberId, myMember]
  );

  const isAdmin = currentUser.role === 'admin';
  const effectiveOwnerEmail = activeMember?.email || currentUser.email;
  const canEditTasks = currentUser.role === 'admin' || currentUser.role === 'member';
  const canEditPlan =
    isAdmin ||
    (currentUser.role === 'member' &&
      effectiveOwnerEmail.toLowerCase() === currentUser.email.toLowerCase());

  // Pinned manager directive for this week
  const managerPlan = useMemo(
    () => plans.find((p) => p.scope === 'general' && p.weekKey === weekKey) || null,
    [plans, weekKey]
  );
  const hasManagerDirective = Boolean(
    managerPlan &&
      (managerPlan.focus?.trim() ||
        managerPlan.goals?.trim() ||
        managerPlan.blockers?.trim())
  );

  // Weekly Plan Notes state
  const currentPlan = useMemo(
    () =>
      plans.find(
        (p) =>
          p.scope === 'member' &&
          p.weekKey === weekKey &&
          ((activeMember && p.memberId === activeMember.id) ||
            p.ownerEmail.toLowerCase() === effectiveOwnerEmail.toLowerCase())
      ),
    [plans, weekKey, activeMember, effectiveOwnerEmail]
  );

  const [focus, setFocus] = useState('');
  const [goals, setGoals] = useState('');
  const [blockers, setBlockers] = useState('');
  const [saving, setSaving] = useState(false);
  const [savedNotice, setSavedNotice] = useState(false);
  const [exportingPdf, setExportingPdf] = useState(false);
  const [sendingPdfTg, setSendingPdfTg] = useState(false);
  const [dragTaskId, setDragTaskId] = useState<string | null>(null);
  const [dragOverCol, setDragOverCol] = useState<TaskStatus | null>(null);
  const [mobileKanbanTab, setMobileKanbanTab] = useState<TaskStatus>('Đang thực hiện');

  useEffect(() => {
    setFocus(currentPlan?.focus || '');
    setGoals(currentPlan?.goals || '');
    setBlockers(currentPlan?.blockers || '');
    setSavedNotice(false);
  }, [currentPlan?.id, weekKey, activeMember?.id]);

  const clientMap = useMemo(() => {
    const m = new Map<string, ClientCompany>();
    clients.forEach((c) => m.set(c.id, c));
    return m;
  }, [clients]);

  // All tasks assigned to active member (across all periods)
  const myAllTasks = useMemo(() => {
    if (!activeMember) return [];
    return tasks
      .filter((t) => {
        if (t.assigneeId === activeMember.id) return true;
        if (!t.assigneeId) {
          const c = clientMap.get(t.clientId);
          return c?.assigneeId === activeMember.id;
        }
        return false;
      })
      .sort((a, b) => {
        const da = a.dueDate || '9999-99-99';
        const db = b.dueDate || '9999-99-99';
        return da.localeCompare(db) || a.stepOrder - b.stepOrder;
      });
  }, [tasks, activeMember, clientMap]);

  // Active companies assigned to this accountant (plus any company where they hold a task)
  const myClients = useMemo(() => {
    if (!activeMember) return [];
    const taskClientIds = new Set(myAllTasks.map((t) => t.clientId));
    return clients
      .filter(
        (c) =>
          c.status !== 'closed' &&
          (c.assigneeId === activeMember.id || taskClientIds.has(c.id))
      )
      .sort((a, b) => a.name.localeCompare(b.name, 'vi'));
  }, [clients, activeMember, myAllTasks]);

  const visibleClients = useMemo(() => {
    if (clientFilter === 'all') return myClients;
    return myClients.filter((c) => c.id === clientFilter);
  }, [myClients, clientFilter]);

  // Filtered tasks synced with company selector
  const myTasks = useMemo(() => {
    if (clientFilter === 'all') return myAllTasks;
    return myAllTasks.filter((t) => t.clientId === clientFilter);
  }, [myAllTasks, clientFilter]);

  const today = getTodayStr();
  const { startStr: weekStart, endStr: weekEnd } = useMemo(
    () => getWeekBounds(weekKey),
    [weekKey]
  );

  const openTasks = useMemo(
    () => myTasks.filter((t) => t.status !== 'Hoàn thành' && t.status !== 'Không áp dụng'),
    [myTasks]
  );

  const overdueTasks = useMemo(
    () =>
      openTasks
        .filter((t) => isTaskOverdue(t, today))
        .sort(
          (a, b) =>
            (a.dueDate || '9999').localeCompare(b.dueDate || '9999') ||
            a.stepOrder - b.stepOrder
        ),
    [openTasks, today]
  );

  const inProgressTasks = useMemo(
    () =>
      myTasks
        .filter((t) => t.status === 'Đang thực hiện')
        .sort(
          (a, b) =>
            (a.dueDate || '9999').localeCompare(b.dueDate || '9999') ||
            a.stepOrder - b.stepOrder
        ),
    [myTasks]
  );

  const weekDueTasks = useMemo(
    () =>
      myTasks.filter(
        (t) =>
          t.status !== 'Không áp dụng' &&
          Boolean(t.dueDate) &&
          t.dueDate >= weekStart &&
          t.dueDate <= weekEnd
      ),
    [myTasks, weekStart, weekEnd]
  );

  const weekDueOpenTasks = useMemo(
    () =>
      weekDueTasks
        .filter((t) => t.status !== 'Hoàn thành')
        .sort(
          (a, b) =>
            (a.dueDate || '9999').localeCompare(b.dueDate || '9999') ||
            a.stepOrder - b.stepOrder
        ),
    [weekDueTasks]
  );

  const weekAlertTasks = useMemo(() => {
    const seen = new Set<string>();
    const out: AccountingTask[] = [];
    for (const t of [...overdueTasks, ...weekDueOpenTasks]) {
      if (!seen.has(t.id)) {
        seen.add(t.id);
        out.push(t);
      }
    }
    return out.sort(
      (a, b) =>
        (a.dueDate || '9999').localeCompare(b.dueDate || '9999') ||
        a.stepOrder - b.stepOrder
    );
  }, [overdueTasks, weekDueOpenTasks]);

  const waitingTasks = useMemo(
    () => openTasks.filter((t) => t.status === 'Chờ khách' || t.waitingCustomer),
    [openTasks]
  );

  const upcomingTasks = useMemo(
    () => openTasks.filter((t) => Boolean(t.dueDate) && t.dueDate > weekEnd),
    [openTasks, weekEnd]
  );

  const tasksByClientPeriod = useMemo(() => {
    const map = new Map<string, AccountingTask[]>();
    tasks.forEach((t) => {
      const k = `${t.clientId}__${t.periodKey}`;
      const list = map.get(k);
      if (list) list.push(t);
      else map.set(k, [t]);
    });
    return map;
  }, [tasks]);

  // Period tasks for Mini-Timeline & per-company matrix
  const myPeriodTasks = useMemo(
    () => myTasks.filter((t) => t.periodKey === periodKey),
    [myTasks, periodKey]
  );

  const taxByClientPeriod = useMemo(() => {
    const m = new Map<string, TaxRecord>();
    taxRecords
      .filter((r) => r.periodKey === periodKey)
      .forEach((r) => m.set(r.clientId, r));
    return m;
  }, [taxRecords, periodKey]);

  const missingTaxCount = useMemo(() => {
    return visibleClients.filter((c) => !taxByClientPeriod.has(c.id)).length;
  }, [visibleClients, taxByClientPeriod]);

  // Status distribution for stacked horizontal bar (scoped to filtered tasks in selected period, falling back to all if period has none)
  const barSource = useMemo(
    () =>
      myPeriodTasks.filter((t) => t.status !== 'Không áp dụng').length > 0
        ? myPeriodTasks.filter((t) => t.status !== 'Không áp dụng')
        : myTasks.filter((t) => t.status !== 'Không áp dụng'),
    [myPeriodTasks, myTasks]
  );
  const barIsPeriodScoped =
    myPeriodTasks.filter((t) => t.status !== 'Không áp dụng').length > 0;

  const statusStats = useMemo(() => {
    let done = 0;
    let inProgress = 0;
    let waiting = 0;
    let overdueTodo = 0;
    let todo = 0;
    for (const t of barSource) {
      if (t.status === 'Hoàn thành') done += 1;
      else if (t.status === 'Chờ khách' || t.waitingCustomer) waiting += 1;
      else if (isTaskOverdue(t, today)) overdueTodo += 1;
      else if (t.status === 'Đang thực hiện') inProgress += 1;
      else todo += 1;
    }
    const total = barSource.length;
    return { total, done, inProgress, waiting, overdueTodo, todo };
  }, [barSource, today]);

  // Standard 7 steps sorted
  const orderedSteps = useMemo(() => {
    const src = templates.length > 0 ? templates : DEFAULT_ACCOUNTING_TEMPLATES;
    return src.slice().sort((a, b) => a.stepOrder - b.stepOrder).slice(0, 7);
  }, [templates]);

  // Mini-Timeline milestones for periodKey
  const milestones = useMemo<TimelineMilestone[]>(() => {
    const step7Tpl =
      templates.find((t) => t.stepOrder === 7) || DEFAULT_ACCOUNTING_TEMPLATES[6];
    const groups = [
      { key: 'm1', label: 'Giục BH', steps: [1], offset: 0, day: 29 },
      { key: 'm2', label: 'Chứng từ & Lương', steps: [2, 3], offset: 1, day: 5 },
      { key: 'm3', label: 'Ngân hàng', steps: [4], offset: 1, day: 10 },
      { key: 'm4', label: 'Báo cáo tháng', steps: [5], offset: 1, day: 18 },
      { key: 'm5', label: 'Tờ khai / lỗ lãi', steps: [6], offset: 1, day: 20 },
      { key: 'm6', label: 'GTGT quý', steps: [7], offset: 0, day: 25 },
    ];
    return groups.map((g) => {
      const dueDate =
        g.key === 'm6' && step7Tpl
          ? computeTemplateDueDate(step7Tpl, periodKey)
          : computeDueDate(periodKey, g.offset, g.day);
      const bucket = myPeriodTasks.filter(
        (t) => g.steps.includes(t.stepOrder) && t.status !== 'Không áp dụng'
      );
      const done = bucket.filter((t) => t.status === 'Hoàn thành').length;
      const overdue = bucket.filter((t) => isTaskOverdue(t, today)).length;
      const waiting = bucket.filter(
        (t) => t.status === 'Chờ khách' || t.waitingCustomer
      ).length;
      return {
        key: g.key,
        label: g.label,
        steps: g.steps,
        dueDate,
        dueLabel: formatDateVN(dueDate).slice(0, 5),
        total: bucket.length,
        done,
        overdue,
        waiting,
      };
    });
  }, [periodKey, myPeriodTasks, today, templates]);

  // Where does "today" land along the 6 milestones?
  const todayMilestoneIdx = useMemo(() => {
    for (let i = 0; i < milestones.length; i += 1) {
      if (today <= milestones[i].dueDate) return i;
    }
    return -1;
  }, [milestones, today]);

  const handleSaveNotes = async () => {
    setSaving(true);
    try {
      await onSavePlan({
        scope: 'member',
        weekKey,
        memberId: activeMember?.id || 'self',
        ownerEmail: effectiveOwnerEmail,
        focus,
        goals,
        blockers,
      });
      setSavedNotice(true);
    } finally {
      setSaving(false);
    }
  };

  const buildCurrentPersonalPdfDoc = () =>
    buildPersonalPlanPdfDoc({
      weekKey,
      periodKey,
      memberName: activeMember?.name || currentUser.name,
      memberPosition: activeMember?.position,
      memberEmail: effectiveOwnerEmail,
      generalPlan: managerPlan,
      personalPlan: {
        id: currentPlan?.id || 'draft',
        scope: 'member',
        weekKey,
        memberId: activeMember?.id || 'self',
        ownerEmail: effectiveOwnerEmail,
        focus,
        goals,
        blockers,
        updatedBy: currentUser.uid,
        updatedByName: currentUser.name,
        createdAt: '',
        updatedAt: '',
      },
      clients: myClients,
      tasks: myTasks,
    });

  const handleExportPdf = () => {
    setExportingPdf(true);
    try {
      const targetName = activeMember?.name || currentUser.name;
      const docData = buildCurrentPersonalPdfDoc();
      downloadWeeklyPlanPdf(
        docData,
        `Ke-hoach-${slugifyFilenamePart(targetName)}-${weekKey}.pdf`
      );
      onNotify?.(`Đã tải file PDF kế hoạch tuần ${weekKey}.`);
    } catch (err) {
      onNotify?.(
        err instanceof Error ? err.message : 'Không thể xuất file PDF.',
        'err'
      );
    } finally {
      setExportingPdf(false);
    }
  };

  const canSendPdfTelegram = Boolean(
    telegramSettings?.enabled &&
      /^https:\/\/[^\s]+$/i.test(telegramSettings.webhookUrl.trim())
  );

  const handleSendPdfTelegram = async () => {
    if (!telegramSettings) return;
    const isViewingSelf =
      effectiveOwnerEmail.toLowerCase() === currentUser.email.toLowerCase();
    const targetChatId = (
      (isViewingSelf ? personalChatId : '') ||
      activeMember?.telegramChatId ||
      personalChatId ||
      ''
    ).trim();

    if (!/^-?\d{1,38}$/.test(targetChatId)) {
      onNotify?.(
        'Nhân sự này chưa có Telegram Chat ID. Hãy nhập tại nút "Lịch gửi Telegram" hoặc mục Nhân sự.',
        'err'
      );
      return;
    }

    setSendingPdfTg(true);
    try {
      const targetName = activeMember?.name || currentUser.name;
      const docData = buildCurrentPersonalPdfDoc();
      const pdfHtml = buildWeeklyPlanPdfHtml(docData);
      const caption = [
        `📄 <b>[KẾ HOẠCH TUẦN ${formatHtml(weekKey)}]</b>`,
        `• Nhân sự: <b>${formatHtml(targetName)}</b> (${formatHtml(formatWeekRange(weekKey))})`,
        `• Quá hạn: <b>${overdueTasks.length}</b> · Hạn tuần: <b>${weekDueTasks.length}</b>`,
      ].join('\n');

      await sendWeeklyPlanPdfToTelegram({
        settings: telegramSettings,
        targetChatIds: [targetChatId],
        pdfHtml,
        filename: `Ke-hoach-${slugifyFilenamePart(targetName)}-${weekKey}.pdf`,
        caption,
      });
      onNotify?.(`Đã gửi file PDF kế hoạch tuần cho ${targetName} qua Telegram!`);
    } catch (err) {
      onNotify?.(
        err instanceof Error ? err.message : 'Gửi PDF qua Telegram thất bại.',
        'err'
      );
    } finally {
      setSendingPdfTg(false);
    }
  };

  const renderTaskRow = (task: AccountingTask, showDueHint = false) => {
    const client = clientMap.get(task.clientId);
    const overdue = isTaskOverdue(task, today);
    const diff = daysUntil(task.dueDate, today);
    return (
      <tr key={task.id} className="hover:bg-slate-50/70 transition-colors">
        <td className="py-3 pl-4 pr-3 min-w-[180px]">
          <button
            type="button"
            onClick={() => onEditTask(task)}
            className="text-left font-medium text-slate-900 hover:text-blue-700 cursor-pointer block"
          >
            {task.stepOrder}. {task.title}
          </button>
          <div className="mt-0.5 flex flex-wrap items-center gap-x-1.5 text-[11px] text-slate-500">
            <button
              type="button"
              onClick={() => onSelectClient(task.clientId)}
              className="hover:text-blue-700 hover:underline cursor-pointer"
            >
              {client?.name || 'Doanh nghiệp'}
            </button>
            <span aria-hidden="true">·</span>
            <span className="font-mono">{task.periodKey}</span>
            {showDueHint && diff !== null && (
              <>
                <span aria-hidden="true">·</span>
                <span
                  className={
                    diff < 0
                      ? 'font-semibold text-red-600'
                      : diff === 0
                      ? 'font-semibold text-blue-700'
                      : 'font-medium text-amber-700'
                  }
                >
                  {diff < 0
                    ? `Trễ ${Math.abs(diff)} ngày`
                    : diff === 0
                    ? 'Hạn hôm nay'
                    : `Còn ${diff} ngày`}
                </span>
              </>
            )}
          </div>
        </td>
        <td
          className={`py-3 px-3 font-mono text-xs tabular-nums whitespace-nowrap ${
            overdue ? 'font-semibold text-red-600' : 'text-slate-600'
          }`}
        >
          {formatDateVN(task.dueDate)}
        </td>
        <td className="py-2.5 px-2.5 whitespace-nowrap">
          {(() => {
            const hint = task.completedAt
              ? getActualVsDueLabel(task.completedAt, task.dueDate, true)
              : null;
            const isLate = Boolean(
              task.completedAt && task.dueDate && task.completedAt > task.dueDate
            );
            if (canEditTasks) {
              return (
                <div className="flex flex-col gap-0.5">
                  <input
                    type="date"
                    value={task.completedAt || ''}
                    aria-label={`Ngày hoàn thành thực tế: ${task.title}`}
                    onChange={(e) => {
                      const val = e.target.value;
                      if (val && !/^\d{4}-\d{2}-\d{2}$/.test(val)) return;
                      onUpdateCompletedDate(task, val);
                    }}
                    className={`h-7 w-[124px] rounded border bg-white px-1.5 font-mono text-[11px] tabular-nums focus:border-blue-600 focus:outline-none ${
                      isLate
                        ? 'border-red-200 text-red-700'
                        : task.completedAt
                        ? 'border-emerald-200 text-emerald-800'
                        : 'border-slate-200 text-slate-600'
                    }`}
                  />
                  {hint && (
                    <span className={`text-[10px] font-medium leading-none ${hint.cls}`}>
                      {hint.text}
                    </span>
                  )}
                </div>
              );
            }
            return task.completedAt ? (
              <span
                className={`font-mono text-xs tabular-nums ${
                  isLate ? 'font-semibold text-red-600' : 'text-emerald-700'
                }`}
              >
                {formatDateVN(task.completedAt)}
              </span>
            ) : (
              <span className="text-xs text-slate-400">—</span>
            );
          })()}
        </td>
        <td className="py-3 pl-3 pr-4 whitespace-nowrap text-right">
          {canEditTasks ? (
            <select
              value={task.status}
              onChange={(e) => onQuickStatusChange(task, e.target.value as TaskStatus)}
              className={`h-7 rounded-md border border-slate-200 bg-white px-2 text-xs font-semibold focus:border-blue-600 focus:outline-none ${TASK_STATUS_STYLE[task.status]}`}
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
        </td>
      </tr>
    );
  };

  const renderMobileTaskCard = (task: AccountingTask, showDueHint = false) => {
    const client = clientMap.get(task.clientId);
    const overdue = isTaskOverdue(task, today);
    const diff = daysUntil(task.dueDate, today);
    const hint = task.completedAt
      ? getActualVsDueLabel(task.completedAt, task.dueDate, true)
      : null;
    const isLate = Boolean(
      task.completedAt && task.dueDate && task.completedAt > task.dueDate
    );

    return (
      <div key={task.id} className="p-4 space-y-3">
        <div className="flex items-start justify-between gap-2">
          <div className="min-w-0 flex-1">
            <button
              type="button"
              onClick={() => onEditTask(task)}
              className="text-left text-[15px] font-semibold text-slate-900 hover:text-blue-700 leading-snug cursor-pointer"
            >
              {task.stepOrder}. {task.title}
            </button>
            <div className="mt-1 flex flex-wrap items-center gap-x-1.5 gap-y-0.5 text-xs text-slate-500">
              <button
                type="button"
                onClick={() => onSelectClient(task.clientId)}
                className="font-medium text-slate-700 hover:text-blue-700 hover:underline cursor-pointer text-left"
              >
                {client?.name || 'Doanh nghiệp'}
              </button>
              <span aria-hidden="true">·</span>
              <span className="font-mono">{task.periodKey}</span>
              {showDueHint && diff !== null && (
                <>
                  <span aria-hidden="true">·</span>
                  <span
                    className={
                      diff < 0
                        ? 'font-semibold text-red-600'
                        : diff === 0
                        ? 'font-semibold text-blue-700'
                        : 'font-medium text-amber-700'
                    }
                  >
                    {diff < 0
                      ? `Trễ ${Math.abs(diff)} ngày`
                      : diff === 0
                      ? 'Hạn hôm nay'
                      : `Còn ${diff} ngày`}
                  </span>
                </>
              )}
            </div>
          </div>
          <span
            className={`font-mono text-xs tabular-nums shrink-0 ${
              overdue ? 'font-semibold text-red-600' : 'text-slate-600'
            }`}
          >
            Hạn {formatDateVN(task.dueDate).slice(0, 5)}
          </span>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
          <div>
            <label className="block text-[11px] font-medium text-slate-500 mb-1">
              Hoàn thành thực tế
            </label>
            {canEditTasks ? (
              <div className="space-y-1">
                <input
                  type="date"
                  value={task.completedAt || ''}
                  aria-label={`Ngày hoàn thành thực tế: ${task.title}`}
                  onChange={(e) => {
                    const val = e.target.value;
                    if (val && !/^\d{4}-\d{2}-\d{2}$/.test(val)) return;
                    onUpdateCompletedDate(task, val);
                  }}
                  className={`h-10 w-full rounded-lg border bg-white px-3 font-mono text-sm tabular-nums focus:border-blue-600 focus:outline-none ${
                    isLate
                      ? 'border-red-200 text-red-700'
                      : task.completedAt
                      ? 'border-emerald-200 text-emerald-800'
                      : 'border-slate-200 text-slate-600'
                  }`}
                />
                {hint && <p className={`text-xs font-medium ${hint.cls}`}>{hint.text}</p>}
              </div>
            ) : (
              <p
                className={`font-mono text-sm tabular-nums ${
                  isLate ? 'font-semibold text-red-600' : 'text-slate-700'
                }`}
              >
                {task.completedAt ? formatDateVN(task.completedAt) : '—'}
              </p>
            )}
          </div>

          <div>
            <label className="block text-[11px] font-medium text-slate-500 mb-1">
              Trạng thái
            </label>
            {canEditTasks ? (
              <select
                value={task.status}
                onChange={(e) => onQuickStatusChange(task, e.target.value as TaskStatus)}
                className={`h-10 w-full rounded-lg border border-slate-200 bg-white px-3 text-sm font-semibold focus:border-blue-600 focus:outline-none ${TASK_STATUS_STYLE[task.status]}`}
              >
                {TASK_STATUSES.map((st) => (
                  <option key={st} value={st} className="text-slate-900">
                    {st}
                  </option>
                ))}
              </select>
            ) : (
              <span className={`inline-block py-2 text-sm font-semibold ${TASK_STATUS_STYLE[task.status]}`}>
                {task.status}
              </span>
            )}
          </div>
        </div>
      </div>
    );
  };

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight text-slate-900">
            Kế hoạch cá nhân
          </h1>
          <p className="mt-1 text-sm text-slate-500">
            {activeMember
              ? `${activeMember.name} · ${activeMember.position} · ${formatWeekRange(weekKey)}`
              : formatWeekRange(weekKey)}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {isAdmin && members.length > 0 && (
            <select
              value={activeMember?.id || ''}
              onChange={(e) => setSelectedMemberId(e.target.value)}
              className="h-10 sm:h-9 w-full sm:w-auto rounded-lg border border-slate-200 bg-white px-3 text-sm sm:text-xs font-medium text-slate-700 focus:border-blue-600 focus:outline-none"
            >
              {members.map((m) => (
                <option key={m.id} value={m.id}>
                  {m.name}
                </option>
              ))}
            </select>
          )}
          {myClients.length > 0 && (
            <select
              value={clientFilter}
              onChange={(e) => setClientFilter(e.target.value)}
              aria-label="Lọc theo doanh nghiệp"
              className="h-10 sm:h-9 w-full sm:w-auto sm:max-w-[220px] rounded-lg border border-slate-200 bg-white px-3 text-sm sm:text-xs font-medium text-slate-700 focus:border-blue-600 focus:outline-none"
            >
              <option value="all">Tất cả DN phụ trách ({myClients.length})</option>
              {myClients.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.name}
                </option>
              ))}
            </select>
          )}
          <PeriodSelector periodKey={periodKey} onChange={onChangePeriod} label="Kỳ" />
          <div className="inline-flex h-10 sm:h-9 items-center rounded-lg border border-slate-200 bg-white">
            <button
              type="button"
              onClick={() => onChangeWeek(shiftISOWeek(weekKey, -1))}
              className="flex h-full w-9 sm:w-8 items-center justify-center text-slate-500 hover:bg-slate-50 rounded-l-lg cursor-pointer"
              aria-label="Tuần trước"
            >
              <ChevronLeft className="h-4 w-4" />
            </button>
            <span className="px-3 font-mono text-xs font-semibold text-slate-900 border-x border-slate-100 whitespace-nowrap">
              {weekKey}
            </span>
            <button
              type="button"
              onClick={() => onChangeWeek(shiftISOWeek(weekKey, 1))}
              className="flex h-full w-9 sm:w-8 items-center justify-center text-slate-500 hover:bg-slate-50 rounded-r-lg cursor-pointer"
              aria-label="Tuần sau"
            >
              <ChevronRight className="h-4 w-4" />
            </button>
          </div>
          {weekKey !== getCurrentISOWeek() && (
            <button
              type="button"
              onClick={() => onChangeWeek(getCurrentISOWeek())}
              className="h-10 sm:h-9 rounded-lg border border-slate-200 bg-white px-3 text-xs font-medium text-slate-700 hover:bg-slate-50 cursor-pointer whitespace-nowrap"
            >
              Tuần này
            </button>
          )}
          <button
            type="button"
            disabled={exportingPdf}
            onClick={handleExportPdf}
            className="inline-flex h-10 sm:h-9 items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 text-xs font-semibold text-slate-700 hover:bg-slate-50 disabled:opacity-60 cursor-pointer whitespace-nowrap"
          >
            <FileDown className="h-3.5 w-3.5 text-red-600" />
            {exportingPdf ? 'Đang tạo PDF...' : 'Xuất PDF'}
          </button>
          {canSendPdfTelegram && (
            <button
              type="button"
              disabled={sendingPdfTg}
              onClick={handleSendPdfTelegram}
              className="inline-flex h-10 sm:h-9 items-center gap-1.5 rounded-lg bg-blue-700 px-3 text-xs font-semibold text-white hover:bg-blue-800 disabled:opacity-60 cursor-pointer whitespace-nowrap"
            >
              <Send className="h-3.5 w-3.5" />
              {sendingPdfTg ? 'Đang gửi...' : 'Gửi PDF Telegram'}
            </button>
          )}
          {canEditTasks && onOpenPersonalSettings && (
            <button
              type="button"
              onClick={onOpenPersonalSettings}
              className="inline-flex h-10 sm:h-9 items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 text-xs font-semibold text-slate-700 hover:bg-slate-50 cursor-pointer whitespace-nowrap"
            >
              <Send className="h-3.5 w-3.5 text-blue-700" />
              Lịch gửi Telegram
            </button>
          )}
        </div>
      </div>

      {/* No member linked notice */}
      {!activeMember && (
        <div className="rounded-xl border border-amber-200 bg-amber-50 px-5 py-4 text-sm text-amber-900">
          Chưa tìm thấy hồ sơ nhân sự khớp với email{' '}
          <strong className="font-mono">{currentUser.email}</strong>. Quản trị viên hãy thêm nhân sự
          có cùng email trong mục <strong>Nhân sự</strong> để tự động liên kết công việc cá nhân.
        </div>
      )}

      {/* Pinned Manager Weekly Directive (read-only) */}
      {hasManagerDirective && managerPlan && (
        <section className="rounded-xl border border-blue-200 bg-blue-50/40 px-5 py-4 space-y-2.5">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <Megaphone className="h-4 w-4 text-blue-700 shrink-0" />
              <h2 className="text-sm font-semibold text-blue-950">
                Chỉ đạo tuần của quản lý ({weekKey})
              </h2>
            </div>
            {managerPlan.updatedByName && (
              <span className="text-[11px] text-blue-800/80">
                Cập nhật bởi {managerPlan.updatedByName}
              </span>
            )}
          </div>
          <div className="grid grid-cols-1 gap-3 md:grid-cols-3 text-xs text-slate-800">
            {managerPlan.focus?.trim() && (
              <div>
                <p className="font-semibold text-blue-900">Trọng tâm</p>
                <p className="mt-0.5 leading-relaxed whitespace-pre-line">{managerPlan.focus}</p>
              </div>
            )}
            {managerPlan.goals?.trim() && (
              <div>
                <p className="font-semibold text-blue-900">Mục tiêu chung</p>
                <p className="mt-0.5 leading-relaxed whitespace-pre-line">{managerPlan.goals}</p>
              </div>
            )}
            {managerPlan.blockers?.trim() && (
              <div>
                <p className="font-semibold text-amber-900">Lưu ý / Vướng mắc</p>
                <p className="mt-0.5 leading-relaxed whitespace-pre-line text-amber-950">
                  {managerPlan.blockers}
                </p>
              </div>
            )}
          </div>
        </section>
      )}

      {/* KPI Strip */}
      <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 rounded-xl border border-slate-200 bg-white divide-y sm:divide-y-0 sm:divide-x divide-slate-200">
        <div className="p-4 sm:p-5">
          <p className="text-xs font-medium text-slate-500">Đang phụ trách</p>
          <p className="mt-1.5 font-mono text-2xl font-semibold text-slate-900 tabular-nums">
            {openTasks.length}
          </p>
          <p className="mt-1 text-xs text-slate-500 tabular-nums">
            Trên {visibleClients.length} DN · {missingTaxCount} DN chưa nhập thuế kỳ T
          </p>
        </div>
        <div className="p-4 sm:p-5">
          <p className="text-xs font-medium text-slate-500">Công việc trong tuần</p>
          <p className="mt-1.5 font-mono text-2xl font-semibold text-blue-700 tabular-nums">
            {inProgressTasks.length}
          </p>
          <p className="mt-1 text-xs text-slate-500 tabular-nums">
            Việc đang thực hiện · {inProgressTasks.filter((t) => t.dueDate && t.dueDate >= weekStart && t.dueDate <= weekEnd).length} đến hạn tuần này
          </p>
        </div>
        <div className="p-4 sm:p-5">
          <p className="text-xs font-medium text-slate-500">Đến hạn trong tuần</p>
          <p
            className={`mt-1.5 font-mono text-2xl font-semibold tabular-nums ${
              weekDueOpenTasks.length > 0 ? 'text-amber-700' : 'text-emerald-700'
            }`}
          >
            {weekDueOpenTasks.length}
          </p>
          <p className="mt-1 text-xs text-slate-500 tabular-nums">
            {weekDueTasks.filter((t) => t.status === 'Hoàn thành').length}/{weekDueTasks.length} đã xong tuần · Sau tuần: {upcomingTasks.length}
          </p>
        </div>
        <div className="p-4 sm:p-5">
          <p className="text-xs font-medium text-slate-500">Quá hạn / Chờ khách</p>
          <p className="mt-1.5 font-mono text-2xl font-semibold text-red-600 tabular-nums">
            {overdueTasks.length}
            <span className="mx-1.5 font-normal text-slate-300">/</span>
            <span className="text-amber-700">{waitingTasks.length}</span>
          </p>
          <p className="mt-1 text-xs text-slate-500 tabular-nums">
            {weekAlertTasks.length} việc cần xử lý ngay trong tuần
          </p>
        </div>
      </div>

      {/* Visual Summary: Status Distribution Bar + Compact Period Mini-Timeline */}
      <div className="grid grid-cols-1 gap-6 xl:grid-cols-12 items-stretch">
        <section className="xl:col-span-5 flex flex-col justify-between rounded-xl border border-slate-200 bg-white p-5 space-y-4">
          <div className="flex items-start justify-between gap-2">
            <div>
              <h2 className="text-sm font-semibold text-slate-900">
                Phân bổ trạng thái công việc
              </h2>
              <p className="text-xs text-slate-500 mt-0.5">
                {barIsPeriodScoped
                  ? `Số liệu riêng ${formatPeriodLabel(periodKey)}`
                  : 'Toàn bộ đầu việc đang phụ trách'}
              </p>
            </div>
            <span className="font-mono text-xs font-semibold text-slate-700 tabular-nums shrink-0">
              {statusStats.total > 0
                ? `${Math.round((statusStats.done / statusStats.total) * 100)}%`
                : '0%'}
            </span>
          </div>

          <div className="space-y-3">
            <div className="flex h-3 w-full overflow-hidden rounded-full bg-slate-100">
              {statusStats.total > 0 && (
                <>
                  {statusStats.done > 0 && (
                    <div
                      className="h-full bg-emerald-600 transition-all"
                      style={{ width: `${(statusStats.done / statusStats.total) * 100}%` }}
                      title={`Hoàn thành: ${statusStats.done}`}
                    />
                  )}
                  {statusStats.inProgress > 0 && (
                    <div
                      className="h-full bg-blue-600 transition-all"
                      style={{ width: `${(statusStats.inProgress / statusStats.total) * 100}%` }}
                      title={`Đang thực hiện: ${statusStats.inProgress}`}
                    />
                  )}
                  {statusStats.waiting > 0 && (
                    <div
                      className="h-full bg-amber-500 transition-all"
                      style={{ width: `${(statusStats.waiting / statusStats.total) * 100}%` }}
                      title={`Chờ khách: ${statusStats.waiting}`}
                    />
                  )}
                  {statusStats.overdueTodo > 0 && (
                    <div
                      className="h-full bg-red-500 transition-all"
                      style={{ width: `${(statusStats.overdueTodo / statusStats.total) * 100}%` }}
                      title={`Quá hạn: ${statusStats.overdueTodo}`}
                    />
                  )}
                  {statusStats.todo > 0 && (
                    <div
                      className="h-full bg-slate-300 transition-all"
                      style={{ width: `${(statusStats.todo / statusStats.total) * 100}%` }}
                      title={`Cần làm: ${statusStats.todo}`}
                    />
                  )}
                </>
              )}
            </div>

            <div className="grid grid-cols-2 sm:grid-cols-3 gap-x-4 gap-y-1.5 text-xs">
              {[
                { label: 'Hoàn thành', count: statusStats.done, color: 'bg-emerald-600' },
                { label: 'Đang làm', count: statusStats.inProgress, color: 'bg-blue-600' },
                { label: 'Chờ khách', count: statusStats.waiting, color: 'bg-amber-500' },
                { label: 'Quá hạn', count: statusStats.overdueTodo, color: 'bg-red-500' },
                { label: 'Cần làm', count: statusStats.todo, color: 'bg-slate-300' },
              ].map((item) => (
                <div key={item.label} className="flex items-center justify-between gap-2">
                  <span className="flex items-center gap-1.5 text-slate-600 truncate">
                    <span className={`h-2 w-2 rounded-sm shrink-0 ${item.color}`} />
                    {item.label}
                  </span>
                  <span className="font-mono font-semibold text-slate-900 tabular-nums">
                    {item.count}
                  </span>
                </div>
              ))}
            </div>
          </div>
        </section>

        <section className="xl:col-span-7 flex flex-col justify-between rounded-xl border border-slate-200 bg-white p-5 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <h2 className="text-sm font-semibold text-slate-900">
                Mốc hạn chót chu kỳ {formatPeriodLabel(periodKey)}
              </h2>
              <p className="text-xs text-slate-500 mt-0.5">
                Lộ trình chuẩn từ 29 tháng T đến 25 tháng T+1 kèm tiến độ còn lại
              </p>
            </div>
            <span className="text-[11px] font-mono text-slate-500 tabular-nums">
              Hôm nay: {formatDateVN(today).slice(0, 5)}
            </span>
          </div>

          {/* Mobile 2-col Milestone Grid (< md) */}
          <div className="grid grid-cols-2 gap-2.5 md:hidden">
            {milestones.map((ms, idx) => {
              const isTodayBand = idx === todayMilestoneIdx;
              const allDone = ms.total > 0 && ms.done === ms.total;
              const hasOverdue = ms.overdue > 0;
              const remaining = ms.total - ms.done;
              const borderCls = isTodayBand
                ? 'border-blue-300 bg-blue-50/40'
                : hasOverdue
                ? 'border-red-200 bg-red-50/30'
                : allDone
                ? 'border-emerald-200 bg-emerald-50/30'
                : 'border-slate-200 bg-slate-50/40';
              return (
                <div key={ms.key} className={`rounded-lg border p-3 space-y-1 ${borderCls}`}>
                  <div className="flex items-center justify-between gap-1.5">
                    <span className="font-mono text-xs font-semibold text-slate-900 tabular-nums">
                      {ms.dueLabel}
                    </span>
                    <span className="font-mono text-[11px] font-medium text-slate-500">
                      B{ms.steps.join('·')}
                    </span>
                  </div>
                  <p className="text-xs font-medium text-slate-700 leading-snug">{ms.label}</p>
                  <p
                    className={`text-xs font-semibold tabular-nums ${
                      ms.total === 0
                        ? 'text-slate-400'
                        : allDone
                        ? 'text-emerald-700'
                        : hasOverdue
                        ? 'text-red-600'
                        : 'text-slate-700'
                    }`}
                  >
                    {ms.total === 0
                      ? 'K.ÁD / trống'
                      : allDone
                      ? `Xong ${ms.done}/${ms.total}`
                      : `Còn ${remaining}/${ms.total}`}
                    {isTodayBand ? ' · Mốc tới' : ''}
                  </p>
                </div>
              );
            })}
          </div>

          <div className="hidden md:block overflow-x-auto pb-1">
            <div className="min-w-[540px] relative">
              <div
                className="absolute top-[11px] left-[8%] right-[8%] h-0.5 bg-slate-200"
                aria-hidden="true"
              />
              <div className="grid grid-cols-6 gap-2 relative">
                {milestones.map((ms, idx) => {
                  const isTodayBand = idx === todayMilestoneIdx;
                  const allDone = ms.total > 0 && ms.done === ms.total;
                  const hasOverdue = ms.overdue > 0;
                  const remaining = ms.total - ms.done;
                  const nodeColor =
                    ms.total === 0
                      ? 'bg-white border-slate-200'
                      : allDone
                      ? 'bg-emerald-600 border-emerald-600'
                      : hasOverdue
                      ? 'bg-red-500 border-red-500'
                      : ms.waiting > 0
                      ? 'bg-amber-500 border-amber-500'
                      : 'bg-blue-600 border-blue-600';

                  return (
                    <div key={ms.key} className="flex flex-col items-center text-center">
                      <div
                        className={`h-6 w-6 rounded-full border-2 flex items-center justify-center z-10 ${nodeColor} ${
                          isTodayBand ? 'ring-4 ring-blue-100' : ''
                        }`}
                      >
                        <span
                          className={`font-mono text-[10px] font-semibold leading-none ${
                            ms.total === 0 ? 'text-slate-400' : 'text-white'
                          }`}
                        >
                          {ms.steps.length === 1 ? ms.steps[0] : '2·3'}
                        </span>
                      </div>
                      <p className="mt-2 font-mono text-xs font-semibold text-slate-900 tabular-nums">
                        {ms.dueLabel}
                      </p>
                      <p className="mt-0.5 text-[11px] text-slate-600 leading-tight px-0.5">
                        {ms.label}
                      </p>
                      <p
                        className={`mt-1 text-[11px] font-medium tabular-nums ${
                          ms.total === 0
                            ? 'text-slate-400'
                            : allDone
                            ? 'text-emerald-700'
                            : hasOverdue
                            ? 'text-red-600'
                            : 'text-slate-700'
                        }`}
                      >
                        {ms.total === 0
                          ? 'K.ÁD / trống'
                          : allDone
                          ? `Xong ${ms.done}/${ms.total}`
                          : `Còn ${remaining}/${ms.total}`}
                      </p>
                      {isTodayBand && (
                        <span className="mt-0.5 text-[10px] font-semibold text-blue-700">
                          Mốc kế tiếp
                        </span>
                      )}
                    </div>
                  );
                })}
              </div>
            </div>
          </div>
        </section>
      </div>

      {/* Weekly Deadline Warning: Overdue & Due inside selected week */}
      {weekAlertTasks.length > 0 && (
        <section
          className={`rounded-xl border bg-white overflow-hidden ${
            overdueTasks.length > 0 ? 'border-red-200' : 'border-amber-200'
          }`}
        >
          <div
            className={`flex flex-wrap items-center justify-between gap-2 border-b px-5 py-3.5 ${
              overdueTasks.length > 0
                ? 'border-red-100 bg-red-50/70'
                : 'border-amber-100 bg-amber-50/70'
            }`}
          >
            <div className="flex items-center gap-2">
              <AlertCircle
                className={`h-4 w-4 shrink-0 ${
                  overdueTasks.length > 0 ? 'text-red-600' : 'text-amber-700'
                }`}
              />
              <h2
                className={`text-sm font-semibold ${
                  overdueTasks.length > 0 ? 'text-red-900' : 'text-amber-900'
                }`}
              >
                {weekDueOpenTasks.length > 0
                  ? `Cảnh báo: Trong tuần có ${weekDueOpenTasks.length} việc đến hạn`
                  : `Cảnh báo: Có ${overdueTasks.length} việc đang quá hạn`}
              </h2>
            </div>
            <span
              className={`text-xs font-medium ${
                overdueTasks.length > 0 ? 'text-red-700' : 'text-amber-800'
              }`}
            >
              {overdueTasks.length > 0 ? `${overdueTasks.length} quá hạn · ` : ''}
              {weekDueOpenTasks.length} đến hạn tuần ({formatDateVN(weekStart).slice(0, 5)}–{formatDateVN(weekEnd).slice(0, 5)})
            </span>
          </div>
          <div className="md:hidden divide-y divide-slate-100">
            {weekAlertTasks.map((task) => renderMobileTaskCard(task, true))}
          </div>
          <div className="hidden md:block overflow-x-auto">
            <table className="w-full text-sm">
              <thead>
                <tr className="border-b border-slate-100 text-left text-xs font-medium text-slate-500">
                  <th className="py-2 pl-4 pr-3">Đầu việc &amp; Doanh nghiệp</th>
                  <th className="py-2 px-3 whitespace-nowrap">Hạn chót</th>
                  <th className="py-2 px-2.5 whitespace-nowrap">HT thực tế</th>
                  <th className="py-2 pl-3 pr-4 text-right whitespace-nowrap">Cập nhật</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {weekAlertTasks.map((task) => renderTaskRow(task, true))}
              </tbody>
            </table>
          </div>
        </section>
      )}

      {/* Per-Company Progress Matrix */}
      <section className="rounded-xl border border-slate-200 bg-white overflow-hidden">
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-100 px-5 py-3.5">
          <div className="flex items-center gap-2">
            <Building2 className="h-4 w-4 text-blue-700 shrink-0" />
            <div>
              <h2 className="text-sm font-semibold text-slate-900">
                Tiến độ theo từng công ty phụ trách ({visibleClients.length})
              </h2>
              <p className="text-[11px] text-slate-500 mt-0.5">
                {formatPeriodLabel(periodKey)} · Theo dõi đủ 7 bước, người liên hệ đòi chứng từ và tình trạng nhập thuế mục 8
              </p>
            </div>
          </div>
          <div className="flex items-center gap-3 text-[11px] text-slate-500">
            <span>B1: BH</span>
            <span>B2: CTừ</span>
            <span>B3: Lương</span>
            <span>B4: NH</span>
            <span>B5: BC.T</span>
            <span>B6: TK</span>
            <span>B7: Quý</span>
          </div>
        </div>

        {/* Mobile Company Progress Cards (< md) */}
        <div className="md:hidden">
          {visibleClients.length === 0 ? (
            <p className="px-5 py-8 text-center text-sm text-slate-500">
              Chưa có doanh nghiệp nào được phân công cho nhân sự này.
            </p>
          ) : (
            <div className="divide-y divide-slate-100">
              {visibleClients.map((client) => {
                const rowTasks = tasksByClientPeriod.get(`${client.id}__${periodKey}`) || [];
                const applicable = rowTasks.filter((t) => t.status !== 'Không áp dụng');
                const done = applicable.filter((t) => t.status === 'Hoàn thành').length;
                const taxRec = taxByClientPeriod.get(client.id);
                const taxTotals = taxRec ? computeTaxTotals(taxRec) : null;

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
                        <div className="mt-0.5 flex flex-wrap items-center gap-x-2 text-xs text-slate-500">
                          <span>{client.taxCycle === 'monthly' ? 'Khai tháng' : 'Khai quý'}</span>
                          {client.contactPhone && (
                            <a
                              href={`tel:${client.contactPhone}`}
                              className="inline-flex items-center gap-1 font-medium text-blue-700"
                            >
                              <Phone className="h-3 w-3 shrink-0" />
                              {[client.contactName, client.contactPhone].filter(Boolean).join(' ')}
                            </a>
                          )}
                        </div>
                      </div>
                      <div className="text-right shrink-0">
                        <span className="font-mono text-sm font-semibold text-slate-900 tabular-nums">
                          {applicable.length > 0 ? `${done}/${applicable.length}` : '—'}
                        </span>
                      </div>
                    </div>

                    <div className="grid grid-cols-2 gap-2">
                      {orderedSteps.map((tpl) => {
                        const task = rowTasks.find((t) => t.stepOrder === tpl.stepOrder);
                        if (!task) {
                          return (
                            <div
                              key={tpl.stepOrder}
                              className="rounded-lg border border-slate-100 bg-slate-50 px-2.5 py-2 text-xs text-slate-400"
                            >
                              B{tpl.stepOrder}. {tpl.title}: —
                            </div>
                          );
                        }
                        const overdue = isTaskOverdue(task, today);
                        return (
                          <div
                            key={tpl.stepOrder}
                            className={`rounded-lg border p-2 space-y-1 ${
                              overdue ? 'border-red-300 bg-red-50/30' : 'border-slate-200 bg-slate-50/40'
                            }`}
                          >
                            <button
                              type="button"
                              onClick={() => onEditTask(task)}
                              className="block w-full text-left text-xs font-medium text-slate-800 truncate cursor-pointer"
                            >
                              B{tpl.stepOrder}. {tpl.title}
                            </button>
                            {canEditTasks ? (
                              <select
                                value={task.status}
                                onChange={(e) =>
                                  onQuickStatusChange(task, e.target.value as TaskStatus)
                                }
                                className={`h-9 w-full rounded border px-2 text-xs font-semibold focus:border-blue-600 focus:outline-none ${MATRIX_CELL_BG[task.status]}`}
                              >
                                {TASK_STATUSES.map((st) => (
                                  <option key={st} value={st} className="text-slate-900 bg-white">
                                    {st}
                                  </option>
                                ))}
                              </select>
                            ) : (
                              <span
                                className={`inline-block rounded border px-2 py-1 text-xs font-semibold ${MATRIX_CELL_BG[task.status]}`}
                              >
                                {task.status}
                              </span>
                            )}
                          </div>
                        );
                      })}
                      {/* Step 8 Tax Box */}
                      <button
                        type="button"
                        onClick={() => onAddOrEditTax(client.id, taxRec)}
                        disabled={!taxRec && !canEditTasks}
                        className="rounded-lg border border-slate-200 bg-white p-2 text-left flex flex-col justify-between cursor-pointer hover:bg-slate-50"
                      >
                        <span className="text-xs font-medium text-slate-600">B8. Thuế kỳ T</span>
                        {taxRec && taxTotals ? (
                          <span
                            className={`font-mono text-xs font-semibold tabular-nums ${
                              taxTotals.remaining > 0 ? 'text-red-600' : 'text-emerald-700'
                            }`}
                          >
                            {taxTotals.remaining > 0
                              ? `Còn ${formatVNDCompact(taxTotals.remaining)}`
                              : 'Đã nộp đủ'}
                          </span>
                        ) : (
                          <span className="inline-flex items-center gap-1 text-xs font-semibold text-amber-800">
                            <Landmark className="h-3 w-3 shrink-0" />
                            Chưa nhập
                          </span>
                        )}
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>

        <div className="hidden md:block overflow-x-auto">
          {visibleClients.length === 0 ? (
            <p className="px-5 py-8 text-center text-sm text-slate-500">
              Chưa có doanh nghiệp nào được phân công cho nhân sự này.
            </p>
          ) : (
            <table className="w-full text-sm">
              <thead>
                <tr className="border-b border-slate-100 bg-slate-50/70 text-left text-xs font-medium text-slate-500">
                  <th className="py-2.5 pl-4 pr-3 min-w-[210px]">Doanh nghiệp &amp; Liên hệ</th>
                  <th className="py-2.5 px-2 text-center whitespace-nowrap">Tiến độ</th>
                  {orderedSteps.map((tpl) => (
                    <th
                      key={tpl.stepOrder}
                      className="py-2.5 px-1.5 text-center whitespace-nowrap"
                      title={`${tpl.stepOrder}. ${tpl.title}`}
                    >
                      B{tpl.stepOrder}
                    </th>
                  ))}
                  <th className="py-2.5 pl-2 pr-4 text-right whitespace-nowrap">Thuế kỳ T</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {visibleClients.map((client) => {
                  const rowTasks = tasksByClientPeriod.get(`${client.id}__${periodKey}`) || [];
                  const applicable = rowTasks.filter((t) => t.status !== 'Không áp dụng');
                  const done = applicable.filter((t) => t.status === 'Hoàn thành').length;
                  const pct =
                    applicable.length > 0 ? Math.round((done / applicable.length) * 100) : 0;
                  const taxRec = taxByClientPeriod.get(client.id);
                  const taxTotals = taxRec ? computeTaxTotals(taxRec) : null;

                  return (
                    <tr key={client.id} className="hover:bg-slate-50/60 transition-colors">
                      <td className="py-3 pl-4 pr-3">
                        <button
                          type="button"
                          onClick={() => onSelectClient(client.id)}
                          className="text-left font-semibold text-slate-900 hover:text-blue-700 cursor-pointer block leading-snug"
                        >
                          {client.name}
                        </button>
                        <div className="mt-0.5 flex flex-wrap items-center gap-x-1.5 text-[11px] text-slate-500">
                          <span>{client.taxCycle === 'monthly' ? 'Khai tháng' : 'Khai quý'}</span>
                          {(client.contactName || client.contactPhone) && (
                            <>
                              <span aria-hidden="true">·</span>
                              <span className="inline-flex items-center gap-1">
                                <Phone className="h-2.5 w-2.5 shrink-0" />
                                {[client.contactName, client.contactPhone]
                                  .filter(Boolean)
                                  .join(' ')}
                              </span>
                            </>
                          )}
                        </div>
                      </td>

                      <td className="py-3 px-2 text-center whitespace-nowrap">
                        <div className="flex flex-col items-center gap-1">
                          <span className="font-mono text-[11px] font-semibold text-slate-700 tabular-nums">
                            {applicable.length > 0 ? `${done}/${applicable.length}` : '—'}
                          </span>
                          <div className="h-1.5 w-12 rounded-full bg-slate-100 overflow-hidden">
                            <div
                              className={`h-full rounded-full ${
                                pct === 100 && applicable.length > 0
                                  ? 'bg-emerald-600'
                                  : pct > 0
                                  ? 'bg-blue-600'
                                  : 'bg-slate-200'
                              }`}
                              style={{ width: `${pct}%` }}
                            />
                          </div>
                        </div>
                      </td>

                      {orderedSteps.map((tpl) => {
                        const task = rowTasks.find((t) => t.stepOrder === tpl.stepOrder);
                        if (!task) {
                          return (
                            <td key={tpl.stepOrder} className="py-3 px-1.5 text-center">
                              <span className="text-[11px] text-slate-300">—</span>
                            </td>
                          );
                        }
                        const overdue = isTaskOverdue(task, today);
                        return (
                          <td key={tpl.stepOrder} className="py-3 px-1 text-center whitespace-nowrap">
                            {canEditTasks ? (
                              <select
                                value={task.status}
                                onChange={(e) =>
                                  onQuickStatusChange(task, e.target.value as TaskStatus)
                                }
                                title={`${tpl.stepOrder}. ${tpl.title} · Hạn ${formatDateVN(task.dueDate)}`}
                                className={`h-7 w-[60px] rounded border px-1 text-[11px] font-semibold focus:border-blue-600 focus:outline-none ${
                                  MATRIX_CELL_BG[task.status]
                                } ${overdue ? 'ring-1 ring-red-400' : ''}`}
                              >
                                {TASK_STATUSES.map((st) => (
                                  <option key={st} value={st} className="text-slate-900 bg-white">
                                    {MATRIX_SHORT[st]}
                                  </option>
                                ))}
                              </select>
                            ) : (
                              <span
                                className={`inline-block rounded border px-1.5 py-0.5 text-[11px] font-semibold ${
                                  MATRIX_CELL_BG[task.status]
                                }`}
                              >
                                {MATRIX_SHORT[task.status]}
                              </span>
                            )}
                          </td>
                        );
                      })}

                      <td className="py-3 pl-2 pr-4 text-right whitespace-nowrap">
                        {taxRec && taxTotals ? (
                          <button
                            type="button"
                            onClick={() => onAddOrEditTax(client.id, taxRec)}
                            className="inline-flex flex-col items-end cursor-pointer hover:underline"
                          >
                            <span
                              className={`font-mono text-[11px] font-semibold tabular-nums ${
                                taxTotals.remaining > 0 ? 'text-red-600' : 'text-emerald-700'
                              }`}
                            >
                              {taxTotals.remaining > 0
                                ? `Còn ${formatVNDCompact(taxTotals.remaining)}`
                                : 'Đã nộp đủ'}
                            </span>
                            <span className="text-[10px] text-slate-400 tabular-nums">
                              Tạm {formatVNDCompact(taxTotals.totalEstimated)}
                            </span>
                          </button>
                        ) : (
                          <button
                            type="button"
                            onClick={() => onAddOrEditTax(client.id)}
                            disabled={!canEditTasks}
                            className="inline-flex items-center gap-1 rounded-md border border-amber-200 bg-amber-50 px-2 py-1 text-[11px] font-semibold text-amber-800 hover:bg-amber-100 disabled:opacity-60 cursor-pointer"
                          >
                            <Landmark className="h-3 w-3 shrink-0" />
                            Chưa nhập
                          </button>
                        )}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          )}
        </div>
      </section>

      {/* Split: Active tasks (Công việc trong tuần) & Upcoming tasks */}
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-2 items-stretch">
        <section className="flex flex-col rounded-xl border border-slate-200 bg-white overflow-hidden">
          <div className="flex items-center justify-between border-b border-slate-100 px-5 py-3.5">
            <div className="flex items-center gap-2">
              <CalendarDays className="h-4 w-4 text-blue-700 shrink-0" />
              <h2 className="text-sm font-semibold text-slate-900">
                Công việc trong tuần ({inProgressTasks.length})
              </h2>
            </div>
            <span className="text-[11px] font-medium text-blue-700">
              Việc đang thực hiện
            </span>
          </div>
          <div className="md:hidden divide-y divide-slate-100 flex-1">
            {inProgressTasks.length === 0 ? (
              <p className="px-5 py-8 text-center text-sm text-slate-500">
                Chưa có đầu việc nào ở trạng thái Đang thực hiện.
              </p>
            ) : (
              inProgressTasks.map((task) => renderMobileTaskCard(task, true))
            )}
          </div>
          <div className="hidden md:block overflow-x-auto flex-1">
            {inProgressTasks.length === 0 ? (
              <p className="px-5 py-8 text-center text-sm text-slate-500">
                Chưa có đầu việc nào ở trạng thái Đang thực hiện.
              </p>
            ) : (
              <table className="w-full text-sm">
                <thead>
                  <tr className="border-b border-slate-100 text-left text-xs font-medium text-slate-500">
                    <th className="py-2 pl-4 pr-3">Đầu việc</th>
                    <th className="py-2 px-3 whitespace-nowrap">Hạn</th>
                    <th className="py-2 px-2.5 whitespace-nowrap">HT thực tế</th>
                    <th className="py-2 pl-3 pr-4 text-right whitespace-nowrap">Trạng thái</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {inProgressTasks.map((task) => renderTaskRow(task, true))}
                </tbody>
              </table>
            )}
          </div>
        </section>

        <section className="flex flex-col rounded-xl border border-slate-200 bg-white overflow-hidden">
          <div className="flex items-center justify-between border-b border-slate-100 px-5 py-3.5">
            <div className="flex items-center gap-2">
              <CalendarClock className="h-4 w-4 text-slate-500 shrink-0" />
              <h2 className="text-sm font-semibold text-slate-900">
                Công việc sắp tới ({upcomingTasks.length})
              </h2>
            </div>
            <span className="text-[11px] text-slate-400">
              Sau {formatDateVN(weekEnd)}
            </span>
          </div>
          <div className="md:hidden divide-y divide-slate-100 flex-1">
            {upcomingTasks.length === 0 ? (
              <p className="px-5 py-8 text-center text-sm text-slate-500">
                Chưa có công việc nào sắp đến hạn sau tuần này.
              </p>
            ) : (
              upcomingTasks.slice(0, 12).map((task) => renderMobileTaskCard(task))
            )}
          </div>
          <div className="hidden md:block overflow-x-auto flex-1">
            {upcomingTasks.length === 0 ? (
              <p className="px-5 py-8 text-center text-sm text-slate-500">
                Chưa có công việc nào sắp đến hạn sau tuần này.
              </p>
            ) : (
              <table className="w-full text-sm">
                <thead>
                  <tr className="border-b border-slate-100 text-left text-xs font-medium text-slate-500">
                    <th className="py-2 pl-4 pr-3">Đầu việc</th>
                    <th className="py-2 px-3 whitespace-nowrap">Hạn</th>
                    <th className="py-2 px-2.5 whitespace-nowrap">HT thực tế</th>
                    <th className="py-2 pl-3 pr-4 text-right whitespace-nowrap">Trạng thái</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {upcomingTasks.slice(0, 12).map((task) => renderTaskRow(task))}
                </tbody>
              </table>
            )}
          </div>
        </section>
      </div>

      {/* Personal Kanban Board */}
      <section className="space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h2 className="text-base font-semibold text-slate-900">
              Bảng Kanban cá nhân
            </h2>
            <p className="text-xs text-slate-500 mt-0.5">
              Kéo thả thẻ giữa các cột hoặc đổi trạng thái trực tiếp để cập nhật tiến độ
              {clientFilter !== 'all' ? ` · Đang lọc: ${clientMap.get(clientFilter)?.name || ''}` : ''}
            </p>
          </div>
          <span className="text-xs text-slate-500 tabular-nums">
            Tổng {myTasks.length} đầu việc
          </span>
        </div>

        {/* Mobile Tabbed Single-Column Kanban (< md) */}
        <div className="md:hidden space-y-3">
          <div className="flex gap-1.5 overflow-x-auto pb-1">
            {TASK_STATUSES.map((st) => {
              const count = myTasks.filter((t) => t.status === st).length;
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
                  {KANBAN_SHORT[st]} ({count})
                </button>
              );
            })}
          </div>

          <div className="space-y-2.5">
            {(() => {
              const colTasks = myTasks.filter((t) => t.status === mobileKanbanTab);
              if (colTasks.length === 0) {
                return (
                  <div className="rounded-xl border border-slate-200 bg-white px-5 py-8 text-center text-sm text-slate-500">
                    Không có đầu việc ở trạng thái {mobileKanbanTab}.
                  </div>
                );
              }
              return colTasks.map((task) => {
                const client = clientMap.get(task.clientId);
                const overdue = isTaskOverdue(task, today);
                const completedLate =
                  task.status === 'Hoàn thành' &&
                  Boolean(task.completedAt) &&
                  Boolean(task.dueDate) &&
                  task.completedAt > task.dueDate;
                return (
                  <div
                    key={task.id}
                    className="rounded-xl border border-slate-200 bg-white p-4 space-y-2.5"
                  >
                    <button
                      type="button"
                      onClick={() => onEditTask(task)}
                      className="text-left w-full cursor-pointer"
                    >
                      <p className="text-xs text-slate-500 truncate">
                        {client?.name || 'Doanh nghiệp'} · {task.periodKey}
                      </p>
                      <p className="mt-0.5 text-[15px] font-semibold text-slate-900 leading-snug">
                        {task.stepOrder}. {task.title}
                      </p>
                    </button>
                    {(task.status === 'Chờ khách' || task.waitingCustomer) && (
                      <p className="inline-flex items-center gap-1 text-xs font-medium text-amber-700">
                        <Flag className="h-3.5 w-3.5 shrink-0" />
                        Chờ khách gửi chứng từ
                      </p>
                    )}
                    <div className="flex flex-wrap items-center justify-between gap-2 text-xs pt-1 border-t border-slate-100">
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
                            completedLate ? 'text-red-600' : 'text-emerald-700'
                          }`}
                        >
                          HT: {formatDateVN(task.completedAt)}
                        </span>
                      )}
                    </div>
                    {canEditTasks && (
                      <select
                        value={task.status}
                        onChange={(e) =>
                          onQuickStatusChange(task, e.target.value as TaskStatus)
                        }
                        className={`h-10 w-full rounded-lg border border-slate-200 bg-white px-3 text-sm font-semibold focus:outline-none ${TASK_STATUS_STYLE[task.status]}`}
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

        <div className="hidden md:grid grid-cols-1 gap-3.5 md:grid-cols-2 xl:grid-cols-5 items-start">
          {TASK_STATUSES.map((colStatus) => {
            const colTasks = myTasks.filter((t) => t.status === colStatus);
            const isOver = dragOverCol === colStatus;
            return (
              <div
                key={colStatus}
                onDragOver={(e) => {
                  if (!canEditTasks) return;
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
                  if (!canEditTasks) return;
                  const droppedId = e.dataTransfer.getData('text/plain') || dragTaskId;
                  setDragTaskId(null);
                  if (!droppedId) return;
                  const task = myTasks.find((t) => t.id === droppedId);
                  if (task && task.status !== colStatus) {
                    onQuickStatusChange(task, colStatus);
                  }
                }}
                className={`rounded-xl border p-3 min-h-[240px] transition-colors ${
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
                    {colTasks.length}
                  </span>
                </div>

                <div className="space-y-2.5">
                  {colTasks.map((task) => {
                    const client = clientMap.get(task.clientId);
                    const overdue = isTaskOverdue(task, today);
                    const isDragging = dragTaskId === task.id;
                    const completedLate =
                      task.status === 'Hoàn thành' &&
                      Boolean(task.completedAt) &&
                      Boolean(task.dueDate) &&
                      task.completedAt > task.dueDate;
                    return (
                      <div
                        key={task.id}
                        draggable={canEditTasks}
                        onDragStart={(e) => {
                          if (!canEditTasks) return;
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
                          canEditTasks
                            ? 'cursor-grab active:cursor-grabbing hover:border-slate-300'
                            : ''
                        }`}
                      >
                        <button
                          type="button"
                          onClick={() => onEditTask(task)}
                          className="text-left w-full cursor-pointer"
                        >
                          <p className="text-[11px] text-slate-500 truncate">
                            {client?.name || 'Doanh nghiệp'} · {task.periodKey}
                          </p>
                          <p className="mt-0.5 text-xs font-semibold text-slate-900 leading-snug">
                            {task.stepOrder}. {task.title}
                          </p>
                        </button>
                        {(task.status === 'Chờ khách' || task.waitingCustomer) && (
                          <p className="inline-flex items-center gap-1 text-[11px] font-medium text-amber-700">
                            <Flag className="h-3 w-3 shrink-0" />
                            Chờ khách gửi chứng từ
                          </p>
                        )}
                        <div className="flex items-center justify-between gap-2 pt-1.5 border-t border-slate-100">
                          <div className="flex flex-col leading-tight min-w-0">
                            <span
                              className={`font-mono text-[11px] tabular-nums ${
                                overdue ? 'font-semibold text-red-600' : 'text-slate-500'
                              }`}
                            >
                              Hạn: {formatDateVN(task.dueDate).slice(0, 5)}
                            </span>
                            {task.completedAt && (
                              <span
                                className={`font-mono text-[10px] font-medium tabular-nums ${
                                  completedLate ? 'text-red-600' : 'text-emerald-700'
                                }`}
                              >
                                HT: {formatDateVN(task.completedAt).slice(0, 5)}
                              </span>
                            )}
                          </div>
                          {canEditTasks && (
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
                                  {KANBAN_SHORT[st]}
                                </option>
                              ))}
                            </select>
                          )}
                        </div>
                      </div>
                    );
                  })}
                  {colTasks.length === 0 && (
                    <p
                      className={`py-8 text-center text-xs ${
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
      </section>

      {/* Personal Weekly Plan Notes */}
      <section className="rounded-xl border border-slate-200 bg-white p-5 sm:p-6 space-y-4">
        <div className="flex items-center justify-between">
          <div>
            <h2 className="text-base font-semibold text-slate-900">
              Ghi chú kế hoạch tuần ({weekKey})
            </h2>
            <p className="text-xs text-slate-500 mt-0.5">
              Lưu trọng tâm, mục tiêu và vướng mắc cá nhân trong tuần này
            </p>
          </div>
          {canEditPlan && (
            <button
              type="button"
              disabled={saving}
              onClick={handleSaveNotes}
              className="inline-flex items-center gap-1.5 rounded-lg bg-blue-700 px-3.5 py-2 text-xs font-semibold text-white hover:bg-blue-800 disabled:opacity-60 cursor-pointer whitespace-nowrap"
            >
              <Save className="h-3.5 w-3.5" />
              {saving ? 'Đang lưu...' : 'Lưu ghi chú'}
            </button>
          )}
        </div>

        <div className="grid grid-cols-1 gap-4 md:grid-cols-3">
          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1.5">
              Trọng tâm tuần
            </label>
            <textarea
              rows={3}
              disabled={!canEditPlan}
              value={focus}
              onChange={(e) => setFocus(e.target.value)}
              placeholder="Ưu tiên xử lý các doanh nghiệp nào..."
              className="w-full rounded-lg border border-slate-200 px-3 py-2 text-sm text-slate-900 placeholder:text-slate-400 focus:border-blue-600 focus:outline-none disabled:bg-slate-50"
            />
          </div>
          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1.5">
              Mục tiêu hoàn thành
            </label>
            <textarea
              rows={3}
              disabled={!canEditPlan}
              value={goals}
              onChange={(e) => setGoals(e.target.value)}
              placeholder="Kết quả đầu ra cần đạt cuối tuần..."
              className="w-full rounded-lg border border-slate-200 px-3 py-2 text-sm text-slate-900 placeholder:text-slate-400 focus:border-blue-600 focus:outline-none disabled:bg-slate-50"
            />
          </div>
          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1.5">
              Vướng mắc &amp; Đề xuất
            </label>
            <textarea
              rows={3}
              disabled={!canEditPlan}
              value={blockers}
              onChange={(e) => setBlockers(e.target.value)}
              placeholder="Khách chậm gửi sao kê, cần hỗ trợ..."
              className="w-full rounded-lg border border-slate-200 px-3 py-2 text-sm text-slate-900 placeholder:text-slate-400 focus:border-blue-600 focus:outline-none disabled:bg-slate-50"
            />
          </div>
        </div>
        {savedNotice && (
          <p className="text-xs font-medium text-emerald-700">
            Đã lưu ghi chú kế hoạch tuần cá nhân.
          </p>
        )}
      </section>
    </div>
  );
};
