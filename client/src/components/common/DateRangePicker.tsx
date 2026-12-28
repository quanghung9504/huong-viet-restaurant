import React from 'react';
import { Calendar } from 'lucide-react';

export type DatePreset = 'today' | 'yesterday' | '7d' | '30d' | 'this_month' | 'custom';

interface DateRangePickerProps {
  startDate: string;
  endDate: string;
  activePreset?: DatePreset;
  onRangeChange: (startDate: string, endDate: string, preset: DatePreset) => void;
}

function toIctDateInput(date: Date): string {
  return new Intl.DateTimeFormat('en-CA', {
    timeZone: 'Asia/Ho_Chi_Minh',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).format(date);
}

export function getPresetDateRange(preset: Exclude<DatePreset, 'custom'>): {
  startDate: string;
  endDate: string;
} {
  const now = new Date();
  const todayStr = toIctDateInput(now);

  if (preset === 'today') {
    return { startDate: todayStr, endDate: todayStr };
  }
  if (preset === 'yesterday') {
    const yStr = toIctDateInput(new Date(now.getTime() - 86400000));
    return { startDate: yStr, endDate: yStr };
  }
  if (preset === '7d') {
    return { startDate: toIctDateInput(new Date(now.getTime() - 6 * 86400000)), endDate: todayStr };
  }
  if (preset === '30d') {
    return { startDate: toIctDateInput(new Date(now.getTime() - 29 * 86400000)), endDate: todayStr };
  }
  // this_month
  const [year, month] = todayStr.split('-');
  return { startDate: `${year}-${month}-01`, endDate: todayStr };
}

const PRESETS: Array<{ id: Exclude<DatePreset, 'custom'>; label: string }> = [
  { id: 'today', label: 'Hôm nay' },
  { id: 'yesterday', label: 'Hôm qua' },
  { id: '7d', label: '7 ngày' },
  { id: '30d', label: '30 ngày' },
  { id: 'this_month', label: 'Tháng này' },
];

export const DateRangePicker: React.FC<DateRangePickerProps> = ({
  startDate,
  endDate,
  activePreset = 'custom',
  onRangeChange,
}) => (
  <div className="flex flex-wrap items-center gap-2">
    <div className="inline-flex flex-wrap items-center gap-1 bg-white border border-[#E5E7EB] rounded-md p-1">
      {PRESETS.map((p) => (
        <button
          key={p.id}
          type="button"
          onClick={() => {
            const range = getPresetDateRange(p.id);
            onRangeChange(range.startDate, range.endDate, p.id);
          }}
          className={`h-8 px-2.5 rounded text-xs font-medium transition-colors ${
            activePreset === p.id
              ? 'bg-[#263B35] text-white'
              : 'text-[#6B7280] hover:text-[#263238] hover:bg-[#F7F7F7]'
          }`}
        >
          {p.label}
        </button>
      ))}
    </div>

    <div className="flex items-center gap-1.5 bg-white border border-[#E5E7EB] rounded-md px-2.5 h-10 text-xs">
      <Calendar className="w-3.5 h-3.5 text-[#6B7280] shrink-0" />
      <input
        type="date"
        value={startDate}
        aria-label="Từ ngày"
        onChange={(e) => onRangeChange(e.target.value, endDate, 'custom')}
        className="text-xs text-[#263238] bg-transparent focus:outline-none"
      />
      <span className="text-[#6B7280]">–</span>
      <input
        type="date"
        value={endDate}
        aria-label="Đến ngày"
        onChange={(e) => onRangeChange(startDate, e.target.value, 'custom')}
        className="text-xs text-[#263238] bg-transparent focus:outline-none"
      />
    </div>
  </div>
);
