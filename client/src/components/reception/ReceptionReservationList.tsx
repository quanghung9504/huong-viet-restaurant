import React, { useState, useMemo } from 'react';
import {
  Calendar,
  CalendarCheck,
  Clock,
  Users,
  MapPin,
  CheckCircle2,
  XCircle,
  AlertCircle,
  Search,
  Filter,
  Phone,
  Mail,
  Copy,
  Check,
  Printer,
  RefreshCw,
  Plus,
  Eye,
  ShieldCheck,
  ArrowRightLeft,
  X,
  CreditCard,
  MessageSquare,
  Sparkles,
  ChevronRight,
  ExternalLink,
  UserCheck,
} from 'lucide-react';
import { Link } from 'react-router-dom';
import { Reservation, Table } from '../../types';
import { api } from '../../services/api';

interface ReceptionReservationListProps {
  reservations: Reservation[];
  dbTables: Table[];
  loading: boolean;
  onRefresh: () => void;
  onSwitchTo2D: () => void;
  showToast: (msg: string) => void;
}

export const ReceptionReservationList: React.FC<ReceptionReservationListProps> = ({
  reservations,
  dbTables,
  loading,
  onRefresh,
  onSwitchTo2D,
  showToast,
}) => {
  // Search & Filters state
  const [searchQuery, setSearchQuery] = useState('');
  const [selectedStatus, setSelectedStatus] = useState<string>('all');
  const [selectedDateFilter, setSelectedDateFilter] = useState<'all' | 'today' | 'tomorrow' | 'upcoming'>('all');
  const [selectedAreaFilter, setSelectedAreaFilter] = useState<string>('all');

  // Modals state
  const [detailModalRes, setDetailModalRes] = useState<Reservation | null>(null);
  const [cancelModalRes, setCancelModalRes] = useState<Reservation | null>(null);
  const [assignModalRes, setAssignModalRes] = useState<Reservation | null>(null);
  const [depositModalRes, setDepositModalRes] = useState<Reservation | null>(null);
  const [depositMode, setDepositMode] = useState<'PAID' | 'EXCEPTION'>('PAID');
  const [depositRef, setDepositRef] = useState<string>('');
  const [depositExceptionReason, setDepositExceptionReason] = useState<string>('');
  const [selectedNewTableId, setSelectedNewTableId] = useState<string>('');
  const [cancelReason, setCancelReason] = useState<string>('');
  const [actionLoading, setActionLoading] = useState<boolean>(false);
  const [copiedCode, setCopiedCode] = useState<string | null>(null);

  // Copy reservation code to clipboard
  const handleCopyCode = (code: string) => {
    navigator.clipboard.writeText(code);
    setCopiedCode(code);
    showToast(`Đã sao chép mã đặt bàn: ${code}`);
    setTimeout(() => setCopiedCode(null), 2500);
  };

  // Check if date is today, tomorrow, or past
  const getDateCategory = (isoDate: string) => {
    const target = new Date(isoDate);
    const now = new Date();
    const today = new Date(now.getFullYear(), now.getMonth(), now.getDate());
    const tomorrow = new Date(today);
    tomorrow.setDate(today.getDate() + 1);

    const targetDay = new Date(target.getFullYear(), target.getMonth(), target.getDate());

    if (targetDay.getTime() === today.getTime()) return 'today';
    if (targetDay.getTime() === tomorrow.getTime()) return 'tomorrow';
    if (targetDay.getTime() > today.getTime()) return 'upcoming';
    return 'past';
  };

  // KPI Calculations
  const stats = useMemo(() => {
    const total = reservations.length;
    const today = reservations.filter((r) => getDateCategory(r.reservationTime) === 'today').length;
    const pending = reservations.filter((r) => r.status === 'PENDING').length;
    const confirmed = reservations.filter((r) => r.status === 'CONFIRMED').length;
    const checkedIn = reservations.filter((r) => r.status === 'CHECKED_IN').length;
    const cancelled = reservations.filter((r) => r.status === 'CANCELLED' || r.status === 'NO_SHOW').length;
    return { total, today, pending, confirmed, checkedIn, cancelled };
  }, [reservations]);

  // Filtered & sorted reservations (mới nhất lên đầu)
  const filteredReservations = useMemo(() => {
    const filtered = reservations.filter((r) => {
      // 1. Text Search (Name, Phone, Code, Email)
      if (searchQuery.trim()) {
        const q = searchQuery.toLowerCase().trim();
        const matchName = r.guestName.toLowerCase().includes(q);
        const matchPhone = r.guestPhone.includes(q);
        const matchCode = r.reservationCode.toLowerCase().includes(q);
        const matchEmail = r.guestEmail?.toLowerCase().includes(q) || false;
        if (!matchName && !matchPhone && !matchCode && !matchEmail) return false;
      }

      // 2. Status Filter
      if (selectedStatus !== 'all' && r.status !== selectedStatus) {
        return false;
      }

      // 3. Date Filter
      if (selectedDateFilter !== 'all') {
        const cat = getDateCategory(r.reservationTime);
        if (selectedDateFilter === 'today' && cat !== 'today') return false;
        if (selectedDateFilter === 'tomorrow' && cat !== 'tomorrow') return false;
        if (selectedDateFilter === 'upcoming' && cat !== 'upcoming' && cat !== 'today') return false;
      }

      // 4. Area / Table Filter
      if (selectedAreaFilter !== 'all') {
        const tableArea = r.table?.area?.name || '';
        if (tableArea !== selectedAreaFilter) return false;
      }

      return true;
    });

    return [...filtered].sort((a, b) => {
      const createdDiff =
        new Date(b.createdAt || b.reservationTime).getTime() -
        new Date(a.createdAt || a.reservationTime).getTime();
      if (createdDiff !== 0) return createdDiff;
      return new Date(b.reservationTime).getTime() - new Date(a.reservationTime).getTime();
    });
  }, [reservations, searchQuery, selectedStatus, selectedDateFilter, selectedAreaFilter]);

  // Handle Check-in Action
  const handleCheckIn = async (res: Reservation) => {
    if (!res.tableId) {
      // Need to assign table first
      setAssignModalRes(res);
      return;
    }

    try {
      setActionLoading(true);
      await api.checkInReservation(res.id);
      showToast(`Đã check-in đón khách "${res.guestName}" vào bàn ${res.table?.code || 'thành công'}!`);
      if (detailModalRes?.id === res.id) setDetailModalRes(null);
      onRefresh();
    } catch (err: any) {
      alert(err.message || 'Lỗi khi check-in đặt bàn');
    } finally {
      setActionLoading(false);
    }
  };

  // Handle Confirm Action (PENDING -> CONFIRMED)
  const handleConfirmReservation = async (res: Reservation) => {
    if (Number(res.depositAmount || 0) > 0 && !res.depositPaid) {
      setDepositModalRes(res);
      setDepositMode('PAID');
      setDepositRef('');
      setDepositExceptionReason('');
      return;
    }
    try {
      setActionLoading(true);
      await api.updateReservationStatus(res.id, { status: 'CONFIRMED' });
      showToast('Đã xác nhận giữ bàn thành công cho khách hàng.');
      if (detailModalRes?.id === res.id) {
        setDetailModalRes((prev) => prev ? { ...prev, status: 'CONFIRMED' } : null);
      }
      onRefresh();
    } catch (err: any) {
      alert(err.message || 'Lỗi khi xác nhận đặt bàn');
    } finally {
      setActionLoading(false);
    }
  };

  const handleConfirmDepositSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!depositModalRes) return;
    if (depositMode === 'EXCEPTION' && depositExceptionReason.trim().length < 5) {
      alert('Vui lòng nhập lý do ngoại lệ tối thiểu 5 ký tự.');
      return;
    }
    try {
      setActionLoading(true);
      const updated = await api.confirmReservationDeposit(depositModalRes.id, {
        mode: depositMode,
        paymentReference: depositMode === 'PAID' ? depositRef.trim() || undefined : undefined,
        reason: depositMode === 'EXCEPTION' ? depositExceptionReason.trim() : undefined,
      });
      showToast(
        depositMode === 'EXCEPTION'
          ? `Đã duyệt ngoại lệ và xác nhận đặt bàn ${depositModalRes.reservationCode}`
          : `Đã xác nhận tiền cọc cho ${depositModalRes.reservationCode}`
      );
      if (detailModalRes?.id === depositModalRes.id && updated) {
        setDetailModalRes(updated);
      }
      setDepositModalRes(null);
      onRefresh();
    } catch (err: any) {
      alert(err.message || 'Lỗi khi xác nhận tiền cọc');
    } finally {
      setActionLoading(false);
    }
  };

  // Handle Cancel Action
  const handleCancelSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!cancelModalRes) return;
    try {
      setActionLoading(true);
      await api.updateReservationStatus(cancelModalRes.id, {
        status: 'CANCELLED',
        cancellationReason: cancelReason || 'Khách báo hủy qua điện thoại / lễ tân',
      });
      showToast(`Đã hủy lượt đặt bàn ${cancelModalRes.reservationCode}`);
      setCancelModalRes(null);
      setCancelReason('');
      if (detailModalRes?.id === cancelModalRes.id) setDetailModalRes(null);
      onRefresh();
    } catch (err: any) {
      alert(err.message || 'Lỗi khi hủy đặt bàn');
    } finally {
      setActionLoading(false);
    }
  };

  // Handle Assign Table Action
  const handleAssignTableSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!assignModalRes || !selectedNewTableId) return;
    try {
      setActionLoading(true);
      await api.updateReservationStatus(assignModalRes.id, {
        status: assignModalRes.status,
        tableId: selectedNewTableId,
      });
      const targetTbl = dbTables.find((t) => t.id === selectedNewTableId);
      showToast(`Đã gán bàn ${targetTbl?.code || ''} cho khách ${assignModalRes.guestName}`);
      setAssignModalRes(null);
      setSelectedNewTableId('');
      onRefresh();
    } catch (err: any) {
      alert(err.message || 'Lỗi khi gán bàn');
    } finally {
      setActionLoading(false);
    }
  };

  const getStatusBadge = (status: string) => {
    switch (status) {
      case 'CONFIRMED':
        return (
          <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded text-xs font-semibold bg-[#1E6F43]/10 text-[#1E6F43] border border-[#1E6F43]/30">
            <span className="w-1.5 h-1.5 rounded-full bg-[#1E6F43]" />
            Đã Xác Nhận
          </span>
        );
      case 'PENDING':
        return (
          <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded text-xs font-semibold bg-[#D97706]/10 text-[#D97706] border border-[#D97706]/30">
            <Clock className="w-3.5 h-3.5 text-[#D97706]" />
            Chờ Tiếp Nhận
          </span>
        );
      case 'CHECKED_IN':
        return (
          <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded text-xs font-semibold bg-[#2563eb]/10 text-[#2563eb] border border-[#2563eb]/30">
            <CheckCircle2 className="w-3.5 h-3.5 text-[#2563eb]" />
            Đã Vào Bàn
          </span>
        );
      case 'CANCELLED':
        return (
          <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded text-xs font-semibold bg-[#B91C1C]/10 text-[#B91C1C] border border-[#B91C1C]/30">
            <XCircle className="w-3.5 h-3.5 text-[#B91C1C]" />
            Đã Hủy
          </span>
        );
      default:
        return (
          <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded text-xs font-semibold bg-[#F5F5F5] text-[#777777] border border-[#E5E5E5]">
            {status}
          </span>
        );
    }
  };

  return (
    <div className="space-y-6">
      {/* 1. Header Toolbar */}
      <div className="bg-white p-6 rounded border border-stone-200 shadow-sm flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div>
          <div className="flex items-center gap-2">
            <span className="px-2.5 py-0.5 rounded-full bg-brand-100 text-brand-800 font-bold text-xs">
              Lễ Tân Tiếp Đón
            </span>
            <span className="text-xs text-stone-500 font-medium">• Quản lý đặt chỗ tập trung</span>
          </div>
          <h1 className="text-2xl sm:text-3xl font-bold font-display text-stone-900 mt-1">
            Sổ Quản Lý Đặt Bàn & Tiếp Đón Khách
          </h1>
          <p className="text-xs text-stone-500 mt-0.5">
            Theo dõi danh sách khách đặt trước, kiểm tra thông tin chi tiết, gán bàn và check-in đón tiếp theo thời gian thực.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          <button
            onClick={onSwitchTo2D}
            className="px-3.5 py-2 bg-stone-100 hover:bg-stone-200 text-stone-700 font-bold text-xs rounded-xl transition-colors flex items-center gap-1.5 shadow-2xs"
          >
            <MapPin className="w-4 h-4 text-[#8F2635]" />
            <span>Mặt Bằng 2D</span>
          </button>

          <Link
            to="/reservation"
            className="px-4 py-2 bg-[#8F2635] hover:bg-brand-500 text-white font-bold text-xs rounded-xl shadow-sm transition-all flex items-center gap-1.5"
          >
            <Plus className="w-4 h-4" />
            <span>Tiếp Nhận Đặt Bàn Mới</span>
          </Link>

          <button
            onClick={onRefresh}
            className="p-2 bg-stone-100 hover:bg-stone-200 text-stone-600 rounded-xl transition-colors"
            title="Tải lại danh sách"
          >
            <RefreshCw className={`w-4 h-4 ${loading ? 'animate-spin' : ''}`} />
          </button>
        </div>
      </div>

      {/* 2. KPI Summary Cards */}
      <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-3">
        <div className="bg-white p-4 rounded border border-stone-200/90 shadow-2xs">
          <span className="text-xs font-semibold text-stone-500 block">Tổng Lượt Đặt</span>
          <div className="text-2xl font-black text-stone-900 mt-1">{stats.total}</div>
          <span className="text-[10px] text-stone-400 mt-0.5 block">Toàn hệ thống</span>
        </div>

        <div className="bg-white p-4 rounded border border-stone-200/90 shadow-2xs">
          <span className="text-xs font-semibold text-emerald-700 block">Lịch Hẹn Hôm Nay</span>
          <div className="text-2xl font-black text-emerald-600 mt-1">{stats.today}</div>
          <span className="text-[10px] text-emerald-600/80 mt-0.5 block">Cần tiếp đón hôm nay</span>
        </div>

        <div className="bg-white p-4 rounded border border-amber-200/80 bg-amber-50/40 shadow-2xs">
          <span className="text-xs font-semibold text-amber-800 block">Chờ Tiếp Nhận</span>
          <div className="text-2xl font-black text-amber-700 mt-1">{stats.pending}</div>
          <span className="text-[10px] text-amber-600 mt-0.5 block">Cần lễ tân duyệt</span>
        </div>

        <div className="bg-white p-4 rounded border border-emerald-200/80 bg-emerald-50/40 shadow-2xs">
          <span className="text-xs font-semibold text-emerald-800 block">Đã Xác Nhận</span>
          <div className="text-2xl font-black text-emerald-700 mt-1">{stats.confirmed}</div>
          <span className="text-[10px] text-emerald-600 mt-0.5 block">Sẵn sàng đón khách</span>
        </div>

        <div className="bg-white p-4 rounded border border-blue-200/80 bg-blue-50/40 shadow-2xs">
          <span className="text-xs font-semibold text-blue-800 block">Đã Vào Bàn</span>
          <div className="text-2xl font-black text-blue-700 mt-1">{stats.checkedIn}</div>
          <span className="text-[10px] text-blue-600 mt-0.5 block">Đang dùng bữa</span>
        </div>

        <div className="bg-white p-4 rounded border border-stone-200/90 shadow-2xs">
          <span className="text-xs font-semibold text-rose-700 block">Đã Hủy / Vắng Mặt</span>
          <div className="text-2xl font-black text-rose-600 mt-1">{stats.cancelled}</div>
          <span className="text-[10px] text-stone-400 mt-0.5 block">Đã giải phóng bàn</span>
        </div>
      </div>

      {/* 3. Search & Filter Bar */}
      <div className="bg-white p-4 rounded border border-stone-200 shadow-sm flex flex-col md:flex-row items-center justify-between gap-3">
        {/* Search Input */}
        <div className="relative w-full md:w-96">
          <Search className="w-4 h-4 text-stone-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="Tìm theo tên khách, SĐT, mã đặt chỗ (RES-...)"
            className="w-full pl-9 pr-4 py-2 text-xs rounded-xl bg-stone-50 border border-stone-200 text-stone-900 focus:outline-none focus:ring-2 focus:ring-brand-500/30 focus:border-brand-500"
          />
        </div>

        {/* Filter Controls */}
        <div className="flex flex-wrap items-center gap-2 w-full md:w-auto">
          {/* Date Filter Pills */}
          <div className="flex items-center bg-stone-100 p-1 rounded-xl text-xs font-bold">
            <button
              onClick={() => setSelectedDateFilter('all')}
              className={`px-3 py-1.5 rounded-lg transition-all ${
                selectedDateFilter === 'all' ? 'bg-white text-stone-900 shadow-2xs' : 'text-stone-600 hover:text-stone-900'
              }`}
            >
              Tất Cả
            </button>
            <button
              onClick={() => setSelectedDateFilter('today')}
              className={`px-3 py-1.5 rounded-lg transition-all ${
                selectedDateFilter === 'today' ? 'bg-[#8F2635] text-white shadow-2xs' : 'text-stone-600 hover:text-stone-900'
              }`}
            >
              Hôm Nay
            </button>
            <button
              onClick={() => setSelectedDateFilter('tomorrow')}
              className={`px-3 py-1.5 rounded-lg transition-all ${
                selectedDateFilter === 'tomorrow' ? 'bg-white text-stone-900 shadow-2xs' : 'text-stone-600 hover:text-stone-900'
              }`}
            >
              Ngày Mai
            </button>
            <button
              onClick={() => setSelectedDateFilter('upcoming')}
              className={`px-3 py-1.5 rounded-lg transition-all ${
                selectedDateFilter === 'upcoming' ? 'bg-white text-stone-900 shadow-2xs' : 'text-stone-600 hover:text-stone-900'
              }`}
            >
              Sắp Tới
            </button>
          </div>

          {/* Status Dropdown */}
          <select
            value={selectedStatus}
            onChange={(e) => setSelectedStatus(e.target.value)}
            className="h-9 px-3 text-xs font-semibold rounded-xl bg-stone-50 border border-stone-200 text-stone-800 focus:outline-none focus:border-brand-500 cursor-pointer"
          >
            <option value="all">Tất cả trạng thái</option>
            <option value="PENDING">Chờ tiếp nhận (PENDING)</option>
            <option value="CONFIRMED">Đã xác nhận (CONFIRMED)</option>
            <option value="CHECKED_IN">Đã vào bàn (CHECKED_IN)</option>
            <option value="CANCELLED">Đã hủy (CANCELLED)</option>
          </select>

          {/* Area Filter */}
          <select
            value={selectedAreaFilter}
            onChange={(e) => setSelectedAreaFilter(e.target.value)}
            className="h-9 px-3 text-xs font-semibold rounded-xl bg-stone-50 border border-stone-200 text-stone-800 focus:outline-none focus:border-brand-500 cursor-pointer"
          >
            <option value="all">Tất cả khu vực</option>
            <option value="Sảnh Trệt (Trong nhà)">Sảnh Trệt</option>
            <option value="Sân Vườn Sinh Thái">Sân Vườn</option>
            <option value="Phòng VIP Hoàng Gia">Phòng VIP</option>
          </select>
        </div>
      </div>

      {/* 4. Main Reservations Data Table */}
      <div className="bg-white rounded border border-stone-200 shadow-sm overflow-hidden">
        <div className="px-6 py-4 border-b border-stone-200/80 flex items-center justify-between">
          <div className="flex items-center gap-2">
            <CalendarCheck className="w-4 h-4 text-[#8F2635]" />
            <h2 className="text-sm font-bold text-stone-900">
              Danh Sách Đặt Bàn Chi Tiết ({filteredReservations.length})
            </h2>
          </div>
          <span className="text-xs text-stone-400">
            Cập nhật tự động theo thời gian thực
          </span>
        </div>

        {filteredReservations.length === 0 ? (
          <div className="p-16 text-center text-stone-400">
            <Calendar className="w-12 h-12 text-stone-300 mx-auto mb-3" />
            <h3 className="text-base font-bold text-stone-700">Không tìm thấy lượt đặt bàn nào</h3>
            <p className="text-xs text-stone-500 mt-1 max-w-sm mx-auto">
              Không có dữ liệu phù hợp với điều kiện tìm kiếm và bộ lọc hiện tại. Hãy thử chọn khoảng ngày khác hoặc xóa từ khóa.
            </p>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs border-collapse hv-table">
              <thead className="hv-table-head">
                <tr>
                  <th className="py-3 px-4">Mã Đặt Chỗ</th>
                  <th className="py-3 px-4">Khách Hàng</th>
                  <th className="py-3 px-4">Thời Gian Hẹn</th>
                  <th className="py-3 px-4">Số Khách & Bàn Gán</th>
                  <th className="py-3 px-4">Tiền Cọc</th>
                  <th className="py-3 px-4">Yêu Cầu / Ghi Chú</th>
                  <th className="py-3 px-4">Trạng Thái</th>
                  <th className="py-3 px-4 text-center">Thao Tác</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-stone-100">
                {filteredReservations.map((res) => {
                  const dateCat = getDateCategory(res.reservationTime);
                  const isCheckedIn = res.status === 'CHECKED_IN';
                  const isCancelled = res.status === 'CANCELLED' || res.status === 'NO_SHOW';
                  const isPending = res.status === 'PENDING';
                  const isConfirmed = res.status === 'CONFIRMED';

                  return (
                    <tr
                      key={res.id}
                      className={`hover:bg-stone-50/80 transition-colors ${
                        dateCat === 'today' && !isCheckedIn && !isCancelled ? 'bg-amber-50/20' : ''
                      }`}
                    >
                      {/* 1. Mã Đặt Chỗ */}
                      <td className="py-3.5 px-4">
                        <div className="flex items-center gap-1.5">
                          <span className="font-mono font-bold text-stone-800 bg-stone-100 px-2 py-0.5 rounded-md border border-stone-200">
                            {res.reservationCode}
                          </span>
                          <button
                            onClick={() => handleCopyCode(res.reservationCode)}
                            className="p-1 text-stone-400 hover:text-stone-700 rounded"
                            title="Sao chép mã"
                          >
                            {copiedCode === res.reservationCode ? (
                              <Check className="w-3.5 h-3.5 text-emerald-600" />
                            ) : (
                              <Copy className="w-3.5 h-3.5" />
                            )}
                          </button>
                        </div>
                        <span className="text-[10px] text-stone-400 block mt-0.5">
                          Tạo lúc: {new Date(res.createdAt).toLocaleDateString('vi-VN')}
                        </span>
                      </td>

                      {/* 2. Khách Hàng */}
                      <td className="py-3.5 px-4">
                        <div className="font-bold text-stone-900 text-sm">{res.guestName}</div>
                        <div className="flex items-center gap-2 mt-0.5">
                          <a
                            href={`tel:${res.guestPhone}`}
                            className="text-stone-600 hover:text-[#8F2635] font-mono flex items-center gap-1 text-xs"
                          >
                            <Phone className="w-3 h-3 text-stone-400" />
                            <span>{res.guestPhone}</span>
                          </a>
                          {res.guestEmail && (
                            <span className="text-[11px] text-stone-400 truncate max-w-[140px]" title={res.guestEmail}>
                              {res.guestEmail}
                            </span>
                          )}
                        </div>
                      </td>

                      {/* 3. Thời Gian Hẹn */}
                      <td className="py-3.5 px-4">
                        <div className="flex items-center gap-1.5 font-bold text-stone-900">
                          <Clock className="w-3.5 h-3.5 text-[#8F2635]" />
                          <span>
                            {new Date(res.reservationTime).toLocaleTimeString('vi-VN', {
                              hour: '2-digit',
                              minute: '2-digit',
                            })}
                          </span>
                        </div>
                        <div className="text-[11px] text-stone-500 mt-0.5">
                          {new Date(res.reservationTime).toLocaleDateString('vi-VN', {
                            weekday: 'short',
                            day: '2-digit',
                            month: '2-digit',
                            year: 'numeric',
                          })}
                        </div>
                        {dateCat === 'today' && !isCheckedIn && !isCancelled && (
                          <span className="inline-block mt-1 text-[10px] font-bold text-amber-700 bg-amber-100 px-1.5 py-0.2 rounded">
                            Hôm nay
                          </span>
                        )}
                      </td>

                      {/* 4. Số Khách & Bàn Gán */}
                      <td className="py-3.5 px-4">
                        <div className="flex items-center gap-1.5 text-stone-800 font-bold">
                          <Users className="w-3.5 h-3.5 text-stone-500" />
                          <span>{res.guestCount} khách</span>
                        </div>

                        {res.table ? (
                          <div className="flex items-center gap-1.5 mt-1">
                            <span className="px-2 py-0.5 rounded bg-brand-50 border border-brand-200 text-brand-800 font-mono font-bold text-[11px]">
                              Bàn {res.table.code}
                            </span>
                            <span className="text-[10px] text-stone-400">
                              ({res.table.area?.name || 'Sảnh'})
                            </span>
                          </div>
                        ) : (
                          <div className="mt-1">
                            <button
                              onClick={() => {
                                setAssignModalRes(res);
                                setSelectedNewTableId('');
                              }}
                              className="text-[11px] font-bold text-amber-700 bg-amber-50 hover:bg-amber-100 border border-amber-300 px-2 py-0.5 rounded-md flex items-center gap-1 transition-colors"
                            >
                              <AlertCircle className="w-3 h-3 text-amber-600" />
                              <span>Chưa gán bàn (Gán ngay)</span>
                            </button>
                          </div>
                        )}
                      </td>

                      {/* 5. Tiền Cọc */}
                      <td className="py-3.5 px-4">
                        {Number(res.depositAmount) > 0 ? (
                          <div>
                            <span className="font-mono font-bold text-emerald-700">
                              {Number(res.depositAmount).toLocaleString('vi-VN')}đ
                            </span>
                            <span className="block text-[10px] font-semibold text-emerald-600">
                              {res.depositPaid ? 'Đã thanh toán' : 'Chờ xác nhận cọc'}
                            </span>
                          </div>
                        ) : (
                          <span className="text-stone-400 text-xs italic">Không yêu cầu cọc</span>
                        )}
                      </td>

                      {/* 6. Yêu Cầu / Ghi Chú */}
                      <td className="py-3.5 px-4 max-w-[200px]">
                        {res.specialRequests ? (
                          <div className="p-1.5 rounded-lg bg-stone-50 border border-stone-200 text-[11px] text-stone-700 font-medium line-clamp-2" title={res.specialRequests}>
                            {res.specialRequests}
                          </div>
                        ) : (
                          <span className="text-stone-400 italic text-[11px]">—</span>
                        )}
                      </td>

                      {/* 7. Trạng Thái */}
                      <td className="py-3.5 px-4 whitespace-nowrap">
                        {getStatusBadge(res.status)}
                      </td>

                      {/* 8. Thao Tác (Actions) */}
                      <td className="py-3.5 px-4 text-center whitespace-nowrap">
                        <div className="flex items-center justify-center gap-1.5">
                          {/* Check-in Button (Chỉ cho check-in trong vòng 60 phút trước giờ hẹn và chưa quá 15 phút) */}
                          {(isConfirmed || isPending) && (() => {
                            const diffMs = new Date(res.reservationTime).getTime() - Date.now();
                            const canCheckInNow = diffMs <= 60 * 60 * 1000 && diffMs >= -15 * 60 * 1000;
                            const waitTitle =
                              diffMs > 60 * 60 * 1000
                                ? 'Chưa đến cận giờ (chỉ cho phép nhận bàn trong vòng 60 phút trước giờ hẹn)'
                                : diffMs < -15 * 60 * 1000
                                ? 'Đặt bàn đã quá hạn 15 phút'
                                : 'Nhận bàn đón khách vào chỗ';
                            return (
                              <button
                                onClick={() => handleCheckIn(res)}
                                disabled={actionLoading || !canCheckInNow}
                                className="px-3 py-1.5 bg-[#8F2635] hover:bg-[#70202D] disabled:bg-stone-300 disabled:text-stone-600 disabled:cursor-not-allowed text-white font-bold rounded-xl text-xs flex items-center gap-1 shadow-xs transition-all cursor-pointer"
                                title={waitTitle}
                              >
                                <UserCheck className="w-3.5 h-3.5" />
                                <span>{diffMs > 60 * 60 * 1000 ? 'Chờ cận giờ' : 'Nhận bàn'}</span>
                              </button>
                            );
                          })()}

                          {/* Confirm Button / Deposit Verification for PENDING */}
                          {isPending && (
                            <button
                              onClick={() => handleConfirmReservation(res)}
                              disabled={actionLoading}
                              className={`px-2.5 py-1.5 text-white font-bold rounded-xl text-xs flex items-center gap-1 shadow-xs transition-all cursor-pointer ${
                                Number(res.depositAmount || 0) > 0 && !res.depositPaid
                                  ? 'bg-amber-600 hover:bg-amber-500'
                                  : 'bg-emerald-600 hover:bg-emerald-500'
                              }`}
                              title={
                                Number(res.depositAmount || 0) > 0 && !res.depositPaid
                                  ? 'Xác nhận tiền cọc hoặc duyệt ngoại lệ'
                                  : 'Xác nhận duyệt đặt bàn'
                              }
                            >
                              {Number(res.depositAmount || 0) > 0 && !res.depositPaid ? (
                                <CreditCard className="w-3.5 h-3.5" />
                              ) : (
                                <Check className="w-3.5 h-3.5" />
                              )}
                              <span>
                                {Number(res.depositAmount || 0) > 0 && !res.depositPaid ? 'Xác nhận cọc' : 'Duyệt'}
                              </span>
                            </button>
                          )}

                          {/* Detail Button */}
                          <button
                            onClick={() => setDetailModalRes(res)}
                            className="p-1.5 bg-stone-100 hover:bg-stone-200 text-stone-700 rounded-xl transition-colors"
                            title="Xem chi tiết phiếu đặt bàn"
                          >
                            <Eye className="w-4 h-4" />
                          </button>

                          {/* Cancel Button */}
                          {!isCheckedIn && !isCancelled && (
                            <button
                              onClick={() => setCancelModalRes(res)}
                              className="p-1.5 bg-rose-50 hover:bg-rose-100 text-rose-600 rounded-xl transition-colors"
                              title="Hủy đặt bàn"
                            >
                              <X className="w-4 h-4" />
                            </button>
                          )}
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {/* 5. MODAL: CHI TIẾT ĐẶT BÀN (RESERVATION DETAIL MODAL) */}
      {detailModalRes && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 backdrop-blur-xs p-4">
          <div className="bg-white rounded max-w-xl w-full p-6 shadow-2xl border border-stone-200 space-y-6">
            <div className="flex items-start justify-between border-b border-stone-200 pb-4">
              <div>
                <span className="text-xs font-bold text-[#8F2635] uppercase tracking-widest block">
                  Phiếu Xác Nhận Đặt Chỗ
                </span>
                <h3 className="text-xl font-bold font-display text-stone-900 mt-0.5">
                  Chi Tiết Đặt Bàn {detailModalRes.reservationCode}
                </h3>
              </div>
              <button
                onClick={() => setDetailModalRes(null)}
                className="p-2 text-stone-400 hover:text-stone-700 rounded-xl"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="space-y-4 text-xs">
              {/* Status Header Bar */}
              <div className="flex items-center justify-between p-3 rounded bg-stone-50 border border-stone-200">
                <span className="font-semibold text-stone-600">Trạng Thái Đặt Chỗ:</span>
                <div>{getStatusBadge(detailModalRes.status)}</div>
              </div>

              {/* Guest & Table Info Grid */}
              <div className="grid grid-cols-2 gap-4">
                <div className="p-3.5 rounded bg-stone-50/80 border border-stone-200/80 space-y-1.5">
                  <span className="text-[10px] font-bold text-stone-400 uppercase tracking-wider block">
                    Khách Hàng
                  </span>
                  <div className="text-sm font-bold text-stone-900">{detailModalRes.guestName}</div>
                  <div className="text-stone-600 font-mono">{detailModalRes.guestPhone}</div>
                  {detailModalRes.guestEmail && (
                    <div className="text-stone-500 text-[11px]">{detailModalRes.guestEmail}</div>
                  )}
                </div>

                <div className="p-3.5 rounded bg-stone-50/80 border border-stone-200/80 space-y-1.5">
                  <span className="text-[10px] font-bold text-stone-400 uppercase tracking-wider block">
                    Bàn & Vị Trí
                  </span>
                  <div className="text-sm font-bold text-stone-900">
                    {detailModalRes.table ? `Bàn ${detailModalRes.table.code}` : 'Chưa chỉ định bàn'}
                  </div>
                  <div className="text-stone-600">
                    {detailModalRes.table?.area?.name || 'Khu vực tự do'}
                  </div>
                  <div className="text-stone-500 text-[11px]">
                    Sức chứa: {detailModalRes.table?.capacity || '—'} chỗ
                  </div>
                </div>
              </div>

              {/* Timing & Party Size */}
              <div className="grid grid-cols-3 gap-3">
                <div className="p-3 rounded bg-stone-50 border border-stone-200 text-center">
                  <span className="text-[10px] text-stone-400 font-semibold block">Số Khách</span>
                  <span className="text-base font-black text-stone-900 mt-0.5 block">
                    {detailModalRes.guestCount} người
                  </span>
                </div>

                <div className="p-3 rounded bg-stone-50 border border-stone-200 text-center">
                  <span className="text-[10px] text-stone-400 font-semibold block">Giờ Đến</span>
                  <span className="text-base font-black text-[#8F2635] mt-0.5 block">
                    {new Date(detailModalRes.reservationTime).toLocaleTimeString('vi-VN', {
                      hour: '2-digit',
                      minute: '2-digit',
                    })}
                  </span>
                </div>

                <div className="p-3 rounded bg-stone-50 border border-stone-200 text-center">
                  <span className="text-[10px] text-stone-400 font-semibold block">Tiền Cọc</span>
                  <span className="text-base font-black text-emerald-700 mt-0.5 block font-mono">
                    {Number(detailModalRes.depositAmount) > 0
                      ? `${(Number(detailModalRes.depositAmount) / 1000).toLocaleString()}k`
                      : '0đ'}
                  </span>
                </div>
              </div>

              {/* Special Requests */}
              {detailModalRes.specialRequests && (
                <div className="p-3 rounded bg-amber-50/70 border border-amber-200/80">
                  <span className="text-[10px] font-bold text-amber-900 uppercase block mb-1">
                    Ghi Chú & Yêu Cầu Đặc Biệt:
                  </span>
                  <p className="text-amber-800 text-xs">{detailModalRes.specialRequests}</p>
                </div>
              )}

              {/* Branch Information */}
              <div className="p-3 rounded bg-stone-50 border border-stone-200 text-stone-600 space-y-1 text-[11px]">
                <div className="font-bold text-stone-900">
                  {detailModalRes.branch?.name || 'Nhà Hàng Ẩm Thực Hương Việt'}
                </div>
                <div>{detailModalRes.branch?.address || '136 Nguyễn Du, Quận 1, TP. HCM'}</div>
                <div>Hotline hỗ trợ: {detailModalRes.branch?.phone || '1900 6868'}</div>
              </div>
            </div>

            {/* Modal Actions */}
            <div className="flex items-center justify-between border-t border-stone-200 pt-4">
              <button
                type="button"
                onClick={() => window.print()}
                className="px-4 py-2 bg-stone-100 hover:bg-stone-200 text-stone-700 font-bold rounded-xl text-xs flex items-center gap-1.5 transition-colors cursor-pointer"
              >
                <Printer className="w-4 h-4" />
                <span>In Phiếu Đặt</span>
              </button>

              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => setDetailModalRes(null)}
                  className="px-4 py-2 text-stone-600 hover:bg-stone-100 font-bold rounded-xl text-xs transition-colors cursor-pointer"
                >
                  Đóng
                </button>

                {(detailModalRes.status === 'CONFIRMED' || detailModalRes.status === 'PENDING') && (
                  <button
                    type="button"
                    onClick={() => handleCheckIn(detailModalRes)}
                    disabled={actionLoading}
                    className="px-5 py-2 bg-[#8F2635] hover:bg-[#70202D] text-white font-bold rounded-xl text-xs flex items-center gap-1.5 shadow-sm transition-all cursor-pointer"
                  >
                    <UserCheck className="w-4 h-4" />
                    <span>Nhận Bàn Ngay</span>
                  </button>
                )}
              </div>
            </div>
          </div>
        </div>
      )}

      {/* 6. MODAL: GÁN / ĐỔI BÀN (ASSIGN TABLE MODAL) */}
      {assignModalRes && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 backdrop-blur-xs p-4">
          <div className="bg-white rounded max-w-md w-full p-6 shadow-2xl border border-stone-200">
            <h3 className="text-lg font-bold text-stone-900 mb-2">
              Chỉ Định Bàn Cho Lượt Đặt {assignModalRes.reservationCode}
            </h3>
            <p className="text-xs text-stone-500 mb-4">
              Khách hàng: <strong>{assignModalRes.guestName}</strong> ({assignModalRes.guestCount} người). Vui lòng chọn bàn phù hợp.
            </p>

            <form onSubmit={handleAssignTableSubmit} className="space-y-4">
              <div>
                <label className="block text-xs font-bold text-stone-700 mb-1.5">
                  Chọn Bàn Khả Dụng
                </label>
                <select
                  value={selectedNewTableId}
                  onChange={(e) => setSelectedNewTableId(e.target.value)}
                  required
                  className="w-full h-11 px-3 text-xs font-semibold rounded-xl bg-stone-50 border border-stone-300 text-stone-900 focus:outline-none focus:border-brand-500"
                >
                  <option value="">-- Chọn bàn ăn cho khách --</option>
                  {dbTables
                    .filter((t) => t.capacity >= assignModalRes.guestCount)
                    .map((tbl) => (
                      <option key={tbl.id} value={tbl.id}>
                        Bàn {tbl.code} ({tbl.capacity} chỗ) - {tbl.area?.name || 'Sảnh'} [Trạng thái: {tbl.status}]
                      </option>
                    ))}
                </select>
              </div>

              <div className="flex justify-end gap-2 pt-2 border-t border-stone-200">
                <button
                  type="button"
                  onClick={() => setAssignModalRes(null)}
                  className="px-4 py-2 text-xs font-bold text-stone-600 hover:bg-stone-100 rounded-xl"
                >
                  Hủy
                </button>
                <button
                  type="submit"
                  disabled={actionLoading || !selectedNewTableId}
                  className="px-5 py-2 text-xs font-bold text-white bg-[#8F2635] hover:bg-brand-500 rounded-xl shadow-sm transition-all"
                >
                  {actionLoading ? 'Đang lưu...' : 'Xác Nhận Gán Bàn'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* 7. MODAL: HỦY ĐẶT BÀN (CANCEL MODAL) */}
      {cancelModalRes && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 backdrop-blur-xs p-4">
          <div className="bg-white rounded max-w-md w-full p-6 shadow-2xl border border-stone-200">
            <h3 className="text-lg font-bold text-rose-900 mb-1 flex items-center gap-2">
              <AlertCircle className="w-5 h-5 text-rose-600" />
              <span>Xác Nhận Hủy Đặt Bàn</span>
            </h3>
            <p className="text-xs text-stone-500 mb-4">
              Bạn có chắc chắn muốn hủy lượt đặt <strong>{cancelModalRes.reservationCode}</strong> của khách hàng <strong>{cancelModalRes.guestName}</strong>?
            </p>

            <form onSubmit={handleCancelSubmit} className="space-y-4">
              <div>
                <label className="block text-xs font-bold text-stone-700 mb-1">
                  Lý Do Hủy Đặt Chỗ
                </label>
                <textarea
                  value={cancelReason}
                  onChange={(e) => setCancelReason(e.target.value)}
                  placeholder="Ví dụ: Khách gọi điện báo bận đột xuất, Khách quá giờ giữ bàn 30 phút..."
                  rows={3}
                  className="w-full p-3 text-xs rounded-xl bg-stone-50 border border-stone-300 text-stone-900 focus:outline-none focus:border-rose-500"
                />
              </div>

              <div className="flex justify-end gap-2 pt-2 border-t border-stone-200">
                <button
                  type="button"
                  onClick={() => setCancelModalRes(null)}
                  className="px-4 py-2 text-xs font-bold text-stone-600 hover:bg-stone-100 rounded-xl"
                >
                  Quay Lại
                </button>
                <button
                  type="submit"
                  disabled={actionLoading}
                  className="px-5 py-2 text-xs font-bold text-white bg-rose-600 hover:bg-rose-500 rounded-xl shadow-sm transition-all"
                >
                  {actionLoading ? 'Đang hủy...' : 'Đồng Ý Hủy Đặt Chỗ'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* 8. MODAL: XÁC NHẬN TIỀN CỌC / DUYỆT NGOẠI LỆ */}
      {depositModalRes && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 backdrop-blur-xs p-4">
          <div className="bg-white rounded-xl max-w-md w-full p-6 shadow-2xl border border-stone-200 space-y-4">
            <div className="flex items-start justify-between border-b border-stone-200 pb-3">
              <div>
                <h3 className="text-base font-bold text-stone-900 flex items-center gap-2">
                  <CreditCard className="w-4 h-4 text-[#8F2635]" />
                  <span>Xác Nhận Cọc — {depositModalRes.reservationCode}</span>
                </h3>
                <p className="text-xs text-stone-500 mt-0.5">
                  {depositModalRes.guestName} ({depositModalRes.guestCount} khách) • Cọc:{' '}
                  <strong className="text-[#8F2635]">
                    {Number(depositModalRes.depositAmount || 0).toLocaleString('vi-VN')}đ
                  </strong>
                </p>
              </div>
              <button
                type="button"
                onClick={() => setDepositModalRes(null)}
                className="p-1 text-stone-400 hover:text-stone-700 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <form onSubmit={handleConfirmDepositSubmit} className="space-y-3.5 text-xs">
              <div className="grid grid-cols-2 gap-2">
                <button
                  type="button"
                  onClick={() => setDepositMode('PAID')}
                  className={`p-2.5 rounded-lg border font-bold cursor-pointer transition-colors ${
                    depositMode === 'PAID'
                      ? 'bg-emerald-50 border-emerald-500 text-emerald-800'
                      : 'bg-stone-50 border-stone-200 text-stone-600'
                  }`}
                >
                  Đã thu tiền cọc
                </button>
                <button
                  type="button"
                  onClick={() => setDepositMode('EXCEPTION')}
                  className={`p-2.5 rounded-lg border font-bold cursor-pointer transition-colors ${
                    depositMode === 'EXCEPTION'
                      ? 'bg-amber-50 border-amber-500 text-amber-800'
                      : 'bg-stone-50 border-stone-200 text-stone-600'
                  }`}
                >
                  Duyệt ngoại lệ
                </button>
              </div>

              {depositMode === 'PAID' ? (
                <div>
                  <label className="block font-bold text-stone-700 mb-1">
                    Mã giao dịch / Tham chiếu thu cọc (nếu có)
                  </label>
                  <input
                    type="text"
                    value={depositRef}
                    onChange={(e) => setDepositRef(e.target.value)}
                    placeholder="VD: VCB-991823 / Tiền mặt tại quầy"
                    className="w-full h-10 px-3 rounded-lg bg-stone-50 border border-stone-300 text-stone-900 focus:outline-none focus:border-[#8F2635]"
                  />
                </div>
              ) : (
                <div>
                  <label className="block font-bold text-stone-700 mb-1">
                    Lý do duyệt ngoại lệ không cần cọc trước *
                  </label>
                  <textarea
                    required
                    minLength={5}
                    rows={3}
                    value={depositExceptionReason}
                    onChange={(e) => setDepositExceptionReason(e.target.value)}
                    placeholder="VD: Khách quen VIP xác nhận qua hotline quản lý..."
                    className="w-full p-2.5 rounded-lg bg-stone-50 border border-stone-300 text-stone-900 focus:outline-none focus:border-amber-500"
                  />
                </div>
              )}

              <div className="flex justify-end gap-2 pt-2 border-t border-stone-200">
                <button
                  type="button"
                  onClick={() => setDepositModalRes(null)}
                  className="px-4 py-2 font-bold text-stone-600 hover:bg-stone-100 rounded-lg cursor-pointer"
                >
                  Đóng
                </button>
                <button
                  type="submit"
                  disabled={actionLoading}
                  className="px-4 py-2 font-bold text-white bg-[#8F2635] hover:bg-[#70202D] rounded-lg cursor-pointer disabled:opacity-50"
                >
                  {actionLoading ? 'Đang xử lý...' : 'Xác nhận giữ bàn'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};
