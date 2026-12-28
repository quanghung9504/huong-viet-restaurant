import React from 'react';
import { UtensilsCrossed } from 'lucide-react';

export const PageLoadingFallback: React.FC = () => {
  return (
    <div className="min-h-[70vh] flex flex-col items-center justify-center p-6">
      <div className="relative flex items-center justify-center">
        <div className="w-16 h-16 rounded-xl bg-[#263B35] flex items-center justify-center text-white shadow-sm">
          <UtensilsCrossed className="w-7 h-7 animate-pulse" />
        </div>
      </div>
      <p className="mt-4 text-xs font-bold text-stone-500 uppercase tracking-widest animate-pulse">
        Đang nạp phân hệ hệ thống...
      </p>
    </div>
  );
};
