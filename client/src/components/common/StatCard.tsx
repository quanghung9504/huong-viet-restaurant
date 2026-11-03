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
      bg: 'bg-brand-50/60',
      text: 'text-brand-600',
      border: active ? 'border-brand-500 ring-2 ring-brand-500/20' : 'border-brand-200/60',
      iconBg: 'bg-brand-100 text-brand-700',
    },
    emerald: {
      bg: 'bg-emerald-50/50',
      text: 'text-emerald-700',
      border: active ? 'border-emerald-500 ring-2 ring-emerald-500/20' : 'border-emerald-200/60',
      iconBg: 'bg-emerald-100 text-emerald-700',
    },
    amber: {
      bg: 'bg-amber-50/50',
      text: 'text-amber-800',
      border: active ? 'border-amber-500 ring-2 ring-amber-500/20' : 'border-amber-200/60',
      iconBg: 'bg-amber-100 text-amber-700',
    },
    blue: {
      bg: 'bg-blue-50/50',
      text: 'text-blue-800',
      border: active ? 'border-blue-500 ring-2 ring-blue-500/20' : 'border-blue-200/60',
      iconBg: 'bg-blue-100 text-blue-700',
    },
    purple: {
      bg: 'bg-purple-50/50',
      text: 'text-purple-800',
      border: active ? 'border-purple-500 ring-2 ring-purple-500/20' : 'border-purple-200/60',
      iconBg: 'bg-purple-100 text-purple-700',
    },
    red: {
      bg: 'bg-red-50/50',
      text: 'text-red-800',
      border: active ? 'border-red-500 ring-2 ring-red-500/20' : 'border-red-200/60',
      iconBg: 'bg-red-100 text-red-700',
    },
    stone: {
      bg: 'bg-stone-50',
      text: 'text-stone-800',
      border: active ? 'border-stone-500 ring-2 ring-stone-500/20' : 'border-stone-200',
      iconBg: 'bg-stone-200 text-stone-700',
    },
  };

  const v = styles[variant];

  return (
    <div
      onClick={onClick}
      className={`bg-white rounded-2xl p-4 sm:p-5 border transition-all duration-200 flex items-center justify-between ${
        v.border
      } ${onClick ? 'cursor-pointer hover:shadow-md hover:-translate-y-0.5' : ''}`}
    >
      <div>
        <p className="text-xs font-semibold uppercase tracking-wider text-stone-500 mb-1">
          {label}
        </p>
        <div className="flex items-baseline gap-2">
          <span className="text-2xl sm:text-3xl font-extrabold text-stone-900 tracking-tight">
            {value}
          </span>
          {subtitle && (
            <span className="text-xs font-medium text-stone-500">
              {subtitle}
            </span>
          )}
        </div>
      </div>
      <div className={`w-11 h-11 rounded-xl flex items-center justify-center flex-shrink-0 ${v.iconBg}`}>
        <Icon className="w-5 h-5" />
      </div>
    </div>
  );
};
