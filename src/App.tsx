import React, { useEffect, useMemo, useRef, useState } from 'react';
import { onAuthStateChanged, signInWithPopup, signOut } from 'firebase/auth';
import { auth, googleProvider } from './firebase';
import {
  AccountInvite,
  AccountingTask,
  ActivityNotification,
  AuthUser,
  ClientCompany,
  Contract,
  Invoice,
  Member,
  NavSection,
  PersonalTelegramPrefs,
  TaskStatus,
  TaskTemplate,
  TaxRecord,
  TelegramSettings,
  WeeklyPlan,
  WorkflowStep,
} from './types';
import {
  DEFAULT_TELEGRAM_SETTINGS,
  dispatchAdminChangeNotification,
  dispatchBulkPeriodTasksNotification,
  dispatchClientEventNotifications,
  dispatchTaskEventNotifications,
  formatHtml,
  makeDefaultPersonalTelegramPrefs,
  sendTaskReminderToAssignee,
} from './services/telegramService';
import {
  ensureUserAccount,
  fetchNotifLastSeen,
  generatePeriodTasksForClients,
  markNotificationsSeen,
  recordTaskReminder,
  removeAccountInvite,
  removeClient,
  removeContract,
  removeInvoice,
  removeMember,
  removeTask,
  removeTaskTemplate,
  removeTaxRecord,
  removeWorkflowStep,
  saveAccountInvite,
  saveClient,
  saveContract,
  saveInvoice,
  saveMember,
  savePersonalTelegramPrefs,
  saveTask,
  saveTaskTemplate,
  saveTaxRecord,
  saveTelegramSettings,
  saveWeeklyPlan,
  saveWorkflowStep,
  seedAccountingDemoData,
  seedDefaultTaskTemplates,
  seedDefaultWorkflowSteps,
  subscribeAccountInvites,
  subscribeAssignedClients,
  subscribeClients,
  subscribeContracts,
  subscribeInvoices,
  subscribeMembers,
  subscribeMyMember,
  subscribeOwnWeeklyPlans,
  subscribePersonalTelegramPrefs,
  subscribeTasks,
  subscribeTasksForClientIds,
  subscribeTaskTemplates,
  subscribeTaxRecords,
  subscribeTaxRecordsForClientIds,
  subscribeTelegramSettings,
  subscribeUsers,
  subscribeWeeklyPlans,
  subscribeWorkflowSteps,
  swapWorkflowStepOrder,
  updateTaskCompletedDate,
  updateUserAccess,
  quickUpdateTaskStatus,
} from './services/firestoreService';

const MEMBER_FORBIDDEN_SECTIONS = new Set<NavSection>([
  'overview',
  'general-plan',
  'billing',
  'team',
  'accounts',
]);
import { formatDateVN, getCurrentISOWeek, getCurrentPeriodKey } from './utils/accounting';
import { ErrorBoundary } from './components/ErrorBoundary';
import { AuthGate } from './components/AuthGate';
import { Sidebar } from './components/Sidebar';
import { TopBar } from './components/TopBar';
import { MobileBottomNav } from './components/MobileBottomNav';
import { DashboardView } from './components/DashboardView';
import { ClientsView } from './components/ClientsView';
import { ClientWorkspaceView } from './components/ClientWorkspaceView';
import { TasksWorkspace } from './components/TasksWorkspace';
import { TaxesView } from './components/TaxesView';
import { BillingView } from './components/BillingView';
import { CatalogView } from './components/PlansAndCatalogView';
import { WorkflowView } from './components/WorkflowView';
import { GeneralPlanView } from './components/GeneralPlanView';
import { PersonalPlanView } from './components/PersonalPlanView';
import { AccountsView, TeamView } from './components/TeamAndAccountsView';
import {
  ClientModal,
  ContractModal,
  InvoiceModal,
  MemberModal,
  TaskCompletionDateModal,
  TaskModal,
  TaxModal,
  TemplateModal,
  WorkflowStepModal,
} from './components/Modals';
import { PersonalSettingsModal } from './components/PersonalSettingsModal';

function AppShell() {
  const [authReady, setAuthReady] = useState(false);
  const [currentUser, setCurrentUser] = useState<AuthUser | null>(null);
  const [authLoading, setAuthLoading] = useState(false);
  const [authError, setAuthError] = useState<string | null>(null);

  const [activeSection, setActiveSection] = useState<NavSection>('overview');
  const [selectedClientId, setSelectedClientId] = useState<string | null>(null);
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);

  const [periodKey, setPeriodKey] = useState<string>(getCurrentPeriodKey());
  const [weekKey, setWeekKey] = useState<string>(getCurrentISOWeek());

  const [members, setMembers] = useState<Member[]>([]);
  const [clients, setClients] = useState<ClientCompany[]>([]);
  const [contracts, setContracts] = useState<Contract[]>([]);
  const [invoices, setInvoices] = useState<Invoice[]>([]);
  const [tasks, setTasks] = useState<AccountingTask[]>([]);
  const [templates, setTemplates] = useState<TaskTemplate[]>([]);
  const [workflowSteps, setWorkflowSteps] = useState<WorkflowStep[]>([]);
  const [taxRecords, setTaxRecords] = useState<TaxRecord[]>([]);
  const [plans, setPlans] = useState<WeeklyPlan[]>([]);
  const [users, setUsers] = useState<AuthUser[]>([]);
  const [accountInvites, setAccountInvites] = useState<AccountInvite[]>([]);
  const [telegramSettings, setTelegramSettings] = useState<TelegramSettings>(
    DEFAULT_TELEGRAM_SETTINGS
  );
  const [personalPrefs, setPersonalPrefs] = useState<PersonalTelegramPrefs>(() =>
    makeDefaultPersonalTelegramPrefs()
  );
  const [lastSeenAt, setLastSeenAt] = useState<string | null>(null);

  const [toast, setToast] = useState<{ msg: string; kind: 'ok' | 'err' } | null>(null);
  const [seeding, setSeeding] = useState(false);

  const [myMemberLoaded, setMyMemberLoaded] = useState(false);
  const [clientsLoaded, setClientsLoaded] = useState(false);
  const [tasksLoaded, setTasksLoaded] = useState(false);
  const [templatesLoaded, setTemplatesLoaded] = useState(false);
  const autoGenCheckedRef = useRef<Set<string>>(new Set());

  // Modal states
  const [clientModal, setClientModal] = useState<{ open: boolean; editing: ClientCompany | null }>({ open: false, editing: null });
  const [contractModal, setContractModal] = useState<{ open: boolean; editing: Contract | null; clientId?: string }>({ open: false, editing: null });
  const [invoiceModal, setInvoiceModal] = useState<{ open: boolean; editing: Invoice | null; clientId?: string }>({ open: false, editing: null });
  const [taskModal, setTaskModal] = useState<{ open: boolean; editing: AccountingTask | null }>({ open: false, editing: null });
  const [taxModal, setTaxModal] = useState<{ open: boolean; editing: TaxRecord | null; clientId?: string }>({ open: false, editing: null });
  const [memberModal, setMemberModal] = useState<{ open: boolean; editing: Member | null }>({ open: false, editing: null });
  const [templateModal, setTemplateModal] = useState<{ open: boolean; editing: TaskTemplate | null }>({ open: false, editing: null });
  const [workflowModal, setWorkflowModal] = useState<{ open: boolean; editing: WorkflowStep | null }>({ open: false, editing: null });
  const [completionModal, setCompletionModal] = useState<{ task: AccountingTask } | null>(null);
  const [personalSettingsOpen, setPersonalSettingsOpen] = useState(false);

  const showToast = (msg: string, kind: 'ok' | 'err' = 'ok') => {
    setToast({ msg, kind });
    window.setTimeout(() => setToast(null), 3500);
  };

  // Auth Listener
  useEffect(() => {
    const unsub = onAuthStateChanged(auth, async (fbUser) => {
      if (!fbUser) {
        setCurrentUser(null);
        setAuthReady(true);
        return;
      }
      try {
        const account = await ensureUserAccount({
          uid: fbUser.uid,
          email: fbUser.email,
          displayName: fbUser.displayName,
        });
        if (!account.active) {
          setAuthError('Tài khoản của bạn đã bị tạm khóa. Vui lòng liên hệ Quản trị viên.');
          await signOut(auth);
          setCurrentUser(null);
        } else {
          setCurrentUser(account);
          setAuthError(null);
          if (account.role === 'member') {
            setActiveSection((prev) =>
              MEMBER_FORBIDDEN_SECTIONS.has(prev) ? 'personal-plan' : prev
            );
          }
          fetchNotifLastSeen(fbUser.uid).then((ts) => setLastSeenAt(ts));
        }
      } catch (err) {
        setAuthError(err instanceof Error ? err.message : 'Không thể xác thực tài khoản.');
      } finally {
        setAuthReady(true);
      }
    });
    return unsub;
  }, []);

  const isMemberRole = currentUser?.role === 'member';
  const myMember = useMemo(() => {
    if (!currentUser) return null;
    const email = currentUser.email.toLowerCase();
    return members.find((m) => m.email.toLowerCase() === email) || null;
  }, [members, currentUser]);
  const myMemberId = myMember?.id || '';

  const myPersonalChatId = (personalPrefs.telegramChatId || myMember?.telegramChatId || '').trim();
  const muteChatId =
    personalPrefs.muteSelfActions && myPersonalChatId ? myPersonalChatId : undefined;

  const assignedClientIdsKey = useMemo(() => {
    if (!isMemberRole) return '';
    return clients
      .map((c) => c.id)
      .sort()
      .join(',');
  }, [isMemberRole, clients]);

  // Keep member users strictly inside permitted sections
  useEffect(() => {
    if (isMemberRole && MEMBER_FORBIDDEN_SECTIONS.has(activeSection)) {
      setActiveSection('personal-plan');
      setSelectedClientId(null);
    }
  }, [isMemberRole, activeSection]);

  // Clear selected client if it is no longer in the visible client list
  useEffect(() => {
    if (isMemberRole && selectedClientId && clientsLoaded) {
      if (!clients.some((c) => c.id === selectedClientId)) {
        setSelectedClientId(null);
      }
    }
  }, [isMemberRole, selectedClientId, clientsLoaded, clients]);

  // Firestore live subscriptions gated on auth & role
  useEffect(() => {
    if (!authReady || !currentUser) {
      setMyMemberLoaded(false);
      setClientsLoaded(false);
      setTasksLoaded(false);
      setTemplatesLoaded(false);
      setMembers([]);
      setClients([]);
      setContracts([]);
      setInvoices([]);
      setTasks([]);
      setTemplates([]);
      setWorkflowSteps([]);
      setTaxRecords([]);
      setPlans([]);
      setUsers([]);
      setAccountInvites([]);
      setTelegramSettings(DEFAULT_TELEGRAM_SETTINGS);
      setPersonalPrefs(makeDefaultPersonalTelegramPrefs());
      setPersonalSettingsOpen(false);
      autoGenCheckedRef.current.clear();
      return;
    }

    if (currentUser.role === 'member') {
      setContracts([]);
      setInvoices([]);
      setUsers([]);
      setAccountInvites([]);
      setMyMemberLoaded(false);
      setClientsLoaded(false);
      setTasksLoaded(false);

      const unsubs = [
        subscribeMyMember(
          currentUser.email,
          (rows) => {
            setMembers(rows);
            setMyMemberLoaded(true);
          },
          (err) => {
            setMyMemberLoaded(true);
            showToast(`Lỗi tải hồ sơ nhân sự: ${err.message}`, 'err');
          }
        ),
        subscribeOwnWeeklyPlans(currentUser.email, setPlans, (err) => {
          showToast(`Lỗi tải kế hoạch cá nhân: ${err.message}`, 'err');
        }),
        subscribeTaskTemplates((rows) => {
          setTemplates(rows);
          setTemplatesLoaded(true);
        }),
        subscribeWorkflowSteps(setWorkflowSteps, (err) => {
          showToast(`Lỗi tải quy trình làm việc: ${err.message}`, 'err');
        }),
        subscribeTelegramSettings(setTelegramSettings, () => {}),
        subscribePersonalTelegramPrefs(
          currentUser.uid,
          currentUser.email,
          setPersonalPrefs,
          () => {}
        ),
      ];
      return () => unsubs.forEach((fn) => fn());
    }

    // Admin & Viewer: full workspace subscriptions
    setMyMemberLoaded(true);
    const unsubs = [
      subscribeMembers(setMembers, (err) => {
        showToast(`Lỗi tải danh sách nhân sự: ${err.message}`, 'err');
      }),
      subscribeClients((rows) => {
        setClients(rows);
        setClientsLoaded(true);
      }),
      subscribeContracts(setContracts),
      subscribeInvoices(setInvoices),
      subscribeTasks((rows) => {
        setTasks(rows);
        setTasksLoaded(true);
      }),
      subscribeTaskTemplates((rows) => {
        setTemplates(rows);
        setTemplatesLoaded(true);
      }),
      subscribeWorkflowSteps(setWorkflowSteps, (err) => {
        showToast(`Lỗi tải quy trình làm việc: ${err.message}`, 'err');
      }),
      subscribeTaxRecords(setTaxRecords),
      subscribeWeeklyPlans(setPlans),
    ];
    if (currentUser.role === 'admin') {
      unsubs.push(subscribeTelegramSettings(setTelegramSettings, () => {}));
      unsubs.push(
        subscribePersonalTelegramPrefs(
          currentUser.uid,
          currentUser.email,
          setPersonalPrefs,
          () => {}
        )
      );
      unsubs.push(subscribeUsers(setUsers, () => {}));
      unsubs.push(
        subscribeAccountInvites(setAccountInvites, (err) => {
          showToast(`Lỗi tải danh sách tài khoản chờ: ${err.message}`, 'err');
        })
      );
    } else {
      setTelegramSettings(DEFAULT_TELEGRAM_SETTINGS);
      setPersonalPrefs(makeDefaultPersonalTelegramPrefs(currentUser.email));
    }
    return () => unsubs.forEach((fn) => fn());
  }, [authReady, currentUser?.uid, currentUser?.role, currentUser?.email]);

  // Member dependent subscription: assigned clients only
  useEffect(() => {
    if (!authReady || !currentUser || currentUser.role !== 'member' || !myMemberLoaded) {
      return;
    }
    if (!myMemberId) {
      setClients([]);
      setClientsLoaded(true);
      return;
    }
    setClientsLoaded(false);
    return subscribeAssignedClients(
      myMemberId,
      (rows) => {
        setClients(rows);
        setClientsLoaded(true);
      },
      (err) => {
        setClientsLoaded(true);
        showToast(`Lỗi tải khách hàng phụ trách: ${err.message}`, 'err');
      }
    );
  }, [authReady, currentUser?.uid, currentUser?.role, myMemberLoaded, myMemberId]);

  // Member dependent subscriptions: tasks & tax records for assigned clients only
  useEffect(() => {
    if (
      !authReady ||
      !currentUser ||
      currentUser.role !== 'member' ||
      !myMemberLoaded ||
      !clientsLoaded
    ) {
      return;
    }
    const clientIds = assignedClientIdsKey ? assignedClientIdsKey.split(',') : [];
    const unsubs = [
      subscribeTasksForClientIds(
        clientIds,
        myMemberId,
        (rows) => {
          setTasks(rows);
          setTasksLoaded(true);
        },
        (err) => {
          setTasksLoaded(true);
          showToast(`Lỗi tải công việc được giao: ${err.message}`, 'err');
        }
      ),
      subscribeTaxRecordsForClientIds(clientIds, setTaxRecords, (err) => {
        showToast(`Lỗi tải sổ thuế phụ trách: ${err.message}`, 'err');
      }),
    ];
    return () => unsubs.forEach((fn) => fn());
  }, [
    authReady,
    currentUser?.uid,
    currentUser?.role,
    myMemberLoaded,
    clientsLoaded,
    myMemberId,
    assignedClientIdsKey,
  ]);

  // Automatically initialize missing standard recurring tasks for the current month
  // when an admin or member opens the app in a new period (no manual click required).
  useEffect(() => {
    if (!authReady || !currentUser) return;
    if (currentUser.role === 'viewer') return;
    if (!clientsLoaded || !tasksLoaded || !templatesLoaded) return;

    const todayPeriod = getCurrentPeriodKey();
    const activeClients = clients.filter((c) => c.status === 'active');
    if (activeClients.length === 0) return;

    const stepOrders =
      templates.length > 0
        ? templates.map((t) => t.stepOrder)
        : [1, 2, 3, 4, 5, 6, 7];

    const existingKeys = new Set(
      tasks
        .filter((t) => t.periodKey === todayPeriod)
        .map((t) => `${t.clientId}__${t.stepOrder}`)
    );

    const clientsNeedingInit = activeClients.filter((c) => {
      const guardKey = `${todayPeriod}__${c.id}`;
      if (autoGenCheckedRef.current.has(guardKey)) return false;
      autoGenCheckedRef.current.add(guardKey);
      return stepOrders.some((step) => !existingKeys.has(`${c.id}__${step}`));
    });

    if (clientsNeedingInit.length === 0) return;

    void generatePeriodTasksForClients(
      currentUser,
      clientsNeedingInit,
      templates,
      tasks,
      todayPeriod,
      { verifyRemote: true }
    )
      .then(({ added, createdTasks }) => {
        if (added > 0) {
          showToast(
            `Đã tự động khởi tạo ${added} đầu việc chuẩn cho kỳ ${todayPeriod.slice(5)}/${todayPeriod.slice(0, 4)}.`
          );
          dispatchBulkPeriodTasksNotification(
            telegramSettings,
            currentUser,
            todayPeriod,
            createdTasks,
            members,
            'Tự động khởi tạo đầu việc kỳ',
            muteChatId
          );
        }
      })
      .catch(() => {
        // Allow retry on next session; manual button remains available.
      });
  }, [authReady, currentUser, clientsLoaded, tasksLoaded, templatesLoaded, clients, tasks, templates]);

  const handleSignIn = async () => {
    setAuthLoading(true);
    setAuthError(null);
    try {
      await signInWithPopup(auth, googleProvider);
    } catch (err) {
      setAuthError(
        err instanceof Error && !err.message.includes('popup-closed')
          ? 'Đăng nhập thất bại. Vui lòng thử lại.'
          : null
      );
    } finally {
      setAuthLoading(false);
    }
  };

  const handleSignOut = async () => {
    await signOut(auth);
    setSelectedClientId(null);
    setActiveSection('overview');
  };

  const handleNavigate = (section: NavSection, clientId?: string | null) => {
    if (currentUser?.role === 'member' && MEMBER_FORBIDDEN_SECTIONS.has(section)) {
      setActiveSection('personal-plan');
      setSelectedClientId(null);
      return;
    }
    setActiveSection(section);
    setSelectedClientId(clientId ?? null);
  };

  const selectedClient = useMemo(
    () => clients.find((c) => c.id === selectedClientId) || null,
    [clients, selectedClientId]
  );

  // Recent Activity Notifications (sorted by updatedAt DESC before slicing so every change surfaces)
  const notifications = useMemo<ActivityNotification[]>(() => {
    const clientMap = new Map(clients.map((c) => [c.id, c]));
    const memberMap = new Map(members.map((m) => [m.id, m]));
    const items: ActivityNotification[] = [];

    const recentTasks = tasks
      .slice()
      .sort((a, b) => (b.updatedAt || '').localeCompare(a.updatedAt || ''))
      .slice(0, 12);
    for (const t of recentTasks) {
      const client = clientMap.get(t.clientId);
      const assignee = memberMap.get(t.assigneeId);
      items.push({
        id: `t_${t.id}_${t.updatedAt}`,
        kind: 'task',
        targetId: t.id,
        clientId: t.clientId,
        title: `${t.stepOrder}. ${t.title} → ${t.status}`,
        subtitle: `${client?.name || 'Doanh nghiệp'} · Kỳ ${t.periodKey}`,
        actorName: assignee?.name || t.createdByName || '',
        createdAt: t.updatedAt,
        unread: !lastSeenAt || t.updatedAt > lastSeenAt,
      });
    }

    const recentTaxes = taxRecords
      .slice()
      .sort((a, b) => (b.updatedAt || '').localeCompare(a.updatedAt || ''))
      .slice(0, 5);
    for (const tx of recentTaxes) {
      const client = clientMap.get(tx.clientId);
      items.push({
        id: `tx_${tx.id}_${tx.updatedAt}`,
        kind: 'tax',
        targetId: tx.id,
        clientId: tx.clientId,
        title: `Cập nhật sổ thuế kỳ ${tx.periodKey}`,
        subtitle: client?.name || 'Doanh nghiệp',
        actorName: tx.createdByName || '',
        createdAt: tx.updatedAt,
        unread: !lastSeenAt || tx.updatedAt > lastSeenAt,
      });
    }

    const recentInvoices = invoices
      .slice()
      .sort((a, b) => (b.updatedAt || '').localeCompare(a.updatedAt || ''))
      .slice(0, 5);
    for (const inv of recentInvoices) {
      const client = clientMap.get(inv.clientId);
      items.push({
        id: `inv_${inv.id}_${inv.updatedAt}`,
        kind: 'invoice',
        targetId: inv.id,
        clientId: inv.clientId,
        title: `Hóa đơn ${inv.invoiceNo} · ${inv.periodKey}`,
        subtitle: client?.name || 'Doanh nghiệp',
        actorName: inv.createdByName || '',
        createdAt: inv.updatedAt,
        unread: !lastSeenAt || inv.updatedAt > lastSeenAt,
      });
    }

    const recentClients = clients
      .slice()
      .sort((a, b) => (b.updatedAt || '').localeCompare(a.updatedAt || ''))
      .slice(0, 4);
    for (const c of recentClients) {
      items.push({
        id: `c_${c.id}_${c.updatedAt}`,
        kind: 'client',
        targetId: c.id,
        clientId: c.id,
        title: `Hồ sơ: ${c.name}`,
        subtitle: `MST ${c.taxCode}`,
        actorName: c.createdByName || '',
        createdAt: c.updatedAt,
        unread: !lastSeenAt || c.updatedAt > lastSeenAt,
      });
    }

    return items.sort((a, b) => (b.createdAt || '').localeCompare(a.createdAt || '')).slice(0, 15);
  }, [tasks, clients, members, taxRecords, invoices, lastSeenAt]);

  const handlePrimaryAction = () => {
    const isAdminUser = currentUser?.role === 'admin';
    if (activeSection === 'clients' && !selectedClient) {
      if (!isAdminUser) return;
      setClientModal({ open: true, editing: null });
    } else if (activeSection === 'taxes') {
      setTaxModal({ open: true, editing: null });
    } else if (activeSection === 'billing') {
      if (!isAdminUser) return;
      setInvoiceModal({ open: true, editing: null });
    } else if (activeSection === 'team') {
      if (!isAdminUser) return;
      setMemberModal({ open: true, editing: null });
    } else if (activeSection === 'catalog') {
      if (!isAdminUser) return;
      setTemplateModal({ open: true, editing: null });
    } else {
      setTaskModal({ open: true, editing: null });
    }
  };

  const handleSeedDemo = async () => {
    if (!currentUser) return;
    setSeeding(true);
    try {
      await seedAccountingDemoData(currentUser, periodKey);
      showToast('Đã nạp dữ liệu mẫu kế toán thành công.');
    } catch {
      showToast('Không thể nạp dữ liệu mẫu.', 'err');
    } finally {
      setSeeding(false);
    }
  };

  const handleBulkGeneratePeriod = async (targetClients?: ClientCompany[]) => {
    if (!currentUser) return;
    const list = targetClients || clients.filter((c) => c.status === 'active');
    if (list.length === 0) {
      showToast('Chưa có doanh nghiệp đang hoạt động.', 'err');
      return;
    }
    try {
      const { added, createdTasks } = await generatePeriodTasksForClients(
        currentUser,
        list,
        templates,
        tasks,
        periodKey
      );
      if (added > 0) {
        showToast(`Đã khởi tạo ${added} đầu việc chuẩn cho kỳ ${periodKey}.`);
        dispatchBulkPeriodTasksNotification(
          telegramSettings,
          currentUser,
          periodKey,
          createdTasks,
          members,
          'Khởi tạo đầu việc kỳ',
          muteChatId
        );
      } else {
        showToast(`Toàn bộ đầu việc kỳ ${periodKey} đã tồn tại.`);
      }
    } catch {
      showToast('Lỗi khi khởi tạo lịch trình kỳ.', 'err');
    }
  };

  const handleQuickStatusChange = async (task: AccountingTask, status: TaskStatus) => {
    if (status === 'Hoàn thành') {
      setCompletionModal({ task });
      return;
    }
    await quickUpdateTaskStatus(task, status);
    showToast(`Đã cập nhật trạng thái: ${status}`);
    if (currentUser) {
      const client = clients.find((c) => c.id === task.clientId);
      const assignee = members.find((m) => m.id === task.assigneeId) || null;
      dispatchTaskEventNotifications(telegramSettings, currentUser, {
        kind: 'status',
        clientName: client?.name || 'Doanh nghiệp',
        periodKey: task.periodKey,
        stepOrder: task.stepOrder,
        taskTitle: task.title,
        status,
        dueDate: task.dueDate,
        assignee,
        muteChatId,
      });
    }
  };

  const handleUpdateTaskCompletedDate = async (
    task: AccountingTask,
    completedAt: string
  ) => {
    await updateTaskCompletedDate(task, completedAt);
    if (completedAt) {
      showToast(
        task.status !== 'Hoàn thành'
          ? `Đã ghi nhận HT thực tế ${formatDateVN(completedAt)} và chuyển sang Hoàn thành.`
          : `Đã cập nhật ngày HT thực tế: ${formatDateVN(completedAt)}.`
      );
    } else {
      showToast('Đã xóa ngày hoàn thành thực tế.');
    }
    if (currentUser) {
      const client = clients.find((c) => c.id === task.clientId);
      const assignee = members.find((m) => m.id === task.assigneeId) || null;
      dispatchTaskEventNotifications(telegramSettings, currentUser, {
        kind: 'completed_date',
        clientName: client?.name || 'Doanh nghiệp',
        periodKey: task.periodKey,
        stepOrder: task.stepOrder,
        taskTitle: task.title,
        status: completedAt ? 'Hoàn thành' : task.status,
        dueDate: task.dueDate,
        completedAt,
        assignee,
        muteChatId,
      });
    }
  };

  if (!authReady) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-slate-50 text-sm text-slate-500">
        Đang tải dữ liệu...
      </div>
    );
  }

  if (!currentUser) {
    return <AuthGate loading={authLoading} error={authError} onSignIn={handleSignIn} />;
  }

  const isAdmin = currentUser.role === 'admin';
  const isMember = currentUser.role === 'member';

  return (
    <div className="min-h-screen flex bg-slate-50 text-slate-900">
      <Sidebar
        currentUser={currentUser}
        activeSection={activeSection}
        mobileOpen={mobileMenuOpen}
        onCloseMobile={() => setMobileMenuOpen(false)}
        onNavigate={handleNavigate}
        onOpenPersonalSettings={() => setPersonalSettingsOpen(true)}
        onSignOut={handleSignOut}
      />

      <div className="flex min-w-0 flex-1 flex-col">
        <TopBar
          userRole={currentUser.role}
          activeSection={activeSection}
          selectedClient={selectedClient}
          notifications={notifications}
          onSelectNotification={(n) => handleNavigate('clients', n.clientId)}
          onMarkAllRead={async () => {
            await markNotificationsSeen(currentUser.uid);
            setLastSeenAt(new Date().toISOString());
          }}
          onOpenMobileMenu={() => setMobileMenuOpen(true)}
          onNavigate={handleNavigate}
          onPrimaryAction={handlePrimaryAction}
        />

        <main className="flex-1 p-3.5 pb-24 sm:p-6 sm:pb-24 lg:p-8 lg:pb-8 max-w-[1440px] w-full mx-auto">
          {activeSection === 'overview' && !isMember && (
            <DashboardView
              periodKey={periodKey}
              onChangePeriod={setPeriodKey}
              userRole={currentUser.role}
              clients={clients}
              members={members}
              contracts={contracts}
              invoices={invoices}
              tasks={tasks}
              templates={templates}
              taxRecords={taxRecords}
              seeding={seeding}
              onSeedDemo={handleSeedDemo}
              onBulkGeneratePeriod={() => handleBulkGeneratePeriod()}
              onQuickStatusChange={handleQuickStatusChange}
              onEditTask={(task) => setTaskModal({ open: true, editing: task })}
              onNavigate={handleNavigate}
              onOpenClientModal={() => setClientModal({ open: true, editing: null })}
            />
          )}

          {activeSection === 'clients' && !selectedClient && (
            <ClientsView
              periodKey={periodKey}
              onChangePeriod={setPeriodKey}
              clients={clients}
              members={members}
              contracts={contracts}
              tasks={tasks}
              taxRecords={taxRecords}
              showContracts={!isMember}
              onSelectClient={(id) => setSelectedClientId(id)}
            />
          )}

          {activeSection === 'clients' && selectedClient && (
            <ClientWorkspaceView
              client={selectedClient}
              periodKey={periodKey}
              onChangePeriod={setPeriodKey}
              userRole={currentUser.role}
              members={members}
              contracts={contracts}
              invoices={invoices}
              tasks={tasks}
              taxRecords={taxRecords}
              onBack={() => setSelectedClientId(null)}
              onEditClient={(c) => setClientModal({ open: true, editing: c })}
              onDeleteClient={async (c) => {
                await removeClient(c.id);
                setSelectedClientId(null);
                showToast(`Đã xóa doanh nghiệp ${c.name}.`);
                dispatchClientEventNotifications(telegramSettings, currentUser, {
                  kind: 'deleted',
                  client: c,
                  assignee: members.find((m) => m.id === c.assigneeId) || null,
                  muteChatId,
                });
              }}
              onGenerateTasksForClient={(c) => handleBulkGeneratePeriod([c])}
              onQuickStatusChange={handleQuickStatusChange}
              onUpdateCompletedDate={handleUpdateTaskCompletedDate}
              onEditTask={(t) => setTaskModal({ open: true, editing: t })}
              onAddContract={(clientId) => setContractModal({ open: true, editing: null, clientId })}
              onEditContract={(ct) => setContractModal({ open: true, editing: ct })}
              onAddInvoice={(clientId) => setInvoiceModal({ open: true, editing: null, clientId })}
              onEditInvoice={(inv) => setInvoiceModal({ open: true, editing: inv })}
              onAddOrEditTax={(clientId, existing) =>
                setTaxModal({ open: true, editing: existing || null, clientId })
              }
            />
          )}

          {activeSection === 'tasks' && (
            <TasksWorkspace
              periodKey={periodKey}
              onChangePeriod={setPeriodKey}
              userRole={currentUser.role}
              clients={clients}
              members={members}
              tasks={tasks}
              templates={templates}
              onBulkGeneratePeriod={() => handleBulkGeneratePeriod()}
              onQuickStatusChange={handleQuickStatusChange}
              onEditTask={(t) => setTaskModal({ open: true, editing: t })}
              onSelectClient={(id) => handleNavigate('clients', id)}
            />
          )}

          {activeSection === 'taxes' && (
            <TaxesView
              periodKey={periodKey}
              onChangePeriod={setPeriodKey}
              userRole={currentUser.role}
              clients={clients}
              taxRecords={taxRecords}
              onAddTax={(clientId) => setTaxModal({ open: true, editing: null, clientId })}
              onEditTax={(rec) => setTaxModal({ open: true, editing: rec, clientId: rec.clientId })}
            />
          )}

          {activeSection === 'billing' && !isMember && (
            <BillingView
              userRole={currentUser.role}
              clients={clients}
              contracts={contracts}
              invoices={invoices}
              onAddContract={() => setContractModal({ open: true, editing: null })}
              onEditContract={(ct) => setContractModal({ open: true, editing: ct })}
              onAddInvoice={() => setInvoiceModal({ open: true, editing: null })}
              onEditInvoice={(inv) => setInvoiceModal({ open: true, editing: inv })}
            />
          )}

          {activeSection === 'general-plan' && !isMember && (
            <GeneralPlanView
              weekKey={weekKey}
              onChangeWeek={setWeekKey}
              periodKey={periodKey}
              onChangePeriod={setPeriodKey}
              currentUser={currentUser}
              members={members}
              clients={clients}
              contracts={contracts}
              invoices={invoices}
              tasks={tasks}
              taxRecords={taxRecords}
              plans={plans}
              onSavePlan={async (payload) => {
                await saveWeeklyPlan(currentUser, payload);
                showToast('Đã lưu chỉ đạo kế hoạch chung.');
                dispatchAdminChangeNotification(telegramSettings, currentUser, {
                  title: 'Cập nhật kế hoạch tuần chung',
                  details: [`• Tuần: <code>${formatHtml(payload.weekKey)}</code>`],
                  muteChatId,
                });
              }}
              onQuickStatusChange={handleQuickStatusChange}
              onEditTask={(t) => setTaskModal({ open: true, editing: t })}
              onNavigate={handleNavigate}
              telegramSettings={telegramSettings}
              onNotify={showToast}
            />
          )}

          {activeSection === 'personal-plan' && (
            <PersonalPlanView
              weekKey={weekKey}
              onChangeWeek={setWeekKey}
              periodKey={periodKey}
              onChangePeriod={setPeriodKey}
              currentUser={currentUser}
              members={members}
              clients={clients}
              tasks={tasks}
              templates={templates}
              taxRecords={taxRecords}
              plans={plans}
              onSavePlan={async (payload) => {
                await saveWeeklyPlan(currentUser, payload);
                showToast('Đã lưu kế hoạch cá nhân.');
                dispatchAdminChangeNotification(telegramSettings, currentUser, {
                  title: 'Cập nhật kế hoạch tuần cá nhân',
                  details: [`• Tuần: <code>${formatHtml(payload.weekKey)}</code>`],
                  muteChatId,
                });
              }}
              onQuickStatusChange={handleQuickStatusChange}
              onUpdateCompletedDate={handleUpdateTaskCompletedDate}
              onEditTask={(t) => setTaskModal({ open: true, editing: t })}
              onSelectClient={(id) => handleNavigate('clients', id)}
              onAddOrEditTax={(clientId, existing) =>
                setTaxModal({ open: true, editing: existing || null, clientId })
              }
              onOpenPersonalSettings={() => setPersonalSettingsOpen(true)}
              telegramSettings={telegramSettings}
              personalChatId={personalPrefs.telegramChatId}
              onNotify={showToast}
            />
          )}

          {activeSection === 'workflow' && (
            <WorkflowView
              userRole={currentUser.role}
              steps={workflowSteps}
              onAddStep={() => setWorkflowModal({ open: true, editing: null })}
              onEditStep={(step) => setWorkflowModal({ open: true, editing: step })}
              onDeleteStep={async (step) => {
                await removeWorkflowStep(step.id);
                showToast(`Đã xóa bước "${step.title}".`);
                dispatchAdminChangeNotification(telegramSettings, currentUser, {
                  title: 'Xóa bước quy trình làm việc',
                  details: [`• Bước ${step.order}: <b>${formatHtml(step.title)}</b>`],
                  muteChatId,
                });
              }}
              onMoveStep={async (stepA, stepB) => {
                await swapWorkflowStepOrder(currentUser, stepA, stepB);
                showToast('Đã cập nhật thứ tự quy trình.');
                dispatchAdminChangeNotification(telegramSettings, currentUser, {
                  title: 'Đổi thứ tự quy trình làm việc',
                  details: [
                    `• Hoán đổi: <b>${formatHtml(stepA.title)}</b> ↔ <b>${formatHtml(stepB.title)}</b>`,
                  ],
                  muteChatId,
                });
              }}
              onSeedDefaults={async () => {
                await seedDefaultWorkflowSteps(currentUser);
                showToast('Đã nạp quy trình làm việc chuẩn 8 bước.');
                dispatchAdminChangeNotification(telegramSettings, currentUser, {
                  title: 'Khôi phục quy trình làm việc chuẩn 8 bước',
                  muteChatId,
                });
              }}
            />
          )}

          {activeSection === 'catalog' && (
            <CatalogView
              periodKey={periodKey}
              userRole={currentUser.role}
              templates={templates}
              onAddTemplate={() => setTemplateModal({ open: true, editing: null })}
              onEditTemplate={(tpl) => setTemplateModal({ open: true, editing: tpl })}
              onResetDefaults={async () => {
                await seedDefaultTaskTemplates(currentUser);
                showToast('Đã khôi phục 7 đầu việc mẫu chuẩn.');
                dispatchAdminChangeNotification(telegramSettings, currentUser, {
                  title: 'Khôi phục 7 đầu việc mẫu chuẩn',
                  muteChatId,
                });
              }}
            />
          )}

          {activeSection === 'team' && !isMember && (
            <TeamView
              periodKey={periodKey}
              userRole={currentUser.role}
              members={members}
              clients={clients}
              tasks={tasks}
              onAddMember={() => setMemberModal({ open: true, editing: null })}
              onEditMember={(m) => setMemberModal({ open: true, editing: m })}
              onDeleteMember={async (m) => {
                await removeMember(m.id);
                showToast(`Đã xóa nhân sự ${m.name}.`);
                dispatchAdminChangeNotification(telegramSettings, currentUser, {
                  title: 'Xóa nhân sự kế toán',
                  details: [`• Họ tên: <b>${formatHtml(m.name)}</b> (${formatHtml(m.email)})`],
                  muteChatId,
                });
              }}
            />
          )}

          {activeSection === 'accounts' && isAdmin && (
            <AccountsView
              currentUser={currentUser}
              users={users}
              invites={accountInvites}
              telegramSettings={telegramSettings}
              onSaveTelegramSettings={async (payload) => {
                await saveTelegramSettings(currentUser, payload);
              }}
              onUpdateAccess={async (uid, payload) => {
                await updateUserAccess(uid, payload);
                showToast('Đã cập nhật quyền truy cập.');
                dispatchAdminChangeNotification(telegramSettings, currentUser, {
                  title: 'Cập nhật phân quyền tài khoản',
                  details: [
                    `• Tài khoản: <b>${formatHtml(payload.name)}</b>`,
                    `• Vai trò: <code>${formatHtml(payload.role)}</code> · ${payload.active ? 'Hoạt động' : 'Tạm khóa'}`,
                  ],
                  muteChatId,
                });
              }}
              onSaveInvite={async (payload) => {
                await saveAccountInvite(currentUser, payload);
                showToast(`Đã cấp quyền trước cho ${payload.email}.`);
                dispatchAdminChangeNotification(telegramSettings, currentUser, {
                  title: 'Cấp quyền trước qua email Google',
                  details: [
                    `• Email: <code>${formatHtml(payload.email)}</code> · Vai trò: <code>${formatHtml(payload.role)}</code>`,
                  ],
                  muteChatId,
                });
              }}
              onDeleteInvite={async (inviteEmail) => {
                await removeAccountInvite(inviteEmail);
                showToast(`Đã xóa lời mời ${inviteEmail}.`);
                dispatchAdminChangeNotification(telegramSettings, currentUser, {
                  title: 'Xóa lời mời cấp quyền trước',
                  details: [`• Email: <code>${formatHtml(inviteEmail)}</code>`],
                  muteChatId,
                });
              }}
            />
          )}
        </main>
      </div>

      <MobileBottomNav
        userRole={currentUser.role}
        activeSection={activeSection}
        selectedClient={selectedClient}
        onNavigate={handleNavigate}
        onPrimaryAction={handlePrimaryAction}
        onOpenMenu={() => setMobileMenuOpen(true)}
      />

      {/* Modals */}
      {clientModal.open && (isAdmin || Boolean(clientModal.editing)) && (
        <ClientModal
          initial={clientModal.editing}
          members={members}
          isAdmin={isAdmin}
          onClose={() => setClientModal({ open: false, editing: null })}
          onSave={async (data) => {
            const editingClient = clientModal.editing;
            const savedId = await saveClient(currentUser, data, editingClient?.id, isAdmin);
            let totalAdded = 0;
            if (!editingClient && savedId && data.status === 'active') {
              const newClientObj: ClientCompany = {
                ...data,
                id: savedId,
                createdBy: currentUser.uid,
                createdByName: currentUser.name,
                createdAt: '',
                updatedAt: '',
              };
              const targetPeriods = Array.from(
                new Set([periodKey, getCurrentPeriodKey()])
              );
              for (const pKey of targetPeriods) {
                const res = await generatePeriodTasksForClients(
                  currentUser,
                  [newClientObj],
                  templates,
                  tasks,
                  pKey,
                  { verifyRemote: true }
                );
                totalAdded += res.added;
              }
              showToast(
                totalAdded > 0
                  ? `Đã thêm doanh nghiệp và tự động tạo ${totalAdded} đầu việc chuẩn.`
                  : 'Đã thêm doanh nghiệp mới.'
              );
            } else {
              showToast(
                editingClient ? 'Đã cập nhật doanh nghiệp.' : 'Đã thêm doanh nghiệp mới.'
              );
            }
            const assignee = members.find((m) => m.id === data.assigneeId) || null;
            dispatchClientEventNotifications(telegramSettings, currentUser, {
              kind: editingClient ? 'updated' : 'created',
              client: data,
              assignee,
              previousAssigneeId: editingClient?.assigneeId,
              autoCreatedTasksCount: totalAdded || undefined,
              muteChatId,
            });
          }}
        />
      )}

      {contractModal.open && !isMember && (
        <ContractModal
          initial={contractModal.editing}
          defaultClientId={contractModal.clientId || selectedClientId || undefined}
          clients={clients}
          isAdmin={isAdmin}
          onClose={() => setContractModal({ open: false, editing: null })}
          onSave={async (data) => {
            const editing = contractModal.editing;
            await saveContract(currentUser, data, editing?.id);
            showToast('Đã lưu hợp đồng.');
            const client = clients.find((c) => c.id === data.clientId);
            dispatchAdminChangeNotification(telegramSettings, currentUser, {
              title: editing ? 'Cập nhật hợp đồng dịch vụ' : 'Thêm hợp đồng dịch vụ mới',
              details: [
                `• Số HĐ: <code>${formatHtml(data.contractNo)}</code> — ${formatHtml(data.title)}`,
                `• Doanh nghiệp: <b>${formatHtml(client?.name || data.clientId)}</b>`,
                `• Phí dịch vụ: <b>${data.serviceFee.toLocaleString('vi-VN')} đ</b>`,
              ],
              muteChatId,
            });
          }}
          onDelete={async (id) => {
            const target = contracts.find((ct) => ct.id === id);
            await removeContract(id);
            showToast('Đã xóa hợp đồng.');
            const client = target ? clients.find((c) => c.id === target.clientId) : undefined;
            dispatchAdminChangeNotification(telegramSettings, currentUser, {
              title: 'Xóa hợp đồng dịch vụ',
              details: [
                target ? `• Số HĐ: <code>${formatHtml(target.contractNo)}</code>` : '',
                client ? `• Doanh nghiệp: <b>${formatHtml(client.name)}</b>` : '',
              ].filter(Boolean),
              muteChatId,
            });
          }}
        />
      )}

      {invoiceModal.open && !isMember && (
        <InvoiceModal
          initial={invoiceModal.editing}
          defaultClientId={invoiceModal.clientId || selectedClientId || undefined}
          defaultPeriodKey={periodKey}
          clients={clients}
          contracts={contracts}
          isAdmin={isAdmin}
          onClose={() => setInvoiceModal({ open: false, editing: null })}
          onSave={async (data) => {
            const editing = invoiceModal.editing;
            await saveInvoice(currentUser, data, editing?.id);
            showToast('Đã lưu hóa đơn.');
            const client = clients.find((c) => c.id === data.clientId);
            const total = Math.round(data.amount * (1 + data.vatRate / 100));
            dispatchAdminChangeNotification(telegramSettings, currentUser, {
              title: editing ? 'Cập nhật hóa đơn phí dịch vụ' : 'Tạo hóa đơn phí dịch vụ mới',
              details: [
                `• Số HĐ: <code>${formatHtml(data.invoiceNo)}</code> · Kỳ <code>${formatHtml(data.periodKey)}</code>`,
                `• Doanh nghiệp: <b>${formatHtml(client?.name || data.clientId)}</b>`,
                `• Tổng thanh toán: <b>${total.toLocaleString('vi-VN')} đ</b> · Trạng thái: <code>${formatHtml(data.status)}</code>`,
              ],
              muteChatId,
            });
          }}
          onDelete={async (id) => {
            const target = invoices.find((inv) => inv.id === id);
            await removeInvoice(id);
            showToast('Đã xóa hóa đơn.');
            const client = target ? clients.find((c) => c.id === target.clientId) : undefined;
            dispatchAdminChangeNotification(telegramSettings, currentUser, {
              title: 'Xóa hóa đơn phí dịch vụ',
              details: [
                target ? `• Số hóa đơn: <code>${formatHtml(target.invoiceNo)}</code>` : '',
                client ? `• Doanh nghiệp: <b>${formatHtml(client.name)}</b>` : '',
              ].filter(Boolean),
              muteChatId,
            });
          }}
        />
      )}

      {taskModal.open && (
        <TaskModal
          initial={taskModal.editing}
          defaultPeriodKey={periodKey}
          defaultClientId={selectedClientId || undefined}
          defaultStepOrder={
            templates.length > 0
              ? Math.min(50, Math.max(...templates.map((t) => t.stepOrder)) + 1)
              : 8
          }
          clients={clients}
          members={members}
          isAdmin={isAdmin}
          onClose={() => setTaskModal({ open: false, editing: null })}
          onSave={async (data) => {
            const editing = taskModal.editing;
            await saveTask(currentUser, data, editing?.id, isAdmin);
            showToast('Đã lưu công việc.');
            const client = clients.find((c) => c.id === data.clientId);
            const effectiveAssigneeId = isAdmin || !editing ? data.assigneeId : editing.assigneeId;
            const assignee = members.find((m) => m.id === effectiveAssigneeId) || null;
            dispatchTaskEventNotifications(telegramSettings, currentUser, {
              kind: editing ? 'updated' : 'created',
              clientName: client?.name || 'Doanh nghiệp',
              periodKey: data.periodKey,
              stepOrder: data.stepOrder,
              taskTitle: data.title,
              status: data.status,
              dueDate: data.dueDate,
              completedAt: data.completedAt,
              assignee,
              previousAssigneeId: editing?.assigneeId,
              newAssigneeId: effectiveAssigneeId,
              muteChatId,
            });
          }}
          onDelete={async (id) => {
            const target = tasks.find((t) => t.id === id);
            await removeTask(id);
            showToast('Đã xóa công việc.');
            if (target) {
              const client = clients.find((c) => c.id === target.clientId);
              const assignee = members.find((m) => m.id === target.assigneeId) || null;
              dispatchTaskEventNotifications(telegramSettings, currentUser, {
                kind: 'deleted',
                clientName: client?.name || 'Doanh nghiệp',
                periodKey: target.periodKey,
                stepOrder: target.stepOrder,
                taskTitle: target.title,
                status: target.status,
                dueDate: target.dueDate,
                assignee,
                muteChatId,
              });
            }
          }}
          onRemindTelegram={
            currentUser.role !== 'viewer'
              ? async (payload) => {
                  const client = clients.find((c) => c.id === payload.clientId);
                  const assignee = members.find((m) => m.id === payload.assigneeId) || null;
                  await sendTaskReminderToAssignee({
                    settings: telegramSettings,
                    actor: currentUser,
                    assignee,
                    clientName: client?.name || 'Doanh nghiệp',
                    clientTaxCode: client?.taxCode,
                    periodKey: payload.periodKey,
                    stepOrder: payload.stepOrder,
                    taskTitle: payload.title,
                    dueDate: payload.dueDate,
                    status: payload.status,
                    priority: payload.priority,
                    waitingCustomer: payload.waitingCustomer,
                    notes: payload.notes,
                  });
                  await recordTaskReminder(currentUser, payload.taskId);
                  showToast(`Đã gửi nhắc việc Telegram tới ${assignee?.name || 'nhân sự'}.`);
                }
              : undefined
          }
        />
      )}

      {taxModal.open && (
        <TaxModal
          initial={taxModal.editing}
          defaultClientId={taxModal.clientId || selectedClientId || undefined}
          defaultPeriodKey={periodKey}
          clients={clients}
          isAdmin={isAdmin}
          onClose={() => setTaxModal({ open: false, editing: null })}
          onSave={async (data) => {
            const editing = taxModal.editing;
            await saveTaxRecord(currentUser, data, editing?.id);
            showToast('Đã lưu sổ thuế.');
            const client = clients.find((c) => c.id === data.clientId);
            const totalEst = data.vatEstimated + data.pitEstimated + data.citEstimated;
            const totalPaid = data.vatPaid + data.pitPaid + data.citPaid;
            dispatchAdminChangeNotification(telegramSettings, currentUser, {
              title: editing ? 'Cập nhật sổ theo dõi thuế' : 'Thêm sổ theo dõi thuế',
              details: [
                `• Doanh nghiệp: <b>${formatHtml(client?.name || data.clientId)}</b>`,
                `• Kỳ thuế: <code>${formatHtml(data.periodKey)}</code> (${data.periodType === 'quarter' ? 'Quý' : 'Tháng'})`,
                `• Tạm tính: <b>${totalEst.toLocaleString('vi-VN')} đ</b> · Đã nộp: <b>${totalPaid.toLocaleString('vi-VN')} đ</b>`,
              ],
              muteChatId,
            });
          }}
          onDelete={async (id) => {
            const target = taxRecords.find((r) => r.id === id);
            await removeTaxRecord(id);
            showToast('Đã xóa bản ghi thuế.');
            const client = target ? clients.find((c) => c.id === target.clientId) : undefined;
            dispatchAdminChangeNotification(telegramSettings, currentUser, {
              title: 'Xóa bản ghi sổ thuế',
              details: [
                client ? `• Doanh nghiệp: <b>${formatHtml(client.name)}</b>` : '',
                target ? `• Kỳ thuế: <code>${formatHtml(target.periodKey)}</code>` : '',
              ].filter(Boolean),
              muteChatId,
            });
          }}
        />
      )}

      {memberModal.open && isAdmin && (
        <MemberModal
          initial={memberModal.editing}
          onClose={() => setMemberModal({ open: false, editing: null })}
          onSave={async (data) => {
            const editing = memberModal.editing;
            await saveMember(currentUser, data, editing?.id);
            showToast('Đã lưu thông tin nhân sự.');
            dispatchAdminChangeNotification(telegramSettings, currentUser, {
              title: editing ? 'Cập nhật hồ sơ nhân sự' : 'Thêm nhân sự kế toán mới',
              details: [
                `• Họ tên: <b>${formatHtml(data.name)}</b> — ${formatHtml(data.position)}`,
                `• Email: <code>${formatHtml(data.email)}</code>${data.telegramChatId ? ` · TG: <code>${formatHtml(data.telegramChatId)}</code>` : ''}`,
              ],
              muteChatId,
            });
          }}
        />
      )}

      {templateModal.open && isAdmin && (
        <TemplateModal
          initial={templateModal.editing}
          onClose={() => setTemplateModal({ open: false, editing: null })}
          onSave={async (data) => {
            const editing = templateModal.editing;
            await saveTaskTemplate(currentUser, data, editing?.id);
            showToast('Đã lưu mẫu công việc.');
            dispatchAdminChangeNotification(telegramSettings, currentUser, {
              title: editing ? 'Cập nhật mẫu công việc chuẩn' : 'Thêm mẫu công việc chuẩn',
              details: [`• Bước ${data.stepOrder} (<code>${formatHtml(data.code)}</code>): <b>${formatHtml(data.title)}</b>`],
              muteChatId,
            });
          }}
          onDelete={async (id) => {
            const target = templates.find((t) => t.id === id);
            await removeTaskTemplate(id);
            showToast('Đã xóa mẫu việc.');
            dispatchAdminChangeNotification(telegramSettings, currentUser, {
              title: 'Xóa mẫu công việc chuẩn',
              details: target ? [`• Bước ${target.stepOrder}: <b>${formatHtml(target.title)}</b>`] : [],
              muteChatId,
            });
          }}
        />
      )}

      {workflowModal.open && isAdmin && (
        <WorkflowStepModal
          initial={workflowModal.editing}
          nextOrder={
            workflowSteps.length > 0
              ? Math.max(...workflowSteps.map((s) => s.order)) + 1
              : 1
          }
          onClose={() => setWorkflowModal({ open: false, editing: null })}
          onSave={async (data) => {
            const editing = workflowModal.editing;
            await saveWorkflowStep(currentUser, data, editing?.id);
            showToast(
              editing
                ? 'Đã cập nhật bước quy trình.'
                : 'Đã thêm bước quy trình mới.'
            );
            dispatchAdminChangeNotification(telegramSettings, currentUser, {
              title: editing ? 'Cập nhật bước quy trình làm việc' : 'Thêm bước quy trình làm việc',
              details: [`• Bước ${data.order} (${formatHtml(data.phase)}): <b>${formatHtml(data.title)}</b>`],
              muteChatId,
            });
          }}
          onDelete={async (id) => {
            const target = workflowSteps.find((s) => s.id === id);
            await removeWorkflowStep(id);
            showToast('Đã xóa bước quy trình.');
            dispatchAdminChangeNotification(telegramSettings, currentUser, {
              title: 'Xóa bước quy trình làm việc',
              details: target ? [`• Bước ${target.order}: <b>${formatHtml(target.title)}</b>`] : [],
              muteChatId,
            });
          }}
        />
      )}

      {completionModal && (
        <TaskCompletionDateModal
          task={completionModal.task}
          clientName={clients.find((c) => c.id === completionModal.task.clientId)?.name}
          onClose={() => setCompletionModal(null)}
          onConfirm={async (completedAt) => {
            const targetTask = completionModal.task;
            await quickUpdateTaskStatus(
              targetTask,
              'Hoàn thành',
              false,
              completedAt
            );
            showToast(`Đã hoàn thành (thực tế: ${formatDateVN(completedAt)}).`);
            const client = clients.find((c) => c.id === targetTask.clientId);
            const assignee = members.find((m) => m.id === targetTask.assigneeId) || null;
            dispatchTaskEventNotifications(telegramSettings, currentUser, {
              kind: 'status',
              clientName: client?.name || 'Doanh nghiệp',
              periodKey: targetTask.periodKey,
              stepOrder: targetTask.stepOrder,
              taskTitle: targetTask.title,
              status: 'Hoàn thành',
              dueDate: targetTask.dueDate,
              completedAt,
              assignee,
              muteChatId,
            });
          }}
        />
      )}

      {personalSettingsOpen && currentUser.role !== 'viewer' && (
        <PersonalSettingsModal
          currentUser={currentUser}
          member={myMember}
          prefs={personalPrefs}
          telegramSettings={telegramSettings}
          weekKey={weekKey}
          clients={clients}
          tasks={tasks}
          members={members}
          plans={plans}
          onClose={() => setPersonalSettingsOpen(false)}
          onSave={async (payload) => {
            await savePersonalTelegramPrefs(currentUser, payload);
            showToast('Đã lưu cài đặt cá nhân & lịch Telegram.');
          }}
        />
      )}

      {/* Toast Notification */}
      {toast && (
        <div
          className={`fixed bottom-5 right-5 z-50 rounded-lg border px-4 py-2.5 text-xs font-semibold shadow-lg transition-all ${
            toast.kind === 'err'
              ? 'border-red-200 bg-red-50 text-red-700'
              : 'border-slate-800 bg-slate-900 text-white'
          }`}
        >
          {toast.msg}
        </div>
      )}
    </div>
  );
}

export default function App() {
  return (
    <ErrorBoundary>
      <AppShell />
    </ErrorBoundary>
  );
}
