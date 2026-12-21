import React, { useState, useEffect, useMemo, useCallback } from 'react';
import {
  ChefHat,
  Clock,
  CheckCircle2,
  AlertTriangle,
  Flame,
  RefreshCw,
  Home,
  ChevronRight,
  Filter,
  BellRing,
  UtensilsCrossed,
  ArrowRight,
} from 'lucide-react';
import { api } from '../services/api';
import { getSocket } from '../services/socket';
import { OrderItem } from '../types';
import { useAuth } from '../context/AuthContext';

export const KitchenKDSPage: React.FC = () => {
  const { user } = useAuth();
  const branchId = user?.branchId;
  const branchName = user?.branch?.name || (branchId === 'branch-002' ? 'Chi nhánh Quận 3' : 'Chi nhánh Quận 1');

  const [tickets, setTickets] = useState<OrderItem[]>([]);
  const [filterStatus, setFilterStatus] = useState<'all' | 'PENDING' | 'COOKING' | 'READY'>('all');
  const [loading, setLoading] = useState(true);
  const [alertNotice, setAlertNotice] = useState<string | null>(null);
  const [updatingId, setUpdatingId] = useState<string | null>(null);

  const loadKitchenTickets = useCallback(async () => {
    try {
      setLoading(true);
      const data = await api.getKitchenActive(branchId || undefined);
      setTickets(data || []);
    } catch (err) {
      console.error('Lỗi tải danh sách vé bếp:', err);
    } finally {
      setLoading(false);
    }
  }, [branchId]);

  useEffect(() => {
    loadKitchenTickets();

    const socket = getSocket();
    const joinedRoom = branchId
      ? `room_kitchen_${branchId}`
      : user?.role === 'SUPER_ADMIN'
      ? 'room_kitchen'
      : null;
    if (joinedRoom) {
      socket.emit('join:room', joinedRoom);
    }

    const handleNewItem = (data: any) => {
      setAlertNotice(`Đơn món mới từ bàn ${data.tableCode || '—'}!`);
      setTimeout(() => setAlertNotice(null), 5000);
      loadKitchenTickets();
    };

    const handleItemUpdated = () => {
      loadKitchenTickets();
    };

    socket.on('kitchen:new_item', handleNewItem);
    socket.on('kitchen:item_updated', handleItemUpdated);

    return () => {
      if (joinedRoom) {
        socket.emit('leave:room', joinedRoom);
      }
      socket.off('kitchen:new_item', handleNewItem);
      socket.off('kitchen:item_updated', handleItemUpdated);
    };
  }, [loadKitchenTickets, branchId, user?.role]);

  const handleUpdateStatus = async (itemId: string, newStatus: string) => {
    try {
      setUpdatingId(itemId);
      await api.updateOrderItemStatus(itemId, newStatus);
      await loadKitchenTickets();
    } catch (err: any) {
      setAlertNotice(err.message || 'Lỗi cập nhật trạng thái món ăn');
      setTimeout(() => setAlertNotice(null), 6000);
    } finally {
      setUpdatingId(null);
    }
  };

  const filteredTickets = useMemo(() => {
    if (filterStatus === 'all') return tickets;
    return tickets.filter((t) => t.status === filterStatus);
  }, [tickets, filterStatus]);

  const countPending = useMemo(() => tickets.filter((t) => t.status === 'PENDING').length, [tickets]);
  const countCooking = useMemo(() => tickets.filter((t) => t.status === 'COOKING').length, [tickets]);
  const countReady = useMemo(() => tickets.filter((t) => t.status === 'READY').length, [tickets]);

  // Tính thời gian chờ từ lúc tạo vé
  const getElapsedMinutes = (dateStr?: string | Date) => {
    if (!dateStr) return 0;
    const diff = Date.now() - new Date(dateStr).getTime();
    return Math.max(0, Math.floor(diff / 60000));
  };

  return (
    <div className="min-h-screen bg-[#F7F7F7] p-4 sm:p-6 space-y-4 font-sans text-[#292929]">
      {/* Realtime Alert Banner */}
      {alertNotice && (
        <div className="p-3 bg-[#D69A24]/10 border border-[#D69A24]/30 rounded text-xs text-[#292929] flex items-center justify-between shadow-2xs animate-in fade-in">
          <div className="flex items-center gap-2">
            <BellRing className="w-4 h-4 text-[#D69A24] flex-shrink-0" />
            <span className="font-semibold">{alertNotice}</span>
          </div>
          <button
            onClick={() => setAlertNotice(null)}
            className="text-xs text-[#777777] hover:text-[#292929] px-2 py-0.5 rounded cursor-pointer"
          >
            Đóng
          </button>
        </div>
      )}

      {/* 1. Breadcrumbs */}
      <div className="flex items-center gap-1.5 text-xs text-[#777777]">
        <Home className="w-3.5 h-3.5 text-[#777777]" />
        <span>Hệ thống quản lý</span>
        <ChevronRight className="w-3 h-3 text-[#E5E5E5]" />
        <span className="font-semibold text-[#292929]">Màn hình bếp</span>
      </div>

      {/* 2. Header Bar */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 bg-[#FFFFFF] p-5 rounded border border-[#E5E5E5] shadow-xs">
        <div>
          <div className="flex items-center gap-2.5 flex-wrap">
            <ChefHat className="w-6 h-6 text-[#8F2635]" />
            <h1 className="text-2xl sm:text-[26px] font-bold text-[#292929] tracking-tight">
              Màn hình bếp
            </h1>
            <span className="text-xs px-2.5 py-1 rounded bg-[#27834A]/10 text-[#27834A] border border-[#27834A]/30 font-semibold flex items-center gap-1.5">
              <span className="w-2 h-2 rounded-full bg-[#27834A]" />
              Đang kết nối
            </span>
            <span className="text-xs px-2.5 py-1 rounded bg-[#8F2635]/10 text-[#8F2635] border border-[#8F2635]/30 font-semibold">
              {branchName}
            </span>
          </div>
        </div>

        {/* Action Controls */}
        <div className="flex items-center gap-2">
          <button
            onClick={loadKitchenTickets}
            disabled={loading}
            className="h-10 px-4 border border-[#E5E5E5] bg-[#FFFFFF] hover:bg-[#F7F7F7] text-[#292929] rounded text-sm font-semibold flex items-center gap-2 transition-colors cursor-pointer"
            title="Làm mới dữ liệu vé bếp"
          >
            <RefreshCw className={`w-4 h-4 ${loading ? 'animate-spin' : ''}`} />
            <span>Làm mới</span>
          </button>
        </div>
      </div>

      {/* 3. Filter Tabs (Simple Business UI Pills) */}
      <div className="flex items-center gap-2.5 overflow-x-auto pb-1">
        {[
          { key: 'all', label: 'Tất cả món', count: tickets.length, color: 'text-[#292929]' },
          { key: 'PENDING', label: 'Chờ nấu', count: countPending, color: 'text-[#D69A24]' },
          { key: 'COOKING', label: 'Đang nấu', count: countCooking, color: 'text-[#2563eb]' },
          { key: 'READY', label: 'Nấu xong', count: countReady, color: 'text-[#27834A]' },
        ].map((f) => {
          const isActive = filterStatus === f.key;
          return (
            <button
              key={f.key}
              onClick={() => setFilterStatus(f.key as any)}
              className={`h-10 px-4 rounded border text-sm font-semibold flex items-center gap-2 transition-colors cursor-pointer ${
                isActive
                  ? 'bg-[#8F2635] border-[#8F2635] text-[#FFFFFF]'
                  : 'bg-[#FFFFFF] border-[#E5E5E5] text-[#777777] hover:bg-[#F7F7F7]'
              }`}
            >
              <span>{f.label}</span>
              <span
                className={`text-xs px-2 py-0.5 rounded font-mono font-bold ${
                  isActive ? 'bg-[#FFFFFF]/20 text-[#FFFFFF]' : 'bg-[#F7F7F7] text-[#292929]'
                }`}
              >
                {f.count}
              </span>
            </button>
          );
        })}
      </div>

      {/* 4. Ticket Grid */}
      {filteredTickets.length === 0 ? (
        <div className="p-12 text-center bg-[#FFFFFF] rounded border border-[#E5E5E5] shadow-xs space-y-2">
          <CheckCircle2 className="w-10 h-10 text-[#27834A] mx-auto opacity-70" />
          <h3 className="text-sm font-bold text-[#292929]">Không có món ăn nào đang chờ chế biến</h3>
          <p className="text-xs text-[#777777]">
            Hiện tại bếp đã hoàn thành xuất sắc toàn bộ các đơn món được gửi xuống.
          </p>
        </div>
      ) : (
        <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 lg:grid-cols-4 gap-3.5">
          {filteredTickets.map((t) => {
            const tableCode = t.order?.session?.table?.code || t.order?.table?.code || '—';
            const orderNumber = t.order?.orderNumber || 'ORD';
            const isPending = t.status === 'PENDING';
            const isCooking = t.status === 'COOKING';
            const isReady = t.status === 'READY';
            const elapsed = getElapsedMinutes((t as any).createdAt || t.cookingStartedAt);
            const isOverdue = elapsed >= 15;

            return (
              <div
                key={t.id}
                className={`bg-[#FFFFFF] rounded border p-4 shadow-2xs flex flex-col justify-between transition-colors ${
                  isPending
                    ? 'border-l-4 border-l-[#D69A24] border-[#E5E5E5]'
                    : isCooking
                    ? 'border-l-4 border-l-[#2563eb] border-[#E5E5E5]'
                    : 'border-l-4 border-l-[#27834A] border-[#E5E5E5]'
                }`}
              >
                <div>
                  {/* Card Header */}
                  <div className="flex items-center justify-between pb-3 border-b border-[#E5E5E5] mb-3">
                    <div className="flex items-center gap-2">
                      <span className="font-mono font-bold text-sm px-2.5 py-0.5 rounded bg-[#8F2635] text-[#FFFFFF]">
                        Bàn {tableCode}
                      </span>
                    </div>

                    <div className="flex items-center gap-2">
                      <span
                        className={`text-xs font-mono flex items-center gap-1 ${
                          isOverdue ? 'text-[#C73535] font-bold' : 'text-[#777777]'
                        }`}
                        title="Thời gian từ khi nhận đơn"
                      >
                        <Clock className="w-3.5 h-3.5" />
                        {elapsed}p
                      </span>

                      <span
                        className={`text-xs font-semibold px-2 py-0.5 rounded ${
                          isPending
                            ? 'bg-[#D69A24]/10 text-[#D69A24]'
                            : isCooking
                            ? 'bg-[#2563eb]/10 text-[#2563eb]'
                            : 'bg-[#27834A]/10 text-[#27834A]'
                        }`}
                      >
                        {isPending ? 'Chờ nấu' : isCooking ? 'Đang nấu' : 'Sẵn sàng'}
                      </span>
                    </div>
                  </div>

                  {/* Tên món & Số lượng */}
                  <div className="space-y-1.5 mb-3.5">
                    <div className="flex items-start justify-between gap-2">
                      <h3 className="font-semibold text-base text-[#292929] leading-snug">
                        {t.itemName}
                      </h3>
                      <span className="font-mono font-bold text-lg text-[#8F2635] flex-shrink-0">
                        x{t.quantity}
                      </span>
                    </div>

                    {t.variantName && (
                      <span className="text-xs text-[#777777] block">
                        Tùy chọn: {t.variantName}
                      </span>
                    )}

                    {t.notes && (
                      <div className="p-2.5 rounded bg-[#F7F7F7] border border-[#E5E5E5] text-xs text-[#D69A24] font-medium">
                        Ghi chú: {t.notes}
                      </div>
                    )}
                  </div>
                </div>

                {/* Card Action Buttons (Tuân thủ state machine Backend) */}
                <div className="pt-3 border-t border-[#E5E5E5]">
                  {isPending && (
                    <button
                      type="button"
                      disabled={updatingId === t.id}
                      onClick={() => handleUpdateStatus(t.id, 'COOKING')}
                      className="w-full h-10 bg-[#D69A24] hover:bg-[#b8831b] text-[#FFFFFF] rounded text-sm font-semibold shadow-xs flex items-center justify-center gap-2 transition-colors cursor-pointer disabled:opacity-50"
                    >
                      <Flame className="w-4 h-4" />
                      <span>{updatingId === t.id ? 'Đang xử lý...' : 'Bắt đầu nấu'}</span>
                    </button>
                  )}

                  {isCooking && (
                    <button
                      type="button"
                      disabled={updatingId === t.id}
                      onClick={() => handleUpdateStatus(t.id, 'READY')}
                      className="w-full h-10 bg-[#27834A] hover:bg-[#206c3d] text-[#FFFFFF] rounded text-sm font-semibold shadow-xs flex items-center justify-center gap-2 transition-colors cursor-pointer disabled:opacity-50"
                    >
                      <CheckCircle2 className="w-4 h-4" />
                      <span>{updatingId === t.id ? 'Đang xử lý...' : 'Nấu xong (Báo phục vụ)'}</span>
                    </button>
                  )}

                  {isReady && (
                    user?.role === 'CHEF' || user?.role === 'KITCHEN_STAFF' ? (
                      <div className="w-full h-10 bg-[#27834A]/10 border border-[#27834A]/30 text-[#27834A] rounded text-sm font-semibold flex items-center justify-center gap-2">
                        <CheckCircle2 className="w-4 h-4" />
                        <span>Đã báo phục vụ bưng ra bàn</span>
                      </div>
                    ) : (
                      <button
                        type="button"
                        disabled={updatingId === t.id}
                        onClick={() => handleUpdateStatus(t.id, 'SERVED')}
                        className="w-full h-10 bg-[#FFFFFF] hover:bg-[#F7F7F7] border border-[#E5E5E5] text-[#292929] rounded text-sm font-semibold shadow-2xs flex items-center justify-center gap-2 transition-colors cursor-pointer disabled:opacity-50"
                      >
                        <span>Đã bưng ra bàn (Hoàn tất)</span>
                      </button>
                    )
                  )}
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
};

export default KitchenKDSPage;
