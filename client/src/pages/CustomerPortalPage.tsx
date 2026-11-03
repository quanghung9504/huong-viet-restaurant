import React, { useState, useEffect } from 'react';
import { useNavigate } from 'react-router-dom';
import { api } from '../services/api';
import { useAuth } from '../context/AuthContext';
import {
  User,
  Calendar,
  Utensils,
  Award,
  Clock,
  MapPin,
  CheckCircle,
  XCircle,
  AlertCircle,
  PlusCircle,
  Tag,
  RefreshCw,
} from 'lucide-react';

export const CustomerPortalPage: React.FC = () => {
  const navigate = useNavigate();
  const { user } = useAuth();

  const [activeTab, setActiveTab] = useState<'reservations' | 'orders' | 'rewards'>('reservations');
  const [reservations, setReservations] = useState<any[]>([]);
  const [orders, setOrders] = useState<any[]>([]);
  const [vouchers, setVouchers] = useState<any[]>([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [successMsg, setSuccessMsg] = useState<string | null>(null);

  // Cancel Modal State
  const [cancelModalOpen, setCancelModalOpen] = useState(false);
  const [selectedResId, setSelectedResId] = useState<string | null>(null);
  const [cancelReason, setCancelReason] = useState('');

  const loadData = async () => {
    setLoading(true);
    setError(null);
    try {
      const [resData, ordData, vchData] = await Promise.all([
        api.getMyReservations(),
        api.getMyOrders(),
        api.getVouchers(),
      ]);
      setReservations(resData || []);
      setOrders(ordData || []);
      setVouchers(vchData || []);
    } catch (err: any) {
      setError(err.message || 'Không thể nạp dữ liệu khách hàng');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadData();
  }, []);

  const handleOpenCancelModal = (resId: string) => {
    setSelectedResId(resId);
    setCancelReason('');
    setCancelModalOpen(true);
  };

  const handleConfirmCancel = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedResId) return;

    try {
      await api.cancelMyReservation(selectedResId, cancelReason || 'Khách hàng hủy trên cổng thông tin');
      setSuccessMsg('Đã hủy lượt đặt bàn thành công');
      setCancelModalOpen(false);
      setSelectedResId(null);
      setTimeout(() => setSuccessMsg(null), 3000);
      loadData();
    } catch (err: any) {
      alert(err.message || 'Lỗi khi hủy đặt bàn');
    }
  };

  const getStatusBadge = (status: string) => {
    const map: Record<string, { label: string; style: string }> = {
      CONFIRMED: { label: 'Đã xác nhận', style: 'bg-emerald-500/20 text-emerald-400 border-emerald-500/30' },
      PENDING: { label: 'Chờ xếp bàn', style: 'bg-amber-500/20 text-amber-400 border-amber-500/30' },
      SEATED: { label: 'Đang dùng bữa', style: 'bg-blue-500/20 text-blue-400 border-blue-500/30' },
      COMPLETED: { label: 'Đã hoàn tất', style: 'bg-slate-700 text-slate-300 border-slate-600' },
      CANCELLED: { label: 'Đã hủy', style: 'bg-red-500/20 text-red-400 border-red-500/30' },
    };
    const item = map[status] || { label: status, style: 'bg-slate-800 text-slate-400' };
    return (
      <span className={`px-2.5 py-0.5 rounded-full text-xs font-semibold border ${item.style}`}>
        {item.label}
      </span>
    );
  };

  return (
    <div className="space-y-6">
      {/* Top Banner / Customer Info */}
      <div className="bg-gradient-to-r from-amber-950/40 via-slate-900/90 to-slate-900/90 border border-amber-500/30 p-6 rounded-2xl shadow-xl backdrop-blur-xl flex flex-col md:flex-row md:items-center justify-between gap-6">
        <div className="flex items-center gap-4">
          <div className="w-16 h-16 rounded-2xl bg-gradient-to-br from-amber-500 to-amber-700 flex items-center justify-center text-slate-950 shadow-lg shadow-amber-500/20 font-black text-2xl">
            {user?.fullName?.charAt(0) || <User className="w-8 h-8" />}
          </div>
          <div>
            <div className="flex items-center gap-2">
              <h1 className="text-2xl font-black text-white">{user?.fullName || 'Khách Hàng Thân Thiết'}</h1>
              <span className="px-2.5 py-0.5 bg-amber-500/20 text-amber-300 border border-amber-500/40 text-xs font-bold rounded-md">
                GOLD MEMBER
              </span>
            </div>
            <p className="text-slate-400 text-sm mt-0.5">
              {user?.email} • {user?.phone || 'Chưa liên kết số điện thoại'}
            </p>
          </div>
        </div>

        <div className="flex items-center gap-3">
          <button
            onClick={() => navigate('/booking')}
            className="flex items-center gap-2 px-4 py-2.5 bg-gradient-to-r from-amber-500 to-amber-600 hover:from-amber-400 hover:to-amber-500 text-slate-950 rounded-xl text-sm font-bold transition-all shadow-lg shadow-amber-500/20"
          >
            <PlusCircle className="w-4 h-4" />
            Đặt Bàn Mới Ngay
          </button>
          <button
            onClick={loadData}
            disabled={loading}
            className="p-2.5 bg-slate-800 hover:bg-slate-700 text-slate-300 rounded-xl border border-slate-700 transition-colors"
            title="Làm mới"
          >
            <RefreshCw className={`w-4 h-4 ${loading ? 'animate-spin' : ''}`} />
          </button>
        </div>
      </div>

      {/* Notifications */}
      {successMsg && (
        <div className="p-4 bg-emerald-500/20 border border-emerald-500/40 rounded-xl text-emerald-300 text-sm flex items-center gap-3">
          <CheckCircle className="w-5 h-5 flex-shrink-0" />
          <span>{successMsg}</span>
        </div>
      )}
      {error && (
        <div className="p-4 bg-red-500/20 border border-red-500/40 rounded-xl text-red-300 text-sm flex items-center gap-3">
          <AlertCircle className="w-5 h-5 flex-shrink-0" />
          <span>{error}</span>
        </div>
      )}

      {/* Member Stats Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
        <div className="bg-slate-900/80 border border-slate-800 rounded-2xl p-5 backdrop-blur">
          <div className="flex items-center justify-between text-slate-400 mb-2">
            <span className="text-xs uppercase tracking-wider font-semibold">Lượt Đặt Bàn Của Tôi</span>
            <Calendar className="w-5 h-5 text-amber-400" />
          </div>
          <div className="text-3xl font-black text-white">{reservations.length}</div>
          <div className="text-xs text-slate-400 mt-1">
            {reservations.filter((r) => r.status === 'CONFIRMED' || r.status === 'PENDING').length} lượt sắp tới
          </div>
        </div>

        <div className="bg-slate-900/80 border border-slate-800 rounded-2xl p-5 backdrop-blur">
          <div className="flex items-center justify-between text-slate-400 mb-2">
            <span className="text-xs uppercase tracking-wider font-semibold">Điểm Tích Lũy Ẩm Thực</span>
            <Award className="w-5 h-5 text-indigo-400" />
          </div>
          <div className="text-3xl font-black text-white">1,250 pts</div>
          <div className="text-xs text-indigo-400 mt-1">Đổi món tráng miệng hoặc voucher 100k</div>
        </div>

        <div className="bg-slate-900/80 border border-slate-800 rounded-2xl p-5 backdrop-blur">
          <div className="flex items-center justify-between text-slate-400 mb-2">
            <span className="text-xs uppercase tracking-wider font-semibold">Voucher Khả Dụng</span>
            <Tag className="w-5 h-5 text-emerald-400" />
          </div>
          <div className="text-3xl font-black text-white">{vouchers.length}</div>
          <div className="text-xs text-emerald-400 mt-1">Áp dụng trực tiếp khi thanh toán</div>
        </div>
      </div>

      {/* Navigation Tabs */}
      <div className="flex items-center gap-2 border-b border-slate-800 pb-3">
        <button
          onClick={() => setActiveTab('reservations')}
          className={`flex items-center gap-2 px-4 py-2 rounded-xl text-sm font-semibold transition-colors ${
            activeTab === 'reservations'
              ? 'bg-amber-500/20 text-amber-300 border border-amber-500/40'
              : 'text-slate-400 hover:text-white hover:bg-slate-800/60'
          }`}
        >
          <Calendar className="w-4 h-4" />
          Lịch Sử Đặt Bàn ({reservations.length})
        </button>
        <button
          onClick={() => setActiveTab('orders')}
          className={`flex items-center gap-2 px-4 py-2 rounded-xl text-sm font-semibold transition-colors ${
            activeTab === 'orders'
              ? 'bg-amber-500/20 text-amber-300 border border-amber-500/40'
              : 'text-slate-400 hover:text-white hover:bg-slate-800/60'
          }`}
        >
          <Utensils className="w-4 h-4" />
          Đơn Gọi Món ({orders.length})
        </button>
        <button
          onClick={() => setActiveTab('rewards')}
          className={`flex items-center gap-2 px-4 py-2 rounded-xl text-sm font-semibold transition-colors ${
            activeTab === 'rewards'
              ? 'bg-amber-500/20 text-amber-300 border border-amber-500/40'
              : 'text-slate-400 hover:text-white hover:bg-slate-800/60'
          }`}
        >
          <Tag className="w-4 h-4" />
          Ưu Đãi & Khuyến Mãi ({vouchers.length})
        </button>
      </div>

      {/* Tab 1: Reservations */}
      {activeTab === 'reservations' && (
        <div className="space-y-4">
          {reservations.length === 0 ? (
            <div className="bg-slate-900/80 border border-slate-800 rounded-2xl p-12 text-center text-slate-400">
              <Calendar className="w-12 h-12 text-slate-600 mx-auto mb-3" />
              <p className="text-base font-medium text-slate-300">Bạn chưa có lượt đặt bàn nào.</p>
              <p className="text-xs text-slate-500 mt-1 mb-4">Hãy đặt bàn trước để thưởng thức không gian ẩm thực Hương Việt chuẩn 5 sao!</p>
              <button
                onClick={() => navigate('/booking')}
                className="px-4 py-2 bg-amber-500 text-slate-950 font-bold rounded-xl text-sm hover:bg-amber-400 transition-colors"
              >
                Đặt Bàn Ngay
              </button>
            </div>
          ) : (
            reservations.map((res) => {
              const resTime = new Date(res.reservationTime).getTime();
              const canCancel =
                (res.status === 'CONFIRMED' || res.status === 'PENDING') &&
                resTime - Date.now() >= 2 * 3600 * 1000;

              return (
                <div
                  key={res.id}
                  className="bg-slate-900/80 border border-slate-800 rounded-2xl p-5 backdrop-blur flex flex-col md:flex-row md:items-center justify-between gap-4 hover:border-slate-700 transition-all"
                >
                  <div className="space-y-2">
                    <div className="flex items-center gap-3">
                      <span className="font-mono text-xs px-2.5 py-1 bg-amber-500/10 text-amber-400 border border-amber-500/30 rounded font-bold">
                        {res.reservationCode}
                      </span>
                      {getStatusBadge(res.status)}
                    </div>

                    <div className="flex flex-wrap items-center gap-y-1 gap-x-4 text-sm text-slate-300">
                      <div className="flex items-center gap-1.5 font-medium text-white">
                        <Clock className="w-4 h-4 text-amber-400" />
                        {new Date(res.reservationTime).toLocaleString('vi-VN', {
                          hour: '2-digit',
                          minute: '2-digit',
                          day: '2-digit',
                          month: '2-digit',
                          year: 'numeric',
                        })}
                      </div>

                      <div className="flex items-center gap-1.5 text-slate-400">
                        <MapPin className="w-4 h-4 text-indigo-400" />
                        {res.branch?.name || 'Hương Việt - Chi nhánh Quận 1'}
                      </div>

                      <div className="text-slate-400">
                        Số lượng: <strong className="text-slate-200">{res.guestCount} khách</strong>
                      </div>

                      {res.table && (
                        <div className="text-slate-400">
                          Bàn: <strong className="text-emerald-400">{res.table.code}</strong>
                        </div>
                      )}
                    </div>

                    {res.specialRequests && (
                      <div className="text-xs text-slate-400 italic">
                        Ghi chú: "{res.specialRequests}"
                      </div>
                    )}
                  </div>

                  <div className="flex items-center gap-3">
                    {canCancel && (
                      <button
                        onClick={() => handleOpenCancelModal(res.id)}
                        className="px-3.5 py-2 text-xs font-semibold text-red-400 border border-red-500/30 hover:bg-red-500/10 rounded-xl transition-colors"
                      >
                        Hủy Đặt Bàn
                      </button>
                    )}
                    {res.status === 'CANCELLED' && (
                      <span className="text-xs text-slate-500 italic">
                        Đã hủy {res.cancellationReason ? `(${res.cancellationReason})` : ''}
                      </span>
                    )}
                  </div>
                </div>
              );
            })
          )}
        </div>
      )}

      {/* Tab 2: Orders */}
      {activeTab === 'orders' && (
        <div className="space-y-4">
          {orders.length === 0 ? (
            <div className="bg-slate-900/80 border border-slate-800 rounded-2xl p-12 text-center text-slate-400">
              <Utensils className="w-12 h-12 text-slate-600 mx-auto mb-3" />
              <p className="text-base font-medium text-slate-300">Chưa có đơn gọi món nào.</p>
              <p className="text-xs text-slate-500 mt-1">Khi bạn dùng bữa tại nhà hàng và gọi món qua QR, món ăn sẽ hiển thị tại đây theo thời gian thực.</p>
            </div>
          ) : (
            orders.map((ord) => (
              <div key={ord.id} className="bg-slate-900/80 border border-slate-800 rounded-2xl p-5 backdrop-blur space-y-3">
                <div className="flex items-center justify-between border-b border-slate-800 pb-3">
                  <div>
                    <span className="font-mono text-xs text-amber-400 font-bold">{ord.orderNumber}</span>
                    <span className="text-xs text-slate-400 ml-3">{new Date(ord.createdAt).toLocaleString('vi-VN')}</span>
                  </div>
                  <span className="px-2.5 py-0.5 rounded-full text-xs font-semibold bg-blue-500/20 text-blue-400 border border-blue-500/30">
                    {ord.status}
                  </span>
                </div>

                <div className="space-y-2">
                  {ord.items?.map((item: any) => (
                    <div key={item.id} className="flex items-center justify-between text-sm">
                      <div className="text-slate-200">
                        {item.quantity}x {item.itemName || item.menuItem?.name}
                      </div>
                      <div className="text-slate-400 font-mono">
                        {((item.itemPrice || 0) * item.quantity).toLocaleString()} đ
                      </div>
                    </div>
                  ))}
                </div>

                <div className="flex justify-between items-center pt-3 border-t border-slate-800 text-sm font-bold">
                  <span className="text-slate-400">Tạm tính:</span>
                  <span className="text-amber-400 text-base">{(ord.totalEstimatedAmount || 0).toLocaleString()} đ</span>
                </div>
              </div>
            ))
          )}
        </div>
      )}

      {/* Tab 3: Rewards / Vouchers */}
      {activeTab === 'rewards' && (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {vouchers.map((v) => (
            <div key={v.id} className="bg-slate-900/80 border border-slate-800 rounded-2xl p-5 backdrop-blur space-y-3 relative overflow-hidden">
              <div className="flex items-start justify-between">
                <div>
                  <span className="px-2.5 py-1 bg-amber-500/20 text-amber-400 border border-amber-500/40 text-xs font-mono font-bold rounded">
                    {v.code}
                  </span>
                  <h4 className="text-lg font-bold text-white mt-2">{v.name || v.description}</h4>
                </div>
                <div className="text-right">
                  <div className="text-xl font-black text-amber-400">
                    {v.discountPercent ? `${v.discountPercent}%` : `${(v.discountAmount || 0).toLocaleString()} đ`}
                  </div>
                  <div className="text-[10px] text-slate-500 uppercase">GIẢM GIÁ</div>
                </div>
              </div>

              <div className="text-xs text-slate-400 pt-2 border-t border-slate-800">
                Áp dụng cho đơn từ {(v.minOrderValue || 0).toLocaleString()} đ • Tối đa giảm {(v.maxDiscountAmount || 0).toLocaleString()} đ
              </div>
            </div>
          ))}
        </div>
      )}

      {/* Self Cancellation Modal */}
      {cancelModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/70 backdrop-blur-sm">
          <div className="bg-slate-900 border border-slate-700 rounded-2xl p-6 max-w-md w-full shadow-2xl">
            <h3 className="text-lg font-bold text-white mb-2 flex items-center gap-2">
              <AlertCircle className="w-5 h-5 text-red-400" />
              Xác Nhận Hủy Lượt Đặt Bàn
            </h3>
            <p className="text-xs text-slate-400 mb-4">
              Theo chính sách của nhà hàng Hương Việt, bạn chỉ có thể hủy đặt bàn trước giờ hẹn ít nhất 2 tiếng. Tiền cọc (nếu có) sẽ được hoàn trả theo quy định.
            </p>

            <form onSubmit={handleConfirmCancel} className="space-y-4">
              <div>
                <label className="block text-xs font-semibold text-slate-400 mb-1">Lý do hủy đặt bàn *</label>
                <textarea
                  required
                  rows={3}
                  value={cancelReason}
                  onChange={(e) => setCancelReason(e.target.value)}
                  placeholder="Ví dụ: Thay đổi kế hoạch đột xuất..."
                  className="w-full bg-slate-800 border border-slate-700 rounded-xl p-3 text-sm text-white focus:outline-none focus:border-amber-500"
                />
              </div>

              <div className="flex items-center justify-end gap-3 pt-2">
                <button
                  type="button"
                  onClick={() => setCancelModalOpen(false)}
                  className="px-4 py-2 bg-slate-800 hover:bg-slate-700 text-slate-300 rounded-xl text-sm font-medium transition-colors"
                >
                  Đóng
                </button>
                <button
                  type="submit"
                  className="px-4 py-2 bg-red-600 hover:bg-red-500 text-white rounded-xl text-sm font-semibold transition-colors"
                >
                  Xác Nhận Hủy
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};
