import React, { useState, useMemo } from 'react';
import {
  Search,
  Filter,
  Plus,
  ArrowUpRight,
  AlertTriangle,
  Building2,
  Calendar,
  CheckCircle2,
  AlertCircle,
  FileText,
} from 'lucide-react';
import { Ingredient, InventoryMovement } from '../../types';

interface StockExportTabProps {
  ingredients: Ingredient[];
  movements: InventoryMovement[];
  onExecuteExport: (data: {
    ingredientId: string;
    type: 'EXPORT_RECIPE' | 'EXPORT_SPOILAGE' | 'ADJUSTMENT';
    quantity: number;
    reason: string;
  }) => Promise<void>;
  loading: boolean;
  branchName?: string;
}

export const StockExportTab: React.FC<StockExportTabProps> = ({
  ingredients,
  movements,
  onExecuteExport,
  loading,
  branchName = 'Chi nhánh Quận 1',
}) => {
  const [modalOpen, setModalOpen] = useState(false);
  const [searchQuery, setSearchQuery] = useState('');
  const [typeFilter, setTypeFilter] = useState<string>('ALL');

  // Form states
  const [selectedIngId, setSelectedIngId] = useState(ingredients[0]?.id || '');
  const [exportType, setExportType] = useState<'EXPORT_SPOILAGE' | 'EXPORT_RECIPE'>('EXPORT_SPOILAGE');
  const [exportQty, setExportQty] = useState<number>(1);
  const [exportReason, setExportReason] = useState('Xuất hủy hàng cận date / dập nát khi sơ chế');
  const [formError, setFormError] = useState<string | null>(null);
  const [isSubmitting, setIsSubmitting] = useState(false);

  // Filter export movements from ledger
  const exportMovements = useMemo(() => {
    return movements.filter((m) => {
      const isExport = m.type === 'EXPORT_RECIPE' || m.type === 'EXPORT_SPOILAGE';
      if (!isExport) return false;

      if (typeFilter !== 'ALL' && m.type !== typeFilter) return false;

      if (searchQuery.trim()) {
        const q = searchQuery.toLowerCase().trim();
        const matchName = m.ingredient?.name.toLowerCase().includes(q);
        const matchCode = m.ingredient?.code.toLowerCase().includes(q);
        const matchReason = m.reason?.toLowerCase().includes(q);
        if (!matchName && !matchCode && !matchReason) return false;
      }
      return true;
    });
  }, [movements, typeFilter, searchQuery]);

  // Selected ingredient object for availability check
  const selectedIng = useMemo(() => {
    return ingredients.find((i) => i.id === selectedIngId) || ingredients[0];
  }, [ingredients, selectedIngId]);

  const handleOpenModal = (defaultIng?: Ingredient) => {
    if (defaultIng) {
      setSelectedIngId(defaultIng.id);
    } else if (ingredients.length > 0 && !selectedIngId) {
      setSelectedIngId(ingredients[0].id);
    }
    setExportQty(1);
    setFormError(null);
    setModalOpen(true);
  };

  const handleSubmitExport = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedIng) {
      setFormError('Vui lòng chọn nguyên liệu cần xuất kho.');
      return;
    }

    const availableStock = Number(selectedIng.currentStock);
    if (exportQty <= 0) {
      setFormError('Số lượng xuất kho phải lớn hơn 0.');
      return;
    }
    // Strict business rule: Cannot export more than available stock
    if (exportQty > availableStock) {
      setFormError(
        `Không thể xuất kho: Số lượng xuất (${exportQty} ${selectedIng.unit}) vượt quá số lượng tồn kho khả dụng hiện có (${availableStock} ${selectedIng.unit})!`
      );
      return;
    }

    try {
      setIsSubmitting(true);
      setFormError(null);
      await onExecuteExport({
        ingredientId: selectedIng.id,
        type: exportType,
        quantity: exportQty,
        reason: `${exportReason.trim()} [${branchName}]`,
      });
      setModalOpen(false);
    } catch (err: any) {
      setFormError(err.message || 'Lỗi khi tạo phiếu xuất kho');
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <div className="space-y-4">
      {/* 1. Header Toolbar */}
      <div className="bg-[#FFFFFF] p-4 rounded border border-[#E5E5E5] shadow-xs flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div className="flex items-center gap-2 flex-1 max-w-md">
          <div className="relative w-full">
            <Search className="w-4 h-4 text-[#777777] absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              placeholder="Tìm theo mã NL, tên hoặc lý do xuất kho..."
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              className="w-full pl-9 pr-3 py-1.5 text-[13px] bg-[#F7F7F7] border border-[#E5E5E5] rounded focus:bg-[#FFFFFF] focus:outline-none focus:border-[#8F2635] text-[#292929] placeholder-[#777777]"
            />
          </div>
        </div>

        <div className="flex items-center gap-2">
          <div className="flex items-center gap-1.5 text-xs text-[#777777]">
            <Filter className="w-3.5 h-3.5" />
            <span>Phân loại xuất:</span>
          </div>
          <select
            value={typeFilter}
            onChange={(e) => setTypeFilter(e.target.value)}
            className="py-1 px-2.5 text-[13px] bg-[#F7F7F7] border border-[#E5E5E5] rounded text-[#292929] focus:outline-none focus:border-[#8F2635] cursor-pointer"
          >
            <option value="ALL">Tất cả ({exportMovements.length})</option>
            <option value="EXPORT_RECIPE">Xuất chế biến bếp</option>
            <option value="EXPORT_SPOILAGE">Xuất hủy hàng hỏng / Hết hạn</option>
          </select>

          <button
            onClick={() => handleOpenModal()}
            className="px-3.5 py-1.5 bg-[#8F2635] hover:bg-[#78202C] text-[#FFFFFF] rounded text-xs font-semibold shadow-xs transition-colors flex items-center gap-1.5 cursor-pointer ml-2"
          >
            <Plus className="w-3.5 h-3.5" />
            <span>Lập phiếu xuất kho</span>
          </button>
        </div>
      </div>

      {/* 2. Export Ledger Table */}
      <div className="bg-[#FFFFFF] rounded border border-[#E5E5E5] shadow-xs overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-left text-[13px] border-collapse">
            <thead className="bg-[#F7F7F7] text-[#777777] font-semibold border-b border-[#E5E5E5]">
              <tr>
                <th className="py-2.5 px-3">Thời gian</th>
                <th className="py-2.5 px-3">Mã NL</th>
                <th className="py-2.5 px-3">Tên nguyên liệu</th>
                <th className="py-2.5 px-3 text-center">Phân loại xuất</th>
                <th className="py-2.5 px-3 text-right">Số lượng xuất</th>
                <th className="py-2.5 px-3 text-right">Tồn sau xuất</th>
                <th className="py-2.5 px-3">Kho xuất</th>
                <th className="py-2.5 px-3">Lý do / Mã liên kết</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#E5E5E5]">
              {exportMovements.length === 0 ? (
                <tr>
                  <td colSpan={8} className="py-12 text-center text-[#777777]">
                    <FileText className="w-8 h-8 text-[#E5E5E5] mx-auto mb-2" />
                    <p className="font-medium text-[#292929]">Chưa có giao dịch xuất kho nào</p>
                    <p className="text-xs mt-1">Chưa có giao dịch xuất kho nào được ghi nhận.</p>
                  </td>
                </tr>
              ) : (
                exportMovements.map((m) => {
                  const isSpoilage = m.type === 'EXPORT_SPOILAGE';
                  return (
                    <tr key={m.id} className="hover:bg-[#F7F7F7] transition-colors">
                      <td className="py-2.5 px-3 text-xs text-[#777777]">
                        {new Date(m.createdAt).toLocaleString('vi-VN')}
                      </td>
                      <td className="py-2.5 px-3 font-mono font-medium text-[#8F2635]">
                        {m.ingredient?.code}
                      </td>
                      <td className="py-2.5 px-3 font-semibold text-[#292929]">
                        {m.ingredient?.name}
                      </td>
                      <td className="py-2.5 px-3 text-center">
                        {isSpoilage ? (
                          <span className="inline-block px-2 py-0.5 rounded text-[11px] font-semibold bg-[#C73535]/10 text-[#C73535] border border-[#C73535]/30">
                            Xuất hủy hỏng
                          </span>
                        ) : (
                          <span className="inline-block px-2 py-0.5 rounded text-[11px] font-semibold bg-[#2563eb]/10 text-[#2563eb] border border-[#2563eb]/30">
                            Xuất chế biến
                          </span>
                        )}
                      </td>
                      <td className="py-2.5 px-3 text-right font-mono font-bold text-[#C73535]">
                        {Number(m.quantity)} {m.ingredient?.unit}
                      </td>
                      <td className="py-2.5 px-3 text-right font-mono font-medium text-[#292929]">
                        {Number(m.balanceAfter).toLocaleString('vi-VN')} {m.ingredient?.unit}
                      </td>
                      <td className="py-2.5 px-3 text-xs text-[#777777]">
                        <span className="inline-flex items-center gap-1">
                          <Building2 className="w-3 h-3 text-[#777777]" />
                          {branchName}
                        </span>
                      </td>
                      <td className="py-2.5 px-3 text-xs text-[#777777] max-w-sm truncate" title={m.reason || ''}>
                        {m.reason || 'Xuất kho định mức'}
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* 3. Export Modal with Stock Availability Enforcement */}
      {modalOpen && selectedIng && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 p-4">
          <div className="bg-[#FFFFFF] rounded border border-[#E5E5E5] w-full max-w-md shadow-lg overflow-hidden animate-in fade-in">
            {/* Header */}
            <div className="p-4 border-b border-[#E5E5E5] flex items-center justify-between bg-[#F7F7F7]">
              <div className="flex items-center gap-2">
                <ArrowUpRight className="w-5 h-5 text-[#C73535]" />
                <h3 className="text-base font-bold text-[#292929]">Tạo phiếu xuất kho</h3>
              </div>
              <button
                onClick={() => setModalOpen(false)}
                className="p-1 text-[#777777] hover:text-[#292929] rounded hover:bg-[#E5E5E5] cursor-pointer"
              >
                ✕
              </button>
            </div>

            <form onSubmit={handleSubmitExport} className="p-5 space-y-4 text-[13px]">
              {formError && (
                <div className="p-3 bg-[#C73535]/10 border border-[#C73535]/30 text-[#C73535] rounded text-xs flex items-center gap-2">
                  <AlertCircle className="w-4 h-4 flex-shrink-0" />
                  <span>{formError}</span>
                </div>
              )}

              {/* Select Ingredient */}
              <div>
                <label className="block text-xs font-semibold text-[#292929] mb-1">
                  Chọn nguyên liệu xuất
                </label>
                <select
                  value={selectedIngId}
                  onChange={(e) => setSelectedIngId(e.target.value)}
                  className="w-full h-9 px-3 text-[13px] bg-[#F7F7F7] border border-[#E5E5E5] rounded focus:bg-[#FFFFFF] focus:outline-none focus:border-[#8F2635] text-[#292929]"
                >
                  {ingredients.map((ing) => (
                    <option key={ing.id} value={ing.id}>
                      [{ing.code}] {ing.name} (Tồn: {ing.currentStock} {ing.unit})
                    </option>
                  ))}
                </select>
              </div>

              {/* Current Stock Banner */}
              <div className="p-3 bg-[#F7F7F7] rounded border border-[#E5E5E5] flex items-center justify-between text-xs">
                <span className="text-[#777777]">Tồn kho khả dụng hiện có:</span>
                <span className="font-mono font-bold text-sm text-[#292929]">
                  {Number(selectedIng.currentStock).toLocaleString('vi-VN')} {selectedIng.unit}
                </span>
              </div>

              {/* Export Type */}
              <div>
                <label className="block text-xs font-semibold text-[#292929] mb-1">
                  Loại nghiệp vụ xuất
                </label>
                <select
                  value={exportType}
                  onChange={(e) => setExportType(e.target.value as any)}
                  className="w-full h-9 px-3 text-[13px] bg-[#F7F7F7] border border-[#E5E5E5] rounded focus:bg-[#FFFFFF] focus:outline-none focus:border-[#8F2635] text-[#292929]"
                >
                  <option value="EXPORT_SPOILAGE">Xuất hủy hàng hỏng / Hết hạn sử dụng</option>
                  <option value="EXPORT_RECIPE">Xuất bếp chế biến đặc biệt</option>
                </select>
              </div>

              {/* Quantity */}
              <div>
                <label className="block text-xs font-semibold text-[#292929] mb-1">
                  Số lượng xuất ({selectedIng.unit}) <span className="text-[#C73535]">*</span>
                </label>
                <input
                  type="number"
                  min="0.01"
                  max={Number(selectedIng.currentStock)}
                  step="any"
                  value={exportQty}
                  onChange={(e) => setExportQty(Number(e.target.value))}
                  className="w-full h-10 px-3 font-mono text-sm bg-[#F7F7F7] border border-[#E5E5E5] rounded focus:bg-[#FFFFFF] focus:outline-none focus:border-[#8F2635] text-[#292929]"
                  required
                />
                <span className="text-[11px] text-[#777777] mt-0.5 block">
                  Tồn còn lại sau xuất: <strong>{Math.max(0, Number(selectedIng.currentStock) - exportQty)}</strong> {selectedIng.unit}
                </span>
              </div>

              {/* Reason */}
              <div>
                <label className="block text-xs font-semibold text-[#292929] mb-1">
                  Lý do chi tiết / Căn cứ xuất
                </label>
                <input
                  type="text"
                  value={exportReason}
                  onChange={(e) => setExportReason(e.target.value)}
                  placeholder="Ghi rõ tình trạng hàng hoặc mục đích..."
                  className="w-full h-9 px-3 text-[13px] bg-[#F7F7F7] border border-[#E5E5E5] rounded focus:bg-[#FFFFFF] focus:outline-none focus:border-[#8F2635] text-[#292929]"
                  required
                />
              </div>

              {/* Modal Actions */}
              <div className="pt-2 flex items-center justify-end gap-2 border-t border-[#E5E5E5]">
                <button
                  type="button"
                  onClick={() => setModalOpen(false)}
                  className="px-3.5 py-1.5 border border-[#E5E5E5] bg-[#FFFFFF] hover:bg-[#F7F7F7] text-[#292929] rounded text-xs font-semibold cursor-pointer"
                >
                  Hủy
                </button>
                <button
                  type="submit"
                  disabled={isSubmitting || Number(selectedIng.currentStock) <= 0}
                  className="px-4 py-1.5 bg-[#C73535] hover:bg-[#a82828] text-[#FFFFFF] rounded text-xs font-semibold shadow-xs cursor-pointer disabled:opacity-50"
                >
                  {isSubmitting ? 'Đang xuất...' : 'Xác nhận xuất kho'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};
