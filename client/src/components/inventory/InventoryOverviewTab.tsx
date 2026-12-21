import React from 'react';
import {
  Boxes,
  AlertTriangle,
  XCircle,
  Clock,
  CheckCircle2,
  ArrowRight,
  TrendingUp,
  FileText,
  Building2,
} from 'lucide-react';
import { Ingredient, InventoryMovement } from '../../types';
import { PurchaseOrderRecord } from './CreatePurchaseOrderModal';

interface InventoryOverviewTabProps {
  ingredients: Ingredient[];
  movements: InventoryMovement[];
  purchaseOrders?: PurchaseOrderRecord[];
  loading: boolean;
  onNavigateTab: (tabKey: string) => void;
  onSelectIngredient: (ing: Ingredient) => void;
  branchName?: string;
}

export const InventoryOverviewTab: React.FC<InventoryOverviewTabProps> = ({
  ingredients,
  movements,
  purchaseOrders = [],
  loading,
  onNavigateTab,
  onSelectIngredient,
  branchName = 'Chi nhánh Quận 1',
}) => {
  // Compute key enterprise inventory metrics
  const totalIngredients = ingredients.length;
  const lowStockIngredients = ingredients.filter(
    (i) => Number(i.currentStock) > 0 && Number(i.currentStock) <= Number(i.minStockAlert)
  );
  const outOfStockIngredients = ingredients.filter(
    (i) => Number(i.currentStock) <= 0
  );
  const safeStockCount = totalIngredients - lowStockIngredients.length - outOfStockIngredients.length;

  // Pending purchase orders (inbound orders waiting for receipt/approval)
  const pendingOrdersCount = purchaseOrders.filter((o) =>
    ['DRAFT', 'SUBMITTED', 'APPROVED'].includes(o.status)
  ).length;

  // Filter movements received today (or recent imports)
  const todayStart = new Date();
  todayStart.setHours(0, 0, 0, 0);

  const importsToday = movements.filter((m) => {
    if (m.type !== 'IMPORT') return false;
    const mDate = new Date(m.createdAt);
    return mDate >= todayStart;
  });

  const recentMovements = movements.slice(0, 8);

  return (
    <div className="space-y-6">
      {/* 1. Metric Cards (Clean enterprise metric row) */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-4">
        {/* Total Ingredients */}
        <div className="bg-[#FFFFFF] p-4 rounded border border-[#E5E5E5] shadow-xs">
          <div className="flex items-center justify-between text-[#777777] mb-2">
            <span className="text-xs font-medium uppercase tracking-wider">Tổng nguyên liệu</span>
            <Boxes className="w-4 h-4 text-[#777777]" />
          </div>
          <div className="text-2xl font-bold text-[#292929]">
            {loading ? '...' : totalIngredients.toLocaleString('vi-VN')}
          </div>
          <div className="text-xs text-[#777777] mt-1 flex items-center gap-1">
            <span className="text-[#27834A] font-semibold">{safeStockCount}</span> mặt hàng an toàn
          </div>
        </div>

        {/* Low Stock Warning */}
        <div
          onClick={() => onNavigateTab('alerts')}
          className="bg-[#FFFFFF] p-4 rounded border border-[#E5E5E5] border-l-4 border-l-[#D69A24] shadow-xs cursor-pointer hover:bg-[#F7F7F7] transition-colors"
        >
          <div className="flex items-center justify-between text-[#777777] mb-2">
            <span className="text-xs font-medium uppercase tracking-wider text-[#D69A24]">Sắp hết hàng</span>
            <AlertTriangle className="w-4 h-4 text-[#D69A24]" />
          </div>
          <div className="text-2xl font-bold text-[#D69A24]">
            {loading ? '...' : lowStockIngredients.length}
          </div>
          <div className="text-xs text-[#777777] mt-1 flex items-center justify-between">
            <span>Dưới ngưỡng tối thiểu</span>
            <ArrowRight className="w-3.5 h-3.5 text-[#D69A24]" />
          </div>
        </div>

        {/* Out of Stock */}
        <div
          onClick={() => onNavigateTab('alerts')}
          className="bg-[#FFFFFF] p-4 rounded border border-[#E5E5E5] border-l-4 border-l-[#C73535] shadow-xs cursor-pointer hover:bg-[#F7F7F7] transition-colors"
        >
          <div className="flex items-center justify-between text-[#777777] mb-2">
            <span className="text-xs font-medium uppercase tracking-wider text-[#C73535]">Hết hàng (Tồn 0)</span>
            <XCircle className="w-4 h-4 text-[#C73535]" />
          </div>
          <div className="text-2xl font-bold text-[#C73535]">
            {loading ? '...' : outOfStockIngredients.length}
          </div>
          <div className="text-xs text-[#777777] mt-1 flex items-center justify-between">
            <span>Cần nhập bổ sung gấp</span>
            <ArrowRight className="w-3.5 h-3.5 text-[#C73535]" />
          </div>
        </div>

        {/* Pending Orders / Inbound */}
        <div
          onClick={() => onNavigateTab('orders')}
          className="bg-[#FFFFFF] p-4 rounded border border-[#E5E5E5] shadow-xs cursor-pointer hover:bg-[#F7F7F7] transition-colors"
        >
          <div className="flex items-center justify-between text-[#777777] mb-2">
            <span className="text-xs font-medium uppercase tracking-wider">Phiếu nhập chờ xử lý</span>
            <Clock className="w-4 h-4 text-[#777777]" />
          </div>
          <div className="text-2xl font-bold text-[#292929]">
            {loading ? '...' : pendingOrdersCount}
          </div>
          <div className="text-xs text-[#777777] mt-1 flex items-center justify-between">
            <span>Kế hoạch nhập kho</span>
            <ArrowRight className="w-3.5 h-3.5 text-[#777777]" />
          </div>
        </div>

        {/* Received Today */}
        <div
          onClick={() => onNavigateTab('movements')}
          className="bg-[#FFFFFF] p-4 rounded border border-[#E5E5E5] border-l-4 border-l-[#27834A] shadow-xs cursor-pointer hover:bg-[#F7F7F7] transition-colors"
        >
          <div className="flex items-center justify-between text-[#777777] mb-2">
            <span className="text-xs font-medium uppercase tracking-wider text-[#27834A]">Nhập trong ngày</span>
            <CheckCircle2 className="w-4 h-4 text-[#27834A]" />
          </div>
          <div className="text-2xl font-bold text-[#27834A]">
            {loading ? '...' : importsToday.length}
          </div>
          <div className="text-xs text-[#777777] mt-1 flex items-center justify-between">
            <span>Lô hàng đã ghi sổ</span>
            <ArrowRight className="w-3.5 h-3.5 text-[#27834A]" />
          </div>
        </div>
      </div>

      {/* 2. Main Two-Column Layout: Critical Stock Alerts & Recent Ledger Movements */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        {/* Left Column: Priority Attention (Sắp hết & Hết hàng) */}
        <div className="lg:col-span-7 bg-[#FFFFFF] rounded border border-[#E5E5E5] shadow-xs">
          <div className="p-4 border-b border-[#E5E5E5] flex items-center justify-between">
            <div className="flex items-center gap-2">
              <AlertTriangle className="w-4 h-4 text-[#C73535]" />
              <h3 className="text-sm font-semibold text-[#292929]">
                Nguyên liệu cần lưu ý ({lowStockIngredients.length + outOfStockIngredients.length})
              </h3>
            </div>
            <button
              onClick={() => onNavigateTab('ingredients')}
              className="text-xs font-medium text-[#8F2635] hover:underline flex items-center gap-1 cursor-pointer"
            >
              <span>Xem toàn bộ</span>
              <ArrowRight className="w-3 h-3" />
            </button>
          </div>

          <div className="overflow-x-auto">
            <table className="w-full text-left text-[13px]">
              <thead className="bg-[#F7F7F7] text-[#777777] font-semibold border-b border-[#E5E5E5]">
                <tr>
                  <th className="py-2.5 px-3">Mã NL</th>
                  <th className="py-2.5 px-3">Tên nguyên liệu</th>
                  <th className="py-2.5 px-3 text-right">Tồn hiện tại</th>
                  <th className="py-2.5 px-3 text-right">Ngưỡng tối thiểu</th>
                  <th className="py-2.5 px-3 text-center">Trạng thái</th>
                  <th className="py-2.5 px-3 text-right">Thao tác</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#E5E5E5]">
                {[...outOfStockIngredients, ...lowStockIngredients].slice(0, 6).map((ing) => {
                  const isZero = Number(ing.currentStock) <= 0;
                  return (
                    <tr key={ing.id} className="hover:bg-[#F7F7F7] transition-colors">
                      <td className="py-2.5 px-3 font-mono font-medium text-[#292929]">
                        {ing.code}
                      </td>
                      <td className="py-2.5 px-3 font-medium text-[#292929]">
                        {ing.name}
                      </td>
                      <td className="py-2.5 px-3 text-right font-mono font-bold">
                        <span className={isZero ? 'text-[#C73535]' : 'text-[#D69A24]'}>
                          {Number(ing.currentStock).toLocaleString('vi-VN')} {ing.unit}
                        </span>
                      </td>
                      <td className="py-2.5 px-3 text-right font-mono text-[#777777]">
                        {Number(ing.minStockAlert).toLocaleString('vi-VN')} {ing.unit}
                      </td>
                      <td className="py-2.5 px-3 text-center">
                        {isZero ? (
                          <span className="inline-block px-2 py-0.5 rounded text-[11px] font-semibold bg-[#C73535]/10 text-[#C73535] border border-[#C73535]/30">
                            Hết hàng
                          </span>
                        ) : (
                          <span className="inline-block px-2 py-0.5 rounded text-[11px] font-semibold bg-[#D69A24]/10 text-[#D69A24] border border-[#D69A24]/30">
                            Sắp hết
                          </span>
                        )}
                      </td>
                      <td className="py-2.5 px-3 text-right">
                        <button
                          onClick={() => onSelectIngredient(ing)}
                          className="text-xs text-[#8F2635] hover:underline font-medium cursor-pointer"
                        >
                          Chi tiết
                        </button>
                      </td>
                    </tr>
                  );
                })}

                {lowStockIngredients.length === 0 && outOfStockIngredients.length === 0 && (
                  <tr>
                    <td colSpan={6} className="py-8 text-center text-[#777777]">
                      <CheckCircle2 className="w-6 h-6 text-[#27834A] mx-auto mb-1.5" />
                      Tất cả các nguyên liệu hiện đang ở mức tồn an toàn.
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>
        </div>

        {/* Right Column: Recent Stock Movements Ledger */}
        <div className="lg:col-span-5 bg-[#FFFFFF] rounded border border-[#E5E5E5] shadow-xs">
          <div className="p-4 border-b border-[#E5E5E5] flex items-center justify-between">
            <div className="flex items-center gap-2">
              <FileText className="w-4 h-4 text-[#777777]" />
              <h3 className="text-sm font-semibold text-[#292929]">Giao dịch kho gần đây</h3>
            </div>
            <button
              onClick={() => onNavigateTab('movements')}
              className="text-xs font-medium text-[#8F2635] hover:underline flex items-center gap-1 cursor-pointer"
            >
              <span>Xem thẻ kho</span>
              <ArrowRight className="w-3 h-3" />
            </button>
          </div>

          <div className="divide-y divide-[#E5E5E5]">
            {recentMovements.slice(0, 6).map((mov) => {
              const isImport = mov.type === 'IMPORT';
              const isSpoilage = mov.type === 'EXPORT_SPOILAGE';
              const isAdjustment = mov.type === 'ADJUSTMENT';

              return (
                <div key={mov.id} className="p-3 hover:bg-[#F7F7F7] transition-colors flex items-start justify-between gap-3 text-[13px]">
                  <div className="min-w-0 flex-1">
                    <div className="flex items-center gap-2">
                      <span className="font-semibold text-[#292929] truncate">
                        {mov.ingredient?.name || 'Nguyên liệu'}
                      </span>
                      <span
                        className={`text-[10px] font-semibold px-1.5 py-0.2 rounded border ${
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
                          ? 'Nhập'
                          : isSpoilage
                          ? 'Hao hụt'
                          : isAdjustment
                          ? 'Kiểm kê'
                          : 'Xuất bếp'}
                      </span>
                    </div>

                    <div className="text-xs text-[#777777] mt-0.5 truncate">
                      {mov.reason || 'Biến động định mức'}
                    </div>

                    <div className="text-[11px] text-[#777777] mt-1 flex items-center gap-2">
                      <span>{new Date(mov.createdAt).toLocaleString('vi-VN')}</span>
                      <span>•</span>
                      <span>Tồn sau: <strong className="text-[#292929] font-mono">{Number(mov.balanceAfter).toLocaleString('vi-VN')}</strong></span>
                    </div>
                  </div>

                  <div className="text-right flex-shrink-0 font-mono font-bold">
                    <span
                      className={
                        Number(mov.quantity) > 0
                          ? 'text-[#27834A]'
                          : 'text-[#C73535]'
                      }
                    >
                      {Number(mov.quantity) > 0 ? `+${Number(mov.quantity)}` : `${Number(mov.quantity)}`}
                    </span>
                    <span className="text-xs font-normal text-[#777777] ml-1">
                      {mov.ingredient?.unit}
                    </span>
                  </div>
                </div>
              );
            })}

            {recentMovements.length === 0 && (
              <div className="p-8 text-center text-xs text-[#777777]">
                Chưa có giao dịch biến động nào được ghi nhận.
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
};
