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
  TaskStatus,
  TaskTemplate,
  TaxRecord,
  WeeklyPlan,
  WorkflowStep,
} from './types';
import {
  ensureUserAccount,
  fetchNotifLastSeen,
  generatePeriodTasksForClients,
  markNotificationsSeen,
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
  saveTask,
  saveTaskTemplate,
  saveTaxRecord,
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
  subscribeTasks,
  subscribeTasksForClientIds,
  subscribeTaskTemplates,
  subscribeTaxRecords,
  subscribeTaxRecordsForClientIds,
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
  const myMemberId = useMemo(() => {
    if (!currentUser) return '';
    const email = currentUser.email.toLowerCase();
    return members.find((m) => m.email.toLowerCase() === email)?.id || '';
  }, [members, currentUser]);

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
      unsubs.push(subscribeUsers(setUsers, () => {}));
      unsubs.push(
        subscribeAccountInvites(setAccountInvites, (err) => {
          showToast(`Lỗi tải danh sách tài khoản chờ: ${err.message}`, 'err');
        })
      );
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
      .then((added) => {
        if (added > 0) {
          showToast(
            `Đã tự động khởi tạo ${added} đầu việc chuẩn cho kỳ ${todayPeriod.slice(5)}/${todayPeriod.slice(0, 4)}.`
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
      const added = await generatePeriodTasksForClients(
        currentUser,
        list,
        templates,
        tasks,
        periodKey
      );
      if (added > 0) {
        showToast(`Đã khởi tạo ${added} đầu việc chuẩn cho kỳ ${periodKey}.`);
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
              }}
              onQuickStatusChange={handleQuickStatusChange}
              onEditTask={(t) => setTaskModal({ open: true, editing: t })}
              onNavigate={handleNavigate}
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
              }}
              onQuickStatusChange={handleQuickStatusChange}
              onUpdateCompletedDate={handleUpdateTaskCompletedDate}
              onEditTask={(t) => setTaskModal({ open: true, editing: t })}
              onSelectClient={(id) => handleNavigate('clients', id)}
              onAddOrEditTax={(clientId, existing) =>
                setTaxModal({ open: true, editing: existing || null, clientId })
              }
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
              }}
              onMoveStep={async (stepA, stepB) => {
                await swapWorkflowStepOrder(currentUser, stepA, stepB);
                showToast('Đã cập nhật thứ tự quy trình.');
              }}
              onSeedDefaults={async () => {
                await seedDefaultWorkflowSteps(currentUser);
                showToast('Đã nạp quy trình làm việc chuẩn 8 bước.');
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
              }}
            />
          )}

          {activeSection === 'accounts' && isAdmin && (
            <AccountsView
              currentUser={currentUser}
              users={users}
              invites={accountInvites}
              onUpdateAccess={async (uid, payload) => {
                await updateUserAccess(uid, payload);
                showToast('Đã cập nhật quyền truy cập.');
              }}
              onSaveInvite={async (payload) => {
                await saveAccountInvite(currentUser, payload);
                showToast(`Đã cấp quyền trước cho ${payload.email}.`);
              }}
              onDeleteInvite={async (inviteEmail) => {
                await removeAccountInvite(inviteEmail);
                showToast(`Đã xóa lời mời ${inviteEmail}.`);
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
            const savedId = await saveClient(currentUser, data, clientModal.editing?.id, isAdmin);
            if (!clientModal.editing && savedId && data.status === 'active') {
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
              let totalAdded = 0;
              for (const pKey of targetPeriods) {
                totalAdded += await generatePeriodTasksForClients(
                  currentUser,
                  [newClientObj],
                  templates,
                  tasks,
                  pKey,
                  { verifyRemote: true }
                );
              }
              showToast(
                totalAdded > 0
                  ? `Đã thêm doanh nghiệp và tự động tạo ${totalAdded} đầu việc chuẩn.`
                  : 'Đã thêm doanh nghiệp mới.'
              );
            } else {
              showToast(
                clientModal.editing ? 'Đã cập nhật doanh nghiệp.' : 'Đã thêm doanh nghiệp mới.'
              );
            }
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
            await saveContract(currentUser, data, contractModal.editing?.id);
            showToast('Đã lưu hợp đồng.');
          }}
          onDelete={async (id) => {
            await removeContract(id);
            showToast('Đã xóa hợp đồng.');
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
            await saveInvoice(currentUser, data, invoiceModal.editing?.id);
            showToast('Đã lưu hóa đơn.');
          }}
          onDelete={async (id) => {
            await removeInvoice(id);
            showToast('Đã xóa hóa đơn.');
          }}
        />
      )}

      {taskModal.open && (
        <TaskModal
          initial={taskModal.editing}
          defaultPeriodKey={periodKey}
          clients={clients}
          members={members}
          isAdmin={isAdmin}
          onClose={() => setTaskModal({ open: false, editing: null })}
          onSave={async (data) => {
            await saveTask(currentUser, data, taskModal.editing?.id, isAdmin);
            showToast('Đã lưu công việc.');
          }}
          onDelete={async (id) => {
            await removeTask(id);
            showToast('Đã xóa công việc.');
          }}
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
            await saveTaxRecord(currentUser, data, taxModal.editing?.id);
            showToast('Đã lưu sổ thuế.');
          }}
          onDelete={async (id) => {
            await removeTaxRecord(id);
            showToast('Đã xóa bản ghi thuế.');
          }}
        />
      )}

      {memberModal.open && isAdmin && (
        <MemberModal
          initial={memberModal.editing}
          onClose={() => setMemberModal({ open: false, editing: null })}
          onSave={async (data) => {
            await saveMember(currentUser, data, memberModal.editing?.id);
            showToast('Đã lưu thông tin nhân sự.');
          }}
        />
      )}

      {templateModal.open && isAdmin && (
        <TemplateModal
          initial={templateModal.editing}
          onClose={() => setTemplateModal({ open: false, editing: null })}
          onSave={async (data) => {
            await saveTaskTemplate(currentUser, data, templateModal.editing?.id);
            showToast('Đã lưu mẫu công việc.');
          }}
          onDelete={async (id) => {
            await removeTaskTemplate(id);
            showToast('Đã xóa mẫu việc.');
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
            await saveWorkflowStep(currentUser, data, workflowModal.editing?.id);
            showToast(
              workflowModal.editing
                ? 'Đã cập nhật bước quy trình.'
                : 'Đã thêm bước quy trình mới.'
            );
          }}
          onDelete={async (id) => {
            await removeWorkflowStep(id);
            showToast('Đã xóa bước quy trình.');
          }}
        />
      )}

      {completionModal && (
        <TaskCompletionDateModal
          task={completionModal.task}
          clientName={clients.find((c) => c.id === completionModal.task.clientId)?.name}
          onClose={() => setCompletionModal(null)}
          onConfirm={async (completedAt) => {
            await quickUpdateTaskStatus(
              completionModal.task,
              'Hoàn thành',
              false,
              completedAt
            );
            showToast(`Đã hoàn thành (thực tế: ${formatDateVN(completedAt)}).`);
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
