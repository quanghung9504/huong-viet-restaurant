import React, { useState, useEffect } from 'react';
import {
  Users,
  UtensilsCrossed,
  Bell,
  CheckCircle2,
  Plus,
  Send,
  Clock,
  Sparkles,
} from 'lucide-react';
import { api } from '../services/api';
import { getSocket } from '../services/socket';
import { Table, MenuItem, ServiceSession } from '../types';

export const WaiterPage: React.FC = () => {
  const [tables, setTables] = useState<Table[]>([]);
  const [selectedTableCode, setSelectedTableCode] = useState('B02');
  const [session, setSession] = useState<ServiceSession | null>(null);
  const [menuItems, setMenuItems] = useState<MenuItem[]>([]);
  const [quickDishId, setQuickDishId] = useState('');
  const [quickQty, setQuickQty] = useState(1);
  const [quickNotes, setQuickNotes] = useState('');
  const [loading, setLoading] = useState(false);
  const [waiterAlerts, setWaiterAlerts] = useState<string[]>([]);

  const loadData = async (tbl: string) => {
    try {
      setLoading(true);
      const [tbls, sess, items] = await Promise.all([
        api.getTables(),
        api.getTableSession(tbl),
        api.getMenuItems(),
      ]);
      setTables(tbls);
      setSession(sess);
      const realItems = items.filter((i) => !i.code.startsWith('ITEM-'));
      setMenuItems(realItems);
      if (realItems.length > 0 && !quickDishId) setQuickDishId(realItems[0].id);
    } catch (err) {
      console.error(err);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadData(selectedTableCode);

    const socket = getSocket();
    socket.emit('join:room', 'room_waiter');

    socket.on('notification:call_staff', (data: any) => {
      setWaiterAlerts((prev) => [
        `🔔 Bàn ${data.tableCode}: ${data.reason || 'Khách đang gọi nhân viên hỗ trợ'} (${new Date().toLocaleTimeString('vi-VN')})`,
        ...prev.slice(0, 5),
      ]);
    });

    socket.on('notification:walkin_checkin', (data: any) => {
      setWaiterAlerts((prev) => [
        `🍽️ Bàn ${data.tableCode} vừa có khách check-in (${data.guestCount} khách) — Ra bàn tiếp đón và hỗ trợ gọi món ngay!`,
        ...prev.slice(0, 5),
      ]);
    });

    socket.on('waiter:item_updated', (item: any) => {
      if (item.status === 'READY') {
        setWaiterAlerts((prev) => [
          `🍳 Món "${item.itemName}" của bàn ${item.order?.table?.code || ''} ĐÃ NẤU XONG! Vui lòng bưng ra.`,
          ...prev.slice(0, 5),
        ]);
        api.getTableSession(selectedTableCode).then((s) => setSession(s));
      }
    });

    return () => {
      socket.off('notification:call_staff');
      socket.off('notification:walkin_checkin');
      socket.off('waiter:item_updated');
    };
  }, [selectedTableCode]);

  const handleAddOrder = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!session || !quickDishId) return;
    try {
      setLoading(true);
      await api.createOrder({
        sessionId: session.id,
        items: [
          {
            menuItemId: quickDishId,
            quantity: quickQty,
            notes: quickNotes.trim() || undefined,
          },
        ],
      });
      setQuickNotes('');
      setQuickQty(1);
      const updatedSess = await api.getTableSession(selectedTableCode);
      setSession(updatedSess);
    } catch (err: any) {
      alert(err.message);
    } finally {
      setLoading(false);
    }
  };

  const handleMarkServed = async (itemId: string) => {
    try {
      await api.updateOrderItemStatus(itemId, 'SERVED');
      const updatedSess = await api.getTableSession(selectedTableCode);
      setSession(updatedSess);
    } catch (err: any) {
      alert(err.message);
    }
  };

  const currentOrders = session?.orders || [];
  const currentItems = currentOrders.flatMap((o: any) => o.orderItems || o.items || []);

  return (
    <div className="min-h-screen bg-stone-100 py-8 px-4 sm:px-6 lg:px-8">
      <div className="max-w-7xl mx-auto space-y-6">
        {/* Alerts Feed */}
        {waiterAlerts.length > 0 && (
          <div className="bg-amber-500 text-stone-950 p-4 rounded-2xl shadow-md space-y-1 animate-in fade-in">
            <div className="flex items-center gap-2 font-black text-sm uppercase tracking-wide">
              <Bell className="w-4 h-4 text-stone-950 animate-bounce" />
              Thông Báo Khẩn Bồi Bàn Realtime
            </div>
            {waiterAlerts.map((alt, idx) => (
              <div key={idx} className="text-xs font-semibold">
                • {alt}
              </div>
            ))}
          </div>
        )}

        {/* Header */}
        <div className="bg-white p-6 rounded-3xl border border-stone-200 shadow-sm flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div>
            <span className="text-xs font-bold text-brand-600 uppercase tracking-widest block mb-1">
              Giao Diện Bồi Bàn Phục Vụ
            </span>
            <h1 className="text-2xl sm:text-3xl font-bold font-display text-stone-900">
              Gọi Món & Bưng Món Ra Bàn
            </h1>
          </div>

          {/* Quick Table Switcher */}
          <div className="flex items-center gap-1.5 overflow-x-auto pb-1">
            {tables.map((t) => (
              <button
                key={t.id}
                onClick={() => {
                  setSelectedTableCode(t.code);
                  loadData(t.code);
                }}
                className={`px-3 py-1.5 rounded-xl text-xs font-mono font-bold transition-all ${
                  selectedTableCode === t.code
                    ? 'bg-brand-600 text-white shadow-sm'
                    : 'bg-stone-100 text-stone-700 hover:bg-stone-200'
                }`}
              >
                {t.code}
              </button>
            ))}
          </div>
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
          {/* Order Placement Box */}
          <div className="bg-white p-6 rounded-3xl border border-stone-200 shadow-sm">
            <h2 className="text-base font-bold text-stone-900 mb-4 flex items-center gap-2">
              <Plus className="w-5 h-5 text-brand-600" />
              Ghi Món Cho Bàn {selectedTableCode}
            </h2>

            <form onSubmit={handleAddOrder} className="space-y-4">
              <div>
                <label className="block text-xs font-semibold text-stone-700 mb-1">
                  Chọn Món Ăn
                </label>
                <select
                  value={quickDishId}
                  onChange={(e) => setQuickDishId(e.target.value)}
                  className="w-full h-11 px-3 text-xs rounded-xl bg-stone-50 border border-stone-300 text-stone-900 focus:outline-none focus:ring-2 focus:ring-brand-500"
                >
                  {menuItems.map((m) => (
                    <option key={m.id} value={m.id}>
                      {m.name} - {Number(m.basePrice).toLocaleString('vi-VN')}đ
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className="block text-xs font-semibold text-stone-700 mb-1">
                  Số Lượng
                </label>
                <div className="flex items-center gap-2">
                  {[1, 2, 3, 4, 5].map((q) => (
                    <button
                      key={q}
                      type="button"
                      onClick={() => setQuickQty(q)}
                      className={`h-9 w-9 rounded-xl text-xs font-bold font-mono border ${
                        quickQty === q
                          ? 'bg-brand-600 text-white border-brand-600'
                          : 'bg-stone-50 text-stone-700 border-stone-200'
                      }`}
                    >
                      {q}
                    </button>
                  ))}
                </div>
              </div>

              <div>
                <label className="block text-xs font-semibold text-stone-700 mb-1">
                  Ghi Chú Khách Dặn
                </label>
                <input
                  type="text"
                  placeholder="VD: Không hành lá, ít cay, thêm đá..."
                  value={quickNotes}
                  onChange={(e) => setQuickNotes(e.target.value)}
                  className="w-full h-11 px-3 text-xs rounded-xl bg-stone-50 border border-stone-300 text-stone-900"
                />
              </div>

              <button
                type="submit"
                disabled={loading}
                className="w-full py-3 bg-brand-600 hover:bg-brand-500 text-white rounded-xl text-xs font-bold shadow-md transition-all flex items-center justify-center gap-1.5"
              >
                <Send className="w-4 h-4" />
                Gửi Món Vào Bếp KDS
              </button>
            </form>
          </div>

          {/* Table Active Dishes & Serving Status */}
          <div className="lg:col-span-2 bg-white p-6 rounded-3xl border border-stone-200 shadow-sm">
            <h2 className="text-base font-bold text-stone-900 mb-4 flex items-center justify-between">
              <span>Danh Sách Món Tại Bàn {selectedTableCode}</span>
              <span className="text-xs text-stone-500 font-normal">
                Tổng: {currentItems.length} món
              </span>
            </h2>

            {currentItems.length === 0 ? (
              <div className="text-center py-12 text-stone-400 text-sm">
                Bàn này chưa gọi món nào.
              </div>
            ) : (
              <div className="space-y-3">
                {currentItems.map((itm: any, idx: number) => {
                  const isReady = itm.status === 'READY';
                  return (
                    <div
                      key={itm.id || idx}
                      className={`p-4 rounded-2xl border flex items-center justify-between gap-4 transition-all ${
                        isReady
                          ? 'bg-emerald-50/80 border-emerald-400 shadow-sm'
                          : 'bg-stone-50 border-stone-200'
                      }`}
                    >
                      <div>
                        <div className="flex items-center gap-2">
                          <span className="font-bold text-sm text-stone-900">
                            {itm.itemName}
                          </span>
                          <span className="text-xs font-bold font-mono text-brand-600">
                            x{itm.quantity}
                          </span>
                        </div>
                        {itm.notes && (
                          <span className="text-xs text-stone-500 italic block mt-0.5">
                            Ghi chú: {itm.notes}
                          </span>
                        )}
                        <span className="text-[11px] text-stone-400 block mt-1">
                          Trạng thái: <strong>{itm.status}</strong>
                        </span>
                      </div>

                      <div>
                        {isReady ? (
                          <button
                            onClick={() => handleMarkServed(itm.id)}
                            className="px-4 py-2 bg-emerald-600 hover:bg-emerald-500 text-white rounded-xl text-xs font-bold shadow-sm flex items-center gap-1.5 animate-pulse"
                          >
                            <CheckCircle2 className="w-4 h-4" />
                            Đã Bưng Ra Bàn
                          </button>
                        ) : itm.status === 'SERVED' ? (
                          <span className="text-xs font-bold text-stone-500 bg-stone-200 px-3 py-1 rounded-full">
                            Đã Lên Bàn
                          </span>
                        ) : (
                          <span className="text-xs font-bold text-amber-700 bg-amber-100 px-3 py-1 rounded-full">
                            Bếp Đang Nấu
                          </span>
                        )}
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
};
