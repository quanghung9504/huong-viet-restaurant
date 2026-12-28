import React from 'react';
import {
  Boxes,
  AlertTriangle,
  XCircle,
  Clock,
  CheckCircle2,
  ArrowRight,
  FileText,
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
}) => {
  const totalIngredients = ingredients.length;
  const lowStockIngredients = ingredients.filter(
    (i) => Number(i.currentStock) > 0 && Number(i.currentStock) <= Number(i.minStockAlert)
  );
  const outOfStockIngredients = ingredients.filter(
    (i) => Number(i.currentStock) <= 0
  );
  const safeStockCount = Math.max(
    0,
    totalIngredients - lowStockIngredients.length - outOfStockIngredients.length
  );

  const safePct = totalIngredients > 0 ? Math.round((safeStockCount / totalIngredients) * 100) : 0;
  const lowPct = totalIngredients > 0 ? Math.round((lowStockIngredients.length / totalIngredients) * 100) : 0;
  const outPct = totalIngredients > 0 ? Math.max(0, 100 - safePct - lowPct) : 0;

  const pendingOrdersCount = purchaseOrders.filter((o) =>
    ['DRAFT', 'SUBMITTED', 'APPROVED'].includes(o.status)
  ).length;

  const todayStart = new Date();
  todayStart.setHours(0, 0, 0, 0);

  const importsToday = movements.filter((m) => {
    if (m.type !== 'IMPORT') return false;
    const mDate = new Date(m.createdAt);
    return mDate >= todayStart;
  });

  const recentMovements = movements.slice(0, 8);

  return (
    <div className="space-y-4">
      {/* 1. 5 Thẻ thống kê nguyên liệu & vận hành kho */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-3.5">
        <div
          onClick={() => onNavigateTab('ingredients')}
          className="rounded-xl border border-emerald-200 border-t-2 border-t-emerald-600 bg-emerald-50/55 p-4 shadow-sm hover:shadow-md transition-all cursor-pointer"
        >
          <div className="flex items-center justify-between text-[#6B7280] mb-1.5">
            <span className="text-xs font-semibold uppercase tracking-wide">Tồn an toàn</span>
            <span className="w-8 h-8 rounded-lg bg-emerald-100 text-emerald-700 flex items-center justify-center">
              <Boxes className="w-4 h-4" />
            </span>
          </div>
          <div className="text-[26px] font-bold font-mono text-emerald-800 tabular-nums leading-tight">
            {loading ? '...' : safeStockCount}
            <span className="text-sm font-normal text-[#6B7280] ml-1">/ {totalIngredients}</span>
          </div>
          <div className="text-xs text-[#6B7280] mt-1.5 flex items-center justify-between">
            <span>Đạt định mức chuẩn</span>
            <ArrowRight className="w-3.5 h-3.5 text-emerald-700" />
          </div>
        </div>

        <div
          onClick={() => onNavigateTab('alerts')}
          className="rounded-xl border border-amber-200 border-t-2 border-t-amber-600 bg-amber-50/60 p-4 shadow-sm hover:shadow-md transition-all cursor-pointer"
        >
          <div className="flex items-center justify-between text-amber-800 mb-1.5">
            <span className="text-xs font-semibold uppercase tracking-wide">Sắp hết hàng</span>
            <span className="w-8 h-8 rounded-lg bg-amber-100 text-amber-700 flex items-center justify-center">
              <AlertTriangle className="w-4 h-4" />
            </span>
          </div>
          <div className="text-[26px] font-bold font-mono text-amber-800 tabular-nums leading-tight">
            {loading ? '...' : lowStockIngredients.length}
          </div>
          <div className="text-xs text-[#6B7280] mt-1.5 flex items-center justify-between">
            <span>Dưới ngưỡng tối thiểu</span>
            <ArrowRight className="w-3.5 h-3.5 text-amber-700" />
          </div>
        </div>

        <div
          onClick={() => onNavigateTab('alerts')}
          className="rounded-xl border border-red-200 border-t-2 border-t-[#8F2635] bg-red-50/55 p-4 shadow-sm hover:shadow-md transition-all cursor-pointer"
        >
          <div className="flex items-center justify-between text-[#8F2635] mb-1.5">
            <span className="text-xs font-semibold uppercase tracking-wide">Hết hàng (0)</span>
            <span className="w-8 h-8 rounded-lg bg-red-100 text-[#8F2635] flex items-center justify-center">
              <XCircle className="w-4 h-4" />
            </span>
          </div>
          <div className="text-[26px] font-bold font-mono text-[#8F2635] tabular-nums leading-tight">
            {loading ? '...' : outOfStockIngredients.length}
          </div>
          <div className="text-xs text-[#6B7280] mt-1.5 flex items-center justify-between">
            <span>Cần nhập bổ sung gấp</span>
            <ArrowRight className="w-3.5 h-3.5 text-[#8F2635]" />
          </div>
        </div>

        <div
          onClick={() => onNavigateTab('orders')}
          className="rounded-xl border border-blue-200 border-t-2 border-t-blue-600 bg-blue-50/55 p-4 shadow-sm hover:shadow-md transition-all cursor-pointer"
        >
          <div className="flex items-center justify-between text-[#6B7280] mb-1.5">
            <span className="text-xs font-semibold uppercase tracking-wide">Phiếu nhập chờ</span>
            <span className="w-8 h-8 rounded-lg bg-blue-100 text-blue-700 flex items-center justify-center">
              <Clock className="w-4 h-4" />
            </span>
          </div>
          <div className="text-[26px] font-bold font-mono text-blue-900 tabular-nums leading-tight">
            {loading ? '...' : pendingOrdersCount}
          </div>
          <div className="text-xs text-[#6B7280] mt-1.5 flex items-center justify-between">
            <span>Chờ duyệt / giao nhận</span>
            <ArrowRight className="w-3.5 h-3.5 text-blue-700" />
          </div>
        </div>

        <div
          onClick={() => onNavigateTab('movements')}
          className="rounded-xl border border-[#263B35]/20 border-t-2 border-t-[#263B35] bg-[#263B35]/[0.04] p-4 shadow-sm hover:shadow-md transition-all cursor-pointer"
        >
          <div className="flex items-center justify-between text-[#263B35] mb-1.5">
            <span className="text-xs font-semibold uppercase tracking-wide">Nhập trong ngày</span>
            <span className="w-8 h-8 rounded-lg bg-[#263B35]/10 text-[#263B35] flex items-center justify-center">
              <CheckCircle2 className="w-4 h-4" />
            </span>
          </div>
          <div className="text-[26px] font-bold font-mono text-[#263B35] tabular-nums leading-tight">
            {loading ? '...' : importsToday.length}
          </div>
          <div className="text-xs text-[#6B7280] mt-1.5 flex items-center justify-between">
            <span>Lô hàng đã ghi sổ</span>
            <ArrowRight className="w-3.5 h-3.5 text-[#263B35]" />
          </div>
        </div>
      </div>

      {/* 2. Thanh phân bổ tình trạng tồn kho trực quan */}
      {totalIngredients > 0 && (
        <div className="bg-[#FFFFFF] p-4 rounded-lg border border-[#E5E5E5] shadow-sm space-y-2.5">
          <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
            <span className="font-semibold text-[#292929]">
              Phân bổ trạng thái tồn kho ({totalIngredients} mặt hàng)
            </span>
            <div className="flex flex-wrap items-center gap-4">
              <span className="inline-flex items-center gap-1.5 text-emerald-700 font-medium">
                <span className="w-2.5 h-2.5 rounded-full bg-emerald-600" />
                An toàn: {safeStockCount} ({safePct}%)
              </span>
              <span className="inline-flex items-center gap-1.5 text-amber-700 font-medium">
                <span className="w-2.5 h-2.5 rounded-full bg-amber-500" />
                Sắp hết: {lowStockIngredients.length} ({lowPct}%)
              </span>
              <span className="inline-flex items-center gap-1.5 text-red-700 font-medium">
                <span className="w-2.5 h-2.5 rounded-full bg-red-600" />
                Hết hàng: {outOfStockIngredients.length} ({outPct}%)
              </span>
            </div>
          </div>
          <div className="w-full h-2.5 rounded-full bg-[#F7F7F7] overflow-hidden flex border border-[#E5E5E5]">
            {safePct > 0 && (
              <div style={{ width: `${safePct}%` }} className="bg-emerald-600 h-full transition-all duration-300" />
            )}
            {lowPct > 0 && (
              <div style={{ width: `${lowPct}%` }} className="bg-amber-500 h-full transition-all duration-300" />
            )}
            {outPct > 0 && (
              <div style={{ width: `${outPct}%` }} className="bg-red-600 h-full transition-all duration-300" />
            )}
          </div>
        </div>
      )}

      {/* 3. Hai cột: Nguyên liệu cần nhập & Lịch sử biến động kho gần đây */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 items-start">
        {/* Left Column: Critical Stock Alerts */}
        <div className="lg:col-span-7 bg-[#FFFFFF] rounded-lg border border-[#E5E5E5] shadow-sm overflow-hidden">
          <div className="p-4 border-b border-[#E5E5E5] flex items-center justify-between">
            <div className="flex items-center gap-2">
              <AlertTriangle className="w-4 h-4 text-[#8F2635]" />
              <h3 className="text-base font-semibold text-[#292929]">
                Nguyên liệu cần chú ý ({lowStockIngredients.length + outOfStockIngredients.length})
              </h3>
            </div>
            <button
              onClick={() => onNavigateTab('ingredients')}
              className="text-xs font-semibold text-[#8F2635] hover:underline flex items-center gap-1 cursor-pointer"
            >
              <span>Xem bảng nguyên liệu</span>
              <ArrowRight className="w-3.5 h-3.5" />
            </button>
          </div>

          <div className="overflow-x-auto rounded-lg border border-[#E5E5E5]">
            <table className="w-full text-left text-sm border-collapse hv-table">
              <thead className="hv-table-head">
                <tr>
                  <th className="py-2.5 px-3.5">Mã NL</th>
                  <th className="py-2.5 px-3.5">Tên nguyên liệu</th>
                  <th className="py-2.5 px-3.5 text-right">Tồn hiện tại</th>
                  <th className="py-2.5 px-3.5 text-right">Tối thiểu</th>
                  <th className="py-2.5 px-3.5 text-center">Trạng thái</th>
                  <th className="py-2.5 px-3.5 text-right">Thao tác</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#E5E5E5]">
                {[...outOfStockIngredients, ...lowStockIngredients].slice(0, 7).map((ing) => {
                  const isZero = Number(ing.currentStock) <= 0;
                  return (
                    <tr key={ing.id} className="hover:bg-[#F7F7F7] transition-colors">
                      <td className="py-2.5 px-3.5 font-mono text-xs font-semibold text-[#292929]">
                        {ing.code}
                      </td>
                      <td className="py-2.5 px-3.5 font-medium text-[#292929]">
                        {ing.name}
                      </td>
                      <td className="py-2.5 px-3.5 text-right font-mono font-bold">
                        <span className={isZero ? 'text-red-700' : 'text-amber-700'}>
                          {Number(ing.currentStock).toLocaleString('vi-VN')} {ing.unit}
                        </span>
                      </td>
                      <td className="py-2.5 px-3.5 text-right font-mono text-xs text-[#777777]">
                        {Number(ing.minStockAlert).toLocaleString('vi-VN')} {ing.unit}
                      </td>
                      <td className="py-2.5 px-3.5 text-center">
                        {isZero ? (
                          <span className="inline-block px-2 py-0.5 rounded text-[11px] font-semibold bg-red-50 text-red-700 border border-red-200">
                            Hết hàng
                          </span>
                        ) : (
                          <span className="inline-block px-2 py-0.5 rounded text-[11px] font-semibold bg-amber-50 text-amber-800 border border-amber-200">
                            Sắp hết
                          </span>
                        )}
                      </td>
                      <td className="py-2.5 px-3.5 text-right">
                        <button
                          onClick={() => onSelectIngredient(ing)}
                          className="btn-rms-secondary px-2.5 py-1 rounded text-xs font-medium cursor-pointer"
                        >
                          Chi tiết
                        </button>
                      </td>
                    </tr>
                  );
                })}

                {lowStockIngredients.length === 0 && outOfStockIngredients.length === 0 && (
                  <tr>
                    <td colSpan={6} className="py-8 text-center text-sm text-[#777777]">
                      <CheckCircle2 className="w-6 h-6 text-emerald-600 mx-auto mb-1.5" />
                      Tất cả các nguyên liệu hiện đang ở mức tồn an toàn.
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>
        </div>

        {/* Right Column: Recent Stock Movements Ledger */}
        <div className="lg:col-span-5 bg-[#FFFFFF] rounded-lg border border-[#E5E5E5] shadow-sm overflow-hidden">
          <div className="p-4 border-b border-[#E5E5E5] flex items-center justify-between">
            <div className="flex items-center gap-2">
              <FileText className="w-4 h-4 text-[#263B35]" />
              <h3 className="text-base font-semibold text-[#292929]">Lịch sử biến động kho</h3>
            </div>
            <button
              onClick={() => onNavigateTab('movements')}
              className="text-xs font-semibold text-[#8F2635] hover:underline flex items-center gap-1 cursor-pointer"
            >
              <span>Xem thẻ kho</span>
              <ArrowRight className="w-3.5 h-3.5" />
            </button>
          </div>

          <div className="divide-y divide-[#E5E5E5]">
            {recentMovements.slice(0, 7).map((mov) => {
              const isImport = mov.type === 'IMPORT';
              const isSpoilage = mov.type === 'EXPORT_SPOILAGE';
              const isAdjustment = mov.type === 'ADJUSTMENT';

              return (
                <div key={mov.id} className="p-3.5 hover:bg-[#F7F7F7] transition-colors flex items-start justify-between gap-3 text-sm">
                  <div className="min-w-0 flex-1">
                    <div className="flex items-center gap-2">
                      <span className="font-semibold text-[#292929] truncate">
                        {mov.ingredient?.name || 'Nguyên liệu'}
                      </span>
                      <span
                        className={`text-[11px] font-semibold px-2 py-0.5 rounded border ${
                          isImport
                            ? 'bg-emerald-50 text-emerald-800 border-emerald-200'
                            : isSpoilage
                            ? 'bg-red-50 text-red-700 border-red-200'
                            : isAdjustment
                            ? 'bg-amber-50 text-amber-800 border-amber-200'
                            : 'bg-[#F7F7F7] text-[#292929] border-[#E5E5E5]'
                        }`}
                      >
                        {isImport
                          ? 'Nhập kho'
                          : isSpoilage
                          ? 'Xuất hủy'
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
                      <span>
                        Tồn sau:{' '}
                        <strong className="text-[#292929] font-mono">
                          {Number(mov.balanceAfter).toLocaleString('vi-VN')} {mov.ingredient?.unit || ''}
                        </strong>
                      </span>
                    </div>
                  </div>
                  <div
                    className={`font-mono font-bold text-sm shrink-0 ${
                      isImport ? 'text-emerald-700' : 'text-red-700'
                    }`}
                  >
                    {isImport ? '+' : '-'}
                    {Math.abs(Number(mov.quantity || 0)).toLocaleString('vi-VN')}
                  </div>
                </div>
              );
            })}

            {recentMovements.length === 0 && (
              <div className="py-10 text-center text-xs text-[#777777]">
                Chưa có giao dịch biến động kho nào được ghi nhận.
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
};
