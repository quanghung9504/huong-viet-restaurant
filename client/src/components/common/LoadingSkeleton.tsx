import React from 'react';

interface SkeletonProps {
  className?: string;
}

export const Skeleton: React.FC<SkeletonProps> = ({ className = '' }) => {
  return (
    <div className={`animate-shimmer rounded-md ${className}`} />
  );
};

export const LoadingSkeleton: React.FC<{ rows?: number }> = ({ rows = 5 }) => {
  return (
    <div className="space-y-3 py-2">
      {Array.from({ length: rows }).map((_, idx) => (
        <div
          key={idx}
          className="bg-white rounded-lg border border-[#E5E7EB] p-3.5 flex items-center justify-between gap-4"
        >
          <div className="space-y-2 flex-1">
            <Skeleton className="h-4 w-1/3" />
            <Skeleton className="h-3 w-2/3" />
          </div>
          <Skeleton className="h-8 w-20 rounded-md" />
        </div>
      ))}
    </div>
  );
};

export const TableMapSkeleton: React.FC = () => {
  return (
    <div className="space-y-4">
      <div className="grid grid-cols-2 sm:grid-cols-4 gap-4">
        {[1, 2, 3, 4].map((i) => (
          <div key={i} className="bg-white p-4 rounded-lg border border-[#E5E5E5] flex items-center justify-between">
            <div className="space-y-2">
              <Skeleton className="w-16 h-3" />
              <Skeleton className="w-12 h-6" />
            </div>
            <Skeleton className="w-10 h-10 rounded-lg" />
          </div>
        ))}
      </div>

      <div className="bg-white p-6 rounded-lg border border-[#E5E5E5]">
        <div className="flex justify-between items-center mb-5">
          <Skeleton className="w-48 h-6" />
          <div className="flex gap-2">
            <Skeleton className="w-24 h-8 rounded-md" />
            <Skeleton className="w-24 h-8 rounded-md" />
          </div>
        </div>
        <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-5 gap-4">
          {[1, 2, 3, 4, 5, 6, 7, 8, 9, 10].map((i) => (
            <div key={i} className="h-32 rounded-lg border border-[#E5E5E5] p-4 flex flex-col justify-between">
              <div className="space-y-2">
                <div className="flex justify-between">
                  <Skeleton className="w-12 h-5" />
                  <Skeleton className="w-10 h-4 rounded-full" />
                </div>
                <Skeleton className="w-20 h-3" />
                <Skeleton className="w-16 h-4" />
              </div>
              <Skeleton className="w-full h-6 rounded-md" />
            </div>
          ))}
        </div>
      </div>
    </div>
  );
};
