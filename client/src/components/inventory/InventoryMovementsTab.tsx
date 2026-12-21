import React, { useState, useMemo } from 'react';
import {
  Search,
  Filter,
  ArrowDownRight,
  ArrowUpRight,
  RefreshCw,
  Building2,
  Calendar,
  FileText,
  ChevronLeft,
  ChevronRight,
} from 'lucide-react';
import { InventoryMovement, Ingredient } from '../../types';

interface InventoryMovementsTabProps {
  movements: InventoryMovement[];
  ingredients: Ingredient[];
  loading: boolean;
  branchName?: string;
  onRefresh: () => void;
}

export const InventoryMovementsTab: React.FC<InventoryMovementsTabProps> = ({
  movements,
  ingredients,
  loading,
  branchName = 'Chi nhánh Quận 1',
  onRefresh,
}) => {
  const [searchQuery, setSearchQuery] = useState('');
  const [typeFilter, setTypeFilter] = useState<string>('ALL');
  const [selectedIngFilter, setSelectedIngFilter] = useState<string>('ALL');
  const [currentPage, setCurrentPage] = useState(1);
  const [pageSize, setPageSize] = useState(15);

  // Filtered movements
  const filteredMovements = useMemo(() => {
    return movements.filter((m) => {
      // Type filter
      if (typeFilter !== 'ALL' && m.type !== typeFilter) return false;

      // Ingredient filter
      if (selectedIngFilter !== 'ALL' && m.ingredientId !== selectedIngFilter) return false;

      // Search query
      if (searchQuery.trim()) {
        const q = searchQuery.toLowerCase().trim();
        const matchName = m.ingredient?.name.toLowerCase().includes(q);
        const matchCode = m.ingredient?.code.toLowerCase().includes(q);
        const matchReason = m.reason?.toLowerCase().includes(q);
        if (!matchName && !matchCode && !matchReason) return false;
      }

      return true;
    });
  }, [movements, typeFilter, selectedIngFilter, searchQuery]);

  // Pagination
  const totalItems = filteredMovements.length;
  const totalPages = Math.ceil(totalItems / pageSize) || 1;
  const paginatedMovements = useMemo(() => {
    const start = (currentPage - 1) * pageSize;
    return filteredMovements.slice(start, start + pageSize);
  }, [filteredMovements, currentPage, pageSize]);

  const handlePageChange = (p: number) => {
    if (p >= 1 && p <= totalPages) {
      setCurrentPage(p);
    }
  };

  return (
    <div className="space-y-4">
      {/* 1. Filter Toolbar */}
      <div className="bg-[#FFFFFF] p-4 rounded border border-[#E5E5E5] shadow-xs flex flex-col md:flex-row md:items-center justify-between gap-3">
        <div className="flex items-center gap-2 flex-1 max-w-md">
          <div className="relative w-full">
            <Search className="w-4 h-4 text-[#777777] absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              placeholder="Tìm theo tên nguyên liệu, mã hoặc lý do..."
              value={searchQuery}
              onChange={(e) => {
                setSearchQuery(e.target.value);
                setCurrentPage(1);
              }}
              className="w-full pl-9 pr-3 py-1.5 text-[13px] bg-[#F7F7F7] border border-[#E5E5E5] rounded focus:bg-[#FFFFFF] focus:outline-none focus:border-[#8F2635] text-[#292929] placeholder-[#777777]"
            />
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {/* Movement Type Filter */}
          <div className="flex items-center gap-1.5 text-xs text-[#777777]">
            <Filter className="w-3.5 h-3.5" />
            <span>Phân loại:</span>
          </div>
          <select
            value={typeFilter}
            onChange={(e) => {
              setTypeFilter(e.target.value);
              setCurrentPage(1);
            }}
            className="py-1 px-2.5 text-[13px] bg-[#F7F7F7] border border-[#E5E5E5] rounded text-[#292929] focus:outline-none focus:border-[#8F2635] cursor-pointer"
          >
            <option value="ALL">Tất cả ({movements.length})</option>
            <option value="IMPORT">Nhập kho</option>
            <option value="EXPORT_RECIPE">Xuất bếp chế biến</option>
            <option value="EXPORT_SPOILAGE">Xuất hủy / Hao hụt</option>
            <option value="ADJUSTMENT">Cân chỉnh kiểm kê</option>
          </select>

          {/* Ingredient dropdown filter */}
          <select
            value={selectedIngFilter}
            onChange={(e) => {
              setSelectedIngFilter(e.target.value);
              setCurrentPage(1);
            }}
            className="py-1 px-2.5 text-[13px] bg-[#F7F7F7] border border-[#E5E5E5] rounded text-[#292929] focus:outline-none focus:border-[#8F2635] max-w-[180px] truncate cursor-pointer"
          >
            <option value="ALL">Lọc theo nguyên liệu</option>
            {ingredients.map((ing) => (
              <option key={ing.id} value={ing.id}>
                {ing.name}
              </option>
            ))}
          </select>

          {/* Refresh button */}
          <button
            onClick={onRefresh}
            className="p-2 border border-[#E5E5E5] bg-[#FFFFFF] hover:bg-[#F7F7F7] text-[#292929] rounded transition-colors cursor-pointer"
            title="Làm mới sổ thẻ kho"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />
          </button>
        </div>
      </div>

      {/* 2. Movements Table */}
      <div className="bg-[#FFFFFF] rounded border border-[#E5E5E5] shadow-xs overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-left text-[13px] border-collapse">
            <thead className="bg-[#F7F7F7] text-[#777777] font-semibold border-b border-[#E5E5E5]">
              <tr>
                <th className="py-2.5 px-3">Thời gian ghi sổ</th>
                <th className="py-2.5 px-3">Mã NL</th>
                <th className="py-2.5 px-3">Tên nguyên liệu</th>
                <th className="py-2.5 px-3 text-center">Phân loại GD</th>
                <th className="py-2.5 px-3 text-right">Số lượng biến động</th>
                <th className="py-2.5 px-3 text-right">Tồn trước</th>
                <th className="py-2.5 px-3 text-right">Tồn sau GD</th>
                <th className="py-2.5 px-3">Kho / Chi nhánh</th>
                <th className="py-2.5 px-3">Nguồn giao dịch / Diễn giải</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#E5E5E5]">
              {loading ? (
                <tr>
                  <td colSpan={9} className="py-12 text-center text-[#777777]">
                    <div className="inline-block w-6 h-6 border-2 border-[#8F2635] border-t-transparent rounded-full animate-spin mb-2" />
                    <p className="text-xs">Đang tải dữ liệu thẻ kho (720 bản ghi)...</p>
                  </td>
                </tr>
              ) : paginatedMovements.length === 0 ? (
                <tr>
                  <td colSpan={9} className="py-12 text-center text-[#777777]">
                    <FileText className="w-8 h-8 text-[#E5E5E5] mx-auto mb-2" />
                    <p className="font-medium text-[#292929]">Không có giao dịch thẻ kho phù hợp</p>
                    <p className="text-xs mt-1">Vui lòng điều chỉnh lại bộ lọc phân loại hoặc từ khóa tìm kiếm.</p>
                  </td>
                </tr>
              ) : (
                paginatedMovements.map((mov) => {
                  const qty = Number(mov.quantity);
                  const balAfter = Number(mov.balanceAfter);
                  const balBefore = Number((balAfter - qty).toFixed(2));
                  const isImport = mov.type === 'IMPORT';
                  const isSpoilage = mov.type === 'EXPORT_SPOILAGE';
                  const isAdjustment = mov.type === 'ADJUSTMENT';

                  return (
                    <tr key={mov.id} className="hover:bg-[#F7F7F7] transition-colors">
                      <td className="py-2.5 px-3 text-xs text-[#777777]">
                        {new Date(mov.createdAt).toLocaleString('vi-VN')}
                      </td>
                      <td className="py-2.5 px-3 font-mono font-medium text-[#8F2635]">
                        {mov.ingredient?.code || 'ING-XXX'}
                      </td>
                      <td className="py-2.5 px-3 font-semibold text-[#292929]">
                        {mov.ingredient?.name || 'Nguyên liệu'}
                      </td>
                      <td className="py-2.5 px-3 text-center">
                        <span
                          className={`inline-block px-1.5 py-0.2 rounded text-[10px] font-semibold border ${
                            isImport
                              ? 'bg-[#27834A]/10 text-[#27834A] border-[#27834A]/30'
                              : isSpoilage
                              ? 'bg-[#C73535]/10 text-[#C73535] border-[#C73535]/30'
                              : isAdjustment
                              ? 'bg-[#D69A24]/10 text-[#D69A24] border-[#D69A24]/30'
                              : 'bg-[#777777]/10 text-[#777777] border-[#777777]/30'
                          }`}
                        >
                          {isImport
                            ? 'Nhập kho'
                            : isSpoilage
                            ? 'Hao hụt'
                            : isAdjustment
                            ? 'Kiểm kê'
                            : 'Xuất bếp'}
                        </span>
                      </td>
                      <td className="py-2.5 px-3 text-right font-mono font-bold">
                        <span className={qty > 0 ? 'text-[#27834A]' : 'text-[#C73535]'}>
                          {qty > 0 ? `+${qty}` : `${qty}`} {mov.ingredient?.unit}
                        </span>
                      </td>
                      <td className="py-2.5 px-3 text-right font-mono text-[#777777]">
                        {balBefore.toLocaleString('vi-VN')}
                      </td>
                      <td className="py-2.5 px-3 text-right font-mono font-bold text-[#292929]">
                        {balAfter.toLocaleString('vi-VN')}
                      </td>
                      <td className="py-2.5 px-3 text-xs text-[#777777]">
                        <span className="inline-flex items-center gap-1">
                          <Building2 className="w-3 h-3 text-[#777777]" />
                          {branchName}
                        </span>
                      </td>
                      <td className="py-2.5 px-3 text-xs text-[#777777] max-w-sm truncate" title={mov.reason || ''}>
                        {mov.reason || 'Biến động định mức'}
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>

        {/* 3. Pagination Footer */}
        <div className="p-3 border-t border-[#E5E5E5] bg-[#FFFFFF] flex flex-col sm:flex-row items-center justify-between gap-3 text-xs text-[#777777]">
          <div>
            Hiển thị <strong>{Math.min(filteredMovements.length, (currentPage - 1) * pageSize + 1)}</strong> –{' '}
            <strong>{Math.min(filteredMovements.length, currentPage * pageSize)}</strong> trong tổng số{' '}
            <strong>{filteredMovements.length}</strong> giao dịch
          </div>

          <div className="flex items-center gap-1.5">
            <button
              onClick={() => handlePageChange(currentPage - 1)}
              disabled={currentPage <= 1}
              className="p-1.5 border border-[#E5E5E5] rounded hover:bg-[#F7F7F7] disabled:opacity-40 disabled:cursor-not-allowed cursor-pointer text-[#292929]"
              title="Trang trước"
            >
              <ChevronLeft className="w-4 h-4" />
            </button>

            <span className="px-2 font-medium text-[#292929]">
              Trang {currentPage} / {totalPages}
            </span>

            <button
              onClick={() => handlePageChange(currentPage + 1)}
              disabled={currentPage >= totalPages}
              className="p-1.5 border border-[#E5E5E5] rounded hover:bg-[#F7F7F7] disabled:opacity-40 disabled:cursor-not-allowed cursor-pointer text-[#292929]"
              title="Trang sau"
            >
              <ChevronRight className="w-4 h-4" />
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};
