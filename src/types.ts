export type UserRole = 'admin' | 'member' | 'viewer';
export type TaxCycle = 'monthly' | 'quarterly';
export type ClientStatus = 'active' | 'paused' | 'closed';
export type BillingCycle = 'monthly' | 'quarterly' | 'yearly';
export type ContractStatus = 'draft' | 'active' | 'expiring' | 'expired';
export type InvoiceStatus = 'draft' | 'issued' | 'paid' | 'overdue';
export type Priority = 'Cao' | 'Trung bình' | 'Thấp';
export type TaskStatus =
  | 'Cần làm'
  | 'Đang thực hiện'
  | 'Chờ khách'
  | 'Hoàn thành'
  | 'Không áp dụng';
export type TemplateCycle = 'monthly' | 'monthly_only' | 'quarterly_only';
export type PeriodType = 'month' | 'quarter';
export type WeeklyPlanScope = 'general' | 'member';

export type NavSection =
  | 'overview'
  | 'clients'
  | 'tasks'
  | 'taxes'
  | 'billing'
  | 'general-plan'
  | 'personal-plan'
  | 'catalog'
  | 'workflow'
  | 'team'
  | 'accounts';

export interface AuthUser {
  id: string;
  uid: string;
  name: string;
  email: string;
  role: UserRole;
  active: boolean;
  createdAt: string;
  updatedAt: string;
}

export interface AccountInvite {
  id: string; // lowercase email
  email: string;
  name: string;
  role: UserRole;
  active: boolean;
  createdBy: string;
  createdAt: string;
  updatedAt: string;
}

export interface Member {
  id: string;
  name: string;
  position: string;
  email: string;
  phone: string;
  color: string;
  telegramChatId: string;
  createdBy: string;
  createdAt: string;
  updatedAt: string;
}

export interface ClientCompany {
  id: string;
  code: string;
  name: string;
  taxCode: string;
  taxCycle: TaxCycle;
  contactName: string;
  contactPhone: string;
  contactEmail: string;
  address: string;
  industry: string;
  assigneeId: string;
  status: ClientStatus;
  notes: string;
  createdBy: string;
  createdByName: string;
  createdAt: string;
  updatedAt: string;
}

export interface Contract {
  id: string;
  clientId: string;
  contractNo: string;
  title: string;
  signedDate: string;
  startDate: string;
  endDate: string;
  serviceFee: number;
  billingCycle: BillingCycle;
  status: ContractStatus;
  notes: string;
  createdBy: string;
  createdByName: string;
  createdAt: string;
  updatedAt: string;
}

export interface Invoice {
  id: string;
  clientId: string;
  contractId: string;
  invoiceNo: string;
  periodKey: string; // YYYY-MM
  issueDate: string;
  dueDate: string;
  amount: number;
  vatRate: number;
  totalAmount: number;
  status: InvoiceStatus;
  paidDate: string;
  notes: string;
  createdBy: string;
  createdByName: string;
  createdAt: string;
  updatedAt: string;
}

export interface AccountingTask {
  id: string;
  clientId: string;
  periodKey: string; // YYYY-MM
  stepOrder: number;
  taskCode: string;
  title: string;
  cycleLabel: string;
  dueDate: string; // YYYY-MM-DD
  assigneeId: string;
  priority: Priority;
  status: TaskStatus;
  waitingCustomer: boolean;
  dependsOnSteps: number[];
  notes: string;
  completedAt: string;
  reminderCount?: number;
  lastRemindedAt?: string;
  lastRemindedByName?: string;
  createdBy: string;
  createdByName: string;
  createdAt: string;
  updatedAt: string;
}

export interface TaskTemplate {
  id: string;
  stepOrder: number;
  code: string;
  title: string;
  cycle: TemplateCycle;
  cycleLabel: string;
  dueMonthOffset: number; // 0 = T, 1 = T+1
  dueDay: number;
  activeMonths: number[]; // empty means all months
  dependsOnSteps: number[];
  notes: string;
  createdBy: string;
  createdAt: string;
  updatedAt: string;
}

export interface WorkflowStep {
  id: string;
  order: number;
  phase: string;
  title: string;
  roleLabel: string;
  timing: string;
  description: string;
  checklist: string[];
  referenceUrl: string;
  notes: string;
  updatedBy: string;
  updatedByName: string;
  createdAt: string;
  updatedAt: string;
}

export interface TaxRecord {
  id: string;
  clientId: string;
  periodKey: string; // YYYY-MM
  periodType: PeriodType;
  vatEstimated: number;
  vatPaid: number;
  vatPaidDate: string;
  pitEstimated: number;
  pitPaid: number;
  pitPaidDate: string;
  citEstimated: number;
  citPaid: number;
  citPaidDate: string;
  notes: string;
  createdBy: string;
  createdByName: string;
  createdAt: string;
  updatedAt: string;
}

export interface WeeklyPlan {
  id: string;
  scope: WeeklyPlanScope;
  weekKey: string; // YYYY-Www
  memberId: string;
  ownerEmail: string;
  focus: string;
  goals: string;
  blockers: string;
  updatedBy: string;
  updatedByName: string;
  createdAt: string;
  updatedAt: string;
}

export interface ActivityNotification {
  id: string;
  kind: 'client' | 'task' | 'invoice' | 'tax';
  targetId: string;
  clientId: string;
  title: string;
  subtitle: string;
  actorName: string;
  createdAt: string;
  unread: boolean;
}

export interface TelegramSettings {
  id: string;
  enabled: boolean;
  webhookUrl: string;
  adminChatIds: string;
  webhookSecret: string;
  notifyAdminOnAllChanges: boolean;
  notifyMemberOnAssign: boolean;
  updatedBy: string;
  updatedByName: string;
  updatedAt: string;
}

export interface PersonalTelegramPrefs {
  id: string; // 'telegram'
  email: string;
  telegramChatId: string;
  sendWeeklyPlan: boolean;
  sendWeeklyReport: boolean;
  includeFirmSummary: boolean;
  muteSelfActions: boolean;
  planDay: number; // 0 = CN, 1 = T2 ... 6 = T7
  planHour: number; // 0..23
  reportDay: number; // 0..6
  reportHour: number; // 0..23
  updatedAt: string;
}
