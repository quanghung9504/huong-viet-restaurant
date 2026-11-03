import React from 'react';

interface SkeletonProps {
  className?: string;
}

export const Skeleton: React.FC<SkeletonProps> = ({ className = '' }) => {
  return (
    <div className={`animate-pulse bg-stone-200/70 rounded-xl ${className}`} />
  );
};

export const TableMapSkeleton: React.FC = () => {
  return (
    <div className="space-y-6">
      {/* Stat cards skeleton */}
      <div className="grid grid-cols-2 sm:grid-cols-4 gap-4">
        {[1, 2, 3, 4].map((i) => (
          <div key={i} className="bg-white p-5 rounded-2xl border border-stone-200 flex items-center justify-between">
            <div className="space-y-2">
              <Skeleton className="w-16 h-3" />
              <Skeleton className="w-12 h-6" />
            </div>
            <Skeleton className="w-10 h-10 rounded-xl" />
          </div>
        ))}
      </div>

      {/* Grid of tables skeleton */}
      <div className="bg-white p-8 rounded-3xl border border-stone-200">
        <div className="flex justify-between items-center mb-6">
          <Skeleton className="w-48 h-6" />
          <div className="flex gap-2">
            <Skeleton className="w-24 h-8 rounded-xl" />
            <Skeleton className="w-24 h-8 rounded-xl" />
          </div>
        </div>
        <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-5 gap-4">
          {[1, 2, 3, 4, 5, 6, 7, 8, 9, 10].map((i) => (
            <div key={i} className="h-32 rounded-2xl border border-stone-200 p-4 flex flex-col justify-between">
              <div className="space-y-2">
                <div className="flex justify-between">
                  <Skeleton className="w-12 h-5" />
                  <Skeleton className="w-10 h-4 rounded-full" />
                </div>
                <Skeleton className="w-20 h-3" />
                <Skeleton className="w-16 h-4" />
              </div>
              <Skeleton className="w-full h-6 rounded-lg" />
            </div>
          ))}
        </div>
      </div>
    </div>
  );
};
