import React from 'react';
import { LucideIcon } from 'lucide-react';

interface StatCardProps {
  label: string;
  value: string | number;
  subtitle?: string;
  icon: LucideIcon;
  variant?: 'emerald' | 'amber' | 'blue' | 'purple' | 'red' | 'stone' | 'brand';
  onClick?: () => void;
  active?: boolean;
}

export const StatCard: React.FC<StatCardProps> = ({
  label,
  value,
  subtitle,
  icon: Icon,
  variant = 'brand',
  onClick,
  active = false,
}) => {
  const styles = {
    brand: {
      surface: 'bg-[#8F2635]/[0.04] border-t-2 border-t-[#8F2635]',
      border: active ? 'border-[#8F2635] ring-2 ring-[#8F2635]/20' : 'border-[#8F2635]/20',
      iconBg: 'bg-[#8F2635]/12 text-[#8F2635] border border-[#8F2635]/20 group-hover:bg-[#8F2635] group-hover:text-white',
      valueColor: 'text-[#8F2635]',
    },
    emerald: {
      surface: 'bg-emerald-50/55 border-t-2 border-t-emerald-600',
      border: active ? 'border-emerald-500 ring-2 ring-emerald-500/20' : 'border-emerald-200',
      iconBg: 'bg-emerald-100 text-emerald-700 border border-emerald-200 group-hover:bg-emerald-600 group-hover:text-white',
      valueColor: 'text-emerald-800',
    },
    amber: {
      surface: 'bg-amber-50/60 border-t-2 border-t-amber-600',
      border: active ? 'border-amber-500 ring-2 ring-amber-500/20' : 'border-amber-200',
      iconBg: 'bg-amber-100 text-amber-700 border border-amber-200 group-hover:bg-amber-600 group-hover:text-white',
      valueColor: 'text-amber-900',
    },
    blue: {
      surface: 'bg-blue-50/55 border-t-2 border-t-blue-600',
      border: active ? 'border-blue-500 ring-2 ring-blue-500/20' : 'border-blue-200',
      iconBg: 'bg-blue-100 text-blue-700 border border-blue-200 group-hover:bg-blue-600 group-hover:text-white',
      valueColor: 'text-blue-900',
    },
    purple: {
      surface: 'bg-purple-50/55 border-t-2 border-t-purple-600',
      border: active ? 'border-purple-500 ring-2 ring-purple-500/20' : 'border-purple-200',
      iconBg: 'bg-purple-100 text-purple-700 border border-purple-200 group-hover:bg-purple-600 group-hover:text-white',
      valueColor: 'text-purple-900',
    },
    red: {
      surface: 'bg-red-50/60 border-t-2 border-t-red-600',
      border: active ? 'border-red-500 ring-2 ring-red-500/20' : 'border-red-200',
      iconBg: 'bg-red-100 text-red-700 border border-red-200 group-hover:bg-red-600 group-hover:text-white',
      valueColor: 'text-red-800',
    },
    stone: {
      surface: 'bg-[#263B35]/[0.04] border-t-2 border-t-[#263B35]',
      border: active ? 'border-[#263B35] ring-2 ring-[#263B35]/20' : 'border-[#263B35]/20',
      iconBg: 'bg-[#263B35]/10 text-[#263B35] border border-[#263B35]/20 group-hover:bg-[#263B35] group-hover:text-white',
      valueColor: 'text-[#263B35]',
    },
  };

  const v = styles[variant];

  return (
    <div
      onClick={onClick}
      className={`group rounded-xl border p-4 sm:p-5 flex items-center justify-between gap-3 shadow-sm transition-all duration-150 hover:shadow-md ${
        v.surface
      } ${v.border} ${onClick ? 'cursor-pointer active:scale-[0.99]' : ''}`}
    >
      <div className="min-w-0">
        <p className="text-xs font-semibold uppercase tracking-wide text-[#6B7280] mb-1 truncate">
          {label}
        </p>
        <div className={`text-[26px] sm:text-[28px] font-bold tracking-tight tabular-nums leading-tight ${v.valueColor}`}>
          {value}
        </div>
        {subtitle && (
          <p className="text-xs text-[#6B7280] mt-1 truncate">
            {subtitle}
          </p>
        )}
      </div>
      <div className={`w-12 h-12 rounded-xl flex items-center justify-center flex-shrink-0 transition-all duration-200 group-hover:scale-105 ${v.iconBg}`}>
        <Icon className="w-6 h-6" />
      </div>
    </div>
  );
};
