import React from 'react';
import { ChevronLeft, ChevronRight } from 'lucide-react';
import { formatPeriodLabel, shiftPeriodKey } from '../utils/accounting';

interface PeriodSelectorProps {
  periodKey: string;
  onChange: (next: string) => void;
  label?: string;
}

export const PeriodSelector: React.FC<PeriodSelectorProps> = ({
  periodKey,
  onChange,
  label = 'Kỳ T',
}) => {
  return (
    <div className="inline-flex items-center rounded-lg border border-slate-200 bg-white h-9 shrink-0">
      <button
        type="button"
        onClick={() => onChange(shiftPeriodKey(periodKey, -1))}
        className="flex h-full w-8 items-center justify-center text-slate-500 hover:bg-slate-50 hover:text-slate-900 rounded-l-lg transition-colors cursor-pointer"
        aria-label="Kỳ trước"
      >
        <ChevronLeft className="h-4 w-4" />
      </button>
      <div className="px-3 text-xs font-semibold text-slate-900 tabular-nums whitespace-nowrap border-x border-slate-100 h-full flex items-center gap-1.5">
        <span className="font-normal text-slate-400">{label}:</span>
        <span>{formatPeriodLabel(periodKey)}</span>
      </div>
      <button
        type="button"
        onClick={() => onChange(shiftPeriodKey(periodKey, 1))}
        className="flex h-full w-8 items-center justify-center text-slate-500 hover:bg-slate-50 hover:text-slate-900 rounded-r-lg transition-colors cursor-pointer"
        aria-label="Kỳ sau"
      >
        <ChevronRight className="h-4 w-4" />
      </button>
    </div>
  );
};
