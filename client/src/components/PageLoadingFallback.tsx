import React from 'react';
import { UtensilsCrossed } from 'lucide-react';

export const PageLoadingFallback: React.FC = () => {
  return (
    <div className="min-h-[60vh] flex flex-col items-center justify-center p-6">
      <div className="relative flex items-center justify-center">
        <div className="w-14 h-14 rounded-xl bg-[#263B35] flex items-center justify-center text-white shadow-sm">
          <UtensilsCrossed className="w-6 h-6 animate-pulse" />
        </div>
      </div>
      <p className="mt-3 text-xs font-semibold text-stone-500 tracking-wide">
        Đang tải nội dung...
      </p>
    </div>
  );
};
