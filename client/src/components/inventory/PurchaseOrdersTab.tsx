import React, { useState, useMemo, useEffect } from 'react';
import {
  Search,
  Filter,
  Plus,
  Eye,
  CheckCircle2,
  Clock,
  Truck,
  X,
  XCircle,
  FileText,
  AlertCircle,
  Calendar,
  Building2,
  ArrowRight,
  ShieldCheck,
  ChevronLeft,
  ChevronRight,
} from 'lucide-react';
import { PurchaseOrderRecord } from './CreatePurchaseOrderModal';
import { Ingredient } from '../../types';

interface PurchaseOrdersTabProps {
  orders: PurchaseOrderRecord[];
  onOpenCreateModal: () => void;
  onUpdateOrderStatus: (orderId: string, newStatus: PurchaseOrderRecord['status'], receivedItems?: Array<{ ingredientId: string; receivedQty: number; unitPrice: number }>) => Promise<void>;
  loading: boolean;
  branchName?: string;
  canApprove?: boolean;
  currentUserId?: string;
}

export const PurchaseOrdersTab: React.FC<PurchaseOrdersTabProps> = ({
  orders,
  onOpenCreateModal,
  onUpdateOrderStatus,
  loading,
  branchName = 'Chi nhánh Quận 1',
  canApprove = false,
  currentUserId,
}) => {
  const [searchQuery, setSearchQuery] = useState('');
  const [statusFilter, setStatusFilter] = useState<string>('ALL');
  const [selectedOrder, setSelectedOrder] = useState<PurchaseOrderRecord | null>(null);
  const [processingId, setProcessingId] = useState<string | null>(null);

  // Inspection & receiving form state for selected order
  const [receivedQtyMap, setReceivedQtyMap] = useState<Record<string, number>>({});
  const [actionError, setActionError] = useState<string | null>(null);

  // Sync open PO modal when realtime orders list updates
  useEffect(() => {
    if (!selectedOrder) return;
    const latest = orders.find((o) => o.id === selectedOrder.id);
    if (latest) {
      setSelectedOrder(latest);
    }
  }, [orders, selectedOrder?.id]);

  // Filtered orders
  const filteredOrders = useMemo(() => {
    return orders.filter((o) => {
      if (searchQuery.trim()) {
        const q = searchQuery.toLowerCase().trim();
        const matchCode = o.code.toLowerCase().includes(q);
        const matchSup = o.supplierName.toLowerCase().includes(q);
        const matchUser = o.createdByName.toLowerCase().includes(q);
        if (!matchCode && !matchSup && !matchUser) return false;
      }
      if (statusFilter !== 'ALL' && o.status !== statusFilter) {
        return false;
      }
      return true;
    });
  }, [orders, searchQuery, statusFilter]);

  const handleOpenDetail = (order: PurchaseOrderRecord) => {
    setSelectedOrder(order);
    setActionError(null);
    // DEF-FE-13: Khởi tạo số lượng nhận đợt tiếp theo bằng phần còn lại (expectedQty - receivedQty)
    const map: Record<string, number> = {};
    order.items.forEach((item) => {
      const remaining = Math.max(0, Number((item.expectedQty - item.receivedQty).toFixed(4)));
      map[item.ingredientId] = remaining;
    });
    setReceivedQtyMap(map);
  };

  const handleSubmitDraft = async (order: PurchaseOrderRecord) => {
    try {
      setProcessingId(order.id);
      setActionError(null);
      await onUpdateOrderStatus(order.id, 'SUBMITTED');
      if (selectedOrder?.id === order.id) {
        setSelectedOrder((prev) => (prev ? { ...prev, status: 'SUBMITTED' } : null));
      }
    } catch (err: any) {
      setActionError(err.message || 'Lỗi gửi duyệt phiếu nhập');
    } finally {
      setProcessingId(null);
    }
  };

  const handleApprove = async (order: PurchaseOrderRecord) => {
    try {
      setProcessingId(order.id);
      setActionError(null);
      await onUpdateOrderStatus(order.id, 'APPROVED');
      if (selectedOrder?.id === order.id) {
        setSelectedOrder((prev) => prev ? { ...prev, status: 'APPROVED' } : null);
      }
    } catch (err: any) {
      setActionError(err.message || 'Lỗi phê duyệt phiếu nhập');
    } finally {
      setProcessingId(null);
    }
  };

  const handleConfirmReceive = async (order: PurchaseOrderRecord) => {
    if (order.status === 'COMPLETED') {
      setActionError('Phiếu này đã nhận đủ hàng và hoàn tất.');
      return;
    }

    // Validation guard: 0 <= batchReceivedQty <= remainingQty (DEF-FE-13)
    let totalBatchQty = 0;
    for (const item of order.items) {
      const remaining = Math.max(0, Number((item.expectedQty - item.receivedQty).toFixed(4)));
      const rec = Number(receivedQtyMap[item.ingredientId] ?? remaining);
      if (isNaN(rec) || rec < 0) {
        setActionError(`Số lượng thực nhận của "${item.name}" không hợp lệ (không được nhỏ hơn 0).`);
        return;
      }
      if (rec > remaining) {
        setActionError(
          `Số lượng thực nhận đợt này của "${item.name}" (${rec} ${item.unit}) vượt quá số lượng còn lại (${remaining} ${item.unit}).`
        );
        return;
      }
      totalBatchQty += rec;
    }

    if (totalBatchQty <= 0) {
      setActionError('Vui lòng nhập số lượng thực nhận lớn hơn 0 cho ít nhất 1 mặt hàng.');
      return;
    }

    try {
      setProcessingId(order.id);
      setActionError(null);

      const payload = order.items
        .map((i) => {
          const remaining = Math.max(0, Number((i.expectedQty - i.receivedQty).toFixed(4)));
          return {
            ingredientId: i.ingredientId,
            receivedQty: Number(receivedQtyMap[i.ingredientId] ?? remaining),
            unitPrice: i.unitPrice,
          };
        })
        .filter((it) => it.receivedQty > 0);

      await onUpdateOrderStatus(order.id, 'RECEIVED', payload);
      setSelectedOrder(null);
    } catch (err: any) {
      setActionError(err.message || 'Lỗi xác nhận nhận hàng và cập nhật tồn kho');
    } finally {
      setProcessingId(null);
    }
  };

  // Guard check: is there any invalid quantity in receiving lines?
  const hasInvalidReceivedQty = useMemo(() => {
    if (
      !selectedOrder ||
      (selectedOrder.status !== 'APPROVED' && selectedOrder.status !== 'PARTIALLY_RECEIVED')
    ) {
      return false;
    }
    return selectedOrder.items.some((item) => {
      const remaining = Math.max(0, Number((item.expectedQty - item.receivedQty).toFixed(4)));
      const rec = Number(receivedQtyMap[item.ingredientId] ?? remaining);
      return isNaN(rec) || rec < 0 || rec > remaining;
    });
  }, [selectedOrder, receivedQtyMap]);

  const handleCancelOrder = async (order: PurchaseOrderRecord) => {
    if (order.isInventoryUpdated) {
      setActionError('Phiếu đã nhận hàng và ghi tăng kho, không thể hủy!');
      return;
    }
    if (!window.confirm(`Bạn có chắc chắn muốn hủy phiếu ${order.code}?`)) return;

    try {
      setProcessingId(order.id);
      setActionError(null);
      await onUpdateOrderStatus(order.id, 'CANCELLED');
      if (selectedOrder?.id === order.id) {
        setSelectedOrder((prev) => prev ? { ...prev, status: 'CANCELLED' } : null);
      }
    } catch (err: any) {
      setActionError(err.message || 'Lỗi hủy phiếu');
    } finally {
      setProcessingId(null);
    }
  };

  const getStatusBadge = (status: PurchaseOrderRecord['status']) => {
    switch (status) {
      case 'DRAFT':
        return (
          <span className="inline-block px-2 py-0.5 rounded text-[11px] font-semibold bg-[#777777]/10 text-[#777777] border border-[#777777]/30">
            Lưu nháp
          </span>
        );
      case 'SUBMITTED':
        return (
          <span className="inline-block px-2 py-0.5 rounded text-[11px] font-semibold bg-[#D69A24]/10 text-[#D69A24] border border-[#D69A24]/30">
            Chờ duyệt
          </span>
        );
      case 'APPROVED':
        return (
          <span className="inline-block px-2 py-0.5 rounded text-[11px] font-semibold bg-[#2563eb]/10 text-[#2563eb] border border-[#2563eb]/30">
            Đã duyệt / Chờ giao
          </span>
        );
      case 'PARTIALLY_RECEIVED':
        return (
          <span className="inline-block px-2 py-0.5 rounded text-[11px] font-semibold bg-[#D69A24]/10 text-[#D69A24] border border-[#D69A24]/30">
            Nhận một phần (Chờ đợt tiếp)
          </span>
        );
      case 'RECEIVED':
      case 'COMPLETED':
        return (
          <span className="inline-block px-2 py-0.5 rounded text-[11px] font-semibold bg-[#27834A]/10 text-[#27834A] border border-[#27834A]/30">
            Đã nhận hàng (Hoàn tất)
          </span>
        );
      case 'CANCELLED':
        return (
          <span className="inline-block px-2 py-0.5 rounded text-[11px] font-semibold bg-[#C73535]/10 text-[#C73535] border border-[#C73535]/30">
            Đã hủy
          </span>
        );
      default:
        return null;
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
              placeholder="Tìm theo mã phiếu, nhà cung cấp, người tạo..."
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              className="w-full pl-9 pr-3 py-1.5 text-[13px] bg-[#F7F7F7] border border-[#E5E5E5] rounded focus:bg-[#FFFFFF] focus:outline-none focus:border-[#8F2635] text-[#292929] placeholder-[#777777]"
            />
          </div>
        </div>

        <div className="flex items-center gap-2">
          <div className="flex items-center gap-1.5 text-xs text-[#777777]">
            <Filter className="w-3.5 h-3.5" />
            <span>Trạng thái:</span>
          </div>
          <select
            value={statusFilter}
            onChange={(e) => setStatusFilter(e.target.value)}
            className="py-1 px-2.5 text-[13px] bg-[#F7F7F7] border border-[#E5E5E5] rounded text-[#292929] focus:outline-none focus:border-[#8F2635] cursor-pointer"
          >
            <option value="ALL">Tất cả trạng thái ({orders.length})</option>
            <option value="SUBMITTED">Chờ duyệt</option>
            <option value="APPROVED">Đã duyệt (Chờ nhận)</option>
            <option value="PARTIALLY_RECEIVED">Nhận một phần</option>
            <option value="COMPLETED">Đã nhận hàng (Hoàn tất)</option>
            <option value="DRAFT">Lưu nháp</option>
            <option value="CANCELLED">Đã hủy</option>
          </select>

          <button
            onClick={onOpenCreateModal}
            className="px-3.5 py-1.5 bg-[#8F2635] hover:bg-[#78202C] text-[#FFFFFF] rounded text-xs font-semibold shadow-xs transition-colors flex items-center gap-1.5 cursor-pointer ml-2"
          >
            <Plus className="w-3.5 h-3.5" />
            <span>Tạo phiếu nhập mới</span>
          </button>
        </div>
      </div>

      {/* 2. Orders Table */}
      <div className="bg-[#FFFFFF] rounded border border-[#E5E5E5] shadow-xs overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-left text-[13px] border-collapse">
            <thead className="bg-[#F7F7F7] text-[#777777] font-semibold border-b border-[#E5E5E5]">
              <tr>
                <th className="py-2.5 px-3">Mã phiếu</th>
                <th className="py-2.5 px-3">Nhà cung cấp</th>
                <th className="py-2.5 px-3">Kho nhận</th>
                <th className="py-2.5 px-3">Ngày tạo</th>
                <th className="py-2.5 px-3">Người lập</th>
                <th className="py-2.5 px-3 text-center">Số món</th>
                <th className="py-2.5 px-3 text-right">Tổng giá trị</th>
                <th className="py-2.5 px-3 text-center">Trạng thái</th>
                <th className="py-2.5 px-3 text-right">Thao tác</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#E5E5E5]">
              {filteredOrders.length === 0 ? (
                <tr>
                  <td colSpan={9} className="py-12 text-center text-[#777777]">
                    <FileText className="w-8 h-8 text-[#E5E5E5] mx-auto mb-2" />
                    <p className="font-medium text-[#292929]">Không có phiếu nhập kho nào</p>
                    <p className="text-xs mt-1">Bấm "Tạo phiếu nhập mới" để bắt đầu quy trình nhập nguyên liệu cho kho.</p>
                  </td>
                </tr>
              ) : (
                filteredOrders.map((order) => (
                  <tr key={order.id} className="hover:bg-[#F7F7F7] transition-colors">
                    <td className="py-2.5 px-3 font-mono font-bold text-[#8F2635]">
                      {order.code}
                    </td>
                    <td className="py-2.5 px-3 font-medium text-[#292929]">
                      {order.supplierName}
                    </td>
                    <td className="py-2.5 px-3 text-xs text-[#777777]">
                      {order.branchName}
                    </td>
                    <td className="py-2.5 px-3 text-xs text-[#777777]">
                      {new Date(order.createdAt).toLocaleDateString('vi-VN')}
                    </td>
                    <td className="py-2.5 px-3 text-xs text-[#292929]">
                      {order.createdByName}
                    </td>
                    <td className="py-2.5 px-3 text-center font-mono font-medium text-[#292929]">
                      {order.totalItems}
                    </td>
                    <td className="py-2.5 px-3 text-right font-mono font-bold text-[#292929]">
                      {Number(order.totalAmount).toLocaleString('vi-VN')}đ
                    </td>
                    <td className="py-2.5 px-3 text-center">
                      {getStatusBadge(order.status)}
                    </td>
                    <td className="py-2.5 px-3 text-right">
                      <button
                        onClick={() => handleOpenDetail(order)}
                        className="py-1 px-2.5 bg-[#FFFFFF] hover:bg-[#F7F7F7] text-[#8F2635] border border-[#E5E5E5] rounded text-xs font-semibold shadow-2xs transition-colors inline-flex items-center gap-1 cursor-pointer"
                      >
                        <Eye className="w-3.5 h-3.5" />
                        <span>Xử lý</span>
                      </button>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* 3. Detail & Lifecycle Processing Modal */}
      {selectedOrder && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 p-4">
          <div className="bg-[#FFFFFF] rounded border border-[#E5E5E5] w-full max-w-3xl max-h-[92vh] flex flex-col shadow-lg overflow-hidden animate-in fade-in">
            {/* Modal Header */}
            <div className="p-4 border-b border-[#E5E5E5] flex items-center justify-between bg-[#F7F7F7]">
              <div>
                <div className="flex items-center gap-2">
                  <span className="font-mono text-xs font-bold text-[#8F2635] bg-[#8F2635]/10 px-2 py-0.5 rounded border border-[#8F2635]/20">
                    {selectedOrder.code}
                  </span>
                  <h2 className="text-base font-bold text-[#292929]">
                    Chi tiết & Tiến trình xử lý phiếu nhập
                  </h2>
                </div>
                <p className="text-xs text-[#777777] mt-0.5">
                  Đơn vị cung cấp: <strong>{selectedOrder.supplierName}</strong> • Kho nhận: {selectedOrder.branchName}
                </p>
              </div>

              <button
                onClick={() => setSelectedOrder(null)}
                className="p-1.5 text-[#777777] hover:text-[#292929] rounded hover:bg-[#E5E5E5] transition-colors cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            {/* Lifecycle Stages Breadcrumb (DRAFT -> SUBMITTED -> APPROVED -> RECEIVED -> COMPLETED) */}
            <div className="px-5 py-3 border-b border-[#E5E5E5] bg-[#FFFFFF] flex items-center justify-between text-xs overflow-x-auto gap-2">
              {[
                { stage: 'DRAFT', label: '1. Lưu nháp' },
                { stage: 'SUBMITTED', label: '2. Đã gửi duyệt' },
                { stage: 'APPROVED', label: '3. Đã phê duyệt' },
                { stage: 'RECEIVED', label: '4. Thực nhận hàng' },
                { stage: 'COMPLETED', label: '5. Hoàn tất / Tăng kho' },
              ].map((step, idx) => {
                const isCompleted = selectedOrder.status === 'COMPLETED';
                const isPassed =
                  (isCompleted && idx < 4) ||
                  (selectedOrder.status === 'RECEIVED' && idx < 3) ||
                  (selectedOrder.status === 'PARTIALLY_RECEIVED' && idx < 3) ||
                  (selectedOrder.status === 'APPROVED' && idx <= 2) ||
                  (selectedOrder.status === 'SUBMITTED' && idx <= 1) ||
                  (selectedOrder.status === 'DRAFT' && idx === 0);

                const isCurrent =
                  (selectedOrder.status === 'DRAFT' && idx === 0) ||
                  (selectedOrder.status === 'SUBMITTED' && idx === 1) ||
                  (selectedOrder.status === 'APPROVED' && idx === 2) ||
                  ((selectedOrder.status === 'RECEIVED' || selectedOrder.status === 'PARTIALLY_RECEIVED') && idx === 3);

                const isFinalDone = isCompleted && idx === 4;

                return (
                  <div key={step.stage} className="flex items-center gap-2 shrink-0">
                    <span
                      className={`font-semibold px-2 py-1 rounded ${
                        isFinalDone
                          ? 'bg-[#27834A] text-[#FFFFFF]'
                          : isCurrent
                          ? 'bg-[#8F2635] text-[#FFFFFF]'
                          : isPassed
                          ? 'bg-[#27834A]/10 text-[#27834A] border border-[#27834A]/30'
                          : 'bg-[#F7F7F7] text-[#777777]'
                      }`}
                    >
                      {step.label}
                    </span>
                    {idx < 4 && <ArrowRight className="w-3.5 h-3.5 text-[#777777]" />}
                  </div>
                );
              })}
            </div>

            {/* Modal Body */}
            <div className="p-5 overflow-y-auto flex-1 space-y-4 text-[13px]">
              {actionError && (
                <div className="p-3 bg-[#C73535]/10 border border-[#C73535]/30 text-[#C73535] rounded text-xs flex items-center gap-2">
                  <AlertCircle className="w-4 h-4 flex-shrink-0" />
                  <span>{actionError}</span>
                </div>
              )}

              {/* Status summary banner */}
              <div className="p-3 bg-[#F7F7F7] rounded border border-[#E5E5E5] flex flex-wrap items-center justify-between gap-3 text-xs">
                <div>
                  <span className="text-[#777777]">Người lập phiếu: </span>
                  <strong>{selectedOrder.createdByName}</strong>
                  <span className="text-[#777777] ml-3">Ngày tạo: </span>
                  <strong>{new Date(selectedOrder.createdAt).toLocaleString('vi-VN')}</strong>
                </div>
                <div>
                  <span className="text-[#777777]">Trạng thái kho: </span>
                  {selectedOrder.isInventoryUpdated ? (
                    <span className="font-bold text-[#27834A]">✓ Đã ghi tăng tồn kho</span>
                  ) : (
                    <span className="font-bold text-[#D69A24]">Chưa ghi tăng tồn kho</span>
                  )}
                </div>
              </div>

              {/* Line items table with Expected vs Received qty */}
              <div className="border border-[#E5E5E5] rounded overflow-hidden">
                <table className="w-full text-left text-xs">
                  <thead className="bg-[#F7F7F7] text-[#777777] font-semibold border-b border-[#E5E5E5]">
                    <tr>
                      <th className="py-2.5 px-3">Mã NL</th>
                      <th className="py-2.5 px-3">Tên nguyên liệu</th>
                      <th className="py-2.5 px-3 text-center">ĐVT</th>
                      <th className="py-2.5 px-3 text-right">SL Đặt</th>
                      <th className="py-2.5 px-3 text-right">SL Thực nhận</th>
                      <th className="py-2.5 px-3 text-right">Đơn giá</th>
                      <th className="py-2.5 px-3 text-right">Thành tiền</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#E5E5E5]">
                    {selectedOrder.items.map((item) => {
                      const canEditReceive =
                        selectedOrder.status === 'APPROVED' ||
                        selectedOrder.status === 'PARTIALLY_RECEIVED';
                      const remainingQty = Math.max(
                        0,
                        Number((item.expectedQty - item.receivedQty).toFixed(4))
                      );
                      const curReceived = receivedQtyMap[item.ingredientId] ?? remainingQty;

                      return (
                        <tr key={item.ingredientId} className="hover:bg-[#F7F7F7]">
                          <td className="py-2.5 px-3 font-mono font-medium text-[#292929]">
                            {item.code}
                          </td>
                          <td className="py-2.5 px-3 font-semibold text-[#292929]">
                            {item.name}
                          </td>
                          <td className="py-2.5 px-3 text-center text-[#777777]">
                            {item.unit}
                          </td>
                          <td className="py-2.5 px-3 text-right font-mono text-[#777777]">
                            {item.expectedQty} {item.unit}
                            {item.receivedQty > 0 && (
                              <div className="text-[10px] text-[#27834A]">
                                Đã nhận: {item.receivedQty}
                              </div>
                            )}
                          </td>
                          <td className="py-2.5 px-3 text-right">
                            {canEditReceive ? (
                              <div>
                                <input
                                  type="number"
                                  min="0"
                                  max={remainingQty}
                                  step="any"
                                  value={curReceived}
                                  onChange={(e) => {
                                    const val = Number(e.target.value);
                                    setReceivedQtyMap((prev) => ({
                                      ...prev,
                                      [item.ingredientId]: val,
                                    }));
                                  }}
                                  className={`w-20 h-7 px-1.5 text-right font-mono text-xs bg-[#FFFFFF] border rounded text-[#292929] ${
                                    curReceived > remainingQty || curReceived < 0
                                      ? 'border-[#C73535] text-[#C73535] focus:border-[#C73535]'
                                      : 'border-[#E5E5E5] focus:border-[#8F2635]'
                                  }`}
                                />
                                {curReceived > remainingQty && (
                                  <div className="text-[10px] text-[#C73535] mt-0.5 whitespace-nowrap">
                                    Vượt SL còn lại ({remainingQty})
                                  </div>
                                )}
                                {curReceived < 0 && (
                                  <div className="text-[10px] text-[#C73535] mt-0.5 whitespace-nowrap">
                                    Không được &lt; 0
                                  </div>
                                )}
                              </div>
                            ) : (
                              <span className="font-mono font-bold text-[#27834A]">
                                {item.receivedQty} {item.unit}
                              </span>
                            )}
                          </td>
                          <td className="py-2.5 px-3 text-right font-mono text-[#777777]">
                            {Number(item.unitPrice).toLocaleString('vi-VN')}đ
                          </td>
                          <td className="py-2.5 px-3 text-right font-mono font-bold text-[#292929]">
                            {((canEditReceive ? curReceived : (item.receivedQty > 0 ? item.receivedQty : item.expectedQty)) * Number(item.unitPrice)).toLocaleString('vi-VN')}đ
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>

              {/* Total summary */}
              <div className="flex items-center justify-between p-3 bg-[#F7F7F7] rounded border border-[#E5E5E5] text-xs">
                <span className="text-[#777777]">{selectedOrder.notes || 'Không có ghi chú thêm.'}</span>
                <div className="text-right">
                  <span className="text-[#777777] mr-2">Tổng giá trị thanh toán:</span>
                  <span className="text-base font-bold font-mono text-[#8F2635]">
                    {Number(selectedOrder.totalAmount).toLocaleString('vi-VN')} đ
                  </span>
                </div>
              </div>
            </div>

            {/* Modal Footer Actions */}
            <div className="p-4 border-t border-[#E5E5E5] bg-[#FFFFFF] flex items-center justify-between">
              <div>
                {selectedOrder.status !== 'COMPLETED' && selectedOrder.status !== 'CANCELLED' && (
                  <button
                    type="button"
                    onClick={() => handleCancelOrder(selectedOrder)}
                    disabled={processingId === selectedOrder.id}
                    className="text-xs text-[#C73535] hover:underline font-semibold cursor-pointer"
                  >
                    Hủy bỏ phiếu này
                  </button>
                )}
              </div>

              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => setSelectedOrder(null)}
                  className="px-4 py-2 border border-[#E5E5E5] bg-[#FFFFFF] hover:bg-[#F7F7F7] text-[#292929] rounded text-xs font-semibold cursor-pointer"
                >
                  Đóng
                </button>

                {/* Submit button if DRAFT (DEF-FE-13) */}
                {selectedOrder.status === 'DRAFT' && (
                  <button
                    type="button"
                    onClick={() => handleSubmitDraft(selectedOrder)}
                    disabled={processingId === selectedOrder.id}
                    className="px-4 py-2 bg-[#D69A24] hover:bg-[#b8831b] text-[#FFFFFF] rounded text-xs font-semibold shadow-xs flex items-center gap-1.5 cursor-pointer disabled:opacity-50"
                  >
                    <ArrowRight className="w-4 h-4" />
                    <span>Gửi duyệt phiếu</span>
                  </button>
                )}

                {/* Approve button if SUBMITTED (chỉ MANAGER / SUPER_ADMIN và khác người tạo theo nguyên tắc 4 mắt) */}
                {selectedOrder.status === 'SUBMITTED' && (() => {
                  const creatorId = (selectedOrder as any).createdById || (selectedOrder as any).createdBy?.id;
                  const isSelfCreated = Boolean(currentUserId && creatorId && creatorId === currentUserId);
                  if (canApprove && !isSelfCreated) {
                    return (
                      <button
                        type="button"
                        onClick={() => handleApprove(selectedOrder)}
                        disabled={processingId === selectedOrder.id}
                        className="px-4 py-2 bg-[#2563eb] hover:bg-[#1d4ed8] text-[#FFFFFF] rounded text-xs font-semibold shadow-xs flex items-center gap-1.5 cursor-pointer disabled:opacity-50"
                      >
                        <ShieldCheck className="w-4 h-4" />
                        <span>Phê duyệt phiếu nhập</span>
                      </button>
                    );
                  }
                  return (
                    <span className="px-3 py-2 bg-[#F7F7F7] border border-[#E5E5E5] text-[#777777] rounded text-xs font-medium">
                      {isSelfCreated
                        ? 'Chờ Quản lý khác phê duyệt (kiểm soát 4 mắt)'
                        : 'Đang chờ Quản lý phê duyệt'}
                    </span>
                  );
                })()}

                {/* Confirm receive button if APPROVED or PARTIALLY_RECEIVED (DEF-FE-13) */}
                {(selectedOrder.status === 'APPROVED' || selectedOrder.status === 'PARTIALLY_RECEIVED') && (
                  <button
                    type="button"
                    onClick={() => handleConfirmReceive(selectedOrder)}
                    disabled={processingId === selectedOrder.id || hasInvalidReceivedQty}
                    className="px-4 py-2 bg-[#27834A] hover:bg-[#206c3d] text-[#FFFFFF] rounded text-xs font-semibold shadow-xs flex items-center gap-1.5 cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed"
                    title={hasInvalidReceivedQty ? 'Vui lòng kiểm tra lại số lượng thực nhận (0 <= SL <= SL còn lại)' : ''}
                  >
                    <CheckCircle2 className="w-4 h-4" />
                    <span>
                      {selectedOrder.status === 'PARTIALLY_RECEIVED'
                        ? 'Nhận tiếp đợt hàng & Ghi tăng kho'
                        : 'Xác nhận nhận hàng & Ghi tăng tồn kho'}
                    </span>
                  </button>
                )}
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
