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
  const loyaltyHistories: Array<{
    id: string;
    points: number;
    balanceAfter: number;
    type: string;
    description: string;
    createdAt: string;
  }> = customerProfile?.loyaltyHistories || [];

  const getMembershipLabel = (tier?: string) => {
    switch (tier?.toUpperCase()) {
      case 'PLATINUM':
      case 'DIAMOND':
        return 'HẠNG BẠCH KIM';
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
          <span className="px-2 py-0.5 rounded text-[10px] font-medium bg-[#1E6F43]/10 text-[#1E6F43] border border-[#1E6F43]/30">
            Đã xác nhận
          </span>
        );
      case 'PENDING':
        return (
          <span className="px-2 py-0.5 rounded text-[10px] font-medium bg-[#D97706]/10 text-[#D97706] border border-[#D97706]/30">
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
          <span className="px-2 py-0.5 rounded text-[10px] font-medium bg-[#F5F5F5] text-[#777777] border border-[#E5E5E5]">
            Đã hoàn tất
          </span>
        );
      case 'CANCELLED':
        return (
          <span className="px-2 py-0.5 rounded text-[10px] font-medium bg-[#B91C1C]/10 text-[#B91C1C] border border-[#B91C1C]/30">
            Đã hủy
          </span>
        );
      default:
        return (
          <span className="px-2 py-0.5 rounded text-[10px] font-medium bg-[#F5F5F5] text-[#777777] border border-[#E5E5E5]">
            {status}
          </span>
        );
    }
  };

  return (
    <div className="min-h-screen bg-[#F5F5F5] text-[#292929] p-4 sm:p-6 space-y-4">
      {/* Breadcrumb */}
      <div className="flex items-center gap-2 text-xs text-[#777777]">
        <Home className="w-3.5 h-3.5" />
        <ChevronRight className="w-3 h-3 text-[#D4D4D4]" />
        <span>Cổng thông tin thành viên</span>
        <ChevronRight className="w-3 h-3 text-[#D4D4D4]" />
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
            className="h-10 px-4 bg-[#FFFFFF] border border-[#E5E5E5] rounded text-sm font-medium text-[#292929] hover:bg-[#F5F5F5] flex items-center gap-2 transition-colors"
            title="Làm mới"
          >
            <RefreshCw className={`w-4 h-4 ${loading ? 'animate-spin' : ''}`} />
            Làm mới
          </button>
          <button
            onClick={() => navigate('/reservation')}
            className="h-10 px-4 bg-[#8F2635] text-white rounded text-sm font-medium hover:bg-[#70202D] flex items-center gap-2 transition-colors"
          >
            <PlusCircle className="w-4 h-4" />
            Đặt bàn mới
          </button>
        </div>
      </div>

      {/* Alerts */}
      {successMsg && (
        <div className="p-3.5 bg-[#1E6F43]/10 border border-[#1E6F43]/30 rounded text-[#1E6F43] text-sm flex items-center gap-2">
          <CheckCircle className="w-4 h-4 shrink-0" />
          <span>{successMsg}</span>
        </div>
      )}
      {error && (
        <div className="p-3.5 bg-[#B91C1C]/10 border border-[#B91C1C]/30 rounded text-[#B91C1C] text-sm flex items-center gap-2">
          <AlertCircle className="w-4 h-4 shrink-0" />
          <span>{error}</span>
        </div>
      )}

      {/* Quick Stats Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
        <div className="rounded-xl border border-[#263B35]/20 border-t-2 border-t-[#263B35] bg-[#263B35]/[0.04] p-5 shadow-sm flex items-center justify-between gap-3">
          <div>
            <span className="text-xs font-semibold uppercase tracking-wide text-[#6B7280] block">Lượt Đặt Bàn Của Tôi</span>
            <div className="text-[26px] font-bold font-mono text-[#263B35] mt-1 tabular-nums">{reservations.length}</div>
            <div className="text-xs text-[#6B7280] mt-1">
              {reservations.filter((r) => r.status === 'CONFIRMED' || r.status === 'PENDING').length} lượt sắp tới
            </div>
          </div>
          <div className="w-12 h-12 rounded-xl bg-[#263B35]/10 text-[#263B35] border border-[#263B35]/20 flex items-center justify-center shrink-0">
            <Calendar className="w-6 h-6" />
          </div>
        </div>

        <div className="rounded-xl border border-[#8F2635]/20 border-t-2 border-t-[#8F2635] bg-[#8F2635]/[0.04] p-5 shadow-sm flex items-center justify-between gap-3">
          <div>
            <span className="text-xs font-semibold uppercase tracking-wide text-[#6B7280] block">Điểm Tích Lũy Thành Viên</span>
            <div className="text-[26px] font-bold font-mono text-[#8F2635] mt-1 tabular-nums">
              {loading ? '...' : `${Number(loyaltyPoints).toLocaleString('vi-VN')} điểm`}
            </div>
            <div className="text-xs text-emerald-700 font-medium mt-1">
              {loyaltyPoints > 0
                ? 'Quy đổi mã giảm giá khi thanh toán'
                : 'Tích lũy 1 điểm cho mỗi 10.000 đ chi tiêu'}
            </div>
          </div>
          <div className="w-12 h-12 rounded-xl bg-[#8F2635]/10 text-[#8F2635] border border-[#8F2635]/20 flex items-center justify-center shrink-0">
            <Award className="w-6 h-6" />
          </div>
        </div>

        <div className="rounded-xl border border-purple-200 border-t-2 border-t-purple-600 bg-purple-50/55 p-5 shadow-sm flex items-center justify-between gap-3">
          <div>
            <span className="text-xs font-semibold uppercase tracking-wide text-[#6B7280] block">Mã Giảm Giá Khả Dụng</span>
            <div className="text-[26px] font-bold font-mono text-purple-900 mt-1 tabular-nums">{vouchers.length}</div>
            <div className="text-xs text-[#6B7280] mt-1">Áp dụng trực tiếp khi thanh toán hóa đơn</div>
          </div>
          <div className="w-12 h-12 rounded-xl bg-purple-100 text-purple-700 border border-purple-200 flex items-center justify-center shrink-0">
            <Tag className="w-6 h-6" />
          </div>
        </div>
      </div>

      {/* Tab Controls */}
      <div className="hv-tab-bar">
        <button
          onClick={() => setActiveTab('reservations')}
          className={`hv-tab-btn cursor-pointer ${
            activeTab === 'reservations' ? 'hv-tab-active-brand' : ''
          }`}
        >
          <Calendar className="w-4 h-4" />
          <span>Lịch Sử Đặt Bàn ({reservations.length})</span>
        </button>
        <button
          onClick={() => setActiveTab('orders')}
          className={`hv-tab-btn cursor-pointer ${
            activeTab === 'orders' ? 'hv-tab-active-brand' : ''
          }`}
        >
          <Utensils className="w-4 h-4" />
          <span>Đơn Gọi Món ({orders.length})</span>
        </button>
        <button
          onClick={() => setActiveTab('rewards')}
          className={`hv-tab-btn cursor-pointer ${
            activeTab === 'rewards' ? 'hv-tab-active-brand' : ''
          }`}
        >
          <Tag className="w-4 h-4" />
          <span>Ưu Đãi & Khuyến Mãi ({vouchers.length})</span>
        </button>
      </div>

      {/* Tab 1: Reservations List */}
      {activeTab === 'reservations' && (
        <div className="space-y-3">
          {reservations.length === 0 ? (
            <div className="bg-[#FFFFFF] border border-[#E5E5E5] rounded p-8 text-center text-xs text-[#777777]">
              <Calendar className="w-8 h-8 text-[#D4D4D4] mx-auto mb-2" />
              <p className="font-medium text-[#292929]">Bạn chưa có lượt đặt bàn nào.</p>
              <p className="mt-1 mb-3">Hãy đặt bàn trước để thưởng thức ẩm thực Hương Việt ấm cúng!</p>
              <button
                onClick={() => navigate('/reservation')}
                className="h-8 px-4 bg-[#8F2635] text-white rounded text-xs font-medium hover:bg-[#70202D]"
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
                      <span className="font-mono text-xs px-1.5 py-0.5 bg-[#F5F5F5] text-[#292929] border border-[#E5E5E5] rounded font-semibold">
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
                        className="h-7 px-2.5 text-xs font-medium text-[#B91C1C] border border-[#B91C1C]/30 hover:bg-[#B91C1C]/10 rounded transition-colors"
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
              <Utensils className="w-8 h-8 text-[#D4D4D4] mx-auto mb-2" />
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
                  <span className="px-2 py-0.5 rounded text-[10px] font-medium bg-[#F5F5F5] text-[#292929] border border-[#E5E5E5]">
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

      {/* Tab 3: Rewards / Vouchers & Loyalty Point History */}
      {activeTab === 'rewards' && (
        <div className="space-y-4">
          <div className="bg-[#FFFFFF] border border-[#E5E5E5] rounded p-4 space-y-3">
            <div className="flex items-center justify-between border-b border-[#E5E5E5] pb-2">
              <div className="flex items-center gap-2">
                <Award className="w-4 h-4 text-[#8F2635]" />
                <h3 className="text-sm font-semibold text-[#292929]">
                  Lịch Sử Điểm Thành Viên ({loyaltyHistories.length})
                </h3>
              </div>
              <span className="text-xs font-mono font-semibold text-[#8F2635]">
                Số dư: {Number(loyaltyPoints).toLocaleString('vi-VN')} điểm
              </span>
            </div>

            {loyaltyHistories.length === 0 ? (
              <p className="text-xs text-[#777777] py-3">
                Chưa có biến động điểm nào. Hệ thống sẽ tự động cộng 1 điểm cho mỗi 10.000 đ thanh toán hóa đơn thành công.
              </p>
            ) : (
              <div className="divide-y divide-[#E5E5E5]">
                {loyaltyHistories.map((h) => {
                  const isEarn = h.points >= 0;
                  return (
                    <div key={h.id} className="py-2.5 flex items-center justify-between gap-3 text-xs">
                      <div className="min-w-0">
                        <div className="font-medium text-[#292929]">
                          {h.description.replace(/\s*\[(INV|REFUND|REF):[^\]]+\]/g, '')}
                        </div>
                        <div className="text-[11px] text-[#777777]">
                          {new Date(h.createdAt).toLocaleString('vi-VN')} • Số dư sau giao dịch:{' '}
                          <strong className="text-[#292929]">{h.balanceAfter} điểm</strong>
                        </div>
                      </div>
                      <span
                        className={`font-mono font-bold shrink-0 px-2 py-0.5 rounded ${
                          isEarn
                            ? 'bg-emerald-50 text-emerald-700 border border-emerald-200'
                            : 'bg-rose-50 text-rose-700 border border-rose-200'
                        }`}
                      >
                        {isEarn ? `+${h.points}` : h.points} điểm
                      </span>
                    </div>
                  );
                })}
              </div>
            )}
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
            {vouchers.map((v) => (
              <div key={v.id} className="bg-[#FFFFFF] border border-[#E5E5E5] rounded p-4 space-y-2 shadow-none">
                <div className="flex items-start justify-between">
                  <div>
                    <span className="px-2 py-0.5 bg-[#F5F5F5] text-[#8F2635] border border-[#E5E5E5] text-xs font-mono font-semibold rounded">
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
                  Áp dụng cho đơn từ {(v.minOrderValue || 0).toLocaleString()} đ • Tối đa giảm {(v.maxDiscount || v.maxDiscountAmount || 0).toLocaleString()} đ
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* Cancellation Modal */}
      {cancelModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-[#292929]/50">
          <div className="bg-[#FFFFFF] border border-[#E5E5E5] rounded p-5 max-w-md w-full shadow-lg space-y-3">
            <div className="flex items-center justify-between pb-2 border-b border-[#E5E5E5]">
              <h3 className="text-sm font-semibold text-[#292929] flex items-center gap-1.5">
                <AlertCircle className="w-4 h-4 text-[#B91C1C]" />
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
                  className="w-full p-2 bg-[#F5F5F5] border border-[#E5E5E5] rounded focus:outline-none focus:border-[#8F2635]"
                />
              </div>

              <div className="flex items-center justify-end gap-2 pt-2 border-t border-[#E5E5E5]">
                <button
                  type="button"
                  onClick={() => setCancelModalOpen(false)}
                  className="h-8 px-3 bg-[#FFFFFF] border border-[#E5E5E5] rounded text-xs text-[#292929] hover:bg-[#F5F5F5]"
                >
                  Đóng
                </button>
                <button
                  type="submit"
                  className="h-8 px-3 bg-[#B91C1C] text-white rounded text-xs font-medium hover:bg-[#b52a2a]"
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
