import React from 'react';
import { UtensilsCrossed } from 'lucide-react';

export const PageLoadingFallback: React.FC = () => {
  return (
    <div className="min-h-[70vh] flex flex-col items-center justify-center p-6">
      <div className="relative flex items-center justify-center">
        <div className="w-16 h-16 rounded-2xl bg-gradient-to-tr from-brand-600 to-amber-500 flex items-center justify-center text-white shadow-lg shadow-brand-500/25 animate-pulse">
          <UtensilsCrossed className="w-8 h-8 animate-bounce" />
        </div>
        <div className="absolute -inset-2 rounded-3xl border-2 border-brand-500/20 animate-spin" style={{ animationDuration: '6s' }} />
      </div>
      <p className="mt-4 text-xs font-bold text-stone-500 uppercase tracking-widest animate-pulse">
        Đang nạp phân hệ hệ thống...
      </p>
    </div>
  );
};
