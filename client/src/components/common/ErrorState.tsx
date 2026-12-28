import React from 'react';
import { AlertCircle, RefreshCw } from 'lucide-react';

interface ErrorStateProps {
  title?: string;
  message: string;
  onRetry?: () => void;
  retryLabel?: string;
  className?: string;
}

export const ErrorState: React.FC<ErrorStateProps> = ({
  title = 'Không thể tải dữ liệu',
  message,
  onRetry,
  retryLabel = 'Thử lại',
  className = '',
}) => (
  <div
    role="alert"
    className={`bg-white border border-red-200 rounded-xl p-6 text-center shadow-sm ${className}`}
  >
    <div className="w-11 h-11 rounded-full bg-red-50 text-red-600 flex items-center justify-center mx-auto mb-3">
      <AlertCircle className="w-5 h-5" />
    </div>
    <h3 className="text-base font-semibold text-[#292929]">{title}</h3>
    <p className="text-sm text-[#6B7280] mt-1 max-w-md mx-auto">{message}</p>
    {onRetry && (
      <button
        type="button"
        onClick={onRetry}
        className="mt-4 btn-rms-secondary h-10 px-4 rounded-md text-sm font-medium inline-flex items-center gap-2"
      >
        <RefreshCw className="w-4 h-4" />
        <span>{retryLabel}</span>
      </button>
    )}
  </div>
);
