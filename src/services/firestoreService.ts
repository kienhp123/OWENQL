import {
  collection,
  deleteDoc,
  doc,
  getDoc,
  getDocs,
  increment,
  limit,
  onSnapshot,
  query,
  serverTimestamp,
  setDoc,
  Timestamp,
  updateDoc,
  where,
  writeBatch,
} from 'firebase/firestore';
import {
  BOOTSTRAPPED_ADMIN_EMAIL,
  db,
  handleFirestoreError,
  OperationType,
} from '../firebase';
import {
  AccountInvite,
  AccountingTask,
  AuthUser,
  ClientCompany,
  Contract,
  Invoice,
  Member,
  PersonalTelegramPrefs,
  TaskStatus,
  TaskTemplate,
  TaxRecord,
  TelegramSettings,
  UserRole,
  WeeklyPlan,
  WorkflowStep,
} from '../types';
import {
  BulkGeneratedTaskSummaryItem,
  DEFAULT_TELEGRAM_SETTINGS,
  makeDefaultPersonalTelegramPrefs,
} from './telegramService';
import {
  computeTemplateDueDate,
  DEFAULT_ACCOUNTING_TEMPLATES,
  DEFAULT_WORKFLOW_STEPS,
  getTodayStr,
  isTemplateActiveForClient,
  makeSafeDocId,
} from '../utils/accounting';

function tsToIso(value: unknown): string {
  if (value instanceof Timestamp) {
    return value.toDate().toISOString();
  }
  if (typeof value === 'string') return value;
  return new Date().toISOString();
}

function clampStr(value: unknown, max: number): string {
  return String(value ?? '').trim().slice(0, max);
}

function clampNum(value: unknown, min = 0, max = 10_000_000_000_000): number {
  const n = Number(value);
  if (!Number.isFinite(n)) return min;
  return Math.min(max, Math.max(min, n));
}

// ---------------------------------------------------------------------------
// Auth User Profile & Roles
// ---------------------------------------------------------------------------
export async function ensureUserAccount(firebaseUser: {
  uid: string;
  email: string | null;
  displayName: string | null;
}): Promise<AuthUser> {
  const path = `users/${firebaseUser.uid}`;
  const ref = doc(db, 'users', firebaseUser.uid);
  const email = (firebaseUser.email || '').trim().toLowerCase();
  const name = clampStr(firebaseUser.displayName || email.split('@')[0] || 'Người dùng', 120);
  const isBootAdmin = email === BOOTSTRAPPED_ADMIN_EMAIL.toLowerCase();

  try {
    const snap = await getDoc(ref);
    if (snap.exists()) {
      const data = snap.data();
      return {
        id: snap.id,
        uid: data.uid,
        name: data.name,
        email: data.email,
        role: data.role as UserRole,
        active: Boolean(data.active),
        createdAt: tsToIso(data.createdAt),
        updatedAt: tsToIso(data.updatedAt),
      };
    }

    let role: UserRole = isBootAdmin ? 'admin' : 'viewer';
    if (!isBootAdmin && email) {
      try {
        const inviteSnap = await getDoc(doc(db, 'accountInvites', email));
        if (inviteSnap.exists()) {
          const inviteData = inviteSnap.data();
          if (
            inviteData.active === true &&
            (inviteData.role === 'admin' ||
              inviteData.role === 'member' ||
              inviteData.role === 'viewer')
          ) {
            role = inviteData.role;
          }
        }
      } catch {
        // Fallback safely to viewer if invite check is unavailable
      }
    }
    await setDoc(ref, {
      uid: firebaseUser.uid,
      name,
      email,
      role,
      active: true,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });

    const created = await getDoc(ref);
    const d = created.data() || {};
    return {
      id: firebaseUser.uid,
      uid: firebaseUser.uid,
      name: d.name || name,
      email: d.email || email,
      role: (d.role || role) as UserRole,
      active: d.active !== false,
      createdAt: tsToIso(d.createdAt),
      updatedAt: tsToIso(d.updatedAt),
    };
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

export function subscribeUsers(
  onData: (users: AuthUser[]) => void,
  onError?: (err: Error) => void
) {
  const q = query(collection(db, 'users'), limit(100));
  return onSnapshot(
    q,
    (snap) => {
      const rows: AuthUser[] = snap.docs.map((d) => {
        const data = d.data();
        return {
          id: d.id,
          uid: data.uid || d.id,
          name: data.name || '',
          email: data.email || '',
          role: data.role || 'viewer',
          active: data.active !== false,
          createdAt: tsToIso(data.createdAt),
          updatedAt: tsToIso(data.updatedAt),
        };
      });
      onData(rows.sort((a, b) => a.name.localeCompare(b.name, 'vi')));
    },
    (error) => {
      if (onError) onError(error);
      else handleFirestoreError(error, OperationType.LIST, 'users');
    }
  );
}

export async function updateUserAccess(
  userId: string,
  payload: { name: string; role: UserRole; active: boolean }
) {
  const path = `users/${userId}`;
  try {
    await updateDoc(doc(db, 'users', userId), {
      name: clampStr(payload.name, 120),
      role: payload.role,
      active: payload.active,
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export function subscribeAccountInvites(
  onData: (rows: AccountInvite[]) => void,
  onError?: (err: Error) => void
) {
  const q = query(
    collection(db, 'accountInvites'),
    where('role', 'in', ['admin', 'member', 'viewer']),
    limit(100)
  );
  return onSnapshot(
    q,
    (snap) => {
      const rows: AccountInvite[] = snap.docs.map((d) => {
        const x = d.data();
        return {
          id: d.id,
          email: x.email || d.id,
          name: x.name || '',
          role: (x.role as UserRole) || 'member',
          active: x.active !== false,
          createdBy: x.createdBy || '',
          createdAt: tsToIso(x.createdAt),
          updatedAt: tsToIso(x.updatedAt),
        };
      });
      onData(rows.sort((a, b) => a.email.localeCompare(b.email)));
    },
    (error) => {
      if (onError) onError(error);
      else handleFirestoreError(error, OperationType.LIST, 'accountInvites');
    }
  );
}

export async function saveAccountInvite(
  actor: AuthUser,
  payload: { email: string; name: string; role: UserRole; active: boolean }
) {
  const cleanEmail = clampStr(payload.email, 160).toLowerCase();
  const path = `accountInvites/${cleanEmail}`;
  const ref = doc(db, 'accountInvites', cleanEmail);
  try {
    const snap = await getDoc(ref);
    if (snap.exists()) {
      await updateDoc(ref, {
        name: clampStr(payload.name, 120),
        role: payload.role,
        active: payload.active,
        updatedAt: serverTimestamp(),
      });
    } else {
      await setDoc(ref, {
        email: cleanEmail,
        name: clampStr(payload.name, 120),
        role: payload.role,
        active: payload.active,
        createdBy: actor.uid,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    }
    return cleanEmail;
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

export async function removeAccountInvite(inviteEmail: string) {
  const cleanEmail = clampStr(inviteEmail, 160).toLowerCase();
  try {
    await deleteDoc(doc(db, 'accountInvites', cleanEmail));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, `accountInvites/${cleanEmail}`);
  }
}

export async function fetchNotifLastSeen(uid: string): Promise<string | null> {
  const path = `users/${uid}/preferences/notifications`;
  try {
    const snap = await getDoc(doc(db, 'users', uid, 'preferences', 'notifications'));
    if (!snap.exists()) return null;
    return tsToIso(snap.data().lastSeenAt);
  } catch {
    return null;
  }
}

export async function markNotificationsSeen(uid: string) {
  const path = `users/${uid}/preferences/notifications`;
  try {
    await setDoc(doc(db, 'users', uid, 'preferences', 'notifications'), {
      lastSeenAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

// ---------------------------------------------------------------------------
// Generic Subscriptions (bounded by limit)
// ---------------------------------------------------------------------------
export function subscribeMembers(
  onData: (rows: Member[]) => void,
  onError?: (err: Error) => void
) {
  const q = query(collection(db, 'members'), where('name', '>=', ''), limit(100));
  return onSnapshot(
    q,
    (snap) => {
      onData(
        snap.docs
          .map((d) => {
            const x = d.data();
            return {
              id: d.id,
              name: x.name || '',
              position: x.position || '',
              email: x.email || '',
              phone: x.phone || '',
              color: x.color || '#1d4ed8',
              telegramChatId: String(x.telegramChatId || ''),
              createdBy: x.createdBy || '',
              createdAt: tsToIso(x.createdAt),
              updatedAt: tsToIso(x.updatedAt),
            } as Member;
          })
          .sort((a, b) => a.name.localeCompare(b.name, 'vi'))
      );
    },
    (error) => {
      if (onError) onError(error);
      else handleFirestoreError(error, OperationType.LIST, 'members');
    }
  );
}

export function subscribeClients(onData: (rows: ClientCompany[]) => void) {
  const q = query(collection(db, 'clients'), where('status', 'in', ['active', 'paused', 'closed']), limit(200));
  return onSnapshot(
    q,
    (snap) => {
      onData(
        snap.docs
          .map((d) => {
            const x = d.data();
            return {
              id: d.id,
              code: x.code || '',
              name: x.name || '',
              taxCode: x.taxCode || '',
              taxCycle: x.taxCycle === 'monthly' ? 'monthly' : 'quarterly',
              contactName: x.contactName || '',
              contactPhone: x.contactPhone || '',
              contactEmail: x.contactEmail || '',
              address: x.address || '',
              industry: x.industry || '',
              assigneeId: x.assigneeId || '',
              status: x.status || 'active',
              notes: x.notes || '',
              createdBy: x.createdBy || '',
              createdByName: x.createdByName || '',
              createdAt: tsToIso(x.createdAt),
              updatedAt: tsToIso(x.updatedAt),
            } as ClientCompany;
          })
          .sort((a, b) => a.name.localeCompare(b.name, 'vi'))
      );
    },
    (error) => handleFirestoreError(error, OperationType.LIST, 'clients')
  );
}

export function subscribeContracts(onData: (rows: Contract[]) => void) {
  const q = query(
    collection(db, 'contracts'),
    where('status', 'in', ['draft', 'active', 'expiring', 'expired']),
    limit(300)
  );
  return onSnapshot(
    q,
    (snap) => {
      onData(
        snap.docs
          .map((d) => {
            const x = d.data();
            return {
              id: d.id,
              clientId: x.clientId || '',
              contractNo: x.contractNo || '',
              title: x.title || '',
              signedDate: x.signedDate || '',
              startDate: x.startDate || '',
              endDate: x.endDate || '',
              serviceFee: Number(x.serviceFee) || 0,
              billingCycle: x.billingCycle || 'monthly',
              status: x.status || 'active',
              notes: x.notes || '',
              createdBy: x.createdBy || '',
              createdByName: x.createdByName || '',
              createdAt: tsToIso(x.createdAt),
              updatedAt: tsToIso(x.updatedAt),
            } as Contract;
          })
          .sort((a, b) => (b.startDate || '').localeCompare(a.startDate || ''))
      );
    },
    (error) => handleFirestoreError(error, OperationType.LIST, 'contracts')
  );
}

export function subscribeInvoices(onData: (rows: Invoice[]) => void) {
  const q = query(
    collection(db, 'invoices'),
    where('status', 'in', ['draft', 'issued', 'paid', 'overdue']),
    limit(400)
  );
  return onSnapshot(
    q,
    (snap) => {
      onData(
        snap.docs
          .map((d) => {
            const x = d.data();
            return {
              id: d.id,
              clientId: x.clientId || '',
              contractId: x.contractId || '',
              invoiceNo: x.invoiceNo || '',
              periodKey: x.periodKey || '',
              issueDate: x.issueDate || '',
              dueDate: x.dueDate || '',
              amount: Number(x.amount) || 0,
              vatRate: Number(x.vatRate) || 0,
              totalAmount: Number(x.totalAmount) || 0,
              status: x.status || 'draft',
              paidDate: x.paidDate || '',
              notes: x.notes || '',
              createdBy: x.createdBy || '',
              createdByName: x.createdByName || '',
              createdAt: tsToIso(x.createdAt),
              updatedAt: tsToIso(x.updatedAt),
            } as Invoice;
          })
          .sort((a, b) => (b.periodKey || '').localeCompare(a.periodKey || ''))
      );
    },
    (error) => handleFirestoreError(error, OperationType.LIST, 'invoices')
  );
}

export function subscribeTasks(onData: (rows: AccountingTask[]) => void) {
  const q = query(
    collection(db, 'tasks'),
    where('status', 'in', ['Cần làm', 'Đang thực hiện', 'Chờ khách', 'Hoàn thành', 'Không áp dụng']),
    limit(600)
  );
  return onSnapshot(
    q,
    (snap) => {
      onData(
        snap.docs
          .map((d) => {
            const x = d.data();
            return {
              id: d.id,
              clientId: x.clientId || '',
              periodKey: x.periodKey || '',
              stepOrder: Number(x.stepOrder) || 1,
              taskCode: x.taskCode || '',
              title: x.title || '',
              cycleLabel: x.cycleLabel || '',
              dueDate: x.dueDate || '',
              assigneeId: x.assigneeId || '',
              priority: x.priority || 'Trung bình',
              status: (x.status as TaskStatus) || 'Cần làm',
              waitingCustomer: Boolean(x.waitingCustomer),
              dependsOnSteps: Array.isArray(x.dependsOnSteps) ? x.dependsOnSteps.map(Number) : [],
              notes: x.notes || '',
              completedAt: x.completedAt || '',
              reminderCount: Number(x.reminderCount) || 0,
              lastRemindedAt: tsToIso(x.lastRemindedAt),
              lastRemindedByName: String(x.lastRemindedByName || ''),
              createdBy: x.createdBy || '',
              createdByName: x.createdByName || '',
              createdAt: tsToIso(x.createdAt),
              updatedAt: tsToIso(x.updatedAt),
            } as AccountingTask;
          })
          .sort((a, b) => a.stepOrder - b.stepOrder)
      );
    },
    (error) => handleFirestoreError(error, OperationType.LIST, 'tasks')
  );
}

export function subscribeTaskTemplates(onData: (rows: TaskTemplate[]) => void) {
  const q = query(
    collection(db, 'taskTemplates'),
    where('cycle', 'in', ['monthly', 'monthly_only', 'quarterly_only']),
    limit(50)
  );
  return onSnapshot(
    q,
    (snap) => {
      onData(
        snap.docs
          .map((d) => {
            const x = d.data();
            return {
              id: d.id,
              stepOrder: Number(x.stepOrder) || 1,
              code: x.code || '',
              title: x.title || '',
              cycle: x.cycle || 'monthly',
              cycleLabel: x.cycleLabel || '',
              dueMonthOffset: Number(x.dueMonthOffset) === 0 ? 0 : 1,
              dueDay: Number(x.dueDay) || 5,
              activeMonths: Array.isArray(x.activeMonths) ? x.activeMonths.map(Number) : [],
              dependsOnSteps: Array.isArray(x.dependsOnSteps) ? x.dependsOnSteps.map(Number) : [],
              notes: x.notes || '',
              createdBy: x.createdBy || '',
              createdAt: tsToIso(x.createdAt),
              updatedAt: tsToIso(x.updatedAt),
            } as TaskTemplate;
          })
          .sort((a, b) => a.stepOrder - b.stepOrder)
      );
    },
    (error) => handleFirestoreError(error, OperationType.LIST, 'taskTemplates')
  );
}

export function subscribeTaxRecords(onData: (rows: TaxRecord[]) => void) {
  const q = query(
    collection(db, 'taxRecords'),
    where('periodType', 'in', ['month', 'quarter']),
    limit(400)
  );
  return onSnapshot(
    q,
    (snap) => {
      onData(
        snap.docs
          .map((d) => {
            const x = d.data();
            return {
              id: d.id,
              clientId: x.clientId || '',
              periodKey: x.periodKey || '',
              periodType: x.periodType === 'quarter' ? 'quarter' : 'month',
              vatEstimated: Number(x.vatEstimated) || 0,
              vatPaid: Number(x.vatPaid) || 0,
              vatPaidDate: x.vatPaidDate || '',
              pitEstimated: Number(x.pitEstimated) || 0,
              pitPaid: Number(x.pitPaid) || 0,
              pitPaidDate: x.pitPaidDate || '',
              citEstimated: Number(x.citEstimated) || 0,
              citPaid: Number(x.citPaid) || 0,
              citPaidDate: x.citPaidDate || '',
              notes: x.notes || '',
              createdBy: x.createdBy || '',
              createdByName: x.createdByName || '',
              createdAt: tsToIso(x.createdAt),
              updatedAt: tsToIso(x.updatedAt),
            } as TaxRecord;
          })
          .sort((a, b) => (b.periodKey || '').localeCompare(a.periodKey || ''))
      );
    },
    (error) => handleFirestoreError(error, OperationType.LIST, 'taxRecords')
  );
}

export function subscribeWeeklyPlans(onData: (rows: WeeklyPlan[]) => void) {
  const q = query(collection(db, 'weeklyPlans'), where('scope', 'in', ['general', 'member']), limit(200));
  return onSnapshot(
    q,
    (snap) => {
      onData(
        snap.docs.map((d) => {
          const x = d.data();
          return {
            id: d.id,
            scope: x.scope === 'member' ? 'member' : 'general',
            weekKey: x.weekKey || '',
            memberId: x.memberId || '',
            ownerEmail: x.ownerEmail || '',
            focus: x.focus || '',
            goals: x.goals || '',
            blockers: x.blockers || '',
            updatedBy: x.updatedBy || '',
            updatedByName: x.updatedByName || '',
            createdAt: tsToIso(x.createdAt),
            updatedAt: tsToIso(x.updatedAt),
          } as WeeklyPlan;
        })
      );
    },
    (error) => handleFirestoreError(error, OperationType.LIST, 'weeklyPlans')
  );
}

// ---------------------------------------------------------------------------
// Scoped Subscriptions for Member (Kế toán viên) Role
// ---------------------------------------------------------------------------
function mapMemberDoc(id: string, x: Record<string, unknown>): Member {
  return {
    id,
    name: String(x.name || ''),
    position: String(x.position || ''),
    email: String(x.email || ''),
    phone: String(x.phone || ''),
    color: String(x.color || '#1d4ed8'),
    telegramChatId: String(x.telegramChatId || ''),
    createdBy: String(x.createdBy || ''),
    createdAt: tsToIso(x.createdAt),
    updatedAt: tsToIso(x.updatedAt),
  };
}

function mapClientDoc(id: string, x: Record<string, unknown>): ClientCompany {
  return {
    id,
    code: String(x.code || ''),
    name: String(x.name || ''),
    taxCode: String(x.taxCode || ''),
    taxCycle: x.taxCycle === 'monthly' ? 'monthly' : 'quarterly',
    contactName: String(x.contactName || ''),
    contactPhone: String(x.contactPhone || ''),
    contactEmail: String(x.contactEmail || ''),
    address: String(x.address || ''),
    industry: String(x.industry || ''),
    assigneeId: String(x.assigneeId || ''),
    status: (x.status as ClientCompany['status']) || 'active',
    notes: String(x.notes || ''),
    createdBy: String(x.createdBy || ''),
    createdByName: String(x.createdByName || ''),
    createdAt: tsToIso(x.createdAt),
    updatedAt: tsToIso(x.updatedAt),
  };
}

function mapTaskDoc(id: string, x: Record<string, unknown>): AccountingTask {
  return {
    id,
    clientId: String(x.clientId || ''),
    periodKey: String(x.periodKey || ''),
    stepOrder: Number(x.stepOrder) || 1,
    taskCode: String(x.taskCode || ''),
    title: String(x.title || ''),
    cycleLabel: String(x.cycleLabel || ''),
    dueDate: String(x.dueDate || ''),
    assigneeId: String(x.assigneeId || ''),
    priority: (x.priority as AccountingTask['priority']) || 'Trung bình',
    status: (x.status as TaskStatus) || 'Cần làm',
    waitingCustomer: Boolean(x.waitingCustomer),
    dependsOnSteps: Array.isArray(x.dependsOnSteps) ? x.dependsOnSteps.map(Number) : [],
    notes: String(x.notes || ''),
    completedAt: String(x.completedAt || ''),
    reminderCount: Number(x.reminderCount) || 0,
    lastRemindedAt: tsToIso(x.lastRemindedAt),
    lastRemindedByName: String(x.lastRemindedByName || ''),
    createdBy: String(x.createdBy || ''),
    createdByName: String(x.createdByName || ''),
    createdAt: tsToIso(x.createdAt),
    updatedAt: tsToIso(x.updatedAt),
  };
}

function mapTaxDoc(id: string, x: Record<string, unknown>): TaxRecord {
  return {
    id,
    clientId: String(x.clientId || ''),
    periodKey: String(x.periodKey || ''),
    periodType: x.periodType === 'quarter' ? 'quarter' : 'month',
    vatEstimated: Number(x.vatEstimated) || 0,
    vatPaid: Number(x.vatPaid) || 0,
    vatPaidDate: String(x.vatPaidDate || ''),
    pitEstimated: Number(x.pitEstimated) || 0,
    pitPaid: Number(x.pitPaid) || 0,
    pitPaidDate: String(x.pitPaidDate || ''),
    citEstimated: Number(x.citEstimated) || 0,
    citPaid: Number(x.citPaid) || 0,
    citPaidDate: String(x.citPaidDate || ''),
    notes: String(x.notes || ''),
    createdBy: String(x.createdBy || ''),
    createdByName: String(x.createdByName || ''),
    createdAt: tsToIso(x.createdAt),
    updatedAt: tsToIso(x.updatedAt),
  };
}

export function subscribeMyMember(
  email: string,
  onData: (rows: Member[]) => void,
  onError?: (err: Error) => void
) {
  const cleanEmail = email.trim().toLowerCase();
  if (!cleanEmail) {
    onData([]);
    return () => {};
  }
  const q = query(
    collection(db, 'members'),
    where('email', '==', cleanEmail),
    limit(5)
  );
  return onSnapshot(
    q,
    (snap) => {
      onData(snap.docs.map((d) => mapMemberDoc(d.id, d.data())));
    },
    (error) => {
      if (onError) onError(error);
      else handleFirestoreError(error, OperationType.LIST, 'members');
    }
  );
}

export function subscribeAssignedClients(
  memberId: string,
  onData: (rows: ClientCompany[]) => void,
  onError?: (err: Error) => void
) {
  if (!memberId) {
    onData([]);
    return () => {};
  }
  const q = query(
    collection(db, 'clients'),
    where('assigneeId', '==', memberId),
    limit(200)
  );
  return onSnapshot(
    q,
    (snap) => {
      onData(
        snap.docs
          .map((d) => mapClientDoc(d.id, d.data()))
          .sort((a, b) => a.name.localeCompare(b.name, 'vi'))
      );
    },
    (error) => {
      if (onError) onError(error);
      else handleFirestoreError(error, OperationType.LIST, 'clients');
    }
  );
}

export function subscribeTasksForClientIds(
  clientIds: string[],
  myMemberId: string,
  onData: (rows: AccountingTask[]) => void,
  onError?: (err: Error) => void
) {
  const uniqueIds = Array.from(new Set(clientIds.filter(Boolean)));
  if (uniqueIds.length === 0 && !myMemberId) {
    onData([]);
    return () => {};
  }

  const buckets = new Map<string, Map<string, AccountingTask>>();
  const emitMerged = () => {
    const merged = new Map<string, AccountingTask>();
    buckets.forEach((bucket) => {
      bucket.forEach((task, id) => merged.set(id, task));
    });
    onData(Array.from(merged.values()).sort((a, b) => a.stepOrder - b.stepOrder));
  };

  const unsubs: Array<() => void> = [];

  for (const cid of uniqueIds) {
    const key = `c_${cid}`;
    buckets.set(key, new Map());
    const q = query(
      collection(db, 'tasks'),
      where('clientId', '==', cid),
      limit(200)
    );
    unsubs.push(
      onSnapshot(
        q,
        (snap) => {
          const next = new Map<string, AccountingTask>();
          snap.docs.forEach((d) => next.set(d.id, mapTaskDoc(d.id, d.data())));
          buckets.set(key, next);
          emitMerged();
        },
        (error) => {
          if (onError) onError(error);
          else handleFirestoreError(error, OperationType.LIST, 'tasks');
        }
      )
    );
  }

  if (myMemberId) {
    const key = `m_${myMemberId}`;
    buckets.set(key, new Map());
    const q = query(
      collection(db, 'tasks'),
      where('assigneeId', '==', myMemberId),
      limit(400)
    );
    unsubs.push(
      onSnapshot(
        q,
        (snap) => {
          const next = new Map<string, AccountingTask>();
          snap.docs.forEach((d) => next.set(d.id, mapTaskDoc(d.id, d.data())));
          buckets.set(key, next);
          emitMerged();
        },
        (error) => {
          if (onError) onError(error);
          else handleFirestoreError(error, OperationType.LIST, 'tasks');
        }
      )
    );
  }

  return () => unsubs.forEach((fn) => fn());
}

export function subscribeTaxRecordsForClientIds(
  clientIds: string[],
  onData: (rows: TaxRecord[]) => void,
  onError?: (err: Error) => void
) {
  const uniqueIds = Array.from(new Set(clientIds.filter(Boolean)));
  if (uniqueIds.length === 0) {
    onData([]);
    return () => {};
  }

  const buckets = new Map<string, Map<string, TaxRecord>>();
  const emitMerged = () => {
    const merged = new Map<string, TaxRecord>();
    buckets.forEach((bucket) => {
      bucket.forEach((rec, id) => merged.set(id, rec));
    });
    onData(
      Array.from(merged.values()).sort((a, b) =>
        (b.periodKey || '').localeCompare(a.periodKey || '')
      )
    );
  };

  const unsubs: Array<() => void> = [];
  for (const cid of uniqueIds) {
    const key = `c_${cid}`;
    buckets.set(key, new Map());
    const q = query(
      collection(db, 'taxRecords'),
      where('clientId', '==', cid),
      limit(100)
    );
    unsubs.push(
      onSnapshot(
        q,
        (snap) => {
          const next = new Map<string, TaxRecord>();
          snap.docs.forEach((d) => next.set(d.id, mapTaxDoc(d.id, d.data())));
          buckets.set(key, next);
          emitMerged();
        },
        (error) => {
          if (onError) onError(error);
          else handleFirestoreError(error, OperationType.LIST, 'taxRecords');
        }
      )
    );
  }

  return () => unsubs.forEach((fn) => fn());
}

export function subscribeOwnWeeklyPlans(
  email: string,
  onData: (rows: WeeklyPlan[]) => void,
  onError?: (err: Error) => void
) {
  const cleanEmail = email.trim().toLowerCase();
  if (!cleanEmail) {
    onData([]);
    return () => {};
  }
  const q = query(
    collection(db, 'weeklyPlans'),
    where('scope', '==', 'member'),
    where('ownerEmail', '==', cleanEmail),
    limit(100)
  );
  return onSnapshot(
    q,
    (snap) => {
      onData(
        snap.docs.map((d) => {
          const x = d.data();
          return {
            id: d.id,
            scope: 'member',
            weekKey: x.weekKey || '',
            memberId: x.memberId || '',
            ownerEmail: x.ownerEmail || '',
            focus: x.focus || '',
            goals: x.goals || '',
            blockers: x.blockers || '',
            updatedBy: x.updatedBy || '',
            updatedByName: x.updatedByName || '',
            createdAt: tsToIso(x.createdAt),
            updatedAt: tsToIso(x.updatedAt),
          } as WeeklyPlan;
        })
      );
    },
    (error) => {
      if (onError) onError(error);
      else handleFirestoreError(error, OperationType.LIST, 'weeklyPlans');
    }
  );
}

// ---------------------------------------------------------------------------
// CRUD Operations
// ---------------------------------------------------------------------------
export async function saveMember(
  actor: AuthUser,
  payload: Omit<Member, 'id' | 'createdBy' | 'createdAt' | 'updatedAt'>,
  id?: string
) {
  const docId = id || makeSafeDocId('mb', payload.name);
  const path = `members/${docId}`;
  try {
    const clean = {
      name: clampStr(payload.name, 120),
      position: clampStr(payload.position, 120),
      email: clampStr(payload.email, 160).toLowerCase(),
      phone: clampStr(payload.phone, 30),
      color: /^#[0-9a-fA-F]{6}$/.test(payload.color) ? payload.color : '#1d4ed8',
      telegramChatId: clampStr(payload.telegramChatId, 40).replace(/\s+/g, ''),
    };
    if (id) {
      await updateDoc(doc(db, 'members', id), { ...clean, updatedAt: serverTimestamp() });
    } else {
      await setDoc(doc(db, 'members', docId), {
        ...clean,
        createdBy: actor.uid,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    }
    return docId;
  } catch (error) {
    handleFirestoreError(error, id ? OperationType.UPDATE : OperationType.CREATE, path);
  }
}

export async function removeMember(id: string) {
  try {
    await deleteDoc(doc(db, 'members', id));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, `members/${id}`);
  }
}

export async function saveClient(
  actor: AuthUser,
  payload: Omit<ClientCompany, 'id' | 'createdBy' | 'createdByName' | 'createdAt' | 'updatedAt'>,
  id?: string,
  isAdmin = true
) {
  const docId = id || makeSafeDocId('cty', payload.code || payload.taxCode);
  const path = `clients/${docId}`;
  try {
    const clean: Record<string, unknown> = {
      code: clampStr(payload.code, 30),
      name: clampStr(payload.name, 200),
      taxCode: clampStr(payload.taxCode, 30),
      taxCycle: payload.taxCycle,
      contactName: clampStr(payload.contactName, 120),
      contactPhone: clampStr(payload.contactPhone, 30),
      contactEmail: clampStr(payload.contactEmail, 160),
      address: clampStr(payload.address, 300),
      industry: clampStr(payload.industry, 120),
      status: payload.status,
      notes: clampStr(payload.notes, 2000),
    };
    if (isAdmin || !id) {
      clean.assigneeId = clampStr(payload.assigneeId, 128);
    }
    if (id) {
      await updateDoc(doc(db, 'clients', id), { ...clean, updatedAt: serverTimestamp() });
    } else {
      await setDoc(doc(db, 'clients', docId), {
        ...clean,
        createdBy: actor.uid,
        createdByName: clampStr(actor.name, 120),
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    }
    return docId;
  } catch (error) {
    handleFirestoreError(error, id ? OperationType.UPDATE : OperationType.CREATE, path);
  }
}

export async function removeClient(id: string) {
  try {
    await deleteDoc(doc(db, 'clients', id));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, `clients/${id}`);
  }
}

export async function saveContract(
  actor: AuthUser,
  payload: Omit<Contract, 'id' | 'createdBy' | 'createdByName' | 'createdAt' | 'updatedAt'>,
  id?: string
) {
  const docId = id || makeSafeDocId('hd', payload.contractNo);
  const path = `contracts/${docId}`;
  try {
    const clean = {
      contractNo: clampStr(payload.contractNo, 60),
      title: clampStr(payload.title, 200),
      signedDate: clampStr(payload.signedDate, 20),
      startDate: clampStr(payload.startDate, 20),
      endDate: clampStr(payload.endDate, 20),
      serviceFee: clampNum(payload.serviceFee),
      billingCycle: payload.billingCycle,
      status: payload.status,
      notes: clampStr(payload.notes, 2000),
    };
    if (id) {
      await updateDoc(doc(db, 'contracts', id), { ...clean, updatedAt: serverTimestamp() });
    } else {
      await setDoc(doc(db, 'contracts', docId), {
        clientId: payload.clientId,
        ...clean,
        createdBy: actor.uid,
        createdByName: clampStr(actor.name, 120),
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    }
    return docId;
  } catch (error) {
    handleFirestoreError(error, id ? OperationType.UPDATE : OperationType.CREATE, path);
  }
}

export async function removeContract(id: string) {
  try {
    await deleteDoc(doc(db, 'contracts', id));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, `contracts/${id}`);
  }
}

export async function saveInvoice(
  actor: AuthUser,
  payload: Omit<Invoice, 'id' | 'createdBy' | 'createdByName' | 'createdAt' | 'updatedAt'>,
  id?: string
) {
  const docId = id || makeSafeDocId('inv', payload.invoiceNo);
  const path = `invoices/${docId}`;
  try {
    const amount = clampNum(payload.amount);
    const vatRate = clampNum(payload.vatRate, 0, 100);
    const totalAmount = Math.round(amount * (1 + vatRate / 100));
    const clean = {
      contractId: clampStr(payload.contractId, 128),
      invoiceNo: clampStr(payload.invoiceNo, 60),
      periodKey: clampStr(payload.periodKey, 7),
      issueDate: clampStr(payload.issueDate, 20),
      dueDate: clampStr(payload.dueDate, 20),
      amount,
      vatRate,
      totalAmount,
      status: payload.status,
      paidDate: clampStr(payload.paidDate, 20),
      notes: clampStr(payload.notes, 2000),
    };
    if (id) {
      await updateDoc(doc(db, 'invoices', id), { ...clean, updatedAt: serverTimestamp() });
    } else {
      await setDoc(doc(db, 'invoices', docId), {
        clientId: payload.clientId,
        ...clean,
        createdBy: actor.uid,
        createdByName: clampStr(actor.name, 120),
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    }
    return docId;
  } catch (error) {
    handleFirestoreError(error, id ? OperationType.UPDATE : OperationType.CREATE, path);
  }
}

export async function removeInvoice(id: string) {
  try {
    await deleteDoc(doc(db, 'invoices', id));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, `invoices/${id}`);
  }
}

export async function saveTask(
  actor: AuthUser,
  payload: Omit<AccountingTask, 'id' | 'createdBy' | 'createdByName' | 'createdAt' | 'updatedAt'>,
  id?: string,
  isAdmin = false
) {
  const cleanCid = payload.clientId.replace(/[^a-zA-Z0-9_-]/g, '').slice(0, 48);
  const cleanPeriodKey = payload.periodKey.trim();
  const uniqueSuffix = `${Date.now().toString(36)}${Math.random().toString(36).slice(2, 6)}`;
  const docId = id || `tk_${cleanCid}_${cleanPeriodKey.replace('-', '')}_m_${uniqueSuffix}`;
  const path = `tasks/${docId}`;
  try {
    const completedAt = payload.completedAt
      ? clampStr(payload.completedAt.trim(), 20)
      : payload.status === 'Hoàn thành'
      ? getTodayStr()
      : '';
    const waitingCustomer = payload.status === 'Chờ khách' ? true : Boolean(payload.waitingCustomer);
    const cleanStepOrder = clampNum(Math.round(Number(payload.stepOrder) || 1), 1, 50);
    if (id) {
      const updatePayload: Record<string, unknown> = {
        periodKey: cleanPeriodKey,
        stepOrder: cleanStepOrder,
        taskCode: clampStr(payload.taskCode.trim(), 40),
        title: clampStr(payload.title.trim(), 240),
        cycleLabel: clampStr(payload.cycleLabel.trim(), 80),
        dependsOnSteps: (payload.dependsOnSteps || []).slice(0, 5),
        status: payload.status,
        waitingCustomer,
        priority: payload.priority,
        dueDate: clampStr(payload.dueDate.trim(), 20),
        notes: clampStr(payload.notes, 2000),
        completedAt,
        updatedAt: serverTimestamp(),
      };
      if (isAdmin) {
        updatePayload.assigneeId = clampStr(payload.assigneeId, 128);
      }
      await updateDoc(doc(db, 'tasks', id), updatePayload);
    } else {
      await setDoc(doc(db, 'tasks', docId), {
        clientId: payload.clientId,
        periodKey: cleanPeriodKey,
        stepOrder: cleanStepOrder,
        taskCode: clampStr(payload.taskCode.trim(), 40),
        title: clampStr(payload.title.trim(), 240),
        cycleLabel: clampStr(payload.cycleLabel.trim(), 80),
        dueDate: clampStr(payload.dueDate.trim(), 20),
        assigneeId: clampStr(payload.assigneeId, 128),
        priority: payload.priority,
        status: payload.status,
        waitingCustomer,
        dependsOnSteps: (payload.dependsOnSteps || []).slice(0, 5),
        notes: clampStr(payload.notes, 2000),
        completedAt,
        createdBy: actor.uid,
        createdByName: clampStr(actor.name, 120),
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    }
    return docId;
  } catch (error) {
    handleFirestoreError(error, id ? OperationType.UPDATE : OperationType.CREATE, path);
  }
}

export async function quickUpdateTaskStatus(
  task: AccountingTask,
  newStatus: TaskStatus,
  waitingCustomer?: boolean,
  completedAt?: string
) {
  const path = `tasks/${task.id}`;
  try {
    const isWait =
      typeof waitingCustomer === 'boolean'
        ? waitingCustomer
        : newStatus === 'Chờ khách';
    await updateDoc(doc(db, 'tasks', task.id), {
      status: newStatus,
      waitingCustomer: isWait,
      completedAt:
        newStatus === 'Hoàn thành'
          ? clampStr(completedAt || task.completedAt || getTodayStr(), 20)
          : '',
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function updateTaskCompletedDate(
  task: AccountingTask,
  completedAt: string
) {
  const path = `tasks/${task.id}`;
  const cleanDate = clampStr(completedAt.trim(), 20);
  try {
    const payload: Record<string, unknown> = {
      completedAt: cleanDate,
      updatedAt: serverTimestamp(),
    };
    if (cleanDate && task.status !== 'Hoàn thành') {
      payload.status = 'Hoàn thành';
      payload.waitingCustomer = false;
    }
    await updateDoc(doc(db, 'tasks', task.id), payload);
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function recordTaskReminder(actor: AuthUser, taskId: string) {
  const path = `tasks/${taskId}`;
  try {
    await updateDoc(doc(db, 'tasks', taskId), {
      reminderCount: increment(1),
      lastRemindedAt: serverTimestamp(),
      lastRemindedByName: clampStr(actor.name, 120),
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function removeTask(id: string) {
  try {
    await deleteDoc(doc(db, 'tasks', id));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, `tasks/${id}`);
  }
}

export async function saveTaskTemplate(
  actor: AuthUser,
  payload: Omit<TaskTemplate, 'id' | 'createdBy' | 'createdAt' | 'updatedAt'>,
  id?: string
) {
  const docId = id || `tpl_step_${payload.stepOrder}_${Date.now().toString(36)}`;
  const path = `taskTemplates/${docId}`;
  try {
    const clean = {
      stepOrder: clampNum(payload.stepOrder, 1, 50),
      code: clampStr(payload.code, 40),
      title: clampStr(payload.title, 240),
      cycle: payload.cycle,
      cycleLabel: clampStr(payload.cycleLabel, 80),
      dueMonthOffset: payload.dueMonthOffset === 0 ? 0 : 1,
      dueDay: clampNum(payload.dueDay, 1, 31),
      activeMonths: (payload.activeMonths || []).slice(0, 12),
      dependsOnSteps: (payload.dependsOnSteps || []).slice(0, 5),
      notes: clampStr(payload.notes, 2000),
    };
    if (id) {
      await updateDoc(doc(db, 'taskTemplates', id), { ...clean, updatedAt: serverTimestamp() });
    } else {
      await setDoc(doc(db, 'taskTemplates', docId), {
        ...clean,
        createdBy: actor.uid,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    }
    return docId;
  } catch (error) {
    handleFirestoreError(error, id ? OperationType.UPDATE : OperationType.CREATE, path);
  }
}

export async function removeTaskTemplate(id: string) {
  try {
    await deleteDoc(doc(db, 'taskTemplates', id));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, `taskTemplates/${id}`);
  }
}

export async function seedDefaultTaskTemplates(actor: AuthUser) {
  const batch = writeBatch(db);
  for (const tpl of DEFAULT_ACCOUNTING_TEMPLATES) {
    const ref = doc(db, 'taskTemplates', `tpl_std_${tpl.stepOrder}`);
    batch.set(ref, {
      ...tpl,
      createdBy: actor.uid,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
  }
  try {
    await batch.commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, 'taskTemplates');
  }
}

// ---------------------------------------------------------------------------
// Workflow SOP Steps (Readable by all active users; Admin-only write)
// ---------------------------------------------------------------------------
function sanitizeHttpUrl(raw: unknown): string {
  const s = clampStr(raw, 500);
  if (!s) return '';
  if (/^https?:\/\/[^\s]+$/i.test(s)) return s;
  return '';
}

function sanitizeChecklist(raw: unknown): string[] {
  if (!Array.isArray(raw)) return [];
  return raw
    .map((item) => clampStr(item, 300))
    .filter((item) => item.length > 0)
    .slice(0, 20);
}

export function subscribeWorkflowSteps(
  onData: (rows: WorkflowStep[]) => void,
  onError?: (err: Error) => void
) {
  const q = query(collection(db, 'workflowSteps'), where('order', '>=', 0), limit(100));
  return onSnapshot(
    q,
    (snap) => {
      const rows: WorkflowStep[] = snap.docs.map((d) => {
        const x = d.data();
        return {
          id: d.id,
          order: Number(x.order) || 1,
          phase: String(x.phase || 'Khác'),
          title: String(x.title || ''),
          roleLabel: String(x.roleLabel || ''),
          timing: String(x.timing || ''),
          description: String(x.description || ''),
          checklist: Array.isArray(x.checklist)
            ? x.checklist.map((i) => String(i)).filter(Boolean)
            : [],
          referenceUrl: String(x.referenceUrl || ''),
          notes: String(x.notes || ''),
          updatedBy: String(x.updatedBy || ''),
          updatedByName: String(x.updatedByName || ''),
          createdAt: tsToIso(x.createdAt),
          updatedAt: tsToIso(x.updatedAt),
        };
      });
      onData(rows.sort((a, b) => a.order - b.order || a.title.localeCompare(b.title, 'vi')));
    },
    (error) => {
      if (onError) onError(error);
      else handleFirestoreError(error, OperationType.LIST, 'workflowSteps');
    }
  );
}

export async function saveWorkflowStep(
  actor: AuthUser,
  payload: Omit<WorkflowStep, 'id' | 'updatedBy' | 'updatedByName' | 'createdAt' | 'updatedAt'>,
  id?: string
) {
  const docId = id || `wf_${payload.order}_${Date.now().toString(36)}`;
  const path = `workflowSteps/${docId}`;
  try {
    const clean = {
      order: clampNum(Math.round(payload.order), 1, 100),
      phase: clampStr(payload.phase || 'Khác', 80),
      title: clampStr(payload.title, 200),
      roleLabel: clampStr(payload.roleLabel, 120),
      timing: clampStr(payload.timing, 120),
      description: clampStr(payload.description, 3000),
      checklist: sanitizeChecklist(payload.checklist),
      referenceUrl: sanitizeHttpUrl(payload.referenceUrl),
      notes: clampStr(payload.notes, 1500),
      updatedBy: actor.uid,
      updatedByName: clampStr(actor.name, 120),
    };
    if (id) {
      await updateDoc(doc(db, 'workflowSteps', id), {
        ...clean,
        updatedAt: serverTimestamp(),
      });
    } else {
      await setDoc(doc(db, 'workflowSteps', docId), {
        ...clean,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    }
    return docId;
  } catch (error) {
    handleFirestoreError(error, id ? OperationType.UPDATE : OperationType.CREATE, path);
  }
}

export async function swapWorkflowStepOrder(
  actor: AuthUser,
  stepA: WorkflowStep,
  stepB: WorkflowStep
) {
  try {
    const batch = writeBatch(db);
    batch.update(doc(db, 'workflowSteps', stepA.id), {
      order: stepB.order,
      updatedBy: actor.uid,
      updatedByName: clampStr(actor.name, 120),
      updatedAt: serverTimestamp(),
    });
    batch.update(doc(db, 'workflowSteps', stepB.id), {
      order: stepA.order,
      updatedBy: actor.uid,
      updatedByName: clampStr(actor.name, 120),
      updatedAt: serverTimestamp(),
    });
    await batch.commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, 'workflowSteps');
  }
}

export async function removeWorkflowStep(id: string) {
  try {
    await deleteDoc(doc(db, 'workflowSteps', id));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, `workflowSteps/${id}`);
  }
}

export async function seedDefaultWorkflowSteps(actor: AuthUser) {
  const batch = writeBatch(db);
  for (const step of DEFAULT_WORKFLOW_STEPS) {
    const ref = doc(db, 'workflowSteps', `wf_std_${step.order}`);
    batch.set(ref, {
      order: clampNum(step.order, 1, 100),
      phase: clampStr(step.phase, 80),
      title: clampStr(step.title, 200),
      roleLabel: clampStr(step.roleLabel, 120),
      timing: clampStr(step.timing, 120),
      description: clampStr(step.description, 3000),
      checklist: sanitizeChecklist(step.checklist),
      referenceUrl: sanitizeHttpUrl(step.referenceUrl),
      notes: clampStr(step.notes, 1500),
      updatedBy: actor.uid,
      updatedByName: clampStr(actor.name, 120),
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
  }
  try {
    await batch.commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, 'workflowSteps');
  }
}

/**
 * Generates standard recurring workflow tasks for one or more clients in periodKey (month T).
 * Skips tasks that already exist for (clientId, periodKey, stepOrder).
 */
export async function generatePeriodTasksForClients(
  actor: AuthUser,
  targetClients: ClientCompany[],
  templates: TaskTemplate[],
  existingTasks: AccountingTask[],
  periodKey: string,
  options?: { verifyRemote?: boolean }
): Promise<{ added: number; createdTasks: BulkGeneratedTaskSummaryItem[] }> {
  const sourceTemplates =
    templates.length > 0
      ? templates
      : DEFAULT_ACCOUNTING_TEMPLATES.map((t, idx) => ({
          ...t,
          id: `std_${idx + 1}`,
          createdBy: actor.uid,
          createdAt: '',
          updatedAt: '',
        }));

  const existingKeys = new Set(
    existingTasks.map((t) => `${t.clientId}__${t.periodKey}__${t.stepOrder}`)
  );

  const candidates: Array<{
    client: ClientCompany;
    tpl: TaskTemplate;
    taskId: string;
  }> = [];

  for (const client of targetClients) {
    if (client.status === 'closed') continue;
    for (const tpl of sourceTemplates) {
      const key = `${client.id}__${periodKey}__${tpl.stepOrder}`;
      if (existingKeys.has(key)) continue;
      const taskId = `tk_${client.id}_${periodKey.replace('-', '')}_s${tpl.stepOrder}`;
      candidates.push({ client, tpl, taskId });
    }
  }

  if (candidates.length === 0) return { added: 0, createdTasks: [] };

  let toCreate = candidates;
  if (options?.verifyRemote) {
    const checks = await Promise.all(
      candidates.map(async (c) => {
        try {
          const snap = await getDoc(doc(db, 'tasks', c.taskId));
          return snap.exists() ? null : c;
        } catch {
          return null;
        }
      })
    );
    toCreate = checks.filter((x): x is NonNullable<typeof x> => x !== null);
  }

  if (toCreate.length === 0) return { added: 0, createdTasks: [] };

  let batch = writeBatch(db);
  let count = 0;
  let inBatch = 0;
  const createdTasks: BulkGeneratedTaskSummaryItem[] = [];

  for (const { client, tpl, taskId } of toCreate) {
    const active = isTemplateActiveForClient(tpl, client.taxCycle, periodKey);
    const dueDate = computeTemplateDueDate(tpl, periodKey);
    const status: TaskStatus = active ? 'Cần làm' : 'Không áp dụng';

    batch.set(doc(db, 'tasks', taskId), {
      clientId: client.id,
      periodKey,
      stepOrder: tpl.stepOrder,
      taskCode: clampStr(tpl.code, 40),
      title: clampStr(tpl.title, 240),
      cycleLabel: clampStr(tpl.cycleLabel, 80),
      dueDate,
      assigneeId: clampStr(client.assigneeId, 128),
      priority:
        tpl.stepOrder === 2 || tpl.stepOrder === 5 || tpl.stepOrder === 6 || tpl.stepOrder === 7
          ? 'Cao'
          : 'Trung bình',
      status,
      waitingCustomer: false,
      dependsOnSteps: (tpl.dependsOnSteps || []).slice(0, 5),
      notes: clampStr(
        active
          ? tpl.notes
          : `Tự động chuyển Không áp dụng cho kỳ ${periodKey} (DN khai ${client.taxCycle === 'monthly' ? 'tháng' : 'quý'}).`,
        2000
      ),
      completedAt: '',
      createdBy: actor.uid,
      createdByName: clampStr(actor.name, 120),
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
    createdTasks.push({
      clientId: client.id,
      clientName: client.name,
      assigneeId: client.assigneeId,
      periodKey,
      stepOrder: tpl.stepOrder,
      title: tpl.title,
      dueDate,
      status,
    });
    count++;
    inBatch++;
    if (inBatch >= 400) {
      await batch.commit();
      batch = writeBatch(db);
      inBatch = 0;
    }
  }

  if (inBatch > 0) {
    try {
      await batch.commit();
    } catch (error) {
      handleFirestoreError(error, OperationType.WRITE, 'tasks');
    }
  }
  return { added: count, createdTasks };
}

export async function saveTaxRecord(
  actor: AuthUser,
  payload: Omit<TaxRecord, 'id' | 'createdBy' | 'createdByName' | 'createdAt' | 'updatedAt'>,
  id?: string
) {
  const docId = id || `tax_${payload.clientId}_${payload.periodKey.replace('-', '')}`;
  const path = `taxRecords/${docId}`;
  try {
    const clean = {
      periodType: payload.periodType,
      vatEstimated: clampNum(payload.vatEstimated),
      vatPaid: clampNum(payload.vatPaid),
      vatPaidDate: clampStr(payload.vatPaidDate, 20),
      pitEstimated: clampNum(payload.pitEstimated),
      pitPaid: clampNum(payload.pitPaid),
      pitPaidDate: clampStr(payload.pitPaidDate, 20),
      citEstimated: clampNum(payload.citEstimated),
      citPaid: clampNum(payload.citPaid),
      citPaidDate: clampStr(payload.citPaidDate, 20),
      notes: clampStr(payload.notes, 2000),
    };
    const existingSnap = await getDoc(doc(db, 'taxRecords', docId));
    if (existingSnap.exists()) {
      await updateDoc(doc(db, 'taxRecords', docId), { ...clean, updatedAt: serverTimestamp() });
    } else {
      await setDoc(doc(db, 'taxRecords', docId), {
        clientId: payload.clientId,
        periodKey: payload.periodKey,
        ...clean,
        createdBy: actor.uid,
        createdByName: clampStr(actor.name, 120),
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    }
    return docId;
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

export async function removeTaxRecord(id: string) {
  try {
    await deleteDoc(doc(db, 'taxRecords', id));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, `taxRecords/${id}`);
  }
}

export async function saveWeeklyPlan(
  actor: AuthUser,
  payload: {
    scope: 'general' | 'member';
    weekKey: string;
    memberId: string;
    ownerEmail: string;
    focus: string;
    goals: string;
    blockers: string;
  }
) {
  const docId =
    payload.scope === 'general'
      ? `plan_general_${payload.weekKey}`
      : `plan_${payload.memberId || 'self'}_${payload.weekKey}`;
  const path = `weeklyPlans/${docId}`;
  try {
    const snap = await getDoc(doc(db, 'weeklyPlans', docId));
    if (snap.exists()) {
      await updateDoc(doc(db, 'weeklyPlans', docId), {
        focus: clampStr(payload.focus, 1500),
        goals: clampStr(payload.goals, 1500),
        blockers: clampStr(payload.blockers, 1500),
        updatedBy: actor.uid,
        updatedByName: clampStr(actor.name, 120),
        updatedAt: serverTimestamp(),
      });
    } else {
      await setDoc(doc(db, 'weeklyPlans', docId), {
        scope: payload.scope,
        weekKey: payload.weekKey,
        memberId: clampStr(payload.memberId, 128),
        ownerEmail: clampStr(payload.ownerEmail, 160).toLowerCase(),
        focus: clampStr(payload.focus, 1500),
        goals: clampStr(payload.goals, 1500),
        blockers: clampStr(payload.blockers, 1500),
        updatedBy: actor.uid,
        updatedByName: clampStr(actor.name, 120),
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    }
    return docId;
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

/**
 * Explicit user-triggered sample data loader (creates <= 10 docs per collection so admin can
 * immediately experience the accounting workflow, contracts, invoices, and tax tracking).
 */
export async function seedAccountingDemoData(actor: AuthUser, periodKey: string) {
  try {
    // 1. Seed standard task templates first
    await seedDefaultTaskTemplates(actor);

    // 2. Seed 3 accountants
    const staff = [
      {
        id: 'mb_minh_anh',
        name: 'Nguyễn Minh Anh',
        position: 'Kế toán trưởng',
        email: 'minhanh@soketoan.vn',
        phone: '0904112233',
        color: '#1d4ed8',
      },
      {
        id: 'mb_duc_huy',
        name: 'Trần Đức Huy',
        position: 'Kế toán tổng hợp',
        email: 'duchuy@soketoan.vn',
        phone: '0912334455',
        color: '#0f766e',
      },
      {
        id: 'mb_thu_ha',
        name: 'Lê Thu Hà',
        position: 'Kế toán thuế',
        email: 'thuha@soketoan.vn',
        phone: '0987665544',
        color: '#b45309',
      },
    ];
    const b1 = writeBatch(db);
    for (const s of staff) {
      b1.set(doc(db, 'members', s.id), {
        name: s.name,
        position: s.position,
        email: s.email,
        phone: s.phone,
        color: s.color,
        telegramChatId: '',
        createdBy: actor.uid,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    }

    // 3. Seed 4 sample client companies (mix of monthly and quarterly filers)
    const sampleClients: Omit<ClientCompany, 'createdBy' | 'createdByName' | 'createdAt' | 'updatedAt'>[] = [
      {
        id: 'cty_haiphong_log',
        code: 'KH-001',
        name: 'Công ty TNHH Logistics Biển Đông',
        taxCode: '0201849201',
        taxCycle: 'monthly',
        contactName: 'Phạm Quang Vinh',
        contactPhone: '0903221100',
        contactEmail: 'vinh@biendonglog.vn',
        address: 'Số 18 Lê Hồng Phong, Ngô Quyền, Hải Phòng',
        industry: 'Vận tải & Logistics',
        assigneeId: 'mb_minh_anh',
        status: 'active',
        notes: 'Doanh nghiệp khai thuế GTGT theo tháng, phát sinh nhiều hóa đơn vận tải quốc tế.',
      },
      {
        id: 'cty_namviet_tech',
        code: 'KH-002',
        name: 'Công ty Cổ phần Công nghệ Nam Việt',
        taxCode: '0109283746',
        taxCycle: 'quarterly',
        contactName: 'Vũ Hoàng Yến',
        contactPhone: '0915889900',
        contactEmail: 'yen.vu@namviettech.vn',
        address: 'Tầng 5, 102 Duy Tân, Cầu Giấy, Hà Nội',
        industry: 'Phần mềm & CNTT',
        assigneeId: 'mb_duc_huy',
        status: 'active',
        notes: 'DN khai thuế GTGT theo quý, có 28 nhân sự đóng BHXH và quyết toán TNCN hàng quý.',
      },
      {
        id: 'cty_anhduong_mfg',
        code: 'KH-003',
        name: 'Công ty TNHH Cơ khí Ánh Dương',
        taxCode: '0316472819',
        taxCycle: 'monthly',
        contactName: 'Đỗ Văn Thắng',
        contactPhone: '0989112299',
        contactEmail: 'thang@anhduongmfg.vn',
        address: 'Lô C4, KCN Tân Bình, TP. Hồ Chí Minh',
        industry: 'Sản xuất cơ khí',
        assigneeId: 'mb_thu_ha',
        status: 'active',
        notes: 'Cần đối chiếu kho nguyên vật liệu và giá thành sản xuất trước ngày 15.',
      },
      {
        id: 'cty_saomai_trade',
        code: 'KH-004',
        name: 'Công ty TNHH Thương mại Sao Mai',
        taxCode: '0401928371',
        taxCycle: 'quarterly',
        contactName: 'Hoàng Ngọc Lan',
        contactPhone: '0935445566',
        contactEmail: 'lan@saomaitrade.vn',
        address: '72 Nguyễn Văn Linh, Hải Châu, Đà Nẵng',
        industry: 'Thương mại xuất nhập khẩu',
        assigneeId: 'mb_duc_huy',
        status: 'active',
        notes: 'Khai quý; theo dõi kỹ công nợ và tờ khai hải quan nhập khẩu.',
      },
    ];
    for (const c of sampleClients) {
      const { id, ...rest } = c;
      b1.set(doc(db, 'clients', id), {
        ...rest,
        createdBy: actor.uid,
        createdByName: clampStr(actor.name, 120),
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    }
    await b1.commit();

    // 4. Create contracts, invoices, tax records & recurring tasks AFTER clients exist
    const b2 = writeBatch(db);
    const contractsData = [
      {
        id: 'hd_biendong_2026',
        clientId: 'cty_haiphong_log',
        contractNo: '01/2026/HĐKT',
        title: 'Dịch vụ kế toán thuế trọn gói 2026',
        signedDate: '2026-01-02',
        startDate: '2026-01-01',
        endDate: '2026-12-31',
        serviceFee: 8500000,
        billingCycle: 'monthly',
        status: 'expiring',
        notes: 'Tái ký phụ lục năm 2027 trước 31/12.',
      },
      {
        id: 'hd_namviet_2026',
        clientId: 'cty_namviet_tech',
        contractNo: '02/2026/HĐKT',
        title: 'Dịch vụ kế toán, lương & BHXH',
        signedDate: '2026-02-10',
        startDate: '2026-02-01',
        endDate: '2027-01-31',
        serviceFee: 12000000,
        billingCycle: 'quarterly',
        status: 'active',
        notes: 'Thanh toán đầu mỗi quý.',
      },
      {
        id: 'hd_anhduong_2026',
        clientId: 'cty_anhduong_mfg',
        contractNo: '03/2026/HĐKT',
        title: 'Dịch vụ kế toán sản xuất & báo cáo tài chính',
        signedDate: '2026-03-01',
        startDate: '2026-03-01',
        endDate: '2027-02-28',
        serviceFee: 15000000,
        billingCycle: 'monthly',
        status: 'active',
        notes: 'Bao gồm tính giá thành sản xuất hàng tháng.',
      },
      {
        id: 'hd_saomai_2026',
        clientId: 'cty_saomai_trade',
        contractNo: '04/2026/HĐKT',
        title: 'Dịch vụ kê khai thuế quý & tư vấn XNK',
        signedDate: '2026-01-15',
        startDate: '2026-01-15',
        endDate: '2027-01-14',
        serviceFee: 6500000,
        billingCycle: 'quarterly',
        status: 'active',
        notes: '',
      },
    ];
    for (const ct of contractsData) {
      const { id, ...rest } = ct;
      b2.set(doc(db, 'contracts', id), {
        ...rest,
        createdBy: actor.uid,
        createdByName: clampStr(actor.name, 120),
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    }

    const invoicesData = [
      {
        id: 'inv_biendong_demo',
        clientId: 'cty_haiphong_log',
        contractId: 'hd_biendong_2026',
        invoiceNo: 'HĐ-00124',
        periodKey,
        issueDate: `${periodKey}-01`,
        dueDate: `${periodKey}-15`,
        amount: 8500000,
        vatRate: 8,
        totalAmount: 9180000,
        status: 'paid',
        paidDate: `${periodKey}-10`,
        notes: 'Đã nhận chuyển khoản qua VCB.',
      },
      {
        id: 'inv_namviet_demo',
        clientId: 'cty_namviet_tech',
        contractId: 'hd_namviet_2026',
        invoiceNo: 'HĐ-00125',
        periodKey,
        issueDate: `${periodKey}-02`,
        dueDate: `${periodKey}-20`,
        amount: 12000000,
        vatRate: 8,
        totalAmount: 12960000,
        status: 'issued',
        paidDate: '',
        notes: 'Chờ kế toán khách xác nhận thanh toán.',
      },
      {
        id: 'inv_anhduong_demo',
        clientId: 'cty_anhduong_mfg',
        contractId: 'hd_anhduong_2026',
        invoiceNo: 'HĐ-00126',
        periodKey,
        issueDate: `${periodKey}-01`,
        dueDate: `${periodKey}-10`,
        amount: 15000000,
        vatRate: 8,
        totalAmount: 16200000,
        status: 'overdue',
        paidDate: '',
        notes: 'Đã gửi nhắc thanh toán lần 1.',
      },
    ];
    for (const inv of invoicesData) {
      const { id, ...rest } = inv;
      b2.set(doc(db, 'invoices', id), {
        ...rest,
        createdBy: actor.uid,
        createdByName: clampStr(actor.name, 120),
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    }

    const taxDemo = [
      {
        id: `tax_cty_haiphong_log_${periodKey.replace('-', '')}`,
        clientId: 'cty_haiphong_log',
        periodKey,
        periodType: 'month',
        vatEstimated: 42500000,
        vatPaid: 42500000,
        vatPaidDate: `${periodKey}-19`,
        pitEstimated: 8400000,
        pitPaid: 5000000,
        pitPaidDate: `${periodKey}-19`,
        citEstimated: 25000000,
        citPaid: 0,
        citPaidDate: '',
        notes: 'Còn 3.4tr TNCN và tạm nộp TNDN chờ giám đốc duyệt.',
      },
      {
        id: `tax_cty_namviet_tech_${periodKey.replace('-', '')}`,
        clientId: 'cty_namviet_tech',
        periodKey,
        periodType: 'quarter',
        vatEstimated: 68000000,
        vatPaid: 68000000,
        vatPaidDate: `${periodKey}-20`,
        pitEstimated: 24500000,
        pitPaid: 24500000,
        pitPaidDate: `${periodKey}-20`,
        citEstimated: 45000000,
        citPaid: 45000000,
        citPaidDate: `${periodKey}-20`,
        notes: 'Đã nộp đủ cả 3 sắc thuế kỳ này.',
      },
      {
        id: `tax_cty_anhduong_mfg_${periodKey.replace('-', '')}`,
        clientId: 'cty_anhduong_mfg',
        periodKey,
        periodType: 'month',
        vatEstimated: 19200000,
        vatPaid: 0,
        vatPaidDate: '',
        pitEstimated: 6100000,
        pitPaid: 6100000,
        pitPaidDate: `${periodKey}-18`,
        citEstimated: 18000000,
        citPaid: 10000000,
        citPaidDate: `${periodKey}-18`,
        notes: 'GTGT đang chờ đối chiếu hóa đơn đầu vào bổ sung.',
      },
      {
        id: `tax_cty_saomai_trade_${periodKey.replace('-', '')}`,
        clientId: 'cty_saomai_trade',
        periodKey,
        periodType: 'quarter',
        vatEstimated: 15800000,
        vatPaid: 15800000,
        vatPaidDate: `${periodKey}-22`,
        pitEstimated: 3200000,
        pitPaid: 0,
        pitPaidDate: '',
        citEstimated: 12000000,
        citPaid: 0,
        citPaidDate: '',
        notes: 'Tạm tính số liệu sơ bộ.',
      },
    ];
    for (const tx of taxDemo) {
      const { id, ...rest } = tx;
      b2.set(doc(db, 'taxRecords', id), {
        ...rest,
        createdBy: actor.uid,
        createdByName: clampStr(actor.name, 120),
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    }
    await b2.commit();

    // 5. Generate standard 7-step workflow tasks for the 4 clients in periodKey
    const clientObjects: ClientCompany[] = sampleClients.map((c) => ({
      ...c,
      createdBy: actor.uid,
      createdByName: actor.name,
      createdAt: '',
      updatedAt: '',
    }));
    await generatePeriodTasksForClients(
      actor,
      clientObjects,
      DEFAULT_ACCOUNTING_TEMPLATES.map((t, i) => ({
        ...t,
        id: `tpl_std_${i + 1}`,
        createdBy: actor.uid,
        createdAt: '',
        updatedAt: '',
      })),
      [],
      periodKey
    );

    // 6. Set realistic statuses on a few tasks to showcase Chờ khách / Hoàn thành / Đang thực hiện
    const b3 = writeBatch(db);
    const pClean = periodKey.replace('-', '');
    b3.update(doc(db, 'tasks', `tk_cty_haiphong_log_${pClean}_s1`), {
      status: 'Hoàn thành',
      completedAt: `${periodKey}-26`,
      updatedAt: serverTimestamp(),
    });
    b3.update(doc(db, 'tasks', `tk_cty_haiphong_log_${pClean}_s2`), {
      status: 'Hoàn thành',
      completedAt: `${periodKey}-04`,
      updatedAt: serverTimestamp(),
    });
    b3.update(doc(db, 'tasks', `tk_cty_haiphong_log_${pClean}_s3`), {
      status: 'Hoàn thành',
      completedAt: `${periodKey}-05`,
      updatedAt: serverTimestamp(),
    });
    b3.update(doc(db, 'tasks', `tk_cty_haiphong_log_${pClean}_s4`), {
      status: 'Đang thực hiện',
      updatedAt: serverTimestamp(),
    });
    b3.update(doc(db, 'tasks', `tk_cty_anhduong_mfg_${pClean}_s2`), {
      status: 'Chờ khách',
      waitingCustomer: true,
      notes: 'Chưa nhận đủ sao kê ngân hàng & hóa đơn mua vào tuần cuối tháng.',
      updatedAt: serverTimestamp(),
    });
    b3.update(doc(db, 'tasks', `tk_cty_namviet_tech_${pClean}_s1`), {
      status: 'Hoàn thành',
      completedAt: `${periodKey}-27`,
      updatedAt: serverTimestamp(),
    });
    await b3.commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, 'demo_seed');
  }
}

// Helper to suppress unused warnings for read helpers
export async function checkClientExists(clientId: string): Promise<boolean> {
  const snap = await getDoc(doc(db, 'clients', clientId));
  return snap.exists();
}

export async function countTasksForClient(clientId: string): Promise<number> {
  const q = query(collection(db, 'tasks'), where('clientId', '==', clientId), limit(100));
  const snap = await getDocs(q);
  return snap.size;
}

// ---------------------------------------------------------------------------
// Telegram Settings (Admin writes, Admin & Member read)
// ---------------------------------------------------------------------------
export function subscribeTelegramSettings(
  onData: (settings: TelegramSettings) => void,
  onError?: (err: Error) => void
) {
  return onSnapshot(
    doc(db, 'settings', 'telegram'),
    (snap) => {
      if (!snap.exists()) {
        onData({ ...DEFAULT_TELEGRAM_SETTINGS });
        return;
      }
      const x = snap.data();
      onData({
        id: snap.id,
        enabled: Boolean(x.enabled),
        webhookUrl: String(x.webhookUrl || ''),
        adminChatIds: String(x.adminChatIds || ''),
        webhookSecret: String(x.webhookSecret || ''),
        notifyAdminOnAllChanges: x.notifyAdminOnAllChanges !== false,
        notifyMemberOnAssign: x.notifyMemberOnAssign !== false,
        updatedBy: String(x.updatedBy || ''),
        updatedByName: String(x.updatedByName || ''),
        updatedAt: tsToIso(x.updatedAt),
      });
    },
    (error) => {
      if (onError) onError(error);
      else handleFirestoreError(error, OperationType.GET, 'settings/telegram');
    }
  );
}

export async function saveTelegramSettings(
  actor: AuthUser,
  payload: Omit<TelegramSettings, 'id' | 'updatedBy' | 'updatedByName' | 'updatedAt'>
) {
  const path = 'settings/telegram';
  const ref = doc(db, 'settings', 'telegram');
  try {
    const clean = {
      enabled: Boolean(payload.enabled),
      webhookUrl: sanitizeHttpUrl(payload.webhookUrl),
      adminChatIds: clampStr(payload.adminChatIds, 300),
      webhookSecret: clampStr(payload.webhookSecret, 120),
      notifyAdminOnAllChanges: Boolean(payload.notifyAdminOnAllChanges),
      notifyMemberOnAssign: Boolean(payload.notifyMemberOnAssign),
      updatedBy: actor.uid,
      updatedByName: clampStr(actor.name, 120),
      updatedAt: serverTimestamp(),
    };
    const snap = await getDoc(ref);
    if (snap.exists()) {
      await updateDoc(ref, clean);
    } else {
      await setDoc(ref, clean);
    }
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

// ---------------------------------------------------------------------------
// Per-Account Personal Telegram & Weekly Schedule Preferences
// ---------------------------------------------------------------------------
export function subscribePersonalTelegramPrefs(
  uid: string,
  email: string,
  onData: (prefs: PersonalTelegramPrefs) => void,
  onError?: (err: Error) => void
) {
  if (!uid) {
    onData(makeDefaultPersonalTelegramPrefs(email));
    return () => {};
  }
  const ref = doc(db, 'users', uid, 'preferences', 'telegram');
  return onSnapshot(
    ref,
    (snap) => {
      if (!snap.exists()) {
        onData(makeDefaultPersonalTelegramPrefs(email));
        return;
      }
      const x = snap.data();
      onData({
        id: snap.id,
        email: String(x.email || email).toLowerCase(),
        telegramChatId: String(x.telegramChatId || ''),
        sendWeeklyPlan: Boolean(x.sendWeeklyPlan),
        sendWeeklyReport: Boolean(x.sendWeeklyReport),
        includeFirmSummary: x.includeFirmSummary !== false,
        muteSelfActions: Boolean(x.muteSelfActions),
        planDay: Math.min(6, Math.max(0, Number(x.planDay ?? 1))),
        planHour: Math.min(23, Math.max(0, Number(x.planHour ?? 8))),
        reportDay: Math.min(6, Math.max(0, Number(x.reportDay ?? 5))),
        reportHour: Math.min(23, Math.max(0, Number(x.reportHour ?? 17))),
        updatedAt: tsToIso(x.updatedAt),
      });
    },
    (error) => {
      if (onError) onError(error);
      else handleFirestoreError(error, OperationType.GET, `users/${uid}/preferences/telegram`);
    }
  );
}

export async function savePersonalTelegramPrefs(
  actor: AuthUser,
  payload: Omit<PersonalTelegramPrefs, 'id' | 'email' | 'updatedAt'>
) {
  const path = `users/${actor.uid}/preferences/telegram`;
  const ref = doc(db, 'users', actor.uid, 'preferences', 'telegram');
  try {
    const clean = {
      email: actor.email.trim().toLowerCase(),
      telegramChatId: clampStr(payload.telegramChatId, 40).replace(/\s+/g, ''),
      sendWeeklyPlan: Boolean(payload.sendWeeklyPlan),
      sendWeeklyReport: Boolean(payload.sendWeeklyReport),
      includeFirmSummary: Boolean(payload.includeFirmSummary),
      muteSelfActions: Boolean(payload.muteSelfActions),
      planDay: clampNum(Math.round(payload.planDay), 0, 6),
      planHour: clampNum(Math.round(payload.planHour), 0, 23),
      reportDay: clampNum(Math.round(payload.reportDay), 0, 6),
      reportHour: clampNum(Math.round(payload.reportHour), 0, 23),
      updatedAt: serverTimestamp(),
    };
    const snap = await getDoc(ref);
    if (snap.exists()) {
      await updateDoc(ref, clean);
    } else {
      await setDoc(ref, clean);
    }
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}
