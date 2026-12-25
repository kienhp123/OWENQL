import React, { useEffect, useRef, useState } from 'react';
import { Bell, CheckCheck, ChevronRight, Menu, Plus } from 'lucide-react';
import {
  ActivityNotification,
  ClientCompany,
  NavSection,
  UserRole,
} from '../types';
import { formatDateVN } from '../utils/accounting';
import { canShowPrimaryAction } from './MobileBottomNav';

interface TopBarProps {
  userRole: UserRole;
  activeSection: NavSection;
  selectedClient: ClientCompany | null;
  notifications: ActivityNotification[];
  onSelectNotification: (n: ActivityNotification) => void;
  onMarkAllRead: () => void;
  onOpenMobileMenu: () => void;
  onNavigate: (section: NavSection, clientId?: string | null) => void;
  onPrimaryAction: () => void;
}

const SECTION_LABELS: Record<NavSection, string> = {
  overview: 'Tổng quan',
  clients: 'Khách hàng',
  tasks: 'Lịch việc & Tiến độ',
  taxes: 'Sổ thuế',
  billing: 'Hợp đồng & Hóa đơn',
  'general-plan': 'Kế hoạch chung',
  'personal-plan': 'Kế hoạch cá nhân',
  catalog: 'Mẫu việc chuẩn',
  workflow: 'Quy trình làm việc',
  team: 'Nhân sự',
  accounts: 'Tài khoản truy cập',
};

export const TopBar: React.FC<TopBarProps> = ({
  userRole,
  activeSection,
  selectedClient,
  notifications,
  onSelectNotification,
  onMarkAllRead,
  onOpenMobileMenu,
  onNavigate,
  onPrimaryAction,
}) => {
  const [notifOpen, setNotifOpen] = useState(false);
  const popoverRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const handler = (e: MouseEvent) => {
      if (popoverRef.current && !popoverRef.current.contains(e.target as Node)) {
        setNotifOpen(false);
      }
    };
    document.addEventListener('mousedown', handler);
    return () => document.removeEventListener('mousedown', handler);
  }, []);

  const unreadCount = notifications.filter((n) => n.unread).length;

  const isMember = userRole === 'member';
  const showPrimaryBtn = canShowPrimaryAction(userRole, activeSection, selectedClient);

  const primaryLabel =
    activeSection === 'clients' && !selectedClient
      ? 'Thêm khách hàng'
      : activeSection === 'taxes'
      ? 'Ghi nhận thuế'
      : activeSection === 'billing'
      ? 'Tạo hóa đơn'
      : activeSection === 'team'
      ? 'Thêm nhân sự'
      : activeSection === 'catalog'
      ? 'Thêm mẫu việc'
      : 'Tạo công việc';

  return (
    <header className="sticky top-0 z-30 flex h-14 sm:h-15 items-center justify-between gap-3 border-b border-slate-200 bg-white/95 px-3.5 sm:px-6 lg:px-8 backdrop-blur-sm no-print">
      {/* Left: Mobile toggle + Breadcrumb */}
      <div className="flex min-w-0 items-center gap-2">
        <button
          type="button"
          onClick={onOpenMobileMenu}
          className="inline-flex h-10 w-10 items-center justify-center rounded-lg text-slate-600 hover:bg-slate-100 hover:text-slate-900 lg:hidden shrink-0"
          aria-label="Mở menu điều hướng"
        >
          <Menu className="h-5 w-5" />
        </button>

        {/* Mobile compact title */}
        <div className="flex min-w-0 items-center gap-2 sm:hidden">
          <img
            src={`${import.meta.env.BASE_URL}assets/aistudio/logo_owen_141586aa.png`}
            alt="OWEN Ltd."
            className="h-6 w-auto object-contain shrink-0"
          />
          <span className="truncate text-base font-semibold text-slate-900">
            {activeSection === 'clients' && selectedClient
              ? selectedClient.name
              : SECTION_LABELS[activeSection]}
          </span>
        </div>

        {/* Tablet/Desktop full breadcrumb */}
        <nav aria-label="Đường dẫn" className="hidden sm:flex min-w-0 items-center gap-1.5 text-sm">
          <button
            type="button"
            onClick={() => onNavigate(isMember ? 'personal-plan' : 'overview', null)}
            className="inline-flex items-center gap-2 text-slate-600 hover:text-slate-900 transition-colors whitespace-nowrap shrink-0 cursor-pointer font-medium"
          >
            <img
              src={`${import.meta.env.BASE_URL}assets/aistudio/logo_owen_141586aa.png`}
              alt=""
              className="h-5 w-auto object-contain lg:hidden"
            />
            <span>OWEN Ltd.</span>
          </button>
          <ChevronRight className="h-4 w-4 text-slate-400 shrink-0" />
          {activeSection === 'clients' && selectedClient ? (
            <>
              <button
                type="button"
                onClick={() => onNavigate('clients', null)}
                className="text-slate-500 hover:text-slate-900 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
              >
                Khách hàng
              </button>
              <ChevronRight className="h-4 w-4 text-slate-400 shrink-0" />
              <span className="truncate font-semibold text-slate-900 max-w-[240px] lg:max-w-[360px]">
                {selectedClient.name}
              </span>
            </>
          ) : (
            <span className="truncate font-semibold text-slate-900">
              {SECTION_LABELS[activeSection]}
            </span>
          )}
        </nav>
      </div>

      {/* Right: Activity notifications + desktop primary action */}
      <div className="flex items-center gap-2.5 shrink-0">
        <div className="relative" ref={popoverRef}>
          <button
            type="button"
            onClick={() => setNotifOpen((v) => !v)}
            className="relative inline-flex h-10 w-10 sm:h-9 sm:w-9 items-center justify-center rounded-lg border border-slate-200 bg-white text-slate-600 hover:bg-slate-50 hover:text-slate-900 transition-colors cursor-pointer"
            aria-label="Thông báo hoạt động"
          >
            <Bell className="h-4 w-4" />
            {unreadCount > 0 && (
              <span className="absolute -right-1 -top-1 flex h-4 min-w-[16px] items-center justify-center rounded-full bg-blue-700 px-1 text-[10px] font-semibold text-white tabular-nums">
                {unreadCount > 9 ? '9+' : unreadCount}
              </span>
            )}
          </button>

          {notifOpen && (
            <div className="absolute right-0 mt-2 w-80 max-w-[90vw] rounded-xl border border-slate-200 bg-white shadow-lg overflow-hidden z-40">
              <div className="flex items-center justify-between border-b border-slate-100 px-4 py-3">
                <span className="text-sm font-semibold text-slate-900">
                  Cập nhật gần đây
                </span>
                {unreadCount > 0 && (
                  <button
                    type="button"
                    onClick={() => {
                      onMarkAllRead();
                    }}
                    className="inline-flex items-center gap-1 text-xs font-medium text-blue-700 hover:text-blue-800 cursor-pointer whitespace-nowrap"
                  >
                    <CheckCheck className="h-3.5 w-3.5" />
                    Đã xem
                  </button>
                )}
              </div>
              <div className="max-h-80 overflow-y-auto divide-y divide-slate-100">
                {notifications.length === 0 ? (
                  <p className="px-4 py-6 text-center text-sm text-slate-500">
                    Chưa có hoạt động mới.
                  </p>
                ) : (
                  notifications.slice(0, 15).map((item) => {
                    const dt = item.createdAt ? new Date(item.createdAt) : null;
                    const timeStr =
                      dt && !Number.isNaN(dt.getTime())
                        ? `${String(dt.getHours()).padStart(2, '0')}:${String(dt.getMinutes()).padStart(2, '0')}`
                        : '';
                    return (
                      <button
                        key={item.id}
                        type="button"
                        onClick={() => {
                          onSelectNotification(item);
                          setNotifOpen(false);
                        }}
                        className={`block w-full px-4 py-3 text-left hover:bg-slate-50 transition-colors cursor-pointer ${
                          item.unread ? 'bg-blue-50/40' : ''
                        }`}
                      >
                        <p className="text-xs font-semibold text-slate-900 leading-snug">
                          {item.title}
                        </p>
                        <p className="mt-0.5 text-[11px] text-slate-500 truncate">
                          {item.subtitle}
                          {item.actorName ? ` · ${item.actorName}` : ''}
                        </p>
                        <p className="mt-0.5 font-mono text-[10px] text-slate-400 tabular-nums">
                          {timeStr ? `${timeStr} · ` : ''}
                          {formatDateVN(item.createdAt.slice(0, 10))}
                          {item.unread ? ' · Chưa xem' : ''}
                        </p>
                      </button>
                    );
                  })
                )}
              </div>
            </div>
          )}
        </div>

        {showPrimaryBtn && (
          <button
            type="button"
            onClick={onPrimaryAction}
            className="hidden sm:inline-flex items-center gap-1.5 rounded-lg bg-blue-700 px-3.5 py-2 text-xs font-semibold text-white hover:bg-blue-800 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
          >
            <Plus className="h-4 w-4 shrink-0" />
            <span>{primaryLabel}</span>
          </button>
        )}
      </div>
    </header>
  );
};
