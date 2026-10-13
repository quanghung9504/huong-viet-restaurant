import React, { useState, useEffect } from 'react';
import {
  Boxes,
  AlertTriangle,
  Plus,
  ArrowDownRight,
  ArrowUpRight,
  RefreshCw,
  Search,
  CheckCircle2,
} from 'lucide-react';
import { api } from '../services/api';
import { Ingredient, InventoryMovement } from '../types';

export const InventoryPage: React.FC = () => {
  const [ingredients, setIngredients] = useState<Ingredient[]>([]);
  const [movements, setMovements] = useState<InventoryMovement[]>([]);
  const [loading, setLoading] = useState(true);
  const [importModalOpen, setImportModalOpen] = useState(false);
  const [selectedIngId, setSelectedIngId] = useState('');
  const [importQty, setImportQty] = useState(10);
  const [importReason, setImportReason] = useState('Nhập hàng bổ sung');

  const loadData = async () => {
    try {
      setLoading(true);
      const [ings, movs] = await Promise.all([
        api.getIngredients(),
        api.getMovements(),
      ]);
      setIngredients(ings);
      setMovements(movs);
      if (ings.length > 0 && !selectedIngId) setSelectedIngId(ings[0].id);
    } catch (err) {
      console.error(err);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadData();
  }, []);

  const handleImport = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      await api.addStockMovement({
        ingredientId: selectedIngId,
        type: 'IMPORT',
        quantity: Number(importQty),
        reason: importReason,
      });
      setImportModalOpen(false);
      loadData();
    } catch (err: any) {
      alert(err.message);
    }
  };

  return (
    <div className="min-h-screen bg-stone-100 py-8 px-4 sm:px-6 lg:px-8">
      <div className="max-w-7xl mx-auto space-y-6">
        {/* Header */}
        <div className="bg-white p-6 rounded-3xl border border-stone-200 shadow-sm flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div>
            <span className="text-xs font-bold text-brand-600 uppercase tracking-widest block mb-1">
              Quản Trị Kho & Nguyên Liệu
            </span>
            <h1 className="text-2xl sm:text-3xl font-bold font-display text-stone-900">
              Tồn Kho, Định Lượng (BOM) & Thẻ Kho
            </h1>
          </div>

          <div className="flex items-center gap-3">
            <button
              onClick={() => setImportModalOpen(true)}
              className="px-4 py-2.5 bg-brand-600 hover:bg-brand-500 text-white rounded-xl text-xs font-bold shadow-sm transition-all flex items-center gap-1.5"
            >
              <Plus className="w-4 h-4" />
              Tạo Phiếu Nhập Kho
            </button>
            <button
              onClick={loadData}
              className="p-2.5 bg-stone-100 hover:bg-stone-200 text-stone-700 rounded-xl"
              title="Làm mới"
            >
              <RefreshCw className={`w-4 h-4 ${loading ? 'animate-spin' : ''}`} />
            </button>
          </div>
        </div>

        {/* Low Stock Warning Banner */}
        {ingredients.some((i) => i.isLowStock) && (
          <div className="bg-rose-50 border border-rose-200 p-4 rounded-2xl flex items-start gap-3 text-rose-800 text-xs">
            <AlertTriangle className="w-5 h-5 text-rose-600 shrink-0 mt-0.5" />
            <div>
              <strong className="block text-sm font-bold text-rose-900 mb-0.5">
                Cảnh Báo: Nguyên Liệu Chạm Ngưỡng Tối Thiểu!
              </strong>
              Các nguyên liệu: {ingredients.filter((i) => i.isLowStock).map((i) => i.name).join(', ')} đang ở mức cảnh báo. Vui lòng lập phiếu nhập hàng để tránh gián đoạn phục vụ.
            </div>
          </div>
        )}

        <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
          {/* Ingredients Table */}
          <div className="lg:col-span-2 bg-white p-6 rounded-3xl border border-stone-200 shadow-sm">
            <h2 className="text-base font-bold text-stone-900 mb-4 flex items-center gap-2">
              <Boxes className="w-5 h-5 text-brand-600" />
              Danh Sách Nguyên Liệu Tồn Kho
            </h2>

            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead className="bg-stone-50 text-stone-500 uppercase font-semibold border-b border-stone-200">
                  <tr>
                    <th className="py-3 px-3">Mã NL</th>
                    <th className="py-3 px-3">Tên Nguyên Liệu</th>
                    <th className="py-3 px-3">Tồn Hiện Tại</th>
                    <th className="py-3 px-3">Ngưỡng Báo</th>
                    <th className="py-3 px-3">Đơn Giá Vốn</th>
                    <th className="py-3 px-3">Trạng Thái</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-stone-100">
                  {ingredients.map((ing) => (
                    <tr key={ing.id} className="hover:bg-stone-50">
                      <td className="py-3 px-3 font-mono font-bold text-stone-600">{ing.code}</td>
                      <td className="py-3 px-3 font-semibold text-stone-900">{ing.name}</td>
                      <td className="py-3 px-3 font-mono font-bold text-base text-stone-900">
                        {ing.currentStock} {ing.unit}
                      </td>
                      <td className="py-3 px-3 text-stone-500 font-mono">
                        {ing.minStockAlert} {ing.unit}
                      </td>
                      <td className="py-3 px-3 font-mono text-stone-700">
                        {Number(ing.costPrice).toLocaleString('vi-VN')}đ/{ing.unit}
                      </td>
                      <td className="py-3 px-3">
                        {ing.isLowStock ? (
                          <span className="px-2.5 py-0.5 rounded-full text-[10px] font-bold bg-rose-100 text-rose-800 animate-pulse">
                            Sắp Hết
                          </span>
                        ) : (
                          <span className="px-2.5 py-0.5 rounded-full text-[10px] font-bold bg-emerald-100 text-emerald-800">
                            Đầy Đủ
                          </span>
                        )}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>

          {/* Movements Ledger */}
          <div className="bg-white p-6 rounded-3xl border border-stone-200 shadow-sm">
            <h2 className="text-base font-bold text-stone-900 mb-4 flex items-center gap-2">
              <RefreshCw className="w-5 h-5 text-brand-600" />
              Thẻ Kho Biến Động (Ledger)
            </h2>

            <div className="space-y-3 max-h-[500px] overflow-y-auto pr-1">
              {movements.map((mov) => {
                const isImport = mov.type === 'IMPORT';
                return (
                  <div
                    key={mov.id}
                    className="p-3 rounded-2xl bg-stone-50 border border-stone-200/80 text-xs flex items-start gap-3"
                  >
                    <div
                      className={`w-7 h-7 rounded-lg flex items-center justify-center shrink-0 ${
                        isImport ? 'bg-emerald-100 text-emerald-700' : 'bg-amber-100 text-amber-700'
                      }`}
                    >
                      {isImport ? (
                        <ArrowDownRight className="w-4 h-4" />
                      ) : (
                        <ArrowUpRight className="w-4 h-4" />
                      )}
                    </div>

                    <div className="flex-1">
                      <div className="flex items-center justify-between font-bold text-stone-900">
                        <span>{mov.ingredient?.name || 'Nguyên liệu'}</span>
                        <span className={isImport ? 'text-emerald-700 font-mono' : 'text-amber-700 font-mono'}>
                          {isImport ? `+${mov.quantity}` : `${mov.quantity}`}
                        </span>
                      </div>
                      <span className="text-[11px] text-stone-500 block">{mov.reason}</span>
                      <span className="text-[10px] text-stone-400 block mt-1">
                        Tồn sau biến động: <strong>{mov.balanceAfter}</strong> • {new Date(mov.createdAt).toLocaleDateString('vi-VN')}
                      </span>
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        </div>

        {/* Modal Import */}
        {importModalOpen && (
          <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4">
            <div className="bg-white rounded-3xl max-w-md w-full p-6 shadow-2xl">
              <h3 className="text-base font-bold text-stone-900 mb-4">
                Tạo Phiếu Nhập Kho Mới
              </h3>
              <form onSubmit={handleImport} className="space-y-4">
                <div>
                  <label className="block text-xs font-semibold text-stone-700 mb-1">
                    Nguyên Liệu
                  </label>
                  <select
                    value={selectedIngId}
                    onChange={(e) => setSelectedIngId(e.target.value)}
                    className="w-full h-11 px-3 text-xs rounded-xl bg-stone-50 border border-stone-300 text-stone-900"
                  >
                    {ingredients.map((i) => (
                      <option key={i.id} value={i.id}>
                        {i.name} ({i.unit})
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="block text-xs font-semibold text-stone-700 mb-1">
                    Số Lượng Nhập Thêm
                  </label>
                  <input
                    type="number"
                    min="1"
                    step="0.5"
                    value={importQty}
                    onChange={(e) => setImportQty(Number(e.target.value))}
                    className="w-full h-11 px-3 text-xs rounded-xl bg-stone-50 border border-stone-300 text-stone-900"
                  />
                </div>

                <div>
                  <label className="block text-xs font-semibold text-stone-700 mb-1">
                    Lý Do / Nguồn Hàng
                  </label>
                  <input
                    type="text"
                    value={importReason}
                    onChange={(e) => setImportReason(e.target.value)}
                    className="w-full h-11 px-3 text-xs rounded-xl bg-stone-50 border border-stone-300 text-stone-900"
                  />
                </div>

                <div className="flex justify-end gap-2 pt-2">
                  <button
                    type="button"
                    onClick={() => setImportModalOpen(false)}
                    className="px-4 py-2 text-xs font-bold text-stone-600 hover:bg-stone-100 rounded-xl"
                  >
                    Hủy
                  </button>
                  <button
                    type="submit"
                    className="px-5 py-2 text-xs font-bold text-white bg-brand-600 hover:bg-brand-500 rounded-xl shadow-sm"
                  >
                    Xác Nhận Nhập
                  </button>
                </div>
              </form>
            </div>
          </div>
        )}
      </div>
    </div>
  );
};
