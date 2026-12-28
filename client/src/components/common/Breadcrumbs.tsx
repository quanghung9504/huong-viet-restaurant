import React from 'react';
import { Link } from 'react-router-dom';
import { ChevronRight, Home } from 'lucide-react';

export interface BreadcrumbItem {
  label: string;
  path?: string;
}

interface BreadcrumbsProps {
  items: BreadcrumbItem[];
  className?: string;
}

export const Breadcrumbs: React.FC<BreadcrumbsProps> = ({ items, className = '' }) => {
  return (
    <nav aria-label="Breadcrumb" className={`flex items-center space-x-1.5 text-xs text-[#777777] ${className}`}>
      <Link
        to="/"
        className="flex items-center gap-1 hover:text-[#8F2635] transition-colors py-0.5 px-1 rounded hover:bg-[#F5F5F5]"
      >
        <Home className="w-3.5 h-3.5 text-[#777777]" />
        <span className="sr-only">Trang chủ</span>
      </Link>
      {items.map((item, index) => {
        const isLast = index === items.length - 1;
        return (
          <React.Fragment key={index}>
            <ChevronRight className="w-3.5 h-3.5 text-[#777777]/60 flex-shrink-0" />
            {isLast || !item.path ? (
              <span className="font-semibold text-[#292929] truncate">{item.label}</span>
            ) : (
              <Link
                to={item.path}
                className="hover:text-[#8F2635] transition-colors truncate py-0.5 px-1 rounded hover:bg-[#F5F5F5]"
              >
                {item.label}
              </Link>
            )}
          </React.Fragment>
        );
      })}
    </nav>
  );
};
