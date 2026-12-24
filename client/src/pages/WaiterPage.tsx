import React, { useState, useEffect, useMemo, useCallback } from 'react';
import {
  Users,
  UtensilsCrossed,
  Bell,
  CheckCircle2,
  Plus,
  Send,
  Clock,
  Home,
  ChevronRight,
  RefreshCw,
  Search,
  Building2,
  AlertTriangle,
} from 'lucide-react';
import { api } from '../services/api';
import { getSocket } from '../services/socket';
import { useAuth } from '../context/AuthContext';
import { Table, MenuItem, ServiceSession } from '../types';

export const WaiterPage: React.FC = () => {
  const { user } = useAuth();
  const branchId = user?.branchId || undefined;
  const [tables, setTables] = useState<Table[]>([]);
  const [selectedTableCode, setSelectedTableCode] = useState<string>('');
  const [session, setSession] = useState<ServiceSession | null>(null);
  const [menuItems, setMenuItems] = useState<MenuItem[]>([]);
  const [quickDishId, setQuickDishId] = useState('');
  const [quickQty, setQuickQty] = useState(1);
  const [quickNotes, setQuickNotes] = useState('');
  const [loading, setLoading] = useState(false);
  const [markingItemId, setMarkingItemId] = useState<string | null>(null);
  const [waiterAlerts, setWaiterAlerts] = useState<string[]>([]);
  const [tableFilter, setTableFilter] = useState<string>('ALL');

  const loadData = useCallback(async (tableCodeToSelect?: string) => {
    try {
      setLoading(true);
      const [tbls, items] = await Promise.all([
        api.getTables(branchId),
        api.getMenuItems(),
      ]);
      setTables(tbls || []);

      const realItems = (items || []).filter((i) => !i.code?.startsWith('ITEM-'));
      setMenuItems(realItems);
      if (realItems.length > 0 && !quickDishId) setQuickDishId(realItems[0].id);

      // Xác định bàn được chọn trong đúng chi nhánh hiện tại
      const validExisting = (tbls || []).some((t) => t.code === selectedTableCode)
        ? selectedTableCode
        : '';
      const targetCode =
        tableCodeToSelect ||
        validExisting ||
        (tbls && tbls.length > 0 ? tbls[0].code : '');

      if (targetCode) {
        setSelectedTableCode(targetCode);
        const sess = await api.getTableSession(targetCode).catch(() => null);
        setSession(sess);
      } else {
        setSelectedTableCode('');
        setSession(null);
      }
    } catch (err) {
      console.error('Lỗi nạp dữ liệu bồi bàn:', err);
    } finally {
      setLoading(false);
    }
  }, [branchId, selectedTableCode, quickDishId]);

  useEffect(() => {
    setTables([]);
    setSession(null);
    setSelectedTableCode('');
    setWaiterAlerts([]);
  }, [branchId]);

  useEffect(() => {
    loadData();

    const socket = getSocket();
    const joinedRoom = branchId
      ? `room_waiter_${branchId}`
      : user?.role === 'SUPER_ADMIN'
      ? 'room_waiter'
      : null;
    if (joinedRoom) {
      socket.emit('join:room', joinedRoom);
    }

    const handleCallStaff = (data: any) => {
      setWaiterAlerts((prev) => [
        `Bàn ${data.tableCode}: ${data.reason || 'Khách gọi nhân viên hỗ trợ'} (${new Date().toLocaleTimeString('vi-VN')})`,
        ...prev.slice(0, 4),
      ]);
    };

    const handleWalkInCheckin = (data: any) => {
      setWaiterAlerts((prev) => [
        `Bàn ${data.tableCode} vừa check-in (${data.guestCount || 2} khách) — Ra tiếp đón và gọi món!`,
        ...prev.slice(0, 4),
      ]);
      loadData();
    };

    const handleItemUpdated = (item: any) => {
      if (item.status === 'READY') {
        setWaiterAlerts((prev) => [
          `Món "${item.itemName}" của bàn ${item.order?.session?.table?.code || item.order?.table?.code || ''} ĐÃ NẤU XONG! Vui lòng bưng ra bàn.`,
          ...prev.slice(0, 4),
        ]);
        if (selectedTableCode) {
          api.getTableSession(selectedTableCode).then((s) => setSession(s)).catch(() => {});
        }
      }
    };

    socket.on('notification:call_staff', handleCallStaff);
    socket.on('notification:walkin_checkin', handleWalkInCheckin);
    socket.on('waiter:item_updated', handleItemUpdated);
    socket.on('kitchen:item_updated', handleItemUpdated);

    return () => {
      if (joinedRoom) {
        socket.emit('leave:room', joinedRoom);
      }
      socket.off('notification:call_staff', handleCallStaff);
      socket.off('notification:walkin_checkin', handleWalkInCheckin);
      socket.off('waiter:item_updated', handleItemUpdated);
      socket.off('kitchen:item_updated', handleItemUpdated);
    };
  }, [selectedTableCode, branchId, user?.role]);

  const handleSelectTable = async (code: string) => {
    setSelectedTableCode(code);
    try {
      setLoading(true);
      const sess = await api.getTableSession(code).catch(() => null);
      setSession(sess);
    } finally {
      setLoading(false);
    }
  };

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
      setWaiterAlerts((prev) => [`Lỗi thêm món: ${err.message || 'Vui lòng thử lại'}`, ...prev.slice(0, 4)]);
    } finally {
      setLoading(false);
    }
  };

  const handleMarkServed = async (itemId: string) => {
    if (markingItemId === itemId) return;
    try {
      setMarkingItemId(itemId);
      await api.updateOrderItemStatus(itemId, 'SERVED');
      const updatedSess = await api.getTableSession(selectedTableCode);
      setSession(updatedSess);
    } catch (err: any) {
      setWaiterAlerts((prev) => [`Lỗi xác nhận món: ${err.message || 'Vui lòng thử lại'}`, ...prev.slice(0, 4)]);
    } finally {
      setMarkingItemId(null);
    }
  };

  const filteredTables = useMemo(() => {
    if (tableFilter === 'ALL') return tables;
    return tables.filter((t) => t.status === tableFilter);
  }, [tables, tableFilter]);

  const currentOrders = session?.orders || [];
  const currentItems = currentOrders.flatMap((o: any) => o.orderItems || o.items || []);

  return (
    <div className="min-h-screen bg-[#F7F7F7] p-4 sm:p-6 space-y-4 font-sans text-[#292929]">
      {/* 1. Alerts Feed */}
      {waiterAlerts.length > 0 && (
        <div className="bg-[#D69A24]/10 border border-[#D69A24]/30 rounded p-3 text-xs text-[#292929] space-y-1 shadow-2xs">
          <div className="flex items-center gap-1.5 font-bold uppercase tracking-wider text-[#8F2635]">
            <Bell className="w-3.5 h-3.5 text-[#8F2635]" />
            <span>Thông báo phục vụ</span>
          </div>
          {waiterAlerts.map((alt, idx) => (
            <div key={idx} className="text-xs text-[#292929] font-medium">
              • {alt}
            </div>
          ))}
        </div>
      )}

      {/* 2. Breadcrumbs */}
      <div className="flex items-center gap-1.5 text-xs text-[#777777]">
        <Home className="w-3.5 h-3.5 text-[#777777]" />
        <span>Hệ thống quản lý</span>
        <ChevronRight className="w-3 h-3 text-[#E5E5E5]" />
        <span className="font-semibold text-[#292929]">Bồi bàn phục vụ tại bàn</span>
      </div>

      {/* 3. Header Bar */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 bg-[#FFFFFF] p-5 rounded border border-[#E5E5E5] shadow-xs">
        <div>
          <div className="flex items-center gap-2.5">
            <UtensilsCrossed className="w-6 h-6 text-[#8F2635]" />
            <h1 className="text-2xl sm:text-[26px] font-bold text-[#292929] tracking-tight">
              Phục Vụ & Gọi Món Tại Bàn
            </h1>
          </div>
        </div>

        <button
          onClick={() => loadData(selectedTableCode)}
          disabled={loading}
          className="h-10 px-4 border border-[#E5E5E5] bg-[#FFFFFF] hover:bg-[#F7F7F7] text-[#292929] rounded text-sm font-semibold flex items-center gap-2 transition-colors cursor-pointer self-start sm:self-auto"
        >
          <RefreshCw className={`w-4 h-4 ${loading ? 'animate-spin' : ''}`} />
          <span>Làm mới</span>
        </button>
      </div>

      {/* 4. Sơ đồ chọn bàn (Quick Table Selector) */}
      <div className="bg-[#FFFFFF] p-4 rounded border border-[#E5E5E5] shadow-2xs space-y-3">
        <div className="flex items-center justify-between text-xs">
          <div className="font-semibold text-[#777777] uppercase tracking-wider">SƠ ĐỒ BÀN PHỤC VỤ</div>
          <div className="flex items-center gap-1.5">
            {['ALL', 'OCCUPIED', 'AVAILABLE', 'RESERVED'].map((st) => (
              <button
                key={st}
                onClick={() => setTableFilter(st)}
                className={`px-3 py-1 rounded text-xs font-semibold transition-colors cursor-pointer ${
                  tableFilter === st
                    ? 'bg-[#8F2635] text-[#FFFFFF]'
                    : 'bg-[#F7F7F7] text-[#777777] hover:bg-[#E5E5E5]'
                }`}
              >
                {st === 'ALL' ? 'Tất cả' : st === 'OCCUPIED' ? 'Đang ăn' : st === 'AVAILABLE' ? 'Trống' : 'Đặt trước'}
              </button>
            ))}
          </div>
        </div>

        <div className="flex items-center gap-2.5 overflow-x-auto pb-1">
          {filteredTables.map((t) => {
            const isSelected = selectedTableCode === t.code;
            const isOccupied = t.status === 'OCCUPIED';
            return (
              <button
                key={t.id}
                onClick={() => handleSelectTable(t.code)}
                className={`h-10 px-4 rounded border text-sm font-mono font-bold flex items-center gap-1.5 transition-colors cursor-pointer shrink-0 ${
                  isSelected
                    ? 'bg-[#8F2635] border-[#8F2635] text-[#FFFFFF]'
                    : isOccupied
                    ? 'bg-[#FFFFFF] border-[#8F2635] text-[#8F2635] hover:bg-[#8F2635]/5'
                    : 'bg-[#F7F7F7] border-[#E5E5E5] text-[#777777] hover:bg-[#E5E5E5]'
                }`}
              >
                <span>Bàn {t.code}</span>
                <span className="text-xs font-normal opacity-75 font-sans">
                  ({t.capacity}k)
                </span>
              </button>
            );
          })}
        </div>
      </div>

      {/* 5. Hai cột: Ghi món & Danh sách món bàn được chọn */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
        {/* Cột trái: Form gọi món nhanh */}
        <div className="bg-[#FFFFFF] p-5 rounded border border-[#E5E5E5] shadow-2xs space-y-4">
          <div className="pb-2.5 border-b border-[#E5E5E5] flex items-center justify-between">
            <h2 className="text-base font-bold text-[#292929] flex items-center gap-2">
              <Plus className="w-4 h-4 text-[#8F2635]" />
              <span>Ghi Món Bàn {selectedTableCode || '—'}</span>
            </h2>
            <span className="text-xs text-[#777777]">
              {session ? 'Phiên đang mở' : 'Chưa mở phiên'}
            </span>
          </div>

          {!session ? (
            <div className="p-6 text-center text-sm text-[#777777] space-y-2.5">
              <AlertTriangle className="w-7 h-7 text-[#D69A24] mx-auto mb-1" />
              <p className="font-semibold text-[#292929]">Bàn chưa có phiên phục vụ</p>
              <p className="text-xs">Khách cần quét mã QR, Lễ tân nhận bàn đặt trước, hoặc bấm mở bàn nếu là khách vãng lai ngồi vào bàn.</p>
              {selectedTableCode && (
                <button
                  type="button"
                  disabled={loading}
                  onClick={async () => {
                    try {
                      setLoading(true);
                      await api.requestWalkIn({
                        tableCode: selectedTableCode,
                        guestCount: 2,
                        branchId,
                      });
                      await loadData(selectedTableCode);
                    } catch (err: any) {
                      setWaiterAlerts((prev) => [`Lỗi mở bàn: ${err.message || 'Không thể mở bàn'}`, ...prev.slice(0, 4)]);
                    } finally {
                      setLoading(false);
                    }
                  }}
                  className="px-3.5 py-2 bg-[#0f766e] hover:bg-[#115e59] disabled:opacity-50 text-white rounded text-xs font-semibold cursor-pointer"
                >
                  Mở bàn phục vụ ngay (Walk-in)
                </button>
              )}
            </div>
          ) : (
            <form onSubmit={handleAddOrder} className="space-y-3.5 text-sm">
              <div>
                <label className="block text-xs text-[#777777] font-semibold uppercase mb-1.5">
                  Chọn món ăn:
                </label>
                <select
                  value={quickDishId}
                  onChange={(e) => setQuickDishId(e.target.value)}
                  className="w-full h-10 px-3 bg-[#F7F7F7] border border-[#E5E5E5] rounded text-sm text-[#292929] focus:outline-none focus:border-[#8F2635]"
                >
                  {menuItems.map((m) => (
                    <option key={m.id} value={m.id}>
                      {m.name} — {Number(m.basePrice).toLocaleString('vi-VN')} đ
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className="block text-xs text-[#777777] font-semibold uppercase mb-1.5">
                  Số lượng:
                </label>
                <div className="flex items-center gap-2">
                  {[1, 2, 3, 4, 5].map((q) => (
                    <button
                      key={q}
                      type="button"
                      onClick={() => setQuickQty(q)}
                      className={`h-10 w-10 rounded text-sm font-mono font-bold border transition-colors cursor-pointer ${
                        quickQty === q
                          ? 'bg-[#8F2635] text-[#FFFFFF] border-[#8F2635]'
                          : 'bg-[#F7F7F7] text-[#292929] border-[#E5E5E5] hover:bg-[#E5E5E5]'
                      }`}
                    >
                      {q}
                    </button>
                  ))}
                </div>
              </div>

              <div>
                <label className="block text-xs text-[#777777] font-semibold uppercase mb-1.5">
                  Ghi chú dặn bếp:
                </label>
                <input
                  type="text"
                  placeholder="VD: Không hành lá, ít cay, ăn liền..."
                  value={quickNotes}
                  onChange={(e) => setQuickNotes(e.target.value)}
                  className="w-full h-10 px-3 bg-[#F7F7F7] border border-[#E5E5E5] rounded text-sm text-[#292929] focus:outline-none focus:border-[#8F2635]"
                />
              </div>

              <button
                type="submit"
                disabled={loading || !quickDishId}
                className="w-full h-10 bg-[#8F2635] hover:bg-[#78202C] text-[#FFFFFF] rounded text-sm font-semibold shadow-xs transition-colors flex items-center justify-center gap-2 cursor-pointer disabled:opacity-50"
              >
                <Send className="w-4 h-4" />
                <span>Gửi món xuống bếp</span>
              </button>
            </form>
          )}
        </div>

        {/* Cột phải: Danh sách món tại bàn */}
        <div className="lg:col-span-2 bg-[#FFFFFF] p-5 rounded border border-[#E5E5E5] shadow-2xs space-y-3">
          <div className="pb-2.5 border-b border-[#E5E5E5] flex items-center justify-between">
            <div>
              <h2 className="text-base font-bold text-[#292929]">
                Món Đang Phục Vụ Tại Bàn {selectedTableCode || '—'}
              </h2>
              <span className="text-xs text-[#777777]">
                Tổng cộng: {currentItems.length} món ăn
              </span>
            </div>

            <span className="text-xs px-2.5 py-1 rounded bg-[#F7F7F7] border border-[#E5E5E5] font-mono text-[#777777]">
              {session?.orders?.length || 0} lượt order
            </span>
          </div>

          {currentItems.length === 0 ? (
            <div className="py-12 text-center text-sm text-[#777777]">
              Bàn này chưa gọi món ăn nào.
            </div>
          ) : (
            <div className="divide-y divide-[#E5E5E5]">
              {currentItems.map((itm: any, idx: number) => {
                const isReady = itm.status === 'READY';
                const isServed = itm.status === 'SERVED';
                return (
                  <div key={itm.id || idx} className="py-3 flex items-center justify-between">
                    <div>
                      <div className="flex items-center gap-2">
                        <span className="font-semibold text-sm text-[#292929]">
                          {itm.itemName || itm.menuItem?.name}
                        </span>
                        <span className="font-mono font-bold text-sm text-[#8F2635]">
                          x{itm.quantity}
                        </span>
                      </div>
                      {itm.notes && (
                        <span className="text-[11px] text-[#D69A24] block mt-0.5">
                          Ghi chú: {itm.notes}
                        </span>
                      )}
                      <span className="text-[10px] text-[#777777] block mt-0.5">
                        Trạng thái bếp: <strong>{itm.status}</strong>
                      </span>
                    </div>

                    <div>
                      {isReady ? (
                        <button
                          type="button"
                          disabled={markingItemId === itm.id}
                          onClick={() => handleMarkServed(itm.id)}
                          className="px-3 py-1 bg-[#27834A] hover:bg-[#206c3d] disabled:opacity-50 text-[#FFFFFF] rounded text-xs font-semibold shadow-xs flex items-center gap-1.5 transition-colors cursor-pointer"
                        >
                          <CheckCircle2 className="w-3.5 h-3.5" />
                          <span>{markingItemId === itm.id ? 'Đang cập nhật...' : 'Đã bưng ra bàn'}</span>
                        </button>
                      ) : isServed ? (
                        <span className="text-[11px] font-semibold text-[#27834A] bg-[#27834A]/10 px-2 py-0.5 rounded border border-[#27834A]/30">
                          Đã lên bàn
                        </span>
                      ) : (
                        <span className="text-[11px] font-semibold text-[#D69A24] bg-[#D69A24]/10 px-2 py-0.5 rounded border border-[#D69A24]/30">
                          Bếp đang làm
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
  );
};

export default WaiterPage;
