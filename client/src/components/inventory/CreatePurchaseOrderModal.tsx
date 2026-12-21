import React, { useState } from 'react';
import {
  X,
  Plus,
  Trash2,
  Boxes,
  Truck,
  Building2,
  Calendar,
  AlertCircle,
  FileCheck,
} from 'lucide-react';
import { Ingredient } from '../../types';

export interface PurchaseOrderItemInput {
  ingredientId: string;
  code: string;
  name: string;
  unit: string;
  expectedQty: number;
  unitPrice: number;
}

export interface PurchaseOrderRecord {
  id: string;
  code: string;
  supplierName: string;
  branchName: string;
  branchId: string;
  createdAt: string;
  expectedDate: string;
  createdByName: string;
  items: Array<{
    ingredientId: string;
    code: string;
    name: string;
    unit: string;
    expectedQty: number;
    receivedQty: number;
    unitPrice: number;
  }>;
  totalItems: number;
  totalAmount: number;
  notes?: string;
  status: 'DRAFT' | 'SUBMITTED' | 'APPROVED' | 'PARTIALLY_RECEIVED' | 'RECEIVED' | 'COMPLETED' | 'CANCELLED';
  isInventoryUpdated: boolean;
}

interface CreatePurchaseOrderModalProps {
  ingredients: Ingredient[];
  onClose: () => void;
  onSubmitOrder: (newOrder: PurchaseOrderRecord) => void;
  currentUserName?: string;
  branchName?: string;
  branchId?: string;
}

export const CreatePurchaseOrderModal: React.FC<CreatePurchaseOrderModalProps> = ({
  ingredients,
  onClose,
  onSubmitOrder,
  currentUserName = 'Nhân viên kho',
  branchName = '',
  branchId = '',
}) => {
  const [supplierName, setSupplierName] = useState('Nông Sản Xanh Dalat Farm');
  const [expectedDate, setExpectedDate] = useState(() => {
    const d = new Date();
    d.setDate(d.getDate() + 1);
    return d.toISOString().split('T')[0];
  });
  const [notes, setNotes] = useState('Nhập hàng nguyên liệu định kỳ phục vụ bếp');
  const [orderStatus, setOrderStatus] = useState<'DRAFT' | 'SUBMITTED'>('SUBMITTED');

  // Line items state
  const [items, setItems] = useState<PurchaseOrderItemInput[]>([
    {
      ingredientId: ingredients[0]?.id || '',
      code: ingredients[0]?.code || '',
      name: ingredients[0]?.name || '',
      unit: ingredients[0]?.unit || 'kg',
      expectedQty: 20,
      unitPrice: Number(ingredients[0]?.costPrice || 25000),
    },
  ]);

  const [formError, setFormError] = useState<string | null>(null);

  // Handle line item change
  const handleItemChange = (index: number, ingId: string) => {
    const selected = ingredients.find((i) => i.id === ingId);
    if (!selected) return;

    setItems((prev) => {
      const next = [...prev];
      next[index] = {
        ingredientId: selected.id,
        code: selected.code,
        name: selected.name,
        unit: selected.unit,
        expectedQty: next[index].expectedQty || 10,
        unitPrice: Number(selected.costPrice || 30000),
      };
      return next;
    });
  };

  const handleQtyChange = (index: number, qty: number) => {
    setItems((prev) => {
      const next = [...prev];
      next[index].expectedQty = Math.max(0.1, qty);
      return next;
    });
  };

  const handlePriceChange = (index: number, price: number) => {
    setItems((prev) => {
      const next = [...prev];
      next[index].unitPrice = Math.max(0, price);
      return next;
    });
  };

  const handleAddLine = () => {
    const firstAvailable = ingredients.find((i) => !items.some((item) => item.ingredientId === i.id)) || ingredients[0];
    if (!firstAvailable) return;

    setItems((prev) => [
      ...prev,
      {
        ingredientId: firstAvailable.id,
        code: firstAvailable.code,
        name: firstAvailable.name,
        unit: firstAvailable.unit,
        expectedQty: 10,
        unitPrice: Number(firstAvailable.costPrice || 25000),
      },
    ]);
  };

  const handleRemoveLine = (index: number) => {
    if (items.length <= 1) {
      setFormError('Phiếu nhập kho phải có tối thiểu 1 mặt hàng nguyên liệu.');
      return;
    }
    setFormError(null);
    setItems((prev) => prev.filter((_, i) => i !== index));
  };

  // Compute total amount
  const totalAmount = items.reduce((sum, item) => sum + item.expectedQty * item.unitPrice, 0);

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();

    if (!supplierName.trim()) {
      setFormError('Vui lòng nhập tên nhà cung cấp.');
      return;
    }
    if (items.length === 0) {
      setFormError('Phiếu nhập kho phải có ít nhất 1 dòng nguyên liệu.');
      return;
    }
    for (const item of items) {
      if (!item.ingredientId || item.expectedQty <= 0) {
        setFormError(`Nguyên liệu "${item.name}" phải có số lượng dự kiến lớn hơn 0.`);
        return;
      }
    }

    const orderCode = `PO-${new Date().getFullYear()}${String(new Date().getMonth() + 1).padStart(2, '0')}-${String(Math.floor(100 + Math.random() * 900))}`;

    const newOrder: PurchaseOrderRecord = {
      id: `po-${Date.now()}`,
      code: orderCode,
      supplierName: supplierName.trim(),
      branchName,
      branchId,
      createdAt: new Date().toISOString(),
      expectedDate,
      createdByName: currentUserName,
      items: items.map((i) => ({
        ...i,
        receivedQty: 0,
      })),
      totalItems: items.length,
      totalAmount,
      notes: notes.trim() || undefined,
      status: orderStatus,
      isInventoryUpdated: false,
    };

    onSubmitOrder(newOrder);
    onClose();
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 p-4">
      <div className="bg-[#FFFFFF] rounded border border-[#E5E5E5] w-full max-w-4xl max-h-[92vh] flex flex-col shadow-lg overflow-hidden animate-in fade-in">
        {/* Header */}
        <div className="p-4 border-b border-[#E5E5E5] flex items-center justify-between bg-[#F7F7F7]">
          <div className="flex items-center gap-2">
            <Truck className="w-5 h-5 text-[#8F2635]" />
            <div>
              <h2 className="text-base font-bold text-[#292929]">Lập phiếu nhập kho nguyên liệu mới</h2>
              <p className="text-xs text-[#777777]">
                Quy trình chuẩn: Lập phiếu → Gửi duyệt → Xác nhận nhận hàng → Tăng tồn kho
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

        {/* Form Body */}
        <form onSubmit={handleSubmit} className="flex-1 overflow-y-auto p-5 space-y-4 text-[13px]">
          {formError && (
            <div className="p-3 bg-[#C73535]/10 border border-[#C73535]/30 text-[#C73535] rounded text-xs flex items-center gap-2">
              <AlertCircle className="w-4 h-4 flex-shrink-0" />
              <span>{formError}</span>
            </div>
          )}

          {/* Top Form Grid */}
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <div>
              <label className="block text-xs font-semibold text-[#292929] mb-1">
                Nhà cung cấp <span className="text-[#C73535]">*</span>
              </label>
              <input
                type="text"
                value={supplierName}
                onChange={(e) => setSupplierName(e.target.value)}
                placeholder="Nhập tên đơn vị cung ứng..."
                className="w-full h-9 px-3 text-[13px] bg-[#F7F7F7] border border-[#E5E5E5] rounded focus:bg-[#FFFFFF] focus:outline-none focus:border-[#8F2635] text-[#292929]"
                required
              />
            </div>

            <div>
              <label className="block text-xs font-semibold text-[#292929] mb-1">
                Kho nhận / Chi nhánh
              </label>
              <input
                type="text"
                value={branchName}
                disabled
                className="w-full h-9 px-3 text-[13px] bg-[#E5E5E5]/50 border border-[#E5E5E5] rounded text-[#777777] cursor-not-allowed"
              />
            </div>

            <div>
              <label className="block text-xs font-semibold text-[#292929] mb-1">
                Ngày nhập dự kiến
              </label>
              <input
                type="date"
                value={expectedDate}
                onChange={(e) => setExpectedDate(e.target.value)}
                className="w-full h-9 px-3 text-[13px] bg-[#F7F7F7] border border-[#E5E5E5] rounded focus:bg-[#FFFFFF] focus:outline-none focus:border-[#8F2635] text-[#292929]"
              />
            </div>
          </div>

          <div>
            <label className="block text-xs font-semibold text-[#292929] mb-1">
              Ghi chú / Căn cứ nhập hàng
            </label>
            <input
              type="text"
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              placeholder="Ghi rõ lý do nhập kho hoặc số hợp đồng/hóa đơn..."
              className="w-full h-9 px-3 text-[13px] bg-[#F7F7F7] border border-[#E5E5E5] rounded focus:bg-[#FFFFFF] focus:outline-none focus:border-[#8F2635] text-[#292929]"
            />
          </div>

          {/* Line Items Table */}
          <div className="space-y-2 pt-2">
            <div className="flex items-center justify-between">
              <h3 className="text-xs font-bold text-[#292929] uppercase tracking-wider">
                Danh sách nguyên liệu đặt nhập ({items.length})
              </h3>
              <button
                type="button"
                onClick={handleAddLine}
                className="text-xs font-semibold text-[#8F2635] hover:underline flex items-center gap-1 cursor-pointer"
              >
                <Plus className="w-3.5 h-3.5" />
                <span>Thêm dòng nguyên liệu</span>
              </button>
            </div>

            <div className="border border-[#E5E5E5] rounded overflow-hidden">
              <table className="w-full text-left text-xs">
                <thead className="bg-[#F7F7F7] text-[#777777] font-semibold border-b border-[#E5E5E5]">
                  <tr>
                    <th className="py-2 px-3 w-10 text-center">#</th>
                    <th className="py-2 px-3 min-w-[200px]">Nguyên liệu</th>
                    <th className="py-2 px-3 w-20 text-center">ĐVT</th>
                    <th className="py-2 px-3 w-32 text-right">Số lượng đặt</th>
                    <th className="py-2 px-3 w-36 text-right">Đơn giá (VNĐ)</th>
                    <th className="py-2 px-3 w-36 text-right">Thành tiền</th>
                    <th className="py-2 px-3 w-12 text-center">Xóa</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#E5E5E5]">
                  {items.map((item, idx) => {
                    const lineTotal = item.expectedQty * item.unitPrice;
                    return (
                      <tr key={idx} className="hover:bg-[#F7F7F7]">
                        <td className="py-2 px-3 text-center text-[#777777] font-mono">
                          {idx + 1}
                        </td>
                        <td className="py-2 px-3">
                          <select
                            value={item.ingredientId}
                            onChange={(e) => handleItemChange(idx, e.target.value)}
                            className="w-full h-8 px-2 text-xs bg-[#FFFFFF] border border-[#E5E5E5] rounded focus:border-[#8F2635] text-[#292929]"
                          >
                            {ingredients.map((ing) => (
                              <option key={ing.id} value={ing.id}>
                                [{ing.code}] {ing.name} (Tồn: {ing.currentStock} {ing.unit})
                              </option>
                            ))}
                          </select>
                        </td>
                        <td className="py-2 px-3 text-center font-medium text-[#292929]">
                          {item.unit}
                        </td>
                        <td className="py-2 px-3 text-right">
                          <input
                            type="number"
                            min="0.01"
                            step="any"
                            value={item.expectedQty}
                            onChange={(e) => handleQtyChange(idx, Number(e.target.value))}
                            className="w-full h-9 px-2.5 text-right font-mono text-sm bg-[#FFFFFF] border border-[#E5E5E5] rounded focus:border-[#8F2635] text-[#292929]"
                          />
                        </td>
                        <td className="py-2 px-3 text-right">
                          <input
                            type="number"
                            min="0"
                            step="any"
                            value={item.unitPrice}
                            onChange={(e) => handlePriceChange(idx, Number(e.target.value))}
                            className="w-full h-9 px-2.5 text-right font-mono text-sm bg-[#FFFFFF] border border-[#E5E5E5] rounded focus:border-[#8F2635] text-[#292929]"
                          />
                        </td>
                        <td className="py-2 px-3 text-right font-mono font-bold text-[#292929]">
                          {lineTotal.toLocaleString('vi-VN')}đ
                        </td>
                        <td className="py-2 px-3 text-center">
                          <button
                            type="button"
                            onClick={() => handleRemoveLine(idx)}
                            className="p-1 text-[#777777] hover:text-[#C73535] rounded hover:bg-[#E5E5E5] cursor-pointer"
                            title="Xóa dòng"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>

            {/* Total Summary Footer */}
            <div className="flex items-center justify-between p-3 bg-[#F7F7F7] rounded border border-[#E5E5E5] text-xs">
              <div className="text-[#777777]">
                Tổng số mặt hàng: <strong>{items.length}</strong>
              </div>
              <div className="flex items-center gap-2">
                <span className="text-[#777777]">Tổng giá trị dự kiến:</span>
                <span className="text-base font-bold font-mono text-[#8F2635]">
                  {totalAmount.toLocaleString('vi-VN')} đ
                </span>
              </div>
            </div>
          </div>

          {/* Form Actions */}
          <div className="pt-3 border-t border-[#E5E5E5] flex items-center justify-between">
            <div className="flex items-center gap-2 text-xs">
              <span className="text-[#777777]">Lưu với trạng thái:</span>
              <select
                value={orderStatus}
                onChange={(e) => setOrderStatus(e.target.value as any)}
                className="py-1 px-2 bg-[#F7F7F7] border border-[#E5E5E5] rounded text-xs font-semibold text-[#292929]"
              >
                <option value="SUBMITTED">Gửi duyệt (SUBMITTED)</option>
                <option value="DRAFT">Lưu nháp (DRAFT)</option>
              </select>
            </div>

            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={onClose}
                className="px-4 py-2 border border-[#E5E5E5] bg-[#FFFFFF] hover:bg-[#F7F7F7] text-[#292929] rounded text-xs font-semibold cursor-pointer"
              >
                Hủy
              </button>
              <button
                type="submit"
                className="px-5 py-2 bg-[#8F2635] hover:bg-[#78202C] text-[#FFFFFF] rounded text-xs font-semibold shadow-xs cursor-pointer flex items-center gap-1.5"
              >
                <FileCheck className="w-4 h-4" />
                <span>Tạo phiếu nhập</span>
              </button>
            </div>
          </div>
        </form>
      </div>
    </div>
  );
};
