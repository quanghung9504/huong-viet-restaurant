import React, { useState, useEffect, useMemo, useCallback, useRef } from 'react';
import {
  ChefHat,
  Clock,
  CheckCircle2,
  Flame,
  RefreshCw,
  BellRing,
  Maximize2,
  Minimize2,
} from 'lucide-react';
import { api } from '../services/api';
import { getSocket } from '../services/socket';
import { OrderItem } from '../types';
import { useAuth } from '../context/AuthContext';

export const KitchenKDSPage: React.FC = () => {
  const { user } = useAuth();
  const branchId = user?.branchId;
  const branchName = user?.branch?.name || (branchId === 'branch-002' ? 'Chi nhánh Quận 3' : 'Chi nhánh Quận 1');

  const containerRef = useRef<HTMLDivElement | null>(null);
  const [isFullscreen, setIsFullscreen] = useState(false);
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
    const onFsChange = () => {
      setIsFullscreen(Boolean(document.fullscreenElement));
    };
    document.addEventListener('fullscreenchange', onFsChange);
    return () => document.removeEventListener('fullscreenchange', onFsChange);
  }, []);

  const toggleFullscreen = async () => {
    try {
      if (!document.fullscreenElement && containerRef.current?.requestFullscreen) {
        await containerRef.current.requestFullscreen();
      } else if (document.fullscreenElement && document.exitFullscreen) {
        await document.exitFullscreen();
      }
    } catch {
      // Fallback: toggle local full-bleed presentation state if Fullscreen API blocked
      setIsFullscreen((prev) => !prev);
    }
  };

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

  const pendingTickets = useMemo(() => tickets.filter((t) => t.status === 'PENDING'), [tickets]);
  const cookingTickets = useMemo(() => tickets.filter((t) => t.status === 'COOKING'), [tickets]);
  const readyTickets = useMemo(() => tickets.filter((t) => t.status === 'READY'), [tickets]);

  const getElapsedMinutes = (dateStr?: string | Date) => {
    if (!dateStr) return 0;
    const diff = Date.now() - new Date(dateStr).getTime();
    return Math.max(0, Math.floor(diff / 60000));
  };

  const renderTicketCard = (t: OrderItem) => {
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
        className={`card-rms-hover rounded-lg p-4 flex flex-col justify-between border-l-4 ${
          isPending
            ? 'border-l-amber-500'
            : isCooking
            ? 'border-l-[#263B35]'
            : 'border-l-emerald-600'
        }`}
      >
        <div>
          {/* Ticket Header */}
          <div className="flex items-center justify-between gap-2 pb-3 border-b border-[#E5E5E5] mb-3">
            <div className="flex items-center gap-2 min-w-0">
              <span className="font-mono font-bold text-sm px-2.5 py-1 rounded-md bg-[#8F2635] text-white shrink-0">
                Bàn {tableCode}
              </span>
              <span className="text-xs font-mono text-[#777777] truncate">
                #{orderNumber}
              </span>
            </div>

            <span
              className={`text-xs font-mono px-2 py-0.5 rounded-md border flex items-center gap-1 shrink-0 ${
                isOverdue
                  ? 'bg-red-50 text-red-700 border-red-200 font-bold animate-pulse'
                  : 'bg-[#F7F7F7] text-[#292929] border-[#E5E5E5] font-medium'
              }`}
              title="Thời gian chờ từ lúc nhận đơn"
            >
              <Clock className="w-3.5 h-3.5" />
              {elapsed} phút
            </span>
          </div>

          {/* Item Info */}
          <div className="space-y-2 mb-4">
            <div className="flex items-start justify-between gap-3">
              <h4 className="font-semibold text-base text-[#292929] leading-snug">
                {t.itemName}
              </h4>
              <span className="font-mono font-bold text-xl text-[#8F2635] shrink-0">
                ×{t.quantity}
              </span>
            </div>

            {t.variantName && (
              <span className="text-xs text-[#777777] block">
                Tùy chọn: {t.variantName}
              </span>
            )}

            {t.notes && (
              <div className="p-2.5 rounded-md bg-amber-50 border border-amber-200 text-xs text-amber-900 font-medium">
                Ghi chú: {t.notes}
              </div>
            )}
          </div>
        </div>

        {/* Large Status Action Buttons */}
        <div className="pt-3 border-t border-[#E5E5E5]">
          {isPending && (
            <button
              type="button"
              disabled={updatingId === t.id}
              onClick={() => handleUpdateStatus(t.id, 'COOKING')}
              className="w-full h-11 bg-amber-600 hover:bg-amber-700 text-white rounded-md text-sm font-semibold flex items-center justify-center gap-2 transition-colors cursor-pointer disabled:opacity-50 shadow-sm"
            >
              <Flame className="w-4 h-4" />
              <span>{updatingId === t.id ? 'Đang xử lý...' : 'Bắt đầu chế biến'}</span>
            </button>
          )}

          {isCooking && (
            <button
              type="button"
              disabled={updatingId === t.id}
              onClick={() => handleUpdateStatus(t.id, 'READY')}
              className="w-full h-11 bg-emerald-600 hover:bg-emerald-700 text-white rounded-md text-sm font-semibold flex items-center justify-center gap-2 transition-colors cursor-pointer disabled:opacity-50 shadow-sm"
            >
              <CheckCircle2 className="w-4 h-4" />
              <span>{updatingId === t.id ? 'Đang xử lý...' : 'Sẵn sàng — Báo phục vụ'}</span>
            </button>
          )}

          {isReady && (
            user?.role === 'CHEF' || user?.role === 'KITCHEN_STAFF' ? (
              <div className="w-full h-11 bg-emerald-50 border border-emerald-200 text-emerald-800 rounded-md text-sm font-semibold flex items-center justify-center gap-2">
                <CheckCircle2 className="w-4 h-4" />
                <span>Đã báo phục vụ</span>
              </div>
            ) : (
              <button
                type="button"
                disabled={updatingId === t.id}
                onClick={() => handleUpdateStatus(t.id, 'SERVED')}
                className="btn-rms-secondary w-full h-11 rounded-md text-sm font-semibold flex items-center justify-center gap-2 cursor-pointer"
              >
                <span>Xác nhận đã phục vụ</span>
              </button>
            )
          )}
        </div>
      </div>
    );
  };

  const columns = [
    {
      key: 'PENDING' as const,
      title: 'Chờ chế biến',
      topBorder: 'border-t-4 border-t-amber-500',
      badgeStyle: 'bg-amber-50 text-amber-800 border-amber-200',
      items: pendingTickets,
    },
    {
      key: 'COOKING' as const,
      title: 'Đang chế biến',
      topBorder: 'border-t-4 border-t-[#263B35]',
      badgeStyle: 'bg-[#263B35]/10 text-[#263B35] border-[#263B35]/25',
      items: cookingTickets,
    },
    {
      key: 'READY' as const,
      title: 'Sẵn sàng',
      topBorder: 'border-t-4 border-t-emerald-600',
      badgeStyle: 'bg-emerald-50 text-emerald-800 border-emerald-200',
      items: readyTickets,
    },
  ];

  const visibleColumns = filterStatus === 'all' ? columns : columns.filter((c) => c.key === filterStatus);

  return (
    <div
      ref={containerRef}
      className={`space-y-4 font-sans text-[#292929] bg-[#F7F7F7] ${
        isFullscreen ? 'p-4 sm:p-6 min-h-screen overflow-y-auto' : ''
      }`}
    >
      {/* Realtime Alert Banner */}
      {alertNotice && (
        <div className="p-3 bg-amber-50 border border-amber-200 rounded-lg text-sm text-amber-900 flex items-center justify-between">
          <div className="flex items-center gap-2">
            <BellRing className="w-4 h-4 text-amber-700 shrink-0" />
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

      {/* Header Card */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 bg-white p-5 rounded-lg border border-[#E5E5E5] shadow-sm">
        <div className="flex items-center gap-3 flex-wrap">
          <div className="w-10 h-10 rounded-lg bg-[#263B35]/10 text-[#263B35] flex items-center justify-center shrink-0">
            <ChefHat className="w-5 h-5" />
          </div>
          <div>
            <div className="flex items-center gap-2 flex-wrap">
              <h1 className="text-[22px] sm:text-2xl font-semibold text-[#292929]">
                Màn hình Bếp KDS
              </h1>
              <span className="text-xs px-2.5 py-0.5 rounded-full bg-emerald-50 text-emerald-800 border border-emerald-200 font-medium inline-flex items-center gap-1.5">
                <span className="w-2 h-2 rounded-full bg-emerald-600 animate-pulse" />
                Realtime
              </span>
              <span className="text-xs px-2.5 py-0.5 rounded bg-[#F7F7F7] text-[#292929] border border-[#E5E5E5] font-medium">
                {branchName}
              </span>
            </div>
            <p className="text-xs text-[#777777] mt-0.5">
              Điều phối chế biến theo quy trình: Chờ chế biến → Đang chế biến → Sẵn sàng.
            </p>
          </div>
        </div>

        <div className="flex items-center gap-2.5 self-start sm:self-auto">
          <button
            type="button"
            onClick={toggleFullscreen}
            className="btn-rms-secondary h-10 px-3.5 rounded-md text-sm font-medium flex items-center gap-2 cursor-pointer"
            title={isFullscreen ? 'Thu gọn màn hình' : 'Hiển thị toàn màn hình KDS'}
          >
            {isFullscreen ? <Minimize2 className="w-4 h-4" /> : <Maximize2 className="w-4 h-4" />}
            <span>{isFullscreen ? 'Thoát toàn màn hình' : 'Toàn màn hình'}</span>
          </button>

          <button
            onClick={loadKitchenTickets}
            disabled={loading}
            className="btn-rms-primary h-10 px-4 rounded-md text-sm font-medium flex items-center gap-2 cursor-pointer"
          >
            <RefreshCw className={`w-4 h-4 ${loading ? 'animate-spin' : ''}`} />
            <span>Làm mới</span>
          </button>
        </div>
      </div>

      {/* Filter Tabs */}
      <div className="hv-tab-bar">
        {[
          { key: 'all', label: 'Hiển thị 3 cột', count: tickets.length },
          { key: 'PENDING', label: 'Chờ chế biến', count: pendingTickets.length },
          { key: 'COOKING', label: 'Đang chế biến', count: cookingTickets.length },
          { key: 'READY', label: 'Sẵn sàng', count: readyTickets.length },
        ].map((f) => {
          const isActive = filterStatus === f.key;
          return (
            <button
              key={f.key}
              onClick={() => setFilterStatus(f.key as any)}
              className={`hv-tab-btn cursor-pointer ${
                isActive ? 'hv-tab-active-brand' : ''
              }`}
            >
              <span>{f.label}</span>
              <span
                className={`text-xs px-2 py-0.5 rounded-full font-mono font-semibold ${
                  isActive ? 'bg-white/20 text-white' : 'bg-white text-[#263238] border border-[#E5E7EB]'
                }`}
              >
                {f.count}
              </span>
            </button>
          );
        })}
      </div>

      {/* KDS 3-Column Board */}
      <div
        className={`grid gap-4 items-start ${
          visibleColumns.length === 1 ? 'grid-cols-1' : 'grid-cols-1 lg:grid-cols-3'
        }`}
      >
        {visibleColumns.map((col) => (
          <div
            key={col.key}
            className={`bg-white rounded-lg border border-[#E5E5E5] shadow-sm flex flex-col min-h-[420px] ${col.topBorder}`}
          >
            <div className="px-4 py-3.5 border-b border-[#E5E5E5] flex items-center justify-between bg-[#F7F7F7]">
              <h2 className="text-base font-bold text-[#292929]">{col.title}</h2>
              <span className={`text-xs font-semibold px-2.5 py-0.5 rounded-full border ${col.badgeStyle}`}>
                {col.items.length} món
              </span>
            </div>

            <div className="p-3.5 space-y-3 flex-1">
              {col.items.length === 0 ? (
                <div className="py-12 text-center text-sm text-[#777777]">
                  Chưa có món nào ở trạng thái {col.title.toLowerCase()}.
                </div>
              ) : (
                <div
                  className={
                    visibleColumns.length === 1
                      ? 'grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3.5'
                      : 'space-y-3.5'
                  }
                >
                  {col.items.map(renderTicketCard)}
                </div>
              )}
            </div>
          </div>
        ))}
      </div>
    </div>
  );
};

export default KitchenKDSPage;
