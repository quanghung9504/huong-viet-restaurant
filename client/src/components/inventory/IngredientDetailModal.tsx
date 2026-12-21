import React, { useState, useEffect } from 'react';
import {
  X,
  Boxes,
  History,
  UtensilsCrossed,
  Building2,
  Calendar,
  AlertTriangle,
  ArrowDownRight,
  ArrowUpRight,
  FileText,
  Truck,
} from 'lucide-react';
import { api } from '../../services/api';
import { Ingredient, InventoryMovement } from '../../types';

interface IngredientDetailModalProps {
  ingredient: Ingredient | null;
  onClose: () => void;
  onOpenImportModal: (ing: Ingredient) => void;
  onOpenExportModal: (ing: Ingredient) => void;
  branchName?: string;
}

export const IngredientDetailModal: React.FC<IngredientDetailModalProps> = ({
  ingredient,
  onClose,
  onOpenImportModal,
  onOpenExportModal,
  branchName = 'Chi nhánh Quận 1',
}) => {
  const [movements, setMovements] = useState<InventoryMovement[]>([]);
  const [loadingMovements, setLoadingMovements] = useState(false);
  const [usedInMenuItems, setUsedInMenuItems] = useState<Array<{ id: string; name: string; code: string; quantityNeeded: number; unit: string }>>([]);
  const [loadingBOM, setLoadingBOM] = useState(false);
  const [activeTab, setActiveTab] = useState<'info' | 'history' | 'bom'>('info');

  useEffect(() => {
    if (!ingredient) return;

    // 1. Fetch movements for this ingredient
    const fetchHistory = async () => {
      try {
        setLoadingMovements(true);
        const data = await api.getMovements(ingredient.id);
        setMovements(data || []);
      } catch (err) {
        console.error('Lỗi tải lịch sử biến động nguyên liệu:', err);
      } finally {
        setLoadingMovements(false);
      }
    };

    // 2. Scan which menu items use this ingredient in BOM
    const fetchBOM = async () => {
      try {
        setLoadingBOM(true);
        const allItems = await api.getMenuItems();
        const matches: Array<{ id: string; name: string; code: string; quantityNeeded: number; unit: string }> = [];

        // Check all menu items to find recipes using this ingredient (batching for performance)
        const batchSize = 10;
        for (let i = 0; i < allItems.length; i += batchSize) {
          const chunk = allItems.slice(i, i + batchSize);
          await Promise.all(
            chunk.map(async (item) => {
              try {
                const recipes = await api.getMenuItemRecipes(item.id);
                const found = recipes.find(
                  (r: any) => r.ingredientId === ingredient.id || r.ingredientCode === ingredient.code
                );
                if (found) {
                  matches.push({
                    id: item.id,
                    name: item.name,
                    code: item.code,
                    quantityNeeded: Number(found.quantityNeeded || 0),
                    unit: found.unit || ingredient.unit,
                  });
                }
              } catch {
                // Ignore recipe fetch errors per item
              }
            })
          );
        }
        setUsedInMenuItems(matches);
      } catch (err) {
        console.error('Lỗi tra cứu định lượng BOM:', err);
      } finally {
        setLoadingBOM(false);
      }
    };

    fetchHistory();
    fetchBOM();
  }, [ingredient]);

  if (!ingredient) return null;

  const stock = Number(ingredient.currentStock);
  const min = Number(ingredient.minStockAlert);
  const isZero = stock <= 0;
  const isLow = stock > 0 && stock <= min;

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 p-4">
      <div className="bg-[#FFFFFF] rounded border border-[#E5E5E5] w-full max-w-3xl max-h-[90vh] flex flex-col shadow-lg overflow-hidden animate-in fade-in">
        {/* Header */}
        <div className="p-4 border-b border-[#E5E5E5] flex items-center justify-between bg-[#F7F7F7]">
          <div className="flex items-center gap-2.5">
            <Boxes className="w-5 h-5 text-[#8F2635]" />
            <div>
              <div className="flex items-center gap-2">
                <span className="font-mono text-xs font-bold text-[#8F2635] bg-[#8F2635]/10 px-2 py-0.5 rounded border border-[#8F2635]/20">
                  {ingredient.code}
                </span>
                <h2 className="text-base font-bold text-[#292929]">{ingredient.name}</h2>
              </div>
              <p className="text-xs text-[#777777] mt-0.5">
                Kho quản lý: {branchName} • Đơn vị tính: {ingredient.unit}
              </p>
            </div>
          </div>

          <button
            onClick={onClose}
            className="p-1.5 text-[#777777] hover:text-[#292929] rounded hover:bg-[#E5E5E5] transition-colors cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Tab navigation within modal */}
        <div className="flex items-center border-b border-[#E5E5E5] px-4 bg-[#FFFFFF]">
          <button
            onClick={() => setActiveTab('info')}
            className={`py-2.5 px-3 text-xs font-semibold border-b-2 transition-colors cursor-pointer ${
              activeTab === 'info'
                ? 'border-[#8F2635] text-[#8F2635]'
                : 'border-transparent text-[#777777] hover:text-[#292929]'
            }`}
          >
            Thông tin & Định mức
          </button>
          <button
            onClick={() => setActiveTab('history')}
            className={`py-2.5 px-3 text-xs font-semibold border-b-2 transition-colors cursor-pointer ${
              activeTab === 'history'
                ? 'border-[#8F2635] text-[#8F2635]'
                : 'border-transparent text-[#777777] hover:text-[#292929]'
            }`}
          >
            Lịch sử nhập/xuất ({movements.length})
          </button>
          <button
            onClick={() => setActiveTab('bom')}
            className={`py-2.5 px-3 text-xs font-semibold border-b-2 transition-colors cursor-pointer ${
              activeTab === 'bom'
                ? 'border-[#8F2635] text-[#8F2635]'
                : 'border-transparent text-[#777777] hover:text-[#292929]'
            }`}
          >
            Món ăn sử dụng nguyên liệu ({usedInMenuItems.length})
          </button>
        </div>

        {/* Body Content */}
        <div className="p-5 overflow-y-auto flex-1 space-y-4 text-[13px]">
          {activeTab === 'info' && (
            <div className="space-y-4">
              {/* Critical warning notice if low or zero */}
              {(isZero || isLow) && (
                <div
                  className={`p-3 rounded border text-xs flex items-start gap-2.5 ${
                    isZero
                      ? 'bg-[#C73535]/10 text-[#C73535] border-[#C73535]/30'
                      : 'bg-[#D69A24]/10 text-[#D69A24] border-[#D69A24]/30'
                  }`}
                >
                  <AlertTriangle className="w-4 h-4 flex-shrink-0 mt-0.5" />
                  <div>
                    <strong className="block font-bold">
                      {isZero ? 'Cảnh báo: Nguyên liệu đã hết hoàn toàn trong kho!' : 'Cảnh báo: Nguyên liệu chạm ngưỡng tối thiểu!'}
                    </strong>
                    Hiện tại kho chỉ còn {stock} {ingredient.unit}. Các đơn bếp gọi món có nguyên liệu này sẽ bị chặn nếu không bổ sung kịp thời.
                  </div>
                </div>
              )}

              {/* Grid Specifications */}
              <div className="grid grid-cols-2 sm:grid-cols-3 gap-3">
                <div className="p-3 bg-[#F7F7F7] rounded border border-[#E5E5E5]">
                  <span className="text-xs text-[#777777] block">Tồn kho hiện tại</span>
                  <span
                    className={`text-xl font-bold font-mono mt-1 block ${
                      isZero ? 'text-[#C73535]' : isLow ? 'text-[#D69A24]' : 'text-[#292929]'
                    }`}
                  >
                    {stock.toLocaleString('vi-VN')} {ingredient.unit}
                  </span>
                </div>

                <div className="p-3 bg-[#F7F7F7] rounded border border-[#E5E5E5]">
                  <span className="text-xs text-[#777777] block">Ngưỡng báo động (Min)</span>
                  <span className="text-xl font-bold font-mono text-[#292929] mt-1 block">
                    {min.toLocaleString('vi-VN')} {ingredient.unit}
                  </span>
                </div>

                <div className="p-3 bg-[#F7F7F7] rounded border border-[#E5E5E5]">
                  <span className="text-xs text-[#777777] block">Đơn giá vốn ghi nhận</span>
                  <span className="text-xl font-bold font-mono text-[#292929] mt-1 block">
                    {Number(ingredient.costPrice || 0).toLocaleString('vi-VN')}đ
                  </span>
                </div>
              </div>

              {/* Enterprise Rule Notice */}
              <div className="p-3 bg-[#F7F7F7] rounded border border-[#E5E5E5] text-xs text-[#777777] space-y-1">
                <div className="font-semibold text-[#292929] flex items-center gap-1.5">
                  <FileText className="w-3.5 h-3.5 text-[#8F2635]" />
                  <span>Quy định bảo toàn dữ liệu kho:</span>
                </div>
                <p>
                  Hệ thống không cho phép sửa số lượng tồn trực tiếp bằng cách thay đổi giá trị trên giao diện. Mọi biến động tăng hoặc giảm tồn kho bắt buộc phải thông qua <strong>Phiếu nhập kho</strong>, <strong>Phiếu xuất kho</strong> hoặc <strong>Biên bản kiểm kê</strong> có ghi nhận người thực hiện và lý do rõ ràng.
                </p>
              </div>

              {/* Action Buttons */}
              <div className="pt-2 flex items-center justify-end gap-2 border-t border-[#E5E5E5]">
                <button
                  type="button"
                  onClick={() => {
                    onClose();
                    onOpenExportModal(ingredient);
                  }}
                  className="px-3 py-1.5 border border-[#E5E5E5] bg-[#FFFFFF] hover:bg-[#F7F7F7] text-[#292929] rounded text-xs font-medium cursor-pointer"
                >
                  Tạo phiếu xuất kho
                </button>
                <button
                  type="button"
                  onClick={() => {
                    onClose();
                    onOpenImportModal(ingredient);
                  }}
                  className="px-3.5 py-1.5 bg-[#8F2635] hover:bg-[#78202C] text-[#FFFFFF] rounded text-xs font-semibold shadow-xs cursor-pointer flex items-center gap-1"
                >
                  <ArrowDownRight className="w-3.5 h-3.5" />
                  <span>Lập phiếu nhập bổ sung</span>
                </button>
              </div>
            </div>
          )}

          {activeTab === 'history' && (
            <div className="space-y-3">
              {loadingMovements ? (
                <div className="py-8 text-center text-[#777777] text-xs">
                  Đang tải lịch sử giao dịch từ cơ sở dữ liệu...
                </div>
              ) : movements.length === 0 ? (
                <div className="py-8 text-center text-[#777777] text-xs">
                  Chưa có giao dịch biến động nào cho nguyên liệu này.
                </div>
              ) : (
                <div className="overflow-x-auto">
                  <table className="w-full text-left text-xs border border-[#E5E5E5] rounded">
                    <thead className="bg-[#F7F7F7] text-[#777777] font-semibold border-b border-[#E5E5E5]">
                      <tr>
                        <th className="py-2 px-3">Thời gian</th>
                        <th className="py-2 px-3">Loại GD</th>
                        <th className="py-2 px-3 text-right">Số lượng (+/-)</th>
                        <th className="py-2 px-3 text-right">Tồn sau GD</th>
                        <th className="py-2 px-3">Lý do / Diễn giải</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-[#E5E5E5]">
                      {movements.map((m) => {
                        const isImport = m.type === 'IMPORT';
                        const isSpoilage = m.type === 'EXPORT_SPOILAGE';
                        const isAdjustment = m.type === 'ADJUSTMENT';

                        return (
                          <tr key={m.id} className="hover:bg-[#F7F7F7]">
                            <td className="py-2 px-3 text-[#777777]">
                              {new Date(m.createdAt).toLocaleString('vi-VN')}
                            </td>
                            <td className="py-2 px-3">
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
                                  ? 'Nhập hàng'
                                  : isSpoilage
                                  ? 'Hao hụt'
                                  : isAdjustment
                                  ? 'Kiểm kê'
                                  : 'Xuất bếp'}
                              </span>
                            </td>
                            <td className="py-2 px-3 text-right font-mono font-bold">
                              <span className={Number(m.quantity) > 0 ? 'text-[#27834A]' : 'text-[#C73535]'}>
                                {Number(m.quantity) > 0 ? `+${Number(m.quantity)}` : `${Number(m.quantity)}`} {ingredient.unit}
                              </span>
                            </td>
                            <td className="py-2 px-3 text-right font-mono font-medium text-[#292929]">
                              {Number(m.balanceAfter).toLocaleString('vi-VN')} {ingredient.unit}
                            </td>
                            <td className="py-2 px-3 text-[#777777] max-w-xs truncate">
                              {m.reason || 'Cập nhật kho'}
                            </td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>
              )}
            </div>
          )}

          {activeTab === 'bom' && (
            <div className="space-y-3">
              <p className="text-xs text-[#777777]">
                Danh sách các món ăn có sử dụng nguyên liệu <strong>{ingredient.name}</strong>:
              </p>

              {loadingBOM ? (
                <div className="py-8 text-center text-[#777777] text-xs">
                  Đang tải công thức món ăn...
                </div>
              ) : usedInMenuItems.length === 0 ? (
                <div className="p-6 text-center text-xs text-[#777777] bg-[#F7F7F7] rounded border border-[#E5E5E5]">
                  Chưa có món ăn nào trong thực đơn liên kết trực tiếp với nguyên liệu này.
                </div>
              ) : (
                <div className="overflow-x-auto">
                  <table className="w-full text-left text-xs border border-[#E5E5E5] rounded">
                    <thead className="bg-[#F7F7F7] text-[#777777] font-semibold border-b border-[#E5E5E5]">
                      <tr>
                        <th className="py-2 px-3">Mã món</th>
                        <th className="py-2 px-3">Tên món ăn</th>
                        <th className="py-2 px-3 text-right">Định lượng / 1 suất</th>
                        <th className="py-2 px-3 text-right">Tồn hiện tại nấu được</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-[#E5E5E5]">
                      {usedInMenuItems.map((item) => {
                        const canCook = item.quantityNeeded > 0 ? Math.floor(stock / item.quantityNeeded) : 0;
                        return (
                          <tr key={item.id} className="hover:bg-[#F7F7F7]">
                            <td className="py-2 px-3 font-mono font-medium text-[#8F2635]">
                              {item.code}
                            </td>
                            <td className="py-2 px-3 font-medium text-[#292929]">
                              {item.name}
                            </td>
                            <td className="py-2 px-3 text-right font-mono font-bold text-[#292929]">
                              {item.quantityNeeded} {item.unit}
                            </td>
                            <td className="py-2 px-3 text-right font-mono">
                              <span className={canCook <= 5 ? 'text-[#D69A24] font-bold' : 'text-[#27834A] font-bold'}>
                                ~{canCook} suất
                              </span>
                            </td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>
              )}
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
