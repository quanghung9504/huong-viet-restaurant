import React from 'react';

export type StatusCategory = 'table' | 'reservation' | 'order' | 'invoice' | 'item';

interface StatusBadgeProps {
  status: string;
  category?: StatusCategory;
  customLabel?: string;
  className?: string;
  size?: 'sm' | 'md';
}

export const StatusBadge: React.FC<StatusBadgeProps> = ({
  status,
  category = 'table',
  customLabel,
  className = '',
  size = 'md',
}) => {
  const getBadgeConfig = () => {
    switch (status) {
      // TABLE STATUSES
      case 'AVAILABLE':
        return {
          label: 'Trống sẵn sàng',
          dot: 'bg-emerald-500',
          style: 'bg-emerald-50 text-emerald-800 border-emerald-200',
        };
      case 'OCCUPIED':
        return {
          label: 'Đang sử dụng',
          dot: 'bg-red-500',
          style: 'bg-red-50 text-red-800 border-red-200',
        };
      case 'RESERVED':
        return {
          label: 'Đã đặt trước',
          dot: 'bg-blue-500',
          style: 'bg-blue-50 text-blue-800 border-blue-200',
        };
      case 'CLEANING':
        return {
          label: 'Đang dọn dẹp',
          dot: 'bg-purple-500',
          style: 'bg-purple-50 text-purple-800 border-purple-200',
        };
      case 'MAINTENANCE':
        return {
          label: 'Bảo trì',
          dot: 'bg-stone-500',
          style: 'bg-stone-100 text-stone-700 border-stone-300',
        };

      // RESERVATION STATUSES
      case 'PENDING':
        return {
          label: 'Chờ duyệt',
          dot: 'bg-yellow-500',
          style: 'bg-yellow-50 text-yellow-800 border-yellow-200',
        };
      case 'CONFIRMED':
        return {
          label: 'Đã xác nhận',
          dot: 'bg-blue-500',
          style: 'bg-blue-50 text-blue-800 border-blue-200',
        };
      case 'CHECKED_IN':
        return {
          label: 'Đã vào bàn',
          dot: 'bg-emerald-500',
          style: 'bg-emerald-50 text-emerald-800 border-emerald-200',
        };
      case 'CANCELLED':
        return {
          label: 'Đã hủy',
          dot: 'bg-red-500',
          style: 'bg-red-50 text-red-800 border-red-200',
        };
      case 'NO_SHOW':
        return {
          label: 'Không đến',
          dot: 'bg-stone-500',
          style: 'bg-stone-100 text-stone-700 border-stone-200',
        };
      case 'COMPLETED':
        return {
          label: 'Hoàn tất',
          dot: 'bg-stone-500',
          style: 'bg-stone-100 text-stone-700 border-stone-200',
        };

      // ORDER STATUSES
      case 'IN_PROGRESS':
      case 'COOKING':
        return {
          label: 'Đang nấu',
          dot: 'bg-blue-500',
          style: 'bg-blue-50 text-blue-800 border-blue-200',
        };
      case 'READY':
        return {
          label: 'Đã nấu xong',
          dot: 'bg-teal-500',
          style: 'bg-teal-50 text-teal-800 border-teal-200',
        };
      case 'SERVED':
        return {
          label: 'Đã phục vụ',
          dot: 'bg-emerald-500',
          style: 'bg-emerald-50 text-emerald-800 border-emerald-200',
        };

      // INVOICE STATUSES
      case 'PAID':
        return {
          label: 'Đã thanh toán',
          dot: 'bg-emerald-500',
          style: 'bg-emerald-50 text-emerald-800 border-emerald-200',
        };
      case 'REFUNDED':
        return {
          label: 'Đã hoàn tiền',
          dot: 'bg-purple-600',
          style: 'bg-purple-50 text-purple-800 border-purple-200',
        };
      case 'FAILED':
        return {
          label: 'Thất bại',
          dot: 'bg-red-600',
          style: 'bg-red-50 text-red-800 border-red-200',
        };
      case 'ACTIVE':
        return {
          label: 'Hoạt động',
          dot: 'bg-emerald-600',
          style: 'bg-emerald-50 text-emerald-800 border-emerald-200',
        };
      case 'LOCKED':
      case 'INACTIVE':
        return {
          label: 'Ngừng hoạt động',
          dot: 'bg-stone-500',
          style: 'bg-stone-100 text-stone-700 border-stone-300',
        };
      case 'LOW_STOCK':
      case 'NEAR_EXPIRY':
        return {
          label: status === 'LOW_STOCK' ? 'Sắp hết hàng' : 'Sắp hết hạn',
          dot: 'bg-amber-600',
          style: 'bg-amber-50 text-amber-800 border-amber-200',
        };
      case 'OUT_OF_STOCK':
      case 'EXPIRED':
        return {
          label: status === 'OUT_OF_STOCK' ? 'Hết hàng' : 'Đã hết hạn',
          dot: 'bg-red-600',
          style: 'bg-red-50 text-red-800 border-red-200',
        };

      default:
        return {
          label: status,
          dot: 'bg-stone-400',
          style: 'bg-stone-100 text-stone-700 border-stone-200',
        };
    }
  };

  const config = getBadgeConfig();
  const label = customLabel || config.label;

  const sizeStyles =
    size === 'sm'
      ? 'px-2 py-0.5 text-[10px] gap-1'
      : 'px-2.5 py-1 text-xs gap-1.5';

  return (
    <span
      className={`inline-flex items-center font-bold rounded-full border shadow-2xs ${sizeStyles} ${config.style} ${className}`}
    >
      <span className={`w-1.5 h-1.5 rounded-full ${config.dot} flex-shrink-0`} />
      <span className="truncate">{label}</span>
    </span>
  );
};
