import React, { useState, useEffect } from 'react';
import {
  ChefHat,
  Clock,
  CheckCircle2,
  AlertTriangle,
  Flame,
  Volume2,
  RefreshCw,
  Sparkles,
} from 'lucide-react';
import { api } from '../services/api';
import { getSocket } from '../services/socket';
import { OrderItem } from '../types';

export const KitchenKDSPage: React.FC = () => {
  const [tickets, setTickets] = useState<OrderItem[]>([]);
  const [filterStatus, setFilterStatus] = useState<'all' | 'PENDING' | 'COOKING' | 'READY'>('all');
  const [loading, setLoading] = useState(true);
  const [alertNotice, setAlertNotice] = useState<string | null>(null);

  const loadKitchenTickets = async () => {
    try {
      setLoading(true);
      const data = await api.getKitchenActive();
      setTickets(data);
    } catch (err) {
      console.error(err);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadKitchenTickets();

    const socket = getSocket();
    socket.emit('join:room', 'room_kitchen');

    socket.on('kitchen:new_item', (data: any) => {
      setAlertNotice(`🔔 ĐƠN MỚI TỪ BÀN ${data.tableCode}!`);
      setTimeout(() => setAlertNotice(null), 4000);
      loadKitchenTickets();
    });

    socket.on('kitchen:item_updated', () => {
      loadKitchenTickets();
    });

    return () => {
      socket.off('kitchen:new_item');
      socket.off('kitchen:item_updated');
    };
  }, []);

  const handleUpdateStatus = async (itemId: string, newStatus: string) => {
    try {
      await api.updateOrderItemStatus(itemId, newStatus);
      loadKitchenTickets();
    } catch (err: any) {
      alert(err.message);
    }
  };

  const filteredTickets = tickets.filter((t) => {
    if (filterStatus !== 'all' && t.status !== filterStatus) return false;
    return true;
  });

  return (
    <div className="min-h-screen bg-stone-950 text-white p-4 sm:p-6 lg:p-8">
      {/* Realtime Alert Banner */}
      {alertNotice && (
        <div className="fixed top-24 left-1/2 -translate-x-1/2 z-50 bg-amber-500 text-stone-950 font-black px-6 py-3.5 rounded-2xl shadow-2xl text-base flex items-center gap-2 animate-bounce">
          <Flame className="w-5 h-5 text-stone-950" />
          {alertNotice}
        </div>
      )}

      {/* Header */}
      <div className="max-w-7xl mx-auto mb-8 flex flex-col sm:flex-row sm:items-center justify-between gap-4 border-b border-stone-800 pb-6">
        <div className="flex items-center gap-4">
          <div className="w-12 h-12 rounded-2xl bg-gradient-to-tr from-brand-600 to-amber-500 flex items-center justify-center text-white shadow-lg shadow-brand-500/20">
            <ChefHat className="w-7 h-7" />
          </div>
          <div>
            <div className="flex items-center gap-2">
              <h1 className="text-2xl sm:text-3xl font-black font-display tracking-wide">
                MÀN HÌNH BẾP REALTIME (KDS)
              </h1>
              <span className="w-2.5 h-2.5 rounded-full bg-emerald-500 animate-ping" />
            </div>
            <span className="text-xs text-stone-400">
              Cập nhật trực tiếp đơn món từ bồi bàn và mã QR của khách
            </span>
          </div>
        </div>

        {/* Filter Pills */}
        <div className="flex items-center gap-2">
          <button
            onClick={() => setFilterStatus('all')}
            className={`px-3 py-1.5 rounded-xl text-xs font-bold transition-all ${
              filterStatus === 'all'
                ? 'bg-white text-stone-950'
                : 'bg-stone-900 text-stone-400 hover:text-white'
            }`}
          >
            Tất Cả ({tickets.length})
          </button>
          <button
            onClick={() => setFilterStatus('PENDING')}
            className={`px-3 py-1.5 rounded-xl text-xs font-bold transition-all ${
              filterStatus === 'PENDING'
                ? 'bg-amber-500 text-stone-950'
                : 'bg-stone-900 text-stone-400 hover:text-white'
            }`}
          >
            Chờ Nấu ({tickets.filter((t) => t.status === 'PENDING').length})
          </button>
          <button
            onClick={() => setFilterStatus('COOKING')}
            className={`px-3 py-1.5 rounded-xl text-xs font-bold transition-all ${
              filterStatus === 'COOKING'
                ? 'bg-blue-500 text-white'
                : 'bg-stone-900 text-stone-400 hover:text-white'
            }`}
          >
            Đang Nấu ({tickets.filter((t) => t.status === 'COOKING').length})
          </button>
          <button
            onClick={() => setFilterStatus('READY')}
            className={`px-3 py-1.5 rounded-xl text-xs font-bold transition-all ${
              filterStatus === 'READY'
                ? 'bg-emerald-500 text-stone-950'
                : 'bg-stone-900 text-stone-400 hover:text-white'
            }`}
          >
            Nấu Xong ({tickets.filter((t) => t.status === 'READY').length})
          </button>

          <button
            onClick={loadKitchenTickets}
            className="p-2 rounded-xl bg-stone-800 hover:bg-stone-700 text-stone-300 ml-2"
            title="Tải lại"
          >
            <RefreshCw className={`w-4 h-4 ${loading ? 'animate-spin' : ''}`} />
          </button>
        </div>
      </div>

      {/* Ticket Grid */}
      <div className="max-w-7xl mx-auto">
        {filteredTickets.length === 0 ? (
          <div className="text-center py-24 bg-stone-900/50 rounded-3xl border border-stone-800 text-stone-500">
            <CheckCircle2 className="w-16 h-16 mx-auto mb-4 text-emerald-500 opacity-60" />
            <h3 className="text-lg font-bold text-stone-300">Không có món ăn nào đang chờ chế biến!</h3>
            <p className="text-xs text-stone-500 mt-1">Bếp đã hoàn thành xuất sắc toàn bộ đơn món hiện tại.</p>
          </div>
        ) : (
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-4">
            {filteredTickets.map((t) => {
              const tableCode = t.order?.table?.code || 'B02';
              const isPending = t.status === 'PENDING';
              const isCooking = t.status === 'COOKING';
              const isReady = t.status === 'READY';

              return (
                <div
                  key={t.id}
                  className={`rounded-2xl p-4 border flex flex-col justify-between transition-all ${
                    isPending
                      ? 'bg-stone-900 border-amber-500/50 shadow-lg shadow-amber-500/10'
                      : isCooking
                      ? 'bg-stone-900 border-blue-500/60 shadow-lg shadow-blue-500/10'
                      : 'bg-stone-900 border-emerald-500/60 shadow-lg shadow-emerald-500/10'
                  }`}
                >
                  <div>
                    {/* Header Strip */}
                    <div className="flex items-center justify-between pb-3 border-b border-stone-800 mb-3">
                      <div className="flex items-center gap-2">
                        <span className="px-2.5 py-1 rounded-lg bg-brand-600 font-mono font-black text-sm text-white">
                          {tableCode}
                        </span>
                        <span className="text-[11px] font-mono text-stone-400">
                          {t.order?.orderNumber || 'ORD-001'}
                        </span>
                      </div>

                      <span
                        className={`text-[10px] font-black uppercase px-2 py-0.5 rounded-full ${
                          isPending
                            ? 'bg-amber-500/20 text-amber-400 border border-amber-500/40'
                            : isCooking
                            ? 'bg-blue-500/20 text-blue-400 border border-blue-500/40'
                            : 'bg-emerald-500/20 text-emerald-400 border border-emerald-500/40'
                        }`}
                      >
                        {isPending ? 'Chờ Nấu' : isCooking ? 'Đang Nấu' : 'Sẵn Sàng'}
                      </span>
                    </div>

                    {/* Dish & Quantity */}
                    <div className="mb-3">
                      <div className="flex items-start justify-between gap-2">
                        <h3 className="font-extrabold text-lg text-white leading-tight">
                          {t.itemName}
                        </h3>
                        <span className="text-xl font-black font-mono text-brand-400 shrink-0">
                          x{t.quantity}
                        </span>
                      </div>

                      {t.variantName && (
                        <span className="text-xs text-amber-300 font-semibold block mt-1">
                          Biến thể: {t.variantName}
                        </span>
                      )}

                      {t.notes && (
                        <div className="mt-2 p-2 rounded-lg bg-stone-950 border border-stone-800 text-xs text-amber-400 font-medium">
                          Ghi chú: {t.notes}
                        </div>
                      )}
                    </div>
                  </div>

                  {/* Actions */}
                  <div className="pt-3 border-t border-stone-800 space-y-2">
                    {isPending && (
                      <button
                        onClick={() => handleUpdateStatus(t.id, 'COOKING')}
                        className="w-full py-2.5 rounded-xl bg-amber-500 hover:bg-amber-400 text-stone-950 font-black text-xs uppercase tracking-wider transition-all flex items-center justify-center gap-1.5 shadow-md"
                      >
                        <Flame className="w-4 h-4" />
                        Bắt Đầu Nấu
                      </button>
                    )}

                    {isCooking && (
                      <button
                        onClick={() => handleUpdateStatus(t.id, 'READY')}
                        className="w-full py-2.5 rounded-xl bg-emerald-500 hover:bg-emerald-400 text-stone-950 font-black text-xs uppercase tracking-wider transition-all flex items-center justify-center gap-1.5 shadow-md"
                      >
                        <CheckCircle2 className="w-4 h-4" />
                        Nấu Xong (Báo Bồi Bàn)
                      </button>
                    )}

                    {isReady && (
                      <button
                        onClick={() => handleUpdateStatus(t.id, 'SERVED')}
                        className="w-full py-2 rounded-xl bg-stone-800 hover:bg-stone-700 text-stone-300 font-bold text-xs uppercase tracking-wider transition-all"
                      >
                        Đã Ra Bàn (Lưu Lưu Trữ)
                      </button>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>
    </div>
  );
};
