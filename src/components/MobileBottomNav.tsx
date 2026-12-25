import React from 'react';
import {
  Building2,
  CalendarRange,
  CheckSquare,
  Landmark,
  LayoutDashboard,
  Menu,
  Plus,
  UserCheck,
} from 'lucide-react';
import { ClientCompany, NavSection, UserRole } from '../types';

interface MobileBottomNavProps {
  userRole: UserRole;
  activeSection: NavSection;
  selectedClient: ClientCompany | null;
  onNavigate: (section: NavSection, clientId?: string | null) => void;
  onPrimaryAction: () => void;
  onOpenMenu: () => void;
}

export function canShowPrimaryAction(
  userRole: UserRole,
  activeSection: NavSection,
  selectedClient: ClientCompany | null
): boolean {
  const isMember = userRole === 'member';
  const canCreate =
    userRole === 'admin' ||
    (isMember &&
      !(activeSection === 'clients' && !selectedClient) &&
      activeSection !== 'billing' &&
      activeSection !== 'team' &&
      activeSection !== 'accounts' &&
      activeSection !== 'catalog' &&
      activeSection !== 'workflow');

  return (
    canCreate &&
    activeSection !== 'general-plan' &&
    activeSection !== 'personal-plan' &&
    activeSection !== 'workflow' &&
    activeSection !== 'accounts'
  );
}

export const MobileBottomNav: React.FC<MobileBottomNavProps> = ({
  userRole,
  activeSection,
  selectedClient,
  onNavigate,
  onPrimaryAction,
  onOpenMenu,
}) => {
  const isMember = userRole === 'member';
  const showCreate = canShowPrimaryAction(userRole, activeSection, selectedClient);

  const navItems: {
    id: NavSection;
    label: string;
    icon: React.ComponentType<{ className?: string }>;
  }[] = isMember
    ? [
        { id: 'personal-plan', label: 'Cá nhân', icon: UserCheck },
        { id: 'clients', label: 'Khách hàng', icon: Building2 },
        { id: 'tasks', label: 'Lịch việc', icon: CheckSquare },
        { id: 'taxes', label: 'Sổ thuế', icon: Landmark },
      ]
    : [
        { id: 'overview', label: 'Tổng quan', icon: LayoutDashboard },
        { id: 'clients', label: 'Khách hàng', icon: Building2 },
        { id: 'tasks', label: 'Lịch việc', icon: CheckSquare },
        { id: 'general-plan', label: 'KH chung', icon: CalendarRange },
      ];

  return (
    <nav
      aria-label="Điều hướng nhanh"
      className="fixed bottom-0 left-0 right-0 z-30 border-t border-slate-200 bg-white/95 backdrop-blur-md lg:hidden no-print pb-safe"
    >
      <div className="grid grid-cols-5 h-16 items-center px-1">
        {navItems.map((item) => {
          const Icon = item.icon;
          const active = activeSection === item.id;
          return (
            <button
              key={item.id}
              type="button"
              onClick={() => onNavigate(item.id, null)}
              className={`flex h-full flex-col items-center justify-center gap-1 rounded-lg transition-colors cursor-pointer ${
                active
                  ? 'text-blue-700 font-semibold'
                  : 'text-slate-500 hover:text-slate-900 font-medium'
              }`}
            >
              <Icon className={`h-5 w-5 shrink-0 ${active ? 'text-blue-700' : 'text-slate-400'}`} />
              <span className="text-[11px] leading-none whitespace-nowrap">{item.label}</span>
            </button>
          );
        })}

        {showCreate ? (
          <div className="flex items-center justify-center px-1">
            <button
              type="button"
              onClick={onPrimaryAction}
              className="flex h-11 w-full max-w-[74px] flex-col items-center justify-center gap-0.5 rounded-xl bg-blue-700 text-white shadow-sm hover:bg-blue-800 active:scale-[0.98] transition-all cursor-pointer"
              aria-label="Tạo mới"
            >
              <Plus className="h-5 w-5 shrink-0" />
              <span className="text-[11px] font-semibold leading-none whitespace-nowrap">
                Tạo mới
              </span>
            </button>
          </div>
        ) : isMember ? (
          <button
            type="button"
            onClick={onOpenMenu}
            className="flex h-full flex-col items-center justify-center gap-1 rounded-lg text-slate-500 hover:text-slate-900 font-medium transition-colors cursor-pointer"
          >
            <Menu className="h-5 w-5 shrink-0 text-slate-400" />
            <span className="text-[11px] leading-none whitespace-nowrap">Thêm</span>
          </button>
        ) : (
          <button
            type="button"
            onClick={() => onNavigate('taxes', null)}
            className={`flex h-full flex-col items-center justify-center gap-1 rounded-lg transition-colors cursor-pointer ${
              activeSection === 'taxes'
                ? 'text-blue-700 font-semibold'
                : 'text-slate-500 hover:text-slate-900 font-medium'
            }`}
          >
            <Landmark
              className={`h-5 w-5 shrink-0 ${
                activeSection === 'taxes' ? 'text-blue-700' : 'text-slate-400'
              }`}
            />
            <span className="text-[11px] leading-none whitespace-nowrap">Sổ thuế</span>
          </button>
        )}
      </div>
    </nav>
  );
};
