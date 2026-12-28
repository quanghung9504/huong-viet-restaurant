import React, { useState, useMemo } from 'react';
import {
  Search,
  Filter,
  Eye,
  Plus,
  ArrowUpDown,
  ChevronLeft,
  ChevronRight,
  Boxes,
  Building2,
  FileDown,
} from 'lucide-react';
import { Ingredient } from '../../types';

interface IngredientListTabProps {
  ingredients: Ingredient[];
  loading: boolean;
  onSelectIngredient: (ing: Ingredient) => void;
  branchName?: string;
  canManage?: boolean;
}

export const IngredientListTab: React.FC<IngredientListTabProps> = ({
  ingredients,
  loading,
  onSelectIngredient,
  branchName = 'Chi nhánh Quận 1',
  canManage = false,
}) => {
  const [searchQuery, setSearchQuery] = useState('');
  const [statusFilter, setStatusFilter] = useState<'ALL' | 'SAFE' | 'LOW' | 'OUT'>('ALL');
  const [unitFilter, setUnitFilter] = useState<string>('ALL');
  const [currentPage, setCurrentPage] = useState(1);
  const [pageSize, setPageSize] = useState(15);

  // Extract unique units for filter
  const allUnits = useMemo(() => {
    const set = new Set<string>();
    ingredients.forEach((i) => {
      if (i.unit) set.add(i.unit);
    });
    return Array.from(set).sort();
  }, [ingredients]);

  // Infer ingredient group/category cleanly from name keywords
  const getIngredientGroup = (name: string): string => {
    const lower = name.toLowerCase();
    if (lower.includes('thịt') || lower.includes('bò') || lower.includes('heo') || lower.includes('gà') || lower.includes('vịt')) {
      return 'Thịt & Gia cầm';
    }
    if (lower.includes('tôm') || lower.includes('cá') || lower.includes('mực') || lower.includes('hải sản') || lower.includes('cua')) {
      return 'Thủy hải sản';
    }
    if (lower.includes('rau') || lower.includes('củ') || lower.includes('nấm') || lower.includes('hành') || lower.includes('tỏi') || lower.includes('ớt') || lower.includes('chanh')) {
      return 'Rau củ & Gia vị tươi';
    }
    if (lower.includes('nước mắm') || lower.includes('dầu') || lower.includes('tiêu') || lower.includes('đường') || lower.includes('muối') || lower.includes('sốt') || lower.includes('hạt nêm')) {
      return 'Gia vị & Đóng chai';
    }
    if (lower.includes('gạo') || lower.includes('bột') || lower.includes('bún') || lower.includes('phở') || lower.includes('miến')) {
      return 'Lương thực & Tinh bột';
    }
    return 'Nguyên liệu khác';
  };

  // Filtered ingredients
  const filteredIngredients = useMemo(() => {
    return ingredients.filter((ing) => {
      // Search
      if (searchQuery.trim()) {
        const q = searchQuery.toLowerCase().trim();
        const matchCode = ing.code?.toLowerCase().includes(q);
        const matchName = ing.name?.toLowerCase().includes(q);
        if (!matchCode && !matchName) return false;
      }

      // Status
      const stock = Number(ing.currentStock);
      const min = Number(ing.minStockAlert);
      if (statusFilter === 'OUT' && stock > 0) return false;
      if (statusFilter === 'LOW' && (stock <= 0 || stock > min)) return false;
      if (statusFilter === 'SAFE' && stock <= min) return false;

      // Unit
      if (unitFilter !== 'ALL' && ing.unit !== unitFilter) return false;

      return true;
    });
  }, [ingredients, searchQuery, statusFilter, unitFilter]);

  // Quick counts per status
  const statusCounts = useMemo(() => {
    let safe = 0;
    let low = 0;
    let out = 0;
    ingredients.forEach((ing) => {
      const stock = Number(ing.currentStock);
      const min = Number(ing.minStockAlert);
      if (stock <= 0) out += 1;
      else if (stock <= min) low += 1;
      else safe += 1;
    });
    return { total: ingredients.length, safe, low, out };
  }, [ingredients]);

  // Pagination calculation
  const totalItems = filteredIngredients.length;
  const totalPages = Math.ceil(totalItems / pageSize) || 1;
  const paginatedIngredients = useMemo(() => {
    const start = (currentPage - 1) * pageSize;
    return filteredIngredients.slice(start, start + pageSize);
  }, [filteredIngredients, currentPage, pageSize]);

  const handlePageChange = (page: number) => {
    if (page >= 1 && page <= totalPages) {
      setCurrentPage(page);
    }
  };

  return (
    <div className="space-y-4">
      {/* Quick Status Pills */}
      <div className="flex flex-wrap items-center gap-2">
        {[
          { key: 'ALL' as const, label: `Tất cả (${statusCounts.total})`, activeClass: 'bg-[#263B35] text-white border-[#263B35]' },
          { key: 'SAFE' as const, label: `An toàn (${statusCounts.safe})`, activeClass: 'bg-emerald-600 text-white border-emerald-600' },
          { key: 'LOW' as const, label: `Sắp hết (${statusCounts.low})`, activeClass: 'bg-amber-600 text-white border-amber-600' },
          { key: 'OUT' as const, label: `Hết hàng (${statusCounts.out})`, activeClass: 'bg-red-600 text-white border-red-600' },
        ].map((pill) => (
          <button
            key={pill.key}
            type="button"
            onClick={() => {
              setStatusFilter(pill.key);
              setCurrentPage(1);
            }}
            className={`px-3.5 py-1.5 rounded-md text-xs font-semibold border transition-colors cursor-pointer ${
              statusFilter === pill.key
                ? pill.activeClass
                : 'bg-white text-[#292929] border-[#E5E5E5] hover:bg-[#F7F7F7]'
            }`}
          >
            {pill.label}
          </button>
        ))}
      </div>

      {/* 1. Filter Bar & Search */}
      <div className="bg-[#FFFFFF] p-4 rounded-lg border border-[#E5E5E5] shadow-sm flex flex-col md:flex-row md:items-center justify-between gap-3">
        {/* Search Input */}
        <div className="relative flex-1 max-w-md">
          <Search className="w-4 h-4 text-[#777777] absolute left-3 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            placeholder="Tìm theo mã hoặc tên nguyên liệu..."
            value={searchQuery}
            onChange={(e) => {
              setSearchQuery(e.target.value);
              setCurrentPage(1);
            }}
            className="w-full h-10 pl-9 pr-3 text-sm bg-[#F5F5F5] border border-[#E5E5E5] rounded focus:bg-[#FFFFFF] focus:outline-none focus:border-[#8F2635] text-[#292929] placeholder-[#777777]"
          />
        </div>

        {/* Filters Group */}
        <div className="flex flex-wrap items-center gap-2.5">
          {/* Status Filter */}
          <div className="flex items-center gap-1.5 text-sm text-[#777777]">
            <Filter className="w-4 h-4" />
            <span>Trạng thái:</span>
          </div>
          <select
            value={statusFilter}
            onChange={(e) => {
              setStatusFilter(e.target.value as any);
              setCurrentPage(1);
            }}
            className="h-10 px-3 text-sm bg-[#F5F5F5] border border-[#E5E5E5] rounded text-[#292929] focus:outline-none focus:border-[#8F2635] cursor-pointer"
          >
            <option value="ALL">Tất cả ({ingredients.length})</option>
            <option value="SAFE">Tồn an toàn</option>
            <option value="LOW">Sắp hết hàng</option>
            <option value="OUT">Hết hàng (0)</option>
          </select>

          {/* Unit Filter */}
          <select
            value={unitFilter}
            onChange={(e) => {
              setUnitFilter(e.target.value);
              setCurrentPage(1);
            }}
            className="h-10 px-3 text-sm bg-[#F5F5F5] border border-[#E5E5E5] rounded text-[#292929] focus:outline-none focus:border-[#8F2635] cursor-pointer"
          >
            <option value="ALL">Đơn vị: Tất cả</option>
            {allUnits.map((u) => (
              <option key={u} value={u}>
                {u}
              </option>
            ))}
          </select>

          {/* Page size selector */}
          <select
            value={pageSize}
            onChange={(e) => {
              setPageSize(Number(e.target.value));
              setCurrentPage(1);
            }}
            className="h-10 px-3 text-sm bg-[#F5F5F5] border border-[#E5E5E5] rounded text-[#292929] focus:outline-none focus:border-[#8F2635] cursor-pointer"
          >
            <option value="15">15 dòng/trang</option>
            <option value="30">30 dòng/trang</option>
            <option value="50">50 dòng/trang</option>
          </select>
        </div>
      </div>

      {/* 2. Main Ingredients Table */}
      <div className="bg-[#FFFFFF] rounded-xl border border-[#E5E5E5] shadow-sm overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-left text-sm border-collapse hv-table">
            <thead className="hv-table-head">
              <tr>
                <th className="py-3 px-3.5 w-14 text-center">STT</th>
                <th className="py-3 px-3.5">Mã NL</th>
                <th className="py-3 px-3.5">Tên nguyên liệu</th>
                <th className="py-3 px-3.5">Phân nhóm</th>
                <th className="py-3 px-3.5 text-center">Đơn vị</th>
                <th className="py-3 px-3.5 text-right">Tồn hiện tại</th>
                <th className="py-2.5 px-3 text-right">Ngưỡng tối thiểu</th>
                <th className="py-2.5 px-3 text-right">Đơn giá vốn</th>
                <th className="py-2.5 px-3">Chi nhánh</th>
                <th className="py-2.5 px-3 text-center">Trạng thái</th>
                <th className="py-2.5 px-3 text-right">Thao tác</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#E5E5E5]">
              {loading ? (
                <tr>
                  <td colSpan={11} className="py-12 text-center text-[#777777]">
                    <div className="inline-block w-6 h-6 border-2 border-[#8F2635] border-t-transparent rounded-full animate-spin mb-2" />
                    <p className="text-xs">Đang tải danh sách 376 nguyên liệu từ cơ sở dữ liệu...</p>
                  </td>
                </tr>
              ) : paginatedIngredients.length === 0 ? (
                <tr>
                  <td colSpan={11} className="py-12 text-center text-[#777777]">
                    <Boxes className="w-8 h-8 text-[#E5E5E5] mx-auto mb-2" />
                    <p className="font-medium text-[#292929]">Không tìm thấy nguyên liệu phù hợp</p>
                    <p className="text-xs mt-1">Vui lòng điều chỉnh lại từ khóa tìm kiếm hoặc bộ lọc trạng thái.</p>
                  </td>
                </tr>
              ) : (
                paginatedIngredients.map((ing, idx) => {
                  const stock = Number(ing.currentStock);
                  const min = Number(ing.minStockAlert);
                  const isZero = stock <= 0;
                  const isLow = stock > 0 && stock <= min;
                  const itemIndex = (currentPage - 1) * pageSize + idx + 1;
                  const group = getIngredientGroup(ing.name);

                  return (
                    <tr key={ing.id} className="hover:bg-[#F5F5F5] transition-colors">
                      <td className="py-2.5 px-3 text-center font-mono text-xs text-[#777777]">
                        {itemIndex}
                      </td>
                      <td className="py-2.5 px-3 font-mono font-semibold text-[#292929]">
                        {ing.code}
                      </td>
                      <td className="py-2.5 px-3 font-semibold text-[#292929]">
                        {ing.name}
                      </td>
                      <td className="py-2.5 px-3 text-xs text-[#777777]">
                        {group}
                      </td>
                      <td className="py-2.5 px-3 text-center font-medium text-[#292929]">
                        {ing.unit}
                      </td>
                      <td className="py-2.5 px-3 text-right font-mono font-bold">
                        <span
                          className={
                            isZero
                              ? 'text-[#B91C1C]'
                              : isLow
                              ? 'text-[#D97706]'
                              : 'text-[#292929]'
                          }
                        >
                          {stock.toLocaleString('vi-VN')}
                        </span>
                      </td>
                      <td className="py-2.5 px-3 text-right font-mono text-[#777777]">
                        {min.toLocaleString('vi-VN')}
                      </td>
                      <td className="py-2.5 px-3 text-right font-mono text-[#292929]">
                        {Number(ing.costPrice || 0).toLocaleString('vi-VN')}đ
                      </td>
                      <td className="py-2.5 px-3 text-xs text-[#777777]">
                        <span className="inline-flex items-center gap-1">
                          <Building2 className="w-3 h-3 text-[#777777]" />
                          {branchName}
                        </span>
                      </td>
                      <td className="py-2.5 px-3 text-center">
                        {isZero ? (
                          <span className="inline-block px-2 py-0.5 rounded text-[11px] font-semibold bg-red-50 text-red-700 border border-red-200">
                            Hết hàng
                          </span>
                        ) : isLow ? (
                          <span className="inline-block px-2 py-0.5 rounded text-[11px] font-semibold bg-amber-50 text-amber-800 border border-amber-200">
                            Sắp hết
                          </span>
                        ) : (
                          <span className="inline-block px-2 py-0.5 rounded text-[11px] font-semibold bg-emerald-50 text-emerald-800 border border-emerald-200">
                            An toàn
                          </span>
                        )}
                      </td>
                      <td className="py-2.5 px-3 text-right">
                        <button
                          onClick={() => onSelectIngredient(ing)}
                          className="btn-rms-secondary py-1 px-2.5 text-[#8F2635] rounded text-xs font-semibold inline-flex items-center gap-1 cursor-pointer"
                        >
                          <Eye className="w-3.5 h-3.5" />
                          <span>Chi tiết</span>
                        </button>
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
            Hiển thị <strong>{Math.min(filteredIngredients.length, (currentPage - 1) * pageSize + 1)}</strong> –{' '}
            <strong>{Math.min(filteredIngredients.length, currentPage * pageSize)}</strong> trong tổng số{' '}
            <strong>{filteredIngredients.length}</strong> nguyên liệu ({ingredients.length} toàn danh mục)
          </div>

          <div className="flex items-center gap-1.5">
            <button
              onClick={() => handlePageChange(currentPage - 1)}
              disabled={currentPage <= 1}
              className="p-1.5 border border-[#E5E5E5] rounded hover:bg-[#F5F5F5] disabled:opacity-40 disabled:cursor-not-allowed cursor-pointer text-[#292929]"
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
              className="p-1.5 border border-[#E5E5E5] rounded hover:bg-[#F5F5F5] disabled:opacity-40 disabled:cursor-not-allowed cursor-pointer text-[#292929]"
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
