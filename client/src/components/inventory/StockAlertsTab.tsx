import React, { useState, useMemo } from 'react';
import {
  AlertTriangle,
  XCircle,
  Eye,
  Plus,
  ArrowDownRight,
  Boxes,
  Building2,
  CheckCircle2,
  ArrowRight,
} from 'lucide-react';
import { Ingredient } from '../../types';

interface StockAlertsTabProps {
  ingredients: Ingredient[];
  loading: boolean;
  onSelectIngredient: (ing: Ingredient) => void;
  onOpenImportModal: (ing: Ingredient) => void;
  branchName?: string;
}

export const StockAlertsTab: React.FC<StockAlertsTabProps> = ({
  ingredients,
  loading,
  onSelectIngredient,
  onOpenImportModal,
  branchName = 'Chi nhánh Quận 1',
}) => {
  const [filterType, setFilterType] = useState<'ALL' | 'OUT' | 'LOW' | 'EXPIRY'>('ALL');

  const outOfStock = useMemo(() => {
    return ingredients.filter((i) => Number(i.currentStock) <= 0);
  }, [ingredients]);

  const lowStock = useMemo(() => {
    return ingredients.filter(
      (i) => Number(i.currentStock) > 0 && Number(i.currentStock) <= Number(i.minStockAlert)
    );
  }, [ingredients]);

  const expiryAlerts = useMemo(() => {
    return ingredients.filter(
      (i) => i.expiryStatus === 'EXPIRED' || i.expiryStatus === 'NEAR_EXPIRY'
    );
  }, [ingredients]);

  const displayedList = useMemo(() => {
    if (filterType === 'OUT') return outOfStock;
    if (filterType === 'LOW') return lowStock;
    if (filterType === 'EXPIRY') return expiryAlerts;
    const seen = new Set<string>();
    const combined: Ingredient[] = [];
    for (const item of [...outOfStock, ...lowStock, ...expiryAlerts]) {
      if (!seen.has(item.id)) {
        seen.add(item.id);
        combined.push(item);
      }
    }
    return combined;
  }, [outOfStock, lowStock, expiryAlerts, filterType]);

  return (
    <div className="space-y-4">
      {/* 1. Header Banner */}
      <div className="bg-[#FFFFFF] p-4 rounded border border-[#E5E5E5] shadow-xs flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div className="flex items-center gap-2">
          <AlertTriangle className="w-5 h-5 text-[#C73535]" />
          <div>
            <h3 className="text-sm font-bold text-[#292929]">Trung tâm cảnh báo tồn kho nguyên liệu</h3>
            <p className="text-xs text-[#777777]">
              Tự động phát hiện các mặt hàng chạm hoặc rơi xuống dưới mức dự trữ tối thiểu (`minStockAlert`).
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            onClick={() => setFilterType('ALL')}
            className={`py-1 px-2.5 text-xs font-semibold rounded border transition-colors cursor-pointer ${
              filterType === 'ALL'
                ? 'bg-[#8F2635] text-[#FFFFFF] border-[#8F2635]'
                : 'bg-[#F7F7F7] text-[#292929] border-[#E5E5E5] hover:bg-[#E5E5E5]'
            }`}
          >
            Tất cả ({new Set([...outOfStock, ...lowStock, ...expiryAlerts].map((x) => x.id)).size})
          </button>
          <button
            onClick={() => setFilterType('OUT')}
            className={`py-1 px-2.5 text-xs font-semibold rounded border transition-colors cursor-pointer ${
              filterType === 'OUT'
                ? 'bg-[#C73535] text-[#FFFFFF] border-[#C73535]'
                : 'bg-[#F7F7F7] text-[#C73535] border-[#E5E5E5] hover:bg-[#E5E5E5]'
            }`}
          >
            Hết hàng ({outOfStock.length})
          </button>
          <button
            onClick={() => setFilterType('LOW')}
            className={`py-1 px-2.5 text-xs font-semibold rounded border transition-colors cursor-pointer ${
              filterType === 'LOW'
                ? 'bg-[#D69A24] text-[#FFFFFF] border-[#D69A24]'
                : 'bg-[#F7F7F7] text-[#D69A24] border-[#E5E5E5] hover:bg-[#E5E5E5]'
            }`}
          >
            Sắp hết ({lowStock.length})
          </button>
          <button
            onClick={() => setFilterType('EXPIRY')}
            className={`py-1 px-2.5 text-xs font-semibold rounded border transition-colors cursor-pointer ${
              filterType === 'EXPIRY'
                ? 'bg-[#8F2635] text-[#FFFFFF] border-[#8F2635]'
                : 'bg-[#F7F7F7] text-[#C73535] border-[#E5E5E5] hover:bg-[#E5E5E5]'
            }`}
          >
            Hạn sử dụng ({expiryAlerts.length})
          </button>
        </div>
      </div>

      {/* 2. Critical Alert Table */}
      <div className="bg-[#FFFFFF] rounded border border-[#E5E5E5] shadow-xs overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-left text-[13px] border-collapse">
            <thead className="bg-[#F7F7F7] text-[#777777] font-semibold border-b border-[#E5E5E5]">
              <tr>
                <th className="py-2.5 px-3">Mã NL</th>
                <th className="py-2.5 px-3">Tên nguyên liệu</th>
                <th className="py-2.5 px-3 text-center">Đơn vị</th>
                <th className="py-2.5 px-3 text-right">Tồn hiện tại</th>
                <th className="py-2.5 px-3 text-right">Mức tối thiểu</th>
                <th className="py-2.5 px-3 text-right">Thiếu hụt</th>
                <th className="py-2.5 px-3">Kho / Chi nhánh</th>
                <th className="py-2.5 px-3 text-center">Mức độ cảnh báo</th>
                <th className="py-2.5 px-3 text-right">Thao tác xử lý</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#E5E5E5]">
              {displayedList.length === 0 ? (
                <tr>
                  <td colSpan={9} className="py-12 text-center text-[#777777]">
                    <CheckCircle2 className="w-8 h-8 text-[#27834A] mx-auto mb-2" />
                    <p className="font-medium text-[#292929]">Kho hàng đang trong trạng thái hoàn toàn an toàn!</p>
                    <p className="text-xs mt-1">Không có nguyên liệu nào bị hết hàng hoặc chạm ngưỡng tối thiểu theo bộ lọc hiện tại.</p>
                  </td>
                </tr>
              ) : (
                displayedList.map((ing) => {
                  const stock = Number(ing.currentStock);
                  const min = Number(ing.minStockAlert);
                  const isZero = stock <= 0;
                  const deficit = Math.max(0, min - stock);

                  return (
                    <tr key={ing.id} className="hover:bg-[#F7F7F7] transition-colors">
                      <td className="py-2.5 px-3 font-mono font-bold text-[#8F2635]">
                        {ing.code}
                      </td>
                      <td className="py-2.5 px-3 font-semibold text-[#292929]">
                        {ing.name}
                      </td>
                      <td className="py-2.5 px-3 text-center text-[#777777]">
                        {ing.unit}
                      </td>
                      <td className="py-2.5 px-3 text-right font-mono font-bold">
                        <span className={isZero ? 'text-[#C73535]' : 'text-[#D69A24]'}>
                          {stock.toLocaleString('vi-VN')}
                        </span>
                      </td>
                      <td className="py-2.5 px-3 text-right font-mono text-[#777777]">
                        {min.toLocaleString('vi-VN')}
                      </td>
                      <td className="py-2.5 px-3 text-right font-mono font-bold text-[#C73535]">
                        -{deficit.toLocaleString('vi-VN')} {ing.unit}
                      </td>
                      <td className="py-2.5 px-3 text-xs text-[#777777]">
                        <span className="inline-flex items-center gap-1">
                          <Building2 className="w-3 h-3 text-[#777777]" />
                          {branchName}
                        </span>
                      </td>
                      <td className="py-2.5 px-3 text-center">
                        <div className="flex flex-col items-center gap-1">
                          {isZero ? (
                            <span className="inline-block px-2 py-0.5 rounded text-[11px] font-semibold bg-[#C73535]/10 text-[#C73535] border border-[#C73535]/30">
                              Cấp bách (Tồn 0)
                            </span>
                          ) : stock <= min ? (
                            <span className="inline-block px-2 py-0.5 rounded text-[11px] font-semibold bg-[#D69A24]/10 text-[#D69A24] border border-[#D69A24]/30">
                              Cần nhập thêm
                            </span>
                          ) : null}
                          {ing.expiryStatus === 'EXPIRED' && (
                            <span className="inline-block px-2 py-0.5 rounded text-[11px] font-semibold bg-[#C73535]/10 text-[#C73535] border border-[#C73535]/30">
                              Đã hết hạn
                            </span>
                          )}
                          {ing.expiryStatus === 'NEAR_EXPIRY' && (
                            <span className="inline-block px-2 py-0.5 rounded text-[11px] font-semibold bg-[#D69A24]/10 text-[#D69A24] border border-[#D69A24]/30">
                              Sắp hết hạn
                            </span>
                          )}
                        </div>
                      </td>
                      <td className="py-2.5 px-3 text-right">
                        <div className="flex items-center justify-end gap-1.5">
                          <button
                            onClick={() => onSelectIngredient(ing)}
                            className="py-1 px-2 border border-[#E5E5E5] bg-[#FFFFFF] hover:bg-[#F7F7F7] text-[#292929] rounded text-xs font-semibold shadow-2xs inline-flex items-center gap-1 cursor-pointer"
                          >
                            <Eye className="w-3 h-3" />
                            <span>Chi tiết</span>
                          </button>
                          <button
                            onClick={() => onOpenImportModal(ing)}
                            className="py-1 px-2.5 bg-[#8F2635] hover:bg-[#78202C] text-[#FFFFFF] rounded text-xs font-semibold shadow-xs inline-flex items-center gap-1 cursor-pointer"
                          >
                            <Plus className="w-3 h-3" />
                            <span>Nhập ngay</span>
                          </button>
                        </div>
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
};
