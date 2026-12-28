import React from 'react';
import { ChevronLeft, ChevronRight } from 'lucide-react';

interface PaginationProps {
  page: number;
  totalPages: number;
  totalItems: number;
  onPageChange: (nextPage: number) => void;
  itemLabel?: string;
}

export const Pagination: React.FC<PaginationProps> = ({
  page,
  totalPages,
  totalItems,
  onPageChange,
  itemLabel = 'bản ghi',
}) => {
  if (totalPages <= 1 && totalItems === 0) return null;

  return (
    <div className="flex flex-wrap items-center justify-between gap-3 pt-3 border-t border-[#E5E7EB] text-xs text-[#6B7280]">
      <span>
        Tổng cộng <strong className="text-[#263238]">{totalItems}</strong> {itemLabel} • Trang{' '}
        <strong className="text-[#263238]">{page}</strong> / {Math.max(1, totalPages)}
      </span>
      <div className="flex items-center gap-1.5">
        <button
          type="button"
          disabled={page <= 1}
          onClick={() => onPageChange(page - 1)}
          className="h-9 px-3 rounded-md border border-[#E5E7EB] bg-white text-[#263238] hover:bg-[#F7F7F7] disabled:opacity-40 disabled:cursor-not-allowed inline-flex items-center gap-1 font-medium"
        >
          <ChevronLeft className="w-3.5 h-3.5" />
          <span>Trước</span>
        </button>
        <button
          type="button"
          disabled={page >= totalPages}
          onClick={() => onPageChange(page + 1)}
          className="h-9 px-3 rounded-md border border-[#E5E7EB] bg-white text-[#263238] hover:bg-[#F7F7F7] disabled:opacity-40 disabled:cursor-not-allowed inline-flex items-center gap-1 font-medium"
        >
          <span>Sau</span>
          <ChevronRight className="w-3.5 h-3.5" />
        </button>
      </div>
    </div>
  );
};
