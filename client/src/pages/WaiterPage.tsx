import React, { useState, useEffect, useMemo, useCallback } from 'react';
import {
  UtensilsCrossed,
  Bell,
  CheckCircle2,
  Plus,
  Minus,
  Trash2,
  Send,
  RefreshCw,
  Search,
  AlertTriangle,
  Users,
  ArrowRightLeft,
  X,
  QrCode,
} from 'lucide-react';
import { api } from '../services/api';
import { getSocket } from '../services/socket';
import { useAuth } from '../context/AuthContext';
import { Table, MenuItem, ServiceSession } from '../types';
import { TableQRModal } from '../components/TableQRModal';

interface StagedCartItem {
  menuItem: MenuItem;
  quantity: number;
  notes: string;
}

export const WaiterPage: React.FC = () => {
  const { user } = useAuth();
  const branchId = user?.branchId || undefined;
  const [tables, setTables] = useState<Table[]>([]);
  const [selectedTableCode, setSelectedTableCode] = useState<string>('');
  const [session, setSession] = useState<ServiceSession | null>(null);
  const [menuItems, setMenuItems] = useState<MenuItem[]>([]);
  const [categories, setCategories] = useState<Array<{ id: string; name: string }>>([]);
  const [selectedCategoryId, setSelectedCategoryId] = useState<string>('ALL');
  const [dishSearch, setDishSearch] = useState('');
  const [cart, setCart] = useState<StagedCartItem[]>([]);
  const [orderNotes, setOrderNotes] = useState('');
  const [loading, setLoading] = useState(false);
  const [sendingOrder, setSendingOrder] = useState(false);
  const [markingItemId, setMarkingItemId] = useState<string | null>(null);
  const [waiterAlerts, setWaiterAlerts] = useState<string[]>([]);
  const [tableFilter, setTableFilter] = useState<string>('ALL');
  const [showTransferModal, setShowTransferModal] = useState(false);
  const [showQRModal, setShowQRModal] = useState(false);
  const [transferTargetId, setTransferTargetId] = useState('');
  const [transferReason, setTransferReason] = useState('');
  const [transferring, setTransferring] = useState(false);

  const loadData = useCallback(
    async (tableCodeToSelect?: string) => {
      try {
        setLoading(true);
        const [tbls, items, cats] = await Promise.all([
          api.getTables(branchId),
          api.getMenuItems(),
          api.getMenuCategories().catch(() => []),
        ]);
        setTables(tbls || []);
        setCategories(cats || []);

        const realItems = (items || []).filter(
          (i) => !i.code?.startsWith('ITEM-') && i.isAvailable !== false
        );
        setMenuItems(realItems);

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
    },
    [branchId, selectedTableCode]
  );

  useEffect(() => {
    setTables([]);
    setSession(null);
    setSelectedTableCode('');
    setWaiterAlerts([]);
    setCart([]);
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

    const handleSessionTransferred = (payload: any) => {
      if (payload?.fromTableCode && payload?.toTableCode) {
        setWaiterAlerts((prev) => [
          `Phiên phục vụ đã chuyển từ bàn ${payload.fromTableCode} sang ${payload.toTableCode}.`,
          ...prev.slice(0, 4),
        ]);
      }
      loadData(selectedTableCode === payload?.fromTableCode ? payload?.toTableCode : selectedTableCode);
    };

    socket.on('notification:call_staff', handleCallStaff);
    socket.on('notification:walkin_checkin', handleWalkInCheckin);
    socket.on('waiter:item_updated', handleItemUpdated);
    socket.on('kitchen:item_updated', handleItemUpdated);
    socket.on('session:table_transferred', handleSessionTransferred);

    return () => {
      if (joinedRoom) {
        socket.emit('leave:room', joinedRoom);
      }
      socket.off('notification:call_staff', handleCallStaff);
      socket.off('notification:walkin_checkin', handleWalkInCheckin);
      socket.off('waiter:item_updated', handleItemUpdated);
      socket.off('kitchen:item_updated', handleItemUpdated);
      socket.off('session:table_transferred', handleSessionTransferred);
    };
  }, [selectedTableCode, branchId, user?.role]);

  const handleSelectTable = async (code: string) => {
    setSelectedTableCode(code);
    setCart([]);
    try {
      setLoading(true);
      const sess = await api.getTableSession(code).catch(() => null);
      setSession(sess);
    } finally {
      setLoading(false);
    }
  };

  const handleAddToCart = (dish: MenuItem) => {
    setCart((prev) => {
      const existing = prev.find((c) => c.menuItem.id === dish.id);
      if (existing) {
        return prev.map((c) =>
          c.menuItem.id === dish.id ? { ...c, quantity: c.quantity + 1 } : c
        );
      }
      return [...prev, { menuItem: dish, quantity: 1, notes: '' }];
    });
  };

  const handleUpdateCartQty = (dishId: string, delta: number) => {
    setCart((prev) =>
      prev
        .map((c) => (c.menuItem.id === dishId ? { ...c, quantity: c.quantity + delta } : c))
        .filter((c) => c.quantity > 0)
    );
  };

  const handleUpdateCartNote = (dishId: string, notes: string) => {
    setCart((prev) =>
      prev.map((c) => (c.menuItem.id === dishId ? { ...c, notes } : c))
    );
  };

  const handleRemoveFromCart = (dishId: string) => {
    setCart((prev) => prev.filter((c) => c.menuItem.id !== dishId));
  };

  const cartTotal = useMemo(
    () => cart.reduce((sum, c) => sum + Number(c.menuItem.basePrice || 0) * c.quantity, 0),
    [cart]
  );

  const handleSendOrder = async () => {
    if (!session || cart.length === 0 || sendingOrder) return;
    try {
      setSendingOrder(true);
      await api.createOrder({
        sessionId: session.id,
        items: cart.map((c, idx) => {
          const itemNote = c.notes.trim();
          const fallbackNote = idx === 0 && orderNotes.trim() ? orderNotes.trim() : '';
          const combined = [itemNote, fallbackNote].filter(Boolean).join(' • ');
          return {
            menuItemId: c.menuItem.id,
            quantity: c.quantity,
            notes: combined || undefined,
          };
        }),
      });
      setCart([]);
      setOrderNotes('');
      const updatedSess = await api.getTableSession(selectedTableCode);
      setSession(updatedSess);
    } catch (err: any) {
      setWaiterAlerts((prev) => [
        `Lỗi gửi Order: ${err.message || 'Vui lòng thử lại'}`,
        ...prev.slice(0, 4),
      ]);
    } finally {
      setSendingOrder(false);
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
      setWaiterAlerts((prev) => [
        `Lỗi xác nhận món: ${err.message || 'Vui lòng thử lại'}`,
        ...prev.slice(0, 4),
      ]);
    } finally {
      setMarkingItemId(null);
    }
  };

  const filteredTables = useMemo(() => {
    if (tableFilter === 'ALL') return tables;
    return tables.filter((t) => t.status === tableFilter);
  }, [tables, tableFilter]);

  const filteredMenu = useMemo(() => {
    return menuItems.filter((item) => {
      const matchCat =
        selectedCategoryId === 'ALL' || item.categoryId === selectedCategoryId;
      const q = dishSearch.trim().toLowerCase();
      const matchSearch =
        !q ||
        item.name.toLowerCase().includes(q) ||
        (item.code && item.code.toLowerCase().includes(q));
      return matchCat && matchSearch;
    });
  }, [menuItems, selectedCategoryId, dishSearch]);

  const currentOrders = session?.orders || [];
  const currentItems = currentOrders.flatMap((o: any) => o.orderItems || o.items || []);

  const getTableBadge = (status: string) => {
    switch (status) {
      case 'OCCUPIED':
        return { label: 'Đang sử dụng', style: 'bg-red-50 text-red-700 border-red-200' };
      case 'RESERVED':
        return { label: 'Đặt trước', style: 'bg-amber-50 text-amber-800 border-amber-200' };
      default:
        return { label: 'Còn trống', style: 'bg-emerald-50 text-emerald-800 border-emerald-200' };
    }
  };

  return (
    <div className="space-y-4 font-sans text-[#292929]">
      {/* Alerts Feed */}
      {waiterAlerts.length > 0 && (
        <div className="bg-amber-50 border border-amber-200 rounded-lg p-3 text-xs text-amber-900 space-y-1">
          <div className="flex items-center gap-1.5 font-semibold text-[#8F2635]">
            <Bell className="w-3.5 h-3.5" />
            <span>Thông báo phục vụ</span>
          </div>
          {waiterAlerts.map((alt, idx) => (
            <div key={idx} className="text-xs text-[#292929]">
              • {alt}
            </div>
          ))}
        </div>
      )}

      {/* Header Card */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 bg-white p-5 rounded-lg border border-[#E5E5E5] shadow-sm">
        <div className="flex items-center gap-3">
          <div className="w-10 h-10 rounded-lg bg-[#8F2635]/10 text-[#8F2635] flex items-center justify-center shrink-0">
            <UtensilsCrossed className="w-5 h-5" />
          </div>
          <div>
            <h1 className="text-[22px] sm:text-2xl font-semibold text-[#292929]">
              Nhân viên phục vụ & Gọi món
            </h1>
            <p className="text-xs text-[#777777] mt-0.5">
              1. Chọn bàn bên trái • 2. Chọn món ở thực đơn giữa • 3. Kiểm tra giỏ món và gửi xuống bếp.
            </p>
          </div>
        </div>

        <button
          onClick={() => loadData(selectedTableCode)}
          disabled={loading}
          className="btn-rms-secondary h-10 px-4 rounded-md text-sm font-medium flex items-center gap-2 cursor-pointer self-start sm:self-auto"
        >
          <RefreshCw className={`w-4 h-4 ${loading ? 'animate-spin' : ''}`} />
          <span>Làm mới</span>
        </button>
      </div>

      {/* 3-ZONE WORKSPACE: 1. Chọn bàn (3 cols) | 2. Thực đơn (5 cols) | 3. Giỏ món & Đơn hàng (4 cols) */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 items-start">
        {/* ZONE 1: KHU VỰC CHỌN BÀN */}
        <div className="lg:col-span-3 bg-white p-4 rounded-lg border border-[#E5E5E5] shadow-sm space-y-3">
          <div className="pb-2.5 border-b border-[#E5E5E5]">
            <h2 className="text-base font-semibold text-[#292929]">
              1. Khu vực chọn bàn
            </h2>
            <p className="text-xs text-[#777777]">Chọn bàn để mở hoặc gọi món</p>
          </div>

          <div className="flex flex-wrap gap-1.5">
            {[
              { key: 'ALL', label: `Tất cả (${tables.length})` },
              { key: 'OCCUPIED', label: 'Đang sử dụng' },
              { key: 'AVAILABLE', label: 'Còn trống' },
              { key: 'RESERVED', label: 'Đặt trước' },
            ].map((st) => (
              <button
                key={st.key}
                type="button"
                onClick={() => setTableFilter(st.key)}
                className={`px-2.5 py-1 rounded text-xs font-medium transition-colors cursor-pointer ${
                  tableFilter === st.key
                    ? 'bg-[#263B35] text-white'
                    : 'bg-[#F7F7F7] text-[#777777] hover:text-[#292929] border border-[#E5E5E5]'
                }`}
              >
                {st.label}
              </button>
            ))}
          </div>

          <div className="grid grid-cols-2 lg:grid-cols-1 xl:grid-cols-2 gap-2 max-h-[560px] overflow-y-auto pr-0.5">
            {filteredTables.map((t) => {
              const isSelected = selectedTableCode === t.code;
              const badge = getTableBadge(t.status);
              return (
                <button
                  key={t.id}
                  type="button"
                  onClick={() => handleSelectTable(t.code)}
                  className={`p-3 rounded-lg border text-left transition-all cursor-pointer flex flex-col justify-between gap-2 ${
                    isSelected
                      ? 'bg-[#8F2635] border-[#8F2635] text-white shadow-sm'
                      : 'bg-white border-[#E5E5E5] hover:border-[#8F2635]/50 hover:bg-[#F7F7F7] text-[#292929]'
                  }`}
                >
                  <div className="flex items-center justify-between gap-1 w-full">
                    <span className="font-mono font-bold text-sm">Bàn {t.code}</span>
                    <span
                      className={`text-[11px] inline-flex items-center gap-1 ${
                        isSelected ? 'text-white/85' : 'text-[#777777]'
                      }`}
                    >
                      <Users className="w-3 h-3" />
                      {t.capacity}
                    </span>
                  </div>
                  <span
                    className={`inline-block w-fit text-[10px] font-semibold px-2 py-0.5 rounded border ${
                      isSelected ? 'bg-white/20 text-white border-white/30' : badge.style
                    }`}
                  >
                    {badge.label}
                  </span>
                </button>
              );
            })}
          </div>
        </div>

        {/* ZONE 2: KHU VỰC THỰC ĐƠN */}
        <div className="lg:col-span-5 bg-white p-4 rounded-lg border border-[#E5E5E5] shadow-sm space-y-3.5">
          <div className="pb-2.5 border-b border-[#E5E5E5] space-y-2.5">
            <div className="flex items-center justify-between gap-2">
              <h2 className="text-base font-semibold text-[#292929]">
                2. Khu vực thực đơn
              </h2>
              <span className="text-xs text-[#777777]">{filteredMenu.length} món</span>
            </div>
            <div className="relative">
              <Search className="w-4 h-4 text-[#777777] absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                placeholder="Tìm kiếm theo tên hoặc mã món..."
                value={dishSearch}
                onChange={(e) => setDishSearch(e.target.value)}
                className="w-full h-9 pl-9 pr-3 rounded-md bg-[#F7F7F7] border border-[#E5E5E5] text-sm text-[#292929] focus:bg-white focus:outline-none focus:border-[#8F2635]"
              />
            </div>
          </div>

          {/* Categories */}
          <div className="flex flex-wrap items-center gap-1.5 pb-1">
            <button
              type="button"
              onClick={() => setSelectedCategoryId('ALL')}
              className={`px-3 py-1 rounded-md text-xs font-medium transition-colors cursor-pointer ${
                selectedCategoryId === 'ALL'
                  ? 'bg-[#8F2635] text-white'
                  : 'bg-[#F7F7F7] text-[#777777] hover:text-[#292929] border border-[#E5E5E5]'
              }`}
            >
              Tất cả
            </button>
            {categories.map((cat) => (
              <button
                key={cat.id}
                type="button"
                onClick={() => setSelectedCategoryId(cat.id)}
                className={`px-3 py-1 rounded-md text-xs font-medium transition-colors cursor-pointer ${
                  selectedCategoryId === cat.id
                    ? 'bg-[#8F2635] text-white'
                    : 'bg-[#F7F7F7] text-[#777777] hover:text-[#292929] border border-[#E5E5E5]'
                }`}
              >
                {cat.name}
              </button>
            ))}
          </div>

          {/* Dishes Grid */}
          {filteredMenu.length === 0 ? (
            <div className="py-10 text-center text-sm text-[#777777]">
              Không tìm thấy món ăn phù hợp.
            </div>
          ) : (
            <div className="space-y-2.5 max-h-[540px] overflow-y-auto pr-1">
              {filteredMenu.map((dish) => (
                <div
                  key={dish.id}
                  className="group card-rms-hover p-2.5 rounded-lg flex items-center gap-3"
                >
                  <div className="w-16 h-16 rounded-md overflow-hidden shrink-0 border border-[#E5E5E5] bg-[#F7F7F7]">
                    <img
                      src={dish.imageUrl || '/images/dishes/goi-cuon.jpg'}
                      alt={dish.name}
                      onError={(e) => {
                        (e.currentTarget as HTMLImageElement).src = '/images/dishes/goi-cuon.jpg';
                      }}
                      className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-300"
                    />
                  </div>
                  <div className="flex-1 min-w-0">
                    <div className="font-semibold text-sm text-[#292929] truncate">
                      {dish.name}
                    </div>
                    <div className="text-xs text-[#777777] font-mono mt-0.5">
                      {dish.code}
                    </div>
                    <div className="text-sm font-bold text-[#8F2635] font-mono mt-0.5">
                      {Number(dish.basePrice).toLocaleString('vi-VN')} đ
                    </div>
                  </div>
                  <button
                    type="button"
                    disabled={!session}
                    onClick={() => handleAddToCart(dish)}
                    title={session ? 'Thêm vào giỏ món' : 'Cần mở bàn trước khi thêm món'}
                    className="btn-rms-primary h-9 px-3 rounded-md text-xs font-semibold flex items-center gap-1 shrink-0 cursor-pointer"
                  >
                    <Plus className="w-3.5 h-3.5" />
                    <span>Thêm</span>
                  </button>
                </div>
              ))}
            </div>
          )}
        </div>

        {/* ZONE 3: KHU VỰC GIỎ MÓN VÀ ĐƠN HÀNG */}
        <div className="lg:col-span-4 space-y-4">
          {/* Staged Cart Box */}
          <div className="bg-white p-4 rounded-lg border border-[#E5E5E5] shadow-sm space-y-3.5">
            <div className="pb-2.5 border-b border-[#E5E5E5] flex items-center justify-between gap-2">
              <div>
                <h2 className="text-base font-semibold text-[#292929]">
                  3. Giỏ món — Bàn {selectedTableCode || '—'}
                </h2>
                <span className="text-xs text-[#777777]">
                  {session ? 'Phiên phục vụ đang mở' : 'Bàn chưa mở phiên phục vụ'}
                </span>
              </div>
              <div className="flex items-center gap-1.5 shrink-0">
                {session?.sessionToken && selectedTableCode && (
                  <button
                    type="button"
                    onClick={() => setShowQRModal(true)}
                    className="px-2 py-1 rounded border border-[#263B35]/30 bg-[#263B35]/5 hover:bg-[#263B35]/10 text-[#263B35] text-xs font-semibold inline-flex items-center gap-1 cursor-pointer"
                    title="Hiển thị & in mã QR cho khách tại bàn"
                  >
                    <QrCode className="w-3 h-3" />
                    <span>QR Bàn</span>
                  </button>
                )}
                {session?.status === 'OPEN' && (
                  <button
                    type="button"
                    onClick={() => {
                      setTransferTargetId('');
                      setTransferReason('');
                      setShowTransferModal(true);
                    }}
                    className="px-2 py-1 rounded border border-amber-300 bg-amber-50 hover:bg-amber-100 text-amber-900 text-xs font-semibold inline-flex items-center gap-1 cursor-pointer"
                    title="Chuyển bàn cho phiên đang phục vụ"
                  >
                    <ArrowRightLeft className="w-3 h-3" />
                    <span>Chuyển bàn</span>
                  </button>
                )}
                <span
                  className={`text-xs px-2 py-0.5 rounded font-medium border ${
                    session
                      ? 'bg-emerald-50 text-emerald-800 border-emerald-200'
                      : 'bg-gray-100 text-gray-700 border-gray-300'
                  }`}
                >
                  {session ? 'Sẵn sàng gọi món' : 'Chưa mở bàn'}
                </span>
              </div>
            </div>

            {!session ? (
              <div className="p-5 text-center text-sm text-[#777777] space-y-2.5 bg-[#F7F7F7] rounded-md border border-[#E5E5E5]">
                <AlertTriangle className="w-7 h-7 text-amber-600 mx-auto" />
                <p className="font-medium text-[#292929]">Bàn chưa có phiên phục vụ</p>
                <p className="text-xs">
                  Khách quét mã QR, Lễ tân nhận bàn, hoặc bấm mở bàn Walk-in để bắt đầu gọi món.
                </p>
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
                        setWaiterAlerts((prev) => [
                          `Lỗi mở bàn: ${err.message || 'Không thể mở bàn'}`,
                          ...prev.slice(0, 4),
                        ]);
                      } finally {
                        setLoading(false);
                      }
                    }}
                    className="btn-rms-primary px-4 py-2 rounded-md text-xs font-semibold cursor-pointer"
                  >
                    Mở bàn phục vụ ngay (Walk-in)
                  </button>
                )}
              </div>
            ) : (
              <>
                {cart.length === 0 ? (
                  <div className="py-6 text-center text-xs text-[#777777] bg-[#F7F7F7] rounded-md border border-dashed border-[#E5E5E5]">
                    Chọn món ở khu vực thực đơn để thêm vào giỏ món.
                  </div>
                ) : (
                  <div className="space-y-2.5 max-h-72 overflow-y-auto pr-1">
                    {cart.map((c) => {
                      const unitPrice = Number(c.menuItem.basePrice || 0);
                      return (
                        <div
                          key={c.menuItem.id}
                          className="p-2.5 rounded-md bg-[#F7F7F7] border border-[#E5E5E5] space-y-2 text-xs"
                        >
                          <div className="flex items-center justify-between gap-2">
                            <div className="min-w-0 flex-1">
                              <div className="font-semibold text-[#292929] truncate">
                                {c.menuItem.name}
                              </div>
                              <div className="text-[#777777] font-mono">
                                {unitPrice.toLocaleString('vi-VN')} đ × {c.quantity} ={' '}
                                <strong className="text-[#8F2635]">
                                  {(unitPrice * c.quantity).toLocaleString('vi-VN')} đ
                                </strong>
                              </div>
                            </div>

                            <div className="flex items-center gap-1 shrink-0">
                              <button
                                type="button"
                                onClick={() => handleUpdateCartQty(c.menuItem.id, -1)}
                                className="w-7 h-7 rounded bg-white border border-[#E5E5E5] hover:bg-[#F7F7F7] flex items-center justify-center cursor-pointer"
                              >
                                <Minus className="w-3 h-3" />
                              </button>
                              <span className="w-6 text-center font-mono font-semibold">
                                {c.quantity}
                              </span>
                              <button
                                type="button"
                                onClick={() => handleUpdateCartQty(c.menuItem.id, 1)}
                                className="w-7 h-7 rounded bg-white border border-[#E5E5E5] hover:bg-[#F7F7F7] flex items-center justify-center cursor-pointer"
                              >
                                <Plus className="w-3 h-3" />
                              </button>
                              <button
                                type="button"
                                onClick={() => handleRemoveFromCart(c.menuItem.id)}
                                className="w-7 h-7 rounded text-red-600 hover:bg-red-50 flex items-center justify-center ml-0.5 cursor-pointer"
                                title="Xóa món"
                              >
                                <Trash2 className="w-3.5 h-3.5" />
                              </button>
                            </div>
                          </div>

                          <input
                            type="text"
                            placeholder="Ghi chú riêng cho món này (VD: ít cay, không hành)..."
                            value={c.notes}
                            onChange={(e) => handleUpdateCartNote(c.menuItem.id, e.target.value)}
                            className="w-full h-8 px-2.5 bg-white border border-[#E5E5E5] rounded text-[11px] text-[#292929] focus:outline-none focus:border-[#8F2635]"
                          />
                        </div>
                      );
                    })}
                  </div>
                )}

                <input
                  type="text"
                  placeholder="Ghi chú chung cho cả đơn (lên món cùng lúc, ăn ngay...)"
                  value={orderNotes}
                  onChange={(e) => setOrderNotes(e.target.value)}
                  className="w-full h-9 px-3 bg-white border border-[#E5E5E5] rounded-md text-xs text-[#292929] focus:outline-none focus:border-[#8F2635]"
                />

                <div className="pt-2 border-t border-[#E5E5E5] flex items-center justify-between text-sm">
                  <span className="text-[#777777] font-medium">Tổng tạm tính:</span>
                  <span className="font-mono font-bold text-lg text-[#8F2635]">
                    {cartTotal.toLocaleString('vi-VN')} đ
                  </span>
                </div>

                <button
                  type="button"
                  disabled={sendingOrder || cart.length === 0}
                  onClick={handleSendOrder}
                  className="btn-rms-primary w-full h-11 rounded-md text-sm font-semibold flex items-center justify-center gap-2 cursor-pointer"
                >
                  <Send className="w-4 h-4" />
                  <span>
                    {sendingOrder
                      ? 'Đang gửi xuống bếp...'
                      : `Gửi món xuống bếp (${cart.reduce((s, c) => s + c.quantity, 0)} món)`}
                  </span>
                </button>
              </>
            )}
          </div>

          {/* Sent Items List for Table */}
          <div className="bg-white p-4 rounded-lg border border-[#E5E5E5] shadow-sm space-y-3">
            <div className="pb-2.5 border-b border-[#E5E5E5] flex items-center justify-between">
              <h3 className="text-base font-semibold text-[#292929]">
                Đơn hàng tại bàn {selectedTableCode || '—'}
              </h3>
              <span className="text-xs px-2 py-0.5 rounded bg-[#F7F7F7] border border-[#E5E5E5] font-mono text-[#777777]">
                {currentItems.length} món
              </span>
            </div>

            {currentItems.length === 0 ? (
              <div className="py-6 text-center text-xs text-[#777777]">
                Bàn này chưa gửi món ăn nào xuống bếp.
              </div>
            ) : (
              <div className="divide-y divide-[#E5E5E5] max-h-64 overflow-y-auto pr-1">
                {currentItems.map((itm: any, idx: number) => {
                  const isReady = itm.status === 'READY';
                  const isServed = itm.status === 'SERVED';
                  return (
                    <div key={itm.id || idx} className="py-2.5 flex items-center justify-between gap-2">
                      <div className="min-w-0">
                        <div className="flex items-center gap-1.5">
                          <span className="font-medium text-sm text-[#292929] truncate">
                            {itm.itemName || itm.menuItem?.name}
                          </span>
                          <span className="font-mono font-bold text-xs text-[#8F2635]">
                            ×{itm.quantity}
                          </span>
                        </div>
                        {itm.notes && (
                          <span className="text-[11px] text-amber-700 block">
                            Ghi chú: {itm.notes}
                          </span>
                        )}
                      </div>

                      {isReady ? (
                        <button
                          type="button"
                          disabled={markingItemId === itm.id}
                          onClick={() => handleMarkServed(itm.id)}
                          className="px-2.5 py-1.5 bg-emerald-600 hover:bg-emerald-700 disabled:opacity-50 text-white rounded text-xs font-medium flex items-center gap-1 cursor-pointer shrink-0"
                        >
                          <CheckCircle2 className="w-3.5 h-3.5" />
                          <span>{markingItemId === itm.id ? 'Đang lưu...' : 'Đã bưng ra'}</span>
                        </button>
                      ) : isServed ? (
                        <span className="text-[11px] font-medium text-emerald-800 bg-emerald-50 px-2 py-0.5 rounded border border-emerald-200 shrink-0">
                          Đã phục vụ
                        </span>
                      ) : (
                        <span className="text-[11px] font-medium text-amber-800 bg-amber-50 px-2 py-0.5 rounded border border-amber-200 shrink-0">
                          {itm.status === 'COOKING' ? 'Đang nấu' : 'Chờ bếp'}
                        </span>
                      )}
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        </div>
      </div>

      {/* Modal Chuyển Bàn cho Phục Vụ */}
      {showTransferModal && session && (
        <div
          className="fixed inset-0 z-50 bg-[#292929]/55 flex items-center justify-center p-4"
          onClick={() => !transferring && setShowTransferModal(false)}
        >
          <div
            className="bg-white border border-[#E5E5E5] rounded-xl shadow-xl w-full max-w-md p-5 space-y-4"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between border-b border-[#E5E5E5] pb-3">
              <div className="flex items-center gap-2">
                <ArrowRightLeft className="w-4 h-4 text-[#8F2635]" />
                <h3 className="text-base font-bold text-[#292929]">
                  Chuyển bàn {selectedTableCode}
                </h3>
              </div>
              <button
                type="button"
                onClick={() => setShowTransferModal(false)}
                className="p-1 text-[#777777] hover:text-[#292929] cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <form
              onSubmit={async (e) => {
                e.preventDefault();
                if (!transferTargetId || transferring) return;
                try {
                  setTransferring(true);
                  const res = await api.transferSessionTable(
                    session.id,
                    transferTargetId,
                    transferReason.trim() || undefined
                  );
                  const destCode = res?.toTable?.code || '';
                  setShowTransferModal(false);
                  await loadData(destCode || selectedTableCode);
                } catch (err: any) {
                  setWaiterAlerts((prev) => [
                    `Lỗi chuyển bàn: ${err?.message || 'Không thể chuyển bàn'}`,
                    ...prev.slice(0, 4),
                  ]);
                } finally {
                  setTransferring(false);
                }
              }}
              className="space-y-3 text-xs"
            >
              <div className="p-3 rounded-lg bg-[#F7F7F7] border border-[#E5E5E5] text-[#292929]">
                Giữ nguyên phiên phục vụ ({session.guestCount || 2} khách), các món đã gọi và hóa đơn tạm tính.
              </div>
              <div>
                <label className="block font-semibold text-[#292929] mb-1">
                  Chọn bàn đích trống (cùng chi nhánh) *
                </label>
                <select
                  required
                  value={transferTargetId}
                  onChange={(e) => setTransferTargetId(e.target.value)}
                  className="w-full h-10 px-3 bg-white border border-[#E5E5E5] rounded-lg text-sm text-[#292929] focus:outline-none focus:border-[#8F2635]"
                >
                  <option value="">-- Chọn bàn đích --</option>
                  {tables
                    .filter(
                      (t) =>
                        t.code !== selectedTableCode &&
                        t.status === 'AVAILABLE' &&
                        Number(t.capacity || 0) >= Number(session.guestCount || 1)
                    )
                    .map((t) => (
                      <option key={t.id} value={t.id}>
                        Bàn {t.code} ({t.capacity} chỗ)
                      </option>
                    ))}
                </select>
              </div>
              <div>
                <label className="block font-semibold text-[#292929] mb-1">Lý do chuyển bàn</label>
                <input
                  type="text"
                  value={transferReason}
                  onChange={(e) => setTransferReason(e.target.value)}
                  placeholder="VD: Khách muốn chuyển ra sân vườn / ghép thêm ghế..."
                  className="w-full h-10 px-3 bg-white border border-[#E5E5E5] rounded-lg text-sm text-[#292929] focus:outline-none focus:border-[#8F2635]"
                />
              </div>
              <div className="flex items-center justify-end gap-2 pt-2 border-t border-[#E5E5E5]">
                <button
                  type="button"
                  disabled={transferring}
                  onClick={() => setShowTransferModal(false)}
                  className="px-4 py-2 rounded-lg border border-[#E5E5E5] bg-white text-[#292929] font-medium cursor-pointer"
                >
                  Đóng
                </button>
                <button
                  type="submit"
                  disabled={transferring || !transferTargetId}
                  className="btn-rms-primary px-4 py-2 rounded-lg text-xs font-semibold cursor-pointer disabled:opacity-50"
                >
                  {transferring ? 'Đang chuyển...' : 'Xác nhận chuyển bàn'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {selectedTableCode && (
        <TableQRModal
          isOpen={showQRModal}
          onClose={() => setShowQRModal(false)}
          tableCode={selectedTableCode}
          areaName={(session as any)?.table?.area?.name}
          branchId={session?.branchId || branchId}
          sessionToken={session?.sessionToken}
        />
      )}
    </div>
  );
};

export default WaiterPage;
