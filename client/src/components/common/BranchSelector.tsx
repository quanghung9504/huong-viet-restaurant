import React from 'react';
import { Building2 } from 'lucide-react';

interface BranchOption {
  id: string;
  name: string;
  code?: string;
}

interface BranchSelectorProps {
  branches: BranchOption[];
  value: string;
  onChange: (branchId: string) => void;
  includeAll?: boolean;
  allLabel?: string;
  disabled?: boolean;
  className?: string;
}

export const BranchSelector: React.FC<BranchSelectorProps> = ({
  branches,
  value,
  onChange,
  includeAll = true,
  allLabel = 'Tất cả chi nhánh',
  disabled = false,
  className = '',
}) => (
  <div className={`relative inline-flex items-center ${className}`}>
    <Building2 className="w-4 h-4 text-[#8F2635] absolute left-3 pointer-events-none" />
    <select
      value={value}
      disabled={disabled}
      onChange={(e) => onChange(e.target.value)}
      aria-label="Chọn chi nhánh"
      className="h-10 pl-9 pr-8 rounded-md border border-[#E5E7EB] bg-white text-sm text-[#263238] font-medium focus:outline-none focus:border-[#8F2635] disabled:bg-[#F7F7F7] disabled:text-[#6B7280]"
    >
      {includeAll && <option value="">{allLabel}</option>}
      {branches.map((b) => (
        <option key={b.id} value={b.id}>
          {b.name}
        </option>
      ))}
    </select>
  </div>
);
