import React, { useState, useEffect, useMemo } from 'react';
import { useSearchParams, useNavigate, useLocation, Link } from 'react-router-dom';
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
  LogIn,
  Lock,
  Search,
  Filter,
  RefreshCw,
  MapPin,
  Users,
  ChevronRight,
  ArrowLeft,
  RotateCcw,
  Sparkles,
  Layers,
  Printer,
  X,
  ShieldCheck,
  Receipt,
  Check,
} from 'lucide-react';
import { api } from '../services/api';
import { getSocket } from '../services/socket';
import { MenuItem, ServiceSession, Order, Table } from '../types';
import { useAuth } from '../context/AuthContext';
import { TableQRModal } from '../components/TableQRModal';

// Helper to resolve authentic table photos
export const getTableImage = (code: string, areaName?: string, capacity?: number): string => {
  const c = (code || '').toUpperCase();
  const a = (areaName || '').toLowerCase();
  const cap = capacity || 4;

  if (c === 'B05') return '/images/tables/table-b05.jpg';
  if (c === 'VIP-01') return '/images/tables/table-vip.jpg';
  if (c === 'VIP-02') return '/images/tables/table-round-6.jpg';
  if (c.startsWith('VIP') || a.includes('vip')) return '/images/tables/table-vip.jpg';
  if (c.startsWith('SV') || a.includes('vườn')) return '/images/tables/table-garden.jpg';
  if (c === 'B01' || cap <= 2) return '/images/tables/table-private-room.jpg';
  if (c === 'B02' || c === 'B03' || cap === 4) return '/images/tables/table-square-4.jpg';
  if (cap >= 8) return '/images/tables/table-round-6.jpg';
  return '/images/tables/table-rectangle-6.jpg';
};

// Calculate effective table status based on table state
export const getTableEffectiveStatus = (
  tbl: any
): 'AVAILABLE' | 'OCCUPIED' | 'RESERVED' | 'CLEANING' | 'MAINTENANCE' => {
  if (tbl.effectiveStatus) return tbl.effectiveStatus;
  if (tbl.status === 'MAINTENANCE') return 'MAINTENANCE';
  if (tbl.status === 'CLEANING') return 'CLEANING';
  if (tbl.hasActiveSession || (tbl.serviceSessions && tbl.serviceSessions.length > 0)) {
    return 'OCCUPIED';
  }
  if (tbl.status === 'OCCUPIED') return 'OCCUPIED';
  const nowMs = Date.now();
  const hasNearReservation = (tbl.reservations || []).some((r: any) => {
    if (!r?.reservationTime) return true;
    const diffMs = new Date(r.reservationTime).getTime() - nowMs;
    return diffMs >= -15 * 60 * 1000 && diffMs <= 90 * 60 * 1000;
  });
  if (hasNearReservation) return 'RESERVED';
  return tbl.status || 'AVAILABLE';
};

export const QROrderPage: React.FC = () => {
  const [searchParams, setSearchParams] = useSearchParams();
  const navigate = useNavigate();
  const location = useLocation();
  const { isAuthenticated, user } = useAuth();

  // Mode: Directory view vs Order view
  const initialTableCode = searchParams.get('table');
  const [selectedTableCode, setSelectedTableCode] = useState<string | null>(initialTableCode);
  const [qrToken, setQrToken] = useState<string | null>(() => {
    const urlToken = searchParams.get('token') || searchParams.get('sessionToken');
    if (urlToken) return urlToken;
    if (initialTableCode) {
      return sessionStorage.getItem(`hv_qr_token_${initialTableCode.toUpperCase()}`);
    }
    return null;
  });
  const [showQRModal, setShowQRModal] = useState<boolean>(false);

  // Data states
  const [tables, setTables] = useState<any[]>([]);
  const [menuItems, setMenuItems] = useState<MenuItem[]>([]);
  const [session, setSession] = useState<ServiceSession | null>(null);
  const [myActiveSession, setMyActiveSession] = useState<ServiceSession | null>(null);
  const [cart, setCart] = useState<Array<{ menuItem: MenuItem; quantity: number; notes: string }>>([]);

  // UI & Filter states
  const [loading, setLoading] = useState<boolean>(true);
  const [searchTableQuery, setSearchTableQuery] = useState<string>('');
  const [selectedAreaFilter, setSelectedAreaFilter] = useState<string>('all');
  const [selectedStatusFilter, setSelectedStatusFilter] = useState<string>('all');
  const [activeTab, setActiveTab] = useState<'menu' | 'cart' | 'status'>('menu');
  const [toastMsg, setToastMsg] = useState<{ type: 'success' | 'error'; text: string } | null>(null);

  const [tableError, setTableError] = useState<string | null>(null);
  const [isSubmittingWalkIn, setIsSubmittingWalkIn] = useState<boolean>(false);
  const [isSubmittingOrder, setIsSubmittingOrder] = useState<boolean>(false);
  const [menuSearchQuery, setMenuSearchQuery] = useState<string>('');

  // Interactive Modals
  const [privacyAlert, setPrivacyAlert] = useState<{
    isOpen: boolean;
    title: string;
    message: string;
    tableCode: string;
  } | null>(null);

  const [walkInModal, setWalkInModal] = useState<{
    isOpen: boolean;
    table: any;
    guestCount: number;
    guestName: string;
    note: string;
  } | null>(null);

  const [callStaffModal, setCallStaffModal] = useState<{
    isOpen: boolean;
    reason: string;
    customNote: string;
  } | null>(null);

  const [receiptModal, setReceiptModal] = useState<{
    isOpen: boolean;
    invoice: any;
  } | null>(null);

  const [selectedCategory, setSelectedCategory] = useState<string>('ALL');

  // Accessibility: Support Escape key to close modals
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        if (walkInModal?.isOpen) setWalkInModal(null);
        if (callStaffModal?.isOpen) setCallStaffModal(null);
        if (receiptModal?.isOpen) setReceiptModal(null);
        if (privacyAlert?.isOpen) setPrivacyAlert(null);
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [walkInModal, callStaffModal, receiptModal, privacyAlert]);

  const isStaff = user && ['WAITER', 'CASHIER', 'CHEF', 'RECEPTIONIST', 'MANAGER', 'SUPER_ADMIN'].includes(user.role);
  const hasGuestQrAccess = Boolean(qrToken && session?.sessionToken && session.sessionToken === qrToken);
  const canOrderAtTable = isAuthenticated || hasGuestQrAccess;

  const showToast = (text: string, type: 'success' | 'error' = 'success') => {
    setToastMsg({ type, text });
    setTimeout(() => setToastMsg(null), 3500);
  };

  // 1. Chỉ tải danh sách bàn khi là nhân viên nội bộ đúng chi nhánh (khách hàng không được xem trạng thái mọi bàn công khai)
  const loadAllTables = async () => {
    if (!isStaff) {
      setTables([]);
      setLoading(false);
      return;
    }
    try {
      setLoading(true);
      setTableError(null);
      const tablesData = await api.getPublicTables(user?.branchId || undefined);
      setTables(tablesData || []);
    } catch (err: any) {
      console.error('Lỗi tải danh sách bàn:', err);
      setTableError(err.message || 'Không thể kết nối đến máy chủ để tải sơ đồ bàn ăn');
      setTables([]);
    } finally {
      setLoading(false);
    }
  };

  // 2. Tải phiên hoạt động của chính người dùng đang đăng nhập
  const loadMyActiveSession = async () => {
    if (!isAuthenticated) {
      setMyActiveSession(null);
      return;
    }
    try {
      const activeSess = await api.getMyActiveSession();
      setMyActiveSession(activeSess);
      if (activeSess && !selectedTableCode && activeSess.table?.code) {
        // Tự động gợi ý bàn của chính khách
      }
    } catch (err: any) {
      console.warn('Lỗi tải phiên của tôi:', err.message);
    }
  };

  // 3. Tải chi tiết phiên phục vụ để gọi món (hỗ trợ cả tài khoản đăng nhập và sessionToken từ mã QR)
  const loadTableOrderData = async (
    tblCode: string,
    tokenOverride?: string | null,
    branchOverride?: string | null
  ) => {
    const effectiveToken =
      tokenOverride !== undefined
        ? tokenOverride
        : sessionStorage.getItem(`hv_qr_token_${tblCode.toUpperCase()}`);
    const effectiveBranchId =
      branchOverride !== undefined ? branchOverride : searchParams.get('branchId');

    try {
      setLoading(true);
      const [sessData, itemsData] = await Promise.all([
        api.getTableSession(tblCode, effectiveToken || undefined, effectiveBranchId || undefined),
        api.getMenuItems(),
      ]);

      if (!isStaff && !sessData) {
        if (effectiveToken) {
          sessionStorage.removeItem(`hv_qr_token_${tblCode.toUpperCase()}`);
          setQrToken(null);
        }
        setSession(null);
        setTableError(`Bàn ${tblCode} hiện chưa mở phiên phục vụ hoặc mã QR đã hết hạn.`);
        setSelectedTableCode(null);
        setSearchParams({});
        return;
      }

      setSession(sessData);
      setTableError(null);
      if (sessData?.sessionToken && effectiveToken) {
        setQrToken(sessData.sessionToken);
        sessionStorage.setItem(`hv_qr_token_${tblCode.toUpperCase()}`, sessData.sessionToken);
      }
      setMenuItems(
        itemsData.filter((i) => i.status !== 'DISCONTINUED' && !i.code.startsWith('ITEM-'))
      );
    } catch (err: any) {
      console.error('Lỗi tải chi tiết bàn:', err);
      if (effectiveToken) {
        sessionStorage.removeItem(`hv_qr_token_${tblCode.toUpperCase()}`);
        setQrToken(null);
      }
      setSession(null);
      setTableError(
        err.message ||
          'Mã QR không hợp lệ, đã hết hạn hoặc bàn chưa mở phiên phục vụ. Vui lòng liên hệ nhân viên tại bàn.'
      );
      showToast(err.message || 'Không thể truy cập phiên gọi món của bàn này', 'error');
      setSelectedTableCode(null);
      setSearchParams({});
    } finally {
      setLoading(false);
    }
  };

  // Khởi tạo
  useEffect(() => {
    if (isStaff) {
      loadAllTables();
    } else if (!searchParams.get('table')) {
      setLoading(false);
    }
    loadMyActiveSession();
  }, [isAuthenticated, isStaff]);

  // Đồng bộ URL param table & QR token
  useEffect(() => {
    const tableParam = searchParams.get('table');
    const urlToken = searchParams.get('token') || searchParams.get('sessionToken');
    const urlBranch = searchParams.get('branchId');

    if (tableParam) {
      const storageKey = `hv_qr_token_${tableParam.toUpperCase()}`;
      if (urlToken) {
        sessionStorage.setItem(storageKey, urlToken);
      }
      const activeToken = urlToken || sessionStorage.getItem(storageKey);
      setQrToken(activeToken);
      setSelectedTableCode(tableParam);
      loadTableOrderData(tableParam, activeToken, urlBranch);
    } else {
      setSelectedTableCode(null);
      setQrToken(null);
      setSession(null);
    }
  }, [searchParams]);

  // Lắng nghe Socket.IO thời gian thực
  useEffect(() => {
    const socket = getSocket();

    if (selectedTableCode && (session || isStaff)) {
      socket.emit('join:room', {
        room: `room_table_${selectedTableCode}`,
        sessionToken: qrToken || undefined,
        branchId: searchParams.get('branchId') || session?.branchId || undefined,
      });
    }
    if (user?.id) {
      socket.emit('join:room', `room_customer_${user.id}`);
    }

    // Sự kiện bàn thay đổi trạng thái
    const handleTableStatusChanged = (updatedTable: any) => {
      setTables((prev) =>
        prev.map((t) =>
          t.id === updatedTable.id || t.code === updatedTable.code ? { ...t, ...updatedTable } : t
        )
      );
      if (selectedTableCode && (updatedTable.code === selectedTableCode || updatedTable.id === session?.tableId)) {
        if (updatedTable.status === 'CLEANING') {
          // Bàn chuyển sang dọn dẹp sau khi thanh toán
          loadTableOrderData(selectedTableCode);
        }
      }
    };

    // Sự kiện yêu cầu thanh toán được ghi nhận
    const handlePaymentRequested = (payload: any) => {
      if (selectedTableCode && payload.tableCode === selectedTableCode) {
        setSession((prev: any) => (prev ? { ...prev, status: 'PAYMENT_PENDING' } : prev));
        showToast('Yêu cầu thanh toán đang được thu ngân tiếp nhận xử lý...', 'success');
      }
    };

    // Sự kiện thu ngân xác nhận thanh toán thành công và trả hóa đơn
    const handlePaymentConfirmed = (invoice: any) => {
      setReceiptModal({ isOpen: true, invoice });
      setCart([]);
      setSession((prev: any) => (prev ? { ...prev, status: 'CLOSED' } : prev));
      setMyActiveSession(null);
      if (selectedTableCode) {
        sessionStorage.removeItem(`hv_qr_token_${selectedTableCode.toUpperCase()}`);
      }
      setQrToken(null);
      showToast('Thu ngân đã xác nhận thanh toán thành công!', 'success');
    };

    // Sự kiện bếp cập nhật món ăn
    const handleKitchenItemUpdated = () => {
      if (selectedTableCode) {
        const tok = qrToken || sessionStorage.getItem(`hv_qr_token_${selectedTableCode.toUpperCase()}`) || undefined;
        api.getTableSession(selectedTableCode, tok, searchParams.get('branchId') || undefined).then((s) => setSession(s)).catch(() => {});
      }
    };

    const handleSessionTransferred = (payload: any) => {
      if (
        selectedTableCode &&
        payload?.fromTableCode &&
        payload.fromTableCode.toUpperCase() === selectedTableCode.toUpperCase() &&
        payload?.toTableCode
      ) {
        const oldKey = `hv_qr_token_${payload.fromTableCode.toUpperCase()}`;
        const newKey = `hv_qr_token_${payload.toTableCode.toUpperCase()}`;
        const existingTok = qrToken || sessionStorage.getItem(oldKey);
        if (existingTok) {
          sessionStorage.setItem(newKey, existingTok);
          sessionStorage.removeItem(oldKey);
        }
        showToast(`Bàn phục vụ đã được chuyển từ ${payload.fromTableCode} sang ${payload.toTableCode}`, 'success');
        setSelectedTableCode(payload.toTableCode);
        setSearchParams({
          table: payload.toTableCode,
          ...(existingTok ? { token: existingTok } : {}),
        });
      }
      loadAllTables();
    };

    socket.on('table:status_changed', handleTableStatusChanged);
    socket.on('table:payment_requested', handlePaymentRequested);
    socket.on('payment:confirmed', handlePaymentConfirmed);
    socket.on('kitchen:item_updated', handleKitchenItemUpdated);
    socket.on('table:order_updated', handleKitchenItemUpdated);
    socket.on('session:table_transferred', handleSessionTransferred);

    return () => {
      if (selectedTableCode) {
        socket.emit('leave:room', `room_table_${selectedTableCode}`);
      }
      socket.off('table:status_changed', handleTableStatusChanged);
      socket.off('table:payment_requested', handlePaymentRequested);
      socket.off('payment:confirmed', handlePaymentConfirmed);
      socket.off('kitchen:item_updated', handleKitchenItemUpdated);
      socket.off('table:order_updated', handleKitchenItemUpdated);
      socket.off('session:table_transferred', handleSessionTransferred);
    };
  }, [selectedTableCode, user?.id]);

  // Điều hướng đến đăng nhập
  const redirectToLogin = (msg = 'Vui lòng đăng nhập để sử dụng chức năng gọi món.') => {
    showToast(msg, 'error');
    setTimeout(() => {
      const returnUrl = encodeURIComponent(location.pathname + location.search);
      navigate(`/login?redirect=${returnUrl}&message=${encodeURIComponent(msg)}`);
    }, 600);
  };

  // Xử lý khi nhấn vào một bàn trên sơ đồ
  const handleTableClick = (tbl: any) => {
    const effectiveStatus = getTableEffectiveStatus(tbl);

    // 1. Nếu là bàn của chính khách hàng
    if (myActiveSession && myActiveSession.table?.code === tbl.code) {
      setSearchParams({ table: tbl.code });
      setSelectedTableCode(tbl.code);
      loadTableOrderData(tbl.code);
      return;
    }

    // 2. Nếu là nhân viên nhà hàng (có quyền phục vụ mọi bàn)
    if (isStaff) {
      setSearchParams({ table: tbl.code });
      setSelectedTableCode(tbl.code);
      loadTableOrderData(tbl.code);
      return;
    }

    // 3. Khách hàng thông thường hoặc khách chưa đăng nhập:
    if (effectiveStatus === 'OCCUPIED') {
      setPrivacyAlert({
        isOpen: true,
        title: 'Bàn Đang Phục Vụ Khách Khác',
        message:
          'Bàn này hiện đang phục vụ khách hàng khác. Để đảm bảo tính riêng tư và bảo mật thông tin, danh sách món ăn và hóa đơn của bàn khác không thể truy cập.',
        tableCode: tbl.code,
      });
      return;
    }

    if (effectiveStatus === 'CLEANING') {
      setPrivacyAlert({
        isOpen: true,
        title: 'Bàn Đang Dọn Dẹp & Khử Trùng',
        message:
          'Bàn này đang được nhân viên phục vụ dọn dẹp vệ sinh sạch sẽ để sẵn sàng đón lượt khách tiếp theo. Quý khách vui lòng chọn bàn khác hoặc chờ ít phút.',
        tableCode: tbl.code,
      });
      return;
    }

    if (effectiveStatus === 'RESERVED') {
      setPrivacyAlert({
        isOpen: true,
        title: 'Bàn Đã Được Đặt Trước',
        message:
          'Bàn này đã được giữ chỗ cho lượt đặt trước. Quý khách vui lòng chọn bàn trống khác hoặc liên hệ lễ tân để được hỗ trợ sắp xếp chu đáo.',
        tableCode: tbl.code,
      });
      return;
    }

    if (effectiveStatus === 'MAINTENANCE') {
      setPrivacyAlert({
        isOpen: true,
        title: 'Bàn Tạm Ngừng Phục Vụ',
        message: 'Bàn này đang trong thời gian bảo trì trang thiết bị.',
        tableCode: tbl.code,
      });
      return;
    }

    // 4. Nếu bàn đang TRỐNG (AVAILABLE) - Khách đến chưa đặt bàn
    if (effectiveStatus === 'AVAILABLE') {
      if (!isAuthenticated) {
        redirectToLogin(`Quý khách muốn check-in tại Bàn ${tbl.code}? Vui lòng đăng nhập để nhân viên tiếp đón và phục vụ chu đáo.`);
        return;
      }

      // Đã đăng nhập nhưng kiểm tra xem đã có bàn nào đang mở chưa
      if (myActiveSession) {
        setPrivacyAlert({
          isOpen: true,
          title: 'Quý Khách Đang Có Bàn Phục Vụ',
          message: `Quý khách hiện đang có phiên phục vụ tại Bàn ${myActiveSession.table?.code}. Vui lòng tiếp tục gọi món tại bàn của mình hoặc hoàn tất thanh toán trước khi mở bàn mới.`,
          tableCode: tbl.code,
        });
        return;
      }

      // Mở modal check-in nhận bàn trực tiếp cho khách chưa đặt bàn
      setWalkInModal({
        isOpen: true,
        table: tbl,
        guestCount: tbl.capacity >= 2 ? 2 : 1,
        guestName: user?.fullName || 'Quý khách',
        note: 'Cần nhân viên ra bàn hỗ trợ gọi món',
      });
    }
  };

  // Xác nhận check-in nhận bàn trực tiếp cho khách chưa đặt bàn
  const handleConfirmWalkIn = async (callStaffImmediately = true) => {
    if (!walkInModal || !walkInModal.table || isSubmittingWalkIn) return;
    try {
      setIsSubmittingWalkIn(true);
      setLoading(true);
      const newSession = await api.requestWalkIn({
        tableCode: walkInModal.table.code,
        guestCount: walkInModal.guestCount,
        branchId: walkInModal.table.branchId,
      });

      // Phát realtime thông báo chuông khẩn cấp cho nhân viên phục vụ
      if (callStaffImmediately) {
        try {
          const socket = getSocket();
          socket.emit('call:staff', {
            tableCode: walkInModal.table.code,
            reason: walkInModal.note || 'Khách vừa check-in bàn trống - Cần nhân viên ra bàn hỗ trợ gọi món',
            guestCount: walkInModal.guestCount,
            guestName: walkInModal.guestName || user?.fullName || 'Khách tại bàn',
          });
        } catch (sErr) {
          console.warn('Lỗi phát socket call:staff:', sErr);
        }
      }

      const tableCode = walkInModal.table.code;
      setWalkInModal(null);
      showToast(
        callStaffImmediately
          ? `Check-in Bàn ${tableCode} thành công! Hệ thống đã gửi thông báo đến nhân viên phục vụ để ra bàn tiếp đón và hỗ trợ quý khách gọi món.`
          : `Check-in Bàn ${tableCode} thành công! Quý khách có thể tự chọn món trên thực đơn.`,
        'success'
      );
      setMyActiveSession(newSession);
      setSearchParams({ table: tableCode });
      setSelectedTableCode(tableCode);
      loadTableOrderData(tableCode);
      loadAllTables();
    } catch (err: any) {
      showToast(err.message || 'Không thể nhận bàn vào lúc này', 'error');
    } finally {
      setIsSubmittingWalkIn(false);
      setLoading(false);
    }
  };

  // Khách gửi yêu cầu gọi nhân viên phục vụ ra bàn từ modal
  const handleSubmitCallStaff = async () => {
    if (!callStaffModal || !selectedTableCode) return;
    try {
      const reasonText = callStaffModal.customNote.trim()
        ? `${callStaffModal.reason}: ${callStaffModal.customNote.trim()}`
        : callStaffModal.reason;

      const socket = getSocket();
      socket.emit('call:staff', {
        tableCode: selectedTableCode,
        reason: reasonText,
        guestCount: session?.guestCount || 2,
        guestName: user?.fullName || 'Khách tại bàn',
      });

      api.callStaff(selectedTableCode, reasonText).catch(() => {});

      setCallStaffModal(null);
      showToast(`Đã gửi yêu cầu "${reasonText}" đến nhân viên phục vụ! Nhân viên sẽ ra bàn ngay.`, 'success');
    } catch (err: any) {
      showToast('Không thể kết nối đến nhân viên vào lúc này', 'error');
    }
  };

  const handleBackToDirectory = () => {
    setSearchParams({});
    setSelectedTableCode(null);
    setCart([]);
    loadAllTables();
    loadMyActiveSession();
  };

  // Khu vực duy nhất
  const areas = useMemo(() => {
    const set = new Set<string>();
    tables.forEach((t) => {
      if (t.area?.name) set.add(t.area.name);
    });
    return Array.from(set);
  }, [tables]);

  // Bộ lọc bàn công khai
  const filteredTables = useMemo(() => {
    return tables.filter((t) => {
      if (selectedAreaFilter !== 'all' && t.area?.name !== selectedAreaFilter) return false;
      const effectiveSt = getTableEffectiveStatus(t);
      if (selectedStatusFilter !== 'all' && effectiveSt !== selectedStatusFilter) return false;
      if (searchTableQuery.trim()) {
        const q = searchTableQuery.toLowerCase().trim();
        const codeMatch = t.code.toLowerCase().includes(q);
        const areaMatch = t.area?.name?.toLowerCase().includes(q);
        if (!codeMatch && !areaMatch) return false;
      }
      return true;
    });
  }, [tables, selectedAreaFilter, selectedStatusFilter, searchTableQuery]);

  const getStatusBadge = (st: string) => {
    switch (st) {
      case 'AVAILABLE':
        return { label: 'Trống', color: 'bg-emerald-100 text-emerald-800 border-emerald-300', dot: 'bg-emerald-500' };
      case 'OCCUPIED':
        return { label: 'Đang phục vụ', color: 'bg-amber-100 text-amber-800 border-amber-300', dot: 'bg-amber-500 animate-pulse' };
      case 'RESERVED':
        return { label: 'Đã đặt trước', color: 'bg-blue-100 text-blue-800 border-blue-300', dot: 'bg-blue-500' };
      case 'CLEANING':
        return { label: 'Đang dọn dẹp', color: 'bg-purple-100 text-purple-800 border-purple-300', dot: 'bg-purple-500' };
      case 'MAINTENANCE':
        return { label: 'Bảo trì', color: 'bg-rose-100 text-rose-800 border-rose-300', dot: 'bg-rose-500' };
      default:
        return { label: st, color: 'bg-stone-100 text-stone-800 border-stone-300', dot: 'bg-stone-500' };
    }
  };

  // Giỏ hàng
  const addToCart = (item: MenuItem) => {
    if (!canOrderAtTable) {
      redirectToLogin();
      return;
    }
    if ((item as any).status && (item as any).status !== 'AVAILABLE') {
      showToast(`Món "${item.name}" hiện tạm hết hoặc ngừng phục vụ.`, 'error');
      return;
    }
    if (session?.status === 'PAYMENT_PENDING' || session?.status === 'CLOSED') {
      showToast('Bàn đang chờ thu ngân thanh toán hoặc đã đóng, không thể gọi thêm món.', 'error');
      return;
    }
    setCart((prev) => {
      const existing = prev.find((c) => c.menuItem.id === item.id);
      if (existing) {
        if (existing.quantity >= 100) {
          showToast('Mỗi món chỉ đặt tối đa 100 phần trong một lượt.', 'error');
          return prev;
        }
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
            const newQty = Math.min(100, c.quantity + delta);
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

  const filteredMenuItems = useMemo(() => {
    let result = menuItems;
    if (selectedCategory !== 'ALL') {
      result = result.filter(
        (m: any) =>
          m.category?.name === selectedCategory ||
          m.category?.slug === selectedCategory ||
          (m.category && m.category.name?.toLowerCase().includes(selectedCategory.toLowerCase()))
      );
    }
    if (menuSearchQuery.trim()) {
      const q = menuSearchQuery.toLowerCase().trim();
      result = result.filter(
        (m) =>
          m.name.toLowerCase().includes(q) ||
          (m.description && m.description.toLowerCase().includes(q))
      );
    }
    return result;
  }, [menuItems, selectedCategory, menuSearchQuery]);

  const cartTotal = cart.reduce(
    (sum, c) => sum + Number(c.menuItem.basePrice) * c.quantity,
    0
  );

  // Gửi đơn xuống bếp (Chống duplicate order với Idempotency Key & Concurrency guard)
  const handleSendOrder = async () => {
    if (!canOrderAtTable) {
      redirectToLogin();
      return;
    }
    if (!session || cart.length === 0 || isSubmittingOrder) return;
    if (session.status === 'PAYMENT_PENDING') {
      showToast('Bàn đang chờ thu ngân thanh toán, không thể gửi thêm món.', 'error');
      return;
    }
    try {
      setIsSubmittingOrder(true);
      setLoading(true);
      const idempotencyKey = `ord-${session.id}-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;
      const activeToken =
        qrToken ||
        (selectedTableCode ? sessionStorage.getItem(`hv_qr_token_${selectedTableCode.toUpperCase()}`) : null) ||
        undefined;
      await api.createOrder(
        {
          sessionId: session.id,
          idempotencyKey,
          items: cart.map((c) => ({
            menuItemId: c.menuItem.id,
            quantity: c.quantity,
            notes: c.notes,
          })),
        },
        activeToken
      );

      setCart([]);
      showToast('Đã gửi món vào bếp thành công! Đầu bếp đang tiếp nhận chế biến.', 'success');
      setActiveTab('status');
      if (selectedTableCode) {
        const updatedSess = await api.getTableSession(
          selectedTableCode,
          activeToken,
          searchParams.get('branchId') || undefined
        );
        setSession(updatedSess);
      }
    } catch (err: any) {
      showToast(err.message || 'Lỗi khi gửi đơn gọi món', 'error');
    } finally {
      setIsSubmittingOrder(false);
      setLoading(false);
    }
  };

  // Gọi nhân viên phục vụ
  const handleCallStaff = async () => {
    if (!selectedTableCode) return;
    try {
      const socket = getSocket();
      socket.emit('table:call_staff', {
        tableCode: selectedTableCode,
        reason: 'Khách cần hỗ trợ tại bàn',
      });
      await api.callStaff(selectedTableCode, 'Cần hỗ trợ tại bàn');
      showToast('Đã phát tín hiệu gọi nhân viên bồi bàn tới bàn của bạn!');
    } catch (err: any) {
      showToast(err.message || 'Lỗi khi gọi nhân viên', 'error');
    }
  };

  // Yêu cầu thanh toán tới Thu ngân
  const handleRequestPayment = async () => {
    if (!session) return;
    try {
      setLoading(true);
      const activeToken =
        qrToken ||
        (selectedTableCode ? sessionStorage.getItem(`hv_qr_token_${selectedTableCode.toUpperCase()}`) : null) ||
        undefined;
      await api.requestPayment(session.id, activeToken);
      const socket = getSocket();
      socket.emit('table:request_bill', {
        tableCode: selectedTableCode || session.table?.code,
        sessionId: session.id,
      });

      setSession((prev: any) => ({ ...prev, status: 'PAYMENT_PENDING' }));
      showToast('Đã gửi yêu cầu thanh toán tới quầy thu ngân. Vui lòng chờ thu ngân xử lý!', 'success');
    } catch (err: any) {
      showToast(err.message || 'Lỗi khi gửi yêu cầu thanh toán', 'error');
    } finally {
      setLoading(false);
    }
  };

  const orderedItems =
    session?.orders?.flatMap((o: any) => o.orderItems || o.items || []) || [];

  return (
    <div className="space-y-6 pb-20 select-none">
      {/* Toast Notification */}
      {toastMsg && (
        <div className="fixed top-20 right-6 z-50 animate-in fade-in flex items-center gap-2">
          <div
            className={`px-4 py-3 rounded-2xl shadow-2xl text-xs font-bold text-white flex items-center gap-2 border ${
              toastMsg.type === 'success'
                ? 'bg-stone-900 border-emerald-500/40 text-emerald-200'
                : 'bg-stone-900 border-rose-500/40 text-rose-200'
            }`}
          >
            {toastMsg.type === 'success' ? (
              <CheckCircle2 className="w-4 h-4 text-emerald-400" />
            ) : (
              <AlertCircle className="w-4 h-4 text-rose-400" />
            )}
            {toastMsg.text}
          </div>
        </div>
      )}

      {/* MODAL 1: BẢO MẬT RIÊNG TƯ (ANTI-IDOR PRIVACY MODAL) */}
      {privacyAlert?.isOpen && (
        <div className="fixed inset-0 z-50 bg-black/60 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white max-w-md w-full rounded p-6 shadow-2xl border border-stone-200 text-center animate-in zoom-in-95">
            <div className="w-12 h-12 rounded-full bg-amber-100 text-amber-700 flex items-center justify-center mx-auto mb-4">
              <Lock className="w-6 h-6" />
            </div>
            <h3 className="text-lg font-bold text-stone-900 mb-2">{privacyAlert.title}</h3>
            <p className="text-xs text-stone-600 mb-6 leading-relaxed">{privacyAlert.message}</p>
            <div className="flex gap-2 justify-center">
              <button
                onClick={() => setPrivacyAlert(null)}
                className="px-5 py-2.5 rounded-xl bg-stone-900 text-white font-bold text-xs hover:bg-[#8F2635] transition-all"
              >
                Đã hiểu
              </button>
              {myActiveSession?.table?.code && (
                <button
                  onClick={() => {
                    const code = myActiveSession.table!.code;
                    setPrivacyAlert(null);
                    setSearchParams({ table: code });
                    setSelectedTableCode(code);
                    loadTableOrderData(code);
                  }}
                  className="px-5 py-2.5 rounded-xl bg-amber-100 text-amber-900 font-bold text-xs hover:bg-amber-200 transition-all"
                >
                  Vào bàn của tôi ({myActiveSession.table.code})
                </button>
              )}
            </div>
          </div>
        </div>
      )}

      {/* MODAL 2: KHÁCH ĐẾN CHƯA ĐẶT BÀN CHECK-IN NHẬN BÀN TRỐNG (WALK-IN CHECK-IN & CALL STAFF) */}
      {walkInModal?.isOpen && (
        <div className="fixed inset-0 z-50 bg-black/60 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white max-w-lg w-full rounded p-6 sm:p-7 shadow-2xl border border-stone-200 animate-in zoom-in-95 max-h-[92vh] overflow-y-auto">
            {/* Modal Header */}
            <div className="flex items-start justify-between pb-3.5 border-b border-stone-100 mb-4">
              <div className="flex items-center gap-3">
                <div className="w-11 h-11 rounded-2xl bg-[#8F2635]/10 text-[#8F2635] flex items-center justify-center">
                  <UtensilsCrossed className="w-6 h-6" />
                </div>
                <div>
                  <div className="flex items-center gap-2">
                    <h3 className="font-bold text-stone-900 text-lg">
                      Nhận Bàn {walkInModal.table.code}
                    </h3>
                    <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-emerald-100 text-emerald-800 border border-emerald-300">
                      Bàn Đang Trống
                    </span>
                  </div>
                  <span className="text-xs text-stone-500 font-medium">
                    Khu vực: <strong>{walkInModal.table.area?.name || 'Sảnh Trệt'}</strong> • Sức chứa: <strong>{walkInModal.table.capacity} khách</strong>
                  </span>
                </div>
              </div>
              <button
                onClick={() => setWalkInModal(null)}
                className="p-1.5 rounded-lg text-stone-400 hover:text-stone-700 hover:bg-stone-100 transition-all"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {/* Banner Guide */}
            <div className="p-3.5 rounded-2xl bg-amber-50/80 border border-amber-200 text-amber-900 text-xs mb-4 flex items-center gap-2.5">
              <Sparkles className="w-4 h-4 text-[#8F2635] shrink-0" />
              <span>
                Quý khách chưa đặt bàn trước có thể nhận bàn trực tiếp tại đây. Hệ thống sẽ gửi thông báo để nhân viên phục vụ ra bàn hỗ trợ gọi món.
              </span>
            </div>

            {/* Guest Count Selection */}
            <div className="mb-4">
              <label className="block text-xs font-bold text-stone-800 mb-2">
                1. Số lượng khách đến bàn:
              </label>
              <div className="flex flex-wrap gap-2">
                {[1, 2, 3, 4, 6, 8, 10, 12]
                  .filter((n) => n <= (walkInModal.table.capacity || 2))
                  .map((num) => (
                    <button
                      key={num}
                      type="button"
                      onClick={() =>
                        setWalkInModal((prev) => (prev ? { ...prev, guestCount: num } : null))
                      }
                      className={`h-10 px-4 rounded-xl text-xs font-bold border transition-all ${
                        walkInModal.guestCount === num
                          ? 'bg-[#8F2635] text-white border-[#8F2635] shadow-xs'
                          : 'bg-stone-50 text-stone-700 border-stone-200 hover:border-amber-300'
                      }`}
                    >
                      {num} người
                    </button>
                  ))}
              </div>
            </div>

            {/* Guest Name */}
            <div className="mb-4">
              <label className="block text-xs font-bold text-stone-800 mb-1.5">
                2. Tên khách / Người đại diện bàn:
              </label>
              <input
                type="text"
                value={walkInModal.guestName}
                onChange={(e) =>
                  setWalkInModal((prev) => (prev ? { ...prev, guestName: e.target.value } : null))
                }
                placeholder="Nhập họ tên quý khách..."
                className="w-full px-3.5 py-2.5 rounded-xl border border-stone-200 text-xs font-semibold focus:outline-none focus:ring-2 focus:ring-[#8F2635]/30 focus:border-[#8F2635]"
              />
            </div>

            {/* Call Staff Reason Quick Select */}
            <div className="mb-5">
              <label className="block text-xs font-bold text-stone-800 mb-1.5">
                3. Yêu cầu gửi nhân viên khi ra bàn:
              </label>
              <div className="space-y-1.5 mb-2">
                {[
                  'Cần nhân viên ra bàn hỗ trợ gọi món & tư vấn món đặc sản',
                  'Cần mang thêm ghế trẻ em & dọn thêm chén dĩa',
                  'Cần trà đá / nước suối lạnh trước',
                  'Khách tự xem menu trên điện thoại',
                ].map((reasonText) => (
                  <label
                    key={reasonText}
                    onClick={() =>
                      setWalkInModal((prev) => (prev ? { ...prev, note: reasonText } : null))
                    }
                    className={`flex items-center gap-2.5 p-2.5 rounded-xl text-xs font-medium border cursor-pointer transition-all ${
                      walkInModal.note === reasonText
                        ? 'bg-amber-50/70 border-amber-300 text-amber-950 font-bold'
                        : 'bg-white border-stone-200 text-stone-600 hover:bg-stone-50'
                    }`}
                  >
                    <input
                      type="radio"
                      name="walkInStaffReason"
                      checked={walkInModal.note === reasonText}
                      onChange={() => {}}
                      className="text-[#8F2635] focus:ring-[#8F2635]"
                    />
                    <span>{reasonText}</span>
                  </label>
                ))}
              </div>
            </div>

            {/* Modal Actions */}
            <div className="flex flex-col sm:flex-row items-stretch sm:items-center justify-end gap-2.5 pt-3.5 border-t border-stone-100">
              <button
                type="button"
                onClick={() => setWalkInModal(null)}
                className="px-4 py-2.5 text-xs font-semibold text-stone-600 hover:text-stone-900 rounded-xl"
              >
                Hủy bỏ
              </button>
              <button
                type="button"
                onClick={() => handleConfirmWalkIn(false)}
                disabled={loading || isSubmittingWalkIn}
                className="px-4 py-2.5 bg-stone-100 hover:bg-stone-200 text-stone-800 text-xs font-bold rounded-xl transition-all disabled:opacity-50"
              >
                Tự xem menu
              </button>
              <button
                type="button"
                onClick={() => handleConfirmWalkIn(true)}
                disabled={loading || isSubmittingWalkIn}
                className="px-5 py-2.5 bg-[#8F2635] hover:bg-[#70202D] text-white text-xs font-semibold rounded-xl shadow-sm transition-colors flex items-center justify-center gap-2 disabled:opacity-50"
              >
                <BellRing className={`w-4 h-4 ${isSubmittingWalkIn ? 'animate-spin' : ''}`} />
                <span>{isSubmittingWalkIn ? 'Đang xử lý nhận bàn...' : 'Xác Nhận Nhận Bàn & Gọi Nhân Viên'}</span>
              </button>
            </div>
          </div>
        </div>
      )}

      {/* MODAL GỌI NHÂN VIÊN PHỤC VỤ TẠI BÀN (CALL STAFF MODAL) */}
      {callStaffModal?.isOpen && (
        <div className="fixed inset-0 z-50 bg-black/60 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white max-w-md w-full rounded p-6 shadow-2xl border border-stone-200 animate-in zoom-in-95">
            <div className="flex items-center justify-between pb-3 border-b border-stone-100 mb-4">
              <div className="flex items-center gap-2.5">
                <div className="w-10 h-10 rounded-2xl bg-amber-100 text-amber-900 flex items-center justify-center">
                  <BellRing className="w-5 h-5 text-[#8F2635]" />
                </div>
                <div>
                  <h3 className="font-bold text-stone-900 text-base">
                    Gọi Nhân Viên Ra Bàn {selectedTableCode}
                  </h3>
                  <span className="text-xs text-stone-500">
                    Nhân viên phục vụ sẽ đến hỗ trợ quý khách ngay
                  </span>
                </div>
              </div>
              <button
                onClick={() => setCallStaffModal(null)}
                className="p-1.5 rounded-lg text-stone-400 hover:text-stone-700"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="space-y-2 mb-4">
              <label className="block text-xs font-bold text-stone-800 mb-1">
                Quý khách cần hỗ trợ:
              </label>
              {[
                'Hỗ trợ gọi món trực tiếp tại bàn',
                'Xin thêm đá lạnh / trà / nước lọc',
                'Xin thêm khăn lạnh / chén đĩa / muỗng đũa',
                'Dọn bớt đĩa trống trên bàn',
                'Hỗ trợ thanh toán hóa đơn',
              ].map((r) => (
                <button
                  key={r}
                  type="button"
                  onClick={() =>
                    setCallStaffModal((prev) => (prev ? { ...prev, reason: r } : null))
                  }
                  className={`w-full text-left p-2.5 rounded-xl text-xs font-semibold border transition-all ${
                    callStaffModal.reason === r
                      ? 'bg-amber-50 border-amber-300 text-amber-950 font-bold'
                      : 'bg-white border-stone-200 text-stone-700 hover:bg-stone-50'
                  }`}
                >
                  • {r}
                </button>
              ))}
            </div>

            <div className="mb-5">
              <label className="block text-xs font-bold text-stone-800 mb-1">
                Ghi chú thêm (nếu có):
              </label>
              <input
                type="text"
                value={callStaffModal.customNote}
                onChange={(e) =>
                  setCallStaffModal((prev) => (prev ? { ...prev, customNote: e.target.value } : null))
                }
                placeholder="VD: Mang giúp 2 ly đá và 1 đĩa ớt băm..."
                className="w-full px-3 py-2 rounded-xl border border-stone-200 text-xs focus:outline-none focus:ring-2 focus:ring-[#8F2635]/30"
              />
            </div>

            <div className="flex items-center justify-end gap-2.5 pt-3 border-t border-stone-100">
              <button
                type="button"
                onClick={() => setCallStaffModal(null)}
                className="px-4 py-2 text-xs font-semibold text-stone-600 hover:text-stone-900 rounded-xl"
              >
                Hủy
              </button>
              <button
                type="button"
                onClick={handleSubmitCallStaff}
                className="px-5 py-2.5 bg-[#8F2635] hover:bg-[#70202D] text-white text-xs font-bold rounded-xl shadow-sm transition-all flex items-center gap-1.5"
              >
                <Send className="w-3.5 h-3.5" />
                <span>Gửi Thông Báo Cho Nhân Viên</span>
              </button>
            </div>
          </div>
        </div>
      )}

      {/* MODAL 3: BIÊN LAI HÓA ĐƠN ĐÃ THANH TOÁN (PAID INVOICE RECEIPT MODAL) */}
      {receiptModal?.isOpen && receiptModal.invoice && (
        <div className="fixed inset-0 z-50 bg-black/60 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white max-w-lg w-full rounded p-6 sm:p-8 shadow-2xl border border-stone-200 text-center animate-in zoom-in-95 max-h-[90vh] overflow-y-auto">
            <div className="w-14 h-14 rounded-full bg-emerald-100 text-emerald-600 flex items-center justify-center mx-auto mb-3">
              <CheckCircle2 className="w-8 h-8" />
            </div>
            <span className="text-[11px] font-bold text-emerald-700 uppercase tracking-widest block mb-1">
              Hương Việt — Ẩm Thực Tinh Hoa
            </span>
            <h2 className="text-xl sm:text-2xl font-bold font-display text-stone-900 mb-1">
              HÓA ĐƠN THANH TOÁN
            </h2>
            <span className="text-xs text-stone-500 font-mono block mb-4">
              Mã HĐ: {receiptModal.invoice.invoiceNumber} • Bàn {selectedTableCode || 'Tại chỗ'}
            </span>

            <div className="bg-stone-50 p-4 rounded-2xl border border-stone-200 text-left text-xs space-y-2 mb-6">
              <div className="flex justify-between">
                <span className="text-stone-500">Tiền món ăn:</span>
                <strong className="text-stone-900">
                  {Number(receiptModal.invoice.subtotal).toLocaleString('vi-VN')}đ
                </strong>
              </div>
              <div className="flex justify-between">
                <span className="text-stone-500">Thuế VAT (8%):</span>
                <strong className="text-stone-900">
                  +{Number(receiptModal.invoice.taxAmount).toLocaleString('vi-VN')}đ
                </strong>
              </div>
              <div className="flex justify-between">
                <span className="text-stone-500">Phí phục vụ (5%):</span>
                <strong className="text-stone-900">
                  +{Number(receiptModal.invoice.serviceFeeAmount).toLocaleString('vi-VN')}đ
                </strong>
              </div>
              {Number(receiptModal.invoice.discountAmount) > 0 && (
                <div className="flex justify-between text-emerald-600">
                  <span>Giảm giá ưu đãi:</span>
                  <strong>-{Number(receiptModal.invoice.discountAmount).toLocaleString('vi-VN')}đ</strong>
                </div>
              )}
              {Number(receiptModal.invoice.depositDeducted) > 0 && (
                <div className="flex justify-between text-blue-600">
                  <span>Khấu trừ tiền cọc trước:</span>
                  <strong>-{Number(receiptModal.invoice.depositDeducted).toLocaleString('vi-VN')}đ</strong>
                </div>
              )}
              <div className="pt-2 border-t border-stone-200 flex justify-between text-sm font-extrabold text-stone-900">
                <span>TỔNG TIỀN ĐÃ THANH TOÁN:</span>
                <span className="text-[#8F2635]">
                  {Number(receiptModal.invoice.finalAmount).toLocaleString('vi-VN')}đ
                </span>
              </div>
              <div className="pt-2 flex justify-between text-[11px] text-stone-500">
                <span>Phương thức:</span>
                <span className="font-semibold text-stone-800">
                  {receiptModal.invoice.paymentMethod === 'CASH'
                    ? 'Tiền mặt'
                    : receiptModal.invoice.paymentMethod === 'BANK_TRANSFER'
                    ? 'Chuyển khoản QR ngân hàng'
                    : receiptModal.invoice.paymentMethod}
                </span>
              </div>
            </div>

            <div className="flex flex-wrap items-center justify-center gap-3">
              <button
                onClick={() => window.print()}
                className="px-4 py-2.5 rounded-xl border border-stone-300 bg-white hover:bg-stone-50 text-stone-700 text-xs font-bold transition-all flex items-center gap-1.5"
              >
                <Printer className="w-4 h-4" />
                <span>In biên lai</span>
              </button>
              <button
                onClick={() => {
                  setReceiptModal(null);
                  handleBackToDirectory();
                }}
                className="px-5 py-2.5 rounded-xl bg-[#8F2635] hover:bg-[#70202D] text-white text-xs font-bold shadow-sm transition-all"
              >
                Đóng & Rời bàn
              </button>
            </div>
          </div>
        </div>
      )}

      {/* VIEW 1: CỔNG QUÉT MÃ QR TẠI BÀN (KHÔNG CÔNG KHAI TOÀN BỘ SƠ ĐỒ BÀN CÁC CHI NHÁNH) */}
      {!selectedTableCode && !isStaff ? (
        <div className="max-w-2xl mx-auto py-8 sm:py-12 space-y-6">
          {myActiveSession && (
            <div className="p-4 sm:p-5 rounded-xl bg-[#263B35] text-white shadow-sm flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div className="flex items-center gap-3">
                <div className="min-w-[4.5rem] h-12 px-3.5 rounded-xl bg-white/15 flex items-center justify-center font-mono font-bold text-base whitespace-nowrap shrink-0 text-white">
                  {myActiveSession.table?.code}
                </div>
                <div>
                  <span className="text-sm font-bold block">
                    Phiên phục vụ của bạn tại Bàn {myActiveSession.table?.code}
                  </span>
                  <span className="text-xs text-amber-100">
                    Khu vực: {myActiveSession.table?.area?.name || 'Nhà hàng'} • {myActiveSession.guestCount} khách
                  </span>
                </div>
              </div>
              <button
                type="button"
                onClick={() => {
                  if (myActiveSession?.table?.code) {
                    const code = myActiveSession.table.code;
                    const nextParams: Record<string, string> = { table: code };
                    if (myActiveSession.branchId) nextParams.branchId = myActiveSession.branchId;
                    setSearchParams(nextParams);
                    setSelectedTableCode(code);
                    loadTableOrderData(code, myActiveSession.sessionToken || undefined, myActiveSession.branchId);
                  }
                }}
                className="px-5 py-2.5 rounded-xl bg-white text-stone-900 hover:bg-stone-100 font-bold text-xs shadow-sm transition-all flex items-center gap-1.5"
              >
                <QrCode className="w-4 h-4 text-[#8F2635]" />
                <span>Mở bàn của tôi gọi món</span>
              </button>
            </div>
          )}

          {tableError && (
            <div className="p-4 rounded-xl bg-rose-50 border border-rose-200 text-rose-800 text-xs sm:text-sm flex items-start gap-3">
              <AlertCircle className="w-5 h-5 text-rose-600 shrink-0 mt-0.5" />
              <div>
                <strong className="block font-bold mb-0.5">Không thể truy cập bàn ăn</strong>
                <span>{tableError}</span>
              </div>
            </div>
          )}

          <div className="bg-white rounded-2xl border border-[#E5E7EB] p-6 sm:p-8 text-center shadow-xs space-y-5">
            <div className="w-16 h-16 rounded-2xl bg-[#263B35]/10 text-[#263B35] mx-auto flex items-center justify-center">
              <QrCode className="w-8 h-8" />
            </div>
            <div className="space-y-2 max-w-md mx-auto">
              <h1 className="text-xl sm:text-2xl font-bold text-[#263B35]">
                Gọi Món Tại Bàn Bằng Mã QR
              </h1>
              <p className="text-xs sm:text-sm text-[#6B7280] leading-relaxed">
                Để bảo vệ quyền riêng tư và chống đặt nhầm bàn khác, vui lòng quét <strong>mã QR riêng đặt tại bàn ăn của quý khách</strong> sau khi được lễ tân mở bàn phục vụ.
              </p>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 text-left pt-2">
              <div className="p-3.5 rounded-xl bg-[#FAF8F5] border border-[#E5E7EB]">
                <div className="text-xs font-bold text-[#8F2635] mb-1">1. Quét QR trên bàn</div>
                <p className="text-[11px] text-[#6B7280]">Hệ thống tự nhận diện đúng chi nhánh, số bàn và phiên đang mở.</p>
              </div>
              <div className="p-3.5 rounded-xl bg-[#FAF8F5] border border-[#E5E7EB]">
                <div className="text-xs font-bold text-[#8F2635] mb-1">2. Chọn món & gửi bếp</div>
                <p className="text-[11px] text-[#6B7280]">Theo dõi trạng thái chế biến trực tiếp mà không cần chờ đợi.</p>
              </div>
              <div className="p-3.5 rounded-xl bg-[#FAF8F5] border border-[#E5E7EB]">
                <div className="text-xs font-bold text-[#8F2635] mb-1">3. Yêu cầu thanh toán</div>
                <p className="text-[11px] text-[#6B7280]">Xem hóa đơn tạm tính minh bạch và gọi thu ngân thanh toán.</p>
              </div>
            </div>

            <div className="flex flex-wrap items-center justify-center gap-3 pt-2">
              <Link
                to="/menu"
                className="px-5 py-2.5 rounded-lg border border-[#D1D5DB] bg-white hover:bg-[#F7F7F7] text-[#292929] text-xs font-semibold transition-colors"
              >
                Xem Thực Đơn Trước
              </Link>
              <Link
                to="/reservation"
                className="px-5 py-2.5 rounded-lg bg-[#8F2635] hover:bg-[#70202D] text-white text-xs font-semibold transition-colors"
              >
                Đặt Bàn Trực Tuyến
              </Link>
            </div>
          </div>
        </div>
      ) : !selectedTableCode ? (
        <div className="space-y-6">
          {/* Active Session Notice Banner (Nếu khách đang có bàn phục vụ) */}
          {myActiveSession && (
            <div className="p-4 sm:p-5 rounded-xl bg-[#263B35] text-white shadow-sm flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div className="flex items-center gap-3">
                <div className="min-w-[4.5rem] h-12 px-3.5 rounded-xl bg-white/15 flex items-center justify-center font-mono font-bold text-base whitespace-nowrap shrink-0 text-white">
                  {myActiveSession.table?.code}
                </div>
                <div>
                  <div className="flex items-center gap-2">
                    <span className="text-sm font-bold">
                      Quý khách đang có phiên phục vụ tại Bàn {myActiveSession.table?.code}
                    </span>
                    <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-white/20">
                      {myActiveSession.status === 'PAYMENT_PENDING' ? 'Chờ thanh toán' : 'Đang phục vụ'}
                    </span>
                  </div>
                  <span className="text-xs text-amber-100">
                    Khu vực: {myActiveSession.table?.area?.name || 'Sảnh Trệt'} • {myActiveSession.guestCount} khách
                  </span>
                </div>
              </div>

              <button
                onClick={() => {
                  if (myActiveSession?.table?.code) {
                    const code = myActiveSession.table.code;
                    setSearchParams({ table: code });
                    setSelectedTableCode(code);
                    loadTableOrderData(code);
                  }
                }}
                className="px-5 py-2.5 rounded-xl bg-white text-stone-900 hover:bg-stone-100 font-bold text-xs shadow-sm transition-all flex items-center justify-center gap-1.5 self-start sm:self-auto"
              >
                <QrCode className="w-4 h-4 text-[#8F2635]" />
                <span>Vào bàn của tôi để gọi món & xem bill</span>
              </button>
            </div>
          )}

          {/* Top Header */}
          <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
            <div className="flex items-center gap-3.5 min-w-0">
              <div className="w-12 h-12 rounded-xl bg-[#263B35] flex items-center justify-center text-white shadow-sm flex-shrink-0">
                <UtensilsCrossed className="w-6 h-6" />
              </div>
              <div className="min-w-0 flex-1">
                <div className="flex items-center gap-2 flex-wrap">
                  <h1 className="font-display font-extrabold text-xl sm:text-2xl text-stone-900 tracking-tight leading-tight">
                    Sơ Đồ Bàn Ăn & Gọi Món Tại Bàn
                  </h1>
                  <span className="text-[11px] font-bold px-2.5 py-0.5 rounded-full bg-amber-100 text-amber-800 border border-amber-300 whitespace-nowrap shrink-0">
                    Trực tiếp & QR
                  </span>
                </div>
                <p className="text-xs text-stone-500 font-medium mt-0.5">
                  Xem trạng thái phục vụ các bàn ăn tại nhà hàng Hương Việt ({tables.length} bàn)
                </p>
              </div>
            </div>

            <button
              onClick={() => {
                loadAllTables();
                loadMyActiveSession();
              }}
              disabled={loading}
              className="px-4 py-2 bg-white hover:bg-stone-50 border border-stone-200 text-stone-700 text-xs font-bold rounded-xl flex items-center gap-1.5 transition-all shadow-2xs self-start md:self-auto disabled:opacity-50"
            >
              <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />
              <span>Làm mới trạng thái</span>
            </button>
          </div>

          {/* Toolbar: Search & Filters */}
          <div className="bg-white p-4 sm:p-5 rounded border border-stone-200/90 shadow-2xs space-y-3.5">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              {/* Search Box */}
              <div className="relative flex-1 max-w-md">
                <Search className="w-4 h-4 text-stone-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
                <input
                  type="text"
                  value={searchTableQuery}
                  onChange={(e) => setSearchTableQuery(e.target.value)}
                  placeholder="Tìm theo mã bàn (B01, SV-01, VIP-01)..."
                  className="w-full pl-10 pr-4 py-2 text-xs bg-stone-50 border border-stone-200 rounded-xl focus:bg-white focus:outline-none focus:ring-2 focus:ring-[#8F2635]/20 focus:border-[#8F2635] font-medium"
                />
              </div>

              {/* Filters Dropdown */}
              <div className="flex flex-wrap items-center gap-2 w-full sm:w-auto">
                <select
                  value={selectedAreaFilter}
                  onChange={(e) => setSelectedAreaFilter(e.target.value)}
                  className="flex-1 sm:flex-none min-w-[140px] px-3 py-2 text-xs bg-stone-50 border border-stone-200 rounded-xl font-bold text-stone-700 focus:outline-none focus:bg-white"
                >
                  <option value="all">Tất cả khu vực</option>
                  {areas.map((a) => (
                    <option key={a} value={a}>
                      {a}
                    </option>
                  ))}
                </select>

                <select
                  value={selectedStatusFilter}
                  onChange={(e) => setSelectedStatusFilter(e.target.value)}
                  className="flex-1 sm:flex-none min-w-[140px] px-3 py-2 text-xs bg-stone-50 border border-stone-200 rounded-xl font-bold text-stone-700 focus:outline-none focus:bg-white"
                >
                  <option value="all">Tất cả trạng thái</option>
                  <option value="AVAILABLE">Trống</option>
                  <option value="OCCUPIED">Đang phục vụ</option>
                  <option value="RESERVED">Đã đặt trước</option>
                  <option value="CLEANING">Đang dọn dẹp</option>
                  <option value="MAINTENANCE">Bảo trì</option>
                </select>

                {(selectedAreaFilter !== 'all' ||
                  selectedStatusFilter !== 'all' ||
                  searchTableQuery) && (
                  <button
                    onClick={() => {
                      setSelectedAreaFilter('all');
                      setSelectedStatusFilter('all');
                      setSearchTableQuery('');
                    }}
                    className="px-3 py-2 text-xs font-bold text-rose-600 hover:bg-rose-50 rounded-xl transition-colors flex items-center gap-1"
                  >
                    <RotateCcw className="w-3 h-3" />
                    <span>Bỏ lọc</span>
                  </button>
                )}
              </div>
            </div>

            {/* Results Counter & Legend */}
            <div className="flex flex-wrap items-center justify-between gap-3 pt-3 border-t border-stone-100 text-xs">
              <span className="font-bold text-stone-600">
                Hiển thị {filteredTables.length} / {tables.length} bàn ăn
              </span>

              <div className="flex flex-wrap items-center gap-3 text-stone-600 font-medium">
                <span className="flex items-center gap-1.5">
                  <span className="w-2.5 h-2.5 rounded-full bg-emerald-500" />
                  <span>Trống</span>
                </span>
                <span className="flex items-center gap-1.5">
                  <span className="w-2.5 h-2.5 rounded-full bg-amber-500" />
                  <span>Đang phục vụ</span>
                </span>
                <span className="flex items-center gap-1.5">
                  <span className="w-2.5 h-2.5 rounded-full bg-blue-500" />
                  <span>Đã đặt trước</span>
                </span>
                <span className="flex items-center gap-1.5">
                  <span className="w-2.5 h-2.5 rounded-full bg-purple-500" />
                  <span>Đang dọn dẹp</span>
                </span>
                <span className="flex items-center gap-1.5">
                  <span className="w-2.5 h-2.5 rounded-full bg-rose-500" />
                  <span>Bảo trì</span>
                </span>
              </div>
            </div>
          </div>

          {/* Tables Cards Grid */}
          {filteredTables.length === 0 ? (
            <div className="bg-white rounded p-12 text-center border border-stone-200">
              <QrCode className="w-12 h-12 text-stone-300 mx-auto mb-3" />
              <h3 className="text-base font-bold text-stone-800 mb-1">
                Không tìm thấy bàn nào phù hợp
              </h3>
              <p className="text-xs text-stone-500 mb-4">
                Thử thay đổi từ khóa tìm kiếm hoặc đặt lại bộ lọc khu vực / trạng thái.
              </p>
              <button
                onClick={() => {
                  setSelectedAreaFilter('all');
                  setSelectedStatusFilter('all');
                  setSearchTableQuery('');
                }}
                className="px-4 py-2 bg-stone-900 text-white rounded-xl text-xs font-bold hover:bg-[#8F2635] transition-colors"
              >
                Xem lại toàn bộ danh sách bàn
              </button>
            </div>
          ) : (
            <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 lg:grid-cols-4 gap-4">
              {filteredTables.map((tbl) => {
                const effectiveStatus = getTableEffectiveStatus(tbl);
                const badge = getStatusBadge(effectiveStatus);
                const tableImg = getTableImage(tbl.code, tbl.area?.name, tbl.capacity);
                const isMyTable = myActiveSession && myActiveSession.table?.code === tbl.code;

                return (
                  <div
                    key={tbl.id}
                    onClick={() => handleTableClick(tbl)}
                    className={`bg-white rounded overflow-hidden border cursor-pointer hover:shadow-lg transition-all duration-200 flex flex-col justify-between group ${
                      isMyTable
                        ? 'border-[#8F2635] ring-2 ring-[#8F2635]/30 shadow-md'
                        : 'border-stone-200 hover:border-[#8F2635]/40'
                    }`}
                  >
                    {/* Table Image Container */}
                    <div className="relative aspect-[16/10] w-full overflow-hidden bg-stone-100">
                      <img
                        src={tableImg}
                        alt={`Bàn ${tbl.code} - ${tbl.area?.name}`}
                        className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-500"
                        loading="lazy"
                      />
                      <div className="absolute inset-x-0 top-0 h-14 bg-black/35 pointer-events-none" />

                      {/* Code Badge */}
                      <div className="absolute top-3 left-3 bg-stone-900/90 backdrop-blur-xs text-white text-xs font-mono font-extrabold px-2.5 py-1 rounded-xl border border-white/20 shadow-xs">
                        {tbl.code}
                      </div>

                      {/* Status Badge */}
                      <div
                        className={`absolute top-3 right-3 text-[10px] font-bold px-2.5 py-0.5 rounded-full border shadow-xs flex items-center gap-1 ${badge.color}`}
                      >
                        <span className={`w-2 h-2 rounded-full ${badge.dot}`} />
                        <span>{badge.label}</span>
                      </div>

                      {/* My Table Pill */}
                      {isMyTable && (
                        <div className="absolute bottom-2.5 left-2.5 bg-[#8F2635] text-white text-[10px] font-black px-2.5 py-0.5 rounded-lg shadow-xs flex items-center gap-1 animate-pulse">
                          <Sparkles className="w-3 h-3 text-amber-300" />
                          <span>Bàn Của Bạn</span>
                        </div>
                      )}
                    </div>

                    {/* Table Details */}
                    <div className="p-4 flex-1 flex flex-col justify-between">
                      <div>
                        <div className="flex items-center justify-between mb-1.5 text-xs text-stone-500 font-medium">
                          <span className="flex items-center gap-1 truncate font-semibold text-stone-700">
                            <MapPin className="w-3.5 h-3.5 text-stone-400" />
                            {tbl.area?.name || 'Sảnh Trệt'}
                          </span>
                          <span className="flex items-center gap-1 shrink-0 font-bold text-stone-800">
                            <Users className="w-3.5 h-3.5 text-stone-400" />
                            {tbl.capacity} chỗ
                          </span>
                        </div>

                        <p className="text-[11px] text-stone-500 leading-snug line-clamp-2 mb-3">
                          {tbl.area?.description || 'Không gian ẩm thực ấm cúng và sang trọng.'}
                        </p>
                      </div>

                      {/* Action Button */}
                      <div className="pt-2 border-t border-stone-100">
                        {isMyTable ? (
                          <button
                            type="button"
                            className="w-full py-2.5 bg-[#8F2635] hover:bg-[#70202D] text-white rounded-xl text-xs font-semibold shadow-sm transition-colors flex items-center justify-center gap-1.5"
                          >
                            <QrCode className="w-3.5 h-3.5" />
                            <span>Vào bàn của tôi gọi món</span>
                          </button>
                        ) : effectiveStatus === 'AVAILABLE' ? (
                          <button
                            type="button"
                            onClick={(e) => {
                              e.stopPropagation();
                              handleTableClick(tbl);
                            }}
                            className="w-full py-2.5 bg-[#15803D] hover:bg-[#166534] text-white rounded-xl text-xs font-semibold transition-colors flex items-center justify-center gap-1.5 shadow-sm"
                          >
                            <Check className="w-3.5 h-3.5" />
                            <span>Nhận bàn & Gọi món</span>
                          </button>
                        ) : (
                          <div className="py-2 bg-stone-50 text-stone-500 text-center text-xs font-semibold rounded-xl">
                            {effectiveStatus === 'OCCUPIED'
                              ? 'Đang có khách phục vụ'
                              : effectiveStatus === 'CLEANING'
                              ? 'Đang dọn dẹp bàn'
                              : 'Bàn đang giữ chỗ đặt trước'}
                          </div>
                        )}
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      ) : (
        /* VIEW 2: GIAO DIỆN GỌI MÓN VÀ CHI TIẾT BÀN CỦA TÔI */
        <div className="space-y-4">
          {/* Header Bar with Back Button & Quick Call Waiter */}
          <div className="flex flex-wrap items-center justify-between gap-3 bg-white p-4 rounded border border-stone-200 shadow-2xs">
            {isStaff ? (
              <button
                onClick={handleBackToDirectory}
                className="px-3.5 py-2 rounded-xl bg-stone-100 hover:bg-stone-200 text-stone-800 text-xs font-bold flex items-center gap-2 transition-all"
              >
                <ArrowLeft className="w-4 h-4 text-stone-600" />
                <span>Sơ đồ bàn ({tables.length} bàn)</span>
              </button>
            ) : (
              <Link
                to="/menu"
                className="px-3.5 py-2 rounded-xl bg-stone-100 hover:bg-stone-200 text-stone-800 text-xs font-bold flex items-center gap-2 transition-all"
              >
                <ArrowLeft className="w-4 h-4 text-stone-600" />
                <span>Xem toàn bộ thực đơn</span>
              </Link>
            )}

            <div className="flex items-center gap-2.5">
              <button
                type="button"
                onClick={() =>
                  setCallStaffModal({
                    isOpen: true,
                    reason: 'Hỗ trợ gọi món trực tiếp tại bàn',
                    customNote: '',
                  })
                }
                className="px-3.5 py-2 rounded-xl bg-amber-50 hover:bg-amber-100 border border-amber-300 text-amber-900 text-xs font-bold flex items-center gap-1.5 shadow-2xs transition-all"
              >
                <BellRing className="w-3.5 h-3.5 text-[#8F2635] animate-bounce" />
                <span>Gọi nhân viên ra bàn</span>
              </button>

              <div className="flex items-center gap-1.5">
                <span className="text-xs text-stone-500 font-semibold hidden sm:inline">
                  Đang phục vụ tại:
                </span>
                <span className="font-mono font-extrabold text-sm px-3 py-1 rounded-xl bg-[#8F2635] text-white shadow-2xs">
                  Bàn {selectedTableCode}
                </span>
              </div>
            </div>
          </div>

          {/* Sticky Table Header */}
          <div className="bg-stone-900 text-white rounded p-4 sm:p-5 shadow-lg">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
              <div className="flex items-center gap-3.5">
                <div className="min-w-[5rem] h-14 px-4 rounded-2xl bg-[#8F2635] flex items-center justify-center font-bold font-mono text-lg whitespace-nowrap shrink-0 text-white shadow-md">
                  {selectedTableCode}
                </div>
                <div>
                  <div className="flex items-center gap-2">
                    <span className="font-bold text-base">Bàn {selectedTableCode}</span>
                    <span
                      className={`text-[10px] font-bold px-2 py-0.5 rounded-full border ${
                        !session
                          ? 'bg-stone-700/60 text-stone-200 border-stone-600'
                          : session?.status === 'PAYMENT_PENDING'
                          ? 'bg-amber-500/20 text-amber-300 border-amber-500/40 animate-pulse'
                          : 'bg-emerald-500/20 text-emerald-400 border-emerald-500/30'
                      }`}
                    >
                      {!session
                        ? 'Chưa mở phiên'
                        : session?.status === 'PAYMENT_PENDING'
                        ? 'Đang chờ thu ngân xác nhận'
                        : 'Đang phục vụ'}
                    </span>
                  </div>
                  <span className="text-xs text-stone-400">
                    Sức chứa: {session?.guestCount || 4} khách • Phiên gọi món chính thức
                  </span>
                </div>
              </div>

              <div className="flex items-center gap-2 flex-wrap">
                {session?.sessionToken && selectedTableCode && (
                  <button
                    type="button"
                    onClick={() => setShowQRModal(true)}
                    className="px-3.5 py-2 rounded-xl bg-stone-800 hover:bg-stone-700 text-white text-xs font-bold flex items-center gap-1.5 border border-stone-700 transition-all cursor-pointer"
                  >
                    <QrCode className="w-3.5 h-3.5 text-amber-300" />
                    <span>Mã QR bàn này</span>
                  </button>
                )}
                <button
                  onClick={handleCallStaff}
                  className="px-3.5 py-2 rounded-xl bg-stone-800 hover:bg-stone-700 text-amber-300 text-xs font-bold flex items-center gap-1.5 border border-stone-700 transition-all"
                >
                  <BellRing className="w-3.5 h-3.5" />
                  <span>Gọi phục vụ</span>
                </button>
                <button
                  onClick={handleRequestPayment}
                  disabled={
                    loading ||
                    session?.status === 'PAYMENT_PENDING' ||
                    session?.status === 'CLOSED' ||
                    orderedItems.filter((it: any) => it.status !== 'CANCELLED').length === 0
                  }
                  className={`px-4 py-2 rounded-xl text-xs font-bold flex items-center gap-1.5 shadow-sm transition-all disabled:opacity-50 disabled:cursor-not-allowed ${
                    session?.status === 'PAYMENT_PENDING'
                      ? 'bg-amber-600 text-white cursor-not-allowed opacity-90'
                      : 'bg-[#8F2635] hover:bg-[#70202D] text-white'
                  }`}
                >
                  <CreditCard className="w-3.5 h-3.5" />
                  <span>
                    {session?.status === 'PAYMENT_PENDING'
                      ? 'Đang chờ thu ngân...'
                      : 'Yêu cầu thanh toán'}
                  </span>
                </button>
              </div>
            </div>

            {/* Navigation Tabs */}
            <div className="flex items-center gap-6 mt-4 pt-3 border-t border-stone-800 text-xs font-bold">
              <button
                onClick={() => setActiveTab('menu')}
                className={`pb-2 border-b-2 transition-all flex items-center gap-1.5 ${
                  activeTab === 'menu'
                    ? 'border-[#8F2635] text-amber-400'
                    : 'border-transparent text-stone-400 hover:text-white'
                }`}
              >
                <UtensilsCrossed className="w-3.5 h-3.5" />
                <span>Thực đơn gọi món ({menuItems.length} món)</span>
              </button>

              <button
                onClick={() => setActiveTab('cart')}
                className={`pb-2 border-b-2 transition-all flex items-center gap-1.5 relative ${
                  activeTab === 'cart'
                    ? 'border-[#8F2635] text-amber-400'
                    : 'border-transparent text-stone-400 hover:text-white'
                }`}
              >
                <span>Giỏ gọi món</span>
                {cart.length > 0 && (
                  <span className="px-1.5 py-0.2 rounded-full bg-rose-500 text-white text-[10px] font-black">
                    {cart.reduce((sum, c) => sum + c.quantity, 0)}
                  </span>
                )}
              </button>

              <button
                onClick={() => setActiveTab('status')}
                className={`pb-2 border-b-2 transition-all flex items-center gap-1.5 ${
                  activeTab === 'status'
                    ? 'border-[#8F2635] text-amber-400'
                    : 'border-transparent text-stone-400 hover:text-white'
                }`}
              >
                <Clock className="w-3.5 h-3.5" />
                <span>Món đã gọi & Tiến độ bếp ({orderedItems.length})</span>
              </button>
            </div>
          </div>

          {/* No Active Session Banner */}
          {!session && !loading && selectedTableCode && (
            <div className="p-4 rounded bg-stone-50 border border-stone-200 text-stone-700 flex flex-col sm:flex-row sm:items-center justify-between gap-3 text-xs shadow-2xs">
              <div>
                <strong className="block font-bold text-stone-900">
                  Bàn {selectedTableCode} hiện chưa mở phiên phục vụ
                </strong>
                <span className="text-stone-500 text-[11px]">
                  {isStaff
                    ? 'Nhân viên chỉ mở phiên khi có khách thực sự ngồi vào bàn.'
                    : 'Quý khách vui lòng bấm nhận bàn hoặc liên hệ lễ tân để mở phiên gọi món.'}
                </span>
              </div>
              {isStaff && (
                <button
                  type="button"
                  onClick={async () => {
                    try {
                      setLoading(true);
                      await api.requestWalkIn({
                        tableCode: selectedTableCode,
                        guestCount: 2,
                        branchId: searchParams.get('branchId') || user?.branchId || undefined,
                      });
                      await loadTableOrderData(selectedTableCode);
                      showToast(`Đã mở phiên phục vụ cho bàn ${selectedTableCode}`);
                    } catch (err: any) {
                      showToast(err.message || 'Không thể mở phiên phục vụ cho bàn này', 'error');
                    } finally {
                      setLoading(false);
                    }
                  }}
                  className="px-4 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white font-bold text-xs shrink-0 transition-colors cursor-pointer"
                >
                  Mở bàn phục vụ ngay
                </button>
              )}
            </div>
          )}

          {/* Pending Payment Notice Banner */}
          {session?.status === 'PAYMENT_PENDING' && (
            <div className="p-4 rounded bg-amber-50 border border-amber-300 text-amber-900 flex items-center justify-between gap-3 text-xs shadow-2xs">
              <div className="flex items-center gap-2.5">
                <Clock className="w-5 h-5 text-amber-600 shrink-0 animate-spin" />
                <div>
                  <strong className="block font-bold">
                    Yêu cầu thanh toán đã được gửi tới quầy thu ngân
                  </strong>
                  <span className="text-amber-800 text-[11px]">
                    Thu ngân đang kiểm tra hóa đơn và xác nhận thanh toán. Kết quả hóa đơn sẽ hiển thị trực tiếp ngay trên màn hình của bạn.
                  </span>
                </div>
              </div>
            </div>
          )}

          {/* TAB 1: MENU SELECTION */}
          {activeTab === 'menu' && (
            <div className="space-y-4">
              {/* Menu Search Bar */}
              <div className="relative">
                <Search className="w-4 h-4 text-stone-400 absolute left-3.5 top-3" />
                <input
                  type="text"
                  placeholder="Tìm kiếm món ăn, thức uống trong thực đơn..."
                  value={menuSearchQuery}
                  onChange={(e) => setMenuSearchQuery(e.target.value)}
                  className="w-full h-10 pl-10 pr-4 rounded-2xl bg-white border border-stone-200 text-stone-800 text-xs focus:outline-none focus:ring-2 focus:ring-[#8F2635] shadow-2xs font-medium"
                />
              </div>

              {/* Category Filter Pills (Hương Việt Quick Navigation) */}
              <div className="flex items-center gap-2 overflow-x-auto pb-1 scrollbar-none">
                {[
                  { id: 'ALL', label: 'Tất cả món' },
                  { id: 'Khai vị', label: 'Khai vị' },
                  { id: 'Món chính', label: 'Món chính' },
                  { id: 'Món lẩu', label: 'Món lẩu' },
                  { id: 'Tráng miệng', label: 'Tráng miệng' },
                  { id: 'Đồ uống', label: 'Đồ uống' },
                ].map((cat) => (
                  <button
                    key={cat.id}
                    onClick={() => setSelectedCategory(cat.id)}
                    className={`px-3.5 py-1.5 rounded-xl text-xs font-bold transition-all shrink-0 cursor-pointer ${
                      selectedCategory === cat.id
                        ? 'bg-[#8F2635] text-white shadow-xs'
                        : 'bg-white hover:bg-stone-50 border border-stone-200 text-stone-700'
                    }`}
                  >
                    {cat.label}
                  </button>
                ))}
              </div>

              {filteredMenuItems.length === 0 ? (
                <div className="bg-white rounded p-8 border border-stone-200 text-center text-stone-500 text-xs shadow-2xs">
                  <UtensilsCrossed className="w-8 h-8 text-stone-300 mx-auto mb-2" />
                  <p className="font-semibold text-stone-700">Không tìm thấy món ăn phù hợp với từ khóa "{menuSearchQuery}"</p>
                  <p className="text-[11px] text-stone-400 mt-1">Quý khách vui lòng thử tìm kiếm với tên món khác hoặc xóa ô tìm kiếm để xem toàn bộ thực đơn.</p>
                </div>
              ) : (
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  {filteredMenuItems.map((item) => (
                    <div
                      key={item.id}
                      className="bg-white rounded p-3 sm:p-4 border border-stone-200 shadow-2xs flex gap-3 sm:gap-4 items-center justify-between hover:shadow-md transition-all"
                    >
                      <img
                        src={
                          item.imageUrl ||
                          'https://images.unsplash.com/photo-1546069901-ba9599a7e63c?auto=format&fit=crop&w=300&q=80'
                        }
                        alt={item.name}
                        className="w-16 h-16 sm:w-20 sm:h-20 rounded-2xl object-cover shrink-0"
                      />
                      <div className="flex-1 min-w-0">
                        <span className="font-bold text-sm text-stone-900 line-clamp-2 sm:truncate block">
                          {item.name}
                        </span>
                        <span className="text-xs text-stone-500 block truncate mb-1">
                          {item.description || 'Hương vị truyền thống tinh hoa'}
                        </span>
                        <span className="text-sm font-extrabold text-[#8F2635] block">
                          {Number(item.basePrice).toLocaleString('vi-VN')}đ
                        </span>
                      </div>

                      <button
                        onClick={() => addToCart(item)}
                        disabled={
                          session?.status === 'PAYMENT_PENDING' ||
                          session?.status === 'CLOSED' ||
                          ((item as any).status && (item as any).status !== 'AVAILABLE')
                        }
                        className="px-3.5 py-2 rounded-xl bg-[#8F2635] hover:bg-[#70202D] disabled:opacity-50 disabled:cursor-not-allowed text-white text-xs font-bold transition-all shadow-2xs flex items-center gap-1 shrink-0"
                      >
                        <Plus className="w-3.5 h-3.5" />
                        <span>
                          {(item as any).status && (item as any).status !== 'AVAILABLE'
                            ? 'Tạm hết'
                            : 'Thêm'}
                        </span>
                      </button>
                    </div>
                  ))}
                </div>
              )}
            </div>
          )}

          {/* TAB 2: CART */}
          {activeTab === 'cart' && (
            <div className="bg-white rounded p-6 border border-stone-200 shadow-2xs space-y-4">
              <h3 className="font-bold text-base text-stone-900 pb-3 border-b border-stone-100 flex items-center justify-between">
                <span>Giỏ gọi món của bàn {selectedTableCode}</span>
                <span className="text-xs text-stone-500 font-medium">
                  {cart.length} món đã chọn
                </span>
              </h3>

              {cart.length === 0 ? (
                <div className="py-12 text-center text-stone-500 text-xs">
                  <UtensilsCrossed className="w-8 h-8 text-stone-300 mx-auto mb-2" />
                  <p>Giỏ gọi món đang trống. Vui lòng chọn món ăn từ thực đơn.</p>
                </div>
              ) : (
                <div className="space-y-3">
                  {cart.map((c) => (
                    <div
                      key={c.menuItem.id}
                      className="p-3.5 rounded-2xl bg-stone-50 border border-stone-200/80 flex flex-col sm:flex-row sm:items-center justify-between gap-3 text-xs"
                    >
                      <div className="flex items-center gap-3">
                        <img
                          src={c.menuItem.imageUrl}
                          alt={c.menuItem.name}
                          className="w-12 h-12 rounded-xl object-cover"
                        />
                        <div>
                          <span className="font-bold text-stone-900 block">
                            {c.menuItem.name}
                          </span>
                          <span className="text-[#8F2635] font-extrabold">
                            {Number(c.menuItem.basePrice).toLocaleString('vi-VN')}đ
                          </span>
                        </div>
                      </div>

                      <div className="flex items-center gap-2 sm:gap-4 flex-wrap sm:flex-nowrap justify-between sm:justify-end w-full sm:w-auto">
                        <input
                          type="text"
                          value={c.notes}
                          onChange={(e) => updateCartNotes(c.menuItem.id, e.target.value)}
                          placeholder="Ghi chú (ít cay, không hành...)"
                          className="flex-1 sm:flex-none min-w-0 px-2.5 py-1.5 text-xs bg-white border border-stone-200 rounded-xl focus:outline-none"
                        />

                        <div className="flex items-center gap-1.5 bg-white border border-stone-200 rounded-xl p-1">
                          <button
                            onClick={() => updateCartQuantity(c.menuItem.id, -1)}
                            className="p-1 text-stone-600 hover:text-stone-900"
                          >
                            <Minus className="w-3.5 h-3.5" />
                          </button>
                          <span className="w-6 text-center font-bold">{c.quantity}</span>
                          <button
                            onClick={() => updateCartQuantity(c.menuItem.id, 1)}
                            className="p-1 text-stone-600 hover:text-stone-900"
                          >
                            <Plus className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      </div>
                    </div>
                  ))}

                  <div className="pt-4 border-t border-stone-100 flex items-center justify-between">
                    <div>
                      <span className="text-xs text-stone-500 block">Tổng tiền tạm tính:</span>
                      <span className="text-xl font-black text-[#8F2635]">
                        {cartTotal.toLocaleString('vi-VN')}đ
                      </span>
                    </div>

                    <button
                      onClick={handleSendOrder}
                      disabled={loading || isSubmittingOrder || session?.status === 'PAYMENT_PENDING' || cart.length === 0}
                      className="px-6 py-3 rounded-2xl bg-[#8F2635] hover:bg-[#70202D] disabled:opacity-50 text-white text-xs font-bold shadow-md transition-all flex items-center gap-2"
                    >
                      <Send className="w-4 h-4" />
                      <span>{isSubmittingOrder ? 'Đang gửi món vào bếp...' : 'Gửi món vào bếp'}</span>
                    </button>
                  </div>
                </div>
              )}
            </div>
          )}

          {/* TAB 3: ORDER STATUS & INVOICE BREAKDOWN */}
          {activeTab === 'status' && (
            <div className="bg-white rounded p-6 border border-stone-200 shadow-2xs space-y-4">
              <div className="flex items-center justify-between pb-3 border-b border-stone-100">
                <h3 className="font-bold text-base text-stone-900">
                  Món Ăn Đã Gọi & Tiến Độ Bếp (Bàn {selectedTableCode})
                </h3>
                {session?.orders && (
                  <span className="text-xs text-stone-500 font-semibold">
                    {session.orders.length} lượt gửi món
                  </span>
                )}
              </div>

              {orderedItems.length === 0 ? (
                <div className="py-12 text-center text-stone-500 text-xs">
                  <Clock className="w-8 h-8 text-stone-300 mx-auto mb-2" />
                  <p>Bàn chưa có món nào được gửi xuống bếp.</p>
                </div>
              ) : (
                <div className="space-y-2.5">
                  {orderedItems.map((item: any, idx: number) => (
                    <div
                      key={idx}
                      className="p-3.5 rounded-2xl bg-stone-50 border border-stone-200 flex items-center justify-between text-xs"
                    >
                      <div>
                        <div className="flex items-center gap-2">
                          <span className="font-bold text-stone-900 block">
                            {item.itemName || item.menuItem?.name}
                          </span>
                          {item.notes && (
                            <span className="text-[10px] text-amber-700 bg-amber-50 px-2 py-0.5 rounded-md border border-amber-200">
                              {item.notes}
                            </span>
                          )}
                        </div>
                        <span className="text-stone-500">
                          Số lượng: <strong>{item.quantity}</strong> • Đơn giá: {Number(item.itemPrice || item.menuItem?.basePrice || 0).toLocaleString('vi-VN')}đ
                        </span>
                      </div>

                      <span
                        className={`px-2.5 py-1 rounded-xl text-[10px] font-bold ${
                          item.status === 'SERVED'
                            ? 'bg-emerald-100 text-emerald-800'
                            : item.status === 'READY'
                            ? 'bg-teal-100 text-teal-800'
                            : item.status === 'COOKING'
                            ? 'bg-amber-100 text-amber-800 animate-pulse'
                            : item.status === 'CANCELLED'
                            ? 'bg-rose-100 text-rose-800'
                            : 'bg-stone-200 text-stone-800'
                        }`}
                      >
                        {item.status === 'SERVED'
                          ? 'Đã phục vụ'
                          : item.status === 'READY'
                          ? 'Đã xong - Mang ra bàn'
                          : item.status === 'COOKING'
                          ? 'Đang chế biến'
                          : item.status === 'CANCELLED'
                          ? 'Đã hủy'
                          : 'Đã nhận đơn'}
                      </span>
                    </div>
                  ))}

                  {/* Summary bill preview */}
                  <div className="pt-4 border-t border-stone-200/80 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                    <div>
                      <span className="text-xs text-stone-500 block">Tạm tính toàn bàn:</span>
                      <strong className="text-lg font-bold text-[#8F2635]">
                        {orderedItems
                          .filter((itm: any) => itm.status !== 'CANCELLED')
                          .reduce(
                            (sum: number, itm: any) =>
                              sum + Number(itm.itemPrice || itm.menuItem?.basePrice || 0) * itm.quantity,
                            0
                          )
                          .toLocaleString('vi-VN')}
                        đ
                      </strong>
                    </div>

                    <button
                      onClick={handleRequestPayment}
                      disabled={
                        loading ||
                        session?.status === 'PAYMENT_PENDING' ||
                        session?.status === 'CLOSED' ||
                        orderedItems.filter((it: any) => it.status !== 'CANCELLED').length === 0
                      }
                      className={`px-5 py-2.5 rounded-xl text-xs font-bold flex items-center gap-2 shadow-xs transition-all disabled:opacity-50 disabled:cursor-not-allowed ${
                        session?.status === 'PAYMENT_PENDING'
                          ? 'bg-amber-600 text-white cursor-not-allowed opacity-90'
                          : 'bg-[#8F2635] hover:bg-[#70202D] text-white'
                      }`}
                    >
                      <CreditCard className="w-4 h-4" />
                      <span>
                        {session?.status === 'PAYMENT_PENDING'
                          ? 'Đang chờ thu ngân xác nhận...'
                          : 'Yêu cầu thanh toán'}
                      </span>
                    </button>
                  </div>
                </div>
              )}
            </div>
          )}
        </div>
      )}

      {selectedTableCode && (
        <TableQRModal
          isOpen={showQRModal}
          onClose={() => setShowQRModal(false)}
          tableCode={selectedTableCode}
          areaName={session?.table?.area?.name}
          branchId={session?.branchId || searchParams.get('branchId')}
          sessionToken={session?.sessionToken || qrToken}
        />
      )}
    </div>
  );
};

export default QROrderPage;
