import React, { useState, useEffect } from 'react';
import { useSearchParams } from 'react-router-dom';
import {
  QrCode,
  UtensilsCrossed,
  BellRing,
  CreditCard,
  Plus,
  Minus,
  Trash2,
  Send,
  Clock,
  CheckCircle2,
  Flame,
  AlertCircle,
} from 'lucide-react';
import { api } from '../services/api';
import { getSocket } from '../services/socket';
import { MenuItem, ServiceSession, Order } from '../types';

export const QROrderPage: React.FC = () => {
  const [searchParams] = useSearchParams();
  const [tableCode, setTableCode] = useState(searchParams.get('table') || 'B02');
  const [session, setSession] = useState<ServiceSession | null>(null);
  const [menuItems, setMenuItems] = useState<MenuItem[]>([]);
  const [cart, setCart] = useState<Array<{ menuItem: MenuItem; quantity: number; notes: string }>>([]);
  const [loading, setLoading] = useState(true);
  const [toastMsg, setToastMsg] = useState<{ type: 'success' | 'error'; text: string } | null>(null);
  const [activeTab, setActiveTab] = useState<'menu' | 'cart' | 'status'>('menu');

  const showToast = (text: string, type: 'success' | 'error' = 'success') => {
    setToastMsg({ type, text });
    setTimeout(() => setToastMsg(null), 3000);
  };

  const loadTableData = async (tbl: string) => {
    try {
      setLoading(true);
      const [sessData, itemsData] = await Promise.all([
        api.getTableSession(tbl),
        api.getMenuItems(),
      ]);
      setSession(sessData);
      setMenuItems(itemsData.filter((i) => i.status !== 'DISCONTINUED'));
    } catch (err: any) {
      showToast(err.message || 'Không thể tải phiên bàn', 'error');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadTableData(tableCode);

    // Listen to realtime socket updates
    const socket = getSocket();
    socket.on('kitchen:item_updated', () => {
      // Refresh session orders status
      api.getTableSession(tableCode).then((s) => setSession(s));
    });

    return () => {
      socket.off('kitchen:item_updated');
    };
  }, [tableCode]);

  const addToCart = (item: MenuItem) => {
    setCart((prev) => {
      const existing = prev.find((c) => c.menuItem.id === item.id);
      if (existing) {
        return prev.map((c) =>
          c.menuItem.id === item.id ? { ...c, quantity: c.quantity + 1 } : c
        );
      }
      return [...prev, { menuItem: item, quantity: 1, notes: '' }];
    });
    showToast(`Đã thêm "${item.name}" vào giỏ gọi món!`);
  };

  const updateCartQuantity = (itemId: string, delta: number) => {
    setCart((prev) =>
      prev
        .map((c) => {
          if (c.menuItem.id === itemId) {
            const newQty = c.quantity + delta;
            return newQty > 0 ? { ...c, quantity: newQty } : null;
          }
          return c;
        })
        .filter(Boolean) as any
    );
  };

  const updateCartNotes = (itemId: string, notes: string) => {
    setCart((prev) =>
      prev.map((c) => (c.menuItem.id === itemId ? { ...c, notes } : c))
    );
  };

  const cartTotal = cart.reduce(
    (sum, c) => sum + Number(c.menuItem.basePrice) * c.quantity,
    0
  );

  const handleSendOrder = async () => {
    if (!session || cart.length === 0) return;
    try {
      setLoading(true);
      await api.createOrder({
        sessionId: session.id,
        items: cart.map((c) => ({
          menuItemId: c.menuItem.id,
          quantity: c.quantity,
          notes: c.notes,
        })),
      });

      setCart([]);
      showToast('Đã gửi món vào bếp thành công! Đầu bếp đang tiếp nhận.');
      setActiveTab('status');
      // Reload session
      const updatedSess = await api.getTableSession(tableCode);
      setSession(updatedSess);
    } catch (err: any) {
      showToast(err.message || 'Lỗi khi gửi đơn', 'error');
    } finally {
      setLoading(false);
    }
  };

  const handleCallStaff = async () => {
    try {
      const socket = getSocket();
      socket.emit('table:call_staff', { tableCode, reason: 'Khách cần hỗ trợ tại bàn' });
      await api.callStaff(tableCode, 'Cần hỗ trợ tại bàn');
      showToast('Đã phát tín hiệu gọi nhân viên bồi bàn tới bàn của bạn!');
    } catch (err: any) {
      showToast(err.message || 'Lỗi khi gọi nhân viên', 'error');
    }
  };

  const handleRequestBill = async () => {
    try {
      const socket = getSocket();
      socket.emit('table:request_bill', { tableCode });
      showToast('Đã gửi yêu cầu thanh toán tới quầy thu ngân!');
    } catch (err: any) {
      showToast(err.message || 'Lỗi khi yêu cầu thanh toán', 'error');
    }
  };

  // Flatten ordered items from session orders
  const orderedItems =
    session?.orders?.flatMap((o: any) => o.orderItems || o.items || []) || [];

  return (
    <div className="min-h-screen bg-stone-100 pb-24">
      {/* Toast Notification */}
      {toastMsg && (
        <div className="fixed top-24 left-1/2 -translate-x-1/2 z-50">
          <div
            className={`px-5 py-3 rounded-2xl shadow-xl text-sm font-semibold flex items-center gap-2 border ${
              toastMsg.type === 'success'
                ? 'bg-emerald-600 text-white border-emerald-500'
                : 'bg-rose-600 text-white border-rose-500'
            }`}
          >
            {toastMsg.type === 'success' ? (
              <CheckCircle2 className="w-4 h-4" />
            ) : (
              <AlertCircle className="w-4 h-4" />
            )}
            {toastMsg.text}
          </div>
        </div>
      )}

      {/* Sticky Table Header */}
      <div className="bg-stone-900 text-white sticky top-20 z-30 shadow-md">
        <div className="max-w-4xl mx-auto px-4 py-3 flex items-center justify-between">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-xl bg-brand-600 flex items-center justify-center font-bold font-mono text-base text-white">
              {tableCode}
            </div>
            <div>
              <div className="flex items-center gap-2">
                <span className="font-bold text-sm">Bàn {tableCode}</span>
                <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-emerald-500/20 text-emerald-400 border border-emerald-500/30">
                  Đang Phục Vụ
                </span>
              </div>
              <span className="text-xs text-stone-400">
                Khách: {session?.guestCount || 2} người
              </span>
            </div>
          </div>

          <div className="flex items-center gap-2">
            <button
              onClick={handleCallStaff}
              className="px-3 py-1.5 rounded-xl bg-stone-800 hover:bg-stone-700 text-amber-300 text-xs font-semibold flex items-center gap-1.5 border border-stone-700 transition-all"
            >
              <BellRing className="w-3.5 h-3.5" />
              Gọi Phục Vụ
            </button>
            <button
              onClick={handleRequestBill}
              className="px-3 py-1.5 rounded-xl bg-brand-600 hover:bg-brand-500 text-white text-xs font-semibold flex items-center gap-1.5 shadow-sm transition-all"
            >
              <CreditCard className="w-3.5 h-3.5" />
              Thanh Toán
            </button>
          </div>
        </div>

        {/* View Switch Tabs */}
        <div className="max-w-4xl mx-auto px-4 flex border-t border-stone-800">
          <button
            onClick={() => setActiveTab('menu')}
            className={`flex-1 py-3 text-xs font-bold text-center border-b-2 transition-all ${
              activeTab === 'menu'
                ? 'border-brand-500 text-brand-400'
                : 'border-transparent text-stone-400 hover:text-white'
            }`}
          >
            Thực Đơn Gọi Món
          </button>
          <button
            onClick={() => setActiveTab('cart')}
            className={`flex-1 py-3 text-xs font-bold text-center border-b-2 transition-all relative ${
              activeTab === 'cart'
                ? 'border-brand-500 text-brand-400'
                : 'border-transparent text-stone-400 hover:text-white'
            }`}
          >
            Giỏ Món Hiện Tại
            {cart.length > 0 && (
              <span className="ml-1.5 px-1.5 py-0.5 text-[10px] rounded-full bg-brand-600 text-white">
                {cart.reduce((a, b) => a + b.quantity, 0)}
              </span>
            )}
          </button>
          <button
            onClick={() => setActiveTab('status')}
            className={`flex-1 py-3 text-xs font-bold text-center border-b-2 transition-all relative ${
              activeTab === 'status'
                ? 'border-brand-500 text-brand-400'
                : 'border-transparent text-stone-400 hover:text-white'
            }`}
          >
            Món Đã Gọi & Tiến Độ ({orderedItems.length})
          </button>
        </div>
      </div>

      <div className="max-w-4xl mx-auto px-4 pt-6">
        {/* Table Selector switch for testing demo */}
        <div className="mb-4 flex items-center justify-between text-xs text-stone-500 bg-white p-3 rounded-2xl border border-stone-200">
          <span>Đổi bàn kiểm thử QR:</span>
          <div className="flex gap-1.5">
            {['B01', 'B02', 'B03', 'SV-01', 'VIP-01'].map((t) => (
              <button
                key={t}
                onClick={() => {
                  setTableCode(t);
                  loadTableData(t);
                }}
                className={`px-2.5 py-1 rounded-lg font-mono font-bold ${
                  tableCode === t
                    ? 'bg-brand-600 text-white'
                    : 'bg-stone-100 text-stone-700 hover:bg-stone-200'
                }`}
              >
                {t}
              </button>
            ))}
          </div>
        </div>

        {/* TAB 1: MENU SELECTION */}
        {activeTab === 'menu' && (
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            {menuItems.map((item) => (
              <div
                key={item.id}
                className="bg-white rounded-2xl p-4 border border-stone-200 shadow-sm flex gap-4 items-center justify-between hover:shadow-md transition-all"
              >
                <img
                  src={
                    item.imageUrl ||
                    'https://images.unsplash.com/photo-1546069901-ba9599a7e63c?auto=format&fit=crop&w=300&q=80'
                  }
                  alt={item.name}
                  className="w-20 h-20 rounded-xl object-cover shrink-0"
                />
                <div className="flex-1 min-w-0">
                  <div className="flex items-center gap-1.5">
                    <h4 className="font-bold text-sm text-stone-900 truncate">
                      {item.name}
                    </h4>
                  </div>
                  <span className="text-xs text-stone-500 block truncate">
                    {item.description || 'Món ngon chuẩn vị'}
                  </span>
                  <span className="text-sm font-extrabold text-brand-600 block mt-1">
                    {Number(item.basePrice).toLocaleString('vi-VN')}đ
                  </span>
                </div>
                <button
                  onClick={() => addToCart(item)}
                  disabled={item.status === 'OUT_OF_STOCK'}
                  className="w-9 h-9 rounded-xl bg-brand-600 hover:bg-brand-500 disabled:bg-stone-200 text-white flex items-center justify-center shrink-0 shadow-sm transition-all"
                >
                  <Plus className="w-5 h-5" />
                </button>
              </div>
            ))}
          </div>
        )}

        {/* TAB 2: CART */}
        {activeTab === 'cart' && (
          <div className="bg-white rounded-3xl p-6 border border-stone-200 shadow-sm">
            <h3 className="font-bold text-base text-stone-900 mb-4 pb-3 border-b border-stone-100">
              Các Món Đang Chọn Cho Bàn {tableCode}
            </h3>

            {cart.length === 0 ? (
              <div className="text-center py-12 text-stone-400">
                <UtensilsCrossed className="w-12 h-12 mx-auto mb-2 opacity-50" />
                <p className="text-sm">Chưa có món nào trong giỏ</p>
                <button
                  onClick={() => setActiveTab('menu')}
                  className="mt-3 px-4 py-2 bg-brand-50 text-brand-600 rounded-xl text-xs font-bold"
                >
                  Chọn món từ thực đơn
                </button>
              </div>
            ) : (
              <div className="space-y-4">
                {cart.map((c) => (
                  <div
                    key={c.menuItem.id}
                    className="p-3 bg-stone-50 rounded-2xl border border-stone-200/80 flex flex-col sm:flex-row sm:items-center justify-between gap-3"
                  >
                    <div>
                      <h4 className="font-bold text-sm text-stone-900">
                        {c.menuItem.name}
                      </h4>
                      <span className="text-xs text-brand-600 font-semibold">
                        {(Number(c.menuItem.basePrice) * c.quantity).toLocaleString('vi-VN')}đ
                      </span>
                    </div>

                    <div className="flex items-center gap-3">
                      <input
                        type="text"
                        placeholder="Ghi chú (ít cay, không hành...)"
                        value={c.notes}
                        onChange={(e) => updateCartNotes(c.menuItem.id, e.target.value)}
                        className="h-9 px-3 text-xs rounded-xl bg-white border border-stone-200 text-stone-800 w-44"
                      />

                      <div className="flex items-center gap-1.5 bg-white p-1 rounded-xl border border-stone-200">
                        <button
                          onClick={() => updateCartQuantity(c.menuItem.id, -1)}
                          className="w-7 h-7 rounded-lg bg-stone-100 hover:bg-stone-200 flex items-center justify-center text-stone-700"
                        >
                          <Minus className="w-3.5 h-3.5" />
                        </button>
                        <span className="w-6 text-center text-xs font-bold font-mono">
                          {c.quantity}
                        </span>
                        <button
                          onClick={() => updateCartQuantity(c.menuItem.id, 1)}
                          className="w-7 h-7 rounded-lg bg-brand-600 hover:bg-brand-500 flex items-center justify-center text-white"
                        >
                          <Plus className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    </div>
                  </div>
                ))}

                <div className="pt-4 border-t border-stone-100 flex items-center justify-between">
                  <div>
                    <span className="text-xs text-stone-500 block">Tạm Tính Giỏ Hàng</span>
                    <span className="text-xl font-black text-brand-600">
                      {cartTotal.toLocaleString('vi-VN')}đ
                    </span>
                  </div>

                  <button
                    onClick={handleSendOrder}
                    disabled={loading}
                    className="px-6 py-3.5 bg-brand-600 hover:bg-brand-500 text-white rounded-xl text-sm font-bold shadow-md transition-all flex items-center gap-2"
                  >
                    <Send className="w-4 h-4" />
                    Gửi Món Vào Bếp Chế Biến
                  </button>
                </div>
              </div>
            )}
          </div>
        )}

        {/* TAB 3: ORDER STATUS PROGRESS */}
        {activeTab === 'status' && (
          <div className="bg-white rounded-3xl p-6 border border-stone-200 shadow-sm">
            <h3 className="font-bold text-base text-stone-900 mb-4 pb-3 border-b border-stone-100 flex items-center justify-between">
              <span>Tiến Độ Món Bếp (Bàn {tableCode})</span>
              <span className="text-xs text-stone-400 font-normal">Cập nhật realtime</span>
            </h3>

            {orderedItems.length === 0 ? (
              <div className="text-center py-10 text-stone-400 text-sm">
                Chưa có món nào được gửi vào bếp cho phiên này.
              </div>
            ) : (
              <div className="space-y-3">
                {orderedItems.map((itm: any, idx: number) => {
                  let badge = (
                    <span className="px-2.5 py-1 text-[11px] font-bold rounded-full bg-amber-100 text-amber-800">
                      Đang Chờ Bếp
                    </span>
                  );
                  if (itm.status === 'COOKING') {
                    badge = (
                      <span className="px-2.5 py-1 text-[11px] font-bold rounded-full bg-blue-100 text-blue-800 animate-pulse">
                        Đang Nấu
                      </span>
                    );
                  } else if (itm.status === 'READY') {
                    badge = (
                      <span className="px-2.5 py-1 text-[11px] font-bold rounded-full bg-emerald-100 text-emerald-800">
                        Nấu Xong - Chờ Mang Ra
                      </span>
                    );
                  } else if (itm.status === 'SERVED') {
                    badge = (
                      <span className="px-2.5 py-1 text-[11px] font-bold rounded-full bg-stone-100 text-stone-600">
                        Đã Lên Bàn
                      </span>
                    );
                  }

                  return (
                    <div
                      key={itm.id || idx}
                      className="p-3.5 bg-stone-50 rounded-2xl border border-stone-200/80 flex items-center justify-between"
                    >
                      <div>
                        <div className="flex items-center gap-2">
                          <span className="font-bold text-sm text-stone-900">
                            {itm.itemName}
                          </span>
                          <span className="text-xs font-bold text-stone-500 font-mono">
                            x{itm.quantity}
                          </span>
                        </div>
                        {itm.notes && (
                          <span className="text-xs text-stone-500 italic block mt-0.5">
                            Ghi chú: {itm.notes}
                          </span>
                        )}
                      </div>
                      <div>{badge}</div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        )}
      </div>
    </div>
  );
};
