import React from 'react';
import { Check, Copy, Lock, Pencil, Plus, Trash2, Unlock, UserPlus } from 'lucide-react';
import {
  AccountInvite,
  AccountingTask,
  AuthUser,
  ClientCompany,
  Member,
  UserRole,
} from '../types';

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
        {/* Mobile Team Cards (< md) */}
        <div className="md:hidden">
          {members.length === 0 ? (
            <p className="px-5 py-10 text-center text-sm text-slate-500">
              Chưa có nhân sự kế toán nào.
            </p>
          ) : (
            <div className="divide-y divide-slate-100">
              {members.map((mb) => {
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
                  <div key={mb.id} className="p-4 space-y-3">
                    <div className="flex items-start justify-between gap-3">
                      <div className="flex items-center gap-3 min-w-0">
                        <span
                          className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full text-xs font-semibold text-white"
                          style={{ backgroundColor: mb.color || '#1d4ed8' }}
                        >
                          {initials || 'KT'}
                        </span>
                        <div className="min-w-0">
                          <p className="text-[15px] font-semibold text-slate-900 truncate">
                            {mb.name}
                          </p>
                          <p className="text-xs text-slate-500 truncate">{mb.position}</p>
                        </div>
                      </div>
                      {isAdmin && (
                        <div className="flex items-center gap-1 shrink-0">
                          <button
                            type="button"
                            onClick={() => onEditMember(mb)}
                            className="flex h-9 w-9 items-center justify-center rounded-lg border border-slate-200 text-slate-600 hover:bg-slate-50 cursor-pointer"
                            title="Chỉnh sửa"
                          >
                            <Pencil className="h-4 w-4" />
                          </button>
                          <button
                            type="button"
                            onClick={() => onDeleteMember(mb)}
                            className="flex h-9 w-9 items-center justify-center rounded-lg border border-slate-200 text-slate-600 hover:border-red-200 hover:bg-red-50 hover:text-red-600 cursor-pointer"
                            title="Xóa"
                          >
                            <Trash2 className="h-4 w-4" />
                          </button>
                        </div>
                      )}
                    </div>
                    <div className="text-xs text-slate-600 space-y-0.5">
                      <p className="truncate">{mb.email}</p>
                      {mb.phone && (
                        <a href={`tel:${mb.phone}`} className="font-mono text-blue-700 block">
                          {mb.phone}
                        </a>
                      )}
                    </div>
                    <div className="grid grid-cols-2 gap-2 rounded-lg bg-slate-50 p-2.5 text-xs">
                      <div>
                        <p className="text-[11px] text-slate-500">DN phụ trách</p>
                        <p className="font-mono text-sm font-semibold text-slate-900 tabular-nums">
                          {assignedClients.length}
                        </p>
                      </div>
                      <div>
                        <p className="text-[11px] text-slate-500">Tiến độ kỳ {periodKey}</p>
                        <p className="font-mono text-sm font-semibold text-slate-900 tabular-nums">
                          {done}/{mbTasks.length}
                        </p>
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>

        <div className="hidden md:block overflow-x-auto">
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
  invites: AccountInvite[];
  onUpdateAccess: (userId: string, payload: { name: string; role: UserRole; active: boolean }) => void;
  onSaveInvite: (payload: { email: string; name: string; role: UserRole; active: boolean }) => Promise<void>;
  onDeleteInvite: (email: string) => Promise<void>;
}

export const AccountsView: React.FC<AccountsViewProps> = ({
  currentUser,
  users,
  invites,
  onUpdateAccess,
  onSaveInvite,
  onDeleteInvite,
}) => {
  const [email, setEmail] = React.useState('');
  const [name, setName] = React.useState('');
  const [role, setRole] = React.useState<UserRole>('member');
  const [saving, setSaving] = React.useState(false);
  const [formError, setFormError] = React.useState<string | null>(null);
  const [copied, setCopied] = React.useState(false);

  const signedInEmails = React.useMemo(
    () => new Set(users.map((u) => u.email.toLowerCase())),
    [users]
  );
  const pendingInvites = React.useMemo(
    () => invites.filter((inv) => !signedInEmails.has(inv.email.toLowerCase())),
    [invites, signedInEmails]
  );

  const handleAddAccount = async (e: React.FormEvent) => {
    e.preventDefault();
    const cleanEmail = email.trim().toLowerCase();
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(cleanEmail)) {
      setFormError('Vui lòng nhập địa chỉ email Google hợp lệ.');
      return;
    }
    setFormError(null);
    setSaving(true);
    try {
      const existingUser = users.find((u) => u.email.toLowerCase() === cleanEmail);
      if (existingUser) {
        if (existingUser.uid === currentUser.uid) {
          setFormError('Bạn không thể tự thay đổi quyền của chính tài khoản đang đăng nhập.');
          return;
        }
        await onUpdateAccess(existingUser.id, {
          name: name.trim() || existingUser.name,
          role,
          active: true,
        });
      } else {
        await onSaveInvite({
          email: cleanEmail,
          name: name.trim(),
          role,
          active: true,
        });
      }
      setEmail('');
      setName('');
      setRole('member');
    } catch (err) {
      setFormError(
        err instanceof Error ? err.message : 'Không thể thêm tài khoản. Vui lòng thử lại.'
      );
    } finally {
      setSaving(false);
    }
  };

  const handleCopyLink = async () => {
    try {
      await navigator.clipboard.writeText(window.location.origin);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 2500);
    } catch {
      // Ignore clipboard failures in restricted iframes
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight text-slate-900">
            Tài khoản truy cập
          </h1>
          <p className="mt-1 text-sm text-slate-500">
            Cấp quyền trước theo email Google và quản lý vai trò (Quản trị viên / Kế toán viên / Chế độ xem).
          </p>
        </div>
        <button
          type="button"
          onClick={handleCopyLink}
          className="inline-flex h-9 items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 text-xs font-semibold text-slate-700 hover:bg-slate-50 cursor-pointer whitespace-nowrap self-start"
        >
          {copied ? <Check className="h-3.5 w-3.5 text-emerald-600" /> : <Copy className="h-3.5 w-3.5" />}
          {copied ? 'Đã sao chép đường dẫn' : 'Sao chép link đăng nhập'}
        </button>
      </div>

      {/* Add / Pre-authorize Google Account Form */}
      <form
        onSubmit={handleAddAccount}
        className="rounded-xl border border-slate-200 bg-white p-5 space-y-4"
      >
        <div className="flex items-start gap-2.5">
          <UserPlus className="h-4 w-4 text-blue-700 mt-0.5 shrink-0" />
          <div>
            <h2 className="text-sm font-semibold text-slate-900">
              Thêm tài khoản mới (cấp quyền trước theo email Google)
            </h2>
            <p className="text-xs text-slate-500 mt-0.5">
              Hệ thống dùng đăng nhập Google. Bạn thêm sẵn email và vai trò tại đây — khi người đó đăng nhập đúng email Google này lần đầu, quyền sẽ được cấp tự động.
            </p>
          </div>
        </div>

        <div className="grid grid-cols-1 gap-3 md:grid-cols-12 items-end">
          <div className="md:col-span-5">
            <label className="block text-xs font-semibold text-slate-700 mb-1">
              Email Google *
            </label>
            <input
              type="email"
              required
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              placeholder="nhanvien@gmail.com"
              className="h-10 sm:h-9 w-full rounded-lg border border-slate-200 px-3 text-sm text-slate-900 focus:border-blue-600 focus:outline-none"
            />
          </div>
          <div className="md:col-span-3">
            <label className="block text-xs font-semibold text-slate-700 mb-1">
              Tên gợi nhớ
            </label>
            <input
              type="text"
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder="VD: Nguyễn Minh Anh"
              className="h-10 sm:h-9 w-full rounded-lg border border-slate-200 px-3 text-sm text-slate-900 focus:border-blue-600 focus:outline-none"
            />
          </div>
          <div className="md:col-span-2">
            <label className="block text-xs font-semibold text-slate-700 mb-1">
              Vai trò
            </label>
            <select
              value={role}
              onChange={(e) => setRole(e.target.value as UserRole)}
              className="h-10 sm:h-9 w-full rounded-lg border border-slate-200 bg-white px-2.5 text-sm sm:text-xs font-medium text-slate-800 focus:border-blue-600 focus:outline-none"
            >
              <option value="admin">Quản trị viên</option>
              <option value="member">Kế toán viên</option>
              <option value="viewer">Chế độ xem</option>
            </select>
          </div>
          <div className="md:col-span-2">
            <button
              type="submit"
              disabled={saving}
              className="h-10 sm:h-9 w-full inline-flex items-center justify-center gap-1.5 rounded-lg bg-blue-700 px-3 text-sm sm:text-xs font-semibold text-white hover:bg-blue-800 disabled:opacity-60 cursor-pointer whitespace-nowrap"
            >
              <Plus className="h-3.5 w-3.5" />
              {saving ? 'Đang lưu...' : 'Thêm tài khoản'}
            </button>
          </div>
        </div>

        {formError && (
          <p className="rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-xs font-medium text-red-700">
            {formError}
          </p>
        )}
      </form>

      {/* Pending Invites (waiting for first sign-in) */}
      {pendingInvites.length > 0 && (
        <section className="rounded-xl border border-slate-200 bg-white overflow-hidden">
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-100 px-5 py-3.5">
            <h2 className="text-sm font-semibold text-slate-900">
              Chờ đăng nhập lần đầu ({pendingInvites.length})
            </h2>
            <span className="text-xs text-slate-500">
              Tự động kích hoạt vai trò khi đăng nhập Google
            </span>
          </div>
          <div className="md:hidden divide-y divide-slate-100">
            {pendingInvites.map((inv) => (
              <div key={inv.id} className="p-4 space-y-2.5">
                <div>
                  <p className="text-[15px] font-semibold text-slate-900">{inv.name || 'Chưa đặt tên'}</p>
                  <p className="font-mono text-xs text-slate-600 break-all">{inv.email}</p>
                </div>
                <div className="flex items-center gap-2">
                  <select
                    value={inv.role}
                    onChange={(e) =>
                      void onSaveInvite({
                        email: inv.email,
                        name: inv.name,
                        role: e.target.value as UserRole,
                        active: inv.active,
                      })
                    }
                    className="h-10 flex-1 rounded-lg border border-slate-200 bg-white px-3 text-sm font-medium text-slate-800"
                  >
                    <option value="admin">Quản trị viên</option>
                    <option value="member">Kế toán viên</option>
                    <option value="viewer">Chế độ xem</option>
                  </select>
                  <button
                    type="button"
                    onClick={() => void onDeleteInvite(inv.email)}
                    className="flex h-10 w-10 items-center justify-center rounded-lg border border-slate-200 text-slate-500 hover:bg-red-50 hover:text-red-600 cursor-pointer shrink-0"
                    title="Xóa lời mời"
                  >
                    <Trash2 className="h-4 w-4" />
                  </button>
                </div>
              </div>
            ))}
          </div>
          <div className="hidden md:block overflow-x-auto">
            <table className="w-full text-sm">
              <thead>
                <tr className="border-b border-slate-200 bg-slate-50/70 text-left text-xs font-medium text-slate-500">
                  <th className="py-2.5 pl-5 pr-3">Tên gợi nhớ</th>
                  <th className="py-2.5 px-3">Email Google</th>
                  <th className="py-2.5 px-3 whitespace-nowrap">Vai trò cấp sẵn</th>
                  <th className="py-2.5 pl-3 pr-5 text-right whitespace-nowrap">Thao tác</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {pendingInvites.map((inv) => (
                  <tr key={inv.id} className="hover:bg-slate-50/70 transition-colors">
                    <td className="py-3 pl-5 pr-3 font-medium text-slate-900">
                      {inv.name || '—'}
                    </td>
                    <td className="py-3 px-3 font-mono text-xs text-slate-600">
                      {inv.email}
                    </td>
                    <td className="py-3 px-3">
                      <select
                        value={inv.role}
                        onChange={(e) =>
                          void onSaveInvite({
                            email: inv.email,
                            name: inv.name,
                            role: e.target.value as UserRole,
                            active: inv.active,
                          })
                        }
                        className="h-8 rounded-md border border-slate-200 bg-white px-2 text-xs font-medium text-slate-800"
                      >
                        <option value="admin">Quản trị viên</option>
                        <option value="member">Kế toán viên</option>
                        <option value="viewer">Chế độ xem</option>
                      </select>
                    </td>
                    <td className="py-3 pl-3 pr-5 text-right">
                      <button
                        type="button"
                        onClick={() => void onDeleteInvite(inv.email)}
                        className="rounded-md p-1.5 text-slate-500 hover:bg-red-50 hover:text-red-600 cursor-pointer"
                        title="Xóa lời mời"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>
      )}

      {/* Active Signed-in Accounts */}
      <section className="rounded-xl border border-slate-200 bg-white overflow-hidden">
        <div className="border-b border-slate-100 px-5 py-3.5">
          <h2 className="text-sm font-semibold text-slate-900">
            Tài khoản đã đăng nhập ({users.length})
          </h2>
        </div>
        {/* Mobile Active Users Cards (< md) */}
        <div className="md:hidden divide-y divide-slate-100">
          {users.map((u) => {
            const isSelf = u.uid === currentUser.uid;
            return (
              <div key={u.id} className="p-4 space-y-3">
                <div className="flex items-start justify-between gap-2">
                  <div className="min-w-0 flex-1">
                    <p className="text-[15px] font-semibold text-slate-900">
                      {u.name}
                      {isSelf && <span className="ml-1.5 text-xs font-normal text-slate-400">(Bạn)</span>}
                    </p>
                    <p className="font-mono text-xs text-slate-600 break-all">{u.email}</p>
                  </div>
                  <span
                    className={`inline-flex items-center gap-1.5 text-xs font-semibold shrink-0 ${
                      u.active ? 'text-emerald-700' : 'text-red-600'
                    }`}
                  >
                    <span
                      className={`h-1.5 w-1.5 rounded-full ${
                        u.active ? 'bg-emerald-600' : 'bg-red-600'
                      }`}
                    />
                    {u.active ? 'Hoạt động' : 'Tạm khóa'}
                  </span>
                </div>
                <div className="flex items-center gap-2">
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
                    className="h-10 flex-1 rounded-lg border border-slate-200 bg-white px-3 text-sm font-medium text-slate-800 disabled:opacity-60"
                  >
                    <option value="admin">Quản trị viên</option>
                    <option value="member">Kế toán viên</option>
                    <option value="viewer">Chế độ xem</option>
                  </select>
                  {!isSelf &&
                    (u.active ? (
                      <button
                        type="button"
                        onClick={() =>
                          onUpdateAccess(u.id, {
                            name: u.name,
                            role: u.role,
                            active: false,
                          })
                        }
                        className="inline-flex h-10 items-center gap-1.5 rounded-lg border border-red-200 bg-white px-3 text-xs font-semibold text-red-700 hover:bg-red-50 cursor-pointer shrink-0"
                      >
                        <Lock className="h-3.5 w-3.5" />
                        Khóa
                      </button>
                    ) : (
                      <button
                        type="button"
                        onClick={() =>
                          onUpdateAccess(u.id, {
                            name: u.name,
                            role: u.role,
                            active: true,
                          })
                        }
                        className="inline-flex h-10 items-center gap-1.5 rounded-lg border border-emerald-200 bg-white px-3 text-xs font-semibold text-emerald-700 hover:bg-emerald-50 cursor-pointer shrink-0"
                      >
                        <Unlock className="h-3.5 w-3.5" />
                        Mở
                      </button>
                    ))}
                </div>
              </div>
            );
          })}
        </div>

        <div className="hidden md:block overflow-x-auto">
          <table className="w-full text-sm">
              <thead>
                <tr className="border-b border-slate-200 bg-slate-50/70 text-left text-xs font-medium text-slate-500">
                  <th className="py-3 pl-5 pr-3">Tên người dùng</th>
                  <th className="py-3 px-3">Email</th>
                  <th className="py-3 px-3 whitespace-nowrap">Vai trò</th>
                  <th className="py-3 px-3 whitespace-nowrap">Trạng thái</th>
                  <th className="py-3 pl-3 pr-5 text-right whitespace-nowrap">Thao tác</th>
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
                      <td className="py-3.5 px-3 whitespace-nowrap">
                        <span
                          className={`inline-flex items-center gap-1.5 text-xs font-semibold ${
                            u.active ? 'text-emerald-700' : 'text-red-600'
                          }`}
                        >
                          <span
                            className={`h-1.5 w-1.5 rounded-full ${
                              u.active ? 'bg-emerald-600' : 'bg-red-600'
                            }`}
                          />
                          {u.active ? 'Đang hoạt động' : 'Đã tạm khóa'}
                        </span>
                      </td>
                      <td className="py-3.5 pl-3 pr-5 text-right whitespace-nowrap">
                        {isSelf ? (
                          <span className="text-xs text-slate-400">Tài khoản hiện tại</span>
                        ) : u.active ? (
                          <button
                            type="button"
                            onClick={() =>
                              onUpdateAccess(u.id, {
                                name: u.name,
                                role: u.role,
                                active: false,
                              })
                            }
                            className="inline-flex h-8 items-center gap-1.5 rounded-lg border border-red-200 bg-white px-2.5 text-xs font-semibold text-red-700 hover:bg-red-50 transition-colors cursor-pointer"
                          >
                            <Lock className="h-3.5 w-3.5" />
                            Tạm khóa
                          </button>
                        ) : (
                          <button
                            type="button"
                            onClick={() =>
                              onUpdateAccess(u.id, {
                                name: u.name,
                                role: u.role,
                                active: true,
                              })
                            }
                            className="inline-flex h-8 items-center gap-1.5 rounded-lg border border-emerald-200 bg-white px-2.5 text-xs font-semibold text-emerald-700 hover:bg-emerald-50 transition-colors cursor-pointer"
                          >
                            <Unlock className="h-3.5 w-3.5" />
                            Mở khóa
                          </button>
                        )}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
          </table>
        </div>
      </section>
    </div>
  );
};
