import React from 'react';
import { LucideIcon, Search } from 'lucide-react';

interface EmptyStateProps {
  icon?: LucideIcon;
  title: string;
  description?: string;
  actionText?: string;
  onAction?: () => void;
  className?: string;
}

export const EmptyState: React.FC<EmptyStateProps> = ({
  icon: Icon = Search,
  title,
  description,
  actionText,
  onAction,
  className = '',
}) => {
  return (
    <div
      className={`flex flex-col items-center justify-center text-center p-8 bg-white rounded-lg border border-dashed border-[#E5E5E5] ${className}`}
    >
      <div className="w-12 h-12 rounded-lg bg-[#F5F5F5] flex items-center justify-center text-[#777777] mb-3 border border-[#E5E5E5]">
        <Icon className="w-6 h-6" />
      </div>
      <h4 className="text-base font-semibold text-[#292929] mb-1">{title}</h4>
      {description && (
        <p className="text-xs text-[#777777] max-w-sm mb-4 leading-relaxed">
          {description}
        </p>
      )}
      {actionText && onAction && (
        <button
          onClick={onAction}
          className="px-4 py-2 bg-[#8F2635] hover:bg-[#70202D] text-white text-sm font-medium rounded-md transition-colors"
        >
          {actionText}
        </button>
      )}
    </div>
  );
};
