import React from 'react';
import { Pencil, Plus, Trash2 } from 'lucide-react';
import { AccountingTask, AuthUser, ClientCompany, Member, UserRole } from '../types';

interface TeamViewProps {
  periodKey: string;
  userRole: UserRole;
  members: Member[];
  clients: ClientCompany[];
  tasks: AccountingTask[];
  onAddMember: () => void;
  onEditMember: (m: Member) => void;
  onDeleteMember: (m: Member) => void;
}

export const TeamView: React.FC<TeamViewProps> = ({
  periodKey,
  userRole,
  members,
  clients,
  tasks,
  onAddMember,
  onEditMember,
  onDeleteMember,
}) => {
  const isAdmin = userRole === 'admin';

  return (
    <div className="space-y-5">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight text-slate-900">
            Đội ngũ kế toán
          </h1>
          <p className="mt-1 text-sm text-slate-500">
            Phân bổ doanh nghiệp khách hàng và khối lượng đầu việc kỳ {periodKey}
          </p>
        </div>
        {isAdmin && (
          <button
            type="button"
            onClick={onAddMember}
            className="inline-flex h-9 items-center gap-1.5 rounded-lg bg-blue-700 px-3.5 text-xs font-semibold text-white hover:bg-blue-800 cursor-pointer whitespace-nowrap"
          >
            <Plus className="h-3.5 w-3.5" />
            Thêm nhân sự
          </button>
        )}
      </div>

      <div className="rounded-xl border border-slate-200 bg-white overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-sm">
            <thead>
              <tr className="border-b border-slate-200 bg-slate-50/70 text-left text-xs font-medium text-slate-500">
                <th className="py-3 pl-5 pr-3">Nhân sự</th>
                <th className="py-3 px-3">Liên hệ</th>
                <th className="py-3 px-3 text-right whitespace-nowrap">Số DN phụ trách</th>
                <th className="py-3 px-3 text-right whitespace-nowrap">Tiến độ kỳ {periodKey}</th>
                {isAdmin && <th className="py-3 pl-3 pr-5 text-right whitespace-nowrap">Thao tác</th>}
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {members.length === 0 ? (
                <tr>
                  <td colSpan={isAdmin ? 5 : 4} className="px-5 py-10 text-center text-sm text-slate-500">
                    Chưa có nhân sự kế toán nào.
                  </td>
                </tr>
              ) : (
                members.map((mb) => {
                  const assignedClients = clients.filter(
                    (c) => c.assigneeId === mb.id && c.status !== 'closed'
                  );
                  const mbTasks = tasks.filter(
                    (t) =>
                      t.assigneeId === mb.id &&
                      t.periodKey === periodKey &&
                      t.status !== 'Không áp dụng'
                  );
                  const done = mbTasks.filter((t) => t.status === 'Hoàn thành').length;
                  const initials = mb.name
                    .split(' ')
                    .filter(Boolean)
                    .slice(-2)
                    .map((w) => w[0]?.toUpperCase())
                    .join('');

                  return (
                    <tr key={mb.id} className="hover:bg-slate-50/70 transition-colors">
                      <td className="py-3.5 pl-5 pr-3">
                        <div className="flex items-center gap-3">
                          <span
                            className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full text-xs font-semibold text-white"
                            style={{ backgroundColor: mb.color || '#1d4ed8' }}
                          >
                            {initials || 'KT'}
                          </span>
                          <div>
                            <div className="font-semibold text-slate-900">{mb.name}</div>
                            <div className="text-xs text-slate-500">{mb.position}</div>
                          </div>
                        </div>
                      </td>
                      <td className="py-3.5 px-3 text-xs text-slate-600">
                        <div>{mb.email}</div>
                        {mb.phone && <div className="font-mono text-slate-500">{mb.phone}</div>}
                      </td>
                      <td className="py-3.5 px-3 text-right font-mono text-xs font-semibold text-slate-900 tabular-nums">
                        {assignedClients.length}
                      </td>
                      <td className="py-3.5 px-3 text-right font-mono text-xs text-slate-700 tabular-nums">
                        {done}/{mbTasks.length}
                      </td>
                      {isAdmin && (
                        <td className="py-3.5 pl-3 pr-5 text-right whitespace-nowrap">
                          <div className="inline-flex items-center gap-1">
                            <button
                              type="button"
                              onClick={() => onEditMember(mb)}
                              className="rounded-md p-1.5 text-slate-500 hover:bg-slate-100 hover:text-slate-900 cursor-pointer"
                              title="Chỉnh sửa"
                            >
                              <Pencil className="h-3.5 w-3.5" />
                            </button>
                            <button
                              type="button"
                              onClick={() => onDeleteMember(mb)}
                              className="rounded-md p-1.5 text-slate-500 hover:bg-red-50 hover:text-red-600 cursor-pointer"
                              title="Xóa"
                            >
                              <Trash2 className="h-3.5 w-3.5" />
                            </button>
                          </div>
                        </td>
                      )}
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
};

interface AccountsViewProps {
  currentUser: AuthUser;
  users: AuthUser[];
  onUpdateAccess: (userId: string, payload: { name: string; role: UserRole; active: boolean }) => void;
}

export const AccountsView: React.FC<AccountsViewProps> = ({
  currentUser,
  users,
  onUpdateAccess,
}) => {
  return (
    <div className="space-y-5">
      <div>
        <h1 className="text-2xl font-semibold tracking-tight text-slate-900">
          Tài khoản truy cập
        </h1>
        <p className="mt-1 text-sm text-slate-500">
          Quản lý vai trò (Quản trị viên / Kế toán viên / Chế độ xem) và trạng thái kích hoạt của các tài khoản Google đã đăng nhập.
        </p>
      </div>

      <div className="rounded-xl border border-slate-200 bg-white overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-sm">
            <thead>
              <tr className="border-b border-slate-200 bg-slate-50/70 text-left text-xs font-medium text-slate-500">
                <th className="py-3 pl-5 pr-3">Tên người dùng</th>
                <th className="py-3 px-3">Email</th>
                <th className="py-3 px-3 whitespace-nowrap">Vai trò</th>
                <th className="py-3 pl-3 pr-5 whitespace-nowrap">Trạng thái</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {users.map((u) => {
                const isSelf = u.uid === currentUser.uid;
                return (
                  <tr key={u.id} className="hover:bg-slate-50/70 transition-colors">
                    <td className="py-3.5 pl-5 pr-3 font-semibold text-slate-900">
                      {u.name}
                      {isSelf && <span className="ml-2 text-xs font-normal text-slate-400">(Bạn)</span>}
                    </td>
                    <td className="py-3.5 px-3 font-mono text-xs text-slate-600">{u.email}</td>
                    <td className="py-3.5 px-3">
                      <select
                        disabled={isSelf}
                        value={u.role}
                        onChange={(e) =>
                          onUpdateAccess(u.id, {
                            name: u.name,
                            role: e.target.value as UserRole,
                            active: u.active,
                          })
                        }
                        className="h-8 rounded-md border border-slate-200 bg-white px-2 text-xs font-medium text-slate-800 disabled:opacity-60"
                      >
                        <option value="admin">Quản trị viên</option>
                        <option value="member">Kế toán viên</option>
                        <option value="viewer">Chế độ xem</option>
                      </select>
                    </td>
                    <td className="py-3.5 pl-3 pr-5">
                      <button
                        type="button"
                        disabled={isSelf}
                        onClick={() =>
                          onUpdateAccess(u.id, {
                            name: u.name,
                            role: u.role,
                            active: !u.active,
                          })
                        }
                        className={`text-xs font-semibold cursor-pointer disabled:opacity-60 disabled:cursor-default ${
                          u.active ? 'text-emerald-700' : 'text-red-600'
                        }`}
                      >
                        {u.active ? 'Đang hoạt động' : 'Đã tạm khóa'}
                      </button>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
};
