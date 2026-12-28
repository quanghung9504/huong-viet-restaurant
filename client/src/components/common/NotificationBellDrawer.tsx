import React, { useState, useEffect, useCallback, useRef } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  Bell,
  CalendarCheck,
  ChefHat,
  CreditCard,
  Boxes,
  CheckCheck,
  ExternalLink,
  UtensilsCrossed,
  X,
} from 'lucide-react';
import { api } from '../../services/api';
import { getSocket } from '../../services/socket';
import { useAuth } from '../../context/AuthContext';

export interface NotificationItem {
  id: string;
  userId?: string | null;
  type: string;
  title: string;
  message: string;
  isRead: boolean;
  link?: string | null;
  createdAt: string;
}

const TYPE_FILTERS = [
  { id: 'ALL', label: 'Tất cả' },
  { id: 'RESERVATION', label: 'Đặt bàn' },
  { id: 'ORDER', label: 'Đơn hàng' },
  { id: 'KITCHEN', label: 'Bếp' },
  { id: 'PAYMENT', label: 'Thanh toán' },
  { id: 'INVENTORY', label: 'Kho' },
];

export function formatRelativeTimeVi(dateInput: string): string {
  const ms = new Date(dateInput).getTime();
  if (Number.isNaN(ms)) return '';
  const diffSec = Math.max(0, Math.floor((Date.now() - ms) / 1000));
  if (diffSec < 60) return 'Vừa xong';
  const diffMin = Math.floor(diffSec / 60);
  if (diffMin < 60) return `${diffMin} phút trước`;
  const diffHr = Math.floor(diffMin / 60);
  if (diffHr < 24) return `${diffHr} giờ trước`;
  return new Date(ms).toLocaleDateString('vi-VN', {
    day: '2-digit',
    month: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
  });
}

export function getNotificationIcon(type: string) {
  switch (type) {
    case 'RESERVATION':
      return { Icon: CalendarCheck, bg: 'bg-amber-50 text-amber-700' };
    case 'ORDER':
      return { Icon: UtensilsCrossed, bg: 'bg-blue-50 text-blue-700' };
    case 'KITCHEN':
      return { Icon: ChefHat, bg: 'bg-orange-50 text-orange-700' };
    case 'PAYMENT':
      return { Icon: CreditCard, bg: 'bg-emerald-50 text-emerald-700' };
    case 'INVENTORY':
      return { Icon: Boxes, bg: 'bg-red-50 text-red-700' };
    default:
      return { Icon: Bell, bg: 'bg-stone-100 text-[#263B35]' };
  }
}

export const NotificationBellDrawer: React.FC = () => {
  const { isAuthenticated, user } = useAuth();
  const navigate = useNavigate();

  const [open, setOpen] = useState(false);
  const [items, setItems] = useState<NotificationItem[]>([]);
  const [unreadCount, setUnreadCount] = useState(0);
  const [typeFilter, setTypeFilter] = useState('ALL');
  const [unreadOnly, setUnreadOnly] = useState(false);
  const [page, setPage] = useState(1);
  const [totalPages, setTotalPages] = useState(1);
  const [loading, setLoading] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');
  const containerRef = useRef<HTMLDivElement>(null);

  const fetchNotifications = useCallback(
    async (nextPage = 1, append = false) => {
      if (!isAuthenticated) return;
      try {
        setLoading(true);
        setErrorMsg('');
        const res = await api.getNotifications({
          page: nextPage,
          limit: 10,
          type: typeFilter,
          unreadOnly,
        });
        setUnreadCount(res.unreadCount || 0);
        setPage(res.page || 1);
        setTotalPages(res.totalPages || 1);
        setItems((prev) => (append ? [...prev, ...(res.items || [])] : res.items || []));
      } catch (err: any) {
        setErrorMsg(err?.message || 'Không thể tải danh sách thông báo');
      } finally {
        setLoading(false);
      }
    },
    [isAuthenticated, typeFilter, unreadOnly]
  );

  useEffect(() => {
    if (!isAuthenticated || !user?.id) {
      setItems([]);
      setUnreadCount(0);
      return;
    }
    fetchNotifications(1, false);
  }, [isAuthenticated, user?.id, fetchNotifications]);

  // Listen realtime Socket.IO room_user_<id> notifications
  useEffect(() => {
    if (!isAuthenticated || !user?.id) return;
    const socket = getSocket();
    socket.emit('join:room', `room_user_${user.id}`);

    const handleNew = (incoming: NotificationItem) => {
      if (!incoming || !incoming.id) return;
      setUnreadCount((c) => c + (incoming.isRead ? 0 : 1));
      setItems((prev) => {
        if (prev.some((n) => n.id === incoming.id)) return prev;
        if (typeFilter !== 'ALL' && incoming.type !== typeFilter) return prev;
        return [incoming, ...prev];
      });
    };

    socket.on('notification:new', handleNew);
    return () => {
      socket.off('notification:new', handleNew);
    };
  }, [isAuthenticated, user?.id, typeFilter]);

  useEffect(() => {
    if (!open) return;
    const onOutside = (e: MouseEvent) => {
      if (containerRef.current && !containerRef.current.contains(e.target as Node)) {
        setOpen(false);
      }
    };
    document.addEventListener('mousedown', onOutside);
    return () => document.removeEventListener('mousedown', onOutside);
  }, [open]);

  const handleMarkRead = async (item: NotificationItem) => {
    if (!item.isRead) {
      try {
        await api.markNotificationRead(item.id);
        setItems((prev) => prev.map((n) => (n.id === item.id ? { ...n, isRead: true } : n)));
        setUnreadCount((c) => Math.max(0, c - 1));
      } catch {
        // Keep navigation responsive
      }
    }
    setOpen(false);
    if (item.link) {
      navigate(item.link);
    }
  };

  const handleMarkAllRead = async () => {
    try {
      await api.markAllNotificationsRead();
      setItems((prev) => prev.map((n) => ({ ...n, isRead: true })));
      setUnreadCount(0);
    } catch (err: any) {
      setErrorMsg(err?.message || 'Không thể đánh dấu tất cả đã đọc');
    }
  };

  return (
    <div ref={containerRef} className="relative">
      <button
        type="button"
        onClick={() => setOpen((prev) => !prev)}
        className="w-9 h-9 flex items-center justify-center rounded-md text-[#292929] hover:bg-[#F5F5F5] border border-[#E5E7EB] transition-colors relative"
        title="Trung tâm thông báo"
        aria-label="Trung tâm thông báo"
      >
        <Bell className="w-[18px] h-[18px] text-[#263238]" />
        {isAuthenticated && unreadCount > 0 && (
          <span className="min-w-[18px] h-[18px] px-1 rounded-full bg-[#8F2635] text-white text-[10px] font-bold flex items-center justify-center absolute -top-1 -right-1">
            {unreadCount > 99 ? '99+' : unreadCount}
          </span>
        )}
      </button>

      {open && (
        <div className="animate-modal-pop absolute right-0 mt-2 w-[calc(100vw-1.5rem)] sm:w-[400px] bg-white rounded-xl border border-[#E5E7EB] shadow-xl z-50 overflow-hidden">
          {/* Header */}
          <div className="px-4 py-3 border-b border-[#E5E7EB] flex items-center justify-between gap-2 bg-[#FFFFFF]">
            <div className="flex items-center gap-2">
              <span className="text-sm font-semibold text-[#263238]">Trung tâm thông báo</span>
              {unreadCount > 0 && (
                <span className="px-2 py-0.5 rounded-full bg-[#8F2635]/10 text-[#8F2635] text-[11px] font-semibold">
                  {unreadCount} chưa đọc
                </span>
              )}
            </div>
            <div className="flex items-center gap-2">
              {isAuthenticated && unreadCount > 0 && (
                <button
                  type="button"
                  onClick={handleMarkAllRead}
                  className="text-xs font-medium text-[#263B35] hover:text-[#8F2635] inline-flex items-center gap-1"
                  title="Đánh dấu tất cả đã đọc"
                >
                  <CheckCheck className="w-3.5 h-3.5" />
                  <span>Đọc tất cả</span>
                </button>
              )}
              <button
                type="button"
                onClick={() => setOpen(false)}
                className="p-1 rounded text-[#6B7280] hover:text-[#263238]"
                aria-label="Đóng"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
          </div>

          {!isAuthenticated ? (
            <div className="p-6 text-center text-xs text-[#6B7280]">
              Vui lòng đăng nhập để nhận thông báo realtime theo vai trò và chi nhánh của bạn.
            </div>
          ) : (
            <>
              {/* Filter Bar */}
              <div className="px-3 py-2 border-b border-[#E5E7EB] bg-[#F7F7F7] space-y-2">
                <div className="flex items-center gap-1 overflow-x-auto pb-0.5">
                  {TYPE_FILTERS.map((f) => (
                    <button
                      key={f.id}
                      type="button"
                      onClick={() => setTypeFilter(f.id)}
                      className={`px-2.5 py-1 rounded text-[11px] font-medium whitespace-nowrap transition-colors ${
                        typeFilter === f.id
                          ? 'bg-[#263B35] text-white'
                          : 'bg-white text-[#6B7280] border border-[#E5E7EB] hover:text-[#263238]'
                      }`}
                    >
                      {f.label}
                    </button>
                  ))}
                </div>
                <label className="inline-flex items-center gap-1.5 text-[11px] text-[#6B7280] cursor-pointer">
                  <input
                    type="checkbox"
                    checked={unreadOnly}
                    onChange={(e) => setUnreadOnly(e.target.checked)}
                    className="rounded border-[#E5E7EB] text-[#8F2635] focus:ring-[#8F2635]"
                  />
                  <span>Chỉ hiển thị thông báo chưa đọc</span>
                </label>
              </div>

              {/* List */}
              <div className="max-h-96 overflow-y-auto divide-y divide-[#E5E7EB]">
                {errorMsg ? (
                  <div className="p-4 text-center text-xs text-red-600">{errorMsg}</div>
                ) : loading && items.length === 0 ? (
                  <div className="p-5 text-center text-xs text-[#6B7280]">Đang tải thông báo...</div>
                ) : items.length === 0 ? (
                  <div className="p-6 text-center text-xs text-[#6B7280]">
                    Không có thông báo nào phù hợp bộ lọc hiện tại.
                  </div>
                ) : (
                  items.map((item) => {
                    const { Icon, bg } = getNotificationIcon(item.type);
                    return (
                      <button
                        key={item.id}
                        type="button"
                        onClick={() => handleMarkRead(item)}
                        className={`w-full text-left px-4 py-3 flex items-start gap-3 hover:bg-[#F7F7F7] transition-colors ${
                          !item.isRead ? 'bg-[#8F2635]/[0.03]' : 'bg-white'
                        }`}
                      >
                        <div
                          className={`w-8 h-8 rounded-lg flex items-center justify-center shrink-0 mt-0.5 ${bg}`}
                        >
                          <Icon className="w-4 h-4" />
                        </div>
                        <div className="min-w-0 flex-1">
                          <div className="flex items-start justify-between gap-2">
                            <p
                              className={`text-xs leading-snug ${
                                !item.isRead
                                  ? 'font-semibold text-[#263238]'
                                  : 'font-medium text-[#6B7280]'
                              }`}
                            >
                              {item.title}
                            </p>
                            {!item.isRead && (
                              <span className="w-2 h-2 rounded-full bg-[#8F2635] shrink-0 mt-1" />
                            )}
                          </div>
                          <p className="text-xs text-[#6B7280] mt-0.5 line-clamp-2">{item.message}</p>
                          <span className="text-[11px] text-[#6B7280] mt-1 block">
                            {formatRelativeTimeVi(item.createdAt)}
                          </span>
                        </div>
                      </button>
                    );
                  })
                )}
              </div>

              {/* Footer */}
              <div className="px-4 py-2.5 border-t border-[#E5E7EB] bg-[#F7F7F7] flex items-center justify-between text-xs">
                {page < totalPages ? (
                  <button
                    type="button"
                    disabled={loading}
                    onClick={() => fetchNotifications(page + 1, true)}
                    className="font-medium text-[#263B35] hover:underline disabled:opacity-50"
                  >
                    {loading ? 'Đang tải...' : 'Tải thêm'}
                  </button>
                ) : (
                  <span className="text-[11px] text-[#6B7280]">Đã hiển thị mới nhất</span>
                )}
                <button
                  type="button"
                  onClick={() => {
                    setOpen(false);
                    navigate('/notifications');
                  }}
                  className="font-semibold text-[#8F2635] hover:underline inline-flex items-center gap-1"
                >
                  <span>Xem tất cả</span>
                  <ExternalLink className="w-3 h-3" />
                </button>
              </div>
            </>
          )}
        </div>
      )}
    </div>
  );
};
