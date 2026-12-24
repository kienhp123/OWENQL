import React, { useMemo, useState } from 'react';
import {
  ArrowDown,
  ArrowUp,
  ChevronDown,
  ChevronRight,
  ExternalLink,
  GitBranch,
  Lock,
  Pencil,
  Plus,
  RotateCcw,
  Search,
  Trash2,
} from 'lucide-react';
import { UserRole, WorkflowStep } from '../types';
import { formatDateVN, pad2 } from '../utils/accounting';

interface WorkflowViewProps {
  userRole: UserRole;
  steps: WorkflowStep[];
  onAddStep: () => void;
  onEditStep: (step: WorkflowStep) => void;
  onDeleteStep: (step: WorkflowStep) => void;
  onMoveStep: (stepA: WorkflowStep, stepB: WorkflowStep) => void;
  onSeedDefaults: () => void;
}

export const WorkflowView: React.FC<WorkflowViewProps> = ({
  userRole,
  steps,
  onAddStep,
  onEditStep,
  onDeleteStep,
  onMoveStep,
  onSeedDefaults,
}) => {
  const isAdmin = userRole === 'admin';
  const [phaseFilter, setPhaseFilter] = useState<string>('all');
  const [search, setSearch] = useState('');
  const [expandedIds, setExpandedIds] = useState<Set<string>>(new Set());
  const [expandInitialized, setExpandInitialized] = useState(false);

  // Auto-expand the first step once data arrives for instant readability
  if (!expandInitialized && steps.length > 0) {
    setExpandInitialized(true);
    setExpandedIds(new Set([steps[0].id]));
  }

  const phases = useMemo(() => {
    const seen = new Set<string>();
    const list: string[] = [];
    for (const s of steps) {
      if (s.phase && !seen.has(s.phase)) {
        seen.add(s.phase);
        list.push(s.phase);
      }
    }
    return list;
  }, [steps]);

  const filteredSteps = useMemo(() => {
    const q = search.trim().toLowerCase();
    return steps.filter((s) => {
      if (phaseFilter !== 'all' && s.phase !== phaseFilter) return false;
      if (!q) return true;
      return (
        s.title.toLowerCase().includes(q) ||
        s.description.toLowerCase().includes(q) ||
        s.roleLabel.toLowerCase().includes(q) ||
        s.timing.toLowerCase().includes(q) ||
        s.phase.toLowerCase().includes(q) ||
        s.checklist.some((c) => c.toLowerCase().includes(q))
      );
    });
  }, [steps, phaseFilter, search]);

  const allExpanded =
    filteredSteps.length > 0 && filteredSteps.every((s) => expandedIds.has(s.id));

  const toggleExpand = (id: string) => {
    setExpandedIds((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  };

  const toggleExpandAll = () => {
    if (allExpanded) {
      setExpandedIds(new Set());
    } else {
      setExpandedIds(new Set(filteredSteps.map((s) => s.id)));
    }
  };

  const jumpToStep = (step: WorkflowStep) => {
    setPhaseFilter('all');
    setSearch('');
    setExpandedIds((prev) => {
      const next = new Set(prev);
      next.add(step.id);
      return next;
    });
    window.setTimeout(() => {
      const el = document.getElementById(`wf-step-${step.id}`);
      if (el) {
        el.scrollIntoView({ behavior: 'smooth', block: 'center' });
      }
    }, 50);
  };

  const isFiltered = phaseFilter !== 'all' || search.trim().length > 0;

  return (
    <div className="space-y-5">
      {/* Header */}
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight text-slate-900">
            Quy trình làm việc
          </h1>
          <p className="mt-1 flex flex-wrap items-center gap-x-2 gap-y-1 text-sm text-slate-500">
            <span>Chuẩn thao tác nội bộ theo từng giai đoạn kỳ kế toán</span>
            {!isAdmin && (
              <>
                <span aria-hidden="true">·</span>
                <span className="inline-flex items-center gap-1 text-xs font-medium text-slate-600">
                  <Lock className="h-3.5 w-3.5 text-slate-400" />
                  Chỉ Quản trị viên có quyền chỉnh sửa
                </span>
              </>
            )}
          </p>
        </div>

        {isAdmin && (
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={onSeedDefaults}
              className="inline-flex h-9 items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 text-xs font-semibold text-slate-700 hover:bg-slate-50 cursor-pointer whitespace-nowrap"
            >
              <RotateCcw className="h-3.5 w-3.5" />
              {steps.length === 0 ? 'Nạp quy trình mẫu 8 bước' : 'Khôi phục 8 bước chuẩn'}
            </button>
            <button
              type="button"
              onClick={onAddStep}
              className="inline-flex h-9 items-center gap-1.5 rounded-lg bg-blue-700 px-3.5 text-xs font-semibold text-white hover:bg-blue-800 cursor-pointer whitespace-nowrap"
            >
              <Plus className="h-3.5 w-3.5" />
              Thêm bước quy trình
            </button>
          </div>
        )}
      </div>

      {/* Empty State */}
      {steps.length === 0 ? (
        <div className="rounded-xl border border-slate-200 bg-white px-6 py-14 text-center">
          <div className="mx-auto flex h-11 w-11 items-center justify-center rounded-xl bg-slate-100 text-slate-500">
            <GitBranch className="h-5 w-5" />
          </div>
          <h2 className="mt-4 text-base font-semibold text-slate-900">
            Chưa có quy trình làm việc
          </h2>
          <p className="mx-auto mt-1 max-w-md text-sm text-slate-500">
            {isAdmin
              ? 'Nạp sẵn bộ quy trình kế toán 8 bước chuẩn hoặc tự thêm từng bước theo cách vận hành của phòng.'
              : 'Quản trị viên chưa công bố quy trình làm việc. Khi được cập nhật, nội dung sẽ hiển thị tại đây.'}
          </p>
          {isAdmin && (
            <div className="mt-5 flex flex-wrap items-center justify-center gap-2.5">
              <button
                type="button"
                onClick={onSeedDefaults}
                className="inline-flex h-9 items-center gap-1.5 rounded-lg bg-blue-700 px-4 text-xs font-semibold text-white hover:bg-blue-800 cursor-pointer"
              >
                <RotateCcw className="h-3.5 w-3.5" />
                Nạp quy trình mẫu 8 bước
              </button>
              <button
                type="button"
                onClick={onAddStep}
                className="inline-flex h-9 items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-4 text-xs font-semibold text-slate-700 hover:bg-slate-50 cursor-pointer"
              >
                <Plus className="h-3.5 w-3.5" />
                Tự thêm bước đầu tiên
              </button>
            </div>
          )}
        </div>
      ) : (
        <>
          {/* Compact Visual Flow Strip */}
          <div className="rounded-xl border border-slate-200 bg-white p-4">
            <div className="mb-2.5 flex items-center justify-between gap-2">
              <span className="text-xs font-semibold text-slate-700">
                Sơ đồ luồng ({steps.length} bước)
              </span>
              <span className="text-[11px] text-slate-400">
                Nhấn vào từng bước để xem chi tiết
              </span>
            </div>
            <div className="flex items-center gap-1.5 overflow-x-auto pb-1">
              {steps.map((step, idx) => {
                const isOpen = expandedIds.has(step.id);
                return (
                  <React.Fragment key={step.id}>
                    <button
                      type="button"
                      onClick={() => jumpToStep(step)}
                      className={`group flex min-w-[148px] max-w-[190px] shrink-0 flex-col rounded-lg border px-3 py-2 text-left transition-colors cursor-pointer ${
                        isOpen
                          ? 'border-blue-600 bg-blue-50/60'
                          : 'border-slate-200 bg-slate-50/60 hover:border-slate-300 hover:bg-slate-50'
                      }`}
                    >
                      <div className="flex items-center justify-between gap-2">
                        <span
                          className={`font-mono text-[11px] font-semibold tabular-nums ${
                            isOpen ? 'text-blue-700' : 'text-slate-500'
                          }`}
                        >
                          B{pad2(step.order)}
                        </span>
                        <span className="truncate text-[10px] text-slate-400">
                          {step.phase}
                        </span>
                      </div>
                      <span className="mt-1 truncate text-xs font-semibold text-slate-900">
                        {step.title}
                      </span>
                    </button>
                    {idx < steps.length - 1 && (
                      <ChevronRight className="h-3.5 w-3.5 shrink-0 text-slate-300" />
                    )}
                  </React.Fragment>
                );
              })}
            </div>
          </div>

          {/* Search & Phase Filters */}
          <div className="flex flex-col gap-3 md:flex-row md:items-center md:justify-between">
            <div className="relative w-full md:max-w-sm">
              <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
              <input
                type="text"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Tìm bước, vai trò, đầu mục kiểm tra..."
                className="h-9 w-full rounded-lg border border-slate-200 bg-white pl-9 pr-3 text-sm text-slate-900 placeholder:text-slate-400 focus:border-blue-600 focus:outline-none focus:ring-1 focus:ring-blue-600"
              />
            </div>

            <div className="flex flex-wrap items-center gap-2">
              {phases.length > 1 && (
                <div className="inline-flex flex-wrap rounded-lg bg-slate-100 p-1">
                  <button
                    type="button"
                    onClick={() => setPhaseFilter('all')}
                    className={`rounded-md px-2.5 py-1 text-xs font-medium transition-colors cursor-pointer whitespace-nowrap ${
                      phaseFilter === 'all'
                        ? 'bg-white text-slate-900 shadow-sm'
                        : 'text-slate-600 hover:text-slate-900'
                    }`}
                  >
                    Tất cả
                  </button>
                  {phases.map((p) => (
                    <button
                      key={p}
                      type="button"
                      onClick={() => setPhaseFilter(p)}
                      className={`rounded-md px-2.5 py-1 text-xs font-medium transition-colors cursor-pointer whitespace-nowrap ${
                        phaseFilter === p
                          ? 'bg-white text-slate-900 shadow-sm'
                          : 'text-slate-600 hover:text-slate-900'
                      }`}
                    >
                      {p}
                    </button>
                  ))}
                </div>
              )}

              {filteredSteps.length > 0 && (
                <button
                  type="button"
                  onClick={toggleExpandAll}
                  className="h-9 rounded-lg border border-slate-200 bg-white px-3 text-xs font-medium text-slate-600 hover:bg-slate-50 hover:text-slate-900 cursor-pointer whitespace-nowrap"
                >
                  {allExpanded ? 'Thu gọn tất cả' : 'Mở tất cả'}
                </button>
              )}
            </div>
          </div>

          {/* Step List */}
          {filteredSteps.length === 0 ? (
            <div className="rounded-xl border border-slate-200 bg-white px-5 py-10 text-center text-sm text-slate-500">
              Không tìm thấy bước quy trình phù hợp bộ lọc.
            </div>
          ) : (
            <div className="space-y-3">
              {filteredSteps.map((step, idx) => {
                const isOpen = expandedIds.has(step.id);
                const fullIdx = steps.findIndex((s) => s.id === step.id);
                const canMoveUp = isAdmin && !isFiltered && fullIdx > 0;
                const canMoveDown = isAdmin && !isFiltered && fullIdx < steps.length - 1;
                const safeHref = /^https?:\/\/[^\s]+$/i.test(step.referenceUrl)
                  ? step.referenceUrl
                  : '';

                return (
                  <article
                    key={step.id}
                    id={`wf-step-${step.id}`}
                    className="rounded-xl border border-slate-200 bg-white overflow-hidden"
                  >
                    <div className="flex items-start gap-3 px-4 py-4 sm:px-5">
                      <button
                        type="button"
                        onClick={() => toggleExpand(step.id)}
                        className="flex min-w-0 flex-1 items-start gap-3 text-left cursor-pointer"
                      >
                        <span
                          className={`mt-0.5 flex h-8 w-8 shrink-0 items-center justify-center rounded-lg font-mono text-xs font-bold tabular-nums ${
                            isOpen
                              ? 'bg-slate-900 text-white'
                              : 'bg-slate-100 text-slate-700'
                          }`}
                        >
                          {pad2(step.order)}
                        </span>
                        <div className="min-w-0 flex-1">
                          <h2 className="text-sm sm:text-base font-semibold text-slate-900 leading-snug">
                            {step.title}
                          </h2>
                          <div className="mt-1 flex flex-wrap items-center gap-x-2 gap-y-0.5 text-xs text-slate-500">
                            <span className="font-medium text-blue-700">{step.phase}</span>
                            {step.roleLabel && (
                              <>
                                <span aria-hidden="true">·</span>
                                <span>{step.roleLabel}</span>
                              </>
                            )}
                            {step.timing && (
                              <>
                                <span aria-hidden="true">·</span>
                                <span className="font-mono text-slate-600 tabular-nums">
                                  {step.timing}
                                </span>
                              </>
                            )}
                            {step.checklist.length > 0 && (
                              <>
                                <span aria-hidden="true">·</span>
                                <span className="tabular-nums">
                                  {step.checklist.length} mục kiểm tra
                                </span>
                              </>
                            )}
                          </div>
                        </div>
                      </button>

                      <div className="flex items-center gap-1 shrink-0">
                        {isAdmin && (
                          <>
                            <button
                              type="button"
                              disabled={!canMoveUp}
                              onClick={() => canMoveUp && onMoveStep(step, steps[fullIdx - 1])}
                              title="Di chuyển lên"
                              aria-label="Di chuyển lên"
                              className="inline-flex h-8 w-8 items-center justify-center rounded-md text-slate-500 hover:bg-slate-100 hover:text-slate-900 disabled:opacity-30 disabled:hover:bg-transparent cursor-pointer disabled:cursor-not-allowed"
                            >
                              <ArrowUp className="h-3.5 w-3.5" />
                            </button>
                            <button
                              type="button"
                              disabled={!canMoveDown}
                              onClick={() => canMoveDown && onMoveStep(step, steps[fullIdx + 1])}
                              title="Di chuyển xuống"
                              aria-label="Di chuyển xuống"
                              className="inline-flex h-8 w-8 items-center justify-center rounded-md text-slate-500 hover:bg-slate-100 hover:text-slate-900 disabled:opacity-30 disabled:hover:bg-transparent cursor-pointer disabled:cursor-not-allowed"
                            >
                              <ArrowDown className="h-3.5 w-3.5" />
                            </button>
                            <button
                              type="button"
                              onClick={() => onEditStep(step)}
                              title="Chỉnh sửa bước"
                              aria-label="Chỉnh sửa bước"
                              className="inline-flex h-8 w-8 items-center justify-center rounded-md text-slate-500 hover:bg-slate-100 hover:text-blue-700 cursor-pointer"
                            >
                              <Pencil className="h-3.5 w-3.5" />
                            </button>
                            <button
                              type="button"
                              onClick={() => onDeleteStep(step)}
                              title="Xóa bước"
                              aria-label="Xóa bước"
                              className="inline-flex h-8 w-8 items-center justify-center rounded-md text-slate-500 hover:bg-red-50 hover:text-red-600 cursor-pointer"
                            >
                              <Trash2 className="h-3.5 w-3.5" />
                            </button>
                          </>
                        )}
                        <button
                          type="button"
                          onClick={() => toggleExpand(step.id)}
                          aria-label={isOpen ? 'Thu gọn' : 'Mở chi tiết'}
                          className="inline-flex h-8 w-8 items-center justify-center rounded-md text-slate-400 hover:bg-slate-100 hover:text-slate-700 cursor-pointer"
                        >
                          <ChevronDown
                            className={`h-4 w-4 transition-transform ${
                              isOpen ? 'rotate-180' : ''
                            }`}
                          />
                        </button>
                      </div>
                    </div>

                    {isOpen && (
                      <div className="border-t border-slate-100 bg-slate-50/40 px-4 py-4 sm:px-5 space-y-4">
                        {step.description && (
                          <div>
                            <h3 className="text-xs font-semibold text-slate-500 mb-1.5">
                              Hướng dẫn thực hiện
                            </h3>
                            <p className="text-sm text-slate-800 whitespace-pre-line leading-relaxed">
                              {step.description}
                            </p>
                          </div>
                        )}

                        {step.checklist.length > 0 && (
                          <div>
                            <h3 className="text-xs font-semibold text-slate-500 mb-2">
                              Danh mục kiểm tra &amp; hồ sơ cần có
                            </h3>
                            <ul className="space-y-1.5">
                              {step.checklist.map((item, cIdx) => (
                                <li
                                  key={`${step.id}_c_${idx}_${cIdx}`}
                                  className="flex items-start gap-2.5 text-sm text-slate-700"
                                >
                                  <span className="mt-1 flex h-4 w-4 shrink-0 items-center justify-center rounded border border-slate-300 bg-white font-mono text-[10px] font-semibold text-slate-500 tabular-nums">
                                    {cIdx + 1}
                                  </span>
                                  <span className="leading-snug">{item}</span>
                                </li>
                              ))}
                            </ul>
                          </div>
                        )}

                        {step.notes && (
                          <div className="rounded-lg border border-amber-200 bg-amber-50/60 px-3.5 py-2.5 text-xs text-amber-900">
                            <span className="font-semibold">Lưu ý: </span>
                            {step.notes}
                          </div>
                        )}

                        <div className="flex flex-col gap-2 pt-2 border-t border-slate-200/70 sm:flex-row sm:items-center sm:justify-between text-[11px] text-slate-500">
                          <div>
                            {safeHref ? (
                              <a
                                href={safeHref}
                                target="_blank"
                                rel="noopener noreferrer"
                                className="inline-flex items-center gap-1 font-semibold text-blue-700 hover:text-blue-800"
                              >
                                <ExternalLink className="h-3.5 w-3.5" />
                                Mở biểu mẫu / tài liệu đính kèm
                              </a>
                            ) : (
                              <span>Tài liệu nội bộ</span>
                            )}
                          </div>
                          <span className="font-mono tabular-nums">
                            Cập nhật: {formatDateVN(step.updatedAt.slice(0, 10))}
                            {step.updatedByName ? ` · ${step.updatedByName}` : ''}
                          </span>
                        </div>
                      </div>
                    )}
                  </article>
                );
              })}
            </div>
          )}
        </>
      )}
    </div>
  );
};
