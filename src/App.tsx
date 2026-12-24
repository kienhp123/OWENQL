import React, { useEffect, useMemo, useState } from 'react';
import { onAuthStateChanged, signInWithPopup, signOut } from 'firebase/auth';
import { auth, googleProvider } from './firebase';
import {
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
} from './types';
import {
  ensureUserAccount,
  fetchNotifLastSeen,
  generatePeriodTasksForClients,
  markNotificationsSeen,
  removeClient,
  removeContract,
  removeInvoice,
  removeMember,
  removeTask,
  removeTaskTemplate,
  removeTaxRecord,
  saveClient,
  saveContract,
  saveInvoice,
  saveMember,
  saveTask,
  saveTaskTemplate,
  saveTaxRecord,
  saveWeeklyPlan,
  seedAccountingDemoData,
  seedDefaultTaskTemplates,
  subscribeClients,
  subscribeContracts,
  subscribeInvoices,
  subscribeMembers,
  subscribeTasks,
  subscribeTaskTemplates,
  subscribeTaxRecords,
  subscribeUsers,
  subscribeWeeklyPlans,
  updateUserAccess,
  quickUpdateTaskStatus,
} from './services/firestoreService';
import { getCurrentISOWeek, getCurrentPeriodKey } from './utils/accounting';
import { ErrorBoundary } from './components/ErrorBoundary';
import { AuthGate } from './components/AuthGate';
import { Sidebar } from './components/Sidebar';
import { TopBar } from './components/TopBar';
import { DashboardView } from './components/DashboardView';
import { ClientsView } from './components/ClientsView';
import { ClientWorkspaceView } from './components/ClientWorkspaceView';
import { TasksWorkspace } from './components/TasksWorkspace';
import { TaxesView } from './components/TaxesView';
import { BillingView } from './components/BillingView';
import { CatalogView, PlansView } from './components/PlansAndCatalogView';
import { AccountsView, TeamView } from './components/TeamAndAccountsView';
import {
  ClientModal,
  ContractModal,
  InvoiceModal,
  MemberModal,
  TaskModal,
  TaxModal,
  TemplateModal,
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
  const [taxRecords, setTaxRecords] = useState<TaxRecord[]>([]);
  const [plans, setPlans] = useState<WeeklyPlan[]>([]);
  const [users, setUsers] = useState<AuthUser[]>([]);
  const [lastSeenAt, setLastSeenAt] = useState<string | null>(null);

  const [toast, setToast] = useState<{ msg: string; kind: 'ok' | 'err' } | null>(null);
  const [seeding, setSeeding] = useState(false);

  // Modal states
  const [clientModal, setClientModal] = useState<{ open: boolean; editing: ClientCompany | null }>({ open: false, editing: null });
  const [contractModal, setContractModal] = useState<{ open: boolean; editing: Contract | null; clientId?: string }>({ open: false, editing: null });
  const [invoiceModal, setInvoiceModal] = useState<{ open: boolean; editing: Invoice | null; clientId?: string }>({ open: false, editing: null });
  const [taskModal, setTaskModal] = useState<{ open: boolean; editing: AccountingTask | null }>({ open: false, editing: null });
  const [taxModal, setTaxModal] = useState<{ open: boolean; editing: TaxRecord | null; clientId?: string }>({ open: false, editing: null });
  const [memberModal, setMemberModal] = useState<{ open: boolean; editing: Member | null }>({ open: false, editing: null });
  const [templateModal, setTemplateModal] = useState<{ open: boolean; editing: TaskTemplate | null }>({ open: false, editing: null });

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

  // Firestore live subscriptions gated on auth
  useEffect(() => {
    if (!authReady || !currentUser) return;
    const unsubs = [
      subscribeMembers(setMembers, (err) => {
        showToast(`Lỗi tải danh sách nhân sự: ${err.message}`, 'err');
      }),
      subscribeClients(setClients),
      subscribeContracts(setContracts),
      subscribeInvoices(setInvoices),
      subscribeTasks(setTasks),
      subscribeTaskTemplates(setTemplates),
      subscribeTaxRecords(setTaxRecords),
      subscribeWeeklyPlans(setPlans),
    ];
    if (currentUser.role === 'admin') {
      unsubs.push(subscribeUsers(setUsers, () => {}));
    }
    return () => unsubs.forEach((fn) => fn());
  }, [authReady, currentUser?.uid, currentUser?.role]);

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
    setActiveSection(section);
    setSelectedClientId(clientId ?? null);
  };

  const selectedClient = useMemo(
    () => clients.find((c) => c.id === selectedClientId) || null,
    [clients, selectedClientId]
  );

  // Recent Activity Notifications
  const notifications = useMemo<ActivityNotification[]>(() => {
    const items: ActivityNotification[] = [];
    for (const t of tasks.slice(0, 8)) {
      const client = clients.find((c) => c.id === t.clientId);
      items.push({
        id: `t_${t.id}`,
        kind: 'task',
        targetId: t.id,
        clientId: t.clientId,
        title: `${t.stepOrder}. ${t.title} — ${t.status}`,
        subtitle: client?.name || 'Doanh nghiệp',
        actorName: t.createdByName,
        createdAt: t.updatedAt,
        unread: !lastSeenAt || t.updatedAt > lastSeenAt,
      });
    }
    for (const c of clients.slice(0, 4)) {
      items.push({
        id: `c_${c.id}`,
        kind: 'client',
        targetId: c.id,
        clientId: c.id,
        title: `Hồ sơ: ${c.name}`,
        subtitle: `MST ${c.taxCode}`,
        actorName: c.createdByName,
        createdAt: c.updatedAt,
        unread: !lastSeenAt || c.updatedAt > lastSeenAt,
      });
    }
    return items.sort((a, b) => b.createdAt.localeCompare(a.createdAt)).slice(0, 12);
  }, [tasks, clients, lastSeenAt]);

  const handlePrimaryAction = () => {
    if (activeSection === 'clients' && !selectedClient) {
      setClientModal({ open: true, editing: null });
    } else if (activeSection === 'taxes') {
      setTaxModal({ open: true, editing: null });
    } else if (activeSection === 'billing') {
      setInvoiceModal({ open: true, editing: null });
    } else if (activeSection === 'team') {
      setMemberModal({ open: true, editing: null });
    } else if (activeSection === 'catalog') {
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

        <main className="flex-1 p-4 sm:p-6 lg:p-8 max-w-[1440px] w-full mx-auto">
          {activeSection === 'overview' && (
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
              onQuickStatusChange={async (task, status: TaskStatus) => {
                await quickUpdateTaskStatus(task, status);
                showToast(`Đã cập nhật trạng thái: ${status}`);
              }}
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
              onQuickStatusChange={async (task, status: TaskStatus) => {
                await quickUpdateTaskStatus(task, status);
                showToast(`Đã cập nhật trạng thái: ${status}`);
              }}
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

          {activeSection === 'billing' && (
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

          {(activeSection === 'general-plan' || activeSection === 'personal-plan') && (
            <PlansView
              scope={activeSection === 'general-plan' ? 'general' : 'member'}
              weekKey={weekKey}
              onChangeWeek={setWeekKey}
              currentUser={currentUser}
              members={members}
              plans={plans}
              onSavePlan={async (payload) => {
                await saveWeeklyPlan(currentUser, payload);
                showToast('Đã lưu kế hoạch tuần.');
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

          {activeSection === 'team' && (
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
              onUpdateAccess={async (uid, payload) => {
                await updateUserAccess(uid, payload);
                showToast('Đã cập nhật quyền truy cập.');
              }}
            />
          )}
        </main>
      </div>

      {/* Modals */}
      {clientModal.open && (
        <ClientModal
          initial={clientModal.editing}
          members={members}
          onClose={() => setClientModal({ open: false, editing: null })}
          onSave={async (data) => {
            await saveClient(currentUser, data, clientModal.editing?.id);
            showToast(clientModal.editing ? 'Đã cập nhật doanh nghiệp.' : 'Đã thêm doanh nghiệp mới.');
          }}
        />
      )}

      {contractModal.open && (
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

      {invoiceModal.open && (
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

      {memberModal.open && (
        <MemberModal
          initial={memberModal.editing}
          onClose={() => setMemberModal({ open: false, editing: null })}
          onSave={async (data) => {
            await saveMember(currentUser, data, memberModal.editing?.id);
            showToast('Đã lưu thông tin nhân sự.');
          }}
        />
      )}

      {templateModal.open && (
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
