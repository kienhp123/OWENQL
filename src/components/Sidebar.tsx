import React from 'react';
import {
  BookOpen,
  Building2,
  CalendarRange,
  CheckSquare,
  FileText,
  GitBranch,
  Landmark,
  LayoutDashboard,
  LogOut,
  Settings,
  ShieldCheck,
  UserCheck,
  Users,
  X,
} from 'lucide-react';
import { AuthUser, NavSection } from '../types';

interface SidebarProps {
  currentUser: AuthUser;
  activeSection: NavSection;
  mobileOpen: boolean;
  onCloseMobile: () => void;
  onNavigate: (section: NavSection, clientId?: string | null) => void;
  onOpenPersonalSettings: () => void;
  onSignOut: () => void;
}

const ROLE_TEXT: Record<AuthUser['role'], string> = {
  admin: 'Quản trị viên',
  member: 'Kế toán viên',
  viewer: 'Chế độ xem',
};

export const Sidebar: React.FC<SidebarProps> = ({
  currentUser,
  activeSection,
  mobileOpen,
  onCloseMobile,
  onNavigate,
  onOpenPersonalSettings,
  onSignOut,
}) => {
  const isAdmin = currentUser.role === 'admin';
  const isMember = currentUser.role === 'member';

  const groups: {
    label: string;
    items: { id: NavSection; label: string; icon: React.ComponentType<{ className?: string }> }[];
  }[] = [
    {
      label: 'Điều hành',
      items: [
        ...(!isMember
          ? [
              { id: 'overview' as NavSection, label: 'Tổng quan', icon: LayoutDashboard },
              { id: 'general-plan' as NavSection, label: 'Kế hoạch chung', icon: CalendarRange },
            ]
          : []),
        { id: 'personal-plan', label: 'Kế hoạch cá nhân', icon: UserCheck },
      ],
    },
    {
      label: 'Nghiệp vụ kế toán',
      items: [
        { id: 'clients', label: 'Khách hàng', icon: Building2 },
        { id: 'tasks', label: 'Lịch việc & Tiến độ', icon: CheckSquare },
        { id: 'taxes', label: 'Sổ thuế (GTGT · TNCN · TNDN)', icon: Landmark },
        ...(!isMember
          ? [{ id: 'billing' as NavSection, label: 'Hợp đồng & Hóa đơn', icon: FileText }]
          : []),
      ],
    },
    {
      label: 'Hệ thống',
      items: [
        { id: 'workflow', label: 'Quy trình làm việc', icon: GitBranch },
        { id: 'catalog', label: 'Mẫu việc chuẩn', icon: BookOpen },
        ...(!isMember ? [{ id: 'team' as NavSection, label: 'Nhân sự', icon: Users }] : []),
        ...(isAdmin
          ? [{ id: 'accounts' as NavSection, label: 'Tài khoản', icon: ShieldCheck }]
          : []),
      ],
    },
  ];

  const navContent = (
    <div className="flex h-full flex-col bg-white border-r border-slate-200">
      {/* Brand */}
      <div className="flex h-15 items-center justify-between px-5 border-b border-slate-200 shrink-0">
        <button
          type="button"
          onClick={() => {
            onNavigate(isMember ? 'personal-plan' : 'overview', null);
            onCloseMobile();
          }}
          className="flex items-center gap-2.5 text-left focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-600 rounded-md cursor-pointer"
        >
          <img
            src={`${import.meta.env.BASE_URL}assets/aistudio/logo_owen_141586aa.png`}
            alt="OWEN Ltd."
            className="h-8 w-auto object-contain shrink-0"
          />
          <span className="text-base font-bold tracking-tight text-slate-900 whitespace-nowrap">
            OWEN Ltd.
          </span>
        </button>
        <button
          type="button"
          onClick={onCloseMobile}
          className="rounded-md p-1.5 text-slate-500 hover:bg-slate-100 lg:hidden"
          aria-label="Đóng menu"
        >
          <X className="h-5 w-5" />
        </button>
      </div>

      {/* Navigation */}
      <nav className="flex-1 overflow-y-auto px-3 py-4 space-y-6">
        {groups.map((group) => (
          <div key={group.label}>
            <p className="px-3 mb-2 text-[11px] font-semibold tracking-wider text-slate-400">
              {group.label}
            </p>
            <div className="space-y-0.5">
              {group.items.map((item) => {
                const Icon = item.icon;
                const active = activeSection === item.id;
                return (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => {
                      onNavigate(item.id, null);
                      onCloseMobile();
                    }}
                    className={`flex w-full items-center gap-2.5 rounded-lg px-3 py-2 text-sm transition-colors cursor-pointer whitespace-nowrap ${
                      active
                        ? 'bg-blue-50 font-semibold text-blue-700'
                        : 'font-medium text-slate-600 hover:bg-slate-100 hover:text-slate-900'
                    }`}
                  >
                    <Icon
                      className={`h-4 w-4 shrink-0 ${
                        active ? 'text-blue-700' : 'text-slate-400'
                      }`}
                    />
                    <span className="truncate">{item.label}</span>
                  </button>
                );
              })}
            </div>
          </div>
        ))}
      </nav>

      {/* Current User Footer */}
      <div className="border-t border-slate-200 p-4 shrink-0">
        <div className="flex items-center justify-between gap-2">
          <div className="min-w-0">
            <p className="truncate text-sm font-semibold text-slate-900">
              {currentUser.name}
            </p>
            <p className="truncate text-xs text-slate-500">
              {ROLE_TEXT[currentUser.role]}
            </p>
          </div>
          <div className="flex items-center gap-1 shrink-0">
            {currentUser.role !== 'viewer' && (
              <button
                type="button"
                onClick={() => {
                  onCloseMobile();
                  onOpenPersonalSettings();
                }}
                title="Cài đặt cá nhân & Báo cáo tuần Telegram"
                className="rounded-lg p-2 text-slate-500 hover:bg-slate-100 hover:text-slate-900 transition-colors cursor-pointer"
              >
                <Settings className="h-4 w-4" />
              </button>
            )}
            <button
              type="button"
              onClick={onSignOut}
              title="Đăng xuất"
              className="rounded-lg p-2 text-slate-500 hover:bg-slate-100 hover:text-slate-900 transition-colors cursor-pointer"
            >
              <LogOut className="h-4 w-4" />
            </button>
          </div>
        </div>
      </div>
    </div>
  );

  return (
    <>
      <aside className="hidden w-64 shrink-0 lg:block h-screen sticky top-0">
        {navContent}
      </aside>
      {mobileOpen && (
        <div className="fixed inset-0 z-50 flex lg:hidden">
          <div
            className="fixed inset-0 bg-slate-900/40 backdrop-blur-[1px]"
            onClick={onCloseMobile}
            aria-hidden="true"
          />
          <aside className="relative z-10 w-68 max-w-[82vw] h-full">{navContent}</aside>
        </div>
      )}
    </>
  );
};
