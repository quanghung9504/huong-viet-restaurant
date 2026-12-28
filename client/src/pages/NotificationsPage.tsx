import React, { useState, useEffect, useCallback } from 'react';
import { useNavigate } from 'react-router-dom';
import { Bell, CheckCheck } from 'lucide-react';
import { api } from '../services/api';
import { PageHeader } from '../components/common/PageHeader';
import { Pagination } from '../components/common/Pagination';
import { EmptyState } from '../components/common/EmptyState';
import { ErrorState } from '../components/common/ErrorState';
import { LoadingSkeleton } from '../components/common/LoadingSkeleton';
import {
  NotificationItem,
  formatRelativeTimeVi,
  getNotificationIcon,
} from '../components/common/NotificationBellDrawer';
import { useDocumentTitle } from '../hooks/useDocumentTitle';
import { SYSTEM_SHORT_NAME } from '../utils/pageTitle';

const FILTERS = [
  { id: 'ALL', label: 'Tất cả' },
  { id: 'RESERVATION', label: 'Đặt bàn' },
  { id: 'ORDER', label: 'Đơn hàng' },
  { id: 'KITCHEN', label: 'Bếp KDS' },
  { id: 'PAYMENT', label: 'Thanh toán' },
  { id: 'INVENTORY', label: 'Kho hàng' },
];

export const NotificationsPage: React.FC = () => {
  useDocumentTitle(`Trung tâm thông báo | ${SYSTEM_SHORT_NAME}`);
  const navigate = useNavigate();

  const [items, setItems] = useState<NotificationItem[]>([]);
  const [unreadCount, setUnreadCount] = useState(0);
  const [total, setTotal] = useState(0);
  const [page, setPage] = useState(1);
  const [totalPages, setTotalPages] = useState(1);
  const [typeFilter, setTypeFilter] = useState('ALL');
  const [unreadOnly, setUnreadOnly] = useState(false);
  const [loading, setLoading] = useState(true);
  const [errorMsg, setErrorMsg] = useState('');

  const loadData = useCallback(async () => {
    try {
      setLoading(true);
      setErrorMsg('');
      const res = await api.getNotifications({
        page,
        limit: 15,
        type: typeFilter,
        unreadOnly,
      });
      setItems(res.items || []);
      setUnreadCount(res.unreadCount || 0);
      setTotal(res.total || 0);
      setTotalPages(res.totalPages || 1);
    } catch (err: any) {
      setErrorMsg(err?.message || 'Không thể tải danh sách thông báo');
    } finally {
      setLoading(false);
    }
  }, [page, typeFilter, unreadOnly]);

  useEffect(() => {
    loadData();
  }, [loadData]);

  const handleOpenItem = async (item: NotificationItem) => {
    if (!item.isRead) {
      try {
        await api.markNotificationRead(item.id);
        setItems((prev) => prev.map((n) => (n.id === item.id ? { ...n, isRead: true } : n)));
        setUnreadCount((c) => Math.max(0, c - 1));
      } catch {
        // Keep navigation fluent
      }
    }
    if (item.link) navigate(item.link);
  };

  const handleReadAll = async () => {
    try {
      await api.markAllNotificationsRead();
      setItems((prev) => prev.map((n) => ({ ...n, isRead: true })));
      setUnreadCount(0);
    } catch (err: any) {
      setErrorMsg(err?.message || 'Không thể đánh dấu tất cả đã đọc');
    }
  };

  return (
    <div className="space-y-5 animate-page-enter">
      <PageHeader
        title="Trung tâm thông báo"
        subtitle={`Theo dõi thông báo realtime theo vai trò và chi nhánh (${unreadCount} chưa đọc).`}
        actions={
          unreadCount > 0 ? (
            <button
              type="button"
              onClick={handleReadAll}
              className="btn-rms-primary h-10 px-4 rounded-md text-sm font-medium inline-flex items-center gap-2"
            >
              <CheckCheck className="w-4 h-4" />
              <span>Đánh dấu tất cả đã đọc</span>
            </button>
          ) : undefined
        }
      />

      <div className="bg-white rounded-xl border border-[#E5E7EB] p-4 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="hv-tab-bar">
            {FILTERS.map((f) => (
              <button
                key={f.id}
                type="button"
                onClick={() => {
                  setPage(1);
                  setTypeFilter(f.id);
                }}
                className={`hv-tab-btn cursor-pointer ${
                  typeFilter === f.id ? 'hv-tab-active' : ''
                }`}
              >
                {f.label}
              </button>
            ))}
          </div>

          <label className="inline-flex items-center gap-2 text-xs text-[#263238] font-medium cursor-pointer">
            <input
              type="checkbox"
              checked={unreadOnly}
              onChange={(e) => {
                setPage(1);
                setUnreadOnly(e.target.checked);
              }}
              className="rounded border-[#E5E7EB] text-[#8F2635] focus:ring-[#8F2635]"
            />
            <span>Chỉ xem chưa đọc</span>
          </label>
        </div>

        {errorMsg ? (
          <ErrorState message={errorMsg} onRetry={loadData} />
        ) : loading ? (
          <LoadingSkeleton rows={5} />
        ) : items.length === 0 ? (
          <EmptyState
            icon={Bell}
            title="Chưa có thông báo nào"
            description="Các sự kiện đặt bàn, đơn món, thanh toán hoặc cảnh báo kho sẽ hiển thị tại đây."
          />
        ) : (
          <>
            <div className="divide-y divide-[#E5E7EB] border border-[#E5E7EB] rounded-lg overflow-hidden">
              {items.map((item) => {
                const { Icon, bg } = getNotificationIcon(item.type);
                return (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => handleOpenItem(item)}
                    className={`w-full text-left px-4 py-3.5 flex items-start gap-3.5 hover:bg-[#F7F7F7] transition-colors ${
                      !item.isRead ? 'bg-[#8F2635]/[0.03]' : 'bg-white'
                    }`}
                  >
                    <div className={`w-9 h-9 rounded-lg flex items-center justify-center shrink-0 ${bg}`}>
                      <Icon className="w-4 h-4" />
                    </div>
                    <div className="min-w-0 flex-1">
                      <div className="flex items-center justify-between gap-2">
                        <h4
                          className={`text-sm ${
                            !item.isRead ? 'font-semibold text-[#263238]' : 'font-medium text-[#6B7280]'
                          }`}
                        >
                          {item.title}
                        </h4>
                        <span className="text-xs text-[#6B7280] shrink-0">
                          {formatRelativeTimeVi(item.createdAt)}
                        </span>
                      </div>
                      <p className="text-xs text-[#6B7280] mt-1">{item.message}</p>
                    </div>
                    {!item.isRead && (
                      <span className="w-2.5 h-2.5 rounded-full bg-[#8F2635] shrink-0 mt-1.5" />
                    )}
                  </button>
                );
              })}
            </div>

            <Pagination
              page={page}
              totalPages={totalPages}
              totalItems={total}
              onPageChange={setPage}
              itemLabel="thông báo"
            />
          </>
        )}
      </div>
    </div>
  );
};
