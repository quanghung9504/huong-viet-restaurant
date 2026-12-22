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
  Home,
  ChevronRight,
  X,
} from 'lucide-react';
import { useDocumentTitle } from '../hooks/useDocumentTitle';
import { SYSTEM_SHORT_NAME } from '../utils/pageTitle';

export const CustomerPortalPage: React.FC = () => {
  useDocumentTitle(
    `Cổng thông tin khách hàng | ${SYSTEM_SHORT_NAME}`,
    'Xem lịch sử đặt bàn, hóa đơn gọi món và điểm tích lũy thành viên.'
  );

  const navigate = useNavigate();
  const { user } = useAuth();

  const [activeTab, setActiveTab] = useState<'reservations' | 'orders' | 'rewards'>('reservations');
  const [reservations, setReservations] = useState<any[]>([]);
  const [orders, setOrders] = useState<any[]>([]);
  const [vouchers, setVouchers] = useState<any[]>([]);
  const [customerProfile, setCustomerProfile] = useState<any>(null);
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
      const [resData, ordData, vchData, meData] = await Promise.all([
        api.getMyReservations(),
        api.getMyOrders(),
        api.getVouchers(),
        api.getMe().catch(() => null),
      ]);
      setReservations(resData || []);
      setOrders(ordData || []);
      setVouchers(vchData || []);
      if (meData) {
        setCustomerProfile(meData);
      }
    } catch (err: any) {
      setError(err.message || 'Không thể nạp dữ liệu khách hàng');
    } finally {
      setLoading(false);
    }
  };

  const loyaltyPoints = customerProfile?.loyaltyPoints ?? user?.loyaltyPoints ?? 0;
  const membershipTier = customerProfile?.membershipTier ?? user?.membershipTier ?? 'STANDARD';

  const getMembershipLabel = (tier?: string) => {
    switch (tier?.toUpperCase()) {
      case 'DIAMOND':
        return 'HẠNG KIM CƯƠNG';
      case 'GOLD':
        return 'HẠNG HOÀNG KIM';
      case 'SILVER':
        return 'HẠNG BẠC';
      case 'BRONZE':
        return 'HẠNG ĐỒNG';
      default:
        return 'THÀNH VIÊN MỚI';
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
      setError(err.message || 'Lỗi khi hủy đặt bàn');
    }
  };

  const getStatusBadge = (status: string) => {
    switch (status) {
      case 'CONFIRMED':
        return (
          <span className="px-2 py-0.5 rounded text-[10px] font-medium bg-[#27834A]/10 text-[#27834A] border border-[#27834A]/30">
            Đã xác nhận
          </span>
        );
      case 'PENDING':
        return (
          <span className="px-2 py-0.5 rounded text-[10px] font-medium bg-[#D69A24]/10 text-[#D69A24] border border-[#D69A24]/30">
            Chờ xếp bàn
          </span>
        );
      case 'CHECKED_IN':
        return (
          <span className="px-2 py-0.5 rounded text-[10px] font-medium bg-[#8F2635]/10 text-[#8F2635] border border-[#8F2635]/30">
            Đang dùng bữa
          </span>
        );
      case 'COMPLETED':
        return (
          <span className="px-2 py-0.5 rounded text-[10px] font-medium bg-[#F7F7F7] text-[#777777] border border-[#E5E5E5]">
            Đã hoàn tất
          </span>
        );
      case 'CANCELLED':
        return (
          <span className="px-2 py-0.5 rounded text-[10px] font-medium bg-[#C73535]/10 text-[#C73535] border border-[#C73535]/30">
            Đã hủy
          </span>
        );
      default:
        return (
          <span className="px-2 py-0.5 rounded text-[10px] font-medium bg-[#F7F7F7] text-[#777777] border border-[#E5E5E5]">
            {status}
          </span>
        );
    }
  };

  return (
    <div className="min-h-screen bg-[#F7F7F7] text-[#292929] p-4 sm:p-6 space-y-4">
      {/* Breadcrumb */}
      <div className="flex items-center gap-2 text-xs text-[#777777]">
        <Home className="w-3.5 h-3.5" />
        <ChevronRight className="w-3 h-3 text-[#CCCCCC]" />
        <span>Cổng thông tin thành viên</span>
        <ChevronRight className="w-3 h-3 text-[#CCCCCC]" />
        <span className="text-[#292929] font-medium">Tài khoản của tôi</span>
      </div>

      {/* Member Profile Header Card */}
      <div className="bg-[#FFFFFF] border border-[#E5E5E5] rounded p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3 shadow-none">
        <div className="flex items-center gap-3">
          <div className="w-11 h-11 rounded bg-[#8F2635]/10 text-[#8F2635] flex items-center justify-center font-semibold text-base">
            {user?.fullName?.charAt(0) || <User className="w-5 h-5" />}
          </div>
          <div>
            <div className="flex items-center gap-2">
              <h1 className="text-2xl font-bold text-[#292929]">
                {user?.fullName || 'Khách Hàng Thân Thiết'}
              </h1>
              <span className="px-2.5 py-0.5 bg-[#8F2635]/10 text-[#8F2635] border border-[#8F2635]/20 text-xs font-semibold rounded uppercase">
                {getMembershipLabel(membershipTier)}
              </span>
            </div>
            <p className="text-sm text-[#777777] mt-0.5">
              {user?.email} • {user?.phone || 'Chưa liên kết số điện thoại'}
            </p>
          </div>
        </div>

        <div className="flex items-center gap-2.5">
          <button
            onClick={loadData}
            disabled={loading}
            className="h-10 px-4 bg-[#FFFFFF] border border-[#E5E5E5] rounded text-sm font-medium text-[#292929] hover:bg-[#F7F7F7] flex items-center gap-2 transition-colors"
            title="Làm mới"
          >
            <RefreshCw className={`w-4 h-4 ${loading ? 'animate-spin' : ''}`} />
            Làm mới
          </button>
          <button
            onClick={() => navigate('/reservation')}
            className="h-10 px-4 bg-[#8F2635] text-white rounded text-sm font-medium hover:bg-[#781f2c] flex items-center gap-2 transition-colors"
          >
            <PlusCircle className="w-4 h-4" />
            Đặt bàn mới
          </button>
        </div>
      </div>

      {/* Alerts */}
      {successMsg && (
        <div className="p-3.5 bg-[#27834A]/10 border border-[#27834A]/30 rounded text-[#27834A] text-sm flex items-center gap-2">
          <CheckCircle className="w-4 h-4 shrink-0" />
          <span>{successMsg}</span>
        </div>
      )}
      {error && (
        <div className="p-3.5 bg-[#C73535]/10 border border-[#C73535]/30 rounded text-[#C73535] text-sm flex items-center gap-2">
          <AlertCircle className="w-4 h-4 shrink-0" />
          <span>{error}</span>
        </div>
      )}

      {/* Quick Stats Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
        <div className="bg-[#FFFFFF] border border-[#E5E5E5] rounded p-5 shadow-none">
          <div className="flex items-center justify-between text-[#777777] mb-1.5">
            <span className="text-xs font-semibold uppercase">Lượt Đặt Bàn Của Tôi</span>
            <Calendar className="w-4 h-4 text-[#777777]" />
          </div>
          <div className="text-2xl font-bold font-mono text-[#292929]">{reservations.length}</div>
          <div className="text-xs text-[#777777] mt-1">
            {reservations.filter((r) => r.status === 'CONFIRMED' || r.status === 'PENDING').length} lượt sắp tới
          </div>
        </div>

        <div className="bg-[#FFFFFF] border border-[#E5E5E5] rounded p-5 shadow-none">
          <div className="flex items-center justify-between text-[#777777] mb-1.5">
            <span className="text-xs font-semibold uppercase">Điểm Tích Lũy Thành Viên</span>
            <Award className="w-4 h-4 text-[#777777]" />
          </div>
          <div className="text-2xl font-bold font-mono text-[#8F2635]">
            {loading ? '...' : `${Number(loyaltyPoints).toLocaleString('vi-VN')} điểm`}
          </div>
          <div className="text-xs text-[#27834A] mt-1">
            {loyaltyPoints > 0
              ? 'Quy đổi mã giảm giá khi thanh toán'
              : 'Tích lũy 1 điểm cho mỗi 10.000 đ chi tiêu'}
          </div>
        </div>

        <div className="bg-[#FFFFFF] border border-[#E5E5E5] rounded p-5 shadow-none">
          <div className="flex items-center justify-between text-[#777777] mb-1.5">
            <span className="text-xs font-semibold uppercase">Mã Giảm Giá Khả Dụng</span>
            <Tag className="w-4 h-4 text-[#777777]" />
          </div>
          <div className="text-2xl font-bold font-mono text-[#292929]">{vouchers.length}</div>
          <div className="text-xs text-[#777777] mt-1">Áp dụng trực tiếp khi thanh toán hóa đơn</div>
        </div>
      </div>

      {/* Tab Controls */}
      <div className="flex flex-wrap items-center gap-2 border-b border-[#E5E5E5] pb-2.5">
        <button
          onClick={() => setActiveTab('reservations')}
          className={`flex items-center gap-2 h-10 px-4 rounded text-sm font-medium transition-colors ${
            activeTab === 'reservations'
              ? 'bg-[#8F2635] text-white'
              : 'text-[#777777] hover:text-[#292929] hover:bg-[#E5E5E5]/50'
          }`}
        >
          <Calendar className="w-4 h-4" />
          Lịch Sử Đặt Bàn ({reservations.length})
        </button>
        <button
          onClick={() => setActiveTab('orders')}
          className={`flex items-center gap-2 h-10 px-4 rounded text-sm font-medium transition-colors ${
            activeTab === 'orders'
              ? 'bg-[#8F2635] text-white'
              : 'text-[#777777] hover:text-[#292929] hover:bg-[#E5E5E5]/50'
          }`}
        >
          <Utensils className="w-4 h-4" />
          Đơn Gọi Món ({orders.length})
        </button>
        <button
          onClick={() => setActiveTab('rewards')}
          className={`flex items-center gap-2 h-10 px-4 rounded text-sm font-medium transition-colors ${
            activeTab === 'rewards'
              ? 'bg-[#8F2635] text-white'
              : 'text-[#777777] hover:text-[#292929] hover:bg-[#E5E5E5]/50'
          }`}
        >
          <Tag className="w-4 h-4" />
          Ưu Đãi & Khuyến Mãi ({vouchers.length})
        </button>
      </div>

      {/* Tab 1: Reservations List */}
      {activeTab === 'reservations' && (
        <div className="space-y-3">
          {reservations.length === 0 ? (
            <div className="bg-[#FFFFFF] border border-[#E5E5E5] rounded p-8 text-center text-xs text-[#777777]">
              <Calendar className="w-8 h-8 text-[#CCCCCC] mx-auto mb-2" />
              <p className="font-medium text-[#292929]">Bạn chưa có lượt đặt bàn nào.</p>
              <p className="mt-1 mb-3">Hãy đặt bàn trước để thưởng thức ẩm thực Hương Việt ấm cúng!</p>
              <button
                onClick={() => navigate('/reservation')}
                className="h-8 px-4 bg-[#8F2635] text-white rounded text-xs font-medium hover:bg-[#781f2c]"
              >
                Đặt bàn ngay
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
                  className="bg-[#FFFFFF] border border-[#E5E5E5] rounded p-4 flex flex-col md:flex-row md:items-center justify-between gap-3 shadow-none"
                >
                  <div className="space-y-1.5">
                    <div className="flex items-center gap-2">
                      <span className="font-mono text-xs px-1.5 py-0.5 bg-[#F7F7F7] text-[#292929] border border-[#E5E5E5] rounded font-semibold">
                        {res.reservationCode}
                      </span>
                      {getStatusBadge(res.status)}
                    </div>

                    <div className="flex flex-wrap items-center gap-y-1 gap-x-4 text-xs text-[#777777]">
                      <div className="flex items-center gap-1 font-medium text-[#292929]">
                        <Clock className="w-3.5 h-3.5 text-[#777777]" />
                        {new Date(res.reservationTime).toLocaleString('vi-VN', {
                          hour: '2-digit',
                          minute: '2-digit',
                          day: '2-digit',
                          month: '2-digit',
                          year: 'numeric',
                        })}
                      </div>

                      <div className="flex items-center gap-1">
                        <MapPin className="w-3.5 h-3.5 text-[#777777]" />
                        {res.branch?.name || 'Hương Việt - Chi nhánh Quận 1'}
                      </div>

                      <div>
                        Số lượng: <strong className="text-[#292929]">{res.guestCount} khách</strong>
                      </div>

                      {res.table && (
                        <div>
                          Bàn: <strong className="text-[#8F2635]">{res.table.code}</strong>
                        </div>
                      )}
                    </div>

                    {res.specialRequests && (
                      <div className="text-[11px] text-[#777777] italic">
                        Ghi chú: "{res.specialRequests}"
                      </div>
                    )}
                  </div>

                  <div className="flex items-center gap-2">
                    {canCancel && (
                      <button
                        onClick={() => handleOpenCancelModal(res.id)}
                        className="h-7 px-2.5 text-xs font-medium text-[#C73535] border border-[#C73535]/30 hover:bg-[#C73535]/10 rounded transition-colors"
                      >
                        Hủy đặt bàn
                      </button>
                    )}
                    {res.status === 'CANCELLED' && (
                      <span className="text-xs text-[#777777] italic">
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

      {/* Tab 2: Orders List */}
      {activeTab === 'orders' && (
        <div className="space-y-3">
          {orders.length === 0 ? (
            <div className="bg-[#FFFFFF] border border-[#E5E5E5] rounded p-8 text-center text-xs text-[#777777]">
              <Utensils className="w-8 h-8 text-[#CCCCCC] mx-auto mb-2" />
              <p className="font-medium text-[#292929]">Chưa có đơn gọi món nào.</p>
              <p className="mt-1">Khi bạn dùng bữa tại nhà hàng và gọi món qua mã QR, các món sẽ hiển thị tại đây.</p>
            </div>
          ) : (
            orders.map((ord) => (
              <div key={ord.id} className="bg-[#FFFFFF] border border-[#E5E5E5] rounded p-4 space-y-2.5 shadow-none">
                <div className="flex items-center justify-between border-b border-[#E5E5E5] pb-2">
                  <div>
                    <span className="font-mono text-xs text-[#8F2635] font-semibold">{ord.orderNumber}</span>
                    <span className="text-[11px] text-[#777777] ml-2">{new Date(ord.createdAt).toLocaleString('vi-VN')}</span>
                  </div>
                  <span className="px-2 py-0.5 rounded text-[10px] font-medium bg-[#F7F7F7] text-[#292929] border border-[#E5E5E5]">
                    {ord.status}
                  </span>
                </div>

                <div className="space-y-1.5">
                  {ord.items?.map((item: any) => (
                    <div key={item.id} className="flex items-center justify-between text-xs">
                      <div className="text-[#292929]">
                        {item.quantity}x {item.itemName || item.menuItem?.name}
                      </div>
                      <div className="text-[#777777] font-mono">
                        {((item.itemPrice || 0) * item.quantity).toLocaleString()} đ
                      </div>
                    </div>
                  ))}
                </div>

                <div className="flex justify-between items-center pt-2 border-t border-[#E5E5E5] text-xs font-semibold">
                  <span className="text-[#777777]">Tạm tính:</span>
                  <span className="text-[#8F2635] font-mono">{(ord.totalEstimatedAmount || 0).toLocaleString()} đ</span>
                </div>
              </div>
            ))
          )}
        </div>
      )}

      {/* Tab 3: Rewards / Vouchers */}
      {activeTab === 'rewards' && (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
          {vouchers.map((v) => (
            <div key={v.id} className="bg-[#FFFFFF] border border-[#E5E5E5] rounded p-4 space-y-2 shadow-none">
              <div className="flex items-start justify-between">
                <div>
                  <span className="px-2 py-0.5 bg-[#F7F7F7] text-[#8F2635] border border-[#E5E5E5] text-xs font-mono font-semibold rounded">
                    {v.code}
                  </span>
                  <h4 className="text-sm font-semibold text-[#292929] mt-1.5">{v.name || v.description}</h4>
                </div>
                <div className="text-right">
                  <div className="text-base font-semibold font-mono text-[#8F2635]">
                    {v.discountPercent ? `${v.discountPercent}%` : `${(v.discountAmount || 0).toLocaleString()} đ`}
                  </div>
                  <div className="text-[10px] text-[#777777] uppercase">GIẢM GIÁ</div>
                </div>
              </div>

              <div className="text-[11px] text-[#777777] pt-2 border-t border-[#E5E5E5]">
                Áp dụng cho đơn từ {(v.minOrderValue || 0).toLocaleString()} đ • Tối đa giảm {(v.maxDiscountAmount || 0).toLocaleString()} đ
              </div>
            </div>
          ))}
        </div>
      )}

      {/* Cancellation Modal */}
      {cancelModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-[#292929]/50">
          <div className="bg-[#FFFFFF] border border-[#E5E5E5] rounded p-5 max-w-md w-full shadow-lg space-y-3">
            <div className="flex items-center justify-between pb-2 border-b border-[#E5E5E5]">
              <h3 className="text-sm font-semibold text-[#292929] flex items-center gap-1.5">
                <AlertCircle className="w-4 h-4 text-[#C73535]" />
                Xác Nhận Hủy Lượt Đặt Bàn
              </h3>
              <button
                onClick={() => setCancelModalOpen(false)}
                className="p-1 text-[#777777] hover:text-[#292929]"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <form onSubmit={handleConfirmCancel} className="space-y-3 text-xs">
              <div>
                <label className="block text-[11px] font-medium text-[#777777] uppercase mb-1">
                  Lý do hủy đặt bàn *
                </label>
                <textarea
                  required
                  rows={3}
                  value={cancelReason}
                  onChange={(e) => setCancelReason(e.target.value)}
                  placeholder="Ví dụ: Thay đổi kế hoạch đột xuất..."
                  className="w-full p-2 bg-[#F7F7F7] border border-[#E5E5E5] rounded focus:outline-none focus:border-[#8F2635]"
                />
              </div>

              <div className="flex items-center justify-end gap-2 pt-2 border-t border-[#E5E5E5]">
                <button
                  type="button"
                  onClick={() => setCancelModalOpen(false)}
                  className="h-8 px-3 bg-[#FFFFFF] border border-[#E5E5E5] rounded text-xs text-[#292929] hover:bg-[#F7F7F7]"
                >
                  Đóng
                </button>
                <button
                  type="submit"
                  className="h-8 px-3 bg-[#C73535] text-white rounded text-xs font-medium hover:bg-[#b52a2a]"
                >
                  Xác nhận hủy
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};
