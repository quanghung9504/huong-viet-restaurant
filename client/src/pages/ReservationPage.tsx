import React, { useState, useEffect, useMemo, useRef } from 'react';
import { useSearchParams, useNavigate, Link } from 'react-router-dom';
import {
  CalendarCheck,
  MapPin,
  Clock,
  Users,
  AlertCircle,
  CheckCircle2,
  Copy,
  ArrowRight,
  ShieldAlert,
  Info,
  UtensilsCrossed,
  Layers,
  Crown,
  Sparkles,
  PhoneCall,
  RefreshCw,
  Link as LinkIcon,
  Plus,
  Minus,
  Trash2,
  Search,
} from 'lucide-react';
import { api } from '../services/api';
import { Branch, Table } from '../types';
import { getTableImage } from './QROrderPage';
import { useRestaurantPublicData } from '../hooks/useRestaurantPublicData';
import { useAuth } from '../context/AuthContext';

const getIctTodayString = () =>
  new Intl.DateTimeFormat('en-CA', {
    timeZone: 'Asia/Ho_Chi_Minh',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).format(new Date());

const getIctNowMinutes = () => {
  const parts = new Intl.DateTimeFormat('en-GB', {
    timeZone: 'Asia/Ho_Chi_Minh',
    hour: '2-digit',
    minute: '2-digit',
    hour12: false,
  }).formatToParts(new Date());
  const h = Number(parts.find((p) => p.type === 'hour')?.value || '0');
  const m = Number(parts.find((p) => p.type === 'minute')?.value || '0');
  return h * 60 + m;
};

const parseHHMMToMinutes = (hhmm?: string | null, fallback = 0) => {
  if (!hhmm || !hhmm.includes(':')) return fallback;
  const [h, m] = hhmm.split(':').map(Number);
  if (Number.isNaN(h) || Number.isNaN(m)) return fallback;
  return h * 60 + m;
};

export const ReservationPage: React.FC = () => {
  const [searchParams] = useSearchParams();
  const navigate = useNavigate();
  const { isAuthenticated } = useAuth();

  // Form states (DEF-FE-11: không hardcode 'branch-001' hay khu vực Q1)
  const [branches, setBranches] = useState<Branch[]>([]);
  const [branchAreas, setBranchAreas] = useState<Array<{ id: string; name: string }>>([]);
  const [selectedBranchId, setSelectedBranchId] = useState(searchParams.get('branchId') || '');
  const [date, setDate] = useState(
    searchParams.get('date') ||
      new Intl.DateTimeFormat('en-CA', {
        timeZone: 'Asia/Ho_Chi_Minh',
        year: 'numeric',
        month: '2-digit',
        day: '2-digit',
      }).format(new Date(Date.now() + 86400000))
  );
  const [time, setTime] = useState(searchParams.get('time') || '18:30');
  const [durationMinutes, setDurationMinutes] = useState<number>(90);
  const [guestCount, setGuestCount] = useState(Number(searchParams.get('guests')) || 4);
  const [selectedAreaId, setSelectedAreaId] = useState<string>('all');

  const [guestName, setGuestName] = useState('');
  const [guestPhone, setGuestPhone] = useState('');
  const [guestEmail, setGuestEmail] = useState('');
  const idempotencyKeyRef = useRef(`res-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`);

  useEffect(() => {
    idempotencyKeyRef.current = `res-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
  }, [selectedBranchId, date, time, guestCount, guestPhone]);
  const dishCodeParam = searchParams.get('dishCode');
  const dishNameParam = searchParams.get('dishName');

  // Pre-ordered dishes state (CHỈ dành cho tài khoản đã đăng nhập; khách vãng lai không được gọi món trước)
  const [selectedDishes, setSelectedDishes] = useState<
    Array<{ code: string; name: string; price: number; quantity: number }>
  >(() => {
    if (isAuthenticated && dishCodeParam) {
      return [
        {
          code: dishCodeParam,
          name: dishNameParam || dishCodeParam,
          price: 0,
          quantity: 1,
        },
      ];
    }
    return [];
  });
  const [showDishPicker, setShowDishPicker] = useState(false);
  const [dishSearch, setDishSearch] = useState('');
  const [availableDishes, setAvailableDishes] = useState<any[]>([]);
  const { restaurantInfo: sharedRestaurantInfo } = useRestaurantPublicData();

  useEffect(() => {
    if (!isAuthenticated) {
      setSelectedDishes([]);
      setShowDishPicker(false);
      return;
    }
    api.getMenuItems()
      .then((items) => {
        if (Array.isArray(items) && items.length > 0) {
          const valid = items
            .filter((i: any) => !String(i.code || '').startsWith('ITEM-') && i.status === 'AVAILABLE')
            .map((i: any) => ({
              code: i.code,
              name: i.name,
              price: Number(i.basePrice || i.price || 0),
              description: i.description || '',
            }));
          setAvailableDishes(valid);
          setSelectedDishes((prev) =>
            prev.map((sel) => {
              const matched = valid.find((d) => d.code === sel.code);
              return matched
                ? { ...sel, name: matched.name, price: matched.price }
                : sel;
            })
          );
        }
      })
      .catch(() => {});
  }, [isAuthenticated]);

  const [specialRequests, setSpecialRequests] = useState('');

  // Capacity & smart table matching state
  const [capacityResult, setCapacityResult] = useState<any | null>(null);
  const [checkingCapacity, setCheckingCapacity] = useState(false);
  const [selectedSingleTableId, setSelectedSingleTableId] = useState<string | null>(null);
  const [selectedMergedClusterKey, setSelectedMergedClusterKey] = useState<string | null>(null);

  // UI status
  const [loading, setLoading] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');
  const [confirmedReservation, setConfirmedReservation] = useState<any | null>(null);
  const [copiedCode, setCopiedCode] = useState(false);
  const [depositPolicy, setDepositPolicy] = useState<{
    depositRequiredGuest: number;
    defaultDepositAmount: number;
    depositHoldMinutes: number;
  }>({
    depositRequiredGuest: 6,
    defaultDepositAmount: 200000,
    depositHoldMinutes: 30,
  });

  useEffect(() => {
    api.getRestaurantInfo()
      .then((info) => {
        if (info) {
          setDepositPolicy((prev) => ({
            depositRequiredGuest: Number(info.depositRequiredGuest) || prev.depositRequiredGuest,
            defaultDepositAmount: Number(info.defaultDepositAmount) || prev.defaultDepositAmount,
            depositHoldMinutes: Number(info.depositHoldMinutes) || prev.depositHoldMinutes,
          }));
        }
      })
      .catch(() => {});
  }, []);

  useEffect(() => {
    api.getBranches()
      .then((data) => {
        setBranches(data);
        if (data.length > 0) {
          const branchParam = searchParams.get('branchId') || searchParams.get('branch');
          const matched = branchParam
            ? data.find((b: any) => b.id === branchParam || b.code === branchParam)
            : null;
          setSelectedBranchId((prev) => prev || matched?.id || data[0].id);
        }
      })
      .catch((err) => console.error('Lỗi tải chi nhánh:', err));
  }, []);

  // DEF-FE-11: Nạp danh sách khu vực thực tế theo từng chi nhánh (không hardcode area-001..003 của Q1)
  useEffect(() => {
    if (!selectedBranchId) return;
    setSelectedAreaId('all');
    api.getTables(selectedBranchId)
      .then((tbls: any[]) => {
        const areaMap = new Map<string, string>();
        (tbls || []).forEach((t: any) => {
          if (t.area?.id && t.area?.name) {
            areaMap.set(t.area.id, t.area.name);
          }
        });
        setBranchAreas(Array.from(areaMap.entries()).map(([id, name]) => ({ id, name })));
      })
      .catch(() => setBranchAreas([]));
  }, [selectedBranchId]);

  // Live Capacity Check Engine Trigger (DEF-FE-12: múi giờ Việt Nam +07:00, không gắn 'Z' UTC)
  useEffect(() => {
    if (!selectedBranchId || !date || !time || !guestCount || guestCount <= 0) return;
    const reservationTimeIso = `${date}T${time}:00+07:00`;

    setCheckingCapacity(true);
    api.checkCapacity({
      branchId: selectedBranchId,
      guestCount,
      reservationTime: reservationTimeIso,
      areaId: selectedAreaId !== 'all' ? selectedAreaId : undefined,
      durationMinutes,
    })
      .then((res: any) => {
        const data = res?.data || res;
        setCapacityResult(data);

        // Auto select best fitting option
        if (data?.singleTableOptions?.length > 0) {
          setSelectedSingleTableId(data.singleTableOptions[0].tableId);
          setSelectedMergedClusterKey(null);
        } else if (data?.mergedTableOptions?.length > 0) {
          setSelectedSingleTableId(null);
          setSelectedMergedClusterKey(data.mergedTableOptions[0].clusterKey);
        } else {
          setSelectedSingleTableId(null);
          setSelectedMergedClusterKey(null);
        }
      })
      .catch((err: any) => {
        console.error('Lỗi kiểm tra sức chứa:', err);
      })
      .finally(() => {
        setCheckingCapacity(false);
      });
  }, [selectedBranchId, date, time, guestCount, selectedAreaId, durationMinutes]);

  const selectedBranch: any = useMemo(
    () => branches.find((b) => b.id === selectedBranchId) || null,
    [branches, selectedBranchId]
  );

  const openTimeStr = selectedBranch?.openTime || '08:00';
  const closeTimeStr = selectedBranch?.closeTime || '22:30';

  const timeSlots = useMemo(() => {
    const openMin = parseHHMMToMinutes(openTimeStr, 8 * 60);
    const closeMin = parseHHMMToMinutes(closeTimeStr, 22 * 60 + 30);
    const defaultSlots = [
      '08:30', '09:30', '10:30', '11:00', '11:30', '12:00', '12:30', '13:00',
      '14:00', '16:00', '17:00', '17:30', '18:00', '18:30', '19:00', '19:30', '20:00', '21:00',
    ];
    return defaultSlots.filter((s) => {
      const m = parseHHMMToMinutes(s, 0);
      return m >= openMin && m <= closeMin;
    });
  }, [openTimeStr, closeTimeStr]);

  const todayIct = getIctTodayString();
  const nowIctMin = getIctNowMinutes();

  const isOutOfOperatingHours = (slot: string) => {
    const openMin = parseHHMMToMinutes(openTimeStr, 8 * 60);
    const closeMin = parseHHMMToMinutes(closeTimeStr, 22 * 60 + 30);
    const m = parseHHMMToMinutes(slot, -1);
    return m < openMin || m > closeMin;
  };

  const isSlotDisabled = (slot: string) => {
    if (date < todayIct) return true;
    if (isOutOfOperatingHours(slot)) return true;
    if (date === todayIct && parseHHMMToMinutes(slot, 0) <= nowIctMin) return true;
    return false;
  };

  const effectiveGuestThreshold =
    Number(capacityResult?.depositRequiredGuest) || depositPolicy.depositRequiredGuest;
  const effectiveDefaultDeposit =
    Number(capacityResult?.defaultDepositAmount) || depositPolicy.defaultDepositAmount;
  const effectiveDepositHoldMin =
    Number(capacityResult?.depositHoldMinutes) || depositPolicy.depositHoldMinutes;
  const requiresDeposit =
    typeof capacityResult?.depositRequired === 'boolean'
      ? capacityResult.depositRequired
      : guestCount >= effectiveGuestThreshold;
  const depositAmount = requiresDeposit
    ? Number(capacityResult?.depositAmount) || effectiveDefaultDeposit
    : 0;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg('');

    const trimmedName = guestName.trim();
    const trimmedPhone = guestPhone.trim();
    if (trimmedName.length < 2 || trimmedName.length > 100) {
      setErrorMsg('Họ và tên phải có độ dài từ 2 đến 100 ký tự');
      return;
    }
    if (!trimmedPhone || !/^(0|\+84)[35789][0-9]{8}$/.test(trimmedPhone)) {
      setErrorMsg('Vui lòng nhập số điện thoại Việt Nam hợp lệ (10 chữ số)');
      return;
    }
    if (!Number.isInteger(guestCount) || guestCount < 1 || guestCount > 100) {
      setErrorMsg('Số lượng khách phải từ 1 đến 100 người');
      return;
    }
    if (!/^\d{2}:\d{2}$/.test(time)) {
      setErrorMsg('Vui lòng nhập giờ đặt bàn hợp lệ (định dạng HH:mm)');
      return;
    }
    if (isOutOfOperatingHours(time)) {
      setErrorMsg(`Giờ đặt bàn (${time}) nằm ngoài giờ hoạt động của chi nhánh (${openTimeStr} - ${closeTimeStr})`);
      return;
    }
    if (date < todayIct || (date === todayIct && parseHHMMToMinutes(time, 0) <= nowIctMin)) {
      setErrorMsg('Khung giờ hoặc ngày đặt bàn đã qua. Vui lòng chọn thời gian trong tương lai.');
      return;
    }

    // Check plan C
    if (capacityResult?.planType === 'C' && guestCount < 15) {
      setErrorMsg(
        `Hiện tại nhà hàng chưa có bàn phù hợp cho ${guestCount} khách vào khung giờ này. Vui lòng chọn khung giờ hoặc khu vực khác.`
      );
      return;
    }

    // DEF-FE-12: Gửi đúng múi giờ Việt Nam +07:00 để tránh lệch +7 tiếng
    const reservationTimeIso = `${date}T${time}:00+07:00`;

    const selectedMergedOption = capacityResult?.mergedTableOptions?.find(
      (m: any) => m.clusterKey === selectedMergedClusterKey
    );

    const dishSummary =
      isAuthenticated && selectedDishes.length > 0
        ? `[Món đặt trước: ${selectedDishes.map((d) => `${d.name} x${d.quantity}`).join(', ')}]`
        : '';
    const finalRequests = [dishSummary, specialRequests.trim()].filter(Boolean).join(' | ');

    const payload: any = {
      branchId: selectedBranchId,
      guestName: trimmedName,
      guestPhone: trimmedPhone,
      guestEmail: guestEmail.trim() || undefined,
      guestCount,
      reservationTime: reservationTimeIso,
      durationMinutes,
      specialRequests: finalRequests || undefined,
      depositAmount,
      idempotencyKey: idempotencyKeyRef.current,
    };

    if (selectedMergedOption) {
      payload.mergedTableIds = selectedMergedOption.tableIds;
    } else if (selectedSingleTableId) {
      payload.tableId = selectedSingleTableId;
    }

    try {
      setLoading(true);
      const res = await api.createReservation(payload);
      setConfirmedReservation(res);
    } catch (err: any) {
      setErrorMsg(err.message || 'Đã có lỗi xảy ra khi đặt bàn. Vui lòng thử lại.');
    } finally {
      setLoading(false);
    }
  };

  const copyCodeToClipboard = () => {
    if (confirmedReservation?.reservationCode) {
      navigator.clipboard.writeText(confirmedReservation.reservationCode);
      setCopiedCode(true);
      setTimeout(() => setCopiedCode(false), 2000);
    }
  };

  return (
    <div className="min-h-screen bg-[#F5F5F5] py-4 sm:py-12 px-1 sm:px-6 lg:px-8">
      <div className="max-w-4xl mx-auto">
        {/* Header */}
        <div className="text-center mb-6 sm:mb-10">
          <span className="text-xs font-extrabold text-[#8F2635] uppercase tracking-widest block mb-1.5 sm:mb-2">
            Hương Việt • Ẩm Thực Tinh Hoa
          </span>
          <h1 className="text-2xl sm:text-5xl font-bold font-sans text-stone-900 mb-2.5 sm:mb-4">
            Giữ Chỗ Bàn Tiệc Trực Tuyến
          </h1>
          <p className="text-xs sm:text-base text-stone-600 max-w-2xl mx-auto">
            Hệ thống phân bổ bàn thông minh tự động kiểm tra sức chứa, đề xuất bàn đơn hoặc tổ hợp ghép bàn liền kề tối ưu cho từng đoàn khách.
          </p>
        </div>

        {/* Confirmation Modal / Success Screen */}
        {confirmedReservation ? (
          <div className="bg-white rounded p-5 sm:p-10 shadow-xl border border-emerald-100 text-center animate-in fade-in duration-300">
            <div className="w-16 h-16 rounded-full bg-emerald-100 text-emerald-600 flex items-center justify-center mx-auto mb-6">
              <CheckCircle2 className="w-10 h-10" />
            </div>

            <span className="text-xs font-bold text-emerald-600 uppercase tracking-widest block mb-2">
              {confirmedReservation.status === 'PENDING' ? 'Yêu Cầu Đang Chờ Duyệt' : 'Đặt Bàn Thành Công'}
            </span>
            <h2 className="text-2xl sm:text-3xl font-bold font-sans text-stone-900 mb-4">
              Cảm Ơn Quý Khách {confirmedReservation.guestName}!
            </h2>
            <p className="text-sm text-stone-600 mb-8 max-w-md mx-auto">
              {confirmedReservation.status === 'PENDING'
                ? 'Yêu cầu tiệc lớn của quý khách đã được chuyển tới Quản lý nhà hàng. Chúng tôi sẽ liên hệ trong 15 phút để hoàn tất bố trí không gian.'
                : 'Thông tin đặt bàn của quý khách đã được ghi nhận vào hệ thống. Vui lòng lưu lại mã đặt bàn dưới đây:'}
            </p>

            {/* Code Box */}
            <div className="bg-[#F5F5F5] border-2 border-dashed border-stone-300 rounded-2xl p-6 max-w-md mx-auto mb-8 relative">
              <div className="text-xs text-stone-500 font-medium mb-1 uppercase tracking-wider">
                Mã Đặt Bàn Của Bạn
              </div>
              <div className="text-2xl sm:text-3xl font-extrabold text-[#8F2635] tracking-wider mb-2 font-mono">
                {confirmedReservation.reservationCode}
              </div>
              <button
                onClick={copyCodeToClipboard}
                className="inline-flex items-center gap-1.5 text-xs font-semibold text-stone-600 hover:text-stone-900 bg-white px-3 py-1.5 rounded-lg border border-stone-200 shadow-sm transition-all"
              >
                <Copy className="w-3.5 h-3.5" />
                {copiedCode ? 'Đã sao chép!' : 'Sao chép mã'}
              </button>
            </div>

            {/* Detail Grid */}
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-4 text-left bg-stone-50 p-6 rounded-2xl max-w-2xl mx-auto mb-8 text-sm">
              <div>
                <span className="text-xs text-stone-500 block">Thời Gian</span>
                <strong className="text-stone-900">
                  {new Date(confirmedReservation.reservationTime).toLocaleTimeString('vi-VN', {
                    hour: '2-digit',
                    minute: '2-digit',
                  })}{' '}
                  • {new Date(confirmedReservation.reservationTime).toLocaleDateString('vi-VN')}
                </strong>
              </div>
              <div>
                <span className="text-xs text-stone-500 block">Số Lượng</span>
                <strong className="text-stone-900">{confirmedReservation.guestCount} Khách</strong>
              </div>
              <div>
                <span className="text-xs text-stone-500 block">Trạng Thái</span>
                <span className={`inline-block text-xs font-bold px-2 py-0.5 rounded-full mt-0.5 ${
                  confirmedReservation.status === 'PENDING'
                    ? 'text-amber-800 bg-amber-100'
                    : 'text-emerald-700 bg-emerald-100'
                }`}>
                  {confirmedReservation.status === 'PENDING' ? 'Chờ Xác Nhận' : 'Đã Xác Nhận'}
                </span>
              </div>
              <div>
                <span className="text-xs text-stone-500 block">Bàn Phục Vụ</span>
                <strong className="text-stone-900">
                  {confirmedReservation.table?.code || 'Cụm bàn ghép'}
                </strong>
              </div>
            </div>

            {/* Policy notice */}
            {Number(confirmedReservation.depositAmount || 0) > 0 && !confirmedReservation.depositPaid && (
              <div className="flex items-start gap-3 bg-[#8F2635]/5 text-[#70202D] p-4 rounded-xl text-xs text-left max-w-xl mx-auto mb-4 border border-[#8F2635]/20">
                <ShieldAlert className="w-4 h-4 shrink-0 mt-0.5 text-[#8F2635]" />
                <span>
                  Đơn nhóm từ <strong>{effectiveGuestThreshold} khách</strong> yêu cầu đặt cọc{' '}
                  <strong>{Number(confirmedReservation.depositAmount).toLocaleString('vi-VN')}đ</strong>.
                  Trạng thái hiện tại là <strong>Chờ xác nhận cọc (PENDING)</strong>. Vui lòng hoàn tất chuyển khoản/thanh toán tại quầy{' '}
                  {confirmedReservation.depositDeadline
                    ? `trước ${new Date(confirmedReservation.depositDeadline).toLocaleTimeString('vi-VN', {
                        timeZone: 'Asia/Ho_Chi_Minh',
                        hour: '2-digit',
                        minute: '2-digit',
                      })} (trong ${confirmedReservation.depositHoldMinutes || effectiveDepositHoldMin} phút)`
                    : `trong vòng ${effectiveDepositHoldMin} phút`} để hệ thống xác nhận giữ bàn chính thức.
                </span>
              </div>
            )}

            <div className="flex items-start gap-3 bg-amber-50 text-amber-800 p-4 rounded-xl text-xs text-left max-w-xl mx-auto mb-8 border border-amber-200/60">
              <Info className="w-4 h-4 shrink-0 mt-0.5 text-amber-600" />
              <span>
                Nhà hàng giữ bàn tối đa <strong>{sharedRestaurantInfo?.bufferTimeMinutes ?? 15} phút</strong> sau giờ hẹn. Quý khách có thể xem và quản lý lịch hẹn qua trang Tra cứu đặt bàn.
              </span>
            </div>

            <div className="flex flex-wrap items-center justify-center gap-4">
              <button
                onClick={() => navigate(`/lookup?code=${confirmedReservation.reservationCode}`)}
                className="px-6 py-3 rounded-xl bg-[#8F2635] hover:bg-[#70202D] text-white font-semibold text-sm shadow-md transition-all flex items-center gap-2"
              >
                Tra Cứu / Quản Lý Đặt Bàn
                <ArrowRight className="w-4 h-4" />
              </button>
              <button
                onClick={() => setConfirmedReservation(null)}
                className="px-6 py-3 rounded-xl bg-stone-100 hover:bg-stone-200 text-stone-700 font-semibold text-sm transition-all"
              >
                Đặt Thêm Bàn Khác
              </button>
            </div>
          </div>
        ) : (
          /* Booking Form */
          <div className="bg-white rounded p-4 sm:p-10 shadow-lg border border-stone-200/80">
            {errorMsg && (
              <div className="mb-6 p-4 rounded-xl bg-rose-50 border border-rose-200 text-rose-700 text-sm flex items-start gap-3">
                <AlertCircle className="w-5 h-5 shrink-0 mt-0.5 text-rose-500" />
                <span>{errorMsg}</span>
              </div>
            )}

            {isAuthenticated && dishCodeParam && (
              <div className="mb-6 p-4 rounded-xl bg-amber-50 border border-amber-200 text-amber-900 text-xs sm:text-sm flex items-center justify-between">
                <div className="flex items-center gap-2">
                  <UtensilsCrossed className="w-4 h-4 text-[#8F2635]" />
                  <span>
                    Quý khách đang đặt bàn để thưởng thức món:{' '}
                    <strong className="text-[#8F2635] bg-amber-100 px-2 py-0.5 rounded">
                      {dishNameParam || selectedDishes[0]?.name || dishCodeParam}
                    </strong>
                  </span>
                </div>
                <span className="text-xs text-[#8F2635] font-semibold">Đã chọn kèm</span>
              </div>
            )}

            <form onSubmit={handleSubmit} className="space-y-8">
              {/* Section 1: Chi nhánh, Khu vực & Thời gian */}
              <div>
                <h3 className="text-lg font-bold text-stone-900 mb-4 flex items-center gap-2">
                  <MapPin className="w-5 h-5 text-[#8F2635]" />
                  1. Chi Nhánh, Khu Vực & Thời Gian
                </h3>

                <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 mb-4">
                  <div>
                    <label className="block text-xs font-semibold text-stone-700 mb-1.5">
                      Chi Nhánh
                    </label>
                    <select
                      value={selectedBranchId}
                      onChange={(e) => setSelectedBranchId(e.target.value)}
                      className="w-full h-11 px-3 text-sm rounded-xl bg-stone-50 border border-stone-300 text-stone-900 focus:outline-none focus:ring-2 focus:ring-[#8F2635]"
                    >
                      {branches.map((b) => (
                        <option key={b.id} value={b.id}>
                          {b.name}
                        </option>
                      ))}
                    </select>
                  </div>

                  <div>
                    <label className="block text-xs font-semibold text-stone-700 mb-1.5">
                      Khu Vực Ưa Thích
                    </label>
                    <select
                      value={selectedAreaId}
                      onChange={(e) => setSelectedAreaId(e.target.value)}
                      className="w-full h-11 px-3 text-sm rounded-xl bg-stone-50 border border-stone-300 text-stone-900 focus:outline-none focus:ring-2 focus:ring-[#8F2635]"
                    >
                      <option value="all">Tất cả khu vực</option>
                      {branchAreas.map((a) => (
                        <option key={a.id} value={a.id}>
                          {a.name}
                        </option>
                      ))}
                    </select>
                  </div>

                  <div>
                    <label className="block text-xs font-semibold text-stone-700 mb-1.5">
                      Ngày Đến
                    </label>
                    <input
                      type="date"
                      value={date}
                      min={todayIct}
                      onChange={(e) => setDate(e.target.value)}
                      className="w-full h-11 px-3 text-sm rounded-xl bg-stone-50 border border-stone-300 text-stone-900 focus:outline-none focus:ring-2 focus:ring-[#8F2635]"
                    />
                  </div>
                </div>

                <div className="space-y-3">
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <div>
                      <label className="block text-xs font-semibold text-stone-700 mb-1.5">
                        Nhập Giờ Đến Tùy Chọn (Mở cửa {openTimeStr} – {closeTimeStr})
                      </label>
                      <input
                        type="time"
                        value={time}
                        min={openTimeStr}
                        max={closeTimeStr}
                        onChange={(e) => setTime(e.target.value)}
                        className={`w-full h-11 px-3 text-sm rounded-xl bg-stone-50 border text-stone-900 focus:outline-none focus:ring-2 focus:ring-[#8F2635] ${
                          isOutOfOperatingHours(time) ? 'border-rose-400 bg-rose-50' : 'border-stone-300'
                        }`}
                      />
                      {isOutOfOperatingHours(time) && (
                        <p className="text-[11px] text-rose-600 mt-1 font-medium">
                          Giờ chọn ({time}) nằm ngoài giờ hoạt động ({openTimeStr} – {closeTimeStr}).
                        </p>
                      )}
                    </div>

                    <div>
                      <label className="block text-xs font-semibold text-stone-700 mb-1.5">
                        Thời Lượng Dùng Bàn Dự Kiến
                      </label>
                      <select
                        value={durationMinutes}
                        onChange={(e) => setDurationMinutes(Number(e.target.value))}
                        className="w-full h-11 px-3 text-sm rounded-xl bg-stone-50 border border-stone-300 text-stone-900 focus:outline-none focus:ring-2 focus:ring-[#8F2635]"
                      >
                        <option value={60}>60 phút (1 giờ)</option>
                        <option value={90}>90 phút (1.5 giờ — Tiêu chuẩn)</option>
                        <option value={120}>120 phút (2 giờ)</option>
                        <option value={150}>150 phút (2.5 giờ)</option>
                        <option value={180}>180 phút (3 giờ)</option>
                        <option value={240}>240 phút (4 giờ — Tiệc đoàn)</option>
                      </select>
                    </div>
                  </div>

                  <div>
                    <label className="block text-[11px] font-medium text-stone-500 mb-1.5">
                      Hoặc chọn nhanh khung giờ phổ biến:
                    </label>
                    <div className="grid grid-cols-3 sm:grid-cols-6 gap-2">
                      {timeSlots.map((slot) => {
                        const disabled = isSlotDisabled(slot);
                        return (
                          <button
                            key={slot}
                            type="button"
                            disabled={disabled}
                            onClick={() => setTime(slot)}
                            className={`py-2 px-2 rounded-xl text-xs font-semibold border transition-all disabled:opacity-40 disabled:cursor-not-allowed ${
                              time === slot
                                ? 'bg-[#8F2635] text-white border-[#8F2635] shadow-sm'
                                : 'bg-stone-50 text-stone-700 border-stone-200 hover:border-amber-300'
                            }`}
                          >
                            {slot}
                          </button>
                        );
                      })}
                    </div>
                  </div>
                </div>
              </div>

              {/* Section 2: Số khách */}
              <div className="pt-6 border-t border-stone-100">
                <div className="flex items-center justify-between mb-4">
                  <h3 className="text-lg font-bold text-stone-900 flex items-center gap-2">
                    <Users className="w-5 h-5 text-[#8F2635]" />
                    2. Số Lượng Khách Đến
                  </h3>
                  {checkingCapacity && (
                    <span className="text-xs text-amber-600 flex items-center gap-1">
                      <RefreshCw className="w-3.5 h-3.5 animate-spin" /> Đang tính toán sức chứa...
                    </span>
                  )}
                </div>

                <div className="flex flex-wrap items-center gap-2 mb-3">
                  {[2, 3, 4, 6, 8, 10, 12, 14, 16, 20].map((num) => (
                    <button
                      key={num}
                      type="button"
                      onClick={() => setGuestCount(num)}
                      className={`h-11 px-4 rounded-xl text-sm font-semibold border transition-all ${
                        guestCount === num
                          ? 'bg-[#8F2635] text-white border-[#8F2635] shadow-sm'
                          : 'bg-stone-50 text-stone-700 border-stone-200 hover:border-amber-300'
                      }`}
                    >
                      {num} khách
                    </button>
                  ))}
                </div>
              </div>

              {/* Section 3: Phương án Bàn Thông Minh (Smart Capacity Options) */}
              <div className="pt-6 border-t border-stone-100">
                <h3 className="text-lg font-bold text-stone-900 mb-2 flex items-center gap-2">
                  <Layers className="w-5 h-5 text-[#8F2635]" />
                  3. Phương Án Bố Trí Bàn Phù Hợp
                </h3>
                <p className="text-xs text-stone-500 mb-3">
                  Dựa trên số lượng {guestCount} khách và khung giờ {time} ngày {date}:
                </p>

                {/* Day & Capacity Summary Banner */}
                {capacityResult?.dayStats && (
                  <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5 mb-4 p-3.5 bg-amber-50/60 rounded-2xl border border-amber-200/80 text-xs shadow-2xs">
                    <div>
                      <span className="text-[10px] text-stone-500 uppercase tracking-wider block font-semibold">Ngày Đặt Bàn</span>
                      <strong className="text-stone-900 font-bold">{new Date(date).toLocaleDateString('vi-VN')}</strong>
                    </div>
                    <div>
                      <span className="text-[10px] text-stone-500 uppercase tracking-wider block font-semibold">Lượt Đặt Trước Trong Ngày</span>
                      <strong className="text-amber-800 font-extrabold">{capacityResult.dayStats.dayReservationsCount} lượt đã xác nhận</strong>
                    </div>
                    <div>
                      <span className="text-[10px] text-stone-500 uppercase tracking-wider block font-semibold">Bàn Khả Dụng Khung Giờ</span>
                      <strong className="text-emerald-700 font-extrabold">{capacityResult.dayStats.availableTablesInSlot} / {capacityResult.dayStats.totalTables} bàn</strong>
                    </div>
                    <div>
                      <span className="text-[10px] text-stone-500 uppercase tracking-wider block font-semibold">Khung Giờ Dự Kiến</span>
                      <strong className="text-[#8F2635] font-bold">{capacityResult.dayStats.timeSlot}</strong>
                    </div>
                  </div>
                )}

                {/* Case Plan A: Bàn đơn tối ưu */}
                {capacityResult?.singleTableOptions?.length > 0 && (
                  <div className="mb-4">
                    <div className="flex items-center gap-2 text-xs font-bold text-emerald-700 bg-emerald-50 px-3 py-1.5 rounded-lg border border-emerald-200 mb-3">
                      <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
                      <span>Phương án A: Có {capacityResult.singleTableOptions.length} bàn đơn đáp ứng đủ sức chứa</span>
                    </div>

                    <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 gap-3">
                      {capacityResult.singleTableOptions.map((tbl: any) => {
                        const isSelected = selectedSingleTableId === tbl.tableId;
                        const img = getTableImage(tbl.code, tbl.areaName, tbl.capacity);
                        return (
                          <div
                            key={tbl.tableId}
                            onClick={() => {
                              setSelectedSingleTableId(tbl.tableId);
                              setSelectedMergedClusterKey(null);
                            }}
                            className={`p-3.5 rounded-2xl border cursor-pointer transition-all flex flex-col justify-between ${
                              isSelected
                                ? 'bg-amber-50/80 border-[#8F2635] shadow-sm ring-1 ring-[#8F2635]'
                                : 'bg-stone-50 hover:bg-white border-stone-200'
                            }`}
                          >
                            <div className="flex items-center gap-3 mb-2">
                              <img
                                src={img}
                                alt={tbl.code}
                                className="w-12 h-12 rounded-xl object-cover shrink-0 border border-stone-200"
                              />
                              <div className="min-w-0">
                                <div className="flex items-center gap-1 font-mono font-bold text-sm text-stone-900">
                                  <span>Bàn {tbl.code}</span>
                                  {tbl.capacity >= 8 && <Crown className="w-3.5 h-3.5 text-amber-600" />}
                                </div>
                                <div className="text-xs text-stone-600 truncate">{tbl.areaName}</div>
                                <div className="text-[11px] font-semibold text-emerald-700">
                                  Sức chứa: {tbl.capacity} chỗ
                                </div>
                              </div>
                            </div>
                            {tbl.reason && (
                              <p className="text-[11px] text-stone-600 bg-white/80 p-2 rounded-xl border border-stone-200/60 leading-tight flex items-start gap-1.5">
                                <Info className="w-3.5 h-3.5 text-[#8F2635] shrink-0 mt-0.5" />
                                <span>{tbl.reason}</span>
                              </p>
                            )}
                          </div>
                        );
                      })}
                    </div>
                  </div>
                )}

                {/* Case Plan B: Ghép nhiều bàn liền kề */}
                {capacityResult?.mergedTableOptions?.length > 0 && (
                  <div className="mb-4">
                    <div className="flex items-center gap-2 text-xs font-bold text-amber-800 bg-amber-50 px-3 py-1.5 rounded-lg border border-amber-200 mb-3">
                      <LinkIcon className="w-4 h-4 text-amber-700 shrink-0" />
                      <span>Phương án B: Đề xuất ghép bàn liền kề</span>
                    </div>

                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                      {capacityResult.mergedTableOptions.map((merged: any) => {
                        const isSelected = selectedMergedClusterKey === merged.clusterKey;
                        return (
                          <div
                            key={merged.clusterKey}
                            onClick={() => {
                              setSelectedMergedClusterKey(merged.clusterKey);
                              setSelectedSingleTableId(null);
                            }}
                            className={`p-3.5 rounded-2xl border cursor-pointer transition-all flex flex-col justify-between ${
                              isSelected
                                ? 'bg-amber-50/80 border-[#8F2635] shadow-sm ring-1 ring-[#8F2635]'
                                : 'bg-stone-50 hover:bg-white border-stone-200'
                            }`}
                          >
                            <div>
                              <div className="flex items-center justify-between mb-1.5">
                                <span className="font-mono font-extrabold text-sm text-[#8F2635] flex items-center gap-1.5">
                                  <LinkIcon className="w-3.5 h-3.5" />
                                  {merged.tableCodes.join(' + ')}
                                </span>
                                <span className="text-xs font-bold text-emerald-700 bg-emerald-100 px-2 py-0.5 rounded-full">
                                  Tổng {merged.totalCapacity} chỗ
                                </span>
                              </div>
                              <div className="text-xs text-stone-700 mb-1">{merged.description}</div>
                              <div className="text-[11px] text-stone-500 mb-2">{merged.areaName} • Bàn liền kề thuận tiện di chuyển</div>
                            </div>
                            {merged.reason && (
                              <p className="text-[11px] text-stone-600 bg-white/80 p-2 rounded-xl border border-stone-200/60 leading-tight flex items-start gap-1.5">
                                <Info className="w-3.5 h-3.5 text-amber-700 shrink-0 mt-0.5" />
                                <span>{merged.reason}</span>
                              </p>
                            )}
                          </div>
                        );
                      })}
                    </div>
                  </div>
                )}

                {/* Case Plan C: Không đủ sức chứa */}
                {capacityResult?.planType === 'C' && (
                  <div className="p-5 rounded-2xl bg-rose-50 border border-rose-200 text-rose-800 mb-4">
                    <div className="flex items-start gap-3 mb-3">
                      <AlertCircle className="w-5 h-5 text-rose-600 shrink-0 mt-0.5" />
                      <div>
                        <strong className="block text-sm font-bold text-rose-900 mb-1">
                          Chưa Có Bàn Phù Hợp Cho {guestCount} Khách Vào Khung Giờ {time}
                        </strong>
                        <p className="text-xs text-rose-700 leading-relaxed">
                          Hiện tại các bàn và cụm bàn phù hợp đã kín chỗ hoặc đang trong thời gian phục vụ khách trước. Quý khách vui lòng chọn các khung giờ hoặc khu vực gợi ý dưới đây:
                        </p>
                      </div>
                    </div>

                    {capacityResult.alternatives && (
                      <div className="mt-3 pt-3 border-t border-rose-200/60">
                        <span className="text-xs font-bold text-rose-900 block mb-2">
                          Gợi ý khung giờ khác còn trống hôm nay:
                        </span>
                        <div className="flex flex-wrap gap-2">
                          {capacityResult.alternatives.suggestedTimes.map((altTime: string) => (
                            <button
                              key={altTime}
                              type="button"
                              onClick={() => setTime(altTime)}
                              className="px-3 py-1.5 text-xs font-semibold bg-white hover:bg-rose-100 text-rose-800 rounded-lg border border-rose-300 transition-all shadow-xs inline-flex items-center gap-1.5 cursor-pointer"
                            >
                              <Clock className="w-3.5 h-3.5 text-rose-700" />
                              <span>Đổi sang {altTime}</span>
                            </button>
                          ))}
                        </div>
                      </div>
                    )}
                  </div>
                )}

                {/* Case Plan D: Đoàn tiệc lớn 15-20+ người */}
                {guestCount >= 15 && (
                  <div className="p-4 rounded-2xl bg-purple-50 border border-purple-200 text-purple-900 text-xs mb-4 flex items-start gap-3">
                    <Sparkles className="w-5 h-5 text-purple-600 shrink-0 mt-0.5" />
                    <div>
                      <strong className="block text-sm font-bold text-purple-950 mb-1">
                        Dịch Vụ Tiệc Đoàn & Sự Kiện Hương Việt ({guestCount} Khách)
                      </strong>
                      <span>
                        Với quy mô từ 15 người trở lên, Hương Việt hỗ trợ setup menu tiệc theo yêu cầu, dàn âm thanh và phòng tiệc riêng tư. Yêu cầu của bạn sẽ được tiếp nhận và nhân viên chăm sóc khách hàng sẽ liên hệ xác nhận chi tiết.
                      </span>
                    </div>
                  </div>
                )}
              </div>

              {/* Section 4: Chọn Món Ăn Đặt Trước (Chỉ mở cho tài khoản đã đăng nhập; khách vãng lai chỉ đặt bàn) */}
              <div className="pt-6 border-t border-stone-100">
                <div className="flex flex-wrap items-center justify-between gap-2 mb-3">
                  <h3 className="text-lg font-bold text-stone-900 flex items-center gap-2">
                    <UtensilsCrossed className="w-5 h-5 text-[#8F2635]" />
                    {isAuthenticated
                      ? '4. Chọn Món Ăn Đặt Trước (Tùy Chọn)'
                      : '4. Gọi Món Tại Bàn (Không áp dụng đặt món trước)'}
                  </h3>
                  {isAuthenticated && (
                    <button
                      type="button"
                      onClick={() => setShowDishPicker(!showDishPicker)}
                      className="text-xs font-bold text-[#8F2635] hover:underline flex items-center gap-1 cursor-pointer"
                    >
                      <span>{showDishPicker ? 'Thu gọn thực đơn' : '+ Chọn thêm món từ thực đơn'}</span>
                    </button>
                  )}
                </div>

                {!isAuthenticated ? (
                  <div className="mb-4 p-4 rounded-2xl bg-amber-50/70 border border-amber-200 text-amber-900 text-xs flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                    <div className="space-y-1">
                      <strong className="block text-sm font-bold text-amber-950">
                        Khách vãng lai chỉ thực hiện đặt bàn giữ chỗ, không gọi món trước
                      </strong>
                      <p className="text-amber-800">
                        Khi đến nhà hàng và được lễ tân mở bàn, quý khách quét mã QR tại bàn hoặc nhờ nhân viên phục vụ hỗ trợ gọi món trực tiếp.
                      </p>
                    </div>
                    <Link
                      to="/login?redirect=/reservation"
                      className="px-4 py-2 rounded-xl bg-white border border-amber-300 hover:border-[#8F2635] text-[#8F2635] font-semibold shrink-0 text-center transition-colors"
                    >
                      Đăng nhập thành viên
                    </Link>
                  </div>
                ) : (
                  <>
                    <p className="text-xs text-stone-500 mb-4">
                      Quý khách có thể chọn trước các món đặc sắc để bếp trưởng chuẩn bị nguyên liệu tươi ngon nhất và phục vụ nhanh chóng ngay khi quý khách tới.
                    </p>

                    {/* Danh sách món đã chọn */}
                    {selectedDishes.length > 0 ? (
                      <div className="mb-4 space-y-2 bg-stone-50 p-4 rounded-2xl border border-stone-200/80">
                        <div className="flex items-center justify-between text-xs font-bold text-stone-700 pb-2 border-b border-stone-200">
                          <span>Món Đã Chọn ({selectedDishes.length})</span>
                          <span className="text-[#8F2635]">
                            Tạm tính: {selectedDishes.reduce((acc, d) => acc + d.price * d.quantity, 0).toLocaleString('vi-VN')} đ
                          </span>
                        </div>

                        <div className="space-y-2 pt-1">
                          {selectedDishes.map((dish) => (
                            <div
                              key={dish.code}
                              className="flex items-center justify-between gap-3 p-2 bg-white rounded-xl text-xs border border-stone-200/60"
                            >
                              <div className="min-w-0 flex-1">
                                <span className="font-bold text-stone-900 block truncate">{dish.name}</span>
                                <span className="text-red-600 font-semibold">{dish.price.toLocaleString('vi-VN')} đ</span>
                              </div>

                              <div className="flex items-center gap-2 shrink-0">
                                <button
                                  type="button"
                                  onClick={() => {
                                    setSelectedDishes((prev) =>
                                      prev
                                        .map((d) => (d.code === dish.code ? { ...d, quantity: d.quantity - 1 } : d))
                                        .filter((d) => d.quantity > 0)
                                    );
                                  }}
                                  className="w-6 h-6 rounded-md bg-stone-100 hover:bg-stone-200 text-stone-700 flex items-center justify-center font-bold"
                                >
                                  <Minus className="w-3 h-3" />
                                </button>
                                <span className="w-5 text-center font-bold text-stone-900">{dish.quantity}</span>
                                <button
                                  type="button"
                                  onClick={() => {
                                    setSelectedDishes((prev) =>
                                      prev.map((d) => (d.code === dish.code ? { ...d, quantity: d.quantity + 1 } : d))
                                    );
                                  }}
                                  className="w-6 h-6 rounded-md bg-stone-100 hover:bg-stone-200 text-stone-700 flex items-center justify-center font-bold"
                                >
                                  <Plus className="w-3 h-3" />
                                </button>
                                <button
                                  type="button"
                                  onClick={() => {
                                    setSelectedDishes((prev) => prev.filter((d) => d.code !== dish.code));
                                  }}
                                  className="p-1 text-stone-400 hover:text-red-600 ml-1"
                                  title="Xóa món"
                                >
                                  <Trash2 className="w-3.5 h-3.5" />
                                </button>
                              </div>
                            </div>
                          ))}
                        </div>
                      </div>
                    ) : (
                      <div className="mb-4 p-3 bg-stone-50 rounded-xl text-xs text-stone-500 border border-stone-200/60 text-center">
                        Chưa có món nào được chọn. Quý khách có thể chọn món trước hoặc để trống và gọi món trực tiếp tại bàn.
                      </div>
                    )}

                    {/* Modal / Panel chọn món */}
                    {showDishPicker && (
                      <div className="mb-6 p-4 rounded-2xl bg-amber-50/50 border border-amber-200/80">
                        <div className="relative mb-3">
                          <Search className="w-4 h-4 text-stone-400 absolute left-3 top-3" />
                          <input
                            type="text"
                            placeholder="Tìm món ngon Hương Việt (lẩu, cá bống, bò wagyu, gà đồi...)..."
                            value={dishSearch}
                            onChange={(e) => setDishSearch(e.target.value)}
                            className="w-full h-10 pl-9 pr-3 rounded-xl bg-white border border-stone-200 text-xs text-stone-900 focus:outline-none focus:ring-2 focus:ring-[#8F2635]"
                          />
                        </div>

                        <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 max-h-60 overflow-y-auto pr-1">
                          {availableDishes.filter((d) => {
                            if (!dishSearch.trim()) return true;
                            const q = dishSearch.toLowerCase();
                            return d.name.toLowerCase().includes(q) || d.code.toLowerCase().includes(q);
                          })
                            .slice(0, 12)
                            .map((dish) => {
                              const isPicked = selectedDishes.some((d) => d.code === dish.code);
                              return (
                                <div
                                  key={dish.code}
                                  className="flex items-center justify-between gap-2 p-2 bg-white rounded-xl border border-stone-200/70 text-xs hover:border-[#8F2635] transition-colors"
                                >
                                  <div className="min-w-0 flex-1">
                                    <span className="font-semibold text-stone-900 block truncate">{dish.name}</span>
                                    <span className="text-[#8F2635] font-bold">{dish.price.toLocaleString('vi-VN')} đ</span>
                                  </div>

                                  <button
                                    type="button"
                                    onClick={() => {
                                      setSelectedDishes((prev) => {
                                        const idx = prev.findIndex((d) => d.code === dish.code);
                                        if (idx >= 0) {
                                          const next = [...prev];
                                          next[idx].quantity += 1;
                                          return next;
                                        }
                                        return [
                                          ...prev,
                                          { code: dish.code, name: dish.name, price: dish.price, quantity: 1 },
                                        ];
                                      });
                                    }}
                                    className={`px-2.5 py-1 rounded-lg font-bold text-[11px] transition-all flex items-center gap-1 ${
                                      isPicked
                                        ? 'bg-amber-600 text-white shadow-xs'
                                        : 'bg-stone-100 hover:bg-[#8F2635] text-stone-700 hover:text-white'
                                    }`}
                                  >
                                    <Plus className="w-3 h-3" />
                                    <span>{isPicked ? 'Thêm' : 'Chọn'}</span>
                                  </button>
                                </div>
                              );
                            })}
                        </div>
                      </div>
                    )}
                  </>
                )}
              </div>

              {/* Section 5: Thông tin liên hệ */}
              <div className="pt-6 border-t border-stone-100">
                <h3 className="text-lg font-bold text-stone-900 mb-4 flex items-center gap-2">
                  <CalendarCheck className="w-5 h-5 text-[#8F2635]" />
                  5. Thông Tin Liên Hệ Khách Hàng
                </h3>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 mb-4">
                  <div>
                    <label className="block text-xs font-semibold text-stone-700 mb-1.5">
                      Họ và Tên Quý Khách *
                    </label>
                    <input
                      type="text"
                      required
                      placeholder="VD: Nguyễn Văn Anh"
                      value={guestName}
                      onChange={(e) => setGuestName(e.target.value)}
                      className="w-full h-11 px-3 text-sm rounded-xl bg-stone-50 border border-stone-300 text-stone-900 focus:outline-none focus:ring-2 focus:ring-[#8F2635]"
                    />
                  </div>

                  <div>
                    <label className="block text-xs font-semibold text-stone-700 mb-1.5">
                      Số Điện Thoại (Nhận mã xác nhận) *
                    </label>
                    <input
                      type="tel"
                      required
                      placeholder="VD: 0901234567"
                      value={guestPhone}
                      onChange={(e) => setGuestPhone(e.target.value)}
                      className="w-full h-11 px-3 text-sm rounded-xl bg-stone-50 border border-stone-300 text-stone-900 focus:outline-none focus:ring-2 focus:ring-[#8F2635]"
                    />
                  </div>
                </div>

                <div className="mb-4">
                  <label className="block text-xs font-semibold text-stone-700 mb-1.5">
                    Email (Không bắt buộc)
                  </label>
                  <input
                    type="email"
                    placeholder="VD: email@gmail.com"
                    value={guestEmail}
                    onChange={(e) => setGuestEmail(e.target.value)}
                    className="w-full h-11 px-3 text-sm rounded-xl bg-stone-50 border border-stone-300 text-stone-900 focus:outline-none focus:ring-2 focus:ring-[#8F2635]"
                  />
                </div>

                <div>
                  <label className="block text-xs font-semibold text-stone-700 mb-1.5">
                    Yêu Cầu Đặc Biệt (Tiệc sinh nhật, kỷ niệm, ghế trẻ em...)
                  </label>
                  <textarea
                    rows={2}
                    placeholder="VD: Chúng tôi cần 1 ghế trẻ em và bàn gần cửa sổ..."
                    value={specialRequests}
                    onChange={(e) => setSpecialRequests(e.target.value)}
                    className="w-full p-3 text-sm rounded-xl bg-stone-50 border border-stone-300 text-stone-900 focus:outline-none focus:ring-2 focus:ring-[#8F2635]"
                  />
                </div>
              </div>

              {/* Deposit Notice for Large Groups */}
              {requiresDeposit && (
                <div className="p-4 rounded-xl bg-amber-50 border border-amber-200 text-amber-900 text-xs flex items-start gap-3">
                  <ShieldAlert className="w-4 h-4 text-amber-700 shrink-0 mt-0.5" />
                  <div>
                    <strong className="block font-bold mb-0.5">
                      Chính sách đặt cọc đoàn từ {effectiveGuestThreshold} khách:{' '}
                      {depositAmount.toLocaleString('vi-VN')} đ
                    </strong>
                    <span>
                      Đơn đặt bàn sẽ giữ chỗ tạm thời ở trạng thái <strong>Chờ xác nhận (PENDING)</strong> trong{' '}
                      <strong>{effectiveDepositHoldMin} phút</strong> và chuyển sang <strong>Đã xác nhận</strong> ngay sau khi thu ngân/lễ tân xác nhận khoản cọc hợp lệ.
                    </span>
                  </div>
                </div>
              )}

              {/* Submit Button */}
              <div className="pt-4">
                <button
                  type="submit"
                  disabled={loading || (capacityResult?.planType === 'C' && guestCount < 15)}
                  className="w-full h-12 rounded-xl bg-[#8F2635] hover:bg-[#70202D] text-white font-semibold text-base shadow-sm transition-colors flex items-center justify-center gap-2 disabled:opacity-60 cursor-pointer disabled:cursor-not-allowed"
                >
                  {loading ? 'Hệ Thống Đang Xử Lý & Khóa Chỗ...' : (
                    guestCount >= 15
                      ? 'Gửi Yêu Cầu Đặt Tiệc Đoàn Lớn'
                      : 'Hoàn Tất Đặt Bàn Ngay'
                  )}
                  {!loading && <ArrowRight className="w-5 h-5" />}
                </button>
              </div>
            </form>
          </div>
        )}
      </div>
    </div>
  );
};
