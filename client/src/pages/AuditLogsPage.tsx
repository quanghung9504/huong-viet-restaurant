import React, { useState, useEffect, useCallback } from 'react';
import {
  Activity,
  CheckCircle2,
  XCircle,
  Clock,
  Search,
  Eye,
  X,
  Shield,
} from 'lucide-react';
import { api } from '../services/api';
import { useAuth } from '../context/AuthContext';
import { PageHeader } from '../components/common/PageHeader';
import { StatCard } from '../components/common/StatCard';
import { BranchSelector } from '../components/common/BranchSelector';
import { DateRangePicker, DatePreset } from '../components/common/DateRangePicker';
import { Pagination } from '../components/common/Pagination';
import { LoadingSkeleton } from '../components/common/LoadingSkeleton';
import { EmptyState } from '../components/common/EmptyState';
import { ErrorState } from '../components/common/ErrorState';
import { getRoleDisplayName } from '../config/navigationConfig';
import { useDocumentTitle } from '../hooks/useDocumentTitle';
import { SYSTEM_SHORT_NAME } from '../utils/pageTitle';

const ROLE_OPTIONS = [
  { value: 'ALL', label: 'Tất cả vai trò' },
  { value: 'SUPER_ADMIN', label: 'Quản trị hệ thống' },
  { value: 'MANAGER', label: 'Quản lý chi nhánh' },
  { value: 'RECEPTIONIST', label: 'Lễ tân' },
  { value: 'WAITER', label: 'Phục vụ' },
  { value: 'CHEF', label: 'Bếp trưởng' },
  { value: 'CASHIER', label: 'Thu ngân' },
  { value: 'INVENTORY_MANAGER', label: 'Quản lý kho' },
  { value: 'CUSTOMER', label: 'Khách hàng' },
];

const ENTITY_OPTIONS = [
  { value: 'ALL', label: 'Tất cả đối tượng' },
  { value: 'User', label: 'Tài khoản' },
  { value: 'Reservation', label: 'Đặt bàn' },
  { value: 'Order', label: 'Đơn hàng' },
  { value: 'OrderItem', label: 'Món ăn' },
  { value: 'Invoice', label: 'Hóa đơn' },
  { value: 'InventoryMovement', label: 'Kho hàng' },
  { value: 'RestaurantTable', label: 'Bàn ăn' },
  { value: 'MenuItem', label: 'Thực đơn' },
  { value: 'Shift', label: 'Ca làm' },
];

const ACTION_OPTIONS = [
  { value: 'ALL', label: 'Tất cả hành động' },
  { value: 'LOGIN', label: 'Đăng nhập' },
  { value: 'LOGOUT', label: 'Đăng xuất' },
  { value: 'REGISTER', label: 'Đăng ký' },
  { value: 'RESERVATION', label: 'Đặt bàn / Check-in' },
  { value: 'ORDER', label: 'Đơn hàng / Món' },
  { value: 'PAYMENT', label: 'Thanh toán' },
  { value: 'REFUND', label: 'Hoàn tiền' },
  { value: 'INVENTORY', label: 'Nhập / Xuất kho' },
  { value: 'USER', label: 'Quản lý tài khoản' },
];

export const AuditLogsPage: React.FC = () => {
  useDocumentTitle(`Nhật ký hoạt động | ${SYSTEM_SHORT_NAME}`);
  const { user } = useAuth();
  const isSuperAdmin = user?.role === 'SUPER_ADMIN';

  const [branches, setBranches] = useState<any[]>([]);
  const [branchId, setBranchId] = useState<string>(isSuperAdmin ? '' : user?.branchId || '');
  const [search, setSearch] = useState('');
  const [role, setRole] = useState('ALL');
  const [action, setAction] = useState('ALL');
  const [entity, setEntity] = useState('ALL');
  const [outcome, setOutcome] = useState('ALL');
  const [startDate, setStartDate] = useState('');
  const [endDate, setEndDate] = useState('');
  const [datePreset, setDatePreset] = useState<DatePreset>('custom');
  const [page, setPage] = useState(1);

  const [logs, setLogs] = useState<any[]>([]);
  const [summary, setSummary] = useState({ total: 0, todayCount: 0, successCount: 0, failedCount: 0 });
  const [pagination, setPagination] = useState({ total: 0, page: 1, limit: 20, totalPages: 1 });
  const [loading, setLoading] = useState(true);
  const [errorMsg, setErrorMsg] = useState('');
  const [selectedLog, setSelectedLog] = useState<any | null>(null);

  useEffect(() => {
    api.getBranches().then((res) => setBranches(res || [])).catch(() => {});
  }, []);

  const fetchLogs = useCallback(async () => {
    try {
      setLoading(true);
      setErrorMsg('');
      const res = await api.queryAuditLogs({
        page,
        limit: 20,
        search: search.trim() || undefined,
        role,
        branchId: isSuperAdmin ? branchId || undefined : undefined,
        action,
        entity,
        outcome,
        startDate: startDate || undefined,
        endDate: endDate || undefined,
      });
      setLogs(Array.isArray(res.data) ? res.data : []);
      if (res.meta?.summary) setSummary(res.meta.summary);
      if (res.meta?.pagination) setPagination(res.meta.pagination);
    } catch (err: any) {
      setErrorMsg(err?.message || 'Không thể tải nhật ký hoạt động');
    } finally {
      setLoading(false);
    }
  }, [page, search, role, branchId, isSuperAdmin, action, entity, outcome, startDate, endDate]);

  useEffect(() => {
    fetchLogs();
  }, [fetchLogs]);

  const handleResetFilters = () => {
    setSearch('');
    setRole('ALL');
    setAction('ALL');
    setEntity('ALL');
    setOutcome('ALL');
    setStartDate('');
    setEndDate('');
    setDatePreset('custom');
    if (isSuperAdmin) setBranchId('');
    setPage(1);
  };

  return (
    <div className="space-y-5 animate-page-enter">
      <PageHeader
        title="Nhật ký hoạt động"
        subtitle="Theo dõi lịch sử thao tác nhạy cảm, kiểm soát nội bộ và truy vết thay đổi dữ liệu theo thời gian thực."
        actions={
          <div className="flex items-center gap-2">
            {branches.length > 0 && (
              <BranchSelector
                branches={branches}
                value={isSuperAdmin ? branchId : user?.branchId || ''}
                onChange={(val) => {
                  setBranchId(val);
                  setPage(1);
                }}
                includeAll={isSuperAdmin}
                disabled={!isSuperAdmin}
              />
            )}
          </div>
        }
      />

      {/* 4 KPI Summary Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <StatCard
          label="Tổng hoạt động"
          value={summary.total.toLocaleString('vi-VN')}
          icon={Activity}
          variant="brand"
          subtitle="Bản ghi trong phạm vi quyền"
        />
        <StatCard
          label="Hoạt động hôm nay"
          value={summary.todayCount.toLocaleString('vi-VN')}
          icon={Clock}
          variant="blue"
          subtitle="Tính theo giờ Việt Nam"
        />
        <StatCard
          label="Hoạt động thành công"
          value={summary.successCount.toLocaleString('vi-VN')}
          icon={CheckCircle2}
          variant="emerald"
          subtitle="Thao tác hợp lệ đã lưu"
        />
        <StatCard
          label="Hoạt động thất bại"
          value={summary.failedCount.toLocaleString('vi-VN')}
          icon={XCircle}
          variant="red"
          subtitle="Cảnh báo sai mật khẩu / từ chối"
        />
      </div>

      {/* Filters Card */}
      <div className="bg-white rounded-xl border border-[#E5E7EB] p-4 space-y-3 shadow-sm">
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-3">
          <div className="relative lg:col-span-2">
            <Search className="w-4 h-4 text-[#6B7280] absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              placeholder="Tìm email, tên người thực hiện, hành động, mã đối tượng..."
              value={search}
              onChange={(e) => {
                setSearch(e.target.value);
                setPage(1);
              }}
              className="w-full h-10 pl-9 pr-3 rounded-md border border-[#E5E7EB] text-sm focus:outline-none focus:border-[#8F2635]"
            />
          </div>

          <select
            value={role}
            onChange={(e) => {
              setRole(e.target.value);
              setPage(1);
            }}
            aria-label="Lọc vai trò"
            className="h-10 px-3 rounded-md border border-[#E5E7EB] bg-white text-sm text-[#263238] focus:outline-none focus:border-[#8F2635]"
          >
            {ROLE_OPTIONS.map((o) => (
              <option key={o.value} value={o.value}>
                {o.label}
              </option>
            ))}
          </select>

          <select
            value={action}
            onChange={(e) => {
              setAction(e.target.value);
              setPage(1);
            }}
            aria-label="Lọc loại hành động"
            className="h-10 px-3 rounded-md border border-[#E5E7EB] bg-white text-sm text-[#263238] focus:outline-none focus:border-[#8F2635]"
          >
            {ACTION_OPTIONS.map((o) => (
              <option key={o.value} value={o.value}>
                {o.label}
              </option>
            ))}
          </select>

          <select
            value={entity}
            onChange={(e) => {
              setEntity(e.target.value);
              setPage(1);
            }}
            aria-label="Lọc đối tượng"
            className="h-10 px-3 rounded-md border border-[#E5E7EB] bg-white text-sm text-[#263238] focus:outline-none focus:border-[#8F2635]"
          >
            {ENTITY_OPTIONS.map((o) => (
              <option key={o.value} value={o.value}>
                {o.label}
              </option>
            ))}
          </select>
        </div>

        <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
          <DateRangePicker
            startDate={startDate}
            endDate={endDate}
            activePreset={datePreset}
            onRangeChange={(s, e, preset) => {
              setStartDate(s);
              setEndDate(e);
              setDatePreset(preset);
              setPage(1);
            }}
          />

          <div className="flex items-center gap-2">
            <select
              value={outcome}
              onChange={(e) => {
                setOutcome(e.target.value);
                setPage(1);
              }}
              aria-label="Lọc kết quả"
              className="h-10 px-3 rounded-md border border-[#E5E7EB] bg-white text-xs font-medium text-[#263238]"
            >
              <option value="ALL">Mọi kết quả</option>
              <option value="SUCCESS">Thành công</option>
              <option value="FAILED">Thất bại</option>
            </select>
            <button
              type="button"
              onClick={handleResetFilters}
              className="btn-rms-secondary h-10 px-3.5 rounded-md text-xs font-medium"
            >
              Đặt lại bộ lọc
            </button>
          </div>
        </div>
      </div>

      {/* Table Section */}
      <div className="bg-white rounded-xl border border-[#E5E7EB] p-4 shadow-sm">
        {errorMsg ? (
          <ErrorState message={errorMsg} onRetry={fetchLogs} />
        ) : loading ? (
          <LoadingSkeleton rows={6} />
        ) : logs.length === 0 ? (
          <EmptyState
            icon={Shield}
            title="Không tìm thấy bản ghi nhật ký nào"
            description="Thử mở rộng khoảng thời gian hoặc thay đổi điều kiện lọc."
          />
        ) : (
          <>
            <div className="overflow-x-auto rounded-lg border border-[#E5E7EB]">
              <table className="w-full text-left border-collapse text-sm hv-table">
                <thead className="hv-table-head hv-table-sticky">
                  <tr>
                    <th className="py-3 px-3">Thời gian</th>
                    <th className="py-3 px-3">Người thực hiện</th>
                    <th className="py-3 px-3">Vai trò</th>
                    <th className="py-3 px-3">Chi nhánh</th>
                    <th className="py-3 px-3">Hành động</th>
                    <th className="py-3 px-3">Đối tượng</th>
                    <th className="py-3 px-3">Kết quả</th>
                    <th className="py-3 px-3 text-right">Chi tiết</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#E5E7EB]">
                  {logs.map((log) => {
                    const isFailed = log.outcome === 'FAILED';
                    const branchLabel =
                      log.user?.branch?.name ||
                      branches.find((b) => b.id === log.branchId)?.name ||
                      (log.branchId ? log.branchId : 'Toàn hệ thống');
                    return (
                      <tr key={log.id} className="hover:bg-[#F7F7F7]/60">
                        <td className="py-2.5 px-3 text-xs text-[#6B7280] whitespace-nowrap font-mono">
                          {new Date(log.createdAt).toLocaleString('vi-VN', {
                            timeZone: 'Asia/Ho_Chi_Minh',
                            day: '2-digit',
                            month: '2-digit',
                            year: 'numeric',
                            hour: '2-digit',
                            minute: '2-digit',
                            second: '2-digit',
                          })}
                        </td>
                        <td className="py-2.5 px-3">
                          <div className="font-medium text-[#263238] text-xs">
                            {log.user?.fullName || log.userEmail || 'Hệ thống / Khách'}
                          </div>
                          {log.userEmail && (
                            <div className="text-[11px] text-[#6B7280]">{log.userEmail}</div>
                          )}
                        </td>
                        <td className="py-2.5 px-3 text-xs text-[#263238]">
                          {log.user?.role ? getRoleDisplayName(log.user.role) : '—'}
                        </td>
                        <td className="py-2.5 px-3 text-xs text-[#6B7280]">{branchLabel}</td>
                        <td className="py-2.5 px-3">
                          <span className="inline-block px-2 py-0.5 rounded bg-[#263B35]/10 text-[#263B35] font-mono text-[11px] font-semibold">
                            {log.action}
                          </span>
                        </td>
                        <td className="py-2.5 px-3 text-xs text-[#263238]">
                          <span className="font-medium">{log.entity}</span>
                          {log.entityId && (
                            <span className="block text-[11px] text-[#6B7280] font-mono truncate max-w-[140px]">
                              {log.entityId}
                            </span>
                          )}
                        </td>
                        <td className="py-2.5 px-3">
                          <span
                            className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[11px] font-semibold ${
                              isFailed
                                ? 'bg-red-50 text-red-700 border border-red-200'
                                : 'bg-emerald-50 text-emerald-700 border border-emerald-200'
                            }`}
                          >
                            {isFailed ? 'Thất bại' : 'Thành công'}
                          </span>
                        </td>
                        <td className="py-2.5 px-3 text-right">
                          <button
                            type="button"
                            onClick={() => setSelectedLog(log)}
                            className="h-8 px-2.5 rounded border border-[#E5E7EB] text-xs font-medium text-[#263238] hover:border-[#8F2635] hover:text-[#8F2635] inline-flex items-center gap-1"
                          >
                            <Eye className="w-3.5 h-3.5" />
                            <span>Xem</span>
                          </button>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>

            <Pagination
              page={pagination.page}
              totalPages={pagination.totalPages}
              totalItems={pagination.total}
              onPageChange={setPage}
              itemLabel="nhật ký"
            />
          </>
        )}
      </div>

      {/* Audit Detail Modal */}
      {selectedLog && (
        <div className="fixed inset-0 z-50 bg-black/45 flex items-center justify-center p-4">
          <div
            role="dialog"
            aria-modal="true"
            className="animate-modal-pop bg-white rounded-xl border border-[#E5E7EB] max-w-2xl w-full p-5 shadow-xl max-h-[85vh] flex flex-col"
          >
            <div className="flex items-center justify-between pb-3 border-b border-[#E5E7EB]">
              <div>
                <h3 className="text-base font-semibold text-[#263238]">
                  Chi tiết sự kiện kiểm toán
                </h3>
                <p className="text-xs text-[#6B7280] font-mono mt-0.5">{selectedLog.id}</p>
              </div>
              <button
                type="button"
                onClick={() => setSelectedLog(null)}
                className="p-1.5 rounded hover:bg-[#F7F7F7] text-[#6B7280]"
                aria-label="Đóng"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="overflow-y-auto py-4 space-y-4 text-xs">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 bg-[#F7F7F7] p-3.5 rounded-lg border border-[#E5E7EB]">
                <div>
                  <span className="text-[#6B7280] block">Hành động</span>
                  <strong className="font-mono text-[#263B35]">{selectedLog.action}</strong>
                </div>
                <div>
                  <span className="text-[#6B7280] block">Thời gian (ICT)</span>
                  <strong className="font-mono text-[#263238]">
                    {new Date(selectedLog.createdAt).toLocaleString('vi-VN', {
                      timeZone: 'Asia/Ho_Chi_Minh',
                    })}
                  </strong>
                </div>
                <div>
                  <span className="text-[#6B7280] block">Người thực hiện</span>
                  <strong className="text-[#263238]">
                    {selectedLog.user?.fullName || 'N/A'} ({selectedLog.userEmail || 'N/A'})
                  </strong>
                </div>
                <div>
                  <span className="text-[#6B7280] block">Đối tượng & Mã tham chiếu</span>
                  <strong className="font-mono text-[#263238]">
                    {selectedLog.entity} • {selectedLog.entityId || 'N/A'}
                  </strong>
                </div>
                {selectedLog.ipAddress && (
                  <div>
                    <span className="text-[#6B7280] block">IP Address</span>
                    <span className="font-mono text-[#263238]">{selectedLog.ipAddress}</span>
                  </div>
                )}
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <h4 className="font-semibold text-[#263238] mb-1.5">Dữ liệu trước thay đổi</h4>
                  <pre className="p-3 rounded-lg bg-[#F7F7F7] border border-[#E5E7EB] overflow-x-auto text-[11px] font-mono text-[#263238] max-h-56">
                    {selectedLog.oldValues
                      ? JSON.stringify(selectedLog.oldValues, null, 2)
                      : '(Không có)'}
                  </pre>
                </div>
                <div>
                  <h4 className="font-semibold text-[#263238] mb-1.5">Dữ liệu sau thay đổi</h4>
                  <pre className="p-3 rounded-lg bg-[#F7F7F7] border border-[#E5E7EB] overflow-x-auto text-[11px] font-mono text-[#263238] max-h-56">
                    {selectedLog.newValues
                      ? JSON.stringify(selectedLog.newValues, null, 2)
                      : '(Không có)'}
                  </pre>
                </div>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
