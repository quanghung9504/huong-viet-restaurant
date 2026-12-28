import React from 'react';
import { Breadcrumbs, BreadcrumbItem } from './Breadcrumbs';

interface PageHeaderProps {
  title: string;
  subtitle?: string;
  badge?: string;
  badgeVariant?: 'brand' | 'amber' | 'emerald' | 'purple' | 'stone';
  breadcrumbs?: BreadcrumbItem[];
  actions?: React.ReactNode;
  children?: React.ReactNode;
  className?: string;
}

export const PageHeader: React.FC<PageHeaderProps> = ({
  title,
  subtitle,
  badge,
  badgeVariant = 'brand',
  breadcrumbs,
  actions,
  children,
  className = '',
}) => {
  const badgeStyles = {
    brand: 'bg-[#8F2635]/10 text-[#8F2635] border-[#8F2635]/20',
    amber: 'bg-amber-50 text-amber-800 border-amber-200',
    emerald: 'bg-emerald-50 text-emerald-800 border-emerald-200',
    purple: 'bg-purple-50 text-purple-800 border-purple-200',
    stone: 'bg-[#F5F5F5] text-[#292929] border-[#E5E5E5]',
  };

  return (
    <div
      className={`bg-white rounded-xl border border-[#E5E7EB] border-l-4 border-l-[#8F2635] shadow-sm p-5 sm:p-6 ${className}`}
    >
      {breadcrumbs && breadcrumbs.length > 0 && (
        <div className="mb-2.5">
          <Breadcrumbs items={breadcrumbs} />
        </div>
      )}

      <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
        <div>
          {badge && (
            <span
              className={`inline-block px-2.5 py-0.5 rounded-full text-xs font-semibold border mb-2 ${badgeStyles[badgeVariant]}`}
            >
              {badge}
            </span>
          )}
          <h1 className="text-2xl sm:text-[26px] font-bold text-[#263238] leading-tight">
            {title}
          </h1>
          {subtitle && (
            <p className="mt-1 text-sm text-[#6B7280] max-w-2xl leading-relaxed">
              {subtitle}
            </p>
          )}
        </div>

        {actions && (
          <div className="flex flex-wrap items-center gap-2.5">
            {actions}
          </div>
        )}
      </div>

      {children && <div className="mt-4 pt-4 border-t border-[#E5E5E5]">{children}</div>}
    </div>
  );
};
