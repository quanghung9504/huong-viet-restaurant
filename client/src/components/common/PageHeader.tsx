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
    brand: 'bg-brand-50 text-brand-700 border-brand-200',
    amber: 'bg-amber-50 text-amber-700 border-amber-200',
    emerald: 'bg-emerald-50 text-emerald-700 border-emerald-200',
    purple: 'bg-purple-50 text-purple-700 border-purple-200',
    stone: 'bg-stone-100 text-stone-700 border-stone-200',
  };

  return (
    <div
      className={`bg-white rounded-3xl border border-stone-200/80 shadow-sm p-6 sm:p-7 relative overflow-hidden transition-all ${className}`}
    >
      {/* Subtle background luxury motif */}
      <div className="absolute top-0 right-0 w-64 h-64 bg-gradient-to-br from-amber-50/50 to-brand-50/20 rounded-full blur-3xl pointer-events-none" />

      {breadcrumbs && breadcrumbs.length > 0 && (
        <div className="mb-3 relative z-10">
          <Breadcrumbs items={breadcrumbs} />
        </div>
      )}

      <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4 relative z-10">
        <div>
          {badge && (
            <span
              className={`inline-block px-3 py-1 rounded-full text-[11px] font-bold tracking-wider uppercase border mb-2 ${badgeStyles[badgeVariant]}`}
            >
              {badge}
            </span>
          )}
          <h1 className="text-2xl sm:text-3xl font-bold font-display text-stone-900 tracking-tight leading-tight">
            {title}
          </h1>
          {subtitle && (
            <p className="mt-1 text-sm text-stone-600 max-w-2xl leading-relaxed">
              {subtitle}
            </p>
          )}
        </div>

        {actions && (
          <div className="flex flex-wrap items-center gap-2.5 pt-2 lg:pt-0">
            {actions}
          </div>
        )}
      </div>

      {children && <div className="mt-5 pt-5 border-t border-stone-100 relative z-10">{children}</div>}
    </div>
  );
};
